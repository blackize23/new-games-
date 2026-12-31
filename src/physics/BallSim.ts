import type { BallState, GoalPart, Vec2, Vec3 } from '../core/contracts';
import { BALL, SIM_DT, SPOT } from '../core/constants';
import { BallBody } from './BallBody';
import { FRAME, NET_PANELS, NET_SHAPE, insideMouth, pocketDepth } from './goalGeometry';
import { sweepCapsule } from './sweep';
import type { SweepHit } from './sweep';
import { PHYSICS } from './tuning';
import type { Water } from './grounds';

/** Collision primitive of a character: a segment with thickness. */
export interface Capsule { a: Vec3; b: Vec3; radius: number; tag: string }
/** Capsule plus where it was at the start of the current step, so fast limbs are swept too. */
export interface MovingCapsule extends Capsule { prevA: Vec3; prevB: Vec3 }
/** Contact between the ball and a character. The object is REUSED between hits: copy what you need to keep. */
export interface BodyHit {
  /** Index in the `bodies` array handed to `step`. */
  index: number;
  tag: string;
  /** Contact point on the capsule surface. */
  pos: Vec3;
  /** Unit vector from the body towards the ball. */
  normal: Vec3;
  /** Ball velocity just before the contact. */
  ballVel: Vec3;
  /** Velocity of the body at the contact point. */
  bodyVel: Vec3;
  /** 0 dead centre … 1 grazing. */
  offset: number;
}
/**
 * What the gameplay layer decides about a contact. After `deflect` the same capsule cannot hit again for a few
 * hundredths; after `ignore` it cannot hit until the ball has left it.
 */
export type BodyResponse =
  | { type: 'hold' }
  | { type: 'deflect'; velocity: Vec3; spin?: Vec3 }
  | { type: 'ignore' };

/** Notifications emitted synchronously from `step`. Vectors are REUSED: copy what you need to keep. */
export interface BallListeners {
  /** Woodwork contact. `speed` is the impact speed along the contact normal, m/s. */
  onPost?(part: GoalPart, pos: Vec3, speed: number): void;
  /** Ground contact. `speed` is the vertical impact speed, m/s. */
  onBounce?(pos: Vec3, speed: number): void;
  /** The ball falls into the water and is gone. */
  onSplash?(pos: Vec3, speed: number): void;
  /** First touch of the net, from inside (`state.inNet` is true) or from outside (false). */
  onNet?(pos: Vec3, vel: Vec3): void;
  /**
   * Ball centre crosses z = 0 towards the net, every time it does. `insideGoal`: between the posts and under the bar.
   * The whole ball is over the line when `state.pos.z <= -BALL.radius`.
   */
  onCross?(at: Vec2, insideGoal: boolean): void;
  /** Character contact. Without a listener the ball bounces off physically. */
  onBody?(hit: BodyHit): BodyResponse;
}

const R = BALL.radius;
const { net: NET, post: POST, body: BODY, boards: BOARDS, bounds: BOUNDS } = PHYSICS;
/** Extra slices per step close to the goal, where the net, frame and gloves are. */
const NEAR_SLICES = 4;
const NEAR_FRONT = 1.5;
/** Ball surface closer than this to a net panel can touch it (the tubes stand slightly proud of the mesh). */
const NEAR_NET = -0.08;
const MAX_CONTACTS = 12;
const MAX_BODIES = 64;

/** Obstacle kinds of one slice. */
const enum Hit { None, Ground, Frame, Boards, Edge, Bounds, Body }

const vec = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });

interface FrameBar { part: GoalPart; a: Vec3; b: Vec3 }
const FRAME_BARS: readonly FrameBar[] = [
  { part: 'postL', a: vec(-FRAME.x, 0, 0), b: vec(-FRAME.x, FRAME.y, 0) },
  { part: 'postR', a: vec(FRAME.x, 0, 0), b: vec(FRAME.x, FRAME.y, 0) },
  { part: 'bar', a: vec(-FRAME.x, FRAME.y, 0), b: vec(FRAME.x, FRAME.y, 0) },
];
const BOARD_EDGE = BOARDS.thickness / 2;
const BOARD_TOP = BOARDS.height - BOARD_EDGE;
const BOARD_A = vec(-BOARDS.halfWidth, BOARD_TOP, BOARDS.z - BOARD_EDGE);
const BOARD_B = vec(BOARDS.halfWidth, BOARD_TOP, BOARDS.z - BOARD_EDGE);

