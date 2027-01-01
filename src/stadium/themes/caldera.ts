import { Vector3 } from 'three';
import { GOAL, PITCH } from '../../core/constants';
import { puff } from '../kit/air';
import { FINISH, type Batch, type P3 } from '../kit/Batch';
import { GLOW_RANGE, MOSAIC } from '../kit/materials';
import { random } from '../kit/random';
import { settleVisitors, visitorFence } from '../kit/visitors';
import { neon } from '../kit/neon';
import { silhouette } from '../kit/skyline';
import { buildTier, railing, spaced, type StandPaint, type StandPlace, type TierSpec } from '../kit/stand';
import { buildRoof, buildTower, type SteelBatches } from '../kit/steel';
import { cameraPlatform, dugout, playerTunnel, speakers, tripodCamera } from '../props';
import type { VenueTheme, Workshop } from '../Venue';
import { cornerScreens, farDecks, furnaceGate } from './landmarks';
import { cityRing, groundAndKerb, matchNight, seatWord } from './common';

/** Colours of the old boiler works: soot, oxide paint, cream lettering. */
const C = {
  soot: '#23272c', wall: '#3b4149', concrete: '#5d6269', oxide: '#a8421c', oxideDark: '#6e2b14', cream: '#e8dcc4', steel: '#8f3a1b',
  darkSteel: '#2d3339', rail: '#b6bec4', nosing: '#c79a3a', warm: '#ffb36b', cool: '#cfe0ff',
} as const;
const PAINT: StandPaint = { concrete: C.concrete, wall: C.wall, nosing: C.nosing, rail: C.rail, mouth: C.cream };

/** First seat-mosaic line of each rake. */
const ROWS = { southLow: 0, southHigh: 16, west: 32, westHigh: 46, east: 56, north: 78 } as const;

const SOUTH: StandPlace = { x: 0, z: -9, yaw: 0 };
const WEST: StandPlace = { x: -39.4, z: PITCH.length / 2, yaw: Math.PI / 2 };
const EAST: StandPlace = { x: 39.4, z: PITCH.length / 2, yaw: -Math.PI / 2 };
const NORTH: StandPlace = { x: 0, z: PITCH.length + 9, yaw: Math.PI };

const half = 30;
/** Half width of the boiler hall that splits the lower tier right behind the goal. */
const HALL = 5.6;
const lowTier = (side: 1 | -1): TierSpec => ({
  from: side < 0 ? -half : HALL, to: side < 0 ? -HALL : half, depth: 0, y: 1.25, rows: 13, rise: 0.42, tread: 0.76, pitch: 0.5, base: 0, mosaicRow: ROWS.southLow, terrace: true,
  aisles: [side * 20.5, side * 9.6], vomitories: [{ x: side * 14, row: 6, rows: 6, width: 2.4 }], sector: () => 0,
});
const southLow = lowTier(1);
const southHigh: TierSpec = {
  from: -half, to: half, depth: 6.5, y: 8.2, rows: 10, rise: 0.6, tread: 0.74, pitch: 0.5, base: 7.05, mosaicRow: ROWS.southHigh, terrace: false,
  aisles: [-20.5, -7.6, 7.6, 20.5], vomitories: [{ x: -14, row: 3, rows: 4, width: 2.4 }, { x: 14, row: 3, rows: 4, width: 2.4 }], sector: () => 0,
};
/** Along the sides the home end is at one extreme: local x runs towards it in the west and away from it in the east. */
const west: TierSpec = {
  from: -56, to: 54, depth: 0, y: 0.95, rows: 13, rise: 0.42, tread: 0.78, pitch: 0.6, base: 0, mosaicRow: ROWS.west, terrace: false,
  aisles: [-42, -28, -14, 14, 28, 42], vomitories: [-35, -21, 21, 35].map((x) => ({ x, row: 4, rows: 6, width: 2.2 })), gaps: [{ from: -2.4, to: 2.4, rows: 7 }],
  sector: (x) => (x > 12 ? 0 : x < -30 ? 1 : 2),
};
const westHigh: TierSpec = {
  from: -56, to: 54, depth: 9.3, y: 10.6, rows: 7, rise: 0.56, tread: 0.78, pitch: 0.6, base: 9.45, mosaicRow: ROWS.westHigh, terrace: false,
  aisles: [-42, -28, -14, 0, 14, 28, 42], vomitories: [], sector: (x) => (x > 12 ? 0 : x < -30 ? 1 : 2),
};
const east: TierSpec = {
  from: -54, to: 56, depth: 0, y: 0.95, rows: 19, rise: 0.47, tread: 0.78, pitch: 0.62, base: 0, mosaicRow: ROWS.east, terrace: false,
  aisles: [-42, -28, -14, 0, 14, 28, 42], vomitories: [-35, -7, 7, 35].map((x) => ({ x, row: 5, rows: 5, width: 2.2 })),
  sector: (x) => (x < -12 ? 0 : x > 30 ? 1 : 2),
};
const TRUSS = { steel: C.steel, sheet: '#1d2227', fascia: C.soot, stripe: C.oxide, stripColor: C.cool } as const;

/**
 * The boiler the ground is named after. Its round iron face fills the hall between the two halves of the lower tier: the
 * fire burns above the crossbar, and everything lower, where the ball has to read, stays dark steel.
 */
