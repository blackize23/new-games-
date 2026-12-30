/** Low-poly spectators in rest pose, built from lofted rings. */
import { BODY, BONE, HAIR, LEGS, SCARF, SKIN, TOP } from './rig';

/** Rest geometry: positions, normals and rig (bone, material, height in the hair shell, rim weight) per vertex. */
export interface BodyMesh { position: Float32Array; normal: Float32Array; rig: Float32Array; index: Uint16Array }

/** Ring of a loft: height, half width, half depth and options. */
interface Ring { y: number; rx: number; rz: number; z?: number; /** Height added towards the front. */ rise?: number; shell?: number; rim?: number }

/** Heroes and public share the big heads of the art direction. */
const HEAD = { wide: 1.3, tall: 1.2 } as const;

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

  /** Stack of rings, closed at the ends with an apex at the given heights. */
  loft(bone: number, material: number, sides: number, rings: readonly Ring[], bottom: number | null, top: number | null): this {
    const first = this.p.length / 3;
    for (const r of rings) for (let i = 0; i < sides; i++) {
      // A flat side towards the front would light like a box: a vertex looks forward instead.
      const a = (i / sides) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      this.vertex(s * r.rx, r.y + c * (r.rise ?? 0), c * r.rz + (r.z ?? 0), bone, material, r.shell, r.rim);
    }
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < sides; i++) {
      const a = first + k * sides + i, b = first + k * sides + ((i + 1) % sides);
      this.idx.push(a, b, b + sides, a, b + sides, a + sides);
    }
    const last = first + (rings.length - 1) * sides;
    if (bottom !== null) {
      const v = this.vertex(0, bottom, rings[0]!.z ?? 0, bone, material, 1);
      for (let i = 0; i < sides; i++) this.idx.push(v, first + ((i + 1) % sides), first + i);
    }
    if (top !== null) {
      const v = this.vertex(0, top, rings[rings.length - 1]!.z ?? 0, bone, material, 0);
      for (let i = 0; i < sides; i++) this.idx.push(v, last + i, last + ((i + 1) % sides));
    }
    return this;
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
  facets(bone: number, material: number, points: readonly (readonly [number, number, number])[], faces: readonly (readonly [number, number, number])[]): this {
    const first = this.p.length / 3;
    for (const [x, y, z] of points) this.vertex(x, y, z, bone, material);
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

/** Close-up spectator, at most 260 triangles. */
export function nearBody(): BodyMesh { return portrait().build(); }

/** The close-up spectator with eyes and mouth as geometry, for the sprite baker: it has no face shader. */
export function spriteBody(): BodyMesh {
  const b = portrait();
  for (const x of [-0.047, 0.047]) b.strip(BONE.head, HAIR, x - 0.018, x + 0.018, 1.6, 1.648, 0.137, 1, false);
  return b.strip(BONE.head, HAIR, -0.032, 0.032, 1.537, 1.558, 0.128, 1, false).build();
}

function portrait(): Builder {
  const b = new Builder();
  b.loft(BONE.head, SKIN, 8, [
    { y: 1.507, rx: 0.05, rz: 0.058, z: 0.028 }, { y: 1.55, rx: 0.094, rz: 0.1, z: 0.014 }, { y: 1.63, rx: 0.117, rz: 0.122, z: 0.004 }, { y: 1.715, rx: 0.114, rz: 0.12 },
  ], 1.5, null);
  b.facets(BONE.head, SKIN, [[0, 1.632, 0.124], [-0.022, 1.582, 0.12], [0.022, 1.582, 0.12], [0, 1.59, 0.156]], [[0, 1, 3], [0, 3, 2], [1, 2, 3]]);
  b.loft(BONE.head, HAIR, 8, [
    { y: 1.65, rx: 0.123, rz: 0.129, rise: 0.045, shell: 1, rim: 1 }, { y: 1.735, rx: 0.12, rz: 0.126, z: -0.002, rise: 0.012, shell: 0.55 }, { y: 1.79, rx: 0.076, rz: 0.082, z: -0.004, shell: 0.15 },
  ], null, 1.808);
  b.loft(BONE.trunk, SKIN, 4, [{ y: 1.42, rx: 0.075, rz: 0.07 }, { y: 1.53, rx: 0.066, rz: 0.066, z: 0.004 }], null, null);
  b.loft(BONE.trunk, TOP, 6, [{ y: 0.86, rx: 0.162, rz: 0.115 }, { y: 1.25, rx: 0.205, rz: 0.135, z: 0.004 }, { y: 1.385, rx: 0.2, rz: 0.108 }, { y: 1.468, rx: 0.085, rz: 0.078 }], null, null);
  for (const [arm, fore] of ARMS) {
    b.loft(arm, TOP, 4, [{ y: 0, rx: 0.073, rz: 0.075 }, { y: BODY.arm + 0.01, rx: 0.056, rz: 0.058 }], -0.06, null);
    b.loft(fore, TOP, 4, [{ y: -0.01, rx: 0.057, rz: 0.059 }, { y: 0.215, rx: 0.046, rz: 0.048 }], null, null);
    b.loft(fore, SKIN, 4, [{ y: 0.21, rx: 0.036, rz: 0.038 }, { y: 0.295, rx: 0.046, rz: 0.066 }], null, 0.385);
  }
  for (const [leg, shin] of LIMBS) {
    b.loft(leg, LEGS, 3, [{ y: -0.04, rx: 0.086, rz: 0.095 }, { y: BODY.thigh + 0.02, rx: 0.064, rz: 0.068 }], null, null);
    b.loft(shin, LEGS, 3, [{ y: -0.02, rx: 0.062, rz: 0.066 }, { y: BODY.shin, rx: 0.052, rz: 0.09 }], null, null);
  }
  b.loft(BONE.wornScarf, SCARF, 6, [{ y: 1.375, rx: 0.155, rz: 0.135, z: 0.01 }, { y: 1.5, rx: 0.118, rz: 0.118, z: 0.01 }], null, null);
  b.strip(BONE.wornScarf, SCARF, 0.03, 0.115, 1.06, 1.4, 0.152, 1, false);
  b.strip(BONE.wornScarf, SCARF, -0.085, -0.02, 1.25, 1.4, 0.153, 1, false);
  return b.strip(BONE.heldScarf, SCARF, -1, 1, -0.08, 0.08, 0, 3, true);
}

/** Everybody else that is a real mesh, at most 90 triangles. */
export function midBody(): BodyMesh {
  const b = new Builder();
  b.loft(BONE.head, SKIN, 5, [{ y: 1.515, rx: 0.074, rz: 0.08, z: 0.02 }, { y: 1.7, rx: 0.122, rz: 0.126 }], null, null);
  b.loft(BONE.head, HAIR, 5, [{ y: 1.655, rx: 0.13, rz: 0.134, rise: 0.045, shell: 1, rim: 1 }, { y: 1.76, rx: 0.108, rz: 0.112, shell: 0.4 }], null, 1.812);
  b.loft(BONE.trunk, TOP, 4, [{ y: 0.88, rx: 0.18, rz: 0.132 }, { y: 1.33, rx: 0.235, rz: 0.15 }, { y: 1.48, rx: 0.095, rz: 0.09 }], null, null);
  for (const [arm, fore] of ARMS) {
    b.loft(arm, TOP, 3, [{ y: -0.05, rx: 0.076, rz: 0.078 }, { y: BODY.arm + 0.01, rx: 0.06, rz: 0.062 }], null, null);
    b.loft(fore, TOP, 3, [{ y: -0.01, rx: 0.06, rz: 0.062 }, { y: 0.24, rx: 0.048, rz: 0.05 }], null, null);
    b.facets(fore, SKIN, [[-0.062, 0.25, 0.034], [0.062, 0.25, 0.034], [0, 0.25, -0.062], [0, 0.41, 0]], [[0, 1, 3], [1, 2, 3], [2, 0, 3]]);
  }
  for (const [leg, shin] of LIMBS) {
    b.strip(leg, LEGS, -0.08, 0.08, 0, BODY.thigh, 0.05, 1, false);
    b.strip(shin, LEGS, -0.065, 0.065, 0, BODY.shin, 0.05, 1, false);
  }
  b.strip(BONE.wornScarf, SCARF, -0.14, 0.14, 1.38, 1.5, 0.14, 1, false);
  b.strip(BONE.wornScarf, SCARF, 0.02, 0.11, 1.08, 1.4, 0.158, 1, false);
  b.strip(BONE.heldScarf, SCARF, -1, 1, -0.08, 0.08, 0, 2, false);
  return b.build();
}

/** Triangles of a mesh. */
export const triangles = (m: BodyMesh): number => m.index.length / 3;
