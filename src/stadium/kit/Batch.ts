import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute } from 'three';

/** Point in the current local frame: x along, y up, z towards the pitch. */
export type P3 = readonly [number, number, number];
/** Radiance and occlusion of one vertex: r, g, b (0..LIGHT_RANGE) and share of the open sky (0..1). */
export type Baked = [number, number, number, number];
/** Computes the baked light of a world-space vertex. */
export type Baker = (x: number, y: number, z: number, nx: number, ny: number, nz: number, out: Baked) => void;

/** Baked radiance is stored as a normalised 16-bit value of this range. */
export const LIGHT_RANGE = 8;
/** Finish of a surface, stored next to its colour: 0 raw concrete, 0.5 paint, 1 bare metal. */
export const FINISH = { concrete: 0, paint: 0.5, metal: 1 } as const;

const scratch = new Color();
const palette = new Map<string, readonly [number, number, number]>();

/** Linear RGB of a CSS colour, cached. */
export function linear(css: string): readonly [number, number, number] {
  let c = palette.get(css);
  if (!c) {
    scratch.set(css);
    palette.set(css, (c = [scratch.r, scratch.g, scratch.b]));
  }
  return c;
}

/**
 * Builds one merged mesh out of boxes, bars, tubes and sheets. Every part is given in a local frame (origin + yaw), so
 * the same kit serves the four sides of a ground. Attributes: position, normal, uv (metres), aTint (linear colour +
 * finish) and aLight (baked radiance + occlusion).
 */
export class Batch {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly tint: number[] = [];
  private readonly index: number[] = [];
  private r = 1;
  private g = 1;
  private b = 1;
  private w = 0;
  private ox = 0;
  private oy = 0;
  private oz = 0;
  private cos = 1;
  private sin = 0;

  /** Vertices so far. */
  get vertices(): number { return this.pos.length / 3; }
  /** Triangles so far. */
  get triangles(): number { return this.index.length / 3; }

  /** Set the local frame. */
  at(x: number, y: number, z: number, yaw = 0): this {
    this.ox = x; this.oy = y; this.oz = z;
    this.cos = Math.cos(yaw); this.sin = Math.sin(yaw);
    return this;
  }

  /** Set colour, brightness and finish of the parts that follow. */
  paint(css: string, finish: number = FINISH.paint, gain = 1): this {
    const c = linear(css);
    this.r = c[0] * gain; this.g = c[1] * gain; this.b = c[2] * gain;
    this.w = finish;
    return this;
  }

