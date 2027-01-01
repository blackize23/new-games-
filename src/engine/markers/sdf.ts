import { DoubleSide, PlaneGeometry, ShaderMaterial, Vector4, type Camera, type IUniform, type Mesh, type WebGLRenderer } from 'three';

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
/** Size of one device pixel in the units of p. */
float pixel(vec2 p) { return 0.5 * (length(dFdx(p)) + length(dFdy(p))); }
/** Paints the inside of distance d over c (straight alpha); unit is pixel(p), so shapes with jumps in d stay clean. */
void put(inout vec4 c, float d, vec3 tone, float k, float unit) {
  float f = (1.0 - smoothstep(-0.7 * unit, 0.7 * unit, d)) * k;
  float a = f + c.a * (1.0 - f);
  c = vec4(mix(c.rgb, tone, f / max(1e-4, a)), a);
}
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
    fragmentShader: `${COMMON}\n${declarations}\nvoid main() {\n vec4 col = vec4(0.0);\n${body}\n if (col.a < 0.003) discard;\n gl_FragColor = col;\n#include <colorspace_fragment>\n}`,
  });
}

/**
 * Keeps `uniform` at the device pixels per CSS pixel of the target being drawn, so strokes have a minimum size on every screen.
 * `before` runs just before each draw with the camera and the width of the picture in CSS pixels.
 */
export function trackPixelRatio(object: Mesh, uniform: IUniform<number>, before?: (camera: Camera, width: number) => void): void {
  const view = new Vector4();
  let height = 0;
  object.onBeforeRender = (gl: WebGLRenderer, _scene: unknown, camera: Camera): void => {
    gl.getCurrentViewport(view);
    // Reading the window can force a layout: only when the target changes size.
    if (view.w !== height) { height = view.w; uniform.value = height / Math.max(1, window.innerHeight); }
    before?.(camera, view.z / uniform.value);
  };
}
