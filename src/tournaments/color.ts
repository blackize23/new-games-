/** Perceptual colour maths (OKLab) used to compare shirts and to shade crests. */

/** Lightness 0..1 and the two opponent axes. */
export type Lab = readonly [l: number, a: number, b: number];

const cache = new Map<string, Lab>();
const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gamma = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** `#rrggbb` → OKLab. */
export function toLab(hex: string): Lab {
  const known = cache.get(hex);
  if (known) return known;
  const n = parseInt(hex.slice(1), 16);
  const r = linear(((n >> 16) & 255) / 255), g = linear(((n >> 8) & 255) / 255), b = linear((n & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const lab: Lab = [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
  cache.set(hex, lab);
  return lab;
}

/** OKLab → `#rrggbb`, clipped to sRGB. */
export function toHex([L, a, b]: Lab): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return `#${rgb.map((v) => Math.round(255 * gamma(Math.min(1, Math.max(0, v)))).toString(16).padStart(2, '0')).join('')}`;
}

/** Perceptual distance ×100: about 2 is just noticeable, 15 is another colour, 100 is black against white. */
export function colorDistance(x: string, y: string): number {
  const a = toLab(x), b = toLab(y);
  return 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Least chroma of a colour that people would name (red, blue...) instead of calling it black, white or grey. */
const NAMED = 0.06;

/** Angle between two hues, 0..180 degrees; 180 when one of them is black, white or grey and cannot be confused by name. */
export function hueGap(x: string, y: string): number {
  const a = toLab(x), b = toLab(y);
  if (Math.hypot(a[1], a[2]) < NAMED || Math.hypot(b[1], b[2]) < NAMED) return 180;
  const d = Math.abs(Math.atan2(a[2], a[1]) - Math.atan2(b[2], b[1])) * (180 / Math.PI);
  return d > 180 ? 360 - d : d;
}

/** Blend two colours perceptually; `t` = 1 gives `y`. */
export function mix(x: string, y: string, t: number): string {
  const a = toLab(x), b = toLab(y);
  return toHex([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
}
