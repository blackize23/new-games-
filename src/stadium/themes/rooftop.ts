import { Vector3 } from 'three';
import { PITCH } from '../../core/constants';
import { FINISH, type Batch, type P3 } from '../kit/Batch';
import { GLOW_RANGE, MOSAIC } from '../kit/materials';
import { neon, neonBlade } from '../kit/neon';
import { random } from '../kit/random';
import { buildTier, railing, spaced, type StandPaint, type StandPlace, type TierSpec } from '../kit/stand';
import { buildTower, type SteelBatches } from '../kit/steel';
import { dugout, playerTunnel } from '../props';
import type { VenueTheme, Workshop } from '../Venue';
import { cityRing, groundAndKerb, matchNight, seatWord } from './common';

/** Roof felt, galvanised steel and the neon of the streets below. */
const C = {
  slab: '#34343f', wall: '#3d3a4c', brick: '#5b3a35', concrete: '#6c6b78', steel: '#9ba1ad', dark: '#1b1a24', rail: '#c9ccd6', nosing: '#d9569f',
  pink: '#ff3f9e', cyan: '#2fd6ff', violet: '#8d5bff', amber: '#ffb257', wood: '#6d4732', white: '#e9e6f0',
} as const;
const PAINT: StandPaint = { concrete: C.concrete, wall: C.wall, nosing: C.nosing, rail: C.rail, mouth: C.white };
const ROWS = { south: 0, west: 12, east: 28 } as const;
/** Roof edge: half width, and the depths behind each goal. */
const ROOF = { x: 53, near: -26, far: PITCH.length + 22 } as const;
/** Street level. */
const STREET = -58;
/** Line of the cage around the pitch. */
const CAGE = { x: 38.5, near: -8.25, far: PITCH.length + 8.25, height: 7.4 } as const;
/** Height of the gate in front of the tunnel. */
const GATE = 3.7;

const SOUTH: StandPlace = { x: 0, z: -9.3, yaw: 0 };
const WEST: StandPlace = { x: -39.8, z: PITCH.length / 2, yaw: Math.PI / 2 };
const EAST: StandPlace = { x: 39.8, z: PITCH.length / 2, yaw: -Math.PI / 2 };
const south: TierSpec = {
  from: -24, to: 24, depth: 0, y: 1.2, rows: 9, rise: 0.43, tread: 0.78, pitch: 0.5, base: 0, mosaicRow: ROWS.south, terrace: false, open: true,
  aisles: [-15.5, -6.6, 6.6, 15.5], vomitories: [], sector: () => 0,
};
const west: TierSpec = {
  from: -52, to: 52, depth: 0, y: 0.9, rows: 11, rise: 0.43, tread: 0.78, pitch: 0.56, base: 0, mosaicRow: ROWS.west, terrace: false, open: true,
  aisles: [-39, -26, -13, 13, 26, 39], vomitories: [], gaps: [{ from: -2.4, to: 2.4, rows: 7 }], sector: (x) => (x > 6 ? 0 : 1),
};
const east: TierSpec = {
  from: -52, to: 26, depth: 0, y: 0.9, rows: 8, rise: 0.43, tread: 0.78, pitch: 0.56, base: 0, mosaicRow: ROWS.east, terrace: false, open: true,
  aisles: [-39, -26, -13, 0, 13], vomitories: [], sector: (x) => (x < -8 ? 0 : 1),
};

/** Timber water tank on a steel stand. */
function waterTank(b: Batch, x: number, z: number, legs: number, r: number): void {
  b.at(x, 0, z, x * 0.1);
  b.paint(C.steel, FINISH.paint, 0.55);
  const k = r * 0.74;
  const feet = [[-k, -k], [k, -k], [k, k], [-k, k]] as const;
  feet.forEach(([fx, fz], i) => {
    const [gx, gz] = feet[(i + 1) % 4]!;
    b.tube([fx * 1.12, 0, fz * 1.12], [fx, legs, fz], 0.09, 0.09, 4);
    b.tube([fx * 1.12, 0, fz * 1.12], [gx, legs, gz], 0.04, 0.04, 4);
    b.tube([gx * 1.12, 0, gz * 1.12], [fx, legs, fz], 0.04, 0.04, 4);
    b.tube([fx, legs, fz], [gx, legs, gz], 0.09, 0.09, 4);
  });
  const h = r * 1.75;
  b.paint(C.wood, FINISH.concrete);
  b.lathe(0, legs, 0, [[r, 0], [r * 0.97, h]], 18);
  b.paint('#2f2a2c', FINISH.metal);
  for (const t of [0.08, 0.24, 0.42, 0.62, 0.84]) b.lathe(0, legs + h * t, 0, [[r * 1.012, 0], [r * 1.012, 0.07]], 18);
  b.paint('#4a4650', FINISH.metal);
  b.lathe(0, legs + h, 0, [[r * 1.08, -0.05], [r * 0.12, r * 0.62], [0, r * 0.66]], 18);
  b.tube([0, 0, 0], [0, legs, 0], 0.12, 0.12, 6);
}

