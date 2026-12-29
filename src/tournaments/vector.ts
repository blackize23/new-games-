/**
 * Tiny vector toolkit for the crests: absolute paths in a 256 × 256 box, flattened when geometry is needed. Facets are
 * real polygons cut in code, so a crest needs no `clipPath`, gradient or id and can be inlined any number of times.
 */

/** A point of the drawing. */
export type Pt = readonly [x: number, y: number];

/** The lean of the logo, in degrees. Every cut, facet and tilt of a crest uses it. */
export const LEAN = 18;
const TAN = Math.tan((LEAN * Math.PI) / 180);

const fmt = (v: number): string => String(Math.round(v * 10) / 10);
const toPath = (shapes: readonly (readonly Pt[])[]): string =>
  shapes.filter((s) => s.length > 2).map((s) => `M${s.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join('L')}Z`).join('');

/** Closed polygon from a flat list of coordinates. */
export function poly(...n: number[]): string {
  const pts: Pt[] = [];
  for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i]!, n[i + 1]!]);
  return toPath([pts]);
}

/** Closed polygon symmetric about x = 128, given its left half from top to bottom. */
export function sym(...n: number[]): string {
  const right: number[] = [];
  for (let i = n.length - 2; i >= 0; i -= 2) if (n[i] !== 128) right.push(256 - n[i]!, n[i + 1]!);
  return poly(...n, ...right);
}

/** Regular shape: `n` points alternating between the given radii, first one at `turn` degrees from the top. */
export function radial(cx: number, cy: number, n: number, radii: readonly number[], turn = 0): string {
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = ((i / n) * 360 + turn) * (Math.PI / 180);
    const r = radii[i % radii.length]!;
    pts.push([cx + r * Math.sin(a), cy - r * Math.cos(a)]);
  }
  return toPath([pts]);
}

/** Circle as a fine polygon, so it can be cut like anything else. */
export const disc = (cx: number, cy: number, r: number): string => radial(cx, cy, 56, [r]);

/** Splits a path made of absolute M, L, Q, C and Z commands into polygons. */
export function flatten(d: string): Pt[][] {
  const out: Pt[][] = [];
  let cur: Pt[] = [];
  for (const [, cmd, args] of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const v = (args!.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    if (cmd === 'M') { cur = []; out.push(cur); }
    const step = cmd === 'Q' ? 4 : cmd === 'C' ? 6 : 2;
    for (let i = 0; i + step <= v.length; i += step) {
      if (step === 2) { cur.push([v[i]!, v[i + 1]!]); continue; }
      const [x0, y0] = cur[cur.length - 1]!;
      const [x1, y1, x2, y2] = [v[i]!, v[i + 1]!, v[i + 2]!, v[i + 3]!];
      const x3 = step === 6 ? v[i + 4]! : 0, y3 = step === 6 ? v[i + 5]! : 0;
      for (let k = 1; k <= 12; k++) {
        const t = k / 12, u = 1 - t;
        cur.push(step === 4
          ? [u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2]
          : [u ** 3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x3, u ** 3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3]);
      }
    }
  }
  return out;
}

/** Piece t0..t1 of a tapering ribbon along a cubic curve (x0 y0 · two handles · x3 y3); half-widths `w0` → `w1`. */
export function ribbon(c: readonly [number, number, number, number, number, number, number, number], w0: number, w1: number, t0: number, t1: number): string {
  const near: Pt[] = [], far: Pt[] = [];
  for (let k = 0; k <= 5; k++) {
    const t = t0 + ((t1 - t0) * k) / 5, u = 1 - t, w = w0 + (w1 - w0) * t;
    const at = (i: 0 | 1): number => u ** 3 * c[i] + 3 * u * u * t * c[(i + 2) as 2 | 3] + 3 * u * t * t * c[(i + 4) as 4 | 5] + t ** 3 * c[(i + 6) as 6 | 7];
    const slope = (i: 0 | 1): number => u * u * (c[(i + 2) as 2 | 3] - c[i]) + 2 * u * t * (c[(i + 4) as 4 | 5] - c[(i + 2) as 2 | 3]) + t * t * (c[(i + 6) as 6 | 7] - c[(i + 4) as 4 | 5]);
    const x = at(0), y = at(1), dx = slope(0), dy = slope(1), n = Math.hypot(dx, dy) || 1;
    near.push([x - (dy / n) * w, y + (dx / n) * w]);
    far.unshift([x + (dy / n) * w, y - (dx / n) * w]);
  }
  return toPath([[...near, ...far]]);
}

/** Moves every point of a path. */
export const map = (d: string, f: (p: Pt) => Pt): string => toPath(flatten(d).map((s) => s.map(f)));

/** Rotates a path clockwise by `deg` around a centre. */
export function turn(d: string, deg = LEAN, cx = 128, cy = 128): string {
  const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
  return map(d, ([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]);
}

/** Leans a path like the logo: the higher, the further right. */
export const lean = (d: string, cy = 128): string => map(d, ([x, y]) => [x + (cy - y) * TAN, y]);

/** Scales and moves a path: (x, y) → (cx + x·kx, cy + y·ky). */
export const place = (d: string, cx: number, cy: number, kx = 1, ky = kx): string => map(d, ([x, y]) => [cx + x * kx, cy + y * ky]);

/** Mirror image about x = 128. */
export const flip = (d: string): string => map(d, ([x, y]) => [256 - x, y]);

/** Part of a path where `side` is positive (one half-plane; `side` must be linear). */
function half(d: string, side: (p: Pt) => number): string {
  return toPath(flatten(d).map((s) => {
    const out: Pt[] = [];
    s.forEach((a, i) => {
      const b = s[(i + 1) % s.length]!;
      const fa = side(a), fb = side(b);
      if (fa >= 0) out.push(a);
      if (fa >= 0 !== fb >= 0) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    });
    return out;
  }));
}

/** Part of a path to the right of the leaning line that crosses y = 128 at `x`: the shadow side of a facet. */
export const right = (d: string, x = 128): string => half(d, ([px, py]) => px - x - (128 - py) * TAN);
/** Part of a path between two leaning lines: a slash. */
export const slash = (d: string, x0: number, x1: number): string => half(right(d, x0), ([px, py]) => x1 + (128 - py) * TAN - px);
/** Part of a path below y. */
export const below = (d: string, y: number): string => half(d, (p) => p[1] - y);
/** Part of a path above y. */
export const above = (d: string, y: number): string => half(d, (p) => y - p[1]);
/** Part of a path right of a vertical line. */
export const east = (d: string, x = 128): string => half(d, (p) => p[0] - x);

/** Part of a path inside a convex, clockwise polygon (as produced by `radial`, `disc` or `poly`). */
export function inside(d: string, convex: string): string {
  const hull = flatten(convex)[0]!;
  return hull.reduce((acc, a, i) => {
    const b = hull[(i + 1) % hull.length]!;
    return half(acc, ([x, y]) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]));
  }, d);
}
