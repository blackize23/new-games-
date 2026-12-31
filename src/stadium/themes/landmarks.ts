import { PITCH } from '../../core/constants';
import { puff } from '../kit/air';
import { FINISH, type Batch, type P3 } from '../kit/Batch';
import { GLOW_RANGE } from '../kit/materials';
import { neon, neonBlade, neonWidth } from '../kit/neon';
import { CONTAINER, container } from '../kit/port';
import { buildTier, railing, type StandPaint, type StandPlace, type TierSpec } from '../kit/stand';
import type { Workshop } from '../Venue';

/**
 * The far end, as the keeper's lens finds it. That lens stands low behind the other goal: in a wide picture it sees heights up to
 * 11 m, and only the strip from 5.1 to 6.6 m is free of the score bug and of the hint over the whole width. So the name of every ground
 * stands in that strip on the axis of the pitch, a screen stands in each corner, and what makes the ground unique rises beside them.
 */
const FAR: StandPlace = { x: 0, z: PITCH.length + 9, yaw: Math.PI };
/** Half width of the landmark in the middle of the stand, m. */
const GATE = 8.8;
/** Foot of the letters and their height, m. */
const NAME = { y: 5.2, size: 1.34 } as const;
/** The boxes of Harbor's gate stand in a cutting, so that the one with the name hangs at the right height, m. */
const SUNK = -0.45;
/** Giant screens in the corners: distance from the axis, height of the middle and width, m. */
const SCREEN = { x: 32, y: 5, width: 7 } as const;

/** Colours and rows of the two decks beside the landmark. */
export interface FarDecks { row: number; pitch: number; paint: StandPaint; band: string; edge: string; warm: string }

/** Batches in the frame of the far end: x to the right of a spectator on the pitch, z towards him. */
function frame(s: Workshop, solid: Batch): void {
  for (const b of [solid, s.glow, s.fire]) b.at(FAR.x, 0, FAR.z, FAR.yaw);
}

/** Baked lamp, or a line of light of half width `half`, given in the frame of the far end. */
function lamp(s: Workshop, [x, y, z]: P3, color: string, power: number, reach: number, half = 0): void {
  s.lights.push({ x: -x - half, y, z: FAR.z - z, ...(half > 0 ? { x2: -x + half, y2: y, z2: FAR.z - z } : {}), color, power, reach });
}

function haze(s: Workshop, [x, y, z]: P3, width: number, height: number, color: string, thick: number): void {
  puff(s.air, { x: -x, y, z: FAR.z - z, width, height, color, thick, glow: 1 });
}

/** The pair of giant screens in the corners of the far end. */
export function cornerScreens(s: Workshop, z = 0.9): void {
  for (const side of [-1, 1]) s.screens.push({ x: side * SCREEN.x, y: SCREEN.y, z: FAR.z - z, yaw: FAR.yaw - side * 0.1, width: SCREEN.width, tilt: 0.06, legs: SCREEN.y });
}

