import { Color, MeshStandardMaterial, Vector3, Vector4, type IUniform, type Texture } from 'three';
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
  /** Cast of what glows around this ground (furnace, harbour, neon), as factors over the green near the edges of the pitch. */
  spill: readonly [number, number, number];
}

/** Edges of the natural grass, m. */
export const TURF_AREA = { halfWidth: 36.2, near: -6.3, far: PITCH.length + 6.3 } as const;

/** Uniforms shared by the ground and by the 3D blades, so both always have the same colour. */
export function turfUniforms(venue: VenueUniforms, turf: Texture, t: TurfTheme, blades: boolean): Record<string, IUniform> {
  return {
    uNoise: venue.uNoise, uTime: venue.uTime, uLamp: venue.uLamp, uTurf: { value: turf },
    uLight: { value: new Color(t.light) }, uDark: { value: new Color(t.dark) }, uDry: { value: new Color(t.dry) }, uSoil: { value: new Color(t.soil) },
    uChalk: { value: new Color(t.chalk) }, uSpill: { value: new Vector3(...t.spill) },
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
uniform sampler2D uNoise, uTurf; uniform vec3 uLight, uDark, uDry, uSoil, uChalk, uSpill; uniform vec4 uMow; uniform float uWear, uTime;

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

/**
 * 0..1 wear, in three places and nowhere else: the spot, where the keeper stands, and a thin strip along the goal line.
 * edge is soft: how the border looks is decided blade by blade in earthen.
 */
float wornAt(vec2 p, vec4 broad, vec4 fine) {
  float edge = (broad.g - 0.5) * 0.7 + (fine.b - 0.5) * 0.35 + (fine.r - 0.5) * 0.5;
  vec2 s = p - vec2(0.0, ${f(SPOT.z)});
  float w = 0.95 * smoothstep(0.56, 0.1, length(s * vec2(1.0, 0.85) + vec2(0.0, -0.08)) + edge * 0.42);
  w = max(w, 0.86 * smoothstep(1.0, 0.0, length(vec2(p.x / 1.55, (p.y - 0.42) / 0.85)) + edge * 0.55));
  w = max(w, 0.6 * smoothstep(1.0, 0.25, length(vec2(p.x / 2.45, (p.y - 0.05) / 0.3)) + edge * 0.5));
  return clamp(w * uWear, 0.0, 1.0);
}

/**
 * Three tones between green and earth. blade 0..1 is how high the grass stands at this point: tall blades stay green
 * longest, so every border has the shape of grass. Straw and earth keep the hue of the turf in them and never turn to rust.
 */
vec3 earthen(vec3 green, float worn, float blade, float grain) {
  float k = worn + (0.5 - blade) * 0.34;
  vec3 c = mix(green, mix(green, uDry, 0.55) * 0.92, smoothstep(0.1, 0.24, k));
  c = mix(c, uDry * (0.62 + 0.4 * grain), smoothstep(0.3, 0.46, k));
  return mix(c, uSoil * (0.62 + 0.6 * grain), smoothstep(0.6, 0.8, k));
}

/** Scars of the box: x = divots, dark grass laid open beside the way of the ball; y = prints of studs. Only the ground draws them. */
vec2 scars(vec2 p, vec2 px, float worn) {
  // x, z, heading, length: always outside the triangle between the spot and the posts.
  const vec4 CUT[5] = vec4[5](
    vec4(-2.9, 9.8, 0.5, 0.16), vec4(3.3, 8.6, -0.3, 0.14), vec4(-4.3, 6.4, 1.1, 0.17), vec4(4.7, 4.6, 0.2, 0.16), vec4(1.9, 12.6, -0.7, 0.13));
  if (p.y < -0.6 || p.y > 14.0 || abs(p.x) > 5.0) return vec2(0.0);
  float rough = texture2D(uNoise, p * 1.7).b - 0.5, cut = 0.0;
  for (int i = 0; i < 5; i++) {
    vec2 d = p - CUT[i].xy;
    float c = cos(CUT[i].z), s = sin(CUT[i].z);
    d = vec2(c * d.x + s * d.y, c * d.y - s * d.x) / (CUT[i].w * vec2(0.42, 1.0));
    cut = max(cut, smoothstep(1.0, 0.5, length(d) + rough * 1.1));
  }
  // Boots: one print per cell, turned at random, two rows of studs.
  vec2 cell = floor(p / 0.31);
  vec3 dice = fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(419.2, 371.9)))) * 43758.5);
  vec2 d = p - (cell + 0.5 + (dice.xy - 0.5) * 0.35) * 0.31;
  float a = (dice.z - 0.5) * 2.4, c = cos(a), s = sin(a);
  d = vec2(c * d.x + s * d.y, c * d.y - s * d.x);
  float stud = length(vec2(abs(d.x) - 0.026, mod(d.y + 0.021, 0.042) - 0.021));
  float print = smoothstep(0.013, 0.007, stud) * step(abs(d.y), 0.105) * step(dice.x, 0.7) * smoothstep(0.012, 0.004, max(px.x, px.y));
  return vec2(cut, print * smoothstep(0.25, 0.5, worn));
}