/** Air handler with two fans, on rails. */
function airUnit(b: Batch, x: number, z: number, yaw: number, w: number): void {
  b.at(x, 0, z, yaw);
  b.paint('#8f939f', FINISH.metal);
  b.box(0, 1.1, 0, w, 1.7, 1.7, 'xXYzZ', 2);
  b.paint(C.dark, FINISH.metal);
  for (const s of [-1, 1]) b.box(0, 0.13, s * 0.7, w + 0.3, 0.26, 0.14, 'xXYzZ');
  for (const s of [-0.25, 0.25]) {
    b.disc([s * w, 1.98, 0], [0, 1, 0], 0.62, 14);
    b.disc([s * w, 1.12, 0.862], [0, 0, 1], 0.6, 14);
  }
  b.paint('#c3c7d0', FINISH.metal);
  for (const s of [-0.25, 0.25]) for (let i = 0; i < 4; i++) {
    const q = (i * Math.PI) / 4;
    b.tube([s * w - Math.cos(q) * 0.6, 1.12 - Math.sin(q) * 0.6, 0.875], [s * w + Math.cos(q) * 0.6, 1.12 + Math.sin(q) * 0.6, 0.875], 0.014, 0.014, 3);
  }
  for (let i = 0; i < 5; i++) b.box(0, 0.42 + i * 0.07, 0.86, w * 0.94, 0.02, 0.03, 'YZ');
}

/** Bulbs on a sagging cable. */
function festoon(solid: Batch, glow: Batch, a: P3, b: P3, bulbs: number, colors: readonly string[]): void {
  solid.at(0, 0, 0);
  glow.at(0, 0, 0);
  solid.paint(C.dark, FINISH.paint);
  const at = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * t * (1 - t) * Math.hypot(b[0] - a[0], b[2] - a[2]) * 0.05, a[2] + (b[2] - a[2]) * t];
  for (let i = 0; i < bulbs; i++) {
    const p = at(i / bulbs);
    solid.tube(p, at((i + 1) / bulbs), 0.012, 0.012, 3);
    glow.paint(colors[i % colors.length]!, 5 / GLOW_RANGE);
    glow.box(p[0], p[1] - 0.12, p[2], 0.1, 0.13, 0.1);
  }
}