/** Two decks on either side of the landmark, every edge drawn by a line of light. Returns both rakes for the fence of the visitors. */
export function farDecks(s: Workshop, d: FarDecks): readonly TierSpec[] {
  const { solid, seats } = s.chunk('north');
  const common = { from: -34, to: 34, tread: 0.78, pitch: d.pitch, terrace: false, aisles: [-27.6, -15, 15, 27.6], sector: (x: number) => (x < -GATE ? 2 : 1) } as const;
  const low: TierSpec = { ...common, depth: 0, y: 1.25, rows: 7, rise: 0.46, base: 0, mosaicRow: d.row, vomitories: [], gaps: [{ from: -GATE, to: GATE, rows: 7 }] };
  const high: TierSpec = {
    ...common, depth: 4.9, y: 5.75, rows: 10, rise: 0.52, base: 4.45, mosaicRow: d.row + 7, gaps: [{ from: -GATE, to: GATE, rows: 10 }],
    vomitories: [-21.3, 21.3].map((x) => ({ x, row: 3, rows: 5, width: 2.4 })),
  };
  for (const t of [low, high]) buildTier(solid, seats, s.glow, s.sink, s.lights, FAR, t, { ...d.paint, wall: t === high ? d.band : d.paint.wall });
  frame(s, solid);
  const back = -(high.depth + high.rows * high.tread), floor = high.y + (high.rows - 1) * high.rise;
  for (const side of [-1, 1]) {
    const mid = (side * (GATE + 34)) / 2, length = 34 - GATE;
    railing(solid, mid - length / 2, mid + length / 2, low.y, 0.03, d.paint.rail, 1.05, 2.8);
    railing(solid, mid - length / 2, mid + length / 2, high.y, -high.depth + 0.03, d.paint.rail, 1, 2.8);
    solid.paint(d.paint.wall, FINISH.paint);
    solid.quad([mid - length / 2, floor - 0.5, back], [mid + length / 2, floor - 0.5, back], [mid + length / 2, floor + 2.6, back], [mid - length / 2, floor + 2.6, back], undefined, 12, 2);
    // Three lines of light: foot of the upper deck, its lip, and the top of the wall behind the last row.
    s.glow.paint(d.edge, 2.6 / GLOW_RANGE);
    s.glow.box(mid, high.y - 0.02, -high.depth + 0.05, length, 0.1, 0.07, 'yYZ', 3);
    s.glow.box(mid, floor + 2.62, back + 0.1, length, 0.12, 0.1, 'yYZ', 3);
    s.glow.paint(d.warm, 3 / GLOW_RANGE);
    s.glow.box(mid, high.base + 0.02, -high.depth - 0.1, length, 0.07, 0.14, 'yYZ', 3);
    lamp(s, [mid, high.base - 0.15, -high.depth + 0.7], d.warm, 0.95, 1.9, length / 2 - 1);
    lamp(s, [mid, high.y + 0.5, -high.depth + 1.4], d.edge, 0.7, 1.7, length / 2 - 1);
    lamp(s, [mid, floor + 2.4, back + 1], d.warm, 0.8, 2.6, length / 2 - 1);
  }
  // Stairways as ladders of light.
  s.glow.paint(d.warm, 1.5 / GLOW_RANGE);
  for (const t of [low, high]) for (const a of t.aisles) for (let r = 1; r < t.rows; r++) s.glow.box(a, t.y + r * t.rise + 0.05, -(t.depth + r * t.tread) + 0.03, 1.1, 0.05, 0.04, 'YZ');
  return [low, high];
}

/** Arch full of fire on the face at depth `z`, with its cast ring. */
function furnaceMouth(s: Workshop, solid: Batch, x: number, y: number, z: number, w: number, h: number, bars: number): void {
  const k = 12;
  const at = (j: number, grow: number): P3 => {
    const q = (j / k) * Math.PI;
    return [x + Math.cos(q) * (w / 2 + grow), y + (j === 0 || j === k ? 0 : (0.45 + 0.55 * Math.sin(q)) * h + grow), z + 0.06 + grow];
  };
  // The fire is told of a higher mouth than there is: its tongues reach the crown of the arch.
  s.fire.paint('#000000', h * 1.9);
  const first = s.fire.vertices;
  s.fire.vertex(x, y, z + 0.06, 0, 0, 1, x, 0);
  for (let i = 0; i <= k; i++) {
    const p = at(i, 0);
    s.fire.vertex(p[0], p[1], p[2], 0, 0, 1, p[0], p[1] - y);
    if (i > 0) s.fire.tri(first, first + i, first + i + 1);
  }
  solid.paint('#17120f', FINISH.metal);
  for (let i = 1; i < bars; i++) solid.box(x - w / 2 + (i * w) / bars, y + h * 0.46, z + 0.16, 0.1, h * 0.92, 0.1, 'xXZ');
  solid.paint('#8a4a2c', FINISH.metal);
  for (let i = 0; i < k; i++) solid.tube(at(i, 0.2), at(i + 1, 0.2), 0.24, 0.24, 6);
}

