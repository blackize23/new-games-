/** Low-poly spectators in rest pose, built from lofted rings. */
import { BODY, BONE, HAIR, LEGS, SCARF, SKIN, TOP } from './rig';

/** Rest geometry: positions, normals and rig (bone, material, height in the hair shell, rim weight) per vertex. */
export interface BodyMesh { position: Float32Array; normal: Float32Array; rig: Float32Array; index: Uint16Array }

/** Ring of a loft: height, half width, half depth and options. */
interface Ring { y: number; rx: number; rz: number; z?: number; shell?: number; rim?: number }

/** Point of a ring in rest pose. */
type Point = readonly [x: number, y: number, z: number];
/** Right half of a sculpted ring, from the middle of the front to the middle of the back. */
interface Slice { half: readonly Point[]; shell?: number; rim?: number }

/** Heroes and public share the big heads of the art direction. */
export const HEAD = { wide: 1.14, tall: 1.12 } as const;

class Builder {
  private readonly p: number[] = [];
  private readonly rig: number[] = [];
  private readonly idx: number[] = [];

  private vertex(x: number, y: number, z: number, bone: number, material: number, shell = 0, rim = 0): number {
    if (bone === BONE.head) this.p.push(x * HEAD.wide, BODY.neck + (y - BODY.neck) * HEAD.tall, z * HEAD.wide);
    else this.p.push(x, y, z);
    this.rig.push(bone, material, shell, rim);
    return this.p.length / 3 - 1;
  }

  /** Skin over a stack of rings with the same number of points, closed at the ends with an apex at the given heights. */
  private skin(bone: number, material: number, rings: readonly { points: readonly Point[]; shell?: number | undefined; rim?: number | undefined }[], bottom: number | null, top: number | null): this {
    const first = this.p.length / 3, sides = rings[0]!.points.length;
    for (const r of rings) for (const [x, y, z] of r.points) this.vertex(x, y, z, bone, material, r.shell, r.rim);
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < sides; i++) {
      const a = first + k * sides + i, b = first + k * sides + ((i + 1) % sides);
      this.idx.push(a, b, b + sides, a, b + sides, a + sides);
    }
    const middle = (points: readonly Point[]): number => points.reduce((sum, p) => sum + p[2], 0) / sides;
    if (bottom !== null) {
      const v = this.vertex(0, bottom, middle(rings[0]!.points), bone, material);
      for (let i = 0; i < sides; i++) this.idx.push(v, first + ((i + 1) % sides), first + i);
    }
    if (top !== null) {
      const last = first + (rings.length - 1) * sides, v = this.vertex(0, top, middle(rings[rings.length - 1]!.points), bone, material);
      for (let i = 0; i < sides; i++) this.idx.push(v, last + i, last + ((i + 1) % sides));
    }
    return this;
  }

  /** Tube of elliptic rings. A vertex looks forward: a flat side would light like a box. */
  loft(bone: number, material: number, sides: number, rings: readonly Ring[], bottom: number | null, top: number | null): this {
    return this.skin(bone, material, rings.map((r) => ({
      points: Array.from({ length: sides }, (_, i): Point => { const a = (i / sides) * Math.PI * 2; return [Math.sin(a) * r.rx, r.y, Math.cos(a) * r.rz + (r.z ?? 0)]; }),
      shell: r.shell, rim: r.rim,
    })), bottom, top);
  }

  /** Symmetric form sculpted ring by ring. */
  sculpt(bone: number, material: number, slices: readonly Slice[], bottom: number | null, top: number | null): this {
    return this.skin(bone, material, slices.map(({ half, shell, rim }) => ({
      points: [...half, ...half.slice(1, -1).reverse().map(([x, y, z]): Point => [-x, y, z])], shell, rim,
    })), bottom, top);
  }

  /** Flat strip along x with its face towards +Z. */
  strip(bone: number, material: number, x0: number, x1: number, y0: number, y1: number, z: number, parts: number, twoSided: boolean): this {
    for (const face of twoSided ? [1, -1] : [1]) {
      const first = this.p.length / 3;
      for (let i = 0; i <= parts; i++) for (const y of [y0, y1]) this.vertex(x0 + ((x1 - x0) * i) / parts, y, z, bone, material);
      for (let i = 0; i < parts; i++) {
        const a = first + i * 2;
        if (face > 0) this.idx.push(a, a + 2, a + 3, a, a + 3, a + 1); else this.idx.push(a, a + 3, a + 2, a, a + 1, a + 3);
      }
    }
    return this;
  }

  /** Loose triangles. */
  facets(bone: number, material: number, points: readonly Point[], faces: readonly Point[], shell = 0): this {
    const first = this.p.length / 3;
    for (const [x, y, z] of points) this.vertex(x, y, z, bone, material, shell);
    for (const t of faces) this.idx.push(first + t[0], first + t[1], first + t[2]);
    return this;
  }

  /** Smooth normals: every part has its own vertices, so parts keep their edges. */
  build(): BodyMesh {
    const { p, idx } = this;
    const n = new Float32Array(p.length);
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, c] = [idx[i]! * 3, idx[i + 1]! * 3, idx[i + 2]! * 3];
      const [ux, uy, uz] = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!];
      const [vx, vy, vz] = [p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!];
      const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      for (const v of [a, b, c]) { n[v]! += nx; n[v + 1]! += ny; n[v + 2]! += nz; }
    }
    for (let i = 0; i < n.length; i += 3) {
      const l = Math.hypot(n[i]!, n[i + 1]!, n[i + 2]!) || 1;
      n[i]! /= l; n[i + 1]! /= l; n[i + 2]! /= l;
    }
    return { position: Float32Array.from(p), normal: n, rig: Float32Array.from(this.rig), index: Uint16Array.from(idx) };
  }
}

