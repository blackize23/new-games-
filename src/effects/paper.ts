import { Color, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshLambertMaterial, type Vector3, Vector4 } from 'three';
import { PLINTH } from '../ceremony/marks';
import { Dice } from './ballistics';

/** What a piece of paper does: it falls forever around the lens, it was shot from a cannon (two volleys may be in the air), or it lies on the grass. */
const FALLING = 0, SHOT = 1, LYING = 3;
/** Share of the paper that does each thing; the rest is for the second volley. */
const SHARES = { falling: 0.36, shot: 0.26, lying: 0.12 } as const;
/** Size of the air that is full of paper, m. It moves with the lens, the paper in it does not. */
const AIR = [30, 15, 30] as const;

const HEAD = /* glsl */ `
attribute vec4 aSeed; attribute float aRole;
uniform float uTime, uFocus, uWords;
uniform vec4 uFall, uFrom[2], uShot[2];
uniform vec3 uInks[4];
varying vec3 vInk;
vec3 turnAbout(vec3 v, vec3 axis, float a) { float c = cos(a), s = sin(a); return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c); }
/** What may not be covered: whatever is closer than the heroes stays out of the middle of the picture, and out of the third where words stand. */
float clearing(vec3 v, float far) {
  float d = max(-v.z, 0.05);
  vec2 on = vec2(v.x * projectionMatrix[0][0], v.y * projectionMatrix[1][1]) / d;
  float behind = smoothstep(uFocus + 0.5, uFocus + 2.5, d);
  float beside = smoothstep(0.5, 0.72, abs(on.x));
  float low = uWords * smoothstep(-0.18, -0.36, on.y);
  // The cup and whoever holds it, wherever they are in the picture.
  vec3 cup = (viewMatrix * vec4(${PLINTH.x.toFixed(1)}, clamp(cameraPosition.y, 1.2, 2.5), ${PLINTH.z.toFixed(1)}, 1.0)).xyz;
  float near = cup.z < -0.5 && d < -cup.z + 0.6 ? smoothstep(0.9, 1.5, length(v.xy / d - cup.xy / -cup.z) * -cup.z) : 1.0;
  return max(behind, beside) * (1.0 - low * (1.0 - 0.3 * behind)) * near * smoothstep(1.6, 3.2, d) * step(d, far);
}
vec3 placePaper() {
  vec4 s = aSeed;
  vec3 at; float size = 0.085 + 0.055 * s.w, flat_ = 0.0, spin = (s.x - 0.5) * 9.0, t = uTime, gold = uFall.z;
  float pick = fract(s.y * 31.7 + s.z * 17.3);
  if (aRole < 0.5) {
    float slow = uFall.y;
    size *= smoothstep(0.0, 0.03, uFall.x - s.w * 0.97) * (1.0 + 0.45 * slow);
    // Its path does not depend on when it became heavy: only its look and its swing change.
    vec3 air = vec3(${AIR.map((v) => v.toFixed(1)).join(', ')});
    vec3 p = s.xyz * air + vec3(0.25 * t, -(0.95 + 0.5 * s.w) * t, 0.12 * t);
    p.xz += (0.25 + 0.35 * slow) * vec2(sin(t * (1.1 + s.x) + s.y * 40.0), cos(t * (0.9 + s.y) + s.x * 40.0));
    vec3 centre = cameraPosition - vec3(viewMatrix[0][2], 0.0, viewMatrix[2][2]) * 11.0;
    centre.y = max(centre.y, 7.0);
    vec3 in_ = mod(p - centre + air * 0.5, air);
    vec3 rim = min(in_, air - in_);
    at = in_ + centre - air * 0.5;
    size *= smoothstep(0.0, 1.2, min(rim.x, rim.z));
    spin *= 0.6 - 0.25 * slow;
  } else if (aRole < 2.5) {
    int shot = int(aRole - 0.5);
    vec4 from = uFrom[shot], how = uShot[shot];
    float age = t - how.x;
    if (age < 0.0 || s.w > how.y) return vec3(0.0, -50.0, 0.0);
    gold = how.z; size *= 1.3;
    // Eight cannons in a circle, each of them aims over the heads.
    float gun = floor(s.x * 8.0), a = (gun + 0.5) * 0.7853982, cone = s.y * 6.2831853, wide = 0.34 * sqrt(s.z);
    vec3 in_ = vec3(-sin(a), 0.0, -cos(a)), side = vec3(in_.z, 0.0, -in_.x);
    vec3 dir = normalize(in_ * (0.3 + wide * cos(cone)) + side * wide * sin(cone) + vec3(0.0, 1.0, 0.0));
    float v = 9.0 + 22.0 * fract(s.w * 77.0 + s.x * 13.0), drag = 1.9 + 0.5 * s.z, sink = drag * (1.0 + 0.7 * fract(s.z * 53.0));
    vec3 start = vec3(from.x, 0.5, from.y) - in_ * from.z;
    float f = (1.0 - exp(-drag * age)) / drag;
    at = start + dir * v * f;
    at.y -= sink * (age - f) / drag;
    at.xz += 0.35 * smoothstep(0.4, 1.6, age) * vec2(sin(age * 1.7 + s.y * 40.0), cos(age * 1.4 + s.x * 70.0));
    flat_ = smoothstep(0.05, 0.0, at.y);
    at.y = max(at.y, 0.012 + 0.01 * s.w);
  } else {
    size *= smoothstep(0.0, 0.05, uFall.w - s.w * 0.95);
    float a = s.x * 6.2831853, r = 1.0 + 19.0 * pow(s.y, 0.75);
    at = vec3(${PLINTH.x.toFixed(1)} + sin(a) * r, 0.012 + 0.01 * s.z, ${PLINTH.z.toFixed(1)} + cos(a) * r * 0.9);
    flat_ = 1.0;
  }
  vInk = pick < gold ? uInks[2] : uInks[pick * 7.0 - floor(pick * 7.0) < 0.52 ? 0 : fract(pick * 23.0) < 0.72 ? 1 : 3];
  // A stroke of the "11", folded once across. y runs along it.
  float crease = 1.0 - 2.0 * abs(position.y);
  vec3 b = vec3(position.x * 0.42 + position.y * 0.325, position.y, (crease - 0.5) * (0.14 + 0.2 * s.z));
  vec3 axis = normalize(vec3(sin(s.y * 50.0), 0.6 * cos(s.x * 80.0), cos(s.y * 50.0)) + vec3(0.0, 0.0, 0.01));
  vec3 air_ = turnAbout(turnAbout(b, axis, s.z * 60.0 + spin * t), vec3(0.0, 1.0, 0.0), s.x * 30.0);
  vec3 lying = turnAbout(vec3(b.x, max(b.z, 0.0) * 0.5, b.y), vec3(0.0, 1.0, 0.0), s.z * 47.0);
  float seen = flat_ > 0.5 ? 1.0 : clearing((viewMatrix * vec4(at, 1.0)).xyz, 60.0);
  return at + mix(air_, lying, flat_) * size * seen;
}`;

