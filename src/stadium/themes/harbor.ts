import { Vector3 } from 'three';
import { PITCH } from '../../core/constants';
import { flag, puff } from '../kit/air';
import { FINISH } from '../kit/Batch';
import { GLOW_RANGE, MOSAIC } from '../kit/materials';
import { neon } from '../kit/neon';
import { CONTAINER, cargoShip, container, gantryCrane, quayLamp } from '../kit/port';
import { random } from '../kit/random';
import { settleVisitors, visitorFence } from '../kit/visitors';
import { silhouette } from '../kit/skyline';
import { buildTier, railing, type StandPaint, type StandPlace, type TierSpec } from '../kit/stand';
import { buildRoof, buildTower, type SteelBatches } from '../kit/steel';
import { dugout, playerTunnel, speakers } from '../props';
import type { VenueTheme, Workshop } from '../Venue';
import { containerGate, cornerScreens, farDecks } from './landmarks';
import { cityRing, groundAndKerb, matchNight, seatWord } from './common';

/** Painted steel of a working port: navy, teal, signal yellow, salt-bleached white. */
const C = {
  navy: '#16283d', wall: '#2b4054', concrete: '#667079', teal: '#1b7a80', yellow: '#d69a1e', white: '#d5dde0', steel: '#c3ccd1', dark: '#1a222a',
  rail: '#d6dde0', warm: '#ffc07a', sodium: '#ffab4a', cool: '#d5ebff',
} as const;
const BOXES = ['#a8431f', '#1d5f8a', '#c98a1a', '#1b7a80', '#7d868c', '#8b2a35', '#3e6b3b', '#d5dde0'] as const;
const PAINT: StandPaint = { concrete: C.concrete, wall: C.wall, nosing: C.yellow, rail: C.rail, mouth: C.white };

const ROWS = { south: 0, west: 10, east: 32, north: 50 } as const;
const SOUTH: StandPlace = { x: 0, z: -9, yaw: 0 };
const WEST: StandPlace = { x: -39.4, z: PITCH.length / 2, yaw: Math.PI / 2 };
const EAST: StandPlace = { x: 39.4, z: PITCH.length / 2, yaw: -Math.PI / 2 };
const NORTH: StandPlace = { x: 0, z: PITCH.length + 9, yaw: Math.PI };
/** Edge of the quay, and the dock cut into it right behind the goal: half width and inner edge. */
const QUAY = -16;
const DOCK = { half: 6.4, edge: -9.7 } as const;

const south: TierSpec = {
  from: -25, to: -6.8, depth: 0, y: 1.1, rows: 7, rise: 0.42, tread: 0.8, pitch: 0.5, base: 0, mosaicRow: ROWS.south, terrace: true,
  aisles: [-15.8], vomitories: [], sector: () => 0,
};
/** Two rows of dockers standing on the roof of a container. */
const deck: TierSpec = {
  from: 7.2, to: 19.1, depth: 0.1, y: 2.72, rows: 3, rise: 0.4, tread: 0.76, pitch: 0.5, base: 2.62, mosaicRow: ROWS.south + 7, terrace: false,
  aisles: [], vomitories: [], sector: () => 0,
};
const west: TierSpec = {
  from: -56, to: 52, depth: 0, y: 0.95, rows: 18, rise: 0.47, tread: 0.78, pitch: 0.58, base: 0, mosaicRow: ROWS.west, terrace: false,
  aisles: [-42, -28, -14, 14, 28, 42], vomitories: [-35, -21, 21, 35].map((x) => ({ x, row: 6, rows: 5, width: 2.2 })), gaps: [{ from: -2.4, to: 2.4, rows: 7 }],
  sector: (x) => (x > 8 ? 0 : x < -30 ? 1 : 2),
};
const east: TierSpec = {
  from: -50, to: 56, depth: 0, y: 0.95, rows: 13, rise: 0.46, tread: 0.8, pitch: 0.58, base: 0, mosaicRow: ROWS.east, terrace: false,
  aisles: [-36, -21, -7, 7, 21, 36], vomitories: [-28, 0, 28].map((x) => ({ x, row: 4, rows: 5, width: 2.2 })), sector: (x) => (x < -8 ? 0 : x > 30 ? 1 : 2),
};
const TRUSS = { steel: C.steel, sheet: C.navy, fascia: C.teal, stripe: C.white, stripColor: C.cool, base: 0 } as const;

