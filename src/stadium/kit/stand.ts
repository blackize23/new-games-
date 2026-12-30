import { FINISH, type Batch, type P3 } from './Batch';
import type { BakedLight } from './light';

/** Receives one spectator place in world space. */
export interface SeatSink {
  readonly data: number[];
  readonly sector: number[];
}

/** Doorway in the rake: `rows` rows starting at `row` are cut out around `x`. */
export interface Vomitory { x: number; row: number; rows: number; width: number }

/** One rake of seats. Depths grow away from the pitch, heights from the ground. */
export interface TierSpec {
  /** Extent along the stand, m. */
  from: number; to: number;
  /** Distance from the front of the stand to the first row. */
  depth: number;
  /** Floor of the first row. */
  y: number;
  rows: number; rise: number; tread: number;
  /** Distance between seats. */
  pitch: number;
  /** Centres of the stairways. */
  aisles: readonly number[];
  vomitories: readonly Vomitory[];
  /** Openings left in the first rows for something else (players' tunnel): ends along the stand and rows removed. */
  gaps?: readonly { from: number; to: number; rows: number }[];
  /** Bottom of the front wall and of the flanks. */
  base: number;
  /** First line of the seat mosaic. */
  mosaicRow: number;
  /** Rail-seat terrace: a rail in front of every other row. */
  terrace: boolean;
  sector(x: number, row: number): 0 | 1 | 2;
  /** Scaffolding instead of a solid body: no flanks and no front wall. */
  open?: boolean;
}

/** Colours of the concrete parts of a stand. */
export interface StandPaint { concrete: string; wall: string; nosing: string; rail: string; mouth: string }

/** Where a side of the ground stands: origin on the front edge, spectators look along local +Z. */
export interface StandPlace { x: number; y?: number; z: number; yaw: number }

const AISLE = 1.3;
/** Longest cell along a stand: baked light needs a vertex this often. */
const CELL = 4;

/** Parts of [from, to] outside the holes, longer than `min`. */
export function spans(from: number, to: number, holes: readonly (readonly [number, number])[], min = 0.4): [number, number][] {
  const out: [number, number][] = [];
  let x = from;
  for (const [a, b] of [...holes].sort((p, q) => p[0] - q[0])) {
    if (a - x > min) out.push([x, Math.min(a, to)]);
    x = Math.max(x, b);
  }
  if (to - x > min) out.push([x, to]);
  return out;
}

/** Evenly spaced positions strictly inside [from, to], one every `every` metres or a little less. */
export function spaced(from: number, to: number, every: number): number[] {
  const n = Math.max(1, Math.ceil((to - from) / every));
  return Array.from({ length: n - 1 }, (_, i) => from + ((to - from) * (i + 1)) / n);
}