/** La Caldera: the old furnace gate, the name in hot tubes over the arch, and iron being poured in both corners. */
export function furnaceGate(s: Workshop): void {
  const { solid } = s.chunk('north');
  frame(s, solid);
  const z = -0.7, W = GATE - 0.05;
  solid.paint('#6b3322', FINISH.concrete);
  solid.quad([-W, 0, z], [W, 0, z], [W, 7.7, z], [-W, 7.7, z], undefined, 18, 8);
  for (const side of [-1, 1] as const) {
    const [a, b]: [P3, P3] = [[side * W, 0, z], [side * W, 0, z - 12]];
    const up = (p: P3): P3 => [p[0], 7.7, p[2]];
    if (side > 0) solid.quad(a, b, up(b), up(a), undefined, 4, 3); else solid.quad(b, a, up(a), up(b), undefined, 4, 3);
  }
  solid.quad([-W, 7.7, z], [W, 7.7, z], [W, 7.7, z - 12], [-W, 7.7, z - 12], undefined, 6, 4);
  // Steel frame of the hall: pillars, lintels and the dark plate that carries the name.
  solid.paint('#4a332b', FINISH.metal);
  for (const x of [-8.35, -4, 4, 8.35]) solid.box(x, 3.95, z + 0.2, 0.7, 7.9, 0.5, 'xXYZ', 2);
  for (const y of [4.84, 7.05]) solid.box(0, y, z + 0.24, 2 * W, 0.34, 0.6, 'xXyYZ', 14);
  solid.paint('#5e2c1c', FINISH.paint);
  solid.quad([-7.9, 5, z + 0.12], [7.9, 5, z + 0.12], [7.9, 6.9, z + 0.12], [-7.9, 6.9, z + 0.12], undefined, 20, 3);
  furnaceMouth(s, solid, 0, 0.1, z, 6.2, 4.25, 9);
  // Draught slots left and right of the arch.
  for (const side of [-1, 1]) for (const x of [5.2, 6.2, 7.2]) s.glow.pane([side * x - 0.19, 1.5, z + 0.05], [side * x + 0.19, 1.5, z + 0.05], [side * x + 0.19, 4.5, z + 0.05], [side * x - 0.19, 4.5, z + 0.05], '#ff5a14', 3.2 / GLOW_RANGE, 0.7 / GLOW_RANGE);
  neon(s.glow, solid, { far: true, text: 'LA CALDERA', x: 0, y: NAME.y, z: z + 0.62, size: NAME.size, color: '#ff9a35', power: 2.6 });
  // Hot-blast stoves on the roof of the gate, ringed with heat.
  for (const x of [-6.3, 0, 6.3]) {
    const h = x === 0 ? 9 : 6.4, r = x === 0 ? 1.7 : 1.35;
    solid.paint('#7a4330', FINISH.paint);
    solid.lathe(x, 7.7, z - 3, [[r, 0], [r, h * 0.72], [r * 0.7, h * 0.9], [r * 0.34, h]], 14);
    for (const y of [0.5, 0.95, 2.6]) { s.glow.paint('#ff6a1c', (y > 2 ? 1.6 : 3.2) / GLOW_RANGE); s.glow.lathe(x, 7.7 + y, z - 3, [[r + 0.04, 0], [r + 0.04, 0.16]], 14); }
    if (x !== 0) solid.path([[x, 8.9, z - 1.8], [x * 0.62, 9.6, z - 1.8], [x * 0.26, 9.6, z - 2]], 0.3, 7);
  }
  lamp(s, [0, 2.6, z + 2.6], '#ff6a1c', 5, 4.6);
  lamp(s, [0, 5.9, z + 1.3], '#ff8a2c', 4.5, 1.4, 5.6);
  lamp(s, [0, 9.6, z - 0.6], '#ff6a1c', 1.5, 2.6, 6);
  haze(s, [0, 0.2, z + 1.6], 24, 9, '#ff5a18', 0.55);
  haze(s, [0, 6.6, z - 1.2], 22, 9, '#ff6a24', 0.4);
  for (const side of [-1, 1]) castingBay(s, solid, side * 40.4);
}