/** Tufts 10 to 20 cm wide, -1..1: how much higher than its surroundings the grass stands. */
float clumpAt(vec2 p) { return clamp((texture2D(uNoise, p * 0.19 + 0.13).b * 0.62 + texture2D(uNoise, p.yx * 0.113 + 0.57).b * 0.38 - 0.5) * 3.4, -1.0, 1.0); }

/**
 * Gloss of blades combed by the mower: light glances off a bundle of fibres, so it runs in long streaks away from the eye,
 * in the lanes that lean towards the lamps. lay is the direction of the mower, -1..1.
 */
float glossAt(vec2 p, vec3 toEye, float lay) {
  // The pair of masts in front of the lens; the other pair takes over little by little, or a lens that looks across the pitch
  // would see a seam at its own depth.
  float ahead = smoothstep(-0.7, 0.7, toEye.z);
  vec3 fibre = normalize(vec3(0.0, 0.5, lay));
  float g = 0.0;
  for (int i = 0; i < 2; i++) {
    vec3 lamp = normalize(vec3((i == 0 ? -34.0 : 34.0) - p.x, 23.0, mix(${f(PITCH.length + 14)}, -15.0, ahead) - p.y));
    float t = dot(fibre, normalize(lamp + toEye));
    g += pow(sqrt(max(1.0 - t * t, 0.0)), 22.0);
  }
  return g * 0.5;
}

/** Green of the pitch without fine detail or wear. toEye = horizontal direction from the point to the camera; lay = way of the mower. */
vec3 turfColor(vec2 p, vec2 toEye, out float worn, out float lay) {
  vec4 broad = texture2D(uNoise, p * 0.0137), mid = texture2D(uNoise, p * 0.071 + 0.31), fine = texture2D(uNoise, p * 0.43);
  // Where two passes meet the grass lies both ways: the border wanders and takes half a metre.
  float wobble = (mid.r - 0.5) * 0.3 + (fine.b - 0.5) * 0.12 + (fine.r - 0.5) * 0.08;
  float s = (p.y + wobble) / uMow.x;
  float band = 1.0 - 2.0 * smoothstep(-0.045, 0.045, abs(fract(s * 0.5 + 0.25) - 0.5) - 0.25);
  float lane = smoothstep(-0.045, 0.045, abs(fract((p.x + wobble) / uMow.x * ${LANE.toFixed(3)}) - 0.5) - 0.25) * 2.0 - 1.0;
  lay = mix(band, lane, uMow.w);
  // Close to the lens a pass is a lean of the blades more than a colour.
  float far = mix(0.5, 0.92, smoothstep(2.5, 13.0, distance(cameraPosition.xz, p)));
  float tone = 0.5 + 0.5 * lay * far * (uMow.y * 1.9 + uMow.z * mix(toEye.y, dot(toEye, normalize(vec2(1.0))), uMow.w * 0.5));
  vec3 c = mix(uDark, uLight, tone);
  c *= 0.84 + 0.32 * broad.r;
  // Passes of the mower: faint lines along the band.
  c *= 1.0 + 0.03 * sin(p.y / uMow.x * 31.4159 + wobble * 4.0) * (1.0 - uMow.w);
  // A lawn is never one green: every metre or two it stands thicker and bluer, or thinner and with the straw showing.
  float lush = clamp((mid.g * 0.62 + mid.b * 0.38 - 0.5) * 3.6, -1.0, 1.0);
  c *= mix(vec3(0.86, 0.91, 0.98), vec3(1.26, 1.09, 0.84), 0.5 + 0.5 * lush);
  c *= 1.0 + 0.2 * clumpAt(p);
  // The goalmouth lies a shade deeper than the rest and as green: ball, gloves and woodwork must be the lightest things there.
  float mouth = 1.0 - smoothstep(-1.0, 7.5, p.y);
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.0 + 0.16 * mouth) * (1.0 - 0.14 * mouth);
  // What glows behind the goal and along the sides falls on the grass and dies before the spot: each ground has its own green. Between
  // the spot and the goal the lawn stays emerald, because there the eye needs the ball and the net.
  float spill = max(exp(-max(p.y + 6.0, 0.0) * 0.11), 0.8 * smoothstep(6.0, 22.0, abs(p.x))) * (0.8 + 0.4 * mid.r) * mix(0.18, 1.0, smoothstep(3.5, 11.0, abs(p.x)));
  c *= mix(vec3(1.0), uSpill, min(spill, 1.0));
  worn = wornAt(p, mid, fine);
  return max(c, 0.0);
}

