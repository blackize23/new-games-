import type { Vec3 } from '../core/contracts';
import { BALL } from '../core/constants';
import { FRAME, NET_PANELS, NET_SHAPE, insideMouth, netDepthAt } from './goalGeometry';
import { NET_CLOTH as CLOTH } from './tuning';

/** Settling time simulated once at construction to find the hanging shape, s. */
const SETTLE = 1.5;
/** Ball jumps longer than this per second are cuts (new kick, replay seek), not motion. */
const CUT_SPEED = 70;

/** Hanging shape per detail: every net of one detail hangs the same, and finding out is the longest part of building one. */
const hanging = new Map<1 | 2, Float64Array>();

/** Growing description of the mesh while it is being woven. */
class Weave {
  readonly xyz: number[] = [];
  readonly normal: number[] = [];
  readonly plane: number[] = [];
  readonly fixed: boolean[] = [];
  readonly memory: number[] = [];
  /** Threads by colour: no two threads of a group share a knot, so solving order (and mirroring) does not matter. */
  readonly groups: number[][] = [[], [], [], []];

  knot(x: number, y: number, z: number, nx: number, ny: number, nz: number, fixed: boolean, memory: number): number {
    this.xyz.push(x, y, z);
    this.normal.push(nx, ny, nz);
    this.plane.push(nx * x + ny * y + nz * z);
    this.fixed.push(fixed);
    this.memory.push(memory);
    return this.fixed.length - 1;
  }

  thread(a: number, b: number, vertical: boolean, odd: number): void {
    this.groups[(vertical ? 2 : 0) + (odd & 1)]!.push(a, b);
  }
}

/** Roof and back as one sheet draped over the crest, sides as grids clipped by the slope. */
function weaveNet(cell: number): Weave {
  const w = new Weave();
  const { halfWidth: X, height: H, frontZ, slope } = NET_SHAPE;
  const crestZ = NET_SHAPE.roofBack.z;
  const base = NET_SHAPE.groundBack.z;
  const [roof, back] = [NET_PANELS[0]!, NET_PANELS[1]!];
  // An odd number of columns keeps the thread colouring mirror-symmetric.
  const nx = 2 * Math.round(X / cell - 0.5) + 1;
  const nRoof = Math.max(2, Math.round((frontZ - crestZ) / cell));
  const nBack = Math.round(slope / cell);
  const rows = nRoof + nBack;
  const crestN = Math.hypot(1 + back.ny, back.nz);
  const sheet: number[][] = [];
  for (let j = 0; j <= rows; j++) {
    const row: number[] = [];
    const onRoof = j < nRoof;
    const crest = j === nRoof;
    const k = (j - nRoof) / nBack;
    const y = j <= nRoof ? H : H * (1 - k);
    const z = j <= nRoof ? frontZ + ((crestZ - frontZ) * j) / nRoof : crestZ + (base - crestZ) * k;
    const ny = crest ? (1 + back.ny) / crestN : onRoof ? roof.ny : back.ny;
    const nz = crest ? back.nz / crestN : onRoof ? 0 : back.nz;
    for (let i = 0; i <= nx; i++) {
      const fixed = j === 0 || j === rows || i === 0 || i === nx;
      row.push(w.knot(X * ((2 * i) / nx - 1), y, z, 0, ny, nz, fixed, crest ? CLOTH.crestMemory : CLOTH.memory));
    }
    sheet.push(row);
  }
  for (let j = 1; j <= rows; j++) {
    for (let i = 0; i <= nx; i++) {
      if (i < nx) w.thread(sheet[j]![i]!, sheet[j]![i + 1]!, false, i);
      if (i > 0 && i < nx) w.thread(sheet[j - 1]![i]!, sheet[j]![i]!, true, j);
    }
  }
  weaveSide(w, sheet, 0, nRoof, nBack);
  weaveSide(w, sheet, nx, nRoof, nBack);
  return w;
}