/** Corner bay where a ladle empties into the moulds: the brightest thing in its corner, and hot light all around it. */
function castingBay(s: Workshop, solid: Batch, x: number): void {
  const z = -4.2, half = 5.6, pour = x - Math.sign(x) * 1.2;
  solid.paint('#5a2f22', FINISH.concrete);
  solid.quad([x - half, 0, z], [x + half, 0, z], [x + half, 11.4, z], [x - half, 11.4, z], undefined, 12, 10);
  solid.box(x, 11.5, z - 3, half * 2 + 0.6, 0.4, 8, 'xXyYZ', 6);
  solid.paint('#3a2a25', FINISH.metal);
  for (const e of [-half + 0.3, 0.6, half - 0.3]) solid.box(x + e, 5.7, z + 0.9, 0.5, 11.4, 0.5, 'xXZ', 2);
  solid.box(x, 10.4, z + 1, half * 2, 0.7, 0.8, 'yYZ', 6);
  // Ladle on its hooks, the stream, and the glowing moulds under it.
  for (const e of [-1.25, 1.25]) solid.tube([pour + e, 8, z + 1.9], [pour + e * 0.4, 10.4, z + 1.9], 0.07, 0.07, 5);
  solid.paint('#54362b', FINISH.metal);
  solid.lathe(pour, 6.5, z + 1.9, [[0, 0], [1.15, 0.05], [1.62, 2.3], [1.78, 2.35], [1.78, 2.6]], 14);
  s.glow.paint('#ff9a2a', 5 / GLOW_RANGE);
  s.glow.lathe(pour, 9.05, z + 1.9, [[1.7, 0], [0, 0.4]], 14);
  s.glow.paint('#ff5a14', 3 / GLOW_RANGE);
  s.glow.lathe(pour, 7.5, z + 1.9, [[1.42, 0], [1.46, 0.2]], 14);
  s.glow.paint('#ffb648', 7 / GLOW_RANGE);
  s.glow.tube([pour + 1.35, 9.05, z + 2.9], [pour + 1.72, 8.1, z + 3], 0.36, 0.3, 7);
  s.glow.tube([pour + 1.72, 8.1, z + 3], [pour + 1.8, 2, z + 3.05], 0.3, 0.17, 7, false, 3);
  s.glow.paint('#ff6a1c', 4 / GLOW_RANGE);
  for (const e of [-1.6, 0, 1.4]) s.glow.box(pour + e, 1.95, z + 3, 1.2, 0.12, 0.9);
  solid.paint('#2a1f1b', FINISH.concrete);
  solid.box(pour, 0.95, z + 3, 5.4, 1.9, 1.3, 'xXYZ', 4);
  // Behind the ladle the hall is open: rows of hot louvres in the wall.
  for (const e of [-4, -1.2, 3.1]) for (const y of [3, 6.4]) s.glow.pane([x + e - 0.8, y, z + 0.05], [x + e + 0.8, y, z + 0.05], [x + e + 0.8, y + 2.3, z + 0.05], [x + e - 0.8, y + 2.3, z + 0.05], '#ff5a14', 1.5 / GLOW_RANGE, 0.25 / GLOW_RANGE);
  solid.paint('#3a2018', FINISH.metal);
  for (const e of [-4, -1.2, 3.1]) for (const y of [3, 6.4]) for (const k of [0.6, 1.2, 1.8]) solid.box(x + e, y + k, z + 0.12, 1.7, 0.14, 0.12, 'yYZ');
  lamp(s, [pour + 1.6, 5.4, z + 3.2], '#ff7a24', 6, 4.4);
  haze(s, [pour + 1.6, 0.6, z + 3.4], 12, 12, '#ff6a1c', 0.95);
}

