import { Color, MeshStandardMaterial, Vector4, type IUniform, type Texture } from 'three';
import { GOAL, PITCH, SPOT } from '../core/constants';
import type { VenueUniforms } from './kit/materials';

/** Look of a playing surface. */
export interface TurfTheme {
  light: string; dark: string; dry: string; soil: string;
  /** Width of a mowing band, m. */
  band: number;
  /** Contrast that is always there, and contrast that flips with the side it is seen from. */
  contrast: number; sheen: number;
  /** 0 = bands across the pitch, 1 = lanes from goal to goal, in between = plaid. */
  lanes: number;
  /** 0..1 amount of bald patches. */
  wear: number;
  chalk: string;
}

/** Edges of the natural grass, m. */
export const TURF_AREA = { halfWidth: 36.2, near: -6.3, far: PITCH.length + 6.3 } as const;

/** Uniforms shared by the ground and by the 3D blades, so both always have the same colour. */
export function turfUniforms(venue: VenueUniforms, turf: Texture, t: TurfTheme, blades: boolean): Record<string, IUniform> {
  return {
    uNoise: venue.uNoise, uTime: venue.uTime, uTurf: { value: turf },
    uLight: { value: new Color(t.light) }, uDark: { value: new Color(t.dark) }, uDry: { value: new Color(t.dry) }, uSoil: { value: new Color(t.soil) },
    uChalk: { value: new Color(t.chalk) },
    uMow: { value: new Vector4(t.band, t.contrast, t.sheen, t.lanes) }, uWear: { value: t.wear }, uBlades: { value: blades ? 1 : 0 },
  };
}

/** Half a turn of the lanes per band width: they are two thirds as wide, so two edges lead from the shooter to the posts. */
const LANE = 0.75;

const f = (x: number): string => x.toFixed(4);

/**
 * Colour of the pitch at a point: mowing bands that flip when seen from the other side, macro variation, worn patches
 * and the painted lines. Works in vertex shaders (blades) and fragment shaders (ground).
 */