/** Behind the goal: a dockers' terrace on one side, containers on the other, and in between nothing but water. */
function openEnd(s: Workshop): void {
  const { solid, seats } = s.chunk('south');
  buildTier(solid, seats, s.glow, s.sink, s.lights, SOUTH, south, PAINT);
  solid.at(0, 0, SOUTH.z);
  const middle = (south.from + south.to) / 2, wide = south.to - south.from;
  solid.paint(C.yellow, FINISH.paint);
  solid.box(middle, 0.98, 0.012, wide, 0.14, 0.02, 'YZ', 8);
  railing(solid, south.from, south.to, south.y, 0.05, C.rail);
  const back = -(south.rows * south.tread), top = south.y + (south.rows - 1) * south.rise;
  solid.paint(C.wall, FINISH.paint);
  solid.quad([south.to, 0, back], [south.from, 0, back], [south.from, top, back], [south.to, top, back], undefined, 8);
  railing(solid, south.from, south.to, top, back + 0.05, C.rail, 1.15, 2);
  // Flags of the home end on tall poles, all flying the way the wind comes in from the sea.
  s.wind.at(0, 0, SOUTH.z);
  [-22.5, -17.4, -12.6, -7.4].forEach((x, i) => flag(solid, s.wind, x, top, back + 0.2, 4.4 + (i % 2) * 0.9, 2.9, 1.7, i % 2 ? ['#a87614', C.navy] : ['#16666b', '#9fb0b4'], 1));

  const rnd = random(77);
  const { height: h, width: w, length: l } = CONTAINER;
  // The dockers' balcony: a painted container with three short rows on its roof, and the ladder up to it.
  solid.at(0, 0, 0);
  container(solid, 13.15, 0, SOUTH.z - 0.35, l, '#a8431f', s.rich);
  solid.paint(C.yellow, FINISH.paint);
  solid.box(13.15, h + 0.04, SOUTH.z - 0.3, l, 0.1, 0.12, 'yYZ', 8);
  buildTier(solid, seats, s.glow, s.sink, s.lights, { x: 0, z: SOUTH.z - 0.35, yaw: 0 }, deck, PAINT);
  solid.at(0, 0, SOUTH.z - 0.35);
  railing(solid, deck.from, deck.to, deck.y, 0.02, C.yellow, 1, 1.5);
  for (const y of [0.4, 0.9, 1.4, 1.9, 2.4]) solid.tube([7.25, y, 0.12], [7.75, y, 0.12], 0.02, 0.02, 4);
  for (const x of [7.25, 7.75]) solid.tube([x, 0, 0.12], [x, 3.6, 0.12], 0.025, 0.025, 4);
  for (const [x, count] of [[22.6, 3], [-29, 2]] as const) {
    solid.at(x, 0, SOUTH.z - 0.9, x > 0 ? -0.12 : 0.1);
    for (let j = 0; j < count; j++) container(solid, (rnd() - 0.5) * 0.3, j * (h + 0.03), 0, l * 0.5, BOXES[Math.floor(rnd() * BOXES.length)]!, s.rich);
  }
  // Container bar on the quiet side: one box with its long side cut open, a second one on top.
  const x = 32.6, z = SOUTH.z - 0.6;
  solid.at(0, 0, 0);
  s.glow.at(0, 0, 0);
  solid.paint(C.teal, FINISH.paint);
  solid.box(x, 0.45, z, l, 0.9, 0.1, 'xXYZ', 3);
  solid.box(x, h - 0.15, z, l, 0.3, 0.1, 'xXyZ', 3);
  for (const e of [-1, 1]) solid.box(x + e * (l / 2 - 0.12), h / 2, z - w / 2, 0.24, h, w, 'xXZ');
  solid.box(x, h, z - w / 2, l, 0.06, w, 'yY', 3);
  solid.paint('#c9a679', FINISH.paint);
  solid.box(x, 0.94, z + 0.12, l - 0.6, 0.07, 0.5, 'xXyYZ', 3);
  solid.paint('#5a4632', FINISH.paint);
  solid.quad([x - l / 2 + 0.24, 0, z - w + 0.05], [x + l / 2 - 0.24, 0, z - w + 0.05], [x + l / 2 - 0.24, h, z - w + 0.05], [x - l / 2 + 0.24, h, z - w + 0.05], undefined, 6, 3);
  for (let i = 0; i < 9; i++) {
    s.glow.paint('#ffd08a', 5 / GLOW_RANGE);
    s.glow.box(x - l / 2 + 1 + i * 1.28, h - 0.42, z + 0.02, 0.1, 0.12, 0.1);
    s.glow.paint((['#ffb45a', '#7fd6c8', '#ff8a5a'] as const)[i % 3]!, 0.8 / GLOW_RANGE);
    s.glow.box(x - l / 2 + 1 + i * 1.28, 1.5, z - w + 0.2, 0.7, 0.32, 0.08);
  }
  s.lights.push({ x: x - 4, y: 2, z: z - 0.9, x2: x + 4, y2: 2, z2: z - 0.9, color: C.warm, power: 1.7, reach: 2.4 });
  container(solid, x + 1.1, h + 0.05, z - 0.05, l, '#c98a1a', s.rich);

  // Quay: cap stone, hazard line, bollards with a slack chain, and the tyres that fend off the ships.
  solid.at(0, 0, 0);
  solid.paint('#59626a', FINISH.concrete);
  for (const side of [-1, 1]) {
    const mid = (side * (75 + DOCK.half)) / 2;
    solid.box(mid, -0.35, QUAY, 75 - DOCK.half, 0.8, 0.9, 'YZz', 20);
    solid.box(side * (DOCK.half + 0.3), -0.55, (QUAY + DOCK.edge) / 2, 0.6, 1.2, DOCK.edge - QUAY, 'xXY', 4);
  }
  solid.box(0, -0.35, DOCK.edge - 0.2, 2 * DOCK.half, 0.8, 0.5, 'YZz', 6);
  solid.paint(C.yellow, FINISH.paint, 0.55);
  for (let k = -36; k <= 36; k++) if (Math.abs(k * 2 + 0.5) > DOCK.half + 1) solid.quad([k * 2, 0.056, QUAY + 0.4], [k * 2 + 0.9, 0.056, QUAY + 0.4], [k * 2 + 1.15, 0.056, QUAY + 0.05], [k * 2 + 0.25, 0.056, QUAY + 0.05]);
  const posts = Array.from({ length: 16 }, (_, i) => -45 + i * 6);
  posts.forEach((at, i) => {
    if (Math.abs(at) < DOCK.half) return;
    solid.paint(C.dark, FINISH.metal);
    solid.lathe(at, 0.05, QUAY, [[0.26, 0], [0.18, 0.12], [0.17, 0.42], [0.3, 0.5], [0.24, 0.62], [0, 0.66]], 10);
    const next = posts[i + 1];
    if (next === undefined || Math.abs(next) < DOCK.half) return;
    const link = (t: number): [number, number, number] => [at + (next - at) * t, 0.5 - Math.sin(Math.PI * t) * 0.32, QUAY];
    for (let k = 0; k < 6; k++) solid.tube(link(k / 6), link((k + 1) / 6), 0.024, 0.024, 4);
  });
  for (const at of [-44, -27.4, 7.4, 27.6, 44]) quayLamp(solid, s.glow, s.lights, at, QUAY + 0.9, 7.5, C.sodium);
}