/** One side panel: uprights continue the roof threads, courses continue the back threads. */
function weaveSide(w: Weave, sheet: number[][], column: number, nRoof: number, nBack: number): void {
  const sign = column === 0 ? -1 : 1;
  const x = sign * NET_SHAPE.halfWidth;
  const H = NET_SHAPE.height;
  const { frontZ } = NET_SHAPE;
  const base = NET_SHAPE.groundBack.z;
  const pitch = (frontZ - NET_SHAPE.roofBack.z) / nRoof;
  const uprights = Math.ceil((frontZ - base) / pitch - 0.25);
  const above: number[] = [];
  for (let k = 0; k < uprights; k++) {
    // Heads of the uprights: laced to the roof tube, or to the sloping tube further back.
    const z = frontZ - k * pitch;
    const top = H * (1 - Math.max(0, NET_SHAPE.roofBack.z - z) / (NET_SHAPE.roofBack.z - base));
    above.push(k <= nRoof ? sheet[k]![column]! : w.knot(x, top, z, sign, 0, 0, true, CLOTH.memory));
  }
  for (let j = 1; j <= nBack; j++) {
    const y = H * (1 - j / nBack);
    const depth = -netDepthAt(y);
    let previous = -1;
    for (let k = 0; k < uprights; k++) {
      const z = frontZ - k * pitch;
      if (z <= depth + pitch * 0.2) break;
      const knot = w.knot(x, y, z, sign, 0, 0, k === 0 || j === nBack, CLOTH.memory);
      if (k > 0) {
        w.thread(above[k]!, knot, true, j);
        w.thread(previous, knot, false, k);
      }
      above[k] = knot;
      previous = knot;
      if (z - pitch <= depth + pitch * 0.2 || k === uprights - 1) w.thread(knot, sheet[nRoof + j]![column]!, false, k + 1);
    }
  }
}

/**
 * Goal net cloth: a knotted mesh laced to the frame, the stanchions and the grass, solved with XPBD in slices of at
 * most 1/240 s. The ball pushes it one way (BallSim already brakes the ball in a matching pocket). Typed arrays only;
 * `step` creates no objects.
 */
export class NetSim {
  /** xyz per knot, metres, world space. Mutated in place by `step` and `reset`. */
  readonly positions: Float32Array;
  /** Knot index pairs, one per visible thread. Threads hidden behind the woodwork are left out. */
  readonly threads: Uint16Array;
  private readonly count: number;
  private readonly groups: readonly Uint16Array[];
  private readonly lengths: readonly Float64Array[];
  private readonly p: Float64Array;
  private readonly q: Float64Array;
  private readonly v: Float64Array;
  private readonly rest: Float64Array;
  private readonly normal: Float64Array;
  private readonly plane: Float64Array;
  private readonly free: Float64Array;
  /** Squared angular frequency of the shape memory per knot; 0 when pinned. */
  private readonly memory: Float64Array;
  /** cos/sin of two gust phases per knot. */
  private readonly gust: Float64Array;
  private readonly pocket: number;
  /** Squared ripple speed over squared mesh size, 1/s². */
  private readonly tension: number;
  private readonly ball = { x: 0, y: 0, z: 0 };
  private tracking = false;
  private inside = false;
  private touching = false;
  private asleep = false;
  /** Threads looked at since the start: what this net costs, on any machine. */
  work = 0;
  private clock = 0;
  private heat = 0;

