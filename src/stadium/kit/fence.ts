import { DoubleSide, MeshStandardMaterial } from 'three';
import { quieten } from '../../shaders/hush';
import type { VenueUniforms } from './materials';

/**
 * Chain-link mesh on plain sheets: uv in metres, wires drawn with their true coverage, so from afar the fence turns into
 * an even veil instead of flickering. The finish channel of the tint sets the mesh size in decimetres.
 */
export function fenceMaterial(uniforms: VenueUniforms): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: '#aeb9c2', roughness: 0.5, metalness: 0.2, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true });
  m.name = 'fence';
  m.onBeforeCompile = (s) => {
    s.uniforms.uHouse = uniforms.uHouse;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTint; attribute vec4 aLight; varying vec4 vTint; varying vec4 vBaked; varying vec2 vWeave;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = aTint; vBaked = vec4(aLight.rgb * 8.0, aLight.a); vWeave = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uHouse; varying vec4 vTint; varying vec4 vBaked; varying vec2 vWeave;
float wire(float x, float w) { float aa = fwidth(x) + 1e-5; float d = abs(fract(x) - 0.5); return clamp((w - d) / aa + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / aa + step(aa, 2.0 * w)); }`)
      .replace('#include <color_fragment>', /* glsl */ `
vec2 weave = vec2(vWeave.x + vWeave.y, vWeave.x - vWeave.y) / max(vTint.w, 0.05);
float a = max(wire(weave.x, 0.045), wire(weave.y, 0.045));
diffuseColor.rgb = vTint.rgb * vBaked.a;
diffuseColor.a = a * 0.62;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vTint.rgb * vBaked.rgb * uHouse;');
    quieten(s, 0.6);
  };
  return m;
}
