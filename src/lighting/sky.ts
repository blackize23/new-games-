import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { NOISE_GLSL } from '../shaders/noise';
import type { LightPreset } from './presets';

/** Night above the stadium: gradient, lit clouds and a few stars. One draw, painted only where nothing covers it. */
export class Sky {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly uniforms;

  constructor({ sky }: LightPreset) {
    this.uniforms = {
      uZenith: { value: new Color(sky.zenith) }, uMiddle: { value: new Color(sky.middle) }, uHorizon: { value: new Color(sky.horizon) },
      uClouds: { value: new Color(sky.clouds) }, uCover: { value: sky.cover }, uStars: { value: sky.stars }, uTime: { value: 0 }, uGlow: { value: 1 },
    };
    const material = new ShaderMaterial({
      name: 'sky', side: BackSide, depthWrite: false, uniforms: this.uniforms,
      vertexShader: /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  // Centred on the camera and pinned to the far plane: it is behind everything, whatever its size.
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = vec4(p.xy, p.w * 0.99999, p.w);
}`,
      fragmentShader: /* glsl */ `
uniform vec3 uZenith, uMiddle, uHorizon, uClouds; uniform float uCover, uStars, uTime, uGlow; varying vec3 vDir;
${NOISE_GLSL}
void main() {
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0);
  vec3 c = mix(uHorizon * uGlow, uMiddle, smoothstep(0.0, 0.26, up));
  c = mix(c, uZenith, smoothstep(0.16, 0.8, up));
  // Clouds on a flat ceiling, lit from below by the city and by the ground itself.
  vec2 at = d.xz / (up + 0.16) * 0.9 + vec2(uTime * 0.006, uTime * 0.002);
  float body = fbm(at * 1.3), detail = fbm(at * 3.7 + body * 1.5);
  float cloud = smoothstep(1.0 - uCover, 1.25 - uCover * 0.55, body * 0.72 + detail * 0.4);
  float lit = 0.35 + 0.9 * detail * exp(-up * 1.9);
  c = mix(c, uClouds * lit * (0.35 + 0.65 * uGlow), cloud * (0.75 - 0.35 * up) * smoothstep(-0.02, 0.1, d.y));
  vec2 grid = d.xz / (0.35 + up) * 90.0, cell = floor(grid);
  float dice = hash21(cell);
  if (dice > 0.985) {
    float r = length(fract(grid) - 0.5);
    c += vec3(0.8, 0.88, 1.0) * uStars * smoothstep(0.32, 0.0, r) * (dice - 0.985) * 40.0 * (1.0 - cloud) * smoothstep(0.12, 0.45, up);
  }
  gl_FragColor = vec4(c, 1.0);
}`,
    });
    this.mesh = new Mesh(new SphereGeometry(1, 24, 14), material);
    this.mesh.name = 'sky';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    // After every solid, before anything transparent: hidden sky costs nothing.
    this.mesh.renderOrder = 2;
  }

  /** `glow` = light the stadium sends to the clouds, 0..1. */
  update(time: number, glow: number): void { this.uniforms.uTime.value = time; this.uniforms.uGlow.value = 0.45 + 0.55 * glow; }

  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
