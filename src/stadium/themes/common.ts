/** Parts every venue of the game shares: the strip around the pitch and the people who film and photograph it. */
import { PITCH } from '../../core/constants';
import { FINISH, type Batch } from '../kit/Batch';
import { random } from '../kit/random';
import { tower } from '../kit/skyline';
import { canvas2d } from '../kit/textures';
import { ballCone, cornerFlags, crane, photoBench, tripodCamera } from '../props';
import type { Workshop } from '../Venue';

/** Slab under everything (with a rectangle in metres) and the painted kerb between grass and track. */
export function groundAndKerb(solid: Batch, slab: string, kerb: string, area: { x: number; near: number; far: number }): void {
  solid.at(0, 0, 0);
  solid.paint(slab, FINISH.concrete);
  const { x, near, far } = area;
  // Four strips around the pitch: under the grass nobody needs a slab.
  const [w, z0, z1] = [35, -5, PITCH.length + 5];
  const strip = (a: number, b: number, from: number, to: number): void => {
    solid.quad([a, -0.03, to], [b, -0.03, to], [b, -0.03, from], [a, -0.03, from], undefined, Math.ceil((b - a) / 4.4), Math.ceil((to - from) / 4));
  };
  strip(-x, -w, near, far);
  strip(w, x, near, far);
  strip(-w, w, near, z0);
  strip(-w, w, z1, far);
  solid.paint(kerb, FINISH.paint);
  solid.box(0, 0.004, -6.36, 72.6, 0.03, 0.14, 'YZz', 20);
  solid.box(0, 0.004, PITCH.length + 6.36, 72.6, 0.03, 0.14, 'YZz', 20);
  for (const s of [-1, 1]) solid.box(s * 36.28, 0.004, PITCH.length / 2, 0.14, 0.03, 117.8, 'xXY');
}

/** What is particular about the strip of a ground. */
export interface NightDress {
  flag: string; cone: string;
  /** Press benches: x, z, heading, stools and seed. */
  press: readonly (readonly [number, number, number, number, number])[];
}

/** Broadcast cameras, press, spare balls and corner flags, all clear of the line between kicker and goal. */
export function matchNight(s: Workshop, solid: Batch, colors: NightDress): void {
  const out = { solid, glow: s.glow };
  tripodCamera(out, -10.6, 0, -6.1, 0.55, 1.45);
  tripodCamera(out, 12.4, 0, -6.2, -0.6, 1.5);
  tripodCamera(out, 35.9, 0, 12.5, -Math.PI / 2, 1.5);
  tripodCamera(out, -35.9, 0, 17.5, Math.PI / 2, 1.5);
  if (s.rich) {
    crane(out, -16.5, -5, 0.95, 6.5, 2.2);
    for (const [x, z, yaw, stools, seed] of colors.press) photoBench(out, x, z, yaw, stools, seed);
  }
  for (const [x, z] of [[-5.9, -5.9], [5.7, -5.9], [-24.6, -5.2], [23.4, -5.2], [35.6, 5.5], [-35.6, 8.5]] as const) ballCone(solid, x, z, colors.cone);
  cornerFlags(solid, colors.flag);
}

/**
 * Write a word with seats on the mosaic: `rows` lines from line `row`, centred on column `cx`, `w` columns wide. Letters
 * need hard pixels, so it is drawn large and thresholded to one texel per seat.
 */
export function seatWord(c: CanvasRenderingContext2D, word: string, row: number, rows: number, cx: number, w: number, color: string): void {
  const g = canvas2d(w * 4, rows * 4, true);
  g.font = `900 ${rows * 5}px 'Arial Black', Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // Row 0 is the front of the stand, so the canvas runs upside down.
  g.translate(w * 2, rows * 2);
  g.scale(1, -1);
  g.fillText(word, 0, -rows * 0.3, w * 4);
  const px = g.getImageData(0, 0, w * 4, rows * 4).data;
  c.fillStyle = color;
  for (let y = 0; y < rows; y++) for (let x = 0; x < w; x++) if (px[((y * 4 + 2) * w * 4 + x * 4 + 2) * 4 + 3]! > 120) c.fillRect(cx - Math.floor(w / 2) + x, row + y, 1, 1);
}

/** Two rings of city blocks around the ground. */
export interface CityRing {
  seed: number; count: number;
  /** Ground level of the streets. */
  base: number;
  /** Half axes of the near and the far ring (x, z), centred on the pitch. */
  near: readonly [number, number]; far: readonly [number, number];
  /** Lowest near block, lowest far block and the extra height of the tallest ones. */
  heights: readonly [number, number, number];
  /** Share of lit windows. */
  density: number;
  /** Leave a gap in the ring. */
  skip(x: number, z: number): boolean;
}

/** Fill the horizon with buildings. */
export function cityRing(s: Workshop, c: CityRing): void {
  const rnd = random(c.seed);
  const count = s.rich ? c.count : Math.round(c.count * 0.6);
  for (let i = 0; i < count; i++) {
    const q = (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.06;
    const near = i % 2 === 0;
    const axes = near ? c.near : c.far;
    const rx = axes[0] + rnd() * 20, rz = axes[1] + rnd() * 18;
    const h = (near ? c.heights[0] : c.heights[1]) + rnd() * rnd() * c.heights[2];
    const x = Math.sin(q) * rx, z = PITCH.length / 2 + Math.cos(q) * rz;
    if (c.skip(x, z)) continue;
    tower(s.skyline, [x, c.base, z], 11 + rnd() * 13, h, 12 + rnd() * 8, rnd() * 0.5 - 0.25 + q, c.density * (1 + 1.6 * rnd()), rnd() * 0.5, near ? 0.06 : 0.2, rnd());
  }
}