/** The basin with a feeder ship across it, being worked by the cranes of the far quay. */
function port(s: Workshop): void {
  const { solid } = s.chunk('port');
  const rnd = random(5150);
  const pier = -106, ship = { x: -13, z: -74, length: 46 };
  solid.at(0, 0, 0);
  solid.paint('#3b444c', FINISH.concrete);
  solid.quad([-190, 0.4, pier], [190, 0.4, pier], [190, 0.4, -150], [-190, 0.4, -150], undefined, 24, 4);
  solid.quad([-190, -1.6, pier], [190, -1.6, pier], [190, 0.4, pier], [-190, 0.4, pier], undefined, 40);
  const deckLamps = cargoShip(solid, s.glow, ship.x, ship.z, ship.length, '#c2401f', BOXES, rnd);
  const lamps = [
    ...gantryCrane(solid, s.glow, -40, pier - 8, -2.5, 0.62, '#d06a24', 0.42),
    ...gantryCrane(solid, s.glow, 11, pier - 9, 2.9, 0.62, C.teal, 0.3),
    ...gantryCrane(solid, s.glow, 33, pier - 8, 2.5, 0.62, '#d06a24', 0.62),
  ];
  // Yard behind the ship: rows of boxes under high masts.
  solid.at(0, 0, 0);
  for (let i = 0; i < (s.rich ? 26 : 14); i++) {
    const x = -130 + i * (s.rich ? 10.4 : 19), stack = 2 + Math.floor(rnd() * 3);
    for (let j = 0; j < stack; j++) container(solid, x, 0.4 + j * 2.65, -126 - rnd() * 3, 9.6, BOXES[Math.floor(rnd() * BOXES.length)]!, false);
  }
  for (const [x, y, z] of lamps) s.lights.push({ x, y, z, color: '#ffe2b0', power: 1.3, reach: 8 });
  // The ship is a lit stage across the water: deck floods and the light that comes back from the basin.
  s.lights.push(
    ...[-16, 0, 15].map((x) => ({ x: ship.x + x, y: 13, z: ship.z + 6, color: '#ffc98a', power: 5, reach: 8 })),
    { x: ship.x - 24, y: 1, z: ship.z + 5, x2: ship.x + 24, y2: 1, z2: ship.z + 5, color: '#7fd8f0', power: 2.4, reach: 4 },
    { x: -130, y: 14, z: -117, x2: 130, y2: 14, z2: -117, color: C.sodium, power: 0.7, reach: 9 },
  );
  // Out of reach of the floodlights: everything across the water belongs to the night.
  s.zones.push({ min: [-240, -9, -240], max: [240, 120, -30], open: 0.55, soft: 8 });
  puff(s.air, { x: ship.x - 21, y: 20, z: ship.z - 6, width: 9, height: 17, color: '#64798a', thick: 0.5, glow: 0 });
  s.water = {
    x: 0, z: (DOCK.edge + pier) / 2, width: 380, depth: DOCK.edge - pier, level: -0.8, deep: '#04202c', sky: '#2f87a0',
    lights: [
      ...deckLamps.map(([x, y, z]) => ({ x, y, z, color: '#ffd39a', power: 2.6 })),
      ...lamps.filter((_, i) => i % 5 === 1).map(([x, y, z]) => ({ x, y, z, color: '#ffd9a0', power: 1.8 })),
      { x: ship.x - 17, y: 15.5, z: ship.z, color: '#cfe6ff', power: 1.8 }, { x: 12, y: 7, z: -98, color: C.sodium, power: 1.6 }, { x: 26, y: 9, z: -100, color: '#7fe6e0', power: 1.4 },
      { x: -88, y: 16, z: -118, color: C.sodium, power: 0.6 }, { x: 60, y: 16, z: -118, color: C.sodium, power: 0.6 },
    ],
  };
}

