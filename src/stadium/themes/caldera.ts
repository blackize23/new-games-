import { Vector3 } from 'three';
import { GOAL, PITCH } from '../../core/constants';
import { FINISH } from '../kit/Batch';
import { GLOW_RANGE, MOSAIC } from '../kit/materials';
import { random } from '../kit/random';
import { neon } from '../kit/neon';
import { silhouette } from '../kit/skyline';
import { buildTier, railing, spaced, type StandPaint, type StandPlace, type TierSpec } from '../kit/stand';
import { buildRoof, buildTower, type SteelBatches } from '../kit/steel';
import { cameraPlatform, dugout, playerTunnel, speakers, tripodCamera } from '../props';
import type { VenueTheme, Workshop } from '../Venue';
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
const southLow: TierSpec = {
  from: -half, to: half, depth: 0, y: 1.25, rows: 13, rise: 0.42, tread: 0.76, pitch: 0.5, base: 0, mosaicRow: ROWS.southLow, terrace: true,
  aisles: [-20.5, -7.6, 7.6, 20.5], vomitories: [{ x: -14, row: 6, rows: 6, width: 2.4 }, { x: 14, row: 6, rows: 6, width: 2.4 }], sector: () => 0,
};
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
const north: TierSpec = {
  from: -34, to: 34, depth: 0, y: 1.25, rows: 24, rise: 0.5, tread: 0.78, pitch: 0.6, base: 0, mosaicRow: ROWS.north, terrace: false,
  aisles: [-22, -8, 8, 22], vomitories: [-15, 0, 15].map((x) => ({ x, row: 9, rows: 5, width: 2.4 })), sector: (x) => (x < -8 ? 2 : 1),
};

const TRUSS = { steel: C.steel, sheet: '#1d2227', fascia: C.soot, stripe: C.oxide, stripColor: C.cool } as const;