function boiler(s: Workshop, solid: Batch): void {
  const z = -19.2, y = 5.1, R = 4.3;
  solid.at(0, 0, 0);
  s.glow.at(0, 0, 0);
  s.fire.at(0, 0, 0);
  // Hall: floor, side walls, and the plate screen with its catwalk that hides the ash pit.
  solid.paint('#33211b', FINISH.concrete);
  solid.quad([-HALL, 0.01, -9], [HALL, 0.01, -9], [HALL, 0.01, -23], [-HALL, 0.01, -23], undefined, 4, 6);
  solid.paint('#2b2523', FINISH.paint);
  solid.quad([-HALL - 3, 0, -22.6], [HALL + 3, 0, -22.6], [HALL + 3, 12, -22.6], [-HALL - 3, 12, -22.6], undefined, 6, 6);
  for (const side of [-1, 1]) {
    const x = side * HALL;
    const a: P3 = [x, 0, -9], b: P3 = [x, 0, -22.6], c: P3 = [x, 7.4, -22.6], d: P3 = [x, 1.9, -9];
    solid.paint('#3a302c', FINISH.concrete);
    if (side < 0) solid.quad(b, a, d, c, undefined, 9, 5); else solid.quad(a, b, c, d, undefined, 9, 5);
    solid.paint(C.rail, FINISH.metal);
    solid.tube([x, 2.3, -9], [x, 7.8, -20], 0.032, 0.032, 5);
  }
  // Boiler plate, patched for eighty years: no two sheets have the same red. Ribs and rivets give it the scale of a ship's side.
  const plates = ['#54210f', '#3c1a12', '#5f2712', '#451d14', '#321a15', '#4e2216'] as const;
  for (let i = 0; i < 10; i++) {
    const x0 = -HALL + (i * HALL) / 5, x1 = x0 + HALL / 5, z0 = -17.4 - 0.07 * (i % 2);
    for (const [lo, hi, k] of [[0, 1.55, 0], [1.55, 3.1, 3]] as const) {
      solid.paint(plates[(i * 5 + k) % plates.length]!, FINISH.paint);
      solid.quad([x0, lo, z0], [x1, lo, z0], [x1, hi, z0], [x0, hi, z0], undefined, 2, 4);
    }
    solid.paint('#8a4a30', FINISH.metal);
    solid.box(x0, 1.55, z0 + 0.09, 0.13, 3.1, 0.14, 'xXZ', 3);
  }
  solid.box(0, 1.55, -17.3, HALL * 2, 0.12, 0.12, 'yYZ', 10);
  // After the strike the lens rises and looks over the crossbar at the upper half of this wall: steam mains with their flanges,
  // a hazard edge under the catwalk and a warm light at each end. The painted sheet between them hangs with the banners.
  solid.paint('#7a3018', FINISH.paint);
  for (const [py, r] of [[1.42, 0.13], [1.14, 0.08]] as const) solid.tube([-HALL, py, -17.1], [HALL, py, -17.1], r, r, 7, false, 8);
  solid.paint('#a8674a', FINISH.metal);
  for (const px of [-4.6, -2.3, 0, 2.3, 4.6]) solid.tube([px - 0.07, 1.42, -17.1], [px + 0.07, 1.42, -17.1], 0.21, 0.21, 9, true);
  for (let i = 0; i < 28; i++) {
    const x0 = -HALL + (i * HALL) / 14, x1 = x0 + HALL / 14;
    solid.paint(i % 2 ? '#1d1613' : '#a9782a', FINISH.paint, 0.8);
    solid.quad([x0, 3.0, -17.02], [x1, 3.0, -17.02], [x1 + 0.12, 3.2, -17.02], [x0 + 0.12, 3.2, -17.02]);
  }
  // Lamps under the catwalk are only their light: anything that glows here would shine in the top corners of the goal.
  for (const px of [-4.4, 4.4]) s.lights.push({ x: px, y: 2.7, z: -16.6, color: '#ff9a4a', power: 0.8, reach: 1.5 });
  // The fire above finds its way down the seams: warm at the catwalk, soot at the foot.
  s.lights.push(
    { x: -HALL + 0.8, y: 2.95, z: -16.5, x2: HALL - 0.8, y2: 2.95, z2: -16.5, color: '#ff7a2c', power: 0.6, reach: 1.5 },
    { x: -HALL + 0.6, y: 0.5, z: -16.3, x2: HALL - 0.6, y2: 0.5, z2: -16.3, color: '#ff5a1c', power: 0.9, reach: 1.6 },
    { x: -HALL + 0.6, y: 1.1, z: -8.1, x2: HALL - 0.6, y2: 1.1, z2: -8.1, color: '#ff6a2a', power: 0.7, reach: 1 },
  );
  solid.paint(C.darkSteel, FINISH.metal);
  solid.box(0, 3.14, -17.7, HALL * 2, 0.1, 1.3, 'yYZ', 8);
  railing(solid, -HALL, HALL, 3.18, -17.15, C.oxide, 0.85, 1.4);
  // The drum with its riveted rings.
  solid.paint('#3d3431', FINISH.paint);
  solid.tube([0, y, -22.4], [0, y, z], R, R, 30, false, 2);
  solid.paint('#4a3d37', FINISH.paint);
  solid.disc([0, y, z], [0, 0, 1], R, 30);
  solid.paint('#5b4238', FINISH.metal);
  for (const r of [R + 0.05, R * 0.72]) for (let i = 0; i < 30; i++) {
    const [p, q] = [(i / 30) * Math.PI * 2, ((i + 1) / 30) * Math.PI * 2];
    solid.tube([Math.cos(p) * r, y + Math.sin(p) * r, z + 0.05], [Math.cos(q) * r, y + Math.sin(q) * r, z + 0.05], 0.13, 0.13, 5);
  }
  solid.paint('#8a6f60', FINISH.metal);
  for (let i = 0; i < 36; i++) {
    const q = (i / 36) * Math.PI * 2;
    solid.disc([Math.cos(q) * R * 0.87, y + Math.sin(q) * R * 0.87, z + 0.03], [0, 0, 1], 0.085, 5);
  }
  // Fire mouths: a wide arch in the middle, two round doors beside it.
  const mouth = (x: number, y0: number, w: number, h: number, bars: number): void => {
    const k = 10;
    s.fire.paint('#000000', h);
    const first = s.fire.vertices;
    s.fire.vertex(x, y0, z + 0.07, 0, 0, 1, x, 0);
    for (let i = 0; i <= k; i++) {
      const q = (i / k) * Math.PI;
      const px = Math.cos(q) * w * 0.5, py = Math.min(1, 0.42 + 0.58 * Math.sin(q)) * h * (i === 0 || i === k ? 0 : 1);
      s.fire.vertex(x + px, y0 + py, z + 0.07, 0, 0, 1, x + px, py);
      if (i > 0) s.fire.tri(first, first + i, first + i + 1);
    }
    solid.paint('#171412', FINISH.metal);
    for (let i = 1; i < bars; i++) {
      const bx = x - w / 2 + (i * w) / bars;
      solid.box(bx, y0 + h * 0.47, z + 0.16, 0.075, h * 0.94, 0.08, 'xXZ');
    }
    solid.box(x, y0 + h * 0.36, z + 0.17, w, 0.1, 0.08, 'yYZ');
    solid.paint('#6b4a3a', FINISH.metal);
    for (let i = 0; i < k; i++) {
      const at = (j: number): P3 => {
        const q = (j / k) * Math.PI;
        return [x + Math.cos(q) * (w * 0.5 + 0.1), y0 + (j === 0 || j === k ? 0 : (0.42 + 0.58 * Math.sin(q)) * h + 0.1), z + 0.14];
      };
      solid.tube(at(i), at(i + 1), 0.13, 0.13, 5);
    }
    solid.box(x, y0 - 0.12, z + 0.2, w + 0.7, 0.22, 0.4);
  };
  mouth(0, 3.75, 3.7, 2.55, 9);
  mouth(-3.05, 4.5, 0.95, 1.15, 4);
  mouth(3.05, 4.5, 0.95, 1.15, 4);
  // Steam mains, gauges, valves.
  solid.paint('#6e2b14', FINISH.paint);
  for (const side of [-1, 1]) {
    solid.path([[side * 5, 0, -18.4], [side * 5, 6.4, -18.4], [side * 4.4, 7, -18.4], [side * 1.2, 7.05, -18.5]], 0.24, 8);
    solid.path([[side * 4.55, 0, -18.2], [side * 4.55, 5.9, -18.2]], 0.11, 6);
    solid.paint('#c9b07a', FINISH.metal);
    solid.tube([side * 1.9, 6.75, z + 0.05], [side * 1.9, 6.75, z + 0.22], 0.34, 0.34, 14);
    s.glow.paint('#ffe2ae', 0.8 / GLOW_RANGE).disc([side * 1.9, 6.75, z + 0.23], [0, 0, 1], 0.28, 12);
    solid.paint('#6e2b14', FINISH.paint);
  }
  // Heat on everything near it.
  s.lights.push(
    { x: 0, y: 4.9, z: z + 2.1, color: '#ff6a1c', power: 3.4, reach: 5.2 }, { x: 0, y: 2.2, z: z + 1, color: '#ff5a14', power: 0.6, reach: 4 },
  );
  puff(s.air, { x: 0, y: 2.8, z: z + 1.6, width: 10, height: 6, color: '#ff5a18', thick: 0.32, glow: 1 });
  puff(s.air, { x: -4.6, y: 4.6, z: -17.2, width: 3.4, height: 5.4, color: '#a08a80', thick: 0.42, glow: 0 });
  puff(s.air, { x: 4.9, y: 5, z: -17, width: 3, height: 5, color: '#a08a80', thick: 0.36, glow: 0 });
}