/** Main stand under a long white roof; portholes instead of boxes. */
function mainStand(s: Workshop, steel: SteelBatches): void {
  const { solid, seats } = s.chunk('west');
  buildTier(solid, seats, s.glow, s.sink, s.lights, WEST, west, PAINT);
  const back = -(west.rows * west.tread), floor = west.y + west.rows * west.rise, mid = (west.from + west.to) / 2, length = west.to - west.from;
  solid.at(WEST.x, 0, WEST.z, WEST.yaw);
  s.glow.at(WEST.x, 0, WEST.z, WEST.yaw);
  for (const [a, b] of [[west.from, -2.4], [2.4, west.to]] as const) railing(solid, a, b, west.y, 0.03, C.rail, 1, 2.4);
  solid.paint(C.navy, FINISH.paint, 1.2);
  solid.quad([west.from, floor - 0.5, back], [west.to, floor - 0.5, back], [west.to, 15.4, back - 0.1], [west.from, 15.4, back - 0.1], undefined, 36, 3);
  const rnd = random(9);
  for (let x = west.from + 2; x < west.to - 1; x += 3.4) {
    const y = floor + 1.9;
    solid.paint(C.steel, FINISH.metal);
    solid.tube([x, y, back], [x, y, back + 0.14], 0.82, 0.76, 16);
    s.glow.paint(rnd() < 0.82 ? '#ffbe78' : '#bfe0ea', (0.15 + 0.7 * rnd()) / GLOW_RANGE);
    s.glow.disc([x, y, back + 0.05], [0, 0, 1], 0.68, 16);
  }
  solid.paint(C.yellow, FINISH.paint, 0.8);
  solid.box(mid, floor + 0.55, back + 0.03, length, 0.2, 0.04, 'YZ', 36);
  s.lights.push({ x: WEST.x + back + 1, y: floor + 1.9, z: 108, x2: WEST.x + back + 1, y2: floor + 1.9, z2: 1, color: C.warm, power: 0.4, reach: 2.4 });
  buildRoof(steel, s.lights, WEST, {
    ...TRUSS, from: west.from, to: west.to, back: 15.2, front: 0.4, backY: 14.6, frontY: 13.4, backH: 2.4, frontH: 0.6, bay: 9, panels: 6, strips: [10, 4], stripPower: 0.45, floods: 1,
  });
  playerTunnel({ solid, glow: s.glow }, s.lights, WEST.x, WEST.z, WEST.yaw, C.wall, C.teal);
  s.banners.at(WEST.x, 0, WEST.z, WEST.yaw).hang({ slogan: 12, x: -2.3, width: 4.6, y: 3.47, z: 1.97, height: 0.52 });
  for (const side of [-1, 1]) dugout({ solid, glow: s.glow }, s.glass, s.lights, -37.6, WEST.z + side * 9.5, WEST.yaw, 8.2, side < 0 ? C.teal : '#7a3a22');
  s.zones.push({ min: [WEST.x - 30, -1, -4], max: [WEST.x + 2.5, 24, 114], open: 0.32, soft: 10 });
}

