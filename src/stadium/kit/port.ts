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
 * points to world -Z, or to +Z when `dir` is -1. Returns the position of its lamps.
 */
export function gantryCrane(solid: Batch, glow: Batch, x: number, z: number, dir: 1 | -1, scale: number, color: string, trolley: number): P3[] {
  const k = scale, yaw = dir === 1 ? 0 : Math.PI;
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
    lamps.push([x, deck + 0.6 * k, z + dir * zz]);
  }
  for (const sx of [-1, 1]) glow.box(sx * w * 0.88, deck - 1.2 * k, d * 0.8 + 0.7 * k, 1.1 * k, 0.6 * k, 0.4 * k);
  glow.paint('#ff3a20', 9 / GLOW_RANGE);
  glow.box(0, 41.8 * k, -d * 0.7, 0.8 * k, 0.8 * k, 0.8 * k);
  glow.box(0, deck + 4.2 * k, tip, 0.7 * k, 0.7 * k, 0.7 * k);
  return lamps;
}

/** Container ship lying along local x: hull, deck cargo, bridge with lit windows. */
export function cargoShip(solid: Batch, glow: Batch, x: number, z: number, length: number, hull: string, colors: readonly string[], pick: () => number, ribs: boolean): void {
  solid.at(x, 0, z);
  glow.at(x, 0, z);
  const half = length / 2, h = 9, beam = 16;
  solid.paint('#7a2a1c', FINISH.paint);
  solid.quad([-half + 6, -1.6, 0], [half - 3, -1.6, 0], [half - 3, 0.6, 0], [-half + 6, 0.6, 0], undefined, 12);
  solid.paint(hull, FINISH.paint);
  solid.quad([-half + 6, 0.6, 0], [half - 3, 0.6, 0], [half, h, 0], [-half, h, 0], undefined, 16, 2);
  // Flared bow.
  solid.quad([half - 3, -1.6, 0], [half + 7, -1.6, -beam / 2], [half + 13, h + 2.5, -beam / 2], [half, h, 0], undefined, 2, 2);
  solid.quad([-half + 6, -1.6, -beam], [-half + 6, -1.6, 0], [-half, h, 0], [-half, h, -beam], undefined, 2, 2);
  solid.paint('#c9ced1', FINISH.paint, 0.7);
  solid.box(0, h + 0.1, -beam / 2, length, 0.2, beam, 'Y');
  solid.box(0, h + 0.5, 0, length, 0.12, 0.1, 'yYZ', 8);
  const bridge = -half + 13;
  const columns = Math.floor((length - 34) / (CONTAINER.length * 0.5 + 0.35));
  for (let i = 0; i < columns; i++) {
    const cx = bridge + 11 + i * (CONTAINER.length * 0.5 + 0.35);
    const stack = 3 + Math.floor(pick() * 3);
    for (let j = 0; j < stack; j++) container(solid, cx, h + 0.4 + j * (CONTAINER.height + 0.04), -0.8, CONTAINER.length * 0.5, colors[Math.floor(pick() * colors.length)]!, ribs);
  }
  // Accommodation block.
  solid.paint('#dfe4e6', FINISH.paint, 0.8);
  solid.box(bridge, h + 9, -beam / 2, 9, 18, beam - 3, 'xXYZ', 3);
  solid.box(bridge, h + 19, -beam / 2 + 0.5, 12, 2.6, beam, 'xXyYZ', 3);
  solid.paint('#20262b', FINISH.paint);
  solid.box(bridge, h + 23, -beam / 2, 3, 6, 3);
  for (let j = 0; j < 5; j++) {
    for (let i = 0; i < 5; i++) {
      if (pick() < 0.35) continue;
      glow.paint('#ffd49a', (0.6 + pick()) / GLOW_RANGE);
      const wx = bridge - 3.2 + i * 1.6, wy = h + 2 + j * 3;
      glow.quad([wx - 0.45, wy, -1.44], [wx + 0.45, wy, -1.44], [wx + 0.45, wy + 1, -1.44], [wx - 0.45, wy + 1, -1.44]);
    }
  }
  glow.paint('#bfe0ff', 0.9 / GLOW_RANGE);
  glow.quad([bridge - 5.6, h + 18.4, 0.56], [bridge + 5.6, h + 18.4, 0.56], [bridge + 5.6, h + 19.8, 0.56], [bridge - 5.6, h + 19.8, 0.56]);
  glow.paint('#fff1d0', 10 / GLOW_RANGE);
  for (let i = -2; i <= 2; i++) glow.box(i * (length / 5.4), h + 13.6, -2, 0.7, 0.5, 0.5);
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