/** Cage: posts, rails, neon tube along the top and chain-link between them. */
function cage(s: Workshop): void {
  const { solid } = s.chunk('cage');
  const { x: X, near, far, height: H } = CAGE;
  const run = (px: number, pz: number, yaw: number, length: number, color: string, gate = 0): void => {
    for (const b of [solid, s.glow, s.fence]) b.at(px, 0, pz, yaw);
    const half = length / 2;
    const n = Math.round(length / 4.6);
    solid.paint(C.steel, FINISH.metal, 0.6);
    for (let i = 0; i <= n; i++) {
      const x = -half + (length * i) / n;
      const foot = Math.abs(x) < gate ? GATE : 0;
      solid.tube([x, foot, 0], [x, H, 0], 0.055, 0.05, 6, false, 2);
      // Raked tops, like every street cage.
      solid.tube([x, H, 0], [x, H + 0.8, 0.55], 0.045, 0.035, 5);
      if (i % 3 === 1 && foot === 0) solid.tube([x, H * 0.55, 0], [x, 0, -1.5], 0.035, 0.035, 4);
    }
    // A gate leaves the way out of the tunnel free: frame around it, mesh only above.
    const sides = gate > 0 ? [[-half, -gate], [gate, half]] as const : [[-half, half]] as const;
    for (const [a, b] of sides) for (const y of [0.06, 2.45]) solid.tube([a, y, 0], [b, y, 0], 0.032, 0.032, 5, false, n);
    for (const y of [4.9, H]) solid.tube([-half, y, 0], [half, y, 0], 0.032, 0.032, 5, false, n);
    if (gate > 0) {
      for (const e of [-gate, gate]) solid.tube([e, 0, 0], [e, GATE, 0], 0.055, 0.055, 6);
      solid.tube([-gate, GATE, 0], [gate, GATE, 0], 0.045, 0.045, 5);
    }
    s.fence.paint('#8f98a8', 0.13);
    for (const [a, b] of sides) s.fence.quad([a, 0.06, 0], [b, 0.06, 0], [b, H, 0], [a, H, 0], undefined, n, 2);
    if (gate > 0) s.fence.quad([-gate, GATE, 0], [gate, GATE, 0], [gate, H, 0], [-gate, H, 0], undefined, 2, 1);
    s.fence.quad([-half, H, 0], [half, H, 0], [half, H + 0.8, 0.55], [-half, H + 0.8, 0.55], undefined, n, 1);
    s.glow.paint(color, 3 / GLOW_RANGE);
    s.glow.tube([-half, H + 0.82, 0.57], [half, H + 0.82, 0.57], 0.032, 0.032, 4);
  };
  run(0, near, 0, X * 2, C.pink);
  run(-X, PITCH.length / 2, Math.PI / 2, far - near, C.cyan, 2.75);
  run(X, PITCH.length / 2, -Math.PI / 2, far - near, C.cyan);
  run(0, far, Math.PI, X * 2, C.pink);
  s.lights.push(
    { x: -X, y: H, z: near - 0.6, x2: X, y2: H, z2: near - 0.6, color: C.pink, power: 0.34, reach: 4.5 },
    { x: -X, y: H, z: near, x2: -X, y2: H, z2: far, color: C.cyan, power: 0.34, reach: 4.5 }, { x: X, y: H, z: near, x2: X, y2: H, z2: far, color: C.cyan, power: 0.34, reach: 4.5 },
  );
}

/** Behind the goal: a scaffold stand, the sign of the ground, tanks and machines of the building. */
function backOfRoof(s: Workshop): void {
  const { solid, seats } = s.chunk('south');
  buildTier(solid, seats, s.glow, s.sink, s.lights, SOUTH, south, PAINT);
  solid.at(SOUTH.x, 0, SOUTH.z);
  railing(solid, south.from, south.to, south.y, 0.05, C.rail);
  const back = -(south.rows * south.tread), top = south.y + (south.rows - 1) * south.rise;
  // Printed screens close the back of the scaffolding.
  solid.paint(C.wall, FINISH.paint);
  solid.quad([south.from, 0, back - 0.05], [south.to, 0, back - 0.05], [south.to, top + 1.3, back - 0.05], [south.from, top + 1.3, back - 0.05], undefined, 24, 4);
  solid.quad([south.to, 0, back - 0.1], [south.from, 0, back - 0.1], [south.from, top + 1.3, back - 0.1], [south.to, top + 1.3, back - 0.1]);
  // The sign: a steel frame taller than the stand.
  const z = back - 2.2;
  solid.paint(C.dark, FINISH.paint, 1.6);
  for (const x of [-13.2, -6.6, 0, 6.6, 13.2]) {
    solid.tube([x, 0, z], [x, 13.4, z], 0.11, 0.09, 5);
    solid.tube([x, 0, z - 2.6], [x, 11, z], 0.07, 0.07, 4);
  }
  for (const y of [7.4, 9.4, 13.3]) solid.tube([-13.2, y, z], [13.2, y, z], 0.08, 0.08, 4);
  s.glow.at(SOUTH.x, 0, SOUTH.z);
  neon(s.glow, solid, { text: 'ROOFTOP', x: -3.2, y: 9.7, z: z + 0.3, size: 3, color: C.pink, power: 3, frame: C.dark });
  neon(s.glow, solid, { text: '11', x: 10.6, y: 9.3, z: z + 0.3, size: 3.9, color: C.cyan, power: 3, frame: C.dark });
  s.lights.push(
    { x: -13, y: 11, z: SOUTH.z + z + 1.4, x2: 4, y2: 11, z2: SOUTH.z + z + 1.4, color: C.pink, power: 1.1, reach: 5 },
    { x: 10.6, y: 11, z: SOUTH.z + z + 1.4, color: C.cyan, power: 1.3, reach: 5 },
    { x: -24, y: 0.6, z: -7.5, x2: 24, y2: 0.6, z2: -7.5, color: '#d9d2ff', power: 0.45, reach: 2.4 },
  );
  waterTank(solid, -27.5, -19, 4.6, 2.5);
  waterTank(solid, 29.5, -20.5, 5.6, 2.7);
  waterTank(solid, 20.6, -23, 3.2, 1.9);
  airUnit(solid, -34.5, -14, 0.35, 4.2);
  airUnit(solid, 35.6, -14.4, -0.4, 4.2);
  airUnit(solid, 41, -11, -0.7, 3);
  // Pools of light on the tanks.
  for (const [x, y, tz, color] of [[-24.6, 3.2, -15.8, C.cyan], [27, 3.6, -16.8, C.violet], [-33, 3, -11.5, C.amber], [35, 3, -11.8, C.amber]] as const) s.lights.push({ x, y, z: tz, color, power: 1.5, reach: 4.4 });
  // Stair house with a lit door on the kicker's right.
  solid.at(31.4, 0, -10.6, -0.62);
  s.glow.at(31.4, 0, -10.6, -0.62);
  solid.paint(C.brick, FINISH.concrete);
  solid.box(0, 1.7, -1.6, 5.4, 3.4, 3.2, 'xXYzZ', 4);
  solid.paint(C.dark, FINISH.paint);
  solid.box(0, 3.46, -1.5, 5.8, 0.16, 3.6);
  s.glow.pane([-0.75, 0.05, 0.02], [0.75, 0.05, 0.02], [0.75, 2.2, 0.02], [-0.75, 2.2, 0.02], '#ffd49a', 0.3 / GLOW_RANGE, 1.4 / GLOW_RANGE);
  s.glow.paint(C.cyan, 3 / GLOW_RANGE);
  s.glow.path([[-1, 0, 0.06], [-1, 2.45, 0.06], [1, 2.45, 0.06], [1, 0, 0.06]], 0.035, 4);
  s.lights.push({ x: 30.6, y: 1.8, z: -9.2, color: C.amber, power: 1.8, reach: 2.6 });
}