/**
 * Rigid ball simulation: flight with drag and curl, grass, woodwork, net pocket, advertising boards and characters.
 * Every contact is found on the swept path, so nothing is skipped at any speed. `step` creates no objects.
 */
export class BallSim {
  readonly state: BallState;
  private readonly body: BallBody;
  private readonly hit: SweepHit = { t: 0, nx: 0, ny: 0, nz: 0, s: 0, gap: 0 };
  private readonly bodyHit: BodyHit = {
    index: 0, tag: '', pos: vec(), normal: vec(), ballVel: vec(), bodyVel: vec(), offset: 0,
  };
  private readonly at: Vec2 = { x: 0, y: 0 };
  private readonly point = vec();
  private readonly a0 = vec();
  private readonly b0 = vec();
  private readonly a1 = vec();
  private readonly b1 = vec();
  /** Seconds each capsule stays deaf after a contact; Infinity = until the ball leaves it. */
  private readonly mute = new Float64Array(MAX_BODIES);
  /** Ball centre is past the goal line. */
  private behind = false;
  /** Ball went past the line through the mouth of the goal. */
  private inside = false;
  private netFree = Infinity;
  private still = 0;
  // Earliest obstacle of the current slice.
  private kind: Hit = Hit.None;
  private when = 2;
  private index = 0;
  private nx = 0;
  private ny = 0;
  private nz = 0;
  private along = 0;

  private sunk = false;

  constructor(private readonly listeners: BallListeners = {}, private readonly water: Water | null = null) {
    this.state = {
      pos: vec(SPOT.x, R, SPOT.z), vel: vec(), spin: vec(), rot: { x: 0, y: 0, z: 0, w: 1 }, inNet: false, held: false,
    };
    this.body = new BallBody(this.state.pos, this.state.vel, this.state.spin);
    this.reset();
  }

  /** Puts the ball at rest at `pos` (default: penalty spot) with a neutral orientation. */
  reset(pos?: Vec3): void {
    const s = this.state;
    set(s.pos, pos?.x ?? SPOT.x, pos?.y ?? R, pos?.z ?? SPOT.z);
    set(s.vel, 0, 0, 0);
    set(s.spin, 0, 0, 0);
    s.rot.x = s.rot.y = s.rot.z = 0;
    s.rot.w = 1;
    s.held = false;
    this.wake();
  }

  /** Kicks the ball from where it is. `spin` in rad/s, world axes. */
  launch(velocity: Vec3, spin: Vec3): void {
    const s = this.state;
    set(s.vel, velocity.x, velocity.y, velocity.z);
    set(s.spin, spin.x, spin.y, spin.z);
    s.held = false;
    this.wake();
  }

  /** Pins the ball to a hand position; call it every step while the ball is held. */
  hold(pos: Vec3): void {
    const s = this.state;
    set(s.pos, pos.x, pos.y, pos.z);
    set(s.vel, 0, 0, 0);
    set(s.spin, 0, 0, 0);
    s.held = true;
  }

  /** Lets go of a held ball, by default with no speed. */
  release(velocity?: Vec3): void {
    const s = this.state;
    if (velocity) set(s.vel, velocity.x, velocity.y, velocity.z);
    s.held = false;
    this.wake();
  }

  /** True when the ball is held, under water or at rest. */
  get settled(): boolean {
    return this.state.held || this.sunk || this.still >= PHYSICS.settleTime;
  }

  /** Advances the simulation. `bodies` are swept from prevA/prevB to a/b over `dt`. */
  step(dt: number, bodies: readonly MovingCapsule[]): void {
    const s = this.state;
    if (s.held || this.sunk || dt <= 0) return;
    for (let i = 0; i < bodies.length && i < MAX_BODIES; i++) this.mute[i] = Math.max(0, (this.mute[i] ?? 0) - dt);
    const near = s.pos.z < NEAR_FRONT && s.pos.z > -NET_SHAPE.slope - 1 ? NEAR_SLICES : 1;
    const slices = Math.ceil(dt / SIM_DT - 1e-6) * near;
    const h = dt / slices;
    if (this.body.grounded && this.overWater()) this.body.grounded = false;
    for (let i = 0; i < slices && !s.held; i++) {
      this.advance(h, i / slices, 1 / slices, dt, bodies);
      if (this.sink()) return;
      if (!s.held) this.pressNet(h);
    }
    if (s.held) return;
    this.roll(dt);
    const speed = Math.sqrt(s.vel.x * s.vel.x + s.vel.y * s.vel.y + s.vel.z * s.vel.z);
    this.still = speed < PHYSICS.settleSpeed ? this.still + dt : 0;
  }