/** Behind the goal: two steep tiers under a low truss roof, parted by the boiler. The wall. */
function homeEnd(s: Workshop, steel: SteelBatches): void {
  const { solid, seats } = s.chunk('south');
  for (const side of [-1, 1] as const) buildTier(solid, seats, s.glow, s.sink, s.lights, SOUTH, lowTier(side), PAINT);
  boiler(s, solid);
  buildTier(solid, seats, s.glow, s.sink, s.lights, SOUTH, southHigh, { ...PAINT, wall: C.soot });
  solid.at(SOUTH.x, 0, SOUTH.z, SOUTH.yaw);
  // Oxide band along the foot of the front wall, coping on top.
  solid.paint(C.oxide, FINISH.paint);
  solid.box(0, 0.32, 0.012, 2 * half, 0.5, 0.02, 'YZ', 24);
  solid.paint('#7d838a', FINISH.concrete);
  solid.box(0, 1.27, 0, 2 * half, 0.07, 0.3, 'YZz', 24);
  // The parapet runs on in front of the hall: an oxide plate, no letters.
  solid.paint('#5a2413', FINISH.paint);
  solid.quad([-HALL, 0, 0], [HALL, 0, 0], [HALL, 1.25, 0], [-HALL, 1.25, 0], undefined, 10, 3);
  for (const side of [-1, 1]) railing(solid, side < 0 ? -half : HALL, side < 0 ? -HALL : half, 1.3, 0.05, C.rail);
  // Concourse behind the lower tier.
  const back = -(southLow.rows * southLow.tread);
  const floor = southLow.y + (southLow.rows - 1) * southLow.rise;
  solid.paint(C.concrete, FINISH.concrete, 0.8);
  for (const side of [-1, 1]) {
    const [a, b] = side < 0 ? [-half, -HALL] : [HALL, half];
    solid.paint(C.concrete, FINISH.concrete, 0.8);
    solid.quad([a, floor, back], [b, floor, back], [b, floor, back - 3.4], [a, floor, back - 3.4], undefined, 12);
    solid.paint(C.wall, FINISH.paint);
    solid.quad([a, floor, back - 3.4], [b, floor, back - 3.4], [b, 12, back - 3.4], [a, 12, back - 3.4], undefined, 24, 3);
    solid.paint(C.oxide, FINISH.paint);
    solid.box((a + b) / 2, floor + 0.55, back - 3.37, b - a, 1.1, 0.04, 'YZ', 24);
    railing(solid, a, b, floor, back - 0.1, C.rail);
  }
  // Kiosks and exits glow in the gap: warm pockets that give the stand its depth.
  for (const x of [-25, -17, -9.5, 9.5, 17, 25]) {
    const kiosk = Math.abs(x) % 2 > 0.4;
    s.glow.at(SOUTH.x, 0, SOUTH.z);
    s.glow.pane([x - 1.5, floor + 1, back - 3.33], [x + 1.5, floor + 1, back - 3.33], [x + 1.5, floor + 2.1, back - 3.33], [x - 1.5, floor + 2.1, back - 3.33],
      kiosk ? '#ffb468' : '#ffd6a0', 0.12 / GLOW_RANGE, (kiosk ? 1.5 : 1) / GLOW_RANGE);
    solid.paint(C.soot, FINISH.paint);
    for (let i = -2; i <= 2; i++) solid.box(x + i * 0.72, floor + 1.55, back - 3.3, 0.07, 1.2, 0.06, 'xXZ');
    solid.box(x, floor + 2.25, back - 3.1, 3.4, 0.3, 0.6);
    s.lights.push({ x, y: floor + 1.7, z: SOUTH.z + back - 2.4, color: C.warm, power: 2.6, reach: 2.4 });
  }
  // Soffit and fascia of the upper tier.
  const { depth, rows, rise, tread, y, base } = southHigh;
  solid.paint(C.soot, FINISH.concrete, 1.3);
  solid.quad([-half, y + rows * rise - 1, -(depth + rows * tread)], [half, y + rows * rise - 1, -(depth + rows * tread)], [half, base, -depth], [-half, base, -depth], undefined, 15, 4);
  solid.paint(C.oxide, FINISH.paint);
  solid.box(0, base + 0.08, -depth + 0.03, 2 * half, 0.16, 0.08, 'yYZ', 24);
  solid.paint(C.cream, FINISH.paint, 0.8);
  solid.box(0, base + 0.2, -depth + 0.02, 2 * half, 0.05, 0.05, 'yYZ', 24);
  solid.paint('#7d838a', FINISH.concrete);
  solid.box(0, y + 0.03, -depth, 2 * half, 0.07, 0.24, 'YZz', 24);
  railing(solid, -half, half, y + 0.06, -depth + 0.02, C.rail, 0.85);
  for (const x of spaced(-half - 6, half + 6, 12)) {
    // Raking columns that carry the upper tier.
    solid.paint(C.concrete, FINISH.concrete, 0.9);
    solid.box(x, (floor + y + 2.2) / 2, back - 0.9, 0.6, y + 2.2 - floor, 0.8, 'xXzZ', 1);
  }
  // Windbreak behind the last row.
  const top = y + rows * rise;
  solid.at(SOUTH.x, 0, SOUTH.z, SOUTH.yaw);
  solid.paint(C.soot, FINISH.paint, 1.3);
  solid.quad([-half, top - 0.6, -(depth + rows * tread)], [half, top - 0.6, -(depth + rows * tread)], [half, 17.6, -(depth + rows * tread) - 0.2], [-half, 17.6, -(depth + rows * tread) - 0.2], undefined, 30, 3);
  buildRoof(steel, s.lights, SOUTH, {
    ...TRUSS, from: -half, to: half, back: 14.6, front: 0.8, backY: 15.4, frontY: 16.9, backH: 2.1, frontH: 0.7, base: 0, bay: 7.5, panels: 7,
    strips: [10.5, 5], stripPower: 0.42, floods: 2,
  });
  for (const x of [-22.5, -7.5, 7.5, 22.5]) speakers(solid, x, 15.4, SOUTH.z - 2, 0);
  // The sign of the old works still burns on the roof.
  solid.at(0, 0, SOUTH.z);
  s.glow.at(0, 0, SOUTH.z);
  neon(s.glow, solid, { text: 'LA CALDERA', x: 0, y: 18.7, z: -1.2, size: 1.9, color: '#ff5a14', power: 3.2, frame: C.darkSteel });
  s.lights.push({ x: -8, y: 19.6, z: SOUTH.z - 0.6, x2: 8, y2: 19.6, z2: SOUTH.z - 0.6, color: '#ff8a3a', power: 1.6, reach: 2 });
  s.zones.push(
    { min: [-half - 6, -1, SOUTH.z - 30], max: [half + 6, 22, SOUTH.z + 2.5], open: 0.34, soft: 11 },
    { min: [-half - 6, 4, SOUTH.z - 30], max: [half + 6, y, SOUTH.z - depth + 1], open: 0.4, soft: 2.5 },
  );
  s.lights.push(
    // LED boards and pitch throw light on the front wall and the first rows.
    { x: -half, y: 0.6, z: -7.5, x2: half, y2: 0.6, z2: -7.5, color: '#cfe6d6', power: 0.5, reach: 2.4 },
  );
}