/** East: a rake of seats backed by a wall of stacked containers, open to the sky. */
function containerSide(s: Workshop): void {
  const { solid, seats } = s.chunk('east');
  buildTier(solid, seats, s.glow, s.sink, s.lights, EAST, east, PAINT);
  const back = -(east.rows * east.tread), floor = east.y + (east.rows - 1) * east.rise;
  solid.at(EAST.x, 0, EAST.z, EAST.yaw);
  railing(solid, east.from, east.to, east.y, 0.03, C.rail, 1, 2.4);
  solid.paint(C.wall, FINISH.paint, 0.8);
  solid.quad([east.from, 0, back - 4], [east.to, 0, back - 4], [east.to, floor, back - 4], [east.from, floor, back - 4], undefined, 20);
  solid.paint(C.concrete, FINISH.concrete, 0.8);
  solid.box((east.from + east.to) / 2, floor - 0.1, back - 2, east.to - east.from, 0.2, 4, 'YZ', 20);
  const rnd = random(404);
  const { length: l, height: h } = CONTAINER;
  const n = Math.floor((east.to - east.from) / (l + 0.25));
  s.glow.at(EAST.x, 0, EAST.z, EAST.yaw);
  for (let i = 0; i < n; i++) {
    const x = east.from + (l + 0.25) * (i + 0.5);
    const stack = 2 + (i % 3 === 1 ? 1 : 0);
    for (let j = 0; j < stack; j++) {
      const color = BOXES[(i * 3 + j * 5) % BOXES.length]!;
      if (j === 1 && i % 2 === 0) {
        // Every other upper box is a glazed bar.
        solid.paint(color, FINISH.paint);
        for (const [y, t] of [[h + 0.25, 0.5], [2 * h - 0.1, 0.3]] as const) solid.box(x, floor + y, back - 1.3, l, t, 2.4, 'xXyYZ', 3);
        for (const e of [-1, 1]) solid.box(x + e * (l / 2 - 0.1), floor + 1.5 * h, back - 1.3, 0.2, h, 2.4, 'xXZ');
        const [y0, y1, z] = [floor + h + 0.5, floor + 2 * h - 0.25, back - 0.4];
        s.glow.pane([x - l / 2 + 0.2, y0, z], [x + l / 2 - 0.2, y0, z], [x + l / 2 - 0.2, y1, z], [x - l / 2 + 0.2, y1, z], '#ffbe78', 0.12 / GLOW_RANGE, (0.6 + 0.5 * rnd()) / GLOW_RANGE);
        solid.paint(C.dark, FINISH.paint);
        for (let k = 1; k < 6; k++) solid.box(x - l / 2 + (k * l) / 6, (y0 + y1) / 2, z + 0.05, 0.07, y1 - y0, 0.08, 'xXZ');
      } else container(solid, x + (rnd() - 0.5) * 0.3, floor + j * (h + 0.02), back - 0.15 - rnd() * 0.2, l, color, s.rich && j < 2);
    }
    if (i % 2 === 1) {
      s.glow.paint(C.cool, 8 / GLOW_RANGE);
      s.glow.box(x, floor + 2 * h + 0.5, back + 0.7, 1, 0.12, 0.18);
      solid.paint(C.steel, FINISH.metal);
      solid.tube([x, floor + 2 * h, back - 0.3], [x, floor + 2 * h + 0.56, back + 0.65], 0.04, 0.04, 4);
    }
  }
  const x = EAST.x - back - 1.2;
  s.lights.push({ x, y: floor + 6, z: 4, x2: x, y2: floor + 6, z2: 106, color: C.cool, power: 0.55, reach: 6 });
  s.zones.push({ min: [EAST.x + 2, -1, -4], max: [EAST.x + 30, 7, 114], open: 0.62, soft: 9 });
}