  /** No ground under the ball: it is over the water, or already below the edge. */
  private overWater(): boolean {
    const { water: w } = this, { pos: p } = this.state;
    return w !== null && (p.y < R / 2 || (p.z < w.edge && this.overBasin(p)));
  }

  /** Nothing stands behind the goal here: the dock opens into the basin, and the ball flies on until it falls in. */
  private overBasin(p: Vec3): boolean {
    const w = this.water;
    return w !== null && (Math.abs(p.x) < w.half || p.z < BOUNDS.back);
  }

  /** The water keeps what reaches it: the ball stays below, out of sight. */
  private sink(): boolean {
    const { water: w } = this, { pos: p, vel: v } = this.state;
    if (w === null || p.y > w.level) return false;
    this.listeners.onSplash?.(set(this.point, p.x, w.level, p.z), Math.hypot(v.x, v.y, v.z));
    set(p, p.x, w.level - 3 * R, p.z);
    set(v, 0, 0, 0);
    set(this.state.spin, 0, 0, 0);
    this.sunk = true;
    return true;
  }

  private wake(): void {
    const s = this.state;
    this.body.wake();
    this.behind = s.pos.z < 0;
    this.inside = this.behind && insideMouth(s.pos.x, s.pos.y) && s.pos.z > -NET_SHAPE.slope;
    s.inNet = false;
    this.netFree = Infinity;
    this.still = 0;
    this.sunk = false;
    this.mute.fill(0);
  }

  /** One slice: free motion interrupted by however many contacts lie on the way. */
  private advance(h: number, f0: number, df: number, dt: number, bodies: readonly MovingCapsule[]): void {
    const { body } = this;
    let left = 1;
    for (let i = 0; i < MAX_CONTACTS && left > 1e-7; i++) {
      const slice = h * left;
      body.predict(slice);
      this.findFirst(f0 + df * (1 - left), f0 + df, dt, bodies);
      const f = Math.min(1, this.when);
      this.watchLine(f);
      if (this.kind === Hit.None) {
        body.commit(1);
        break;
      }
      if (f < 1e-4 && this.kind !== Hit.Body && this.kind !== Hit.Ground && this.approach() < 0.3) {
        this.slideAlong();
        break;
      }
      body.commit(f);
      left *= 1 - f;
      if (!this.respond(bodies, dt)) break;
    }
    if (body.pos.y < R && !this.overWater()) {
      body.pos.y = R;
      if (body.vel.y < 0) body.vel.y = 0;
    }
  }

  private approach(): number {
    const v = this.state.vel;
    return -(v.x * this.nx + v.y * this.ny + v.z * this.nz);
  }

  /** Resting or sliding on a solid: take the whole slice and stay on its surface. */
  private slideAlong(): void {
    const { pos: p, vel: v } = this.state;
    const { nx, ny, nz } = this;
    const x = p.x, y = p.y, z = p.z;
    this.body.commit(1);
    const sink = (p.x - x) * nx + (p.y - y) * ny + (p.z - z) * nz;
    if (sink < 0) {
      p.x -= sink * nx;
      p.y -= sink * ny;
      p.z -= sink * nz;
    }
    const vn = v.x * nx + v.y * ny + v.z * nz;
    if (vn < 0) {
      v.x -= vn * nx;
      v.y -= vn * ny;
      v.z -= vn * nz;
    }
  }

  private consider(kind: Hit, t: number, nx: number, ny: number, nz: number, index = 0): void {
    if (t >= this.when) return;
    this.kind = kind;
    this.when = t;
    this.nx = nx;
    this.ny = ny;
    this.nz = nz;
    this.index = index;
  }

  /** `from`/`to`: signed clearance between ball surface and an upright plane at both ends of the slice. */
  private considerPlane(kind: Hit, from: number, to: number, nx: number, nz: number): void {
    if (to < 0 && to < from) this.consider(kind, from > 0 ? from / (from - to) : 0, nx, 0, nz);
  }