  /** Append a vertex in local coordinates and return its index. */
  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): number {
    const { cos, sin } = this;
    this.pos.push(this.ox + x * cos + z * sin, this.oy + y, this.oz - x * sin + z * cos);
    this.nor.push(nx * cos + nz * sin, ny, -nx * sin + nz * cos);
    this.uv.push(u, v);
    this.tint.push(this.r, this.g, this.b, this.w);
    return this.pos.length / 3 - 1;
  }

  /** Overwrite the first tint channels from vertex `first` on: seats store their mosaic row there, lamps their timing. */
  stamp(first: number, r: number, g?: number): void {
    for (let i = first; i < this.vertices; i++) {
      this.tint[i * 4] = r;
      if (g !== undefined) this.tint[i * 4 + 1] = g;
    }
  }

  /** Overwrite all four tint channels of the vertices from `first` up to `end`: skylines keep their window data there. */
  stampRange(first: number, end: number, r: number, g: number, b: number, w: number): void {
    for (let i = first; i < end; i++) {
      this.tint[i * 4] = r; this.tint[i * 4 + 1] = g; this.tint[i * 4 + 2] = b; this.tint[i * 4 + 3] = w;
    }
  }

  /** Append a triangle. */
  tri(a: number, b: number, c: number): void { this.index.push(a, b, c); }

  /**
   * Flat four-sided sheet, corners counter-clockwise seen from its front. `uv` maps a→b to u0..u1 and a→d to v0..v1
   * (metres by default). `nu` × `nv` cells, so that baked light has vertices to live on.
   */
  quad(a: P3, b: P3, c: P3, d: P3, uv?: readonly [number, number, number, number], nu = 1, nv = 1): this {
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
    const e2x = d[0] - a[0], e2y = d[1] - a[1], e2z = d[2] - a[2];
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const [u0, v0, u1, v1] = uv ?? [0, 0, Math.hypot(e1x, e1y, e1z), Math.hypot(e2x, e2y, e2z)];
    const first = this.vertices;
    for (let j = 0; j <= nv; j++) {
      const t = j / nv;
      for (let i = 0; i <= nu; i++) {
        const s = i / nu;
        const wa = (1 - s) * (1 - t), wb = s * (1 - t), wc = s * t, wd = (1 - s) * t;
        this.vertex(
          a[0] * wa + b[0] * wb + c[0] * wc + d[0] * wd, a[1] * wa + b[1] * wb + c[1] * wc + d[1] * wd,
          a[2] * wa + b[2] * wb + c[2] * wc + d[2] * wd, nx, ny, nz, u0 + (u1 - u0) * s, v0 + (v1 - v0) * t,
        );
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const k = first + j * (nu + 1) + i;
        this.index.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
      }
    }
    return this;
  }

  /** Glowing pane whose intensity runs from `low` at its bottom edge (a→b) to `high` at the top: a lit room, not a white card. */
  pane(a: P3, b: P3, c: P3, d: P3, css: string, low: number, high: number): this {
    const first = this.vertices;
    this.paint(css, low);
    this.quad(a, b, c, d);
    this.tint[(first + 2) * 4 + 3] = high;
    this.tint[(first + 3) * 4 + 3] = high;
    return this;
  }

  /** Axis-aligned box in the local frame, given by its centre and size. `faces` keeps only the named sides. */
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, faces = 'xXyYzZ', cells = 1): this {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    if (faces.includes('Z')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], undefined, cells);
    if (faces.includes('z')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], undefined, cells);
    if (faces.includes('X')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    if (faces.includes('x')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    if (faces.includes('Y')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], undefined, cells);
    if (faces.includes('y')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], undefined, cells);
    return this;
  }

  /** Round (or prismatic) member between two points. Open ended unless `caps`. */
  tube(a: P3, b: P3, r0: number, r1 = r0, sides = 6, caps = false, rings = 1): this {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const l = Math.hypot(dx, dy, dz) || 1;
    const [tx, ty, tz] = [dx / l, dy / l, dz / l];
    // Any vector that is not parallel to the axis gives the cross-section basis.
    const [hx, hy, hz] = Math.abs(ty) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let ux = hy * tz - hz * ty, uy = hz * tx - hx * tz, uz = hx * ty - hy * tx;
    const ul = Math.hypot(ux, uy, uz);
    ux /= ul; uy /= ul; uz /= ul;
    const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux;
    const first = this.vertices;
    const phase = sides === 4 ? Math.PI / 4 : 0;
    for (let k = 0; k <= rings; k++) {
      const t = k / rings;
      const r = r0 + (r1 - r0) * t;
      for (let i = 0; i <= sides; i++) {
        const q = phase + (i / sides) * Math.PI * 2;
        const c = Math.cos(q), s = Math.sin(q);
        const nx = ux * c + vx * s, ny = uy * c + vy * s, nz = uz * c + vz * s;
        this.vertex(a[0] + dx * t + nx * r, a[1] + dy * t + ny * r, a[2] + dz * t + nz * r, nx, ny, nz, (i / sides) * 2 * Math.PI * r, t * l);
      }
    }
    for (let k = 0; k < rings; k++) {
      for (let i = 0; i < sides; i++) {
        const q = first + k * (sides + 1) + i;
        this.index.push(q, q + 1, q + sides + 2, q, q + sides + 2, q + sides + 1);
      }
    }
    if (caps) {
      this.disc(b, [tx, ty, tz], r1, sides);
      this.disc(a, [-tx, -ty, -tz], r0, sides);
    }
    return this;
  }

  /** Tube through several points, one straight piece between each pair. */
  path(points: readonly P3[], r: number, sides = 6): this {
    for (let i = 1; i < points.length; i++) this.tube(points[i - 1]!, points[i]!, r, r, sides);
    return this;
  }

  /** Flat regular polygon facing `n`. uv is centred: (0.5, 0.5) in the middle. */
  disc(c: P3, n: P3, r: number, sides = 10): this {
    const [hx, hy, hz] = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let ux = hy * n[2] - hz * n[1], uy = hz * n[0] - hx * n[2], uz = hx * n[1] - hy * n[0];
    const ul = Math.hypot(ux, uy, uz);
    ux /= ul; uy /= ul; uz /= ul;
    const vx = n[1] * uz - n[2] * uy, vy = n[2] * ux - n[0] * uz, vz = n[0] * uy - n[1] * ux;
    const centre = this.vertex(c[0], c[1], c[2], n[0], n[1], n[2], 0.5, 0.5);
    for (let i = 0; i <= sides; i++) {
      const q = (i / sides) * Math.PI * 2;
      const k = Math.cos(q), s = Math.sin(q);
      this.vertex(c[0] + (ux * k + vx * s) * r, c[1] + (uy * k + vy * s) * r, c[2] + (uz * k + vz * s) * r, n[0], n[1], n[2], 0.5 + k / 2, 0.5 + s / 2);
      if (i > 0) this.index.push(centre, centre + i, centre + i + 1);
    }
    return this;
  }

  /** Surface of revolution around a vertical axis; `profile` is a list of radius, height pairs from bottom to top. */
  lathe(cx: number, cy: number, cz: number, profile: readonly (readonly [number, number])[], sides = 12): this {
    const first = this.vertices;
    for (let k = 0; k < profile.length; k++) {
      const [r, y] = profile[k]!;
      const [r0, y0] = profile[Math.max(0, k - 1)]!;
      const [r1, y1] = profile[Math.min(profile.length - 1, k + 1)]!;
      const l = Math.hypot(r1 - r0, y1 - y0) || 1;
      const nr = (y1 - y0) / l, ny = -(r1 - r0) / l;
      for (let i = 0; i <= sides; i++) {
        const q = (i / sides) * Math.PI * 2;
        this.vertex(cx + Math.cos(q) * r, cy + y, cz - Math.sin(q) * r, Math.cos(q) * nr, ny, -Math.sin(q) * nr, (i / sides) * 2 * Math.PI * r, y);
      }
    }
    for (let k = 0; k + 1 < profile.length; k++) {
      for (let i = 0; i < sides; i++) {
        const q = first + k * (sides + 1) + i;
        this.index.push(q, q + 1, q + sides + 2, q, q + sides + 2, q + sides + 1);
      }
    }
    return this;
  }

  /** Extrude an open profile of (z, y) points along local x, front faces to the left of the travel direction. */
  extrude(profile: readonly (readonly [number, number])[], x0: number, x1: number, cells = 1): this {
    for (let i = 1; i < profile.length; i++) {
      const [za, ya] = profile[i - 1]!;
      const [zb, yb] = profile[i]!;
      this.quad([x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb], undefined, cells);
    }
    return this;
  }

  /** Freeze into a geometry. `bake` fills the light attribute; without it surfaces are open to the sky. */
  build(bake?: Baker): BufferGeometry {
    const n = this.vertices;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    const normal = new Int8Array(n * 4);
    const tint = new Uint16Array(n * 4);
    const light = new Uint16Array(n * 4);
    const out: Baked = [0, 0, 0, 1];
    for (let i = 0; i < n; i++) {
      const nx = this.nor[i * 3]!, ny = this.nor[i * 3 + 1]!, nz = this.nor[i * 3 + 2]!;
      normal[i * 4] = Math.round(nx * 127);
      normal[i * 4 + 1] = Math.round(ny * 127);
      normal[i * 4 + 2] = Math.round(nz * 127);
      for (let k = 0; k < 4; k++) tint[i * 4 + k] = Math.round(Math.min(1, this.tint[i * 4 + k]!) * 65535);
      out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 1;
      bake?.(this.pos[i * 3]!, this.pos[i * 3 + 1]!, this.pos[i * 3 + 2]!, nx, ny, nz, out);
      for (let k = 0; k < 3; k++) light[i * 4 + k] = Math.round(Math.min(1, out[k]! / LIGHT_RANGE) * 65535);
      light[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, out[3])) * 65535);
    }
    // Four components keep every attribute aligned to four bytes; shaders read the first three of the normal.
    geometry.setAttribute('normal', new BufferAttribute(normal, 4, true));
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    geometry.setAttribute('aTint', new BufferAttribute(tint, 4, true));
    geometry.setAttribute('aLight', new BufferAttribute(light, 4, true));
    geometry.setIndex(n > 65535 ? new BufferAttribute(Uint32Array.from(this.index), 1) : new BufferAttribute(Uint16Array.from(this.index), 1));
    geometry.computeBoundingSphere();
    return geometry;
  }
}
