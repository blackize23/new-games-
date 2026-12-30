/**
 * Skeleton of a spectator: two-bone limbs solved from hand and foot targets, a leaning trunk and a head. The vertex shader
 * runs `RIG_GLSL`; `poseVertex` is the same thing in TypeScript for the sprite baker. Change both together.
 */
import { POSE_STRIDE } from './poses';

/** What moves a vertex. Limbs come in right/left pairs of an upper and a lower part. */
export const BONE = { trunk: 0, head: 1, armR: 2, foreR: 3, armL: 4, foreL: 5, legR: 6, shinR: 7, legL: 8, shinL: 9, heldScarf: 10, wornScarf: 11 } as const;

/** What a vertex is made of. */
export const SKIN = 0, TOP = 1, LEGS = 2, HAIR = 3, SCARF = 4;

/** Proportions of a 1.75 m person in rest pose, m. Facing +Z, their right hand is at -X. */
export const BODY = {
  hip: 0.9, sitHip: 0.5, hipZ: 0.12, sitHipZ: -0.1, neck: 1.46, shoulderX: 0.21, shoulderY: 1.36,
  arm: 0.275, fore: 0.265, thigh: 0.43, shin: 0.42, hipX: 0.085, footX: 0.115, footY: 0.05, footZ: 0.14, sitFootZ: 0.24,
} as const;

/** Headwear and hair morphs: rim drop at the back, visor, puff, crown height. */
export const HAIR_STYLES = [
  /* shaved   */ [0, 0, -0.012, -0.012],
  /* short    */ [0.02, 0.012, 0.008, 0.008],
  /* long     */ [0.24, 0.008, 0.018, 0.012],
  /* afro     */ [0.05, 0.02, 0.06, 0.075],
  /* cap      */ [0, 0.085, 0.006, 0.012],
  /* beanie   */ [0.03, 0, 0.014, 0.075],
  /* bucket   */ [0.0, 0.045, 0.03, 0.022],
  /* quiff    */ [0.012, 0.035, 0.006, 0.05],
] as const;

/** First style of the block that is worn in club colours. */
export const HATS = { from: 4, to: 6 } as const;

const f = (x: number): string => x.toFixed(4);