/** Builds a rake: steps, stairways, doorways with a lit passage, flanks, seats and spectator places. */
export function buildTier(solid: Batch, seats: Batch, glow: Batch, sink: SeatSink, lights: BakedLight[], place: StandPlace, tier: TierSpec, paint: StandPaint): void {
  const { depth, rows, rise, tread, from, to } = tier;
  const frontZ = (r: number): number => -(depth + r * tread);
  const floor = (r: number): number => tier.y + r * rise;
  const cos = Math.cos(place.yaw), sin = Math.sin(place.yaw);
  const baseY = place.y ?? 0;
  for (const b of [solid, seats, glow]) b.at(place.x, baseY, place.z, place.yaw);

  for (let r = 0; r < rows; r++) {
    const y = floor(r), z0 = frontZ(r), z1 = frontZ(r + 1);
    const doors = tier.vomitories.filter((v) => r >= v.row && r < v.row + v.rows).map((v) => [v.x - v.width / 2 - 0.16, v.x + v.width / 2 + 0.16] as const);
    for (const g of tier.gaps ?? []) if (r < g.rows) doors.push([g.from, g.to]);
    solid.paint(paint.concrete, FINISH.concrete);
    for (const [a, b] of spans(from, to, doors)) {
      const cells = Math.ceil((b - a) / CELL);
      if (r > 0) solid.quad([a, y - rise, z0], [b, y - rise, z0], [b, y, z0], [a, y, z0], undefined, cells);
      solid.quad([a, y, z0], [b, y, z0], [b, y, z1], [a, y, z1], undefined, cells);
    }
    for (const a of tier.aisles) {
      if (doors.some(([p, q]) => a > p && a < q) || r === rows - 1) continue;
      const mid = (z0 + z1) / 2;
      solid.paint(paint.concrete, FINISH.concrete, 1.25);
      solid.quad([a - AISLE / 2, y + rise / 2, mid], [a + AISLE / 2, y + rise / 2, mid], [a + AISLE / 2, y + rise / 2, z1], [a - AISLE / 2, y + rise / 2, z1]);
      solid.quad([a - AISLE / 2, y, mid], [a + AISLE / 2, y, mid], [a + AISLE / 2, y + rise / 2, mid], [a - AISLE / 2, y + rise / 2, mid]);
      // Painted edges make the stairways read as light ladders from the pitch.
      solid.paint(paint.nosing, FINISH.paint);
      solid.box(a, y + rise / 2 + 0.006, mid - 0.03, AISLE, 0.02, 0.07, 'YZ');
      solid.box(a, y + 0.006, z0 - 0.03, AISLE, 0.02, 0.07, 'YZ');
    }
    const row = tier.mosaicRow + r;
    seats.paint('#fff');
    const holes = [...tier.aisles.map((a) => [a - AISLE / 2, a + AISLE / 2] as const), ...doors];
    for (const [a, b] of spans(from + 0.25, to - 0.25, holes)) {
      const n = Math.floor((b - a) / tier.pitch);
      if (n < 1) continue;
      const x0 = (a + b) / 2 - (n * tier.pitch) / 2;
      seatStrip(seats, x0, n, tier.pitch, y, z0, tread, Math.round((x0 - from) / tier.pitch), row);
      if (tier.terrace && r % 2 === 0 && r > 0) {
        solid.paint(paint.rail, FINISH.metal);
        solid.tube([x0, y + 0.94, z0 + 0.03], [x0 + n * tier.pitch, y + 0.94, z0 + 0.03], 0.022, 0.022, 4);
        for (let k = 0; k <= n; k += 4) solid.tube([x0 + k * tier.pitch, y, z0 + 0.03], [x0 + k * tier.pitch, y + 0.94, z0 + 0.03], 0.018, 0.018, 3);
      }
      for (let i = 0; i < n; i++) {
        const x = x0 + (i + 0.5) * tier.pitch, z = z0 - tread * 0.42;
        sink.data.push(place.x + x * cos + z * sin, baseY + y, place.z - x * sin + z * cos, place.yaw);
        sink.sector.push(tier.sector(x, r));
      }
    }
  }
  for (const a of tier.aisles) handrails(solid, tier, a, paint.rail);
  for (const v of tier.vomitories) doorway(solid, glow, lights, place, tier, v, paint);
  if (tier.open) scaffold(solid, tier, paint.rail); else flanks(solid, tier, paint.wall);
  // Front wall down to the base.
  if (tier.y > tier.base && !tier.open) {
    solid.paint(paint.wall, FINISH.paint);
    for (const [a, b] of spans(from, to, (tier.gaps ?? []).map((g) => [g.from, g.to] as const))) {
      solid.quad([a, tier.base, frontZ(0)], [b, tier.base, frontZ(0)], [b, tier.y, frontZ(0)], [a, tier.y, frontZ(0)], undefined, Math.ceil((b - a) / 2.5), 2);
    }
  }
  // The step above a gap closes with a parapet.
  for (const g of tier.gaps ?? []) {
    const z = frontZ(g.rows), top = floor(g.rows);
    solid.paint(paint.wall, FINISH.paint);
    solid.box((g.from + g.to) / 2, top + 0.2, z + 0.08, g.to - g.from, 1.4, 0.16, 'xXyYzZ', 2);
  }
}