  constructor(detail: 1 | 2) {
    const cell = CLOTH.cell[detail];
    const w = weaveNet(cell);
    const n = w.fixed.length;
    this.count = n;
    this.pocket = Math.max(BALL.radius + CLOTH.skin, CLOTH.pocket * cell);
    this.tension = (CLOTH.rippleSpeed / cell) ** 2;
    this.p = Float64Array.from(w.xyz);
    this.q = Float64Array.from(w.xyz);
    this.v = new Float64Array(n * 3);
    this.normal = Float64Array.from(w.normal);
    this.plane = Float64Array.from(w.plane);
    this.free = Float64Array.from(w.fixed, (f) => (f ? 0 : 1));
    this.memory = Float64Array.from(w.memory, (m, i) => (w.fixed[i] ? 0 : m * m));
    this.gust = new Float64Array(n * 4);
    for (let i = 0; i < n; i++) {
      const [x, y, z] = [this.p[i * 3]!, this.p[i * 3 + 1]!, this.p[i * 3 + 2]!];
      const slow = 0.55 * x + 0.8 * z + 0.4 * y;
      const fast = -1.7 * x + 1.3 * y - 2.1 * z;
      this.gust.set([Math.cos(slow), Math.sin(slow), Math.cos(fast), Math.sin(fast)], i * 4);
    }
    this.groups = w.groups.map((g) => Uint16Array.from(g));
    this.lengths = this.groups.map((g) => new Float64Array(g.length / 2));
    this.measure(CLOTH.slack);
    this.threads = Uint16Array.from(w.groups.flat());
    this.positions = new Float32Array(n * 3);
    this.rest = Float64Array.from(this.p);
    // Let it hang once; the memory springs then pull towards that shape with gravity already balanced.
    let shape = hanging.get(detail);
    if (!shape) {
      const slices = Math.round(SETTLE / CLOTH.maxSlice);
      for (let i = 0; i < slices; i++) this.solve(CLOTH.maxSlice, 0, true);
      hanging.set(detail, (shape = Float64Array.from(this.p)));
    }
    this.p.set(shape);
    this.rest.set(shape);
    this.measure(CLOTH.looseness);
    this.reset();
  }

  /** Makes every thread at least as long as its current span times `slack`, so the present shape is tension-free. */
  private measure(slack: number): void {
    const { p, groups, lengths } = this;
    for (let g = 0; g < groups.length; g++) {
      const pairs = groups[g]!;
      const length = lengths[g]!;
      for (let c = 0; c < length.length; c++) {
        const a = pairs[c * 2]! * 3;
        const b = pairs[c * 2 + 1]! * 3;
        const span = slack * Math.hypot(p[a]! - p[b]!, p[a + 1]! - p[b + 1]!, p[a + 2]! - p[b + 2]!);
        length[c] = Math.max(length[c]!, span);
      }
    }
  }

  /** Kinetic plus shape energy per kilogram of net, J/kg. 0 when it hangs at rest. */
  get energy(): number {
    return this.heat;
  }

  /** Back to the resting shape, forgetting the ball. */
  reset(): void {
    this.p.set(this.rest);
    this.q.set(this.rest);
    this.v.fill(0);
    this.positions.set(this.rest);
    this.tracking = false;
    this.inside = false;
    this.touching = false;
    this.asleep = false;
    this.clock = 0;
    this.heat = 0;
  }

  /**
   * Advances the cloth by `dt` (any size, slow motion included). `ballPos` is the ball at the END of the frame;
   * null = no ball. `wind` 0..1 makes the net breathe.
   */
  step(dt: number, ballPos: Vec3 | null, ballVel: Vec3 | null, wind = 0): void {
    if (dt <= 0) return;
    const { ball } = this;
    if (ballPos) this.track(ballPos, dt); else this.tracking = false;
    const near = this.tracking && ballPos !== null && this.isNear(ballPos);
    if (this.asleep && !near && wind === 0) {
      if (ballPos) copy(ball, ballPos);
      return;
    }
    const slices = Math.max(1, Math.ceil(dt / CLOTH.maxSlice - 1e-6));
    const h = dt / slices;
    const bx = ball.x, by = ball.y, bz = ball.z;
    this.touching = false;
    for (let i = 1; i <= slices; i++) {
      this.solve(h, wind, false);
      if (near && ballPos) {
        const k = i / slices;
        ball.x = bx + (ballPos.x - bx) * k;
        ball.y = by + (ballPos.y - by) * k;
        ball.z = bz + (ballPos.z - bz) * k;
        this.pushByBall(h, ballVel);
      }
      this.finish(h);
    }
    if (ballPos) copy(ball, ballPos);
    this.asleep = !this.touching && wind === 0 && this.heat < CLOTH.sleep;
    this.positions.set(this.p);
  }