/** Main stand: one rake, a band of glazed boxes, the players' tunnel and the television gantry. */
function mainStand(s: Workshop, steel: SteelBatches): void {
  const { solid, seats } = s.chunk('west');
  buildTier(solid, seats, s.glow, s.sink, s.lights, WEST, west, PAINT);
  const back = -(west.rows * west.tread), floor = west.y + west.rows * west.rise;
  solid.at(WEST.x, 0, WEST.z, WEST.yaw);
  s.glow.at(WEST.x, 0, WEST.z, WEST.yaw);
  solid.paint(C.oxide, FINISH.paint);
  for (const [a, b] of [[west.from, -2.4], [2.4, west.to]] as const) {
    solid.box((a + b) / 2, 0.3, 0.012, b - a, 0.45, 0.02, 'YZ', 20);
    railing(solid, a, b, west.y, 0.03, C.rail, 1, 2.4);
  }
  // Boxes: lit rooms behind dark mullions, people standing at the glass, a cream sill.
  const mid = (west.from + west.to) / 2, length = west.to - west.from;
  solid.paint(C.soot, FINISH.paint);
  solid.quad([west.from, floor - 0.5, back], [west.to, floor - 0.5, back], [west.to, floor + 0.9, back], [west.from, floor + 0.9, back], undefined, 30);
  solid.quad([west.from, floor + 3, back], [west.to, floor + 3, back], [west.to, floor + 3.4, back], [west.from, floor + 3.4, back], undefined, 30);
  solid.paint(C.cream, FINISH.paint, 0.55);
  solid.box(mid, floor + 0.92, back + 0.08, length, 0.1, 0.3, 'yYZ', 30);
  const rnd = random(31);
  for (let x = west.from; x < west.to - 1; x += 2.75) {
    const lit = rnd() < 0.86 ? 0.3 + 0.9 * rnd() : 0.04;
    const [y0, y1, z] = [floor + 0.97, floor + 3, back + 0.02];
    s.glow.pane([x + 0.08, y0, z], [x + 2.67, y0, z], [x + 2.67, y1, z], [x + 0.08, y1, z], rnd() < 0.8 ? '#ffb469' : '#cfdcea', (lit * 0.14) / GLOW_RANGE, lit / GLOW_RANGE);
    solid.paint(C.soot, FINISH.paint, 0.6);
    solid.box(x, floor + 2, back + 0.08, 0.16, 2.1, 0.16, 'xXZ');
    solid.box(x + 1.37, floor + 2, back + 0.05, 0.05, 2, 0.08, 'xXZ');
    solid.box(x + 1.37, floor + 2.55, back + 0.05, 2.6, 0.04, 0.06, 'yYZ');
    if (!s.rich) continue;
    for (let i = 0; i < 3; i++) {
      if (rnd() < 0.35) continue;
      const px = x + 0.4 + i * 0.85 + rnd() * 0.3, h = 1.25 + 0.2 * rnd();
      solid.disc([px, floor + 0.9 + h, back + 0.06], [0, 0, 1], 0.13, 8);
      const [hip, neck] = [floor + 0.9, floor + 0.78 + h];
      solid.quad([px - 0.17, hip, z + 0.04], [px + 0.17, hip, z + 0.04], [px + 0.24, neck - 0.14, z + 0.04], [px - 0.24, neck - 0.14, z + 0.04]);
      solid.quad([px - 0.24, neck - 0.14, z + 0.04], [px + 0.24, neck - 0.14, z + 0.04], [px + 0.08, neck + 0.04, z + 0.04], [px - 0.08, neck + 0.04, z + 0.04]);
    }
  }
  s.lights.push({ x: WEST.x + back + 1.2, y: floor + 2, z: 108, x2: WEST.x + back + 1.2, y2: floor + 2, z2: -1, color: C.warm, power: 0.45, reach: 2.6 });
  buildTier(solid, seats, s.glow, s.sink, s.lights, WEST, westHigh, { ...PAINT, wall: C.soot });
  solid.at(WEST.x, 0, WEST.z, WEST.yaw);
  solid.paint(C.oxide, FINISH.paint);
  solid.box(mid, westHigh.base + 0.1, -westHigh.depth + 0.03, length, 0.2, 0.08, 'yYZ', 30);
  railing(solid, west.from, west.to, westHigh.y, -westHigh.depth + 0.03, C.rail, 0.85, 2.75);
  const top = westHigh.y + westHigh.rows * westHigh.rise, last = -(westHigh.depth + westHigh.rows * westHigh.tread);
  solid.paint(C.soot, FINISH.concrete, 1.2);
  solid.quad([west.from, westHigh.base, last], [west.to, westHigh.base, last], [west.to, westHigh.base, -westHigh.depth], [west.from, westHigh.base, -westHigh.depth], undefined, 30);
  solid.paint(C.wall, FINISH.paint, 0.8);
  solid.quad([west.from, top - 0.6, last], [west.to, top - 0.6, last], [west.to, 17.8, last - 0.1], [west.from, 17.8, last - 0.1], undefined, 30, 2);
  buildRoof(steel, s.lights, WEST, {
    ...TRUSS, from: west.from, to: west.to, back: 15.6, front: 0.8, backY: 15.8, frontY: 17.2, backH: 2.1, frontH: 0.7, base: 0, bay: 10, panels: 6,
    strips: [10.5, 4.5], stripPower: 0.4, floods: 1,
  });
  // Television gantry hanging from the trusses on the halfway line.
  const g = { x: WEST.x - 3.6, y: 13.6, z: WEST.z };
  cameraPlatform({ solid, glow: s.glow }, g.x, g.y, g.z, WEST.yaw, 9);
  for (const dx of [-4.4, 4.4]) for (const dz of [-1, 1]) solid.tube([dx, 0, dz], [dx, 3.6, dz], 0.035, 0.035, 4);
  for (const dz of [-3, 0, 3]) tripodCamera({ solid, glow: s.glow }, g.x, g.y, g.z + dz, WEST.yaw, 1.4, -0.3);
  playerTunnel({ solid, glow: s.glow }, s.lights, WEST.x, WEST.z, WEST.yaw, '#5a2a18', C.oxide);
  s.banners.at(WEST.x, 0, WEST.z, WEST.yaw).hang({ slogan: 12, x: -2.3, width: 4.6, y: 3.47, z: 1.97, height: 0.52 });
  for (const side of [-1, 1]) dugout({ solid, glow: s.glow }, s.glass, s.lights, -37.6, WEST.z + side * 9.5, WEST.yaw, 8.2, side < 0 ? C.oxide : '#2f4a63');
  s.zones.push({ min: [WEST.x - 30, -1, -8], max: [WEST.x + 2.5, 24, 114], open: 0.3, soft: 10 });
}