/** Chalk left on the grass. */
float chalkAt(vec2 p, vec2 px, float worn) {
  float n = texture2D(uNoise, p * 0.61).r * 0.6 + texture2D(uNoise, p * 0.17).b * 0.4;
  return markings(p, px) * mix(0.96, 0.8, smoothstep(0.55, 0.8, n)) * (1.0 - 0.3 * worn);
}
`;

/** Grass is not a mirror: at grazing angles its blades hide the reflections a flat surface would show. */
export const MATTE_GLSL = /* glsl */ `#include <lights_physical_fragment>
material.specularF90 = 0.3;`;

/** Ground of the pitch, drawn on a flat sheet in the XZ plane. */
export function turfMaterial(uniforms: Record<string, IUniform>): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 });
  m.name = 'turf';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPitch;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPitch = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vPitch; uniform float uBlades, uLamp; uniform mat4 projectionMatrix;\n${TURF_GLSL}`)
      .replace('#include <color_fragment>', /* glsl */ `
vec2 toEye = cameraPosition.xz - vPitch;
float away = length(vec3(toEye.x, cameraPosition.y, toEye.y));
float steep = cameraPosition.y / away;
toEye /= max(length(toEye), 1e-3);
float worn, lay;
vec3 grass = turfColor(vPitch, toEye, worn, lay);
vec2 px = fwidth(vPitch) + 1e-5;
// Two scales of painted blades, the larger one turned, hide the tiling.
vec4 near = texture2D(uTurf, vPitch * 1.45);
// Right in front of the lens the painted blades would swell into straw: a finer print takes over.
float zoom = smoothstep(0.0042, 0.0014, max(px.x, px.y));
near = mix(near, texture2D(uTurf, vPitch.yx * 3.9 + 0.23), zoom * 0.7);
vec4 wide = texture2D(uTurf, vec2(vPitch.x * 0.31 - vPitch.y * 0.17, vPitch.x * 0.17 + vPitch.y * 0.31));
float blades = near.r * 0.72 + wide.r * 0.28;
blades = mix(blades, 0.47 + (blades - 0.5) * 0.72, zoom);
float grain = texture2D(uNoise, vPitch * 0.43).b;
grass = earthen(grass, worn, blades, grain);
float relief = mix(1.0, 0.45, smoothstep(0.3, 0.8, worn));
grass *= mix(1.0, 0.18 + 1.64 * blades, relief);
grass *= mix(vec3(1.0), vec3(1.2, 1.02, 0.86), (near.a - 0.5) * 0.7 * relief * (1.0 - 0.7 * zoom));
vec2 scar = scars(vPitch, px, worn);
grass = mix(grass, uDark * (0.42 + 0.4 * blades), scar.x * 0.7);
grass *= 1.0 - 0.5 * scar.y;
// Between real blades the ground is in their shade.
grass *= 1.0 - uBlades * 0.3 * smoothstep(0.25, 0.9, projectionMatrix[1][1] / away) * relief * (1.0 - 0.6 * worn);
// Looking down between the blades it is darker than along their tips.
grass *= mix(0.97, 0.86, steep);
float chalk = chalkAt(vPitch, px, worn);
// Paint sits on the tips and leaves the gaps green.
chalk *= mix(1.0, smoothstep(0.08, 0.34, blades), 0.3) * (1.0 - 0.8 * scar.x);
grass = mix(grass, uChalk * (0.74 + 0.5 * blades), clamp(chalk, 0.0, 1.0));
// Contact shade: woodwork sockets, the foot of the net, the inside of the goal.
vec2 g = vec2(abs(vPitch.x), vPitch.y);
float post = length(g - vec2(${f(GOAL.halfWidth + GOAL.postRadius)}, 0.0));
grass *= 1.0 - 0.5 * exp(-post * post * 60.0);
float pocket = smoothstep(0.0, 0.5, -g.y) * smoothstep(${f(-GOAL.depthBottom - 0.15)}, ${f(-GOAL.depthBottom + 0.3)}, g.y) * smoothstep(3.9, 3.5, g.x);
grass *= 1.0 - 0.22 * pocket;
float gloss = glossAt(vPitch, normalize(vec3(cameraPosition.x - vPitch.x, cameraPosition.y, cameraPosition.z - vPitch.y)), lay);
gloss *= mix(0.4, 1.0, smoothstep(2.0, 11.0, distance(cameraPosition.xz, vPitch))) * (0.35 + 1.3 * blades) * (1.0 + 0.5 * clumpAt(vPitch)) * relief * (1.0 - chalk) * uLamp;
// Damp blades swallow light where they stand and throw it back where they lie towards a lamp.
diffuseColor.rgb = grass * mix(0.62, 1.0, chalk) * (1.0 + 0.9 * gloss) + vec3(0.03, 0.058, 0.018) * gloss;`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
vec3 up = vec3((near.g - 0.5) * 2.1 + (wide.g - 0.5) * 1.3, 1.0, (near.b - 0.5) * 2.1 + (wide.b - 0.5) * 1.3);
normal = normalize((viewMatrix * vec4(mix(vec3(0.0, 1.0, 0.0), up, relief), 0.0)).xyz);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.56 - 0.16 * (blades - 0.5), 0.95, max(worn, chalk));')
      .replace('#include <lights_physical_fragment>', MATTE_GLSL);
  };
  return m;
}
