import { DoubleSide, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, CustomBlending } from 'three';
import { HUSH_FRAGMENT, HUSH_VERTEX, hushUniform, quieten } from '../../shaders/hush';
import { FINISH, type Batch } from './Batch';
import type { VenueUniforms } from './materials';

/**
 * Cloth in the wind. Sheets are built flat with uv.x = share of the way from the pole (0..1), uv.y = share of the drop and
 * a finish that holds the size of the wave in metres; the vertex shader does the rest, so a flying flag costs nothing.
 */
export function windMaterial(uniforms: VenueUniforms): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0, side: DoubleSide });
  m.name = 'wind';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: uniforms.uTime, uHouse: uniforms.uHouse });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTint; attribute vec4 aLight; uniform float uTime; varying vec4 vTint; varying vec4 vBaked;')
      .replace('#include <beginnormal_vertex>', /* glsl */ `
float place = position.x * 0.37 + position.z * 0.61;
float gust = 0.7 + 0.3 * sin(uTime * 0.7 + place) * sin(uTime * 0.31 + place * 1.7);
float phase = uv.x * 7.5 - uTime * 6.2 * gust + uv.y * 1.1 + place * 4.0;
float reach = uv.x * aTint.w * gust;
vec3 objectNormal = normalize(normal + vec3(-normal.z, 0.0, normal.x) * cos(phase) * 1.5 * uv.x);`)
      .replace('#include <begin_vertex>', /* glsl */ `
vec3 transformed = position + normal * sin(phase) * reach;
transformed.y -= uv.x * uv.x * aTint.w * (1.7 - 0.8 * gust) + abs(sin(phase * 0.5)) * reach * 0.3;
vTint = aTint; vBaked = vec4(aLight.rgb * 8.0, aLight.a);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHouse; varying vec4 vTint; varying vec4 vBaked;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vTint.rgb * vBaked.a;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vTint.rgb * vBaked.rgb * uHouse;');
    quieten(s, 0.6);
  };
  return m;
}

/** Flag on a pole, in two bands; `dir` is the side it flies to along local x. */
export function flag(solid: Batch, wind: Batch, x: number, y: number, z: number, pole: number, width: number, height: number, colors: readonly [string, string], dir: 1 | -1): void {
  solid.paint('#c9d1d5', FINISH.metal);
  solid.tube([x, y, z], [x, y + pole, z], 0.045, 0.028, 6);
  colors.forEach((c, i) => {
    const top = y + pole - 0.05 - height * (i ? 0.55 : 0), low = y + pole - 0.05 - height * (i ? 1 : 0.55);
    wind.paint(c, 0.16 * width);
    wind.quad([x, low, z], [x + dir * width, low, z], [x + dir * width, top, z], [x, top, z], [0, i ? 1 : 0.55, 1, i ? 0.55 : 0], 12, 2);
  });
}

/** Colours of the two kinds of smoke puff. */
export interface Puff {
  x: number; y: number; z: number;
  width: number; height: number;
  color: string;
  /** 0..1 thickness of the smoke. */
  thick: number;
  /** 0 = steam lit by the ground, 1 = nothing but light. */
  glow: number;
}

/** Standing column of steam, smoke or glowing haze: one upright card that turns towards the camera. */
export function puff(air: Batch, p: Puff): void {
  air.paint(p.color, p.thick);
  const first = air.vertices;
  // The normal carries the corner of the card in metres; u keeps the glow next to the horizontal share.
  for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) air.vertex(p.x, p.y, p.z, (u - 0.5) * p.width, v * p.height, 0, u + 2 * Math.round(p.glow * 10), v);
  air.tri(first, first + 1, first + 2);
  air.tri(first, first + 2, first + 3);
}

/** Smoke, steam and glow rising from the shared noise. Premultiplied, so one draw holds both dark smoke and pure light. */
export function airMaterial(uniforms: VenueUniforms): ShaderMaterial {
  return new ShaderMaterial({
    name: 'air', transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    uniforms: { uNoise: uniforms.uNoise, uTime: uniforms.uTime, uHouse: uniforms.uHouse, uHush: hushUniform },
    vertexShader: /* glsl */ `
#include <common>
attribute vec4 aTint; varying vec4 vTint; varying vec2 vAt; varying float vGlow; varying float vSeed; uniform float uTime;
${HUSH_VERTEX}
void main() {
  vGlow = floor(uv.x * 0.5 + 0.01) / 10.0;
  vAt = vec2(uv.x - 2.0 * floor(uv.x * 0.5 + 0.01), uv.y);
  vTint = aTint; vSeed = position.x * 0.13 + position.z * 0.07;
  vec2 side = normalize(vec2(cameraPosition.z - position.z, position.x - cameraPosition.x));
  vec3 at = position + vec3(side.x, 0.0, side.y) * normal.x + vec3(0.0, normal.y, 0.0);
  // Everything leans the way the wind blows.
  at.x += uv.y * uv.y * normal.y * 0.16;
  vHush = quietAt(position) * 0.7;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
}`,
    fragmentShader: /* glsl */ `
#include <common>
uniform sampler2D uNoise; uniform float uTime, uHouse; varying vec4 vTint; varying vec2 vAt; varying float vGlow; varying float vSeed;
${HUSH_FRAGMENT}
void main() {
  float a = texture2D(uNoise, vec2(vAt.x * 0.32 + vSeed, vAt.y * 0.4 - uTime * 0.045)).r;
  float b = texture2D(uNoise, vec2(vAt.x * 0.8 - vSeed, vAt.y * 0.9 - uTime * 0.09)).g;
  float body = smoothstep(0.34, 0.78, a * 0.62 + b * 0.38 + 0.1);
  float edge = smoothstep(0.0, 0.32, vAt.x) * smoothstep(1.0, 0.68, vAt.x) * smoothstep(0.0, 0.12, vAt.y) * smoothstep(1.0, 0.35, vAt.y);
  float k = mix(body, 0.6 + 0.4 * body, vGlow) * edge * vTint.w;
  vec3 c = hushed(vTint.rgb * mix(1.0, 1.7 * uHouse, vGlow));
  gl_FragColor = vec4(c * k, k * (1.0 - vGlow));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}

/** Coal fire behind a grate: uv in metres over the mouth of the furnace, finish = height of the mouth. */
export function fireMaterial(uniforms: VenueUniforms): ShaderMaterial {
  return new ShaderMaterial({
    name: 'fire', uniforms: { uNoise: uniforms.uNoise, uTime: uniforms.uTime, uHouse: uniforms.uHouse, uHush: hushUniform },
    vertexShader: `#include <common>\nattribute vec4 aTint; varying vec2 vAt; varying float vTop;\n${HUSH_VERTEX}
void main() { vAt = uv; vTop = aTint.w; vHush = quietAt(position) * 0.55; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
#include <common>
uniform sampler2D uNoise; uniform float uTime, uHouse; varying vec2 vAt; varying float vTop;
${HUSH_FRAGMENT}
void main() {
  float h = vAt.y / vTop;
  float slow = texture2D(uNoise, vec2(vAt.x * 0.11, vAt.y * 0.06 - uTime * 0.16)).r;
  float fast = texture2D(uNoise, vec2(vAt.x * 0.31 + 0.3, vAt.y * 0.16 - uTime * 0.37)).g;
  float coal = texture2D(uNoise, vec2(vAt.x * 0.9, vAt.y * 0.9)).b;
  float flame = slow * 0.6 + fast * 0.55 - h * 0.55 + 0.16;
  float bed = smoothstep(0.34, 0.12, h) * (0.55 + 0.9 * coal);
  float heat = clamp(max(flame, bed) * (0.9 + 0.1 * sin(uTime * 2.7) * sin(uTime * 1.13)), 0.0, 1.2);
  vec3 c = mix(vec3(0.05, 0.006, 0.002), vec3(1.0, 0.13, 0.015), smoothstep(0.1, 0.5, heat));
  c = mix(c, vec3(1.9, 0.72, 0.13), smoothstep(0.45, 1.0, heat));
  gl_FragColor = vec4(hushed(c * 1.5 * uHouse), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}