/** Harbor Yard: a gate stacked from containers under a yard crane, and walls of boxes in both corners. */
export function containerGate(s: Workshop, colors: readonly string[], yellow: string, sodium: string): void {
  const { solid } = s.chunk('north');
  frame(s, solid);
  const { height: h, length: l } = CONTAINER;
  const z = -0.6;
  // Two piers, two boxes high; between them the way down to the quay, lit.
  for (const side of [-1, 1]) {
    container(solid, side * 5.7, SUNK, z, 6.1, side < 0 ? colors[4]! : colors[3]!, false);
    container(solid, side * 5.7, SUNK + h, z, 6.1, side < 0 ? colors[0]! : colors[2]!, true);
    container(solid, side * 5.7, SUNK + 3 * h + 0.06, z - 0.5, 6.1, side < 0 ? colors[2]! : colors[5]!, s.rich);
  }
  s.glow.pane([-2.6, 0.05, z - 2.2], [2.6, 0.05, z - 2.2], [2.6, 3.5, z - 2.2], [-2.6, 3.5, z - 2.2], '#ffb45a', 2.6 / GLOW_RANGE, 0.9 / GLOW_RANGE);
  solid.paint('#3f5f70', FINISH.metal);
  for (let i = 0; i < 6; i++) solid.quad([-2.6, 3.4 + i * 0.32, z - 1.5], [2.6, 3.4 + i * 0.32, z - 1.5], [2.6, 3.72 + i * 0.32, z - 1.66], [-2.6, 3.72 + i * 0.32, z - 1.66], undefined, 4);
  solid.paint(yellow, FINISH.paint);
  solid.box(0, 3.38, z - 1.44, 5.2, 0.16, 0.12, 'yYZ', 3);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) solid.paint(i % 2 ? '#1a222a' : yellow, FINISH.paint).box(side * 2.42, 0.43 + i * 0.86, z + 0.1, 0.36, 0.86, 0.1, 'xXZ');
  }
  // The box across the gate carries the name.
  solid.paint('#1f5674', FINISH.paint);
  solid.box(0, SUNK + 2.5 * h + 0.03, z - 1.2, 17.2, h, 2.44, 'xXyY', 10);
  solid.quad([-8.6, SUNK + 2 * h + 0.03, z + 0.02], [8.6, SUNK + 2 * h + 0.03, z + 0.02], [8.6, SUNK + 3 * h + 0.03, z + 0.02], [-8.6, SUNK + 3 * h + 0.03, z + 0.02], undefined, 22, 4);
  solid.paint('#0f2c40', FINISH.paint);
  for (const y of [SUNK + 2 * h + 0.12, SUNK + 3 * h - 0.06]) solid.box(0, y, z + 0.06, 17.2, 0.2, 0.1, 'yYZ', 10);
  neon(s.glow, solid, { far: true, text: 'MUELLE 11', x: 0, y: NAME.y, z: z + 0.6, size: NAME.size, color: '#3df0e2', power: 2.6 });
  lamp(s, [0, 5.9, z + 1.2], '#28d8d0', 6, 1.4, 4.6);
  lamp(s, [0, 3.2, z + 0.8], '#ffb45a', 2.2, 2.8);
  for (const side of [-1, 1]) lamp(s, [side * 6.4, 3.4, z + 2.4], sodium, 4.4, 2.8);
  haze(s, [0, 3.4, z + 1.4], 20, 7, '#1fbdb8', 0.32);
  // Yard crane over the gate, painted like everything that moves on a quay.
  solid.paint(yellow, FINISH.paint);
  for (const side of [-1, 1]) {
    for (const dz of [0.9, -3.6]) solid.box(side * 9.9, 5.6, z + dz, 0.55, 11.2, 0.55, 'xXzZ', 2);
    solid.box(side * 9.9, 3.2, z - 1.35, 0.4, 0.4, 4.5, 'xXyY');
    solid.tube([side * 9.9, 8.6, z + 0.9], [side * 7.2, 10.4, z + 0.9], 0.18, 0.18, 5);
  }
  solid.box(0, 10.75, z + 0.9, 23.4, 0.85, 0.7, 'xXyYzZ', 10);
  solid.box(0, 10.75, z - 3.6, 23.4, 0.85, 0.7, 'xXyYZ', 10);
  solid.paint('#1a222a', FINISH.paint);
  for (let i = 0; i < 9; i++) solid.quad([-11.2 + i * 2.6, 10.36, z + 1.27], [-10.5 + i * 2.6, 10.36, z + 1.27], [-9.9 + i * 2.6, 11.14, z + 1.27], [-10.6 + i * 2.6, 11.14, z + 1.27]);
  s.glow.paint('#fff0cf', 9 / GLOW_RANGE);
  for (const x of [-8.4, -3, 3, 8.4]) s.glow.box(x, 10.2, z + 0.9, 0.8, 0.12, 0.3);
  s.glow.paint('#ff9a2a', 7 / GLOW_RANGE);
  for (const x of [-11.6, 11.6]) s.glow.box(x, 11.35, z + 0.9, 0.3, 0.34, 0.3);
  lamp(s, [0, 9.9, z + 1.7], '#ffe2b0', 1.5, 2.6, 8);
  // Corners: boxes four high under a sodium lamp.
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const c = (side > 0 ? [0, 7, 1, 2] : [2, 0, 7, 3])[j]!;
      if (j % 2 === 0) container(solid, side * 42, j * (h + 0.03), -2.6, l, colors[c]!, s.rich && j > 0);
      else for (const e of [-1, 1]) container(solid, side * 42 + e * 3.08, j * (h + 0.03), -2.6, 6, colors[e > 0 ? c : (c + 5) % colors.length]!, s.rich);
    }
    const x = side * 37.4;
    solid.paint('#39424a', FINISH.paint);
    solid.tube([x, 0, 1], [x, 9.4, 1], 0.1, 0.07, 6);
    s.glow.paint(sodium, 11 / GLOW_RANGE);
    s.glow.box(x, 9.5, 0.6, 0.7, 0.12, 0.7);
    lamp(s, [side * 39, 8, 0.4], sodium, 9, 4.4);
    lamp(s, [side * 41, 3.4, 1], '#ffd6a0', 6, 3.2, 3);
    haze(s, [x, 4.6, 0.8], 9, 8, sodium, 0.3);
  }
}

