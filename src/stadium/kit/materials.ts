import { Color, DoubleSide, MeshStandardMaterial, ShaderMaterial, UniformsLib, UniformsUtils, type IUniform, type Texture } from 'three';
import { quieten, HUSH_FRAGMENT, HUSH_VERTEX, hushUniform } from '../../shaders/hush';
import { SURFACE, SURFACE_GLSL, surfaceUniform } from '../../shaders/surface';
import { LIGHT_RANGE } from './Batch';

/** Uniform objects shared by every material of a venue: change `.value` once and all of them follow. */
export interface VenueUniforms {
  [name: string]: IUniform;
  uNoise: IUniform<Texture>;
  /** Presentation clock, s. */
  uTime: IUniform<number>;
  /** Practical lights under the roofs, 0..1. */
  uHouse: IUniform<number>;
  /** Floodlights, 0..1: towers strike one after another. */
  uLamp: IUniform<number>;
  /** LED boards and screens, 0..1. */
  uLed: IUniform<number>;
}

/** Shared uniforms around the noise texture. */
export function venueUniforms(noise: Texture): VenueUniforms {
  return { uNoise: { value: noise }, uTime: { value: 0 }, uHouse: { value: 1 }, uLamp: { value: 1 }, uLed: { value: 1 } };
}

const VERTEX_PARS = /* glsl */ `#include <common>
attribute vec4 aTint; attribute vec4 aLight; varying vec4 vTint; varying vec4 vBaked; varying vec2 vSurface;`;
/** Wear is projected from the world, so neighbouring steps never repeat the same stain. */
const VERTEX_MAIN = /* glsl */ `#include <begin_vertex>
vTint = aTint; vBaked = vec4(aLight.rgb * ${LIGHT_RANGE.toFixed(1)}, aLight.a);
vSurface = abs(normal.y) > 0.7 ? position.xz : vec2(position.x + position.z, position.y);`;

/**
 * The baked light of this pixel. On a rail seen edge-on the samples lie outside the triangle and the numbers run far past the
 * ends of the metal: unclamped, one pixel burns white and the next one is black.
 */
const BAKED = `vec4 baked = clamp(vBaked, vec4(0.0), vec4(vec3(${LIGHT_RANGE.toFixed(1)}), 1.0));
// Light falls in pools: strong by its lamp and gone a few steps further, instead of a wash over the whole wall.
baked.rgb *= clamp(0.34 + 1.5 * max(baked.r, max(baked.g, baked.b)), 0.0, 1.9);`;

/**
 * Concrete, painted concrete, painted steel and bare metal in one material: colour and finish come per vertex, wear from
 * the shared noise, light from the practical lamps is baked per vertex. `relief` adds pits and joints, which only big screens can show.
 */
export function structureMaterial(uniforms: VenueUniforms, relief = true): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.name = 'structure';
  if (relief) m.defines = { ...m.defines, RELIEF: 1 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, { uSurface: surfaceUniform });
    s.vertexShader = s.vertexShader.replace('#include <common>', VERTEX_PARS).replace('#include <begin_vertex>', VERTEX_MAIN);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
uniform sampler2D uNoise; uniform float uHouse; varying vec4 vTint; varying vec4 vBaked; varying vec2 vSurface;
${SURFACE_GLSL}`)
      .replace('#include <color_fragment>', /* glsl */ `
${BAKED}
// Cast concrete with its pits and its boards, or rolled metal.
#ifdef RELIEF
vec4 rough01 = surfaceAt(vSurface / 2.6, vTint.w > 0.5 ? ${SURFACE.metal} : ${SURFACE.concrete});
#else
vec4 rough01 = vec4(0.0, 0.0, 0.0, 0.5);
#endif
float concrete = 1.0 - smoothstep(0.0, 0.5, vTint.w);
float bare = smoothstep(0.5, 1.0, vTint.w);
vec4 broad = texture2D(uNoise, vSurface * 0.041);
vec4 drip = texture2D(uNoise, vec2(vSurface.x * 0.29, vSurface.y * 0.021) + 0.37);
vec4 grain = texture2D(uNoise, vSurface * 0.53);
float wear = broad.r * 0.55 + drip.g * 0.45;
float wearDepth = mix(0.34, 1.0, concrete);
vec3 albedo = vTint.rgb * (1.0 + wearDepth * (1.5 * (wear - 0.5) + 0.5 * (grain.b - 0.5)));
// Paint flakes off where the noise peaks and shows the concrete behind it.
float flake = (1.0 - concrete) * (1.0 - bare) * smoothstep(0.7, 0.75, texture2D(uNoise, vSurface * 0.19).r * 0.55 + grain.r * 0.45);
albedo = mix(albedo, vec3(0.11, 0.115, 0.12) * (0.7 + 0.6 * grain.g), flake * 0.3);
albedo *= mix(1.0, 0.62 + 0.62 * rough01.w, mix(0.35, 1.0, concrete));
diffuseColor.rgb = albedo * baked.a;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(mix(0.5, 0.86, concrete), 0.34, bare) + 0.24 * (broad.g - 0.5) + 0.5 * rough01.z, 0.16, 1.0);')
      .replace('#include <normal_fragment_maps>', `#ifdef RELIEF
normal = carve(normal, -vViewPosition, vSurface / 2.6, rough01.xy * mix(0.4, 1.0, concrete));
#endif`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.55 * bare;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += albedo * baked.rgb * uHouse;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= baked.a; reflectedLight.directSpecular *= baked.a;');
    quieten(s, 0.6);
  };
  return m;
}

