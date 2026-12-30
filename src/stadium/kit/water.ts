import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector4 } from 'three';
import { HUSH_FRAGMENT, HUSH_VERTEX, hushUniform } from '../../shaders/hush';
import type { VenueUniforms } from './materials';

/** Lights mirrored at most by a sheet of water. */
const MAX_LIGHTS = 14;

/** A harbour basin: its rectangle, level, colours and the lamps that shimmer on it. */
export interface WaterSpec {
  x: number; z: number; width: number; depth: number; level: number;
  deep: string; sky: string;
  /** Position and strength of each mirrored lamp. */
  lights: { x: number; y: number; z: number; color: string; power: number }[];
}

/** Night water: ripples from the shared noise, sky at grazing angles and long broken streaks under every lamp. */
export function createWater(uniforms: VenueUniforms, w: WaterSpec): Mesh<PlaneGeometry, ShaderMaterial> {
  const at = Array.from({ length: MAX_LIGHTS }, (_, i) => { const l = w.lights[i]; return l ? new Vector4(l.x, l.y - w.level, l.z, l.power) : new Vector4(); });
  const tint = Array.from({ length: MAX_LIGHTS }, (_, i) => new Color(w.lights[i]?.color ?? '#000000'));
  const material = new ShaderMaterial({
    name: 'water',
    uniforms: {
      uNoise: uniforms.uNoise, uTime: uniforms.uTime, uDeep: { value: new Color(w.deep) }, uSky: { value: new Color(w.sky) }, uAt: { value: at }, uTint: { value: tint }, uHush: hushUniform,
    },
    vertexShader: `#include <common>\nvarying vec3 vP;\n${HUSH_VERTEX}\nvoid main() { vP = position; vHush = quietAt(vec3(position.x, 0.0, -20.0)) * 0.55; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
#include <common>
uniform sampler2D uNoise; uniform float uTime; uniform vec3 uDeep, uSky; uniform vec4 uAt[${MAX_LIGHTS}]; uniform vec3 uTint[${MAX_LIGHTS}];
varying vec3 vP;
${HUSH_FRAGMENT}
void main() {
  vec2 p = vP.xz;
  float a = texture2D(uNoise, p * vec2(0.021, 0.045) + vec2(uTime * 0.006, uTime * 0.011)).r;
  float b = texture2D(uNoise, p * vec2(0.09, 0.21) - vec2(uTime * 0.013, uTime * 0.021)).b;
  float fine = texture2D(uNoise, p * vec2(0.31, 0.83) + vec2(uTime * 0.05, -uTime * 0.037)).g;
  float ripple = a * 0.35 + b * 0.35 + fine * 0.3 - 0.5;
  vec2 eye = p - cameraPosition.xz;
  float reach = length(eye);
  float height = cameraPosition.y - vP.y;
  float grazing = pow(1.0 - height / length(vec2(reach, height)), 3.0);
  vec3 c = mix(uDeep, uSky, clamp(grazing * (0.75 + 1.1 * ripple), 0.0, 1.0));
  vec2 dir = eye / reach;
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (uAt[i].w <= 0.0) continue;
    vec2 to = uAt[i].xz - cameraPosition.xz;
    float d = length(to);
    to /= d;
    // Angle between this ray and the lamp, bent by the ripples: the streak is narrow sideways and long downwards.
    float side = (dir.x * to.y - dir.y * to.x + ripple * 0.035) * d;
    float width = 0.7 + 0.03 * reach;
    // Mirror image: where the reflected lamp would sit on the water.
    float mirror = d * height / (height + uAt[i].y);
    // Rough water drags the image out, mostly towards the lamp.
    float along = (reach - mirror) / (reach > mirror ? (d - mirror) * 0.75 + 2.0 : mirror * 0.5 + 3.0);
    float streak = exp(-side * side / (width * width)) * exp(-along * along) * step(0.0, dot(dir, to)) * step(reach, d + 4.0);
    c += uTint[i] * uAt[i].w * streak * smoothstep(-0.12, 0.2, ripple);
  }
  gl_FragColor = vec4(hushed(c), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const geometry = new PlaneGeometry(w.width, w.depth).rotateX(-Math.PI / 2).translate(w.x, w.level, w.z);
  const mesh = new Mesh(geometry, material);
  mesh.name = 'water';
  return mesh;
}