/** Long sides: scaffolding with festoons, dugouts and the way down to the changing rooms. */
function longSides(s: Workshop): void {
  const w = s.chunk('west');
  buildTier(w.solid, w.seats, s.glow, s.sink, s.lights, WEST, west, PAINT);
  w.solid.at(WEST.x, 0, WEST.z, WEST.yaw);
  for (const [a, b] of [[west.from, -2.4], [2.4, west.to]] as const) railing(w.solid, a, b, west.y, 0.03, C.rail, 1, 2.6);
  const wBack = -(west.rows * west.tread), wTop = west.y + (west.rows - 1) * west.rise;
  w.solid.paint(C.wall, FINISH.paint);
  w.solid.quad([west.from, 0, wBack], [west.to, 0, wBack], [west.to, wTop + 1.2, wBack], [west.from, wTop + 1.2, wBack], undefined, 30, 2);
  playerTunnel({ solid: w.solid, glow: s.glow }, s.lights, WEST.x, WEST.z, WEST.yaw, C.brick, C.dark);
  s.banners.at(WEST.x, 0, WEST.z, WEST.yaw).hang({ slogan: 12, x: -2.3, width: 4.6, y: 3.47, z: 1.97, height: 0.52 });
  for (const side of [-1, 1]) dugout({ solid: w.solid, glow: s.glow }, s.glass, s.lights, -37.2, WEST.z + side * 9.5, WEST.yaw, 7.6, side < 0 ? '#8a2f63' : '#27607c');

  const e = s.chunk('east');
  buildTier(e.solid, e.seats, s.glow, s.sink, s.lights, EAST, east, PAINT);
  e.solid.at(EAST.x, 0, EAST.z, EAST.yaw);
  railing(e.solid, east.from, east.to, east.y, 0.03, C.rail, 1, 2.6);
  const eBack = -(east.rows * east.tread), eTop = east.y + (east.rows - 1) * east.rise;
  e.solid.paint(C.wall, FINISH.paint);
  e.solid.quad([east.from, 0, eBack], [east.to, 0, eBack], [east.to, eTop + 1.2, eBack], [east.from, eTop + 1.2, eBack], undefined, 24, 2);
  // Festoons on poles over both stands.
  const bulbs = s.rich ? 12 : 5;
  for (const [place, back, top] of [[WEST, wBack, wTop], [EAST, eBack, eTop]] as const) {
    const x = place.x + (place === WEST ? back : -back), inner = place.x + (place === WEST ? 1 : -1);
    const { solid } = s.chunk(place === WEST ? 'west' : 'east');
    const zs = [2, 18, 34, 50, 66, 82, 98];
    zs.forEach((z, i) => {
      if (place === EAST && z > 76) return;
      solid.at(0, 0, 0);
      solid.paint(C.steel, FINISH.metal, 0.6);
      solid.tube([x, 0, z], [x, top + 4.6, z], 0.05, 0.05, 5);
      const next = zs[i + 1];
      if (next !== undefined && !(place === EAST && next > 76)) festoon(solid, s.glow, [x, top + 4.5, z], [x, top + 4.5, next], bulbs, [C.amber]);
      festoon(solid, s.glow, [x, top + 4.5, z], [inner, CAGE.height - 0.3, z], Math.round(bulbs * 0.7), [C.amber, C.amber, C.pink]);
    });
    s.lights.push({ x: (x + inner) / 2, y: top + 3.4, z: 2, x2: (x + inner) / 2, y2: top + 3.4, z2: place === EAST ? 74 : 98, color: C.amber, power: 0.62, reach: 5.5 });
  }
}