/** Far end: two decks in an open boat shed around a gate of containers, its name burning on the roof. */
function boatShed(s: Workshop, steel: SteelBatches): readonly TierSpec[] {
  const { solid } = s.chunk('north');
  const decks = farDecks(s, { row: ROWS.north, pitch: 0.58, paint: PAINT, band: C.teal, edge: '#5fe6dc', warm: C.warm });
  containerGate(s, BOXES, C.yellow, C.sodium);
  cornerScreens(s);
  buildRoof(steel, s.lights, NORTH, {
    ...TRUSS, from: -34, to: 34, back: 16.6, front: 2, backY: 14.4, frontY: 16.4, backH: 2.4, frontH: 0.7, bay: 8.5, panels: 6, strips: [11, 5], stripPower: 0.45, floods: 1,
  });
  solid.at(NORTH.x, 0, NORTH.z, NORTH.yaw);
  s.glow.at(NORTH.x, 0, NORTH.z, NORTH.yaw);
  neon(s.glow, solid, { text: 'HARBOR YARD', x: 0, y: 20.4, z: -3.2, size: 3.1, color: '#28d8d0', power: 2.6, frame: C.dark });
  for (const x of [-20, 20]) speakers(solid, -x, 15, NORTH.z + 3, NORTH.yaw);
  s.zones.push({ min: [-34, -1, NORTH.z + 3], max: [34, 24, NORTH.z + 30], open: 0.5, soft: 8 });
  return decks;
}

function pitchside(s: Workshop, steel: SteelBatches): void {
  const { solid } = s.chunk('furniture');
  groundAndKerb(solid, '#30373d', C.teal, { x: 75, near: DOCK.edge, far: 150 });
  solid.paint('#30373d', FINISH.concrete);
  for (const [a, b] of [[-75, -DOCK.half], [DOCK.half, 75]] as const) solid.quad([a, -0.03, DOCK.edge], [b, -0.03, DOCK.edge], [b, -0.03, QUAY], [a, -0.03, QUAY], undefined, 14, 3);
  const masts = [[-41, -14.5, 0.05], [41, -14.5, 0.3], [-45, PITCH.length + 13, 0.55], [45, PITCH.length + 13, 0.75]] as const;
  for (const [x, z, strike] of masts) {
    const p = buildTower(steel, { x, z, height: z < 0 ? 21.5 : 26, aim: z < 0 ? [0, 1, 9] : [0, 1, 88], columns: 5, rows: 5, steel: C.steel, accent: C.yellow, strike });
    s.floodlights.push(new Vector3(p[0], p[1], p[2]));
  }
  s.screens.push(
    { x: -32.2, y: 8.1, z: -11.2, yaw: 0.34, width: 9.2, tilt: 0.1, legs: 0 },
  );
  s.boards.push(
    { x: -17.9, z: -7.5, yaw: 0, length: 22.8, dim: 0.7 }, { x: 17.9, z: -7.5, yaw: 0, length: 22.8, dim: 0.7 },
    { x: -37.3, z: 23.4, yaw: Math.PI / 2, length: 45.6, dim: 0.95 }, { x: -37.3, z: 84.4, yaw: Math.PI / 2, length: 45.6, dim: 0.95 },
    { x: 37.3, z: 52.5, yaw: -Math.PI / 2, length: 106.4, dim: 0.95 }, { x: 0, z: PITCH.length + 7.5, yaw: Math.PI, length: 68.4, dim: 0.9 },
  );
  matchNight(s, solid, { flag: C.yellow, cone: '#e0902a', press: [[-8.6, -6.55, 0.1, 4, 1], [16.8, -6.4, -0.3, 3, 3]] });
}