function seatStrip(b: Batch, x0: number, n: number, pitch: number, y: number, z0: number, tread: number, first: number, row: number): void {
  const x1 = x0 + n * pitch;
  const back = z0 - tread * 0.72, u0 = first, u1 = first + n;
  const cells = Math.ceil((x1 - x0) / CELL);
  const strip = (p: P3, q: P3, v0: number, v1: number): void => {
    const s = b.vertices;
    b.quad([x0, p[1], p[2]], [x1, p[1], p[2]], [x1, q[1], q[2]], [x0, q[1], q[2]], [u0, v0, u1, v1], cells);
    b.stamp(s, row / 255);
  };
  strip([0, y + 0.36, back + 0.42], [0, y + 0.43, back + 0.41], -1, -0.85);
  strip([0, y + 0.43, back + 0.41], [0, y + 0.4, back + 0.02], -0.85, 0);
  strip([0, y + 0.4, back + 0.02], [0, y + 0.84, back - 0.1], 0, 1);
}

function handrails(b: Batch, tier: TierSpec, x: number, color: string): void {
  b.paint(color, FINISH.metal);
  for (let r = 1; r + 2 < tier.rows; r += 4) {
    if (tier.vomitories.some((v) => Math.abs(v.x - x) < v.width && r + 3 > v.row && r < v.row + v.rows + 1)) continue;
    const z0 = -(tier.depth + (r + 0.3) * tier.tread), z1 = -(tier.depth + (r + 2.3) * tier.tread);
    const y0 = tier.y + r * tier.rise, y1 = y0 + 2 * tier.rise;
    b.path([[x, y0, z0], [x, y0 + 0.95, z0], [x, y1 + 0.95, z1], [x, y1, z1]], 0.026, 4);
  }
}

/** Passage under the rake: parapets, lintel, side walls and a bright interior. */
function doorway(solid: Batch, glow: Batch, lights: BakedLight[], place: StandPlace, tier: TierSpec, v: Vomitory, paint: StandPaint): void {
  const y0 = tier.y + v.row * tier.rise, y1 = tier.y + (v.row + v.rows) * tier.rise;
  const z0 = -(tier.depth + v.row * tier.tread), z1 = -(tier.depth + (v.row + v.rows) * tier.tread);
  const back = z1 - 3;
  const top = Math.min(y1 - 0.1, y0 + 2.25);
  solid.paint(paint.wall, FINISH.paint);
  for (const s of [-1, 1] as const) {
    const xi = v.x + s * v.width / 2, xo = xi + s * 0.16;
    const rail = 0.85;
    const face = (x: number, side: number): void => {
      const a: P3 = [x, y0, z0], b: P3 = [x, y0, z1], c: P3 = [x, y1 + rail, z1], d: P3 = [x, y0 + rail, z0];
      if (side > 0) solid.quad(a, b, c, d); else solid.quad(b, a, d, c);
    };
    face(xi, -s);
    face(xo, s);
    const l = Math.min(xi, xo), r = Math.max(xi, xo);
    solid.quad([l, y0 + rail, z0], [r, y0 + rail, z0], [r, y1 + rail, z1], [l, y1 + rail, z1]);
    solid.quad([l, y0, z0], [r, y0, z0], [r, y0 + rail, z0], [l, y0 + rail, z0]);
    // Inside of the passage.
    if (s < 0) solid.quad([xi, y0, z1], [xi, y0, back], [xi, top, back], [xi, top, z1], undefined, 3);
    else solid.quad([xi, y0, back], [xi, y0, z1], [xi, top, z1], [xi, top, back], undefined, 3);
  }
  const [xa, xb] = [v.x - v.width / 2, v.x + v.width / 2];
  solid.quad([xa, top, z1], [xb, top, z1], [xb, y1 + 0.85, z1], [xa, y1 + 0.85, z1], undefined, 2);
  solid.box(v.x, y1 + 0.87, z1 - 0.08, v.width + 0.32, 0.05, 0.2, 'YZ');
  // The passage turns at its end: a dark dado under a pale wall with a sign on it.
  const dado = y0 + (top - y0) * 0.5;
  solid.quad([xa, y0, back], [xb, y0, back], [xb, dado, back], [xa, dado, back], undefined, 2, 1);
  solid.paint(paint.mouth, FINISH.paint, 0.4);
  solid.quad([xa, dado, back], [xb, dado, back], [xb, top, back], [xa, top, back], undefined, 2, 1);
  solid.quad([xa, top, back], [xb, top, back], [xb, top, z1], [xa, top, z1], undefined, 1, 3);
  solid.paint(paint.concrete, FINISH.concrete, 1.3);
  solid.quad([xa, y0, z0], [xb, y0, z0], [xb, y0, back], [xa, y0, back], undefined, 1, 5);
  glow.paint('#ffd9a0', 0.15);
  glow.box(v.x, top - 0.05, z1 - 1.3, v.width * 0.62, 0.06, 0.16, 'yzZ');
  const cos = Math.cos(place.yaw), sin = Math.sin(place.yaw), z = z1 - 1.1;
  lights.push({ x: place.x + v.x * cos + z * sin, y: (place.y ?? 0) + top - 0.25, z: place.z - v.x * sin + z * cos, color: '#ffc27a', power: 3.4, reach: 2.6 });
}

