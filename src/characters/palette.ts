/** Colour data for characters: skin tones, eyes, and the rule that keeps hair, brows and skin apart. */
import { colorDistance, mix, toHex, toLab } from '../tournaments/color';

/** One skin tone: base, lip, blush (thin skin) and the warm colour of the light terminator. */
export interface SkinTone { base: string; lip: string; blush: string; terminator: string }

/** Eight warm tones, light to dark. Indexed by `CharacterLook.skin`. */
export const SKIN_TONES: readonly SkinTone[] = [
  { base: '#f3c09c', lip: '#d4796b', blush: '#ee8a6c', terminator: '#ff5a34' },
  { base: '#e8ab80', lip: '#c56a58', blush: '#e07c58', terminator: '#ff5630' },
  { base: '#d99464', lip: '#b45c48', blush: '#cf6b46', terminator: '#fb5228' },
  { base: '#c57d4d', lip: '#a04f3d', blush: '#b85a38', terminator: '#f24d22' },
  { base: '#b26a42', lip: '#8f453a', blush: '#aa5034', terminator: '#e2582c' },
  { base: '#8f5232', lip: '#743a32', blush: '#843f2a', terminator: '#d64f28' },
  { base: '#6b3b25', lip: '#5a2c29', blush: '#632b20', terminator: '#c64a28' },
  { base: '#4f2b1d', lip: '#472322', blush: '#4c2019', terminator: '#b24426' },
];

/** Head presets in footballer.glb (`face_1`..`face_7` on top of the base sculpt, face 0). Each has its own skull, brow, mouth and temper. */
export const FACE_PRESETS = 8;

/** Iris colours per skin index and head preset: light eyes only where they read as natural. */
export const IRIS: readonly (readonly string[])[] = [
  ['#3f7fb0', '#5c8a4a', '#7a5230', '#6b8f9c', '#4b7f6e', '#3f7fb0', '#6b8f9c', '#5c7c94'],
  ['#5c8a4a', '#6d4526', '#3f7fb0', '#7a5230', '#6b7f55', '#6d4526', '#3f7fb0', '#6b8f9c'],
  ['#6d4526', '#5a7a3e', '#54331d', '#7a5230', '#4a6c70', '#54331d', '#5a7a3e', '#6d4526'],
  ['#54331d', '#6d4526', '#4b2c18', '#6a5a2c', '#54331d', '#4b2c18', '#6a5a2c', '#54331d'],
  ['#6a3a1a', '#734520', '#5e3216', '#7a5426', '#6a3a1a', '#5e3216', '#7a5426', '#6a3a1a'],
  ['#5c3116', '#6a3a1a', '#5c3116', '#734520', '#5c3116', '#6a3a1a', '#734520', '#5c3116'],
  ['#522b13', '#5c3116', '#522b13', '#6a3a1a', '#522b13', '#5c3116', '#6a3a1a', '#522b13'],
  ['#4a2711', '#522b13', '#4a2711', '#5c3116', '#4a2711', '#522b13', '#5c3116', '#4a2711'],
];

/** Perceptual distance (OKLab ×100) that hair and brows keep from the skin: under it a head reads as one lump from five metres. */
export const HAIR_CONTRAST = 14;
export const BROW_CONTRAST = 17;
/** A strong red stands out by its colour alone, so it may come closer in lightness. */
export const RED_CONTRAST = 9;
/** Tips of blond, grey and white hair may come this close to a fair skin, because their roots stay dark. */
export const LIGHT_TIP_CONTRAST = 8;
/** Hair this strongly coloured and this bright was dyed: the brows under it keep a natural tone. */
const DYED = { chroma: 0.12, light: 0.5 };
/** Natural brow for dyed or very light hair, by the lightness of the skin. */
const NATURAL_BROW = { fair: '#5b3a24', dark: '#241b1a' };

/** Hex of an OKLab colour; one that no screen can show loses strength, never hue: cut channel by channel an ember would turn crimson. */
function shown(l: number, a: number, b: number): string {
  for (let k = 1; k > 0; k -= 0.04) {
    const c = toHex([l, a * k, b * k]), [x, y, z] = toLab(c);
    if (Math.hypot(x - l, y - a * k, z - b * k) < 0.012) return c;
  }
  return toHex([l, 0, 0]);
}

/** Moves a colour away from the skin, darker or lighter, whichever is nearer, until it keeps `min`. Hue stays and lighter hair gains a little chroma. */
export function clearOf(color: string, skin: string, min: number): string {
  if (colorDistance(color, skin) >= min) return color;
  const [l, a, b] = toLab(color);
  for (let d = 0.01; d < 0.8; d += 0.01) {
    for (const x of [l + d, l - d]) {
      if (x < 0.06 || x > 0.95) continue;
      const k = x > l ? 1 + d * 0.8 : 1 - d * 0.5, c = shown(x, a * k, b * k);
      if (colorDistance(c, skin) >= min) return c;
    }
  }
  return color;
}

/** Lighter and more saturated, as light passes through the tips of hair; mixing with white would turn brown hair grey. */
function sunlit(color: string): string {
  const [l, a, b] = toLab(color);
  // A strong red has no more colour to give: it only gets lighter, and just a little, or it turns salmon.
  return a > 0.12 ? shown(l + 0.03, a, b * 1.08) : shown(Math.min(l * 1.06 + 0.02, 0.95), a * 1.3, b * 1.3);
}

/** Darker without going brown: light that has crossed many strands. Warm colours lean to red, as embers do. */
function deepened(color: string): string {
  const [l, a, b] = toLab(color);
  return shown(l * 0.66, a * 0.98, b * (a > 0.05 ? 0.66 : 0.86));
}

/** Colours of everything that grows on a head. */
export interface HairPalette { root: string; tip: string; sheen: string; browRoot: string; browTip: string; scalp: string }

/**
 * Colours of hair, brows and painted scalp for one head. The look says what the hair is dyed; this decides how dark its roots
 * are and guarantees that hair and brows stand out from the skin, whatever combination a club or the player picks.
 */
export function hairPalette(hairColor: string, skin: number): HairPalette {
  const { base } = SKIN_TONES[skin]!;
  const [l, a, b] = toLab(hairColor);
  const light = l > 0.72, keep = a > 0.12 ? RED_CONTRAST : HAIR_CONTRAST;
  const body = clearOf(hairColor, base, keep);
  const scalp = clearOf(mix(body, '#120c0a', 0.42), base, HAIR_CONTRAST), root = clearOf(deepened(body), base, keep);
  const tip = clearOf(light ? mix(hairColor, '#fff3e0', 0.16) : sunlit(body), base, light ? LIGHT_TIP_CONTRAST : keep);
  const dyed = Math.hypot(a, b) > DYED.chroma && l > DYED.light;
  const natural = toLab(base)[0] > 0.62 ? NATURAL_BROW.fair : NATURAL_BROW.dark;
  // Light natural hair still has brows of its own hue, only darker.
  const brow = clearOf(dyed ? mix(natural, body, 0.06) : mix(body, natural, l > 0.6 ? 0.62 : 0.35), base, BROW_CONTRAST);
  return { root, tip, sheen: mix(tip, '#ffd9b0', 0.25), browRoot: clearOf(mix(brow, '#120c0a', 0.3), base, BROW_CONTRAST), browTip: brow, scalp };
}