/** The open side of the roof: billboards against the towers, and the parapet around everything. */
function edgeOfRoof(s: Workshop, steel: SteelBatches): void {
  const { solid } = s.chunk('furniture');
  groundAndKerb(solid, C.slab, '#8a2f63', { x: ROOF.x, near: ROOF.near, far: ROOF.far });
  solid.at(0, 0, 0);
  // Court paint: slanted bars across the felt behind the goal.
  for (let i = 0; i < 16; i++) {
    const x = -42 + i * 5.4;
    solid.paint(i % 4 === 1 ? '#a03a78' : i % 4 === 3 ? '#2a7391' : '#45435a', FINISH.paint);
    solid.quad([x, -0.01, -6.5], [x + 1.5, -0.01, -6.5], [x + 3.8, -0.01, -13.5], [x + 2.3, -0.01, -13.5], undefined, 1, 4);
  }
  // Parapet, coping and the facade falling away to the street.
  const { x: X, near, far } = ROOF;
  const mid = (near + far) / 2, depth = far - near;
  for (const [px, pz, yaw, length] of [[0, near, 0, X * 2], [0, far, Math.PI, X * 2], [-X, mid, Math.PI / 2, depth], [X, mid, -Math.PI / 2, depth]] as const) {
    solid.at(px, 0, pz, yaw);
    solid.paint(C.brick, FINISH.concrete);
    solid.box(0, 0.6, 0, length, 1.2, 0.36, 'yYzZ', 26);
    solid.paint('#8b8894', FINISH.concrete);
    solid.box(0, 1.24, 0, length + 0.4, 0.1, 0.52, 'xXyYzZ', 26);
    solid.paint(C.brick, FINISH.concrete, 0.5);
    solid.quad([length / 2, STREET, -0.18], [-length / 2, STREET, -0.18], [-length / 2, 0, -0.18], [length / 2, 0, -0.18], undefined, 10, 4);
  }
  s.screens.push(
    { x: -17, y: 11.4, z: PITCH.length + 16, yaw: Math.PI - 0.12, width: 19, tilt: 0.06, legs: 11.4 },
    { x: 23, y: 8.6, z: PITCH.length + 16, yaw: Math.PI + 0.2, width: 13, tilt: 0.06, legs: 8.6 },
    { x: -33.4, y: 9.4, z: -12.6, yaw: 0.6, width: 9.4, tilt: 0.1, legs: 9.4 },
  );
  waterTank(solid, 41, PITCH.length + 14, 5, 2.8);
  waterTank(solid, 3.4, PITCH.length + 17, 3.4, 2.1);
  waterTank(solid, 46, 88, 4, 2.4);
  airUnit(solid, 45.4, 96, -Math.PI / 2, 5);
  airUnit(solid, 45.4, 104, -Math.PI / 2, 5);
  airUnit(solid, -42, PITCH.length + 14, 2.7, 4.4);
  for (const [x, z, color] of [[37, 117, C.amber], [2, 119, C.violet], [43, 90, C.pink], [-38, 116, C.cyan]] as const) s.lights.push({ x, y: 3.4, z, color, power: 1.5, reach: 4.6 });
  for (const x of spaced(-40, 40, 9)) {
    s.glow.at(x, 0, far - 0.4).paint(C.amber, 6 / GLOW_RANGE);
    s.glow.box(0, 0.9, 0, 0.3, 0.12, 0.1);
    s.lights.push({ x, y: 0.8, z: far - 1, color: C.amber, power: 1, reach: 1.8 });
  }
  const masts = [[-40.5, -10.6, 0.05], [40.5, -10.6, 0.3], [-41.5, PITCH.length + 10.5, 0.55], [41.5, PITCH.length + 10.5, 0.75]] as const;
  for (const [x, z, strike] of masts) {
    const p = buildTower(steel, { x, z, height: z < 0 ? 18 : 21, aim: z < 0 ? [0, 1, 9] : [0, 1, 88], columns: 4, rows: 4, steel: C.steel, accent: '#8a2f63', strike });
    s.floodlights.push(new Vector3(p[0], p[1], p[2]));
  }
  s.boards.push(
    { x: 0, z: -7.5, yaw: 0, length: 22.8, dim: 0.5 }, { x: -20.65, z: -7.5, yaw: 0, length: 18.3, dim: 0.85 }, { x: 20.65, z: -7.5, yaw: 0, length: 18.3, dim: 0.85 },
    { x: -37.3, z: 23.4, yaw: Math.PI / 2, length: 45.6, dim: 0.95 }, { x: -37.3, z: 84.4, yaw: Math.PI / 2, length: 45.6, dim: 0.95 },
    { x: 37.3, z: 52.5, yaw: -Math.PI / 2, length: 106.4, dim: 0.95 }, { x: 0, z: PITCH.length + 7.5, yaw: Math.PI, length: 68.4, dim: 0.9 },
  );
  matchNight(s, solid, { flag: '#c23a80', cone: '#d9569f' });
}

