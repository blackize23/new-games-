/**
 * The hush before a shot, as every material sees it: one uniform that `src/lighting/hush.ts` moves, and the two snippets
 * that turn it into a darker and greyer background in which the lamps still burn. Goalmouth, ball and footballers never include them.
 */
import type { IUniform, WebGLProgramParametersWithUniforms } from 'three';

/** 1 = everybody holds their breath, 0 = the usual show, below 0 = the roar after the outcome. Shared by all materials. */
export const hushUniform: IUniform<number> = { value: 0 };

/** `quietAt` for vertex shaders: how much of the hush reaches a point of the ground, in world metres. */
export const HUSH_VERTEX = /* glsl */ `
uniform float uHush; varying float vHush;
/** All of it behind the goal frame, a good half at the sides, and little far away behind the kicker: thousands are holding their breath there, and they have to be felt. */
float quietAt(vec3 at) {
  return uHush * mix(mix(1.0, 0.6, smoothstep(7.0, 16.0, abs(at.x))), 0.28, smoothstep(10.0, 45.0, at.z));
}`;

/** `hushed` for fragment shaders: grey first, then everything, and the lights a little more; a fire stays a fire. */
export const HUSH_FRAGMENT = /* glsl */ `
varying float vHush;
vec3 hushed(vec3 c) {
  // On a rail seen edge-on the samples of a pixel read the varying far outside its triangle: without the clamp those pixels burn.
  float heard = clamp(vHush, -1.0, 1.0), quiet = max(heard, 0.0), l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(c, l * vec3(0.88, 0.98, 1.14), 0.2 * quiet);
  return c * (1.0 - 0.4 * quiet) / (1.0 + 0.55 * quiet * l) * (1.0 + 0.6 * max(-heard, 0.0));
}`;

/** Make a standard material take part in the hush. Call it from `onBeforeCompile`; `share` 0..1 = how much of it. */
export function quieten(shader: WebGLProgramParametersWithUniforms, share: number): void {
  shader.uniforms.uHush = hushUniform;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${HUSH_VERTEX}`)
    .replace('#include <fog_vertex>', `#include <fog_vertex>\nvHush = quietAt((modelMatrix * vec4(transformed, 1.0)).xyz) * ${share.toFixed(3)};`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${HUSH_FRAGMENT}`)
    // After the fog: haze over a quiet stand is quiet too.
    .replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb = hushed(gl_FragColor.rgb);');
}