/** Across the bay: silos, a lighthouse on the mole and the low city. */
function bay(s: Workshop): void {
  const b = s.skyline;
  b.at(0, 0, 0);
  silhouette(b, 0.14, () => {
    // Slipway sheds behind the far end keep the sky under the neon dark.
    for (let i = -3; i <= 3; i++) { b.box(i * 13, 7, 176, 12.4, 14, 20, 'xXz'); b.tube([i * 13 - 6.2, 13.4, 166], [i * 13 + 6.2, 13.4, 166], 1.7, 1.7, 8); }
    for (let i = 0; i < 6; i++) b.lathe(-128 + i * 9.5, 0, -132, [[4.6, 0], [4.6, 27], [3.2, 30], [0, 31]], 12);
    b.box(-104, 33, -132, 60, 4, 5, 'xXzZY');
    b.lathe(104, 0, -122, [[4, 0], [2.6, 24], [3.4, 24.4], [3.4, 25.2], [2, 25.4], [2, 28.4], [0, 30.4]], 12);
    for (const [x, h] of [[-70, 58], [84, 46]] as const) b.tube([x, 0, -140], [x, h, -140], 1, 0.25, 4);
  });
  s.glow.at(0, 0, 0).paint('#fff0c8', 14 / GLOW_RANGE);
  s.glow.lathe(104, 25.6, -122, [[2.1, 0], [2.1, 2.4]], 12);
  s.glow.paint('#ff3a20', 7 / GLOW_RANGE);
  for (const [x, h] of [[-70, 58], [84, 46]] as const) for (const k of [0.5, 1]) s.glow.box(x, h * k, -139.4, 0.9, 0.9, 0.9);
  cityRing(s, { seed: 212, count: 60, base: 0, near: [98, 104], far: [130, 122], heights: [9, 14, 26], density: 0.15, skip: (x, z) => (z < -40 && Math.abs(x) < 150) || (z > 120 && Math.abs(x) < 42) });
}

const SLOGANS: VenueTheme['slogans'] = [
  { words: 'ANCLADOS AL ÁREA', cloth: '#12202f', ink: '#7f949e', style: 'brush' },
  { words: 'HOLD THE LINE', cloth: '#0f2b30', ink: '#6f9c98', style: 'stencil', second: '#1b5a5e' },
  { words: 'LA MAREA NO ESPERA', cloth: '#1b7a80', ink: '#eaf2f0', style: 'brush' },
  { words: 'NO TIDE TURNS US', cloth: '#a9b3b4', ink: '#14283c', style: 'brush' },
  { words: 'MUELLE NORTE', cloth: '#c08a1c', ink: '#14212e', second: '#14212e', style: 'halves' },
  { words: 'SAL EN LAS VENAS', cloth: '#14283c', ink: '#e3ebec', second: '#c08a1c', style: 'halves' },
  { words: 'NIGHT SHIFT', cloth: '#1a222a', ink: '#e8b03a', second: '#e8b03a', style: 'stencil' },
  { words: 'EL PUERTO CANTA', cloth: '#a9b3b4', ink: '#1b6a70', style: 'brush' },
  { words: 'CARGA PESADA', cloth: '#8b2a22', ink: '#efe6d8', style: 'stencil', second: '#efe6d8' },
  { words: 'FROM THE DOCKS UP', cloth: '#14283c', ink: '#5fc6c0', style: 'brush' },
  { words: 'FARO Y FURIA', cloth: '#c08a1c', ink: '#1a222a', style: 'brush' },
  { words: 'ONCE NUDOS POR HORA', cloth: '#1b7a80', ink: '#f1e4c2', style: 'brush' },
  { words: 'HARBOR YARD', cloth: '#1b7a80', ink: '#eaf2f0', second: '#1b7a80', style: 'stencil' },
];