/**
 * All the paper of the ceremony in one draw call. Nothing is thrown by the processor: every piece knows where it is at any second of the
 * song, and the scene only says how much there is.
 */
export class Paper {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshLambertMaterial>;
  /** First and second colour of the club, gold and white. */
  readonly inks = [new Color(), new Color(), new Color('#ffc247'), new Color('#fff8ea')] as const;
  /** Amount of falling paper, slowness, share of gold, paper on the grass. */
  readonly fall = new Vector4();
  /** The two last volleys: centre and radius of the cannons, then second, strength and share of gold. */
  readonly from = [new Vector4(), new Vector4()] as const;
  readonly shot = [new Vector4(-1e3, 0, 0, 0), new Vector4(-1e3, 0, 0, 0)] as const;
  private readonly time = { value: 0 };
  /** Distance from the lens to the heroes, m, and whether there are words on the picture. */
  private readonly focus = { value: 8 };
  private readonly words = { value: 0 };

  constructor(readonly count: number) {
    const g = new InstancedBufferGeometry(), dice = new Dice();
    g.setAttribute('position', new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0, 0, 0.5, 0, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], 3));
    g.setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5]);
    dice.seed(37);
    const seed = new Float32Array(count * 4), role = new Float32Array(count);
    for (let i = 0; i < count * 4; i++) seed[i] = dice.next();
    const a = count * SHARES.falling, b = a + count * SHARES.lying, c = b + count * SHARES.shot;
    for (let i = 0; i < count; i++) role[i] = i < a ? FALLING : i < b ? LYING : i < c ? SHOT : SHOT + 1;
    g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    g.setAttribute('aRole', new InstancedBufferAttribute(role, 1));
    g.instanceCount = count;
    const material = new MeshLambertMaterial({ flatShading: true, side: DoubleSide });
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime: this.time, uFocus: this.focus, uWords: this.words, uFall: { value: this.fall }, uFrom: { value: this.from }, uShot: { value: this.shot }, uInks: { value: this.inks } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', 'vec3 transformed = placePaper();');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vInk;').replace('#include <color_fragment>', 'diffuseColor.rgb = vInk;')
        // Thin: some light goes through it, and a face that turns to the lamps flashes.
        .replace('#include <opaque_fragment>', 'outgoingLight += vInk * (0.07 + 1.5 * pow(abs(dot(normal, vec3(0.21, 0.88, 0.42))), 18.0));\n#include <opaque_fragment>');
    };
    this.mesh = new Mesh(g, material);
    this.mesh.name = 'ceremony-paper';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
  }

  /** Move to a second of the song. */
  tick(t: number, eye: Vector3, focus: Vector3, words: number): void {
    this.time.value = t;
    this.focus.value = Math.min(14, eye.distanceTo(focus));
    this.words.value = words;
  }

  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