  private findFirst(f0: number, f1: number, dt: number, bodies: readonly MovingCapsule[]): void {
    const { body, hit } = this;
    const p = body.pos;
    const q = body.nextPos;
    this.kind = Hit.None;
    this.when = 2;
    const ground = body.groundFraction();
    if (ground <= 1 && !this.overWater()) this.consider(Hit.Ground, ground, 0, 1, 0);

    if (Math.min(p.z, q.z) < 0.5 && Math.max(p.z, q.z) > -0.5) {
      for (let i = 0; i < FRAME_BARS.length; i++) {
        const bar = FRAME_BARS[i]!;
        if (sweepCapsule(p, q, bar.a, bar.b, bar.a, bar.b, R + FRAME.radius, hit)) {
          this.consider(Hit.Frame, hit.t, hit.nx, hit.ny, hit.nz, i);
        }
      }
    }
    if (q.z < BOARDS.z + 1) {
      const front = BOARDS.z + R;
      const rear = BOARDS.z - BOARDS.thickness - R;
      const f = p.z > BOARDS.z ? (p.z - front) / (p.z - q.z) : (rear - p.z) / (q.z - p.z);
      if (p.y + (q.y - p.y) * Math.min(1, Math.max(0, f)) < BOARD_TOP) {
        if (p.z > BOARDS.z) this.considerPlane(Hit.Boards, p.z - front, q.z - front, 0, 1);
        else this.considerPlane(Hit.Boards, rear - p.z, rear - q.z, 0, -1);
      }
      if (sweepCapsule(p, q, BOARD_A, BOARD_B, BOARD_A, BOARD_B, R + BOARD_EDGE, hit)) {
        this.consider(Hit.Edge, hit.t, hit.nx, hit.ny, hit.nz);
      }
      if (!this.overBasin(p)) this.considerPlane(Hit.Bounds, p.z - BOUNDS.back - R, q.z - BOUNDS.back - R, 0, 1);
    }
    this.considerPlane(Hit.Bounds, BOUNDS.front - R - p.z, BOUNDS.front - R - q.z, 0, -1);
    this.considerPlane(Hit.Bounds, p.x + BOUNDS.halfWidth - R, q.x + BOUNDS.halfWidth - R, 1, 0);
    this.considerPlane(Hit.Bounds, BOUNDS.halfWidth - R - p.x, BOUNDS.halfWidth - R - q.x, -1, 0);

    if (dt > 0) {
      for (let i = 0; i < bodies.length; i++) this.sweepBody(bodies[i]!, i, f0, f1);
    }
  }

  private sweepBody(c: MovingCapsule, i: number, f0: number, f1: number): void {
    const { a0, b0, a1, b1, hit, body } = this;
    lerp(a0, c.prevA, c.a, f0);
    lerp(b0, c.prevB, c.b, f0);
    lerp(a1, c.prevA, c.a, f1);
    lerp(b1, c.prevB, c.b, f1);
    const muted = i < MAX_BODIES && this.mute[i]! > 0;
    if (muted && this.mute[i] !== Infinity) return;
    const touching = sweepCapsule(body.pos, body.nextPos, a0, b0, a1, b1, R + c.radius, hit);
    if (muted) {
      // Ignored capsule: it may touch again only after a clean slice.
      if (!touching && !this.overlaps(a0, b0, R + c.radius)) this.mute[i] = 0;
      return;
    }
    if (touching && hit.t < this.when) {
      this.consider(Hit.Body, hit.t, hit.nx, hit.ny, hit.nz, i);
      this.along = hit.s;
    }
  }

  private overlaps(a: Vec3, b: Vec3, reach: number): boolean {
    const p = this.state.pos;
    const ex = b.x - a.x, ey = b.y - a.y, ez = b.z - a.z;
    const len2 = ex * ex + ey * ey + ez * ez;
    const s = len2 > 1e-12 ? Math.min(1, Math.max(0, ((p.x - a.x) * ex + (p.y - a.y) * ey + (p.z - a.z) * ez) / len2)) : 0;
    const dx = p.x - a.x - ex * s, dy = p.y - a.y - ey * s, dz = p.z - a.z - ez * s;
    return dx * dx + dy * dy + dz * dz < reach * reach;
  }

  /** Reports crossings of the goal line on the part of the slice that is really travelled. */
  private watchLine(f: number): void {
    const { pos: p, nextPos: q } = this.body;
    const z = p.z + (q.z - p.z) * f;
    if (!this.behind && z < 0) {
      const k = p.z > 0 ? p.z / (p.z - z) * f : 0;
      this.at.x = p.x + (q.x - p.x) * k;
      this.at.y = p.y + (q.y - p.y) * k;
      this.behind = true;
      this.inside = insideMouth(this.at.x, this.at.y);
      this.listeners.onCross?.(this.at, this.inside);
    } else if (this.behind && z > 0) {
      this.behind = false;
      this.inside = false;
      this.state.inNet = false;
    }
  }