function flanks(b: Batch, tier: TierSpec, color: string): void {
  b.paint(color, FINISH.paint, 0.8);
  for (let r = 0; r < tier.rows; r++) {
    const y = tier.y + r * tier.rise, z0 = -(tier.depth + r * tier.tread), z1 = z0 - tier.tread;
    b.quad([tier.from, tier.base, z1], [tier.from, tier.base, z0], [tier.from, y, z0], [tier.from, y, z1]);
    b.quad([tier.to, tier.base, z0], [tier.to, tier.base, z1], [tier.to, y, z1], [tier.to, y, z0]);
  }
}

/** Tube-and-clamp frame that carries a temporary stand: only its ends and its front row can be seen. */
function scaffold(b: Batch, tier: TierSpec, color: string): void {
  b.paint(color, FINISH.metal, 0.75);
  const z = (r: number): number => -(tier.depth + r * tier.tread) - 0.06;
  const y = (r: number): number => tier.y + r * tier.rise - 0.04;
  const xs = [tier.from, ...spaced(tier.from, tier.to, 2.5), tier.to];
  for (const x of xs) {
    b.tube([x, tier.base, z(0)], [x, y(0), z(0)], 0.03, 0.03, 4);
    if (x !== tier.from && x !== tier.to) continue;
    for (let r = 2; r <= tier.rows; r += 2) {
      b.tube([x, tier.base, z(r)], [x, y(Math.min(r, tier.rows - 1)), z(r)], 0.03, 0.03, 4);
      b.tube([x, tier.base, z(r - 2)], [x, y(Math.min(r, tier.rows - 1)), z(r)], 0.024, 0.024, 4);
    }
    b.tube([x, y(0), z(0)], [x, y(tier.rows - 1), z(tier.rows - 1)], 0.045, 0.045, 4);
  }
  for (let i = 1; i < xs.length; i += 2) b.tube([xs[i - 1]!, tier.base, z(0)], [xs[i]!, y(0), z(0)], 0.022, 0.022, 4);
}

/** Post-and-rail fence along local x at depth `z`, standing on height `y`. */
export function railing(b: Batch, x0: number, x1: number, y: number, z: number, color: string, height = 1.05, every = 1.9): void {
  b.paint(color, FINISH.metal);
  const n = Math.max(1, Math.round((x1 - x0) / every));
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    b.tube([x, y, z], [x, y + height, z], 0.026, 0.026, 4);
  }
  b.tube([x0, y + height, z], [x1, y + height, z], 0.034, 0.034, 5, false, Math.ceil((x1 - x0) / CELL));
  b.tube([x0, y + height * 0.55, z], [x1, y + height * 0.55, z], 0.018, 0.018, 4);
}