/** Popular side: a taller rake whose seats spell the name of the ground, under the oldest roof. */
function popularSide(s: Workshop, steel: SteelBatches): void {
  const { solid, seats } = s.chunk('east');
  buildTier(solid, seats, s.glow, s.sink, s.lights, EAST, east, PAINT);
  const back = -(east.rows * east.tread), floor = east.y + east.rows * east.rise;
  solid.at(EAST.x, 0, EAST.z, EAST.yaw);
  solid.paint(C.oxide, FINISH.paint);
  solid.box((east.from + east.to) / 2, 0.3, 0.012, east.to - east.from, 0.45, 0.02, 'YZ', 40);
  railing(solid, east.from, east.to, east.y, 0.03, C.rail, 1, 2.4);
  solid.paint(C.wall, FINISH.paint, 0.8);
  solid.quad([east.from, floor - 0.5, back], [east.to, floor - 0.5, back], [east.to, 15.8, back - 0.2], [east.from, 15.8, back - 0.2], undefined, 40, 2);
  solid.paint(C.oxide, FINISH.paint);
  solid.box((east.from + east.to) / 2, floor + 1.4, back + 0.02, east.to - east.from, 0.5, 0.04, 'YZ', 40);
  buildRoof(steel, s.lights, EAST, {
    ...TRUSS, from: east.from, to: east.to, back: 15.8, front: 0.6, backY: 13.6, frontY: 15.4, backH: 2.2, frontH: 0.7, base: 0, bay: 10, panels: 6,
    strips: [9, 4], stripPower: 0.42, floods: 1,
  });
  s.zones.push({ min: [EAST.x - 2.5, -1, -8], max: [EAST.x + 30, 24, 114], open: 0.3, soft: 10 });
}