  /** Applies the contact that ended the slice. Returns false when the ball got caught. */
  private respond(bodies: readonly MovingCapsule[], dt: number): boolean {
    const { body, listeners, point, nx, ny, nz } = this;
    const p = body.pos;
    switch (this.kind) {
      case Hit.Ground: {
        const speed = body.hitGround(this.state.inNet ? NET.floorRestitution : PHYSICS.ground.restitution);
        if (speed > PHYSICS.bounceEventSpeed) listeners.onBounce?.(set(point, p.x, 0, p.z), speed);
        return true;
      }
      case Hit.Frame: {
        const speed = body.bounce(nx, ny, nz, POST.restitution, POST.friction, 0, 0, 0);
        this.liftOff();
        if (speed > PHYSICS.bounceEventSpeed) {
          listeners.onPost?.(FRAME_BARS[this.index]!.part, set(point, p.x - nx * R, p.y - ny * R, p.z - nz * R), speed);
        }
        return true;
      }
      case Hit.Boards:
      case Hit.Edge:
        body.bounce(nx, ny, nz, BOARDS.restitution, BOARDS.friction, 0, 0, 0);
        this.liftOff();
        return true;
      case Hit.Bounds:
        body.bounce(nx, ny, nz, BOUNDS.restitution, BOUNDS.friction, 0, 0, 0);
        this.liftOff();
        return true;
      case Hit.Body:
        return this.touchBody(bodies[this.index]!, dt);
      default:
        return true;
    }
  }

  /** Leaves the grass when a contact threw the ball upwards. */
  private liftOff(): void {
    if (this.body.grounded && this.body.vel.y > 1e-6) this.body.grounded = false;
  }

  private touchBody(c: MovingCapsule, dt: number): boolean {
    const { body, bodyHit: h, nx, ny, nz, along: s, index } = this;
    const { pos: p, vel: v } = body;
    h.index = index;
    h.tag = c.tag;
    set(h.normal, nx, ny, nz);
    set(h.pos, p.x - nx * R, p.y - ny * R, p.z - nz * R);
    set(h.ballVel, v.x, v.y, v.z);
    const ax = c.a.x - c.prevA.x, ay = c.a.y - c.prevA.y, az = c.a.z - c.prevA.z;
    set(
      h.bodyVel,
      (ax + (c.b.x - c.prevB.x - ax) * s) / dt,
      (ay + (c.b.y - c.prevB.y - ay) * s) / dt,
      (az + (c.b.z - c.prevB.z - az) * s) / dt,
    );
    const rx = v.x - h.bodyVel.x, ry = v.y - h.bodyVel.y, rz = v.z - h.bodyVel.z;
    const speed = Math.sqrt(rx * rx + ry * ry + rz * rz);
    const cos = speed > 1e-6 ? (rx * nx + ry * ny + rz * nz) / speed : -1;
    h.offset = Math.sqrt(Math.max(0, 1 - cos * cos));
    const response = this.listeners.onBody?.(h);
    let mute: number = BODY.muteTime;
    if (!response) {
      body.bounce(nx, ny, nz, BODY.restitution, BODY.friction, h.bodyVel.x, h.bodyVel.y, h.bodyVel.z);
      mute = 0;
    } else if (response.type === 'hold') {
      this.hold(p);
      return false;
    } else if (response.type === 'deflect') {
      set(v, response.velocity.x, response.velocity.y, response.velocity.z);
      if (response.spin) set(body.spin, response.spin.x, response.spin.y, response.spin.z);
    } else {
      mute = Infinity;
    }
    if (index < MAX_BODIES) this.mute[index] = mute;
    this.liftOff();
    if (body.grounded) v.y = 0;
    return true;
  }

