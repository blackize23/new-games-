/**
 * Skeleton of a spectator: two-bone limbs solved from hand and foot targets, a leaning trunk and a head. The vertex shader
 * runs `RIG_GLSL`; `poseVertex` is the same thing in TypeScript for the sprite baker. Change both together.
 */
import { POSE_STRIDE } from './poses';

/** What moves a vertex. Limbs come in right/left pairs of an upper and a lower part. */
export const BONE = { trunk: 0, head: 1, armR: 2, foreR: 3, armL: 4, foreL: 5, legR: 6, shinR: 7, legL: 8, shinL: 9, heldScarf: 10, wornScarf: 11, phone: 12 } as const;

/** What a vertex is made of. */
export const SKIN = 0, TOP = 1, LEGS = 2, HAIR = 3, SCARF = 4;

/** Proportions of a 1.75 m person in rest pose, m. Facing +Z, their right hand is at -X. */
export const BODY = {
  hip: 0.9, sitHip: 0.5, hipZ: 0.12, sitHipZ: -0.1, neck: 1.46, shoulderX: 0.198, shoulderY: 1.36,
  arm: 0.295, fore: 0.285, shrug: 0.08, thigh: 0.43, shin: 0.42, hipX: 0.085, footX: 0.115, footY: 0.05, footZ: 0.14, sitFootZ: 0.24,
} as const;

/** The back bends twice: the hips take a part of the lean and the waist, this far above them, the rest. */
const SPINE = { hips: 0.4, waist: 0.17, from: 0.96, to: 1.2 } as const;

/** Headwear and hair morphs: rim drop at the back, visor, puff, crown height | quiff over the forehead, lumps, sweep to the side, volume at the nape. */
export const HAIR_STYLES = [
  /* shaved   */ [-0.012, -0.004, -0.009, -0.012, 0, 0, 0, 0],
  /* short    */ [-0.01, 0.004, 0.0, 0.008, 0.016, 0.01, 0.012, 0],
  /* long     */ [0.23, 0.004, 0.018, 0.016, 0.006, 0.004, -0.012, 0.02],
  /* afro     */ [0.03, 0.014, 0.055, 0.085, 0.01, 0.014, 0, 0.02],
  /* cap      */ [-0.085, 0.115, 0.006, 0.016, 0.0, 0, 0, 0],
  /* beanie   */ [-0.03, 0, 0.012, 0.062, 0, 0, 0, 0],
  /* bucket   */ [-0.06, 0.03, 0.03, 0.014, -0.01, 0, 0, 0.03],
  /* quiff    */ [-0.02, 0.01, -0.003, 0.024, 0.05, 0.01, 0.022, -0.004],
  /* curls    */ [0.0, 0.01, 0.012, 0.03, 0.022, 0.03, 0, 0.006],
  /* bob      */ [0.12, 0.01, 0.024, 0.018, 0.012, 0.003, 0.022, 0.016],
] as const;

/** Styles that cover the ears: long, afro, beanie, bob. */
const EARLESS: readonly number[] = [2, 3, 5, 9];

/** First style of the block that is worn in club colours. */
export const HATS = { from: 4, to: 6 } as const;

const f = (x: number): string => x.toFixed(4);