const ARMS = [[BONE.armR, BONE.foreR], [BONE.armL, BONE.foreL]] as const;
const LIMBS = [[BONE.legR, BONE.shinR], [BONE.legL, BONE.shinL]] as const;

/** Ring at one height from [x, z] pairs. */
const level = (y: number, half: readonly (readonly [number, number])[], rest: Omit<Slice, 'half'> = {}): Slice => ({ half: half.map(([x, z]): Point => [x, y, z]), ...rest });

/** Chin, jaw, mouth, cheekbones, eye sockets, brow ridge and forehead. */
const FACE: readonly Slice[] = [
  level(1.508, [[0, 0.106], [0.03, 0.1], [0.052, 0.062], [0.058, 0.005], [0.042, -0.045], [0, -0.06]]),
  level(1.54, [[0, 0.133], [0.037, 0.124], [0.08, 0.084], [0.093, 0.004], [0.068, -0.06], [0, -0.085]]),
  level(1.587, [[0, 0.13], [0.04, 0.123], [0.087, 0.09], [0.105, 0], [0.082, -0.078], [0, -0.112]]),
  level(1.632, [[0, 0.13], [0.048, 0.126], [0.101, 0.094], [0.115, 0], [0.092, -0.088], [0, -0.126]]),
  level(1.668, [[0, 0.122], [0.046, 0.105], [0.101, 0.082], [0.117, 0], [0.095, -0.092], [0, -0.132]]),
  level(1.7, [[0, 0.137], [0.05, 0.133], [0.103, 0.094], [0.117, 0], [0.096, -0.092], [0, -0.133]]),
  level(1.806, [[0, 0.123], [0.044, 0.116], [0.086, 0.078], [0.1, 0], [0.086, -0.084], [0, -0.12]]),
];

/** Hair from the inner edge of the hairline over the outer edge to the crown. */
const HAIRDO: readonly Slice[] = [
  { half: [[0, 1.782, 0.112], [0.042, 1.796, 0.106], [0.085, 1.772, 0.072], [0.1, 1.68, 0.004], [0.08, 1.612, -0.075], [0, 1.588, -0.11]], shell: 1, rim: 0.9 },
  { half: [[0, 1.768, 0.14], [0.05, 1.787, 0.131], [0.1, 1.764, 0.093], [0.121, 1.672, 0.008], [0.1, 1.606, -0.094], [0, 1.582, -0.138]], shell: 1, rim: 1 },
  { half: [[0, 1.822, 0.139], [0.053, 1.824, 0.13], [0.1, 1.815, 0.088], [0.119, 1.8, -0.002], [0.102, 1.79, -0.096], [0, 1.785, -0.146]], shell: 0.5 },
  { half: [[0, 1.862, 0.086], [0.036, 1.861, 0.08], [0.066, 1.858, 0.05], [0.077, 1.856, -0.006], [0.062, 1.852, -0.066], [0, 1.85, -0.092]] },
];

