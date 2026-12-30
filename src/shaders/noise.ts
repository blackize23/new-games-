/** Value noise without textures and without `sin`, stable on every GPU. Shared by sky, haze and beams. */
export const NOISE_GLSL = /* glsl */ `
float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
/** Three turned octaves, 0..1. */
float fbm(vec2 p) {
  const mat2 TURN = mat2(1.6, 1.2, -1.2, 1.6);
  float v = 0.55 * vnoise(p); p = TURN * p + 7.3;
  v += 0.29 * vnoise(p); p = TURN * p + 3.1;
  return v + 0.16 * vnoise(p);
}`;
