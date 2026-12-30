import { DoubleSide, PlaneGeometry, ShaderMaterial, type IUniform } from 'three';

/** One quad, -1..1 across, shared by every marker. */
export const markerQuad = (): PlaneGeometry => new PlaneGeometry(2, 2);

/** Tangent of the 18° lean shared by the logo and every graphic of the game. */
export const LEAN = 0.325;

const VERTEX = /* glsl */ `
varying vec2 vP;
void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** Distance helpers. All shapes are filled through `ink`, which is one pixel soft at any size. */
const COMMON = /* glsl */ `
varying vec2 vP;
const vec3 WHITE = vec3(1.0);
const vec3 LIME = vec3(0.516, 1.0, 0.0);
const vec3 DANGER = vec3(1.0, 0.044, 0.076);
const vec3 CARBON = vec3(0.0027, 0.0033, 0.004);
float ink(float d) { float aa = fwidth(d) * 0.75 + 1e-5; return 1.0 - smoothstep(-aa, aa, d); }
vec2 lean(vec2 p) { return vec2(p.x - p.y * ${LEAN}, p.y); }
float slab(vec2 p, vec2 h) { vec2 q = abs(p) - h; return max(q.x, q.y); }
/** Four angular corner brackets of a square of half size s, arm length a and thickness t. */
float brackets(vec2 p, float s, float a, float t) {
  vec2 q = abs(p);
  float frame = max(max(q.x, q.y) - s, (s - t) - max(q.x, q.y));
  return max(frame, (s - a) - min(q.x, q.y));
}
float seven(vec2 p, int n) {
  // Bits: top, top-right, bottom-right, bottom, bottom-left, top-left, middle.
  int m = n == 0 ? 63 : n == 1 ? 6 : n == 2 ? 91 : n == 3 ? 79 : n == 4 ? 102 : n == 5 ? 109 : n == 6 ? 125 : n == 7 ? 7 : n == 8 ? 127 : 111;
  float d = 1e3;
  vec2 h = vec2(0.36, 0.13), v = vec2(0.13, 0.36);
  if ((m & 1) != 0) d = min(d, slab(p - vec2(0.0, 0.8), h));
  if ((m & 2) != 0) d = min(d, slab(p - vec2(0.4, 0.42), v));
  if ((m & 4) != 0) d = min(d, slab(p - vec2(0.4, -0.42), v));
  if ((m & 8) != 0) d = min(d, slab(p - vec2(0.0, -0.8), h));
  if ((m & 16) != 0) d = min(d, slab(p - vec2(-0.4, -0.42), v));
  if ((m & 32) != 0) d = min(d, slab(p - vec2(-0.4, 0.42), v));
  if ((m & 64) != 0) d = min(d, slab(p, h));
  return d;
}`;

/** Unlit, untonemapped marker material. `body` must write `vec4 col` (straight alpha, linear colour). */
export function markerMaterial(uniforms: Record<string, IUniform>, declarations: string, body: string, depthTest: boolean): ShaderMaterial {
  return new ShaderMaterial({
    uniforms, vertexShader: VERTEX, side: DoubleSide, transparent: true, depthWrite: false, depthTest, toneMapped: false, fog: false,
    fragmentShader: `${COMMON}\n${declarations}\nvoid main() {\n vec4 col = vec4(0.0);\n${body}\n if (col.a < 0.003) discard;\n gl_FragColor = col;\n}`,
  });
}
