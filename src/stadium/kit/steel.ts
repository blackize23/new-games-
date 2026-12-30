import { FINISH, type Batch, type P3 } from './Batch';
import { GLOW_RANGE } from './materials';
import type { BakedLight } from './light';
import type { StandPlace } from './stand';
import { random } from './random';

/** Batches a steel structure writes to. */
export interface SteelBatches { solid: Batch; glow: Batch; lamps: Batch }

/** Cantilever roof carried by trusses. Heights are measured at the bottom chord. */
export interface RoofSpec {
  from: number; to: number;
  /** Depth of the columns and of the leading edge (negative = over the pitch side). */
  back: number; front: number;
  backY: number; frontY: number;
  /** Truss height at the column and at the tip. */
  backH: number; frontH: number;
  /** Foot of the columns. */
  base: number;
  bay: number;
  panels: number;
  steel: string; sheet: string; fascia: string; stripe: string;
  /** Depths of the continuous strip lights, and their colour. */
  strips: readonly number[];
  stripColor: string;
  /** Radiance of the strips on the stand below. */
  stripPower: number;
  /** Floods along the leading edge per bay. */
  floods: number;
}

/** Exposed trusses, purlins, sheeting, a painted fascia, strip lights and small floods along the edge. */
export function buildRoof(out: SteelBatches, lights: BakedLight[], place: StandPlace, r: RoofSpec): void {
  const { solid, glow, lamps } = out;
  const base = place.y ?? 0;
  for (const b of [solid, glow, lamps]) b.at(place.x, base, place.z, place.yaw);
  const n = Math.max(1, Math.round((r.to - r.from) / r.bay));
  const bottom = (t: number): P3 => [0, r.backY + (r.frontY - r.backY) * t, -(r.back + (r.front - r.back) * t)];
  const top = (t: number): P3 => { const p = bottom(t); return [0, p[1] + r.backH + (r.frontH - r.backH) * t, p[2]]; };
  const move = (p: P3, x: number): P3 => [x, p[1], p[2]];
  for (let i = 0; i <= n; i++) {
    const x = r.from + ((r.to - r.from) * i) / n;
    solid.paint(r.steel, FINISH.paint);
    solid.tube(move(bottom(0), x), move(bottom(1), x), 0.11, 0.09, 4, false, 4);
    solid.tube(move(top(0), x), move(top(1), x), 0.11, 0.09, 4, false, 4);
    for (let k = 0; k <= r.panels; k++) {
      const t = k / r.panels;
      solid.tube(move(bottom(t), x), move(top(t), x), 0.055, 0.055, 4);
      if (k < r.panels) solid.tube(move(k % 2 ? top(t) : bottom(t), x), move(k % 2 ? bottom(t + 1 / r.panels) : top(t + 1 / r.panels), x), 0.05, 0.05, 4);
    }
    // Column: two legs with battens.
    for (const s of [-0.24, 0.24]) solid.box(x, (r.base + top(0)[1]) / 2, -r.back + s, 0.2, top(0)[1] - r.base, 0.12, 'xXzZ');
    for (let y = r.base + 1; y < top(0)[1]; y += 1.6) solid.tube([x, y, -r.back - 0.24], [x, y + 0.8, -r.back + 0.24], 0.035, 0.035, 4);
  }
  // Purlins and sheeting.
  const lanes = r.panels;
  const y = (t: number): number => top(t)[1] + 0.14;
  const cells = n * 2;
  for (let k = 0; k <= lanes; k++) {
    const p = top(k / lanes);
    solid.paint(r.steel, FINISH.paint, 0.8);
    solid.box((r.from + r.to) / 2, p[1] + 0.05, p[2], r.to - r.from + 1, 0.16, 0.08, 'yzZ');
  }
  for (let i = 0; i < n; i++) {
    const a = r.from + ((r.to - r.from) * i) / n - (i === 0 ? 0.5 : 0), b = r.from + ((r.to - r.from) * (i + 1)) / n + (i === n - 1 ? 0.5 : 0);
    // Every third bay has milky sheets, so the roof is a rhythm and not a lid.
    solid.paint(r.sheet, FINISH.paint, i % 3 === 1 ? 1.9 : 1);
    solid.quad([a, y(0), top(0)[2]], [b, y(0), top(0)[2]], [b, y(1), top(1)[2]], [a, y(1), top(1)[2]], undefined, 2, 5);
    solid.quad([a, y(1) + 0.06, top(1)[2]], [b, y(1) + 0.06, top(1)[2]], [b, y(0) + 0.06, top(0)[2]], [a, y(0) + 0.06, top(0)[2]]);
  }
  const tip = top(1), mid = (r.from + r.to) / 2, w = r.to - r.from + 1;
  solid.paint(r.fascia, FINISH.paint);
  solid.box(mid, tip[1] - 0.18, tip[2] + 0.12, w, 0.92, 0.1, 'xXyYzZ', cells);
  solid.paint(r.stripe, FINISH.paint);
  solid.box(mid, tip[1] - 0.46, tip[2] + 0.18, w, 0.12, 0.03, 'yYZ', cells);
  const cos = Math.cos(place.yaw), sin = Math.sin(place.yaw);
  for (const depth of r.strips) {
    const t = (depth - r.back) / (r.front - r.back);
    const p = bottom(t);
    glow.paint(r.stripColor, 5 / GLOW_RANGE);
    for (let i = 0; i < n; i++) {
      const a = r.from + ((r.to - r.from) * (i + 0.12)) / n, b = r.from + ((r.to - r.from) * (i + 0.88)) / n;
      glow.box((a + b) / 2, p[1] - 0.1, p[2], b - a, 0.05, 0.12, 'yzZxX');
      solid.paint(r.steel, FINISH.paint, 0.7);
      solid.box((a + b) / 2, p[1] - 0.03, p[2], b - a + 0.2, 0.08, 0.2, 'YzZ');
    }
    const at = (x: number): P3 => [place.x + x * cos + p[2] * sin, base + p[1] - 0.2, place.z - x * sin + p[2] * cos];
    const [a, b] = [at(r.from), at(r.to)];
    lights.push({ x: a[0], y: a[1], z: a[2], x2: b[0], y2: b[1], z2: b[2], color: r.stripColor, power: r.stripPower, reach: 6 });
  }
  const rnd = random(Math.round(place.x * 7 + place.z * 13));
  for (let i = 0; i < n * r.floods; i++) {
    const x = r.from + ((r.to - r.from) * (i + 0.5)) / (n * r.floods);
    floodlamp(solid, lamps, [x, tip[1] - 0.95, tip[2] + 0.1], [0, -0.62, 0.78], 0.2, 0.55 + 0.4 * rnd(), 0.55, r.steel);
  }
}