function hangBanners(s: Workshop): void {
  const b = s.banners;
  b.at(SOUTH.x, 0, SOUTH.z, SOUTH.yaw);
  for (const [slogan, x, width] of [[2, -12.6, 5.6], [4, -18.4, 5], [0, -24.6, 5.4]] as const) {
    b.hang({ slogan, x, width, y: 2.12, z: 0.1, height: 0.9 + (slogan % 3) * 0.08 });
  }
  b.hang({ slogan: 3, x: 8.2, width: 6.6, y: 2.2, z: -0.24, height: 0.9 });
  b.at(NORTH.x, 0, NORTH.z, NORTH.yaw);
  for (const [slogan, x, width] of [[7, -33.6, 8], [2, -25, 7.6], [9, -16.8, 7.6], [10, 9.2, 7.6], [11, 17.4, 7.6], [4, 25.6, 8]] as const) b.hang({ slogan, x, width, y: 2.25, z: 0.12, height: 1.2 });
  b.at(EAST.x, 0, EAST.z, EAST.yaw);
  for (const [slogan, x, width] of [[10, -46, 8], [5, -34, 8], [3, -18, 9], [8, -3, 7], [11, 10, 9], [9, 26, 9]] as const) b.hang({ slogan, x, width, y: 1.92, z: 0.1, height: 1.1 });
  b.at(WEST.x, 0, WEST.z, WEST.yaw);
  for (const [slogan, x, width] of [[7, 38, 8], [4, 27, 7], [2, 13, 9], [6, -20, 7], [9, -36, 9]] as const) b.hang({ slogan, x, width, y: 1.92, z: 0.1, height: 1.1 });
}

function mosaic(c: CanvasRenderingContext2D): void {
  const { width: W } = MOSAIC;
  const bands = (row: number, rows: number, colors: readonly string[], step: number): void => {
    // Diagonal pennants, like signal flags on a line.
    for (let y = 0; y < rows; y++) for (let x = 0; x < W; x++) {
      c.fillStyle = colors[Math.floor((x + y * 0.8) / step) % colors.length]!;
      c.fillRect(x, row + y, 1, 1);
    }
  };
  bands(ROWS.south, 10, ['#1c5a60', '#16283d'], 8);
  bands(ROWS.west, 20, ['#1f3a55', '#1f3a55', '#1b6a70'], 14);
  bands(ROWS.east, 16, ['#1b6a70', '#17515a'], 20);
  bands(ROWS.north, 22, ['#1f3a55', '#1a3048'], 18);
  seatWord(c, 'HARBOR', ROWS.west + 3, 12, 130, 74, C.white);
  seatWord(c, 'YARD', ROWS.west + 3, 12, 42, 48, C.white);
  seatWord(c, 'EL PUERTO', ROWS.east + 2, 9, 90, 110, C.white);
  const rnd = random(65);
  for (let i = 0; i < 700; i++) {
    c.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '220,228,230'},${(0.22 * rnd()).toFixed(3)})`;
    c.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * MOSAIC.height), 1, 1);
  }
}

/** Harbor Yard: a ground on a working quay. The goal stands against water, a ship and gantry cranes. */
export const HARBOR: VenueTheme = {
  name: 'HARBOR YARD',
  turf: {
    light: '#267850', dark: '#175e44', dry: '#68783f', soil: '#45432c', band: 5.5, contrast: 0.2, sheen: 0.8, lanes: 0.5, wear: 0.85, chalk: '#eef2f0',
    spill: [0.6, 0.97, 1.85],
  },
  skyline: { body: '#0a1018', haze: '#2b3d4e', glow: '#33495e', warm: '#ffbf70', cold: '#b5dcff', hazeHeight: 9 },
  lamp: '#eaf4ff',
  steel: C.steel,
  goalFrame: '#a8761a',
  slogans: SLOGANS,
  mosaic,
  *build(s) {
    const { solid } = s.chunk('roof');
    const steel: SteelBatches = { solid, glow: s.glow, lamps: s.lamps };
    openEnd(s);
    yield;
    port(s);
    yield;
    mainStand(s, steel);
    yield;
    containerSide(s);
    yield;
    const decks = boatShed(s, steel);
    yield;
    const guests = settleVisitors(s.sink);
    if (guests) for (const t of decks) visitorFence(s.chunk('north').solid, s.fence, NORTH, t, guests, '#173048', C.rail);
    pitchside(s, steel);
    yield;
    bay(s);
    yield;
    hangBanners(s);
    yield;
  },
};