/** Far end: two decks around the furnace gate, a screen in each corner and the big one high behind them, open to the night. */
function farEnd(s: Workshop): readonly TierSpec[] {
  const decks = farDecks(s, { row: ROWS.north, pitch: 0.6, paint: PAINT, band: '#8f3618', edge: '#ff7a2c', warm: '#ffc78a' });
  furnaceGate(s);
  cornerScreens(s);
  s.screens.push({ x: 0, y: 23.4, z: PITCH.length + 29, yaw: Math.PI, width: 20, tilt: 0.1, legs: 23.4 });
  return decks;
}

/** Ground around the pitch, corners, cameras, press and the small things that make a match night. */
function pitchside(s: Workshop, steel: SteelBatches): void {
  const { solid } = s.chunk('furniture');
  const out = { solid, glow: s.glow };
  groundAndKerb(solid, '#2a2e32', C.oxideDark, { x: 62, near: -40, far: 150 });

  // Corners behind the goal line: a lit service gate on one side, a low wall on the other, masts and screens.
  playerTunnel(out, s.lights, -35.2, -7.4, 0.72, '#5a2a18', C.wall);
  for (const x of [-4.4, 4.4]) {
    solid.at(-35.2, 0, -7.4, 0.72);
    solid.paint(C.wall, FINISH.paint);
    solid.box(x, 1.5, 0, 4, 3, 0.4, 'xXyYzZ', 3);
    railing(solid, x - 2, x + 2, 3, 0.1, C.rail, 0.9, 1.6);
  }
  for (const side of [1]) {
    solid.at(side * 34.7, 0, -6.6, side * -0.7);
    solid.paint(C.wall, FINISH.paint);
    solid.box(0, 1.5, 0, 8.6, 3, 0.4, 'xXyYzZ', 4);
    solid.paint(C.oxide, FINISH.paint);
    solid.box(0, 0.35, 0.21, 8.6, 0.5, 0.02, 'YZ', 4);
    railing(solid, -4.3, 4.3, 3, 0.1, C.rail, 0.9, 1.6);
  }
  const aim = [0, 1, 9] as const;
  const masts = [[-34, -15.5, 0.05], [34, -15.5, 0.3], [-44, PITCH.length + 14, 0.55], [44, PITCH.length + 14, 0.75]] as const;
  for (const [x, z, strike] of masts) {
    const p = buildTower(steel, {
      x, z, height: z < 0 ? 22 : 27, aim: z < 0 ? aim : [0, 1, 88], columns: 6, rows: 5, steel: C.darkSteel, accent: C.steel, strike,
    });
    s.floodlights.push(new Vector3(p[0], p[1], p[2]));
  }
  s.screens.push({ x: -35.4, y: 10.6, z: -9.6, yaw: 0.72, width: 9.6, tilt: 0.12, legs: 10.6 }, { x: 35.4, y: 10.6, z: -9.6, yaw: -0.72, width: 9.6, tilt: 0.12, legs: 10.6 });

  // LED perimeter: calmer right behind the goal, where the ball has to read.
  s.boards.push(
    { x: 0, z: -7.5, yaw: 0, length: 11.4, dim: 0.5, calm: true }, { x: -8.55, z: -7.5, yaw: 0, length: 5.7, dim: 0.6 }, { x: 8.55, z: -7.5, yaw: 0, length: 5.7, dim: 0.6 }, { x: -20.65, z: -7.5, yaw: 0, length: 18.3, dim: 0.85 }, { x: 20.65, z: -7.5, yaw: 0, length: 18.3, dim: 0.85 },
    { x: -37.3, z: 23.4, yaw: Math.PI / 2, length: 45.6, dim: 0.95 }, { x: -37.3, z: 84.4, yaw: Math.PI / 2, length: 45.6, dim: 0.95 },
    { x: 37.3, z: 52.5, yaw: -Math.PI / 2, length: 106.4, dim: 0.95 }, { x: 0, z: PITCH.length + 7.5, yaw: Math.PI, length: 68.4, dim: 0.9 },
  );

  matchNight(s, solid, { flag: C.oxide, cone: '#e8662a', press: [[-8.1, -6.55, 0.1, 4, 1], [7.8, -6.55, -0.08, 4, 2], [16.8, -6.4, -0.3, 4, 3], [-21.4, -6.4, 0.25, 3, 5]] });
  // A warm pool in front of the gate in the corner.
  s.lights.push({ x: -33.5, y: 2.6, z: -4.6, color: C.warm, power: 1.4, reach: 3 }, { x: 33.5, y: 2.6, z: -4.6, color: C.warm, power: 1.4, reach: 3 });
  s.lights.push({ x: 0, y: GOAL.height, z: -7.2, color: C.cool, power: 0.14, reach: 9 });
}

