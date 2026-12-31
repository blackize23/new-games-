import { FINISH, type Batch } from './Batch';
import { GLOW_RANGE } from './materials';

/** Strokes of a sign-maker's alphabet on a 4 × 6 grid: polylines as x, y pairs. */
const STROKES: Record<string, readonly (readonly number[])[]> = {
  A: [[0, 0, 1.5, 6, 2.5, 6, 4, 0], [0.6, 2.2, 3.4, 2.2]],
  B: [[0, 0, 0, 6, 3, 6, 3.7, 5.2, 3.7, 4, 3, 3.2, 0, 3.2], [3, 3.2, 4, 2.3, 4, 0.9, 3.1, 0, 0, 0]],
  C: [[4, 1, 3, 0, 1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5]],
  D: [[0, 0, 0, 6, 2.6, 6, 4, 4.6, 4, 1.4, 2.6, 0, 0, 0]],
  E: [[4, 0, 0, 0, 0, 6, 4, 6], [0, 3.1, 3, 3.1]],
  F: [[0, 0, 0, 6, 4, 6], [0, 3.1, 3, 3.1]],
  G: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1, 4, 2.9, 2.3, 2.9]],
  H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]],
  I: [[1, 0, 1, 6]],
  K: [[0, 0, 0, 6], [3.8, 6, 0, 2.6], [1.2, 3.6, 4, 0]],
  L: [[0, 6, 0, 0, 3.6, 0]],
  M: [[0, 0, 0, 6, 2, 2.6, 4, 6, 4, 0]],
  N: [[0, 0, 0, 6, 4, 0, 4, 6]],
  O: [[1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0]],
  P: [[0, 0, 0, 6, 3, 6, 4, 5.1, 4, 3.6, 3, 2.7, 0, 2.7]],
  R: [[0, 0, 0, 6, 3, 6, 4, 5.1, 4, 3.8, 3, 3, 0, 3], [2, 3, 4, 0]],
  S: [[0, 0.8, 0.9, 0, 3.1, 0, 4, 0.9, 4, 2.2, 3.1, 3.1, 0.9, 3.1, 0, 4, 0, 5.1, 0.9, 6, 3.1, 6, 4, 5.2]],
  T: [[0, 6, 4, 6], [2, 6, 2, 0]],
  U: [[0, 6, 0, 1, 1, 0, 3, 0, 4, 1, 4, 6]],
  V: [[0, 6, 2, 0, 4, 6]],
  Y: [[0, 6, 2, 3, 4, 6], [2, 3, 2, 0]],
  Z: [[0, 6, 4, 6, 0, 0, 4, 0]],
  '1': [[0.6, 4.6, 2, 6, 2, 0]],
  '3': [[0, 5.2, 0.9, 6, 3.1, 6, 4, 5.1, 4, 4, 3.1, 3.1, 1.5, 3.1], [3.1, 3.1, 4, 2.2, 4, 0.9, 3.1, 0, 0.9, 0, 0, 0.8]],
  ' ': [],
};

/** Lettering bent from glowing tubes, standing on a light steel frame in the current local frame of both batches. */
export interface NeonSign {
  text: string; x: number; y: number; z: number;
  /** Letter height, m. */
  size: number;
  color: string; power: number;
  /** Paint of the steel frame behind the letters. Left out when they hang on a sheet that hides it. */
  frame?: string;
  /** Seen from a hundred metres: tubes without the dark casing that only a near lens can tell. */
  far?: boolean;
}

const advance = (ch: string): number => (ch === ' ' ? 2.6 : ch === 'I' || ch === '1' ? 3.4 : 5.5);

/** Width of a sign, m. */
export const neonWidth = (text: string, size: number): number => (([...text].reduce((w, ch) => w + advance(ch), 0) - 1.5) * size) / 6;

/** One letter with its lower left corner at (x, y). `can` adds the dark casing behind the tubes. */
function letter(glow: Batch, can: Batch | null, ch: string, x: number, y: number, z: number, size: number): void {
  const k = size / 6, r = size * 0.046;
  for (const line of STROKES[ch] ?? []) {
    for (let i = 2; i < line.length; i += 2) {
      let [ax, ay, bx, by] = [x + line[i - 2]! * k, y + line[i - 1]! * k, x + line[i]! * k, y + line[i + 1]! * k];
      // Strokes run a little past their corners, or every bend would show a notch.
      const over = (r * 0.7) / Math.hypot(bx - ax, by - ay);
      [ax, ay, bx, by] = [ax - (bx - ax) * over, ay - (by - ay) * over, bx + (bx - ax) * over, by + (by - ay) * over];
      glow.tube([ax, ay, z], [bx, by, z], r, r, can ? 5 : size > 1.3 ? 4 : 3);
      can?.tube([ax, ay, z - r * 1.9], [bx, by, z - r * 1.9], r * 2.2, r * 2.2, 4, true);
    }
  }
}

/** Build a centred neon sign. Near the lens every tube has a dark can behind it, so letters stay readable against bright skies. */
export function neon(glow: Batch, solid: Batch, s: NeonSign): void {
  let x = s.x - neonWidth(s.text, s.size) / 2;
  const back = s.z - s.size * 0.23;
  glow.paint(s.color, s.power / GLOW_RANGE);
  solid.paint('#121417', FINISH.paint);
  for (const ch of s.text) {
    letter(glow, s.far ? null : solid, ch, x, s.y, s.z, s.size);
    x += (advance(ch) * s.size) / 6;
  }
  if (s.frame === undefined) return;
  const half = neonWidth(s.text, s.size) / 2 + s.size * 0.12;
  solid.paint(s.frame, FINISH.paint);
  for (const y of [s.y - s.size * 0.1, s.y + s.size * 0.5, s.y + s.size * 1.04]) solid.tube([s.x - half, y, back], [s.x + half, y, back], 0.035, 0.035, 4);
  const legs = Math.max(2, Math.round((half * 2) / 2.4));
  for (let i = 0; i <= legs; i++) {
    const at = s.x - half + (half * 2 * i) / legs;
    solid.tube([at, s.y - s.size * 0.28, back], [at, s.y + s.size * 1.04, back], 0.035, 0.035, 4);
    solid.tube([at, s.y - s.size * 0.28, back - s.size * 0.4], [at, s.y + s.size * 0.8, back], 0.03, 0.03, 4);
  }
}

/** Blade sign on a distant facade: letters stacked downwards from `top` inside a glowing frame. */
export function neonBlade(glow: Batch, text: string, top: number, size: number, ink: string, frame: string, power: number): void {
  const step = size * 1.3, bottom = top - step * text.length;
  glow.paint(ink, power / GLOW_RANGE);
  [...text].forEach((ch, i) => letter(glow, null, ch, ch === 'I' ? -size / 6 : -size / 3, top - step * (i + 1) + size * 0.15, 0, size));
  glow.paint(frame, power / GLOW_RANGE);
  const w = size * 0.62;
  glow.path([[-w, bottom - size * 0.2, 0], [w, bottom - size * 0.2, 0], [w, top + size * 0.2, 0], [-w, top + size * 0.2, 0], [-w, bottom - size * 0.2, 0]], size * 0.03, 3);
}
