import { FINISH, type Batch, type P3 } from './Batch';
import { GLOW_RANGE } from './materials';
import type { BakedLight } from './light';

/** Real size of a forty-foot box, m. */
export const CONTAINER = { length: 12.2, height: 2.6, width: 2.44 } as const;

/** Shipping container centred on x, standing on y, long side along local x, front face at z. `ribs` corrugates the front. */
export function container(b: Batch, x: number, y: number, z: number, length: number, color: string, ribs: boolean): void {
  const { height: h, width: w } = CONTAINER;
  b.paint(color, FINISH.paint);
  b.box(x, y + h / 2, z - w / 2, length, h, w, ribs ? 'xXYz' : 'xXYzZ', 2);
  if (ribs) {
    // Corrugation: alternating flats and flanks are enough to catch the light.
    const n = Math.round(length / 0.56), step = (length - 0.24) / n;
    for (let i = 0; i < n; i++) {
      const x0 = x - length / 2 + 0.12 + i * step, x1 = x0 + step * 0.5, x2 = x0 + step * 0.62, x3 = x0 + step * 0.88, x4 = x0 + step;
      const [lo, hi, f, r] = [y + 0.16, y + h - 0.14, z - 0.02, z - 0.1];
      b.quad([x0, lo, f], [x1, lo, f], [x1, hi, f], [x0, hi, f]);
      b.quad([x1, lo, f], [x2, lo, r], [x2, hi, r], [x1, hi, f]);
      b.quad([x2, lo, r], [x3, lo, r], [x3, hi, r], [x2, hi, r]);
      b.quad([x3, lo, r], [x4, lo, f], [x4, hi, f], [x3, hi, r]);
    }
  }
  // Frame and corner castings.
  b.paint(color, FINISH.paint, 0.62);
  for (const yy of [y + 0.08, y + h - 0.07]) b.box(x, yy, z, length, 0.16, 0.05, 'yYZ');
  for (const s of [-1, 1]) b.box(x + s * (length / 2 - 0.06), y + h / 2, z, 0.14, h, 0.05, 'xXZ');
}

/**
 * Ship-to-shore gantry crane: portal legs, boom over the water, machine house, hoist ropes and working lights. The boom
 * points to local -Z. Returns the world position of its lamps.
 */
export function gantryCrane(solid: Batch, glow: Batch, x: number, z: number, yaw: number, scale: number, color: string, trolley: number): P3[] {
  const k = scale, cos = Math.cos(yaw), sin = Math.sin(yaw);
  solid.at(x, 0, z, yaw);
  glow.at(x, 0, z, yaw);
  solid.paint(color, FINISH.paint);
  const w = 9 * k, d = 10 * k, deck = 25 * k;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      solid.tube([sx * w, 0, sz * d], [sx * w * 0.86, deck, sz * d * 0.8], 0.75 * k, 0.6 * k, 4);
      solid.box(sx * w, 0.6 * k, sz * d, 2.4 * k, 1.2 * k, 4 * k);
    }
    solid.tube([sx * w * 0.95, 9 * k, -d * 0.93], [sx * w * 0.95, 9 * k, d * 0.93], 0.5 * k, 0.5 * k, 4);
    solid.tube([sx * w * 0.95, 9 * k, d * 0.93], [sx * w * 0.86, deck, -d * 0.8], 0.4 * k, 0.4 * k, 4);
    solid.tube([sx * w * 0.86, deck, -d], [sx * w * 0.86, deck, d], 0.55 * k, 0.55 * k, 4);
    // Mast that carries the boom stays.
    solid.tube([sx * 3 * k, deck, -d * 0.7], [0, 41 * k, -d * 0.7], 0.45 * k, 0.4 * k, 4);
  }
  for (const sz of [-1, 1]) solid.tube([-w * 0.86, deck, sz * d * 0.8], [w * 0.86, deck, sz * d * 0.8], 0.6 * k, 0.6 * k, 4);
  const tip = -46 * k, tail = 17 * k;
  for (const sx of [-1, 1]) {
    solid.tube([sx * 1.6 * k, deck + 1.2 * k, tip], [sx * 1.6 * k, deck + 1.2 * k, tail], 0.42 * k, 0.42 * k, 4);
    solid.tube([sx * 1.6 * k, deck + 3.4 * k, tip], [sx * 1.6 * k, deck + 3.4 * k, tail], 0.26 * k, 0.26 * k, 4);
  }
  const bays = 18;
  for (let i = 0; i < bays; i++) {
    const a = tip + ((tail - tip) * i) / bays, c = tip + ((tail - tip) * (i + 1)) / bays;
    for (const sx of [-1, 1]) solid.tube([sx * 1.6 * k, deck + (i % 2 ? 3.4 : 1.2) * k, a], [sx * 1.6 * k, deck + (i % 2 ? 1.2 : 3.4) * k, c], 0.16 * k, 0.16 * k, 3);
    solid.tube([-1.6 * k, deck + 1.2 * k, a], [1.6 * k, deck + 1.2 * k, a], 0.16 * k, 0.16 * k, 3);
  }
  for (const zz of [tip + 4 * k, tip + 20 * k, tail - 2 * k]) solid.tube([0, 41 * k, -d * 0.7], [0, deck + 3.4 * k, zz], 0.15 * k, 0.15 * k, 3);
  // Machine house, trolley, spreader with its box.
  solid.paint('#d9dfe2', FINISH.paint, 0.8);
  solid.box(0, deck + 4.4 * k, tail - 6 * k, 5 * k, 3.6 * k, 8 * k);
  const tz = tip + (tail - tip) * trolley;
  solid.box(0, deck - 0.6 * k, tz, 3.4 * k, 1.8 * k, 3 * k);
  solid.paint('#2a3036', FINISH.metal);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) solid.tube([sx * 1.3 * k, deck - 1.4 * k, tz + sz * 0.9 * k], [sx * 1.3 * k, deck - 11 * k, tz + sz * 0.9 * k], 0.05 * k, 0.05 * k, 3);
  container(solid, 0, deck - 11 * k - CONTAINER.height, tz + CONTAINER.width / 2, CONTAINER.length * 0.5, '#c4481f', false);
  // Working lights and red beacons.
  const lamps: P3[] = [];
  glow.paint('#ffe6b8', 12 / GLOW_RANGE);
  for (const zz of [tip + 1 * k, tip + 12 * k, tip + 24 * k, tip + 36 * k, tail - 8 * k]) {
    glow.box(0, deck + 0.6 * k, zz, 1.5 * k, 0.4 * k, 0.5 * k);
    lamps.push([x + zz * sin, deck + 0.6 * k, z + zz * cos]);
  }
  for (const sx of [-1, 1]) glow.box(sx * w * 0.88, deck - 1.2 * k, d * 0.8 + 0.7 * k, 1.1 * k, 0.6 * k, 0.4 * k);
  glow.paint('#ff3a20', 9 / GLOW_RANGE);
  glow.box(0, 41.8 * k, -d * 0.7, 0.8 * k, 0.8 * k, 0.8 * k);
  glow.box(0, deck + 4.2 * k, tip, 0.7 * k, 0.7 * k, 0.7 * k);
  return lamps;
}