/** Rooftop 11: the lift house with the number of the floor, bars on both sides of it and blade signs in the corners. */
export function neonStreet(s: Workshop, c: { pink: string; cyan: string; violet: string; amber: string }): void {
  const { solid } = s.chunk('furniture');
  frame(s, solid);
  const z = -3.2;
  // Lift house: brick, two lit cabins, and the marquee with the floor on top.
  solid.paint('#7a4a78', FINISH.concrete);
  solid.quad([-6, 0, z], [6, 0, z], [6, 4.9, z], [-6, 4.9, z], undefined, 10, 4);
  for (const x of [-1.7, 1.7]) {
    s.glow.pane([x - 1.15, 0.05, z + 0.05], [x + 1.15, 0.05, z + 0.05], [x + 1.15, 3.6, z + 0.05], [x - 1.15, 3.6, z + 0.05], '#ffcf8a', 0.5 / GLOW_RANGE, 1.9 / GLOW_RANGE);
    solid.paint('#241a33', FINISH.metal);
    solid.box(x, 1.85, z + 0.1, 0.08, 3.6, 0.08, 'xXZ');
    for (const e of [-1.25, 1.25]) solid.box(x + e, 1.9, z + 0.12, 0.2, 3.8, 0.2, 'xXZ');
    solid.box(x, 3.72, z + 0.12, 2.7, 0.22, 0.2, 'yYZ');
  }
  for (const side of [-1, 1]) {
    s.glow.paint(c.pink, 2 / GLOW_RANGE);
    s.glow.path([[side * 4.1, 0.4, z + 0.12], [side * 4.1, 4.3, z + 0.12], [side * 5.4, 4.3, z + 0.12], [side * 5.4, 0.4, z + 0.12]], 0.05, 4);
  }
  solid.paint('#3a2352', FINISH.paint);
  solid.box(0, 5.95, z - 0.5, 13.6, 2.2, 1.4, 'xXyY', 10);
  solid.quad([-6.8, 4.85, z + 0.2], [6.8, 4.85, z + 0.2], [6.8, 7.05, z + 0.2], [-6.8, 7.05, z + 0.2], undefined, 22, 4);
  // Same size, same foot, same tube: two colours, one line of letters.
  const word = neonWidth('PLANTA', NAME.size), number = neonWidth('11', NAME.size), gap = NAME.size * 0.62, left = -(word + gap + number) / 2;
  neon(s.glow, solid, { far: true, text: 'PLANTA', x: left + word / 2, y: NAME.y, z: z + 0.75, size: NAME.size, color: c.pink, power: 2.4 });
  neon(s.glow, solid, { far: true, text: '11', x: left + word + gap + number / 2, y: NAME.y, z: z + 0.75, size: NAME.size, color: c.cyan, power: 2.4 });
  s.glow.paint(c.amber, 6 / GLOW_RANGE);
  for (let i = 0; i <= 16; i++) for (const y of [4.85, 7.05]) s.glow.box(-6.8 + i * 0.85, y, z + 0.26, 0.16, 0.16, 0.12, 'YZ');
  lamp(s, [left + word / 2, 5.9, z + 1.3], c.pink, 7, 1.4, word / 2);
  lamp(s, [left + word + gap + number / 2, 5.9, z + 1.3], c.cyan, 7, 1.4);
  lamp(s, [0, 2.4, z + 2], '#ffb86a', 1.8, 2.6);
  haze(s, [0, 3, z + 1.6], 20, 7.5, c.pink, 0.36);
  neonBall(s, solid, 0, 8.85, z + 0.2, 1.5, c.cyan, c.pink);
  // Bars: warm windows under a flat roof with a line of light, and a word on top.
  for (const side of [-1, 1]) {
    const mid = side * 17.4, half = 9.4, y = 3.9, bz = -1.9;
    solid.paint('#4a3260', FINISH.paint);
    solid.quad([mid - half, 0, bz], [mid + half, 0, bz], [mid + half, y, bz], [mid - half, y, bz], undefined, 12, 3);
    solid.paint('#2a1c3c', FINISH.paint);
    solid.box(mid, y + 0.14, bz - 1.6, half * 2 + 1.2, 0.28, 4.6, 'xXyYZ', 10);
    for (let i = 0; i < 6; i++) {
      const x = mid - half + 1.75 + i * 3.06;
      s.glow.pane([x - 1.25, 1.15, bz + 0.05], [x + 1.25, 1.15, bz + 0.05], [x + 1.25, 3.25, bz + 0.05], [x - 1.25, 3.25, bz + 0.05], i % 3 === (side > 0 ? 1 : 2) ? '#ff8fc4' : '#ffbe70', 0.35 / GLOW_RANGE, 1.5 / GLOW_RANGE);
      solid.box(x, 2.2, bz + 0.09, 0.09, 2.1, 0.08, 'xXZ');
    }
    s.glow.paint(side > 0 ? c.cyan : c.violet, 3.2 / GLOW_RANGE);
    s.glow.box(mid, y + 0.14, bz + 0.74, half * 2 + 1.2, 0.09, 0.08, 'yYZ', 3);
    lamp(s, [mid, y - 0.5, bz + 1.2], side > 0 ? c.cyan : c.violet, 1.3, 1.7, half);
    const color = side > 0 ? c.amber : c.cyan, text = side > 0 ? 'BAR' : 'CINE', w = neonWidth(text, NAME.size) / 2 + 0.5, at = side * 10.9;
    solid.paint('#36224a', FINISH.paint);
    solid.quad([at - w, 4.85, bz - 0.6], [at + w, 4.85, bz - 0.6], [at + w, 6.9, bz - 0.6], [at - w, 6.9, bz - 0.6], undefined, 8, 3);
    neon(s.glow, solid, { far: true, text, x: at, y: NAME.y, z: bz - 0.05, size: NAME.size, color, power: 2 });
    lamp(s, [at, 5.9, bz + 0.5], color, 6, 1.4, 1);
    haze(s, [at, 3.4, bz + 1.4], 11, 6.5, color, 0.4);
    haze(s, [mid + side * 3, 0.6, bz + 1.6], 18, 6, side > 0 ? c.cyan : c.violet, 0.4);
  }
  // Blade signs in the corners, on slabs that catch their light.
  for (const side of [-1, 1]) {
    const x = side * 39.6, ink = side > 0 ? c.pink : c.cyan, edge = side > 0 ? c.cyan : c.amber;
    solid.at(FAR.x, 0, FAR.z, FAR.yaw).paint('#4c2f6a', FINISH.paint);
    solid.quad([x - 2.6, 0, z], [x + 2.6, 0, z], [x + 2.6, 11.6, z], [x - 2.6, 11.6, z], undefined, 4, 9);
    solid.box(x, 5.8, z - 1.6, 5.2, 11.6, 3.1, 'xXY', 3);
    s.glow.at(-x, 0, FAR.z - z - 0.35, FAR.yaw);
    neonBlade(s.glow, side > 0 ? 'HOTEL' : 'BILLAR', 10.6, side > 0 ? 1.36 : 1.16, ink, edge, 2.4);
    lamp(s, [x, 3, z + 1.1], ink, 4.5, 1.9);
    lamp(s, [x, 6.4, z + 1.1], ink, 4.5, 1.9);
    lamp(s, [x, 9.6, z + 1.1], ink, 4.5, 1.9);
    haze(s, [x, 0.6, z + 1.4], 9, 11.5, ink, 0.36);
  }
}

