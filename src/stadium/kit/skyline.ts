import { BackSide, Color, CylinderGeometry, DoubleSide, Mesh, ShaderMaterial, type IUniform } from 'three';
import type { Batch, P3 } from './Batch';
import { random } from './random';
import type { VenueUniforms } from './materials';

/** Light of the world outside the ground. */
export interface SkylineTheme {
  /** Unlit side of a building, the glow it drowns in near the street, and the colours of its windows. */
  body: string; haze: string; warm: string; cold: string;
  /** Smog above the roofs. */
  glow: string;
  /** Height over which the haze thins out, m. */
  hazeHeight: number;
}

/**
 * Distant buildings: a dark mass that dissolves in the city glow, with procedural lit windows. aTint = density of lit
 * windows, share of cold ones, seed, haze by distance. uv = metres on the wall.
 */
export function skylineMaterial(uniforms: VenueUniforms, t: SkylineTheme): ShaderMaterial {
  const own: Record<string, IUniform> = {
    uBody: { value: new Color(t.body) }, uHaze: { value: new Color(t.haze) }, uWarm: { value: new Color(t.warm) }, uCold: { value: new Color(t.cold) },
    uHazeHeight: { value: t.hazeHeight }, uNoise: uniforms.uNoise,
  };
  return new ShaderMaterial({
    name: 'skyline', side: DoubleSide, uniforms: own,
    vertexShader: /* glsl */ `
attribute vec4 aTint; varying vec4 vTint; varying vec2 vWall; varying vec3 vN; varying float vY;
void main() {
  vTint = aTint; vWall = uv; vN = normal; vY = position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: /* glsl */ `
#include <common>
uniform sampler2D uNoise; uniform vec3 uBody, uHaze, uWarm, uCold; uniform float uHazeHeight;
varying vec4 vTint; varying vec2 vWall; varying vec3 vN; varying float vY;
void main() {
  float side = 0.75 + 0.35 * vN.x + 0.2 * vN.y;
  vec3 c = uBody * side * (0.8 + 0.4 * texture2D(uNoise, vWall * 0.02 + vTint.b).r);
  if (vTint.r > 0.0 && abs(vN.y) < 0.5) {
    vec2 grid = vWall / vec2(1.45, 2.7);
    vec2 cell = floor(grid), q = fract(grid);
    vec2 px = fwidth(grid);
    vec4 dice = texture2D(uNoise, (cell + 0.5) / 256.0 + vTint.b * 0.71);
    // Whole floors tend to be on or off together.
    float floorOn = texture2D(uNoise, vec2(vTint.b, (cell.y + 0.5) / 256.0)).a;
    float lit = step(1.0 - vTint.r * (0.5 + floorOn), dice.a);
    vec2 aa = clamp(px, 0.02, 0.5);
    float pane = smoothstep(0.16 - aa.x, 0.16 + aa.x, q.x) * smoothstep(0.84 + aa.x, 0.84 - aa.x, q.x)
      * smoothstep(0.24 - aa.y, 0.24 + aa.y, q.y) * smoothstep(0.78 + aa.y, 0.78 - aa.y, q.y);
    vec3 lamp = mix(uWarm, uCold, step(1.0 - vTint.g, fract(dice.a * 7.31))) * (0.12 + 0.6 * fract(dice.a * 13.7));
    // Far away the windows melt into an even glimmer instead of sparkling.
    float melt = smoothstep(0.55, 1.1, max(px.x, px.y));
    c += mix(lamp * lit * pane, mix(uWarm, uCold, vTint.g) * vTint.r * 0.18, melt);
  }
  float haze = clamp(exp(-max(vY, 0.0) / uHazeHeight) * 0.85 + vTint.a, 0.0, 1.0);
  gl_FragColor = vec4(mix(c, uHaze, haze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}

/** Smog lit from below that closes the horizon all around the ground, so no camera ever finds an empty edge. */
export function createHorizon(uniforms: VenueUniforms, t: SkylineTheme): Mesh<CylinderGeometry, ShaderMaterial> {
  const height = 140;
  const geometry = new CylinderGeometry(172, 172, height, 48, 1, true).translate(0, height / 2 - 4, 50);
  const material = new ShaderMaterial({
    name: 'horizon', side: BackSide, transparent: true, depthWrite: false,
    uniforms: { uGlow: { value: new Color(t.glow) }, uNoise: uniforms.uNoise, uTime: uniforms.uTime },
    vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
#include <common>
uniform vec3 uGlow; uniform sampler2D uNoise; uniform float uTime; varying vec2 vAt;
void main() {
  float cloud = texture2D(uNoise, vec2(vAt.x * 5.0 + uTime * 0.0012, vAt.y * 0.75)).r * 0.6 + texture2D(uNoise, vec2(vAt.x * 13.0 - uTime * 0.002, vAt.y * 1.9)).g * 0.4;
  // Interpolation may pass the edge by a hair, and a power of a negative number is no number: one such pixel spoils the whole light of the ground.
  float rise = pow(max(1.0 - vAt.y, 0.0), 2.6);
  float a = clamp(rise * (0.45 + 1.1 * cloud), 0.0, 1.0) * smoothstep(1.0, 0.8, vAt.y);
  // Hot spots over the brighter districts.
  float district = 0.65 + 0.7 * texture2D(uNoise, vec2(vAt.x * 1.0 + 0.17, 0.4)).g;
  gl_FragColor = vec4(uGlow * district * (0.6 + 0.8 * rise), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'horizon';
  mesh.renderOrder = -1;
  return mesh;
}

/** A block with a stepped crown and roof clutter. */
export function tower(b: Batch, at: P3, w: number, h: number, d: number, yaw: number, density: number, cold: number, haze: number, seed: number): void {
  const rnd = random(Math.round(seed * 1000) + 1);
  const first = b.vertices;
  b.at(at[0], at[1], at[2], yaw);
  b.paint('#000000');
  const steps = h > 30 ? 2 : 1;
  let y = 0, ww = w, dd = d;
  for (let i = 0; i < steps; i++) {
    const hh = steps === 1 ? h : i === 0 ? h * 0.72 : h * 0.28;
    b.box(0, y + hh / 2, 0, ww, hh, dd, 'xXzZY');
    y += hh; ww *= 0.68; dd *= 0.7;
  }
  const facades = b.vertices;
  if (rnd() < 0.7) b.box((rnd() - 0.5) * ww * 0.6, y + 1, 0, 2.6, 2.4, 2.6, 'xXzZY');
  if (rnd() < 0.5) b.tube([(rnd() - 0.5) * ww * 0.7, y, 0], [(rnd() - 0.5) * ww * 0.7, y + 4 + rnd() * 6, 0], 0.12, 0.05, 3);
  b.stampRange(first, facades, density, cold, seed % 1, haze);
  b.stampRange(facades, b.vertices, 0, 0, seed % 1, haze);
}

/** Unlit shape: everything added by `draw` becomes silhouette. */
export function silhouette(b: Batch, haze: number, draw: () => void): void {
  const first = b.vertices;
  b.paint('#000000');
  draw();
  b.stampRange(first, b.vertices, 0, 0, 0.3, haze);
}