/** GLSL twin of `poseVertex`. Needs `uPose` and defines `Figure`, `blendPose` and `poseVertex`. */
export const RIG_GLSL = /* glsl */ `
uniform vec4 uPose[POSE_COUNT * 3];
const vec4 HAIR_STYLE[8] = vec4[8](${HAIR_STYLES.map((s) => `vec4(${s.map(f).join(', ')})`).join(', ')});
struct Figure { vec4 right; vec4 left; vec4 trunk; };
Figure figure(int i) { return Figure(uPose[i * 3], uPose[i * 3 + 1], uPose[i * 3 + 2]); }
Figure blendFigure(Figure a, Figure b, float k) { return Figure(mix(a.right, b.right, k), mix(a.left, b.left, k), mix(a.trunk, b.trunk, k)); }
vec3 pitch(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }
vec3 bank(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z); }
vec3 turn(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s); }
vec3 handOf(Figure g, float side) { vec3 h = side < 0.0 ? g.right.xyz : g.left.xyz; return vec3(side * h.x, ${f(BODY.shoulderY)} + h.y, h.z); }
/** Moves a rest vertex into the pose. scarf: 0 worn, 1 stretched, 2 twirled. crouch lowers the hips while the feet stay. */
void poseVertex(Figure g, vec4 rig, int hair, float look, float crouch, float scarf, float spin, inout vec3 p, inout vec3 n) {
  float bone = rig.x;
  float stand = g.left.w;
  vec3 hip = vec3(0.0, mix(${f(BODY.sitHip)}, ${f(BODY.hip)}, stand) - crouch, mix(${f(BODY.sitHipZ)}, ${f(BODY.hipZ)}, stand));
  bool trunk = true;
  if (bone > 9.5) {
    if (bone < 10.5) {
      vec3 a = handOf(g, -1.0), b = handOf(g, 1.0);
      float along = p.x * 0.5 + 0.5;
      if (scarf < 0.5) p = vec3(0.0, 1.2, 0.0);
      else if (scarf < 1.5) {
        p = mix(a, b, along * 1.24 - 0.12) + vec3(0.0, p.y - 0.07 * (1.0 - p.x * p.x) + 0.012 * sin(p.x * 5.0 + spin), 0.05);
      } else {
        vec3 dir = vec3(cos(spin - along * 0.9), 0.28, sin(spin - along * 0.9));
        p = a + vec3(0.0, 0.06, 0.0) + dir * along * 0.75 + vec3(0.0, p.y, 0.0);
      }
    } else if (scarf > 0.5) p = vec3(0.0, 1.2, 0.0);
  } else if (bone > 1.5) {
    bool arm = bone < 5.5;
    float b = arm ? bone - 2.0 : bone - 6.0;
    float side = b < 1.5 ? -1.0 : 1.0;
    float lower = mod(b, 2.0);
    vec3 from, to, pole; float la, lb;
    if (arm) {
      from = vec3(side * ${f(BODY.shoulderX)}, ${f(BODY.shoulderY)}, 0.0); to = handOf(g, side);
      pole = mix(vec3(side * 0.45, -1.0, -0.35), vec3(side, -0.15, -0.1), g.right.w); la = ${f(BODY.arm)}; lb = ${f(BODY.fore)};
    } else {
      trunk = false;
      from = hip + vec3(side * ${f(BODY.hipX)}, 0.0, 0.0); to = vec3(side * ${f(BODY.footX)}, ${f(BODY.footY)}, mix(${f(BODY.sitFootZ)}, ${f(BODY.footZ)}, stand));
      pole = vec3(side * 0.1, 0.1, 1.0); la = ${f(BODY.thigh)}; lb = ${f(BODY.shin)};
    }
    vec3 d = to - from;
    float reach = clamp(length(d), 0.12, la + lb - 0.004);
    vec3 dir = normalize(d);
    vec3 out1 = normalize(pole - dir * dot(pole, dir));
    float ca = clamp((la * la + reach * reach - lb * lb) / (2.0 * la * reach), -1.0, 1.0);
    vec3 joint = from + dir * (la * ca) + out1 * (la * sqrt(1.0 - ca * ca));
    vec3 axis = lower < 0.5 ? (joint - from) / la : (from + dir * reach - joint) / lb;
    vec3 hinge = normalize(cross(dir, out1));
    vec3 front = cross(hinge, axis);
    p = (lower < 0.5 ? from : joint) + hinge * p.x + axis * p.y + front * p.z;
    n = hinge * n.x + axis * n.y + front * n.z;
  } else if (bone > 0.5) {
    if (rig.y > ${f(HAIR - 0.5)}) {
      vec4 h = HAIR_STYLE[hair];
      vec2 away = normalize(p.xz + vec2(1e-4, 0.0));
      float brow = smoothstep(0.35, 0.95, away.y);
      p.xz += away * h.z * (1.0 - 0.4 * rig.z);
      p.y += h.w * (1.0 - rig.z) - rig.w * h.x * (1.0 - brow);
      p += vec3(0.0, -0.16, 1.0) * rig.w * brow * h.y;
    }
    vec3 pivot = vec3(0.0, ${f(BODY.neck)}, 0.0);
    p = bank(pitch(turn(p - pivot, look), g.trunk.z), g.trunk.w) + pivot;
    n = bank(pitch(turn(n, look), g.trunk.z), g.trunk.w);
  }
  if (trunk) {
    p = bank(pitch(p - vec3(0.0, ${f(BODY.hip)}, 0.0), g.trunk.x), g.trunk.y) + hip;
    n = bank(pitch(n, g.trunk.x), g.trunk.y);
  }
}`;

/** A vertex during posing; reused by the caller. */
export interface PosedVertex { x: number; y: number; z: number; nx: number; ny: number; nz: number }