export const TURF_GLSL = /* glsl */ `
uniform sampler2D uNoise, uTurf; uniform vec3 uLight, uDark, uDry, uSoil, uChalk; uniform vec4 uMow; uniform float uWear, uTime;

/** Share of a footprint of width aa covered by a line of half width w at distance d: exact at any scale. */
float cover(float d, float w, float aa) { return (clamp(d + aa * 0.5, -w, w) - clamp(d - aa * 0.5, -w, w)) / aa; }

/** Regulation lines. px = footprint of a pixel on the ground. */
float markings(vec2 p, vec2 px) {
  const float W = 0.06;
  vec2 q = vec2(abs(p.x), p.y > ${f(PITCH.length / 2)} ? ${f(PITCH.length)} - p.y : p.y);
  float m = cover(q.y, W, px.y) * cover(p.x, ${f(PITCH.halfWidth)} + W, px.x);
  m = max(m, cover(q.x - ${f(PITCH.halfWidth)}, W, px.x) * step(0.0, q.y));
  m = max(m, cover(q.y - ${f(PITCH.boxDepth)}, W, px.y) * cover(p.x, ${f(PITCH.boxHalfWidth)} + W, px.x));
  m = max(m, cover(q.x - ${f(PITCH.boxHalfWidth)}, W, px.x) * cover(q.y - ${f(PITCH.boxDepth / 2)}, ${f(PITCH.boxDepth / 2)}, px.y));
  m = max(m, cover(q.y - ${f(PITCH.sixDepth)}, W, px.y) * cover(p.x, ${f(PITCH.sixHalfWidth)} + W, px.x));
  m = max(m, cover(q.x - ${f(PITCH.sixHalfWidth)}, W, px.x) * cover(q.y - ${f(PITCH.sixDepth / 2)}, ${f(PITCH.sixDepth / 2)}, px.y));
  vec2 s = q - vec2(0.0, ${f(SPOT.z)});
  float r = length(s), aa = dot(abs(s) / max(r, 1e-4), px) + 1e-5;
  m = max(m, cover(r - ${f(PITCH.arcRadius)}, W, aa) * step(${f(PITCH.boxDepth)}, q.y));
  m = max(m, cover(r + (texture2D(uNoise, p * 1.9).r - 0.5) * 0.05, 0.105, aa + 0.02));
  vec2 c = p - vec2(0.0, ${f(PITCH.length / 2)});
  r = length(c); aa = dot(abs(c) / max(r, 1e-4), px) + 1e-5;
  m = max(m, max(cover(r - ${f(PITCH.arcRadius)}, W, aa), cover(r, 0.11, aa)));
  m = max(m, cover(p.y - ${f(PITCH.length / 2)}, W, px.y) * cover(p.x, ${f(PITCH.halfWidth)}, px.x));
  c = q - vec2(${f(PITCH.halfWidth)}, 0.0);
  r = length(c); aa = dot(abs(c) / max(r, 1e-4), px) + 1e-5;
  return max(m, cover(r - 1.0, W, aa) * step(q.x, ${f(PITCH.halfWidth)}) * step(0.0, q.y));
}

/** 0..1 wear: the spot, the run-up in front of it, the keeper's line and the six-yard box. */
float wornAt(vec2 p, vec4 broad, vec4 fine) {
  float edge = (broad.g - 0.5) * 0.8 + (fine.b - 0.5) * 0.9 + (fine.r - 0.5) * 0.8;
  vec2 s = p - vec2(0.0, ${f(SPOT.z)});
  float w = 0.95 * smoothstep(0.62, 0.1, length(s * vec2(1.0, 0.85) + vec2(0.0, -0.08)) + edge * 0.42);
  w = max(w, 0.36 * smoothstep(1.0, 0.1, length((s - vec2(-0.3, 1.7)) * vec2(1.25, 0.5)) + edge));
  w = max(w, 0.72 * smoothstep(1.0, 0.1, length(vec2(p.x * 0.4, (p.y - 0.3) * 1.5)) + edge));
  w = max(w, 0.22 * smoothstep(1.0, 0.2, length(vec2(p.x / 5.0, (p.y - 1.8) / 2.6)) + edge));
  return clamp(w * uWear, 0.0, 1.0);
}

/** Grass colour without fine detail. toEye = horizontal direction from the point to the camera. */
vec3 turfColor(vec2 p, vec2 toEye, out float worn) {
  vec4 broad = texture2D(uNoise, p * 0.0137), mid = texture2D(uNoise, p * 0.071 + 0.31), fine = texture2D(uNoise, p * 0.43);
  float wobble = (mid.r - 0.5) * 0.14 + (fine.b - 0.5) * 0.08;
  float s = (p.y + wobble) / uMow.x;
  float band = 1.0 - 2.0 * smoothstep(-0.009, 0.009, abs(fract(s * 0.5 + 0.25) - 0.5) - 0.25);
  float lane = smoothstep(-0.009, 0.009, abs(fract((p.x + wobble) / uMow.x * ${LANE.toFixed(3)}) - 0.5) - 0.25) * 2.0 - 1.0;
  float lay = mix(band, lane, uMow.w);
  float tone = 0.5 + 0.5 * lay * (uMow.y + uMow.z * mix(toEye.y, dot(toEye, normalize(vec2(1.0))), uMow.w * 0.5));
  vec3 c = mix(uDark, uLight, tone);
  c *= 0.84 + 0.32 * broad.r;
  // Passes of the mower: faint lines along the band.
  c *= 1.0 + 0.03 * sin(p.y / uMow.x * 31.4159 + wobble * 4.0) * (1.0 - uMow.w);
  c = mix(c, c * vec3(1.3, 1.03, 0.86), smoothstep(0.42, 0.85, mid.g) * 0.4);
  worn = wornAt(p, mid, fine);
  c = mix(c, uDry * (0.75 + 0.5 * fine.b), smoothstep(0.12, 0.62, worn));
  return mix(c, uSoil * (0.7 + 0.6 * fine.r), smoothstep(0.58, 0.95, worn) * 0.85);
}

/** Chalk left on the grass. */
float chalkAt(vec2 p, vec2 px, float worn) {
  float n = texture2D(uNoise, p * 0.61).r * 0.6 + texture2D(uNoise, p * 0.17).b * 0.4;
  return markings(p, px) * mix(0.93, 0.62, smoothstep(0.55, 0.8, n)) * (1.0 - 0.35 * worn);
}
`;

