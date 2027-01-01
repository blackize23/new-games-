import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { ballGeometry } from './BallView';

/** What a surface of the cup is made of: satin 0..1, enamel 0..1 (black instead of gold), light that reaches it 0..1, light of its own 0..1. */
export type Finish = readonly [satin: number, enamel: number, open: number, lit: number];
const POLISHED: Finish = [0, 0, 1, 0], SATIN: Finish = [1, 0, 0.9, 0], ENAMEL: Finish = [0.35, 1, 1, 0], GROOVE: Finish = [1, 0, 0.35, 0], LED: Finish = [0, 1, 1, 1];

/** Sideways run of a stroke over its height: the 18° of the logo. */
export const RUN = 0.325;
/** Eleven of everything that is counted: sides of the foot, studs of the collar, marks of the long stroke. */
const ELEVEN = 11;

type P3 = readonly [number, number, number];

/** Triangles with a finish, all in one geometry: the whole cup is one draw call. */
class Smith {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly finish: number[] = [];

  /** One corner. */
  private put(p: P3, n: P3, f: Finish): void {
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    this.position.push(p[0], p[1], p[2]);
    this.normal.push(n[0] / l, n[1] / l, n[2] / l);
    this.finish.push(f[0], f[1], f[2], f[3]);
  }

  /** Four corners in order, counter-clockwise from outside, each with its normal. */
  quad(a: P3, b: P3, c: P3, d: P3, na: P3, nb: P3, nc: P3, nd: P3, f: Finish): void {
    this.put(a, na, f); this.put(b, nb, f); this.put(c, nc, f);
    this.put(a, na, f); this.put(c, nc, f); this.put(d, nd, f);
  }