  /** Net pocket: implicit damped springs behind every panel, stiffer near laced edges, with a hard depth limit. */
  private pressNet(h: number): void {
    const { pos: p } = this.state;
    this.netFree += h;
    if (!this.behind) return;
    if (this.inside) {
      for (let i = 0; i < NET_PANELS.length; i++) {
        const n = NET_PANELS[i]!;
        const depth = n.nx * p.x + n.ny * p.y + n.nz * p.z - n.d + R;
        if (depth < NEAR_NET) continue;
        const limit = pocketDepth(n, p, 1);
        if (depth > Math.min(0, limit)) this.pushBack(h, n.nx, n.ny, n.nz, depth, limit);
      }
    } else {
      // From outside: the panel the ball is furthest beyond is the one it touches.
      let best = NET_PANELS[0]!;
      let clearance = -Infinity;
      for (let i = 0; i < NET_PANELS.length; i++) {
        const n = NET_PANELS[i]!;
        const c = n.nx * p.x + n.ny * p.y + n.nz * p.z - n.d;
        if (c > clearance) {
          clearance = c;
          best = n;
        }
      }
      if (R - clearance < NEAR_NET) return;
      const limit = pocketDepth(best, p, -1);
      if (R - clearance > Math.min(0, limit)) this.pushBack(h, -best.nx, -best.ny, -best.nz, R - clearance, limit);
    }
  }

  /** Pushes the ball back against direction n after its surface sank `depth` into the net; `limit` is a hard stop. */
  private pushBack(h: number, nx: number, ny: number, nz: number, depth: number, limit: number): void {
    const { pos: p, vel: v, spin: w } = this.state;
    if (this.netFree > NET.eventGap) {
      const speed = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
      if (this.inside) this.state.inNet = true;
      if (speed > NET.eventSpeed) this.listeners.onNet?.(set(this.point, p.x + nx * R, p.y + ny * R, p.z + nz * R), v);
    }
    this.netFree = 0;
    if (depth > limit) {
      const back = depth - limit;
      p.x -= nx * back;
      p.y = Math.max(R, p.y - ny * back);
      p.z -= nz * back;
    }
    const sink = Math.max(0, Math.min(depth, limit));
    const pocket = Math.max(limit, NET.tightest);
    const load = sink / pocket;
    const frequency = NET.frequency * Math.pow(NET.maxBulge / pocket, NET.edgeStiffness) * Math.sqrt(1 + NET.hardening * load * load);
    const vn = v.x * nx + v.y * ny + v.z * nz;
    const next = (vn - h * frequency * frequency * sink) / (1 + h * frequency * (2 * NET.dampingRatio + h * frequency));
    // The net only pushes, and it swallows most of the shot: it hands the ball back at a walking pace at most.
    const dv = Math.min(0, Math.max(next, Math.min(vn, -NET.release)) - vn);
    // The mesh wraps the ball: friction in proportion to the push stops it from skating along the panel.
    const tx = v.x - vn * nx, ty = v.y - vn * ny, tz = v.z - vn * nz;
    const slide = Math.sqrt(tx * tx + ty * ty + tz * tz);
    const keep = slide > 1e-9 ? Math.max(0, 1 + (NET.grip * dv) / slide) : 0;
    v.x = tx * keep + (vn + dv) * nx;
    v.y = ty * keep + (vn + dv) * ny;
    v.z = tz * keep + (vn + dv) * nz;
    const slow = 1 / (1 + h * NET.spinDecay);
    w.x *= slow;
    w.y *= slow;
    w.z *= slow;
    if (this.body.grounded) v.y = 0;
  }

  /** Turns the visible ball by the current spin. */
  private roll(dt: number): void {
    const { rot: q, spin: w } = this.state;
    const rate = Math.sqrt(w.x * w.x + w.y * w.y + w.z * w.z);
    if (rate < 1e-6) return;
    const half = rate * dt * 0.5;
    const k = Math.sin(half) / rate;
    const x = w.x * k, y = w.y * k, z = w.z * k, c = Math.cos(half);
    const qx = c * q.x + x * q.w + y * q.z - z * q.y;
    const qy = c * q.y + y * q.w + z * q.x - x * q.z;
    const qz = c * q.z + z * q.w + x * q.y - y * q.x;
    const qw = c * q.w - x * q.x - y * q.y - z * q.z;
    const n = 1 / Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw);
    q.x = qx * n;
    q.y = qy * n;
    q.z = qz * n;
    q.w = qw * n;
  }
}

function set(v: Vec3, x: number, y: number, z: number): Vec3 {
  v.x = x;
  v.y = y;
  v.z = z;
  return v;
}

function lerp(out: Vec3, a: Vec3, b: Vec3, t: number): void {
  out.x = a.x + (b.x - a.x) * t;
  out.y = a.y + (b.y - a.y) * t;
  out.z = a.z + (b.z - a.z) * t;
}