/** GLSL twin of `poseVertex`. Needs `uPose` and defines `Figure`, `blendPose` and `poseVertex`. */
export const RIG_GLSL = /* glsl */ `
uniform vec4 uPose[POSE_COUNT * 3];
const vec4 HAIR_STYLE[${HAIR_STYLES.length * 2}] = vec4[](${HAIR_STYLES.map((s) => `vec4(${s.slice(0, 4).map(f).join(', ')}), vec4(${s.slice(4).map(f).join(', ')})`).join(', ')});
struct Figure { vec4 right; vec4 left; vec4 trunk; };
Figure figure(int i) { return Figure(uPose[i * 3], uPose[i * 3 + 1], uPose[i * 3 + 2]); }
Figure blendFigure(Figure a, Figure b, float k) { return Figure(mix(a.right, b.right, k), mix(a.left, b.left, k), mix(a.trunk, b.trunk, k)); }
vec3 pitch(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }
vec3 bank(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z); }
vec3 turn(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s); }
vec3 handOf(Figure g, float side) { vec3 h = side < 0.0 ? g.right.xyz : g.left.xyz; return vec3(side * h.x, ${f(BODY.shoulderY)} + h.y, h.z); }
/**
 * Moves a rest vertex into the pose. prop: code of PROP. crouch lowers the hips while the feet stay. legs: side that carries
 * the weight, -1..1, and how far the feet are pulled up in the air.
 */
void poseVertex(Figure g, vec4 rig, int hair, float look, float crouch, vec2 legs, float prop, float spin, inout vec3 p, inout vec3 n) {
  float bone = rig.x;
  float stand = g.left.w;
  float bent = bone < 0.5 ? smoothstep(${f(SPINE.from)}, ${f(SPINE.to)}, p.y) : 1.0;
  vec3 hip = vec3(legs.x * 0.045 * stand, mix(${f(BODY.sitHip)}, ${f(BODY.hip)}, stand) - crouch, mix(${f(BODY.sitHipZ)}, ${f(BODY.hipZ)}, stand));
  bool trunk = true;
  if (bone > 11.5) p = prop == 3.0 ? handOf(g, -1.0) + p : vec3(0.0, 1.2, 0.0);
  else if (bone > 9.5) {
    bool worn = prop < 0.5 || prop > 2.5;
    if (bone < 10.5) {
      vec3 a = handOf(g, -1.0), b = handOf(g, 1.0);
      float along = p.x * 0.5 + 0.5;
      if (worn) p = vec3(0.0, 1.2, 0.0);
      else if (prop < 1.5) {
        p = mix(a, b, along * 1.24 - 0.12) + vec3(0.0, p.y - 0.07 * (1.0 - p.x * p.x) + 0.012 * sin(p.x * 5.0 + spin), 0.05);
      } else {
        vec3 dir = vec3(cos(spin - along * 0.9), 0.28, sin(spin - along * 0.9));
        p = a + vec3(0.0, 0.06, 0.0) + dir * along * 0.75 + vec3(0.0, p.y, 0.0);
      }
    } else if (!worn) p = vec3(0.0, 1.2, 0.0);
  } else if (bone > 1.5) {
    bool arm = bone < 5.5;
    float b = arm ? bone - 2.0 : bone - 6.0;
    float side = b < 1.5 ? -1.0 : 1.0;
    float lower = mod(b, 2.0);
    vec3 from, to, pole; float la, lb;
    if (arm) {
      to = handOf(g, side);
      // Shoulders rise with the hands.
      from = vec3(side * ${f(BODY.shoulderX)}, ${f(BODY.shoulderY)} + ${f(BODY.shrug)} * smoothstep(${f(BODY.shoulderY + 0.05)}, ${f(BODY.shoulderY + 0.5)}, to.y), 0.0);
      pole = mix(vec3(side * 0.45, -1.0, -0.35), vec3(side, -0.15, -0.1), g.right.w); la = ${f(BODY.arm)}; lb = ${f(BODY.fore)};
    } else {
      trunk = false;
      from = hip + vec3(side * ${f(BODY.hipX)}, 0.0, 0.0); to = vec3(side * ${f(BODY.footX)}, ${f(BODY.footY)}, mix(${f(BODY.sitFootZ)}, ${f(BODY.footZ)}, stand));
      // The leg that rests goes ahead with a loose knee.
      float rests = max(0.0, -side * legs.x) * stand;
      to += vec3(side * 0.035 * rests, 0.09 * legs.y, 0.1 * rests - 0.2 * legs.y);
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
      vec4 h = HAIR_STYLE[hair * 2], e = HAIR_STYLE[hair * 2 + 1];
      vec2 away = normalize(p.xz + vec2(1e-4, 0.0));
      float brow = smoothstep(0.35, 0.95, away.y), nape = smoothstep(0.1, 0.9, -away.y);
      float lump = e.y * sin(p.x * 61.0 + p.y * 83.0 + 1.0) * sin(p.z * 57.0 + p.y * 41.0);
      p.xz += away * (h.z * (1.0 - 0.4 * rig.z) + lump + e.w * nape * rig.z);
      p.x += e.z * (1.0 - rig.z);
      p.y += h.w * (1.0 - rig.z) - rig.w * h.x * (1.0 - brow) + (e.x * brow + lump) * (1.0 - step(0.5, rig.w));
      p += vec3(0.0, -0.2, 1.0) * (step(0.95, rig.w) * h.y + (1.0 - step(0.5, rig.w)) * e.x * 0.35) * brow;
    } else if (rig.z > 0.5 && (${EARLESS.map((i) => `hair == ${i}`).join(' || ')})) p.x *= 0.75;
    vec3 pivot = vec3(0.0, ${f(BODY.neck)}, 0.0);
    p = bank(pitch(turn(p - pivot, look), g.trunk.z), g.trunk.w) + pivot;
    n = bank(pitch(turn(n, look), g.trunk.z), g.trunk.w);
  }
  if (trunk) {
    vec3 waist = vec3(0.0, ${f(SPINE.waist)}, 0.0);
    float low = g.trunk.x * ${f(SPINE.hips)};
    p -= vec3(0.0, ${f(BODY.hip)}, 0.0);
    p = bank(mix(pitch(p, low), pitch(p - waist, g.trunk.x) + pitch(waist, low), bent), g.trunk.y) + hip;
    n = bank(pitch(n, mix(low, g.trunk.x, bent)), g.trunk.y);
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

/** Pose one rest vertex of the full-detail body, with the weight on both legs. `rig` is bone, material, height in the hair shell (1 = rim) and rim weight. */
export function poseVertex(
  poses: Float32Array, pose: number, rig: readonly [number, number, number, number], hair: number, held: boolean,
  rest: Readonly<PosedVertex>, out: PosedVertex,
): void {
  const at = (i: number): number => poses[pose * POSE_STRIDE + i]!;
  const [bone, material, shell, rim] = rig;
  let p: V3 = [rest.x, rest.y, rest.z], n: V3 = [rest.nx, rest.ny, rest.nz];
  const stand = at(7), bent = bone === BONE.trunk ? smooth(SPINE.from, SPINE.to, rest.y) : 1;
  const hip: V3 = [0, mix(BODY.sitHip, BODY.hip, stand), mix(BODY.sitHipZ, BODY.hipZ, stand)];
  const hand = (side: number): V3 => { const o = side < 0 ? 0 : 4; return [side * at(o), BODY.shoulderY + at(o + 1), at(o + 2)]; };
  let trunk = true;
  if (bone >= BONE.heldScarf) {
    const hidden = bone === BONE.wornScarf ? held : bone === BONE.phone || !held;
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
      to = hand(side);
      from = [side * BODY.shoulderX, BODY.shoulderY + BODY.shrug * smooth(BODY.shoulderY + 0.05, BODY.shoulderY + 0.5, to[1]), 0];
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
      const [drop, visor, puff, crown, quiff, lumps, sweep, volume] = HAIR_STYLES[hair]!;
      const l = Math.hypot(p[0], p[2]) || 1, ax = p[0] / l, az = p[2] / l, brow = smooth(0.35, 0.95, az), nape = smooth(0.1, 0.9, -az);
      const lump = lumps * Math.sin(p[0] * 61 + p[1] * 83 + 1) * Math.sin(p[2] * 57 + p[1] * 41);
      const out2 = puff * (1 - 0.4 * shell) + lump + volume * nape * shell, top = rim > 0.5 ? 0 : 1, ahead = (rim > 0.95 ? visor : top * quiff * 0.35) * brow;
      p = [
        p[0] + ax * out2 + sweep * (1 - shell),
        p[1] + crown * (1 - shell) - rim * drop * (1 - brow) + (quiff * brow + lump) * top - 0.2 * ahead,
        p[2] + az * out2 + ahead,
      ];
    } else if (shell > 0.5 && EARLESS.includes(hair)) p[0] *= 0.75;
    p[1] -= BODY.neck;
    p = bank(pitch(p, at(10)), at(11));
    p[1] += BODY.neck;
    n = bank(pitch(n, at(10)), at(11));
  }
  if (trunk) {
    const low = at(8) * SPINE.hips, up = pitch([0, SPINE.waist, 0], low);
    p[1] -= BODY.hip;
    const under = pitch(p, low), over = pitch([p[0], p[1] - SPINE.waist, p[2]], at(8));
    p = bank([p[0], mix(under[1], over[1] + up[1], bent), mix(under[2], over[2] + up[2], bent)], at(9));
    p = [p[0] + hip[0], p[1] + hip[1], p[2] + hip[2]];
    n = bank(pitch(n, mix(low, at(8), bent)), at(9));
  }
  [out.x, out.y, out.z] = p;
  [out.nx, out.ny, out.nz] = n;
}