  /** A flat face. */
  flat(a: P3, b: P3, c: P3, d: P3, f: Finish): void {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]] as const;
    const n: P3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    this.quad(a, b, c, d, n, n, n, n, f);
  }

  /**
   * A turned body: pairs of radius and height from the bottom up, each with the finish of the face that ends there. Every ring is a hard
   * edge. Few `sides` give facets with a slight cushion, many a round body.
   */
  turn(profile: readonly (readonly [radius: number, y: number, finish: Finish])[], sides: number): void {
    const facet = sides < 20 ? 0.35 : 1;
    for (let k = 1; k < profile.length; k++) {
      const [r0, y0] = profile[k - 1]!, [r1, y1, f] = profile[k]!;
      const up = r0 - r1, out = y1 - y0;
      for (let i = 0; i < sides; i++) {
        const a = ((i - 0.5) / sides) * Math.PI * 2, b = ((i + 0.5) / sides) * Math.PI * 2, mid = (a + b) / 2;
        const na = mid + (a - mid) * facet, nb = mid + (b - mid) * facet;
        const at = (r: number, q: number, y: number): P3 => [Math.sin(q) * r, y, Math.cos(q) * r];
        const n = (q: number): P3 => [Math.sin(q) * out, up, Math.cos(q) * out];
        this.quad(at(r0, a, y0), at(r0, b, y0), at(r1, b, y1), at(r1, a, y1), n(na), n(nb), n(nb), n(na), f);
      }
    }
  }

  /** A body drawn along a path: `section(k)` gives the corners at 0..1 of the way, `finishes` the material of each face. */
  loft(steps: number, corners: number, section: (k: number, i: number) => P3, finishOf: (i: number, k: number) => Finish, cap: boolean, cushion = 0): void {
    for (let i = 0; i < corners; i++) {
      const j = (i + 1) % corners;
      for (let s = 0; s < steps; s++) {
        const k0 = s / steps, k1 = (s + 1) / steps;
        const n0 = this.across(section, k0, i, j), n1 = this.across(section, k1, i, j);
        const a = section(k0, i), b = section(k0, j), c = section(k1, j), d = section(k1, i);
        // Faces open a little towards their edges and lean along the way, so that light travels over them.
        const open = (n: P3, from: P3, to: P3, side: 1 | -1, k: number): P3 => {
          const l = Math.hypot(n[0], n[1], n[2]) || 1, w = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) || 1, e = (side * cushion) / w;
          return [n[0] / l + (to[0] - from[0]) * e, n[1] / l + (to[1] - from[1]) * e + cushion * 1.3 * Math.cos(Math.PI * k), n[2] / l + (to[2] - from[2]) * e];
        };
        this.quad(a, b, c, d, open(n0, a, b, -1, k0), open(n0, a, b, 1, k0), open(n1, d, c, 1, k1), open(n1, d, c, -1, k1), finishOf(i, (k0 + k1) / 2));
      }
    }
    if (!cap) return;
    for (let i = 1; i < corners - 1; i += 2) this.flat(section(1, 0), section(1, i), section(1, i + 1), section(1, (i + 2) % corners), POLISHED);
  }

  /** Normal of the face between the corners `i` and `j`, from the surface around it. */
  private across(section: (k: number, i: number) => P3, k: number, i: number, j: number): P3 {
    const e = 0.02, lo = Math.max(0, k - e), hi = Math.min(1, k + e);
    const a = section(k, i), b = section(k, j), p = section(lo, i), q = section(hi, i);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, v = [q[0] - p[0], q[1] - p[1], q[2] - p[2]] as const;
    return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  }

  /** A bar standing out of a surface. `place` takes a point along the bar, across it and out of the surface. */
  bar(x0: number, y0: number, x1: number, y1: number, thick: number, place: (x: number, y: number, out: number) => P3, f: Finish): void {
    const l = Math.hypot(x1 - x0, y1 - y0) || 1, ux = ((x1 - x0) / l) * (thick / 2), uy = ((y1 - y0) / l) * (thick / 2);
    const c = [[x0 - ux + uy, y0 - uy - ux], [x1 + ux + uy, y1 + uy - ux], [x1 + ux - uy, y1 + uy + ux], [x0 - ux - uy, y0 - uy + ux]] as const;
    const top = c.map(([x, y]) => place(x, y, 1)), foot = c.map(([x, y]) => place(x + (x - (x0 + x1) / 2) * 0.03, y, 0));
    this.flat(top[0]!, top[1]!, top[2]!, top[3]!, f);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.flat(foot[i]!, foot[j]!, top[j]!, top[i]!, f); }
  }

  /** The match ball in gold: polished panels, the twelve pentagons in satin, dark seams. */
  ball(x: number, y: number, z: number, scale: number): void {
    const g = ballGeometry(), p = g.getAttribute('position'), n = g.getAttribute('normal'), panel = g.getAttribute('aPanel'), index = g.getIndex();
    for (let i = 0, count = index?.count ?? p.count; i < count; i++) {
      const v = index ? index.getX(i) : i, seam = Math.min(1, panel.getX(v) / 0.14), hex = panel.getY(v) > 0.5;
      this.put([p.getX(v) * scale + x, p.getY(v) * scale + y, p.getZ(v) * scale + z], [n.getX(v), n.getY(v), n.getZ(v)], [hex ? 0 : 1, 0, (0.25 + 0.75 * seam) * (hex ? 1 : 0.62), 0]);
    }
    g.dispose();
  }

  /** A polished stud. */
  stud(x: number, y: number, z: number, r: number): void {
    const around = 8, down = 4;
    const at = (i: number, j: number): P3 => { const a = (i / around) * Math.PI * 2, b = (j / down) * Math.PI - Math.PI / 2; return [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)]; };
    const on = (q: P3): P3 => [x + q[0] * r, y + q[1] * r, z + q[2] * r];
    for (let j = 0; j < down; j++) for (let i = 0; i < around; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      this.quad(on(a), on(b), on(c), on(d), a, b, c, d, POLISHED);
    }
  }

  /** Everything of another one, moved. */
  take(other: Smith, by: Vector3): void {
    other.position.forEach((v, i) => this.position.push(v + by.getComponent(i % 3)));
    for (const v of other.normal) this.normal.push(v);
    for (const v of other.finish) this.finish.push(v);
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.normal, 3));
    g.setAttribute('aFinish', new Float32BufferAttribute(this.finish, 4));
    return g;
  }
}

/** Letters as strokes in a cell one unit high, and their width. */
const LETTERS: Readonly<Record<string, { wide: number; strokes: readonly (readonly [number, number, number, number])[] }>> = {
  1: { wide: 0.34, strokes: [[0.3, 0, 0.3, 1], [0.02, 0.76, 0.3, 1]] },
  M: { wide: 0.8, strokes: [[0, 0, 0, 1], [0.8, 0, 0.8, 1], [0, 1, 0.4, 0.4], [0.4, 0.4, 0.8, 1]] },
  E: { wide: 0.52, strokes: [[0, 0, 0, 1], [0, 0, 0.52, 0], [0, 0.5, 0.44, 0.5], [0, 1, 0.52, 1]] },
  T: { wide: 0.6, strokes: [[0.3, 0, 0.3, 1], [0, 1, 0.6, 1]] },
  R: { wide: 0.54, strokes: [[0, 0, 0, 1], [0, 1, 0.5, 1], [0.52, 1, 0.52, 0.5], [0, 0.5, 0.5, 0.5], [0.24, 0.5, 0.56, 0]] },
  S: { wide: 0.54, strokes: [[0.54, 1, 0, 1], [0, 1, 0, 0.5], [0, 0.5, 0.54, 0.5], [0.54, 0.5, 0.54, 0], [0.54, 0, 0, 0]] },
};