/** Feeder ship lying along local x, bow at +x: flared hull, deck cargo between bridge and foremast, working lights. */
export function cargoShip(solid: Batch, glow: Batch, x: number, z: number, length: number, hull: string, colors: readonly string[], pick: () => number): P3[] {
  solid.at(x, 0, z);
  glow.at(x, 0, z);
  const half = length / 2, h = 6.6, beam = 13;
  // Hull: a boot stripe at the waterline, a sheer that rises towards the bow and a raked stem.
  const sheer = (t: number): number => h + 21 * Math.max(0, t - 0.6) ** 2;
  const n = 16;
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [i / n, (i + 1) / n];
    const at = (t: number, y: number): P3 => {
      const rise = (y + 1.6) / (h + 1.6);
      const bow = Math.max(0, t - 0.72) / 0.28;
      return [-half + 3 * (1 - rise) * (1 - t) + t * length + bow * rise * 7.5, y, -beam * 0.5 * bow ** 1.7 * (1.15 - 0.5 * rise)];
    };
    solid.paint('#1c2a33', FINISH.paint);
    solid.quad(at(t0, -1.6), at(t1, -1.6), at(t1, 0.7), at(t0, 0.7));
    solid.paint('#d9dfe2', FINISH.paint, 0.7);
    solid.quad(at(t0, 0.7), at(t1, 0.7), at(t1, 1), at(t0, 1));
    // Strakes of plate: every sheet has weathered in its own way, with a rubbing band at half height.
    const mid = (t: number, k: number): P3 => at(t, 1 + (sheer(t) - 1) * k);
    for (const [k0, k1, wear] of [[0, 0.34, 0.8], [0.34, 0.68, 1], [0.68, 1, 1.18]] as const) {
      solid.paint(hull, FINISH.paint, wear * (0.86 + 0.28 * ((i * 7 + Math.round(k0 * 9)) % 5) * 0.25));
      solid.quad(mid(t0, k0), mid(t1, k0), mid(t1, k1), mid(t0, k1));
    }
    solid.paint('#e2b24a', FINISH.paint, 0.75);
    const [p, q] = [mid(t0, 0.66), mid(t1, 0.66)];
    solid.quad([p[0], p[1], p[2] + 0.12], [q[0], q[1], q[2] + 0.12], [q[0], q[1] + 0.3, q[2] + 0.12], [p[0], p[1] + 0.3, p[2] + 0.12]);
    solid.paint('#d9dfe2', FINISH.paint, 0.8);
    solid.quad(at(t0, sheer(t0)), at(t1, sheer(t1)), [at(t1, sheer(t1))[0], sheer(t1) + 0.9, at(t1, sheer(t1))[2]], [at(t0, sheer(t0))[0], sheer(t0) + 0.9, at(t0, sheer(t0))[2]]);
  }
  solid.quad([-half, h, -beam], [-half, h, 0], [half, h, 0], [half, h, -beam]);
  // Livery of the line: leaning bands amidships, calm enough to stay behind a net.
  for (const [from, width, css, gain] of [[2, 4.4, '#17405a', 1], [7.2, 1.1, '#d9dfe2', 0.5], [-20.5, 4.4, '#17405a', 1], [-15.3, 1.1, '#d9dfe2', 0.5]] as const) {
    solid.paint(css, FINISH.paint, gain);
    solid.quad([from, 1.05, 0.08], [from + width, 1.05, 0.08], [from + width + 2.6, h, 0.08], [from + 2.6, h, 0.08], undefined, 2, 3);
  }
  const bridge = -half + 6.5;
  const step = CONTAINER.length * 0.5 + 0.3;
  const columns = Math.floor((length - 19) / step);
  for (let i = 0; i < columns; i++) {
    const stack = i === columns - 1 ? 1 : 2 + Math.floor(pick() * 2);
    for (let j = 0; j < stack; j++) container(solid, bridge + 8.6 + i * step, h + 0.3 + j * (CONTAINER.height + 0.04), -0.7, CONTAINER.length * 0.5, colors[Math.floor(pick() * colors.length)]!, false);
  }
  // Accommodation, funnel and the masts that make a ship a ship at any distance.
  solid.paint('#dfe4e6', FINISH.paint, 0.85);
  solid.box(bridge, h + 4.6, -beam / 2, 8, 9.2, beam - 2, 'xXYZ', 3);
  solid.box(bridge + 0.6, h + 10.3, -beam / 2 + 0.4, 10, 2.3, beam, 'xXyYZ', 3);
  solid.paint('#c4481f', FINISH.paint);
  solid.box(bridge - 2.4, h + 13, -beam / 2, 2.8, 3.8, 3);
  solid.paint('#20262b', FINISH.paint);
  solid.box(bridge - 2.4, h + 15.2, -beam / 2, 2.9, 0.8, 3.1);
  solid.paint('#c9d1d5', FINISH.metal);
  solid.tube([bridge + 2.6, h + 11.4, -3], [bridge + 2.6, h + 17, -3], 0.16, 0.08, 5);
  solid.tube([half - 1, h + 1, -4], [half - 0.4, h + 10.5, -4], 0.2, 0.1, 5);
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 4; i++) {
      if (pick() < 0.3) continue;
      glow.paint('#ffd49a', (0.7 + pick()) / GLOW_RANGE);
      const wx = bridge - 2.7 + i * 1.8, wy = h + 1.6 + j * 2.6;
      glow.quad([wx - 0.5, wy, -0.95], [wx + 0.5, wy, -0.95], [wx + 0.5, wy + 1, -0.95], [wx - 0.5, wy + 1, -0.95]);
    }
  }
  glow.paint('#bfe0ff', 1.1 / GLOW_RANGE);
  glow.quad([bridge - 3.8, h + 10, 0.42], [bridge + 5, h + 10, 0.42], [bridge + 5, h + 11, 0.42], [bridge - 3.8, h + 11, 0.42]);
  glow.paint('#fff1d0', 9 / GLOW_RANGE);
  const lamps: P3[] = [];
  for (const [lx, ly] of [[bridge + 4.4, h + 9], [0, h + 8.6], [half - 0.6, h + 9.6]] as const) { glow.box(lx, ly, -2.6, 0.55, 0.4, 0.4); lamps.push([x + lx, ly, z - 2.6]); }
  glow.paint('#ff3a20', 9 / GLOW_RANGE).box(bridge + 2.6, h + 17.2, -3, 0.4, 0.4, 0.4);
  return lamps;
}

/** Quay lamp post with a sodium head; returns the lamp position. */
export function quayLamp(solid: Batch, glow: Batch, lights: BakedLight[], x: number, z: number, height: number, color: string): P3 {
  solid.at(x, 0, z);
  glow.at(x, 0, z);
  solid.paint('#39424a', FINISH.paint);
  solid.tube([0, 0, 0], [0, height, 0], 0.11, 0.07, 6);
  solid.tube([0, height, 0], [0, height + 0.3, 1.3], 0.05, 0.05, 4);
  solid.box(0, height + 0.32, 1.5, 0.3, 0.12, 0.7);
  glow.paint(color, 11 / GLOW_RANGE);
  glow.box(0, height + 0.24, 1.5, 0.24, 0.05, 0.6);
  lights.push({ x, y: height, z: z + 1.4, color, power: 1.7, reach: 5 });
  return [x, height, z + 1.5];
}