/** Behind the goal: two steep tiers under a low truss roof. The wall. */
function homeEnd(s: Workshop, steel: SteelBatches): void {
  const { solid, seats } = s.chunk('south');
  buildTier(solid, seats, s.glow, s.sink, s.lights, SOUTH, southLow, PAINT);
  buildTier(solid, seats, s.glow, s.sink, s.lights, SOUTH, southHigh, { ...PAINT, wall: C.soot });
  solid.at(SOUTH.x, 0, SOUTH.z, SOUTH.yaw);
  // Oxide band along the foot of the front wall, coping on top.
  solid.paint(C.oxide, FINISH.paint);
  solid.box(0, 0.32, 0.012, 2 * half, 0.5, 0.02, 'YZ', 24);
  solid.paint('#7d838a', FINISH.concrete);
  solid.box(0, 1.27, 0, 2 * half, 0.07, 0.3, 'YZz', 24);
  railing(solid, -half, half, 1.3, 0.05, C.rail);
  // Concourse behind the lower tier.
  const back = -(southLow.rows * southLow.tread);
  const floor = southLow.y + (southLow.rows - 1) * southLow.rise;
  solid.paint(C.concrete, FINISH.concrete, 0.8);
  solid.quad([-half, floor, back], [half, floor, back], [half, floor, back - 3.4], [-half, floor, back - 3.4], undefined, 15);
  solid.paint(C.wall, FINISH.paint);
  solid.quad([-half, floor, back - 3.4], [half, floor, back - 3.4], [half, 12, back - 3.4], [-half, 12, back - 3.4], undefined, 30, 3);
  solid.paint(C.oxide, FINISH.paint);
  solid.box(0, floor + 0.55, back - 3.37, 2 * half, 1.1, 0.04, 'YZ', 30);
  railing(solid, -half, half, floor, back - 0.1, C.rail);
  // Kiosks and exits glow in the gap: warm pockets that give the stand its depth.
  for (const x of [-25, -17, -9.5, -3.2, 3.2, 9.5, 17, 25]) {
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

/** Far end: open to the night, with the big screen and the works behind it. */
function farEnd(s: Workshop): void {
  const { solid, seats } = s.chunk('north');
  buildTier(solid, seats, s.glow, s.sink, s.lights, NORTH, north, PAINT);
  const back = -(north.rows * north.tread), floor = north.y + (north.rows - 1) * north.rise;
  solid.at(NORTH.x, 0, NORTH.z, NORTH.yaw);
  solid.paint(C.oxide, FINISH.paint);
  solid.box(0, 0.32, 0.012, 68, 0.5, 0.02, 'YZ', 20);
  railing(solid, -34, 34, north.y, 0.03, C.rail, 1.05, 2.4);
  solid.paint(C.wall, FINISH.paint);
  solid.quad([-34, floor - 0.5, back], [34, floor - 0.5, back], [34, floor + 2.6, back], [-34, floor + 2.6, back], undefined, 24);
  solid.paint(C.oxide, FINISH.paint);
  solid.box(0, floor + 2.65, back, 68, 0.24, 0.2, 'yYZz', 24);
  for (const x of [-24, -12, 12, 24]) {
    s.glow.at(NORTH.x, 0, NORTH.z, NORTH.yaw).paint('#ffe0b0', 4 / GLOW_RANGE);
    s.glow.box(x, floor + 2.4, back + 0.2, 1.2, 0.16, 0.12);
    s.lights.push({ x: -x, y: floor + 2.1, z: NORTH.z - back - 0.8, color: C.warm, power: 1.8, reach: 3 });
  }
  s.screens.push({ x: 0, y: floor + 8.4, z: NORTH.z - back + 1.2, yaw: NORTH.yaw, width: 20, tilt: 0.1, legs: floor + 8.4 });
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
    { x: 0, z: -7.5, yaw: 0, length: 22.8, dim: 0.5 }, { x: -20.65, z: -7.5, yaw: 0, length: 18.3, dim: 0.85 }, { x: 20.65, z: -7.5, yaw: 0, length: 18.3, dim: 0.85 },
    { x: -37.3, z: 23.4, yaw: Math.PI / 2, length: 45.6, dim: 0.95 }, { x: -37.3, z: 84.4, yaw: Math.PI / 2, length: 45.6, dim: 0.95 },
    { x: 37.3, z: 52.5, yaw: -Math.PI / 2, length: 106.4, dim: 0.95 }, { x: 0, z: PITCH.length + 7.5, yaw: Math.PI, length: 68.4, dim: 0.9 },
  );

  matchNight(s, solid, { flag: C.oxide, cone: '#e8662a' });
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
  { words: 'HASTA LA ÚLTIMA BRASA', cloth: '#23130f', ink: '#96683f', style: 'brush' },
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
  // On the railing. Right behind the goal they are dark: white woodwork must stay the lightest thing there.
  const low: [number, number, number][] = [[0, -4.75, 4.7], [1, 0.05, 4.8], [2, -8.6, 3.4], [7, 5.6, 5.2], [9, -15.6, 6], [3, 11.6, 6.4], [4, -22.8, 6.2], [5, 19, 6.4], [8, -28.6, 4.8], [11, 25.9, 3.9]];
  for (const [slogan, x, width] of low) b.hang({ slogan, x, width, y: 2.32, z: 0.1, height: 0.86 + (slogan % 3) * 0.1 });
  // Fascia of the upper tier.
  const high: [number, number, number][] = [[10, -5.6, 11.2], [6, 7.2, 8.4], [4, -15.4, 8.6], [2, 17.4, 7], [11, -24.6, 7.8], [8, 25, 4.8]];
  for (const [slogan, x, width] of high) b.hang({ slogan, x, width, y: 9, z: -southHigh.depth + 0.12, height: 1.55 });
  b.at(NORTH.x, 0, NORTH.z, NORTH.yaw);
  for (const [slogan, x, width] of [[5, -9, 8], [3, 3, 9], [0, 14, 9], [7, -20, 9], [9, -31, 9]] as const) b.hang({ slogan, x, width, y: 2.25, z: 0.12, height: 1.2 });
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
  seatWord(c, '11 METROS', ROWS.north + 5, 14, 57, 96, C.cream);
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
    light: '#397d3c', dark: '#24622d', dry: '#6e7440', soil: '#54452f', band: 5.5, contrast: 0.12, sheen: 0.88, checks: 0, wear: 1, chalk: '#eef2ee',
  },
  skyline: { body: '#0b0f15', haze: '#4a3228', glow: '#74513f', warm: '#ffb260', cold: '#a9c8ff', hazeHeight: 9 },
  lamp: '#f2f6ff',
  steel: C.darkSteel,
  slogans: SLOGANS,
  mosaic,
  build(s) {
    const { solid } = s.chunk('roof');
    const steel: SteelBatches = { solid, glow: s.glow, lamps: s.lamps };
    homeEnd(s, steel);
    mainStand(s, steel);
    popularSide(s, steel);
    farEnd(s);
    pitchside(s, steel);
    works(s);
    hangBanners(s);
  },
};