/** Close-up spectator, at most 570 triangles. */
export function nearBody(): BodyMesh { return portrait().build(); }

/** The close-up spectator with brows and mouth as geometry, for the sprite baker: it has no face shader. */
export function spriteBody(): BodyMesh {
  const b = portrait();
  for (const x of [-0.048, 0.048]) b.strip(BONE.head, HAIR, x - 0.027, x + 0.027, 1.66, 1.706, 0.139, 1, false);
  return b.strip(BONE.head, HAIR, -0.03, 0.03, 1.552, 1.57, 0.139, 1, false).build();
}

function portrait(): Builder {
  const b = new Builder();
  b.sculpt(BONE.head, SKIN, FACE, 1.503, null);
  b.facets(BONE.head, SKIN, [[0, 1.69, 0.13], [-0.017, 1.64, 0.13], [0.017, 1.64, 0.13], [0, 1.609, 0.174], [-0.029, 1.597, 0.124], [0.029, 1.597, 0.124]],
    [[0, 1, 3], [0, 3, 2], [1, 4, 3], [2, 3, 5], [4, 5, 3]]);
  for (const s of [1, -1] as const) {
    b.facets(BONE.head, SKIN, [[s * 0.108, 1.695, 0.016], [s * 0.106, 1.622, 0.014], [s * 0.112, 1.668, -0.04], [s * 0.134, 1.676, -0.012]],
      s > 0 ? [[0, 1, 3], [1, 2, 3], [2, 0, 3]] : [[1, 0, 3], [2, 1, 3], [0, 2, 3]], 1);
  }
  b.sculpt(BONE.head, HAIR, HAIRDO, null, 1.874);
  b.loft(BONE.trunk, SKIN, 6, [{ y: 1.42, rx: 0.074, rz: 0.072 }, { y: 1.545, rx: 0.062, rz: 0.066, z: 0.004 }], null, null);
  b.loft(BONE.trunk, TOP, 8, [
    { y: 0.87, rx: 0.152, rz: 0.112 }, { y: 1.04, rx: 0.15, rz: 0.108, z: 0.004 }, { y: 1.24, rx: 0.188, rz: 0.13, z: 0.01 }, { y: 1.365, rx: 0.192, rz: 0.104 },
    { y: 1.43, rx: 0.12, rz: 0.084, z: -0.004 }, { y: 1.482, rx: 0.083, rz: 0.082, shell: 1 },
  ], null, null);
  for (const [arm, fore] of ARMS) {
    b.loft(arm, TOP, 5, [{ y: 0.012, rx: 0.066, rz: 0.07 }, { y: 0.13, rx: 0.062, rz: 0.066 }, { y: BODY.arm + 0.01, rx: 0.052, rz: 0.055 }], -0.05, null);
    b.loft(fore, TOP, 5, [{ y: -0.02, rx: 0.052, rz: 0.055 }, { y: 0.1, rx: 0.05, rz: 0.053 }, { y: 0.245, rx: 0.037, rz: 0.04 }], null, null);
    b.loft(fore, SKIN, 4, [{ y: 0.22, rx: 0.026, rz: 0.032 }, { y: 0.305, rx: 0.036, rz: 0.068 }, { y: 0.39, rx: 0.026, rz: 0.054 }], null, 0.425);
    b.facets(fore, SKIN, [[0.024, 0.255, -0.024], [-0.024, 0.255, -0.024], [0, 0.325, -0.034], [0, 0.31, -0.07]], [[0, 2, 3], [2, 1, 3], [1, 0, 3]]);
  }
  for (const [leg, shin] of LIMBS) {
    b.loft(leg, LEGS, 3, [{ y: -0.04, rx: 0.086, rz: 0.095 }, { y: BODY.thigh + 0.02, rx: 0.064, rz: 0.068 }], null, null);
    b.loft(shin, LEGS, 3, [{ y: -0.02, rx: 0.062, rz: 0.066 }, { y: BODY.shin, rx: 0.052, rz: 0.09 }], null, null);
  }
  // A thick knitted roll round the neck and two ends that hang from it.
  b.loft(BONE.wornScarf, SCARF, 8, [{ y: 1.392, rx: 0.13, rz: 0.112, z: 0.012 }, { y: 1.446, rx: 0.152, rz: 0.142, z: 0.012 }, { y: 1.51, rx: 0.1, rz: 0.104, z: 0.012 }], null, null);
  b.loft(BONE.wornScarf, SCARF, 4, [{ y: 1.03, rx: 0.05, rz: 0.014, z: 0.146 }, { y: 1.22, rx: 0.046, rz: 0.02, z: 0.15 }, { y: 1.42, rx: 0.034, rz: 0.026, z: 0.13 }].map((r) => ({ ...r, shell: 1 })), 1.03, null);
  b.loft(BONE.wornScarf, SCARF, 4, [{ y: 1.2, rx: 0.045, rz: 0.018, z: 0.158 }, { y: 1.43, rx: 0.03, rz: 0.026, z: 0.13 }], 1.2, null);
  b.strip(BONE.phone, LEGS, -0.04, 0.04, 0.05, 0.205, 0.02, 1, true);
  return b.strip(BONE.heldScarf, SCARF, -1, 1, -0.085, 0.085, 0, 5, true);
}