/** One lamp: a short can with a glowing lens looking along `n`. */
function floodlamp(solid: Batch, lamps: Batch, p: P3, n: P3, radius: number, strike: number, power: number, color: string): void {
  const depth = radius * 0.95;
  const back: P3 = [p[0] - n[0] * depth, p[1] - n[1] * depth, p[2] - n[2] * depth];
  solid.paint(color, FINISH.metal, 0.6);
  solid.tube(back, p, radius * 0.62, radius * 1.1, 8);
  solid.disc(back, [-n[0], -n[1], -n[2]], radius * 0.62, 8);
  lamps.paint('#ffffff');
  const first = lamps.vertices;
  lamps.disc([p[0] - n[0] * 0.02, p[1] - n[1] * 0.02, p[2] - n[2] * 0.02], n, radius * 1.02, 12);
  lamps.stamp(first, strike, power);
}

/** Lattice floodlight mast with a tilted lamp frame. */
export interface TowerSpec {
  x: number; z: number;
  /** Height of the centre of the lamp frame. */
  height: number;
  /** Point the lamps look at. */
  aim: P3;
  columns: number; rows: number;
  steel: string; accent: string;
  /** When this tower strikes during power-on, 0..1. */
  strike: number;
}

/** Builds a mast and returns the world position of its lamp frame. */
export function buildTower(out: SteelBatches, t: TowerSpec): P3 {
  const { solid, lamps } = out;
  const yaw = Math.atan2(t.aim[0] - t.x, t.aim[2] - t.z);
  solid.at(t.x, 0, t.z, yaw);
  lamps.at(t.x, 0, t.z, yaw);
  const top = t.height - t.rows * 0.3;
  const wide = 1.15, slim = 0.5;
  const half = (y: number): number => wide + (slim - wide) * (y / top);
  solid.paint(t.steel, FINISH.paint);
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  for (const [sx, sz] of corners) solid.tube([sx * wide, 0, sz * wide], [sx * slim, top + 1.6, sz * slim], 0.1, 0.07, 6);
  const levels = 9;
  for (let i = 0; i < levels; i++) {
    const y0 = (top * i) / levels, y1 = (top * (i + 1)) / levels;
    const a = half(y0), b = half(y1);
    for (let k = 0; k < 4; k++) {
      const p = corners[k]!, q = corners[(k + 1) % 4]!;
      solid.tube([p[0] * b, y1, p[1] * b], [q[0] * b, y1, q[1] * b], 0.035, 0.035, 4);
      const [m, n] = i % 2 ? [p, q] : [q, p];
      solid.tube([m[0] * a, y0, m[1] * a], [n[0] * b, y1, n[1] * b], 0.035, 0.035, 4);
    }
  }
  solid.paint('#5a5f64', FINISH.concrete);
  solid.box(0, 0.4, 0, 3.4, 0.8, 3.4, 'xXYzZ');
  // Service platform with a rail.
  solid.paint(t.accent, FINISH.paint);
  const deck = top - 0.4, span = t.columns * 0.4 + 0.5;
  solid.box(0, deck, 0.2, span * 2, 0.08, 1.7);
  for (const s of [-1, 1]) {
    solid.tube([s * span, deck, 1], [s * span, deck + 1, 1], 0.03, 0.03, 4);
    solid.tube([s * span, deck + 1, 1], [s * span, deck + 1, -0.6], 0.03, 0.03, 4);
  }
  solid.tube([-span, deck + 1, 1], [span, deck + 1, 1], 0.03, 0.03, 4);
  // Lamp frame, leaning over the pitch.
  const distance = Math.hypot(t.aim[0] - t.x, t.aim[2] - t.z);
  const pitch = Math.atan2(t.height - t.aim[1], distance);
  const n: P3 = [0, -Math.sin(pitch), Math.cos(pitch)];
  const up: P3 = [0, Math.cos(pitch), Math.sin(pitch)];
  const pitchX = 0.8, pitchY = 0.78;
  const centre: P3 = [0, t.height, 0.7];
  const at = (u: number, v: number, w: number): P3 => [u, centre[1] + up[1] * v + n[1] * w, centre[2] + up[2] * v + n[2] * w];
  const hw = (t.columns * pitchX) / 2, hh = (t.rows * pitchY) / 2;
  solid.paint(t.steel, FINISH.paint, 0.8);
  for (let j = 0; j <= t.rows; j++) solid.tube(at(-hw, j * pitchY - hh, -0.3), at(hw, j * pitchY - hh, -0.3), 0.05, 0.05, 4);
  for (let i = 0; i <= t.columns; i += 2) solid.tube(at(i * pitchX - hw, -hh, -0.34), at(i * pitchX - hw, hh, -0.34), 0.055, 0.055, 4);
  for (const s of [-1, 1]) solid.tube([s * slim, top + 1.4, 0], at(s * slim, 0, -0.35), 0.07, 0.07, 4);
  const rnd = random(Math.round(t.x * 31 + t.z));
  for (let j = 0; j < t.rows; j++) {
    for (let i = 0; i < t.columns; i++) {
      const p = at((i + 0.5) * pitchX - hw, (j + 0.5) * pitchY - hh, 0);
      floodlamp(solid, lamps, p, n, 0.31, t.strike + 0.12 * rnd(), 0.8 + 0.2 * rnd(), t.steel);
    }
  }
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [t.x + centre[2] * s, t.height, t.z + centre[2] * c];
}