  /** Follows the ball to know from which side it meets the mesh. */
  private track(to: Vec3, dt: number): void {
    const { ball } = this;
    const jump = Math.hypot(to.x - ball.x, to.y - ball.y, to.z - ball.z);
    if (!this.tracking || jump > CUT_SPEED * dt + 0.3) {
      this.inside = to.z < 0 && insideMouth(to.x, to.y) && to.z > NET_SHAPE.groundBack.z - 1;
      copy(ball, to);
      this.tracking = true;
    } else if (to.z >= 0) {
      this.inside = false;
    } else if (ball.z >= 0) {
      const k = ball.z / (ball.z - to.z);
      this.inside = insideMouth(ball.x + (to.x - ball.x) * k, ball.y + (to.y - ball.y) * k);
    }
  }

  private isNear(to: Vec3): boolean {
    return Math.min(to.z, this.ball.z) < 0.2 && to.z > NET_SHAPE.groundBack.z - 1.5
      && Math.abs(to.x) < FRAME.x + 1.5 && to.y < FRAME.y + 1.5;
  }

  /** Integrates the knots and tightens the threads for one slice. */
  private solve(h: number, wind: number, settling: boolean): void {
    const { p, q, v, rest, free, memory, normal, gust, count } = this;
    const damping = Math.exp(-(settling ? 5 : CLOTH.damping) * h);
    this.clock += h;
    const t = this.clock;
    const force = wind * CLOTH.wind;
    const c1 = Math.cos(1.15 * t), s1 = Math.sin(1.15 * t), c2 = Math.cos(2.7 * t), s2 = Math.sin(2.7 * t);
    const swell = 0.6 + 0.4 * Math.sin(0.37 * t);
    for (let i = 0; i < count; i++) {
      if (free[i] === 0) continue;
      const a = i * 3;
      let push = 0;
      if (force !== 0) {
        const g = i * 4;
        push = force * swell * (0.35 + 0.8 * (s1 * gust[g]! + c1 * gust[g + 1]!) + 0.35 * (s2 * gust[g + 2]! + c2 * gust[g + 3]!));
      }
      const m = memory[i]!;
      const fall = settling ? -CLOTH.gravity : 0;
      for (let k = 0; k < 3; k++) {
        const s = a + k;
        const pull = m * (rest[s]! - p[s]!) + push * normal[s]! + (k === 1 ? fall : 0);
        const u = (v[s]! + h * pull) * damping;
        v[s] = u;
        q[s] = p[s]!;
        p[s] = p[s]! + h * u;
      }
    }
    this.tighten(h);
    if (settling) this.finish(h);
  }

  /** XPBD distance constraints that resist stretching only. */
  private tighten(h: number): void {
    const { p, free, groups, lengths } = this;
    const soft = CLOTH.compliance / (h * h);
    for (let g = 0; g < groups.length; g++) {
      const pairs = groups[g]!;
      const length = lengths[g]!;
      this.work += length.length;
      for (let c = 0; c < length.length; c++) {
        const ia = pairs[c * 2]!, ib = pairs[c * 2 + 1]!;
        const wa = free[ia]!, wb = free[ib]!;
        const sum = wa + wb;
        if (sum === 0) continue;
        const a = ia * 3, b = ib * 3;
        const dx = p[b]! - p[a]!, dy = p[b + 1]! - p[a + 1]!, dz = p[b + 2]! - p[a + 2]!;
        const d2 = dx * dx + dy * dy + dz * dz;
        const l = length[c]!;
        if (d2 <= l * l) continue;
        const d = Math.sqrt(d2);
        const k = (d - l) / (d * (sum + soft));
        p[a] = p[a]! + wa * k * dx;
        p[a + 1] = p[a + 1]! + wa * k * dy;
        p[a + 2] = p[a + 2]! + wa * k * dz;
        p[b] = p[b]! - wb * k * dx;
        p[b + 1] = p[b + 1]! - wb * k * dy;
        p[b + 2] = p[b + 2]! - wb * k * dz;
      }
    }
  }