/** Write a word in relief around a band: `middle` is the angle of its centre. */
function engrave(smith: Smith, word: string, middle: number, radius: (y: number) => number, y0: number, height: number, out: number): void {
  const gap = 0.34, space = 0.42;
  let wide = -gap;
  for (const c of word) wide += (LETTERS[c]?.wide ?? space - gap) + gap;
  let x0 = -wide / 2;
  for (const c of word) {
    const letter = LETTERS[c];
    if (!letter) { x0 += space; continue; }
    const from = x0;
    const place = (x: number, y: number, o: number): P3 => {
      const r = radius(y0 + y * height) + (o - 0.3) * out, a = middle + ((from + x + (y - 0.5) * RUN * 0.6) * height) / radius(y0);
      return [Math.sin(a) * r, y0 + y * height, Math.cos(a) * r];
    };
    for (const [a, b, d, e] of letter.strokes) smith.bar(a, b, d, e, 0.19, place, POLISHED);
    x0 += letter.wide + gap;
  }
}

/** Corners of a stroke of the "11": chamfered edges, and a sunk panel on the front and on the back. Share of half the width, share of half the depth. */
const SECTION: readonly (readonly [number, number])[] = [
  [-0.72, 1], [-0.52, 1], [-0.5, 0.88], [0.5, 0.88], [0.52, 1], [0.72, 1], [1, 0.72], [1, -0.72],
  [0.72, -1], [0.52, -1], [0.5, -0.88], [-0.5, -0.88], [-0.52, -1], [-0.72, -1], [-1, -0.72], [-1, 0.72],
];
/** Faces of it that are the sunk panels. */
const PANELS: ReadonlySet<number> = new Set([2, 10]);
const WALLS: ReadonlySet<number> = new Set([1, 3, 9, 11]);

/** Where a stroke is at 0..1 of its height, and half its width and depth there. */
const strokeAt = (x: number, foot: number, height: number, k: number): { x: number; y: number; wide: number; deep: number } => ({
  x: x + k * height * RUN, y: foot + k * height,
  wide: 0.033 + 0.012 * k * k, deep: 0.058 - 0.026 * Math.sin(Math.PI * Math.min(1, k * 1.1)) + 0.004 * k,
});

function stroke(smith: Smith, x: number, foot: number, height: number): void {
  smith.loft(14, SECTION.length, (k, i) => {
    const s = strokeAt(x, foot, height, k), [u, w] = SECTION[i]!;
    // The cut at the top leans like the strokes of the logo.
    return [s.x + u * s.wide, s.y + (k > 0.99 ? u * s.wide * 1.1 : 0), w * s.deep];
  }, (i) => (PANELS.has(i) ? SATIN : WALLS.has(i) ? GROOVE : POLISHED), true, 0.34);
}

/** Foot of the strokes, and the two of them: where they stand and how tall they are. */
const FOOT = 0.1, SHORT = { x: -0.1, height: 0.33 }, LONG = { x: 0.018, height: 0.525 } as const;
/** The ball: in the crook between the cut of the short stroke and the side of the long one. */
const BALL_AT = { x: 0.032, y: 0.524, scale: 0.7 } as const;

/**
 * The cup of 11 METERS, 64 cm of gold: the two leaning strokes of the "11" carry a match ball, and the ribbon of its flight climbs around
 * them from the spot to the top. Eleven sides on the foot, eleven studs on the collar, and the eleven metres marked on the long stroke.
 */