/** The boiler works the ground is named after, and the city around it. */
function works(s: Workshop): void {
  const b = s.skyline;
  const stack = (x: number, z: number, h: number, r: number): void => {
    b.at(0, 0, 0);
    silhouette(b, 0.16, () => {
      b.lathe(x, 0, z, [[r * 1.5, 0], [r * 1.12, h * 0.2], [r * 0.86, h * 0.7], [r * 0.8, h * 0.955], [r * 0.98, h * 0.96], [r * 0.98, h]], 14);
    });
    s.glow.at(0, 0, 0).paint('#ff3a20', 6 / GLOW_RANGE);
    // Behind the home end only the tops are lit: a lower beacon would read as part of the sign on the roof.
    for (const y of z < 0 ? [h + 0.4] : [h * 0.72, h + 0.4]) s.glow.box(x, y, z + (z < 0 ? r : -r), 0.7, 0.7, 0.7);
    s.glow.paint('#ff8a3c', 1.1 / GLOW_RANGE);
    const first = [r * 1.0, h * 0.93] as const;
    s.glow.lathe(x, 0, z, [[first[0] * 0.88, first[1]], [first[0] * 0.88, first[1] + h * 0.012]], 14);
  };
  stack(-29, -62, 58, 2.7);
  stack(-21.5, -68, 47, 2.3);
  stack(27, -74, 64, 3);
  stack(-30, 188, 66, 3.2);
  stack(-14, 196, 52, 2.6);
  stack(44, 182, 60, 3);
  // Cooling towers and saw-tooth halls.
  silhouette(b, 0.12, () => {
    for (const [x, z, h] of [[-56, -66, 34], [62, 178, 40], [58, -78, 38]] as const) {
      b.lathe(x, 0, z, [[h * 0.46, 0], [h * 0.36, h * 0.3], [h * 0.285, h * 0.62], [h * 0.275, h * 0.76], [h * 0.31, h]], 20);
    }
    for (const [x0, z, n] of [[-60, 168, 9], [8, 166, 8], [-44, -52, 8], [14, -54, 6]] as const) {
      const facing = z < 0 ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const x = x0 + i * 7;
        b.quad([x, 0, z], [x + 7, 0, z], [x + 7, 11, z], [x, 16.5, z]);
        b.quad([x, 16.5, z], [x + 0.01, 16.5, z - facing * 20], [x + 7, 11, z - facing * 20], [x + 7, 11, z]);
      }
    }
  });
  // Lit skylights of the halls.
  s.glow.at(0, 0, 0).paint('#ff9a4a', 0.7 / GLOW_RANGE);
  for (const [x0, z, n] of [[-60, 167.6, 9], [8, 165.6, 8], [-44, -51.6, 8], [14, -53.6, 6]] as const) {
    for (let i = 0; i < n; i += 1) if ((i * 5) % 3 !== 1) s.glow.quad([x0 + i * 7 + 1, 7.4, z], [x0 + i * 7 + 5.4, 7.4, z], [x0 + i * 7 + 5.4, 9.6, z], [x0 + i * 7 + 1, 9.6, z]);
  }
  // The works own the sky behind the home end: nothing may stand behind the sign on its roof.
  cityRing(s, { seed: 808, count: 74, base: 0, near: [92, 104], far: [122, 126], heights: [13, 20, 34], density: 0.16, skip: (x, z) => z < 0 && Math.abs(x) < 34 });
}

/** Painted sheets of the home end. Dark ones go behind the goal, loud ones to the sides. */
const SLOGANS: VenueTheme['slogans'] = [
  { words: 'AQUÍ NO TIEMBLA NADIE', cloth: '#17191c', ink: '#8c836f', style: 'brush' },
  { words: 'HASTA LA ÚLTIMA BRASA', cloth: '#21100b', ink: '#5e361e', style: 'brush' },
  { words: 'FONDO SUR', cloth: '#a33d18', ink: '#efe3cb', second: '#e8dcc4', style: 'halves' },
  { words: 'ELEVEN METERS. NO MERCY.', cloth: '#a99d85', ink: '#17171a', style: 'brush' },
  { words: 'FORJADOS A FUEGO LENTO', cloth: '#22262b', ink: '#e07b3a', second: '#a8421c', style: 'stencil' },
  { words: 'KEEPER, CAN YOU HEAR US?', cloth: '#8e3216', ink: '#f2e6cf', style: 'brush' },
  { words: 'MIL GARGANTAS, UN LATIDO', cloth: '#a89c84', ink: '#702510', second: '#702510', style: 'halves' },
  { words: 'EL HORNO NUNCA DUERME', cloth: '#1a1c1f', ink: '#d8cdb6', second: '#a8421c', style: 'stencil' },
  { words: 'PEÑA EL TIZÓN', cloth: '#24282d', ink: '#e8dcc4', second: '#a8421c', style: 'halves' },
  { words: 'BORN BESIDE THE FURNACE', cloth: '#a8421c', ink: '#191a1c', style: 'brush' },
  { words: 'LA CALDERA HIERVE', cloth: '#15171a', ink: '#e8dcc4', second: '#a8421c', style: 'stencil' },
  { words: 'ONCE PASOS, UNA VIDA', cloth: '#9f947d', ink: '#1c2025', style: 'brush' },
  { words: 'LA CALDERA', cloth: '#8f3618', ink: '#efe3cb', style: 'stencil', second: '#8f3618' },
];