type V3 = [number, number, number];
const pitch = (v: V3, a: number): V3 => { const c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };
const bank = (v: V3, a: number): V3 => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]; };
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Pose one rest vertex of the full-detail body. `rig` is bone, material, height in the hair shell (1 = rim) and rim weight. */
export function poseVertex(
  poses: Float32Array, pose: number, rig: readonly [number, number, number, number], hair: number, held: boolean,
  rest: Readonly<PosedVertex>, out: PosedVertex,
): void {
  const at = (i: number): number => poses[pose * POSE_STRIDE + i]!;
  const [bone, material, shell, rim] = rig;
  let p: V3 = [rest.x, rest.y, rest.z], n: V3 = [rest.nx, rest.ny, rest.nz];
  const stand = at(7);
  const hip: V3 = [0, mix(BODY.sitHip, BODY.hip, stand), mix(BODY.sitHipZ, BODY.hipZ, stand)];
  const hand = (side: number): V3 => { const o = side < 0 ? 0 : 4; return [side * at(o), BODY.shoulderY + at(o + 1), at(o + 2)]; };
  let trunk = true;
  if (bone >= BONE.heldScarf) {
    const hidden = bone === BONE.heldScarf ? !held : held;
    if (hidden) p = [0, 1.2, 0];
    else if (bone === BONE.heldScarf) {
      const a = hand(-1), b = hand(1), k = (p[0] * 0.5 + 0.5) * 1.24 - 0.12;
      p = [mix(a[0], b[0], k), mix(a[1], b[1], k) + p[1] - 0.07 * (1 - p[0] * p[0]), mix(a[2], b[2], k) + 0.05];
    }
  } else if (bone >= BONE.armR) {
    const arm = bone < BONE.legR;
    const b = bone - (arm ? BONE.armR : BONE.legR), side = b < 2 ? -1 : 1, lower = b % 2 === 1;
    let from: V3, to: V3, pole: V3, la: number, lb: number;
    if (arm) {
      const k = at(3);
      from = [side * BODY.shoulderX, BODY.shoulderY, 0]; to = hand(side);
      pole = [side * mix(0.45, 1, k), mix(-1, -0.15, k), mix(-0.35, -0.1, k)]; la = BODY.arm; lb = BODY.fore;
    } else {
      trunk = false;
      from = [side * BODY.hipX, hip[1], hip[2]]; to = [side * BODY.footX, BODY.footY, mix(BODY.sitFootZ, BODY.footZ, stand)];
      pole = [side * 0.1, 0.1, 1]; la = BODY.thigh; lb = BODY.shin;
    }
    const d: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const reach = Math.min(la + lb - 0.004, Math.max(0.12, Math.hypot(...d)));
    const dir = unit(d), along = dot(pole, dir);
    const out1 = unit([pole[0] - dir[0] * along, pole[1] - dir[1] * along, pole[2] - dir[2] * along]);
    const ca = Math.min(1, Math.max(-1, (la * la + reach * reach - lb * lb) / (2 * la * reach))), sa = Math.sqrt(1 - ca * ca);
    const joint = from.map((v, i) => v + dir[i]! * la * ca + out1[i]! * la * sa) as V3;
    const axis = (lower ? from.map((v, i) => (v + dir[i]! * reach - joint[i]!) / lb) : from.map((v, i) => (joint[i]! - v) / la)) as V3;
    const hinge = unit(cross(dir, out1)), front = cross(hinge, axis);
    const base = lower ? joint : from, [px, py, pz] = p, [mx, my, mz] = n;
    p = base.map((v, i) => v + hinge[i]! * px + axis[i]! * py + front[i]! * pz) as V3;
    n = base.map((_, i) => hinge[i]! * mx + axis[i]! * my + front[i]! * mz) as V3;
  } else if (bone === BONE.head) {
    if (material === HAIR) {
      const [drop, visor, puff, crown] = HAIR_STYLES[hair]!;
      const l = Math.hypot(p[0], p[2]) || 1, ax = p[0] / l, az = p[2] / l, brow = smooth(0.35, 0.95, az);
      p[0] += ax * puff * (1 - 0.4 * shell); p[2] += az * puff * (1 - 0.4 * shell) + rim * brow * visor;
      p[1] += crown * (1 - shell) - rim * drop * (1 - brow) - 0.16 * rim * brow * visor;
    }
    p[1] -= BODY.neck;
    p = bank(pitch(p, at(10)), at(11));
    p[1] += BODY.neck;
    n = bank(pitch(n, at(10)), at(11));
  }
  if (trunk) {
    p[1] -= BODY.hip;
    p = bank(pitch(p, at(8)), at(9));
    p = [p[0] + hip[0], p[1] + hip[1], p[2] + hip[2]];
    n = bank(pitch(n, at(8)), at(9));
  }
  [out.x, out.y, out.z] = p;
  [out.nx, out.ny, out.nz] = n;
}