export function cupGeometry(): BufferGeometry {
  const s = new Smith();
  const band = (y: number): number => 0.143 - ((y - 0.03) / 0.054) * 0.006;
  s.turn([[0, 0, ENAMEL], [0.15, 0, ENAMEL], [0.162, 0.007, POLISHED], [0.162, 0.019, POLISHED], [0.152, 0.029, POLISHED], [0.13, 0.03, GROOVE]], ELEVEN);
  s.turn([[band(0.03), 0.028, ENAMEL], [band(0.084), 0.084, ENAMEL]], 44);
  s.turn([[0.135, 0.084, GROOVE], [0.146, 0.086, POLISHED], [0.149, 0.091, POLISHED], [0.146, 0.097, POLISHED], [0.134, 0.1, POLISHED], [0.131, 0.098, GROOVE], [0.118, 0.106, SATIN], [0.07, 0.116, SATIN], [0, 0.121, SATIN]], 44);
  for (const side of [0, Math.PI]) engrave(s, '11 METERS', side, band, 0.039, 0.036, 0.0042);
  // Between the two words, the two strokes.
  for (const side of [1, -1]) for (const i of [-0.5, 0.5]) {
    s.bar(0, 0, 0, 1, 0.3, (x, y, o) => { const a = side * (Math.PI / 2) + i * 0.16 + (x + (y - 0.5) * RUN) * 0.26, r = band(0.039 + y * 0.036) + (o - 0.3) * 0.0042; return [Math.sin(a) * r, 0.039 + y * 0.036, Math.cos(a) * r]; }, POLISHED);
  }
  for (let i = 0; i < ELEVEN; i++) { const a = ((i + 0.5) / ELEVEN) * Math.PI * 2; s.stud(Math.sin(a) * 0.124, 0.105, Math.cos(a) * 0.124, 0.0075); }

  stroke(s, SHORT.x, FOOT, SHORT.height);
  stroke(s, LONG.x, FOOT, LONG.height);
  // Eleven metres, marked on both faces of the long stroke like on a rule: the last one reaches the ball.
  for (let i = 1; i <= ELEVEN; i++) for (const face of [1, -1]) {
    const k = 0.07 + (i / ELEVEN) * 0.84, at = strokeAt(LONG.x, FOOT, LONG.height, k), long = i === ELEVEN ? 0.46 : i % 5 === 0 ? 0.36 : 0.2;
    s.bar(-0.46, 0, -0.46 + 2 * long, 0, 0.0042 / at.wide, (x, y, o) => [at.x + face * x * at.wide, at.y + y * at.wide + face * x * at.wide * 0.3, face * (at.deep * (0.86 + 0.1 * o))], POLISHED);
  }

  // A dish on the short stroke, and the ball in it.
  const dish = new Vector3(SHORT.x + SHORT.height * RUN + 0.012, FOOT + SHORT.height - 0.004, 0);
  const plate = new Smith();
  plate.turn([[0.018, 0, GROOVE], [0.05, 0.016, SATIN], [0.064, 0.032, SATIN], [0.067, 0.033, POLISHED], [0.066, 0.036, POLISHED], [0.055, 0.026, POLISHED], [0, 0.012, GROOVE]], 28);
  s.take(plate, dish);
  s.ball(BALL_AT.x, BALL_AT.y, 0, BALL_AT.scale);

  // Flight of the ball: a ribbon that leaves the collar thin, goes once around and ends under the ball.
  const ribbon = (k: number, i: number): P3 => {
    const a = -0.9 + k * Math.PI * 1.9, rise = Math.pow(k, 1.15), cx = -0.03 + rise * 0.105;
    const r = 0.1 + 0.02 * Math.sin(k * Math.PI) - 0.012 * k, y = 0.1 + rise * 0.4, w = 0.013 * Math.pow(Math.max(0.01, Math.sin(Math.PI * k)), 0.6), t = 0.0035 * Math.max(0.1, Math.min(1, k * 12, (1 - k) * 12));
    const [u, v] = ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const)[i]!;
    const q = r + u * t;
    return [cx + Math.sin(a) * q, y + v * w, Math.cos(a) * q * 0.92];
  };
  s.loft(64, 4, ribbon, () => POLISHED, false);
  return s.build();
}

/** The plinth of a final: a dark column of eleven sides with gold on its edges, the "11" on both faces and a line of light under the top. */
export function plinthGeometry(height: number): BufferGeometry {
  const s = new Smith();
  s.turn([
    [0.5, 0, ENAMEL], [0.5, 0.05, ENAMEL], [0.485, 0.06, POLISHED], [0.42, 0.065, ENAMEL], [0.405, 0.085, POLISHED], [0.385, 0.09, ENAMEL],
    [0.27, height - 0.14, ENAMEL], [0.285, height - 0.13, POLISHED], [0.285, height - 0.118, POLISHED], [0.272, height - 0.112, GROOVE], [0.272, height - 0.1, LED], [0.3, height - 0.094, GROOVE],
    [0.318, height - 0.085, ENAMEL], [0.325, height - 0.03, ENAMEL], [0.325, height - 0.012, POLISHED], [0.315, height, POLISHED], [0, height, ENAMEL],
  ], ELEVEN);
  // One face of the column looks straight ahead; the one behind is an edge, so the back gets its strokes a little to the side.
  const face = (y: number): number => (0.385 + ((y - 0.09) / (height - 0.23)) * (0.27 - 0.385)) * Math.cos(Math.PI / ELEVEN);
  for (const turn of [0, (Math.PI * 2 * 5) / ELEVEN, (Math.PI * 2 * 6) / ELEVEN]) for (const [x0, tall] of [[-0.075, 0.36], [0.005, 0.46]] as const) {
    const c = Math.cos(turn), d = Math.sin(turn);
    s.bar(0, 0, 0, tall, 0.045, (x, y, o) => { const px = x0 + x + Math.max(0, Math.min(tall, y)) * RUN * 0.5, py = 0.3 + y + x * 0.5, z = face(py) + (o - 0.3) * 0.008; return [px * c + z * d, py, z * c - px * d]; }, POLISHED);
  }
  return s.build();
}