/** The city: towers higher than this roof all around, vertical neon on their faces, streets glowing below. */
function city(s: Workshop): void {
  cityRing(s, { seed: 1111, count: 84, base: STREET, near: [86, 100], far: [122, 128], heights: [52, 74, 92], density: 0.2, skip: () => false });
  const g = s.glow;
  const rnd = random(303);
  const colors = [C.pink, C.cyan, C.violet, C.amber] as const;
  // Blade signs hang on dark faces: only their light is needed. None may cross the sign or the screens of the ground.
  const words = ['HOTEL', 'BAR', 'RADIO', 'CINE', 'TAPAS', 'CLUB', 'BAILE', 'SUR', 'ARCADE', 'BILLAR'] as const;
  for (let i = 0; i < 20; i++) {
    const q = (i / 20) * Math.PI * 2 + rnd() * 0.16;
    const x = Math.sin(q) * (79 + rnd() * 6), z = PITCH.length / 2 + Math.cos(q) * (93 + rnd() * 6);
    const top = 2 + rnd() * 22, size = 1.8 + rnd() * 1.1;
    if (Math.abs(x) < 48 && (z < 0 || z > PITCH.length)) continue;
    g.at(x, 0, z, Math.atan2(-x, PITCH.length / 2 - z));
    neonBlade(g, words[i % words.length]!, top, size, colors[i % 4]!, colors[(i + 1) % 4]!, 1.3 + rnd() * 0.8);
  }
  s.glow.at(0, 0, 0).paint('#ff3a20', 7 / GLOW_RANGE);
  for (const [x, y, z] of [[-96, 58, -30], [102, 50, -18], [70, 62, 160], [-88, 54, 150]] as const) s.glow.box(x, y, z, 0.9, 0.9, 0.9);
}