/** Grass is not a mirror: at grazing angles its blades hide the reflections a flat surface would show. */
export const MATTE_GLSL = /* glsl */ `#include <lights_physical_fragment>
material.specularF90 = 0.16;`;

/** Ground of the pitch, drawn on a flat sheet in the XZ plane. */
export function turfMaterial(uniforms: Record<string, IUniform>): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 });
  m.name = 'turf';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPitch;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPitch = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vPitch; uniform float uBlades; uniform mat4 projectionMatrix;\n${TURF_GLSL}`)
      .replace('#include <color_fragment>', /* glsl */ `
vec2 toEye = cameraPosition.xz - vPitch;
float away = length(vec3(toEye.x, cameraPosition.y, toEye.y));
float steep = cameraPosition.y / away;
toEye /= max(length(toEye), 1e-3);
float worn;
vec3 grass = turfColor(vPitch, toEye, worn);
vec2 px = fwidth(vPitch) + 1e-5;
// Two scales of painted blades, the larger one turned, hide the tiling.
vec4 near = texture2D(uTurf, vPitch * 1.45);
vec4 wide = texture2D(uTurf, vec2(vPitch.x * 0.31 - vPitch.y * 0.17, vPitch.x * 0.17 + vPitch.y * 0.31));
float blades = near.r * 0.72 + wide.r * 0.28;
float relief = mix(1.0, 0.45, smoothstep(0.3, 0.8, worn));
grass *= mix(1.0, 0.18 + 1.64 * blades, relief);
grass *= mix(vec3(1.0), vec3(1.2, 1.02, 0.86), (near.a - 0.5) * 0.7 * relief);
// Between real blades the ground is in their shade.
grass *= 1.0 - uBlades * 0.3 * smoothstep(0.25, 0.9, projectionMatrix[1][1] / away) * relief * (1.0 - 0.6 * worn);
// Looking down between the blades it is darker than along their tips.
grass *= mix(0.97, 0.86, steep);
float chalk = chalkAt(vPitch, px, worn);
// Paint sits on the tips and leaves the gaps green.
chalk *= mix(1.0, smoothstep(0.12, 0.42, blades), 0.75);
grass = mix(grass, uChalk * (0.74 + 0.5 * blades), clamp(chalk, 0.0, 1.0));
// Contact shade: woodwork sockets, the foot of the net, the inside of the goal.
vec2 g = vec2(abs(vPitch.x), vPitch.y);
float post = length(g - vec2(${f(GOAL.halfWidth + GOAL.postRadius)}, 0.0));
grass *= 1.0 - 0.5 * exp(-post * post * 60.0);
float pocket = smoothstep(0.0, 0.5, -g.y) * smoothstep(${f(-GOAL.depthBottom - 0.15)}, ${f(-GOAL.depthBottom + 0.3)}, g.y) * smoothstep(3.9, 3.5, g.x);
grass *= 1.0 - 0.22 * pocket;
diffuseColor.rgb = grass;`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
vec3 up = vec3((near.g - 0.5) * 1.5 + (wide.g - 0.5) * 0.7, 1.0, (near.b - 0.5) * 1.5 + (wide.b - 0.5) * 0.7);
normal = normalize((viewMatrix * vec4(mix(vec3(0.0, 1.0, 0.0), up, relief), 0.0)).xyz);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.74, 0.95, max(worn, chalk));')
      .replace('#include <lights_physical_fragment>', MATTE_GLSL);
  };
  return m;
}