/** Everybody else that is a real mesh, at most 165 triangles. */
export function midBody(): BodyMesh {
  const b = new Builder();
  const coarse = (s: Slice): Slice => ({ ...s, half: [s.half[0]!, s.half[2]!, s.half[4]!, s.half[5]!] });
  b.sculpt(BONE.head, SKIN, [FACE[0]!, FACE[1]!, FACE[3]!, FACE[6]!].map(coarse), 1.503, null);
  b.facets(BONE.head, SKIN, [[0, 1.685, 0.12], [-0.027, 1.6, 0.11], [0.027, 1.6, 0.11], [0, 1.609, 0.172]], [[0, 1, 3], [0, 3, 2], [1, 2, 3]]);
  b.sculpt(BONE.head, HAIR, [HAIRDO[1]!, HAIRDO[2]!].map(coarse), null, 1.87);
  b.loft(BONE.trunk, TOP, 6, [{ y: 0.88, rx: 0.16, rz: 0.115 }, { y: 1.24, rx: 0.196, rz: 0.132, z: 0.008 }, { y: 1.375, rx: 0.192, rz: 0.104 }, { y: 1.49, rx: 0.076, rz: 0.076 }], null, null);
  for (const [arm, fore] of ARMS) {
    b.loft(arm, TOP, 4, [{ y: -0.035, rx: 0.062, rz: 0.066 }, { y: BODY.arm + 0.01, rx: 0.053, rz: 0.056 }], null, null);
    b.loft(fore, TOP, 3, [{ y: -0.02, rx: 0.056, rz: 0.06 }, { y: 0.245, rx: 0.042, rz: 0.044 }], null, null);
    b.facets(fore, SKIN, [[-0.036, 0.235, 0.05], [0.036, 0.235, 0.05], [0, 0.24, -0.07], [0, 0.42, 0.05], [0, 0.42, -0.045]], [[0, 1, 3], [1, 2, 4], [1, 4, 3], [2, 0, 3], [2, 3, 4]]);
  }
  for (const [leg, shin] of LIMBS) {
    b.strip(leg, LEGS, -0.08, 0.08, 0, BODY.thigh, 0.05, 1, false);
    b.strip(shin, LEGS, -0.065, 0.065, 0, BODY.shin, 0.05, 1, false);
  }
  b.loft(BONE.wornScarf, SCARF, 5, [{ y: 1.385, rx: 0.15, rz: 0.135, z: 0.012 }, { y: 1.505, rx: 0.11, rz: 0.115, z: 0.012 }], null, null);
  b.strip(BONE.wornScarf, SCARF, 0.0, 0.09, 1.06, 1.42, 0.155, 1, false);
  b.strip(BONE.phone, LEGS, -0.05, 0.05, 0.04, 0.21, 0.02, 1, false);
  b.strip(BONE.heldScarf, SCARF, -1, 1, -0.085, 0.085, 0, 2, false);
  return b.build();
}

/** Triangles of a mesh. */
export const triangles = (m: BodyMesh): number => m.index.length / 3;
