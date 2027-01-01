import type { PerspectiveCamera, Vector4 } from 'three';

/**
 * From a depth buffer back to metres. `uNear` = near, far; `uRay` = what a point of the screen is worth at one metre: scale (xy) and the
 * offset of an off-centre (jittered) lens (zw).
 */
export const SPACE_GLSL = /* glsl */ `
uniform highp sampler2D tDepth; uniform vec2 uNear; uniform vec4 uRay;
float metres(float z) { return uNear.x * uNear.y / (uNear.y - z * (uNear.y - uNear.x)); }
vec3 viewAt(vec2 uv, float away) { return vec3(((uv * 2.0 - 1.0) * uRay.xy + uRay.zw) * away, -away); }
vec2 screenAt(vec3 p) { return ((p.xy / -p.z - uRay.zw) / uRay.xy) * 0.5 + 0.5; }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

/** Fill `uRay` from the projection that drew the picture. */
export function rayOf(camera: PerspectiveCamera, out: Vector4): Vector4 {
  const e = camera.projectionMatrix.elements;
  return out.set(1 / e[0]!, 1 / e[5]!, e[8]! / e[0]!, e[9]! / e[5]!);
}