const SLOGANS: VenueTheme['slogans'] = [
  { words: 'NADIE BAJA LA MIRADA', cloth: '#191722', ink: '#837a98', style: 'brush' },
  { words: 'TOP FLOOR, NO FEAR', cloth: '#1c1528', ink: '#8f4f78', style: 'brush' },
  { words: 'VECINOS DEL CIELO', cloth: '#8a2f63', ink: '#f2e8f4', style: 'brush' },
  { words: 'PISO ONCE', cloth: '#1c6b86', ink: '#f0f4f8', second: '#f0f4f8', style: 'halves' },
  { words: 'LOOK DOWN IF YOU DARE', cloth: '#a59db4', ink: '#241a33', style: 'brush' },
  { words: 'AQUÍ ARRIBA NO HAY TECHO', cloth: '#241a33', ink: '#4fc6e6', style: 'brush' },
  { words: 'CITY OF ELEVEN', cloth: '#1b1a24', ink: '#f2a24c', second: '#8a2f63', style: 'stencil' },
  { words: 'EL BARRIO MANDA', cloth: '#a59db4', ink: '#8a2f63', style: 'brush' },
  { words: 'SIN ASCENSOR', cloth: '#5a3a94', ink: '#f2e8f4', second: '#f2e8f4', style: 'stencil' },
  { words: 'NEON HEARTS CLUB', cloth: '#1b1a24', ink: '#d9569f', style: 'brush' },
  { words: 'ÚLTIMA PLANTA, ÚLTIMO TIRO', cloth: '#1c6b86', ink: '#f2d9b0', style: 'brush' },
  { words: 'LOUDER THAN TRAFFIC', cloth: '#8a2f63', ink: '#1b1a24', style: 'brush' },
  { words: 'ROOFTOP 11', cloth: '#241a33', ink: '#f2e8f4', second: '#241a33', style: 'stencil' },
];

function hangBanners(s: Workshop): void {
  const b = s.banners;
  b.at(SOUTH.x, 0, SOUTH.z, SOUTH.yaw);
  for (const [slogan, x, width] of [[0, -4.75, 4.7], [1, 0.05, 4.8], [2, -10.6, 5.6], [3, 5.2, 4.4], [4, 9.9, 6], [6, -15.4, 4.5], [8, 16.4, 4.2], [5, -21.8, 6], [9, 20.9, 3]] as const) {
    b.hang({ slogan, x, width, y: 2.24, z: 0.1, height: 0.9 + (slogan % 3) * 0.08 });
  }
  b.at(EAST.x, 0, EAST.z, EAST.yaw);
  for (const [slogan, x, width] of [[10, -48, 10], [7, -35, 8], [11, -22, 9], [5, -8, 9], [3, 6, 7], [2, 16, 8]] as const) b.hang({ slogan, x, width, y: 1.86, z: 0.1, height: 1.05 });
  b.at(WEST.x, 0, WEST.z, WEST.yaw);
  for (const [slogan, x, width] of [[6, 38, 8], [4, 25, 9], [2, 13, 8], [8, -20, 7], [10, -36, 10]] as const) b.hang({ slogan, x, width, y: 1.86, z: 0.1, height: 1.05 });
}

function mosaic(c: CanvasRenderingContext2D): void {
  const rnd = random(11);
  const palette = ['#4b2f7a', '#7a2f62', '#1f5f7c', '#2f2d44'] as const;
  // Second-hand seats from everywhere: patches of colour with no plan at all.
  for (let y = 0; y < MOSAIC.height; y++) {
    let x = 0;
    while (x < MOSAIC.width) {
      const n = 3 + Math.floor(rnd() * 14);
      c.fillStyle = palette[Math.floor(rnd() * palette.length)]!;
      c.fillRect(x, y, n, 1);
      x += n;
    }
  }
  seatWord(c, 'ROOFTOP', ROWS.west + 1, 9, 135, 62, '#e9e6f0');
  seatWord(c, 'ONCE', ROWS.west + 1, 9, 45, 42, '#e9e6f0');
}

/** Rooftop 11: a street cage on top of the city, all scaffolding, tanks and neon. */
export const ROOFTOP: VenueTheme = {
  name: 'ROOFTOP 11',
  turf: {
    light: '#4b7f45', dark: '#2f5f3b', dry: '#68764c', soil: '#3a3f3a', band: 5.5, contrast: 0.3, sheen: 0.45, checks: 0, wear: 0.62, chalk: '#f1f1f6',
  },
  skyline: { body: '#0d0b16', haze: '#3b2a52', glow: '#4d3568', warm: '#ffc27a', cold: '#8fd8ff', hazeHeight: 13 },
  lamp: '#f3f0ff',
  steel: C.steel,
  slogans: SLOGANS,
  mosaic,
  build(s) {
    const { solid } = s.chunk('roof');
    backOfRoof(s);
    longSides(s);
    cage(s);
    edgeOfRoof(s, { solid, glow: s.glow, lamps: s.lamps });
    city(s);
    hangBanners(s);
  },
};
