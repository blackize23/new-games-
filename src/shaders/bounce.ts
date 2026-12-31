/**
 * The floodlit penalty area as a lamp: warm light that rises from the grass, models the faces and chests that look at it
 * and dies with distance and height. It is what keeps a stand made of people while the ground holds its breath.
 */
import { Color, type IUniform, type WebGLProgramParametersWithUniforms } from 'three';

/** Linear colour and strength of the bounce, moved by the light rig. Shared by all materials. */
export const bounceUniform: IUniform<Color> = { value: new Color(0, 0, 0) };

/**
 * Direction to the lit grass in view space times what is left of its light, and the share that wraps around: all the thinking
 * happens per vertex, a pixel pays for one dot product.
 */
const VERTEX = /* glsl */ `
varying vec4 vBounce;
vec4 bounceAt(vec3 at) {
  vec3 to = vec3(at.x * 0.3, -3.0, 4.0) - at;
  float left = smoothstep(64.0, 16.0, length(to.xz)) * exp(-max(at.y, 0.0) * 0.12);
  return vec4(mat3(viewMatrix) * normalize(to), 0.2) * left;
}`;

/** Make a standard material catch the light of the pitch. Call it from `onBeforeCompile`; its geometry must be in world space. */
export function catchBounce(shader: WebGLProgramParametersWithUniforms): void {
  shader.uniforms.uBounce = bounceUniform;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX}`)
    .replace('#include <fog_vertex>', '#include <fog_vertex>\nvBounce = bounceAt(transformed);');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uBounce; varying vec4 vBounce;')
    // Wrapped, so that cheeks and shoulders roll off instead of ending in a line.
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * uBounce * max(dot(normal, vBounce.xyz) + vBounce.w, 0.0);`);
}