/** Texture of seat colours: one texel per seat, one line per row of the whole ground. */
export const MOSAIC = { width: 256, height: 128 } as const;

/**
 * Rows of plastic seats drawn on continuous strips. uv.x counts seats along the row; uv.y is 0..1 up the backrest,
 * above 1 its top edge and below 0 the pan. aTint.r is the row of the seat mosaic.
 */
export function seatMaterial(uniforms: VenueUniforms, mosaic: Texture): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0, side: DoubleSide });
  m.name = 'seats';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, { uMosaic: { value: mosaic } });
    s.vertexShader = s.vertexShader.replace('#include <common>', VERTEX_PARS)
      .replace('#include <begin_vertex>', VERTEX_MAIN.replace(/vSurface = .*;/s, 'vSurface = uv;'));
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
uniform sampler2D uNoise, uMosaic; uniform float uHouse; varying vec4 vTint; varying vec4 vBaked; varying vec2 vSurface;`)
      .replace('#include <color_fragment>', /* glsl */ `
${BAKED}
float seat = floor(vSurface.x);
float across = abs(vSurface.x - seat - 0.5) * 2.0;
float blur = fwidth(vSurface.x) * 2.0;
float shell = 1.0 - smoothstep(0.86 - blur, 0.9 + blur, across);
// Rounded shoulders, only where a seat is wide enough on screen to have a shape.
if (vSurface.y > 0.0 && blur < 0.5) {
  vec2 corner = max(vec2(across - 0.62, vSurface.y - 0.7) / vec2(0.28, 0.3), 0.0);
  if (dot(corner, corner) > 1.0) discard;
}
vec3 plastic = texture2D(uMosaic, vec2((seat + 0.5) / ${MOSAIC.width.toFixed(1)}, (vTint.r * 255.0 + 0.5) / ${MOSAIC.height.toFixed(1)})).rgb;
vec4 dirt = texture2D(uNoise, vec2(seat * 0.137, vTint.r * 7.0));
float shade = vSurface.y < 0.0 ? 0.55 + 0.35 * smoothstep(-1.0, -0.4, vSurface.y) * (1.0 - smoothstep(-0.4, 0.0, vSurface.y)) + 0.25 * smoothstep(-0.8, -1.0, vSurface.y)
  : 0.5 + 0.5 * smoothstep(0.0, 0.75, vSurface.y);
vec3 albedo = plastic * shade * (0.72 + 0.5 * dirt.a) * mix(0.16, 1.0, shell) * (1.0 - 0.22 * (1.0 - across));
diffuseColor.rgb = albedo * baked.a;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += albedo * baked.rgb * uHouse;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= baked.a * shell; reflectedLight.directSpecular *= baked.a * shell;');
    quieten(s, 0.85);
  };
  return m;
}

const GLOW_VERTEX = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute vec4 aTint; varying vec4 vTint; varying vec2 vPoint;
${HUSH_VERTEX}
void main() {
  vTint = aTint; vPoint = uv; vHush = quietAt(position);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

/** Brightest value of a glowing surface; aTint.w is a share of it. */
export const GLOW_RANGE = 16;

function glow(uniforms: VenueUniforms, name: string, main: string, share: number): ShaderMaterial {
  const m = new ShaderMaterial({
    name, fog: true,
    uniforms: UniformsUtils.merge([UniformsLib.fog]),
    vertexShader: GLOW_VERTEX,
    fragmentShader: /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uHouse, uLamp, uTime; varying vec4 vTint; varying vec2 vPoint;
${HUSH_FRAGMENT}
void main() {
  vec3 light;
  ${main}
  gl_FragColor = vec4(light, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 clear = gl_FragColor.rgb;
  #include <fog_fragment>
  // Lamps cut through haze much better than lit surfaces do.
  gl_FragColor.rgb = mix(gl_FragColor.rgb, clear, 0.6);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hushed(gl_FragColor.rgb), ${share.toFixed(2)});
}`,
  });
  Object.assign(m.uniforms, uniforms, { uHush: hushUniform });
  return m;
}

/** Practical lights: strips, windows, signs. aTint = colour and intensity / GLOW_RANGE. */
export function practicalMaterial(uniforms: VenueUniforms): ShaderMaterial {
  return glow(uniforms, 'practicals', `light = vTint.rgb * vTint.w * ${GLOW_RANGE.toFixed(1)} * uHouse;`, 0.7);
}

/** Floodlight lenses. aTint.r = when the lamp strikes (0..1), aTint.g = brightness; uv is centred on the lens. */
export function lampMaterial(uniforms: VenueUniforms, color: string): ShaderMaterial {
  const c = new Color(color);
  return glow(uniforms, 'lamps', /* glsl */ `
  float r = length(vPoint - 0.5) * 2.0;
  float strike = clamp((uLamp * 1.25 - vTint.r) / 0.25, 0.0, 1.0);
  // Metal halide lamps stutter while the arc settles.
  strike *= mix(step(0.35, fract(sin(floor(uTime * 24.0) + vTint.r * 917.0) * 43758.5)), 1.0, smoothstep(0.35, 0.8, strike));
  float lens = mix(0.16, 1.0, exp(-r * r * 3.2));
  light = vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)}) * (0.02 + strike * lens * vTint.g * ${GLOW_RANGE.toFixed(1)});`, 0);
}