/** Football bent from neon tubes: a ring, a pentagon and the seams that leave it. */
function neonBall(s: Workshop, solid: Batch, x: number, y: number, z: number, r: number, ring: string, seams: string): void {
  frame(s, solid);
  const on = (q: number, k: number): P3 => [x + Math.sin(q) * r * k, y + Math.cos(q) * r * k, z];
  solid.paint('#36224a', FINISH.paint);
  solid.disc([x, y, z - 0.25], [0, 0, 1], r * 1.12, 20);
  solid.paint('#1b1226', FINISH.paint);
  for (const e of [-0.6, 0.6]) solid.tube([x + e, y - r - 1, z - 0.4], [x + e, y, z - 0.4], 0.07, 0.07, 5);
  s.glow.paint(ring, 2.6 / GLOW_RANGE);
  for (let i = 0; i < 16; i++) s.glow.tube(on((i / 8) * Math.PI, 1), on(((i + 1) / 8) * Math.PI, 1), 0.075, 0.075, 4);
  s.glow.paint(seams, 2.4 / GLOW_RANGE);
  for (let i = 0; i < 5; i++) {
    const q = (i / 5) * Math.PI * 2, p = ((i + 1) / 5) * Math.PI * 2;
    s.glow.tube(on(q, 0.42), on(p, 0.42), 0.06, 0.06, 4);
    s.glow.tube(on(q, 0.42), on(q, 0.98), 0.06, 0.06, 4);
  }
  lamp(s, [x, y, z + 0.9], ring, 1.6, 1.6);
}