  /**
   * Keeps every knot on its side of the ball. Knots slide out along their panel normal onto a dome a little wider than
   * the ball, which cannot be stepped over at any speed and leaves no gap for the ball to poke through a cell.
   */
  private pushByBall(h: number, vel: Vec3 | null): void {
    const { p, q, free, normal, plane, ball, inside, count, pocket } = this;
    const height = BALL.radius + CLOTH.skin;
    const reach = pocket * pocket;
    const side = inside ? 1 : -1;
    for (let i = 0; i < count; i++) {
      if (free[i] === 0) continue;
      const a = i * 3;
      const nx = normal[a]!, ny = normal[a + 1]!, nz = normal[a + 2]!;
      const dx = p[a]! - ball.x, dy = p[a + 1]! - ball.y, dz = p[a + 2]! - ball.z;
      const out = dx * nx + dy * ny + dz * nz;
      const lateral = dx * dx + dy * dy + dz * dz - out * out;
      if (lateral >= reach) continue;
      const need = height * Math.sqrt(1 - lateral / reach);
      const lack = need - out * side;
      if (lack <= 0) continue;
      // From outside, only the panel the ball is really in front of can be pressed.
      if (!inside && nx * ball.x + ny * ball.y + nz * ball.z - plane[i]! < -0.4) continue;
      this.touching = true;
      p[a] = p[a]! + nx * lack * side;
      p[a + 1] = p[a + 1]! + ny * lack * side;
      p[a + 2] = p[a + 2]! + nz * lack * side;
      if (!vel) continue;
      const vn = vel.x * nx + vel.y * ny + vel.z * nz;
      let sx = h * (vel.x - vn * nx) - (p[a]! - q[a]!);
      let sy = h * (vel.y - vn * ny) - (p[a + 1]! - q[a + 1]!);
      let sz = h * (vel.z - vn * nz) - (p[a + 2]! - q[a + 2]!);
      const sn = sx * nx + sy * ny + sz * nz;
      sx -= sn * nx;
      sy -= sn * ny;
      sz -= sn * nz;
      p[a] = p[a]! + CLOTH.drag * sx;
      p[a + 1] = p[a + 1]! + CLOTH.drag * sy;
      p[a + 2] = p[a + 2]! + CLOTH.drag * sz;
    }
  }

  /** Speeds from displacements, coupling between neighbours, and the energy meter. */
  private finish(h: number): void {
    const { p, q, v, rest, free, memory, groups, count } = this;
    const inv = 1 / h;
    for (let i = 0; i < count; i++) {
      if (free[i] === 0) continue;
      const a = i * 3;
      if (p[a + 1]! < 0.01) p[a + 1] = 0.01;
      v[a] = (p[a]! - q[a]!) * inv;
      v[a + 1] = (p[a + 1]! - q[a + 1]!) * inv;
      v[a + 2] = (p[a + 2]! - q[a + 2]!) * inv;
    }
    // Neighbours share speed (inner friction) and sag (tension of the mesh, which carries the ripples outwards).
    const share = 0.25 * (1 - Math.exp(-CLOTH.weave * h));
    const tension = h * this.tension;
    for (let g = 0; g < groups.length; g++) {
      const pairs = groups[g]!;
      for (let c = 0; c < pairs.length; c += 2) {
        const ia = pairs[c]!, ib = pairs[c + 1]!;
        const a = ia * 3, b = ib * 3;
        const fa = free[ia]!, fb = free[ib]!;
        for (let k = 0; k < 3; k++) {
          const i = a + k, j = b + k;
          const d = share * (v[j]! - v[i]!) + tension * (p[j]! - rest[j]! - p[i]! + rest[i]!);
          v[i] = v[i]! + fa * d;
          v[j] = v[j]! - fb * d;
        }
      }
    }
    let sum = 0;
    for (let i = 0; i < count; i++) {
      const a = i * 3;
      const m = memory[i]!;
      const x = p[a]! - rest[a]!, y = p[a + 1]! - rest[a + 1]!, z = p[a + 2]! - rest[a + 2]!;
      sum += v[a]! * v[a]! + v[a + 1]! * v[a + 1]! + v[a + 2]! * v[a + 2]! + m * (x * x + y * y + z * z);
    }
    this.heat = (0.5 * sum) / count;
  }
}

function copy(to: Vec3, from: Vec3): void {
  to.x = from.x;
  to.y = from.y;
  to.z = from.z;
}