function hangBanners(s: Workshop): void {
  const b = s.banners;
  b.at(SOUTH.x, 0, SOUTH.z, SOUTH.yaw);
  // On the railing, but never within the frame of the goal.
  const low: [number, number, number][] = [[2, -9.4, 3.5], [7, 5.9, 5.2], [9, -16, 6.2], [3, 11.8, 6.4], [4, -22.8, 6.2], [5, 19, 6.4], [8, -28.6, 4.8], [11, 25.9, 3.9]];
  for (const [slogan, x, width] of low) b.hang({ slogan, x, width, y: 2.32, z: 0.1, height: 0.86 + (slogan % 3) * 0.1 });
  // On the boiler wall, over the crossbar once the lens has risen: soot and ember, quieter than any scarf beside it.
  b.hang({ slogan: 1, x: -4.3, width: 8.6, y: 2.93, z: -8.18, height: 1.25 });
  // Fascia of the upper tier.
  const high: [number, number, number][] = [[10, -17, 11], [6, 6.2, 9], [2, 17.4, 7], [11, -25.4, 7.6], [8, 25, 4.8]];
  for (const [slogan, x, width] of high) b.hang({ slogan, x, width, y: 9, z: -southHigh.depth + 0.12, height: 1.55 });
  b.at(NORTH.x, 0, NORTH.z, NORTH.yaw);
  for (const [slogan, x, width] of [[9, -33.6, 8], [7, -25, 7.6], [5, -16.8, 7.6], [3, 9.2, 7.6], [0, 17.4, 7.6], [4, 25.6, 8]] as const) b.hang({ slogan, x, width, y: 2.25, z: 0.12, height: 1.2 });
  b.at(EAST.x, 0, EAST.z, EAST.yaw);
  for (const [slogan, x, width] of [[1, -50, 9], [6, -38, 9], [9, -24, 9], [4, -8, 9], [11, 8, 9], [3, 24, 9]] as const) b.hang({ slogan, x, width, y: 1.92, z: 0.1, height: 1.1 });
  b.at(WEST.x, 0, WEST.z, WEST.yaw);
  for (const [slogan, x, width] of [[7, 38, 9], [2, 27, 7], [10, 13, 10], [5, -20, 9], [8, -36, 7]] as const) b.hang({ slogan, x, width, y: 1.92, z: 0.1, height: 1.1 });
}

/** Seats: soot, with oxide blocks and the name of the ground in cream. */
function mosaic(c: CanvasRenderingContext2D): void {
  const { width: W } = MOSAIC;
  const rnd = random(64);
  const block2 = (row: number, rows: number, base: string, accent: string, step: number): void => {
    c.fillStyle = base;
    c.fillRect(0, row, W, rows);
    c.fillStyle = accent;
    // Bands leaning like the logo.
    for (let y = 0; y < rows; y++) for (let x = 0; x < W; x += step) c.fillRect(x + Math.round(y * 0.8), row + y, Math.round(step * 0.3), 1);
  };
  block2(ROWS.southLow, 16, '#7a2e14', '#2a2e33', 26);
  block2(ROWS.southHigh, 16, '#30353b', '#7a2e14', 34);
  block2(ROWS.west, 14, '#343a41', '#262b30', 40);
  block2(ROWS.westHigh, 10, '#7a2e14', '#30353b', 30);
  block2(ROWS.east, 22, '#30353b', '#2a2f34', 40);
  block2(ROWS.north, 26, '#7a2e14', '#692611', 44);
  seatWord(c, 'LA CALDERA', ROWS.east + 3, 13, 88, 126, C.cream);
  seatWord(c, 'CALDERA', ROWS.west + 2, 9, 134, 60, C.cream);
  // Sun-bleached and replaced seats.
  for (let i = 0; i < 900; i++) {
    c.globalAlpha = 0.25 * rnd();
    c.fillStyle = rnd() < 0.5 ? '#000000' : '#c9bda4';
    c.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * MOSAIC.height), 1, 1);
  }
  c.globalAlpha = 1;
}

/** La Caldera: a steep, compact ground wedged between the chimneys of an old boiler works. */
export const CALDERA: VenueTheme = {
  name: 'LA CALDERA',
  turf: {
    light: '#4a7d2f', dark: '#326324', dry: '#69783a', soil: '#4b4526', band: 5.5, contrast: 0.2, sheen: 0.8, lanes: 0.7, wear: 1, chalk: '#eef2ee',
    spill: [2.35, 0.9, 0.6],
  },
  skyline: { body: '#0b0f15', haze: '#4a3228', glow: '#74513f', warm: '#ffb260', cold: '#a9c8ff', hazeHeight: 9 },
  lamp: '#f2f6ff',
  steel: C.darkSteel,
  goalFrame: '#7a2c14',
  slogans: SLOGANS,
  mosaic,
  *build(s) {
    const { solid } = s.chunk('roof');
    const steel: SteelBatches = { solid, glow: s.glow, lamps: s.lamps };
    homeEnd(s, steel);
    yield;
    mainStand(s, steel);
    yield;
    popularSide(s, steel);
    yield;
    const decks = farEnd(s);
    yield;
    const guests = settleVisitors(s.sink);
    if (guests) for (const t of decks) visitorFence(s.chunk('north').solid, s.fence, NORTH, t, guests, '#5a2414', C.rail);
    pitchside(s, steel);
    yield;
    works(s);
    yield;
    hangBanners(s);
    yield;
  },
};
