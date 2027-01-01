import {
  AdditiveBlending, HalfFloatType, LinearFilter, Vector2, WebGLRenderTarget, type RawShaderMaterial, type Texture, type WebGLRenderer,
} from 'three';
import { passMaterial, type FullScreen } from './fullscreen';

/** Levels of the chain: 1/4, 1/8, 1/16 and 1/32 of the picture. */
const LEVELS = 4;
/** Light under this is a lit surface and never glows; above it, it is a lamp, an LED or a glint. */
const THRESHOLD = 1.35, KNEE = 0.5;

/** Exact 4×4 box in four bilinear fetches. Each one is weighted by its brightness, so a lone hot pixel cannot flicker. */
const PREFILTER = /* glsl */ `
uniform sampler2D tMap; uniform vec2 uTexel;
vec4 part(vec2 o) {
  vec3 c = min(texture(tMap, vUv + o * uTexel).rgb, vec3(24.0));
  float peak = max(c.r, max(c.g, c.b));
  float soft = clamp(peak - ${(THRESHOLD - KNEE).toFixed(3)}, 0.0, ${(2 * KNEE).toFixed(3)});
  float over = max(soft * soft / ${(4 * KNEE).toFixed(3)}, peak - ${THRESHOLD.toFixed(3)});
  c *= over / max(peak, 1e-4);
  return vec4(c, 1.0) / (1.0 + max(c.r, max(c.g, c.b)));
}
void main() {
  vec4 s = part(vec2(-1.0, -1.0)) + part(vec2(1.0, -1.0)) + part(vec2(-1.0, 1.0)) + part(vec2(1.0, 1.0));
  outColor = vec4(s.rgb / s.a, 1.0);
}`;

const DOWN = /* glsl */ `
uniform sampler2D tMap; uniform vec2 uTexel;
void main() {
  vec3 c = texture(tMap, vUv).rgb * 4.0;
  c += texture(tMap, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture(tMap, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  c += texture(tMap, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture(tMap, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  outColor = vec4(c / 8.0, 1.0);
}`;

const UP = /* glsl */ `
uniform sampler2D tMap; uniform vec2 uTexel; uniform float uGain;
void main() {
  vec3 c = texture(tMap, vUv + uTexel * vec2(-2.0, 0.0)).rgb + texture(tMap, vUv + uTexel * vec2(2.0, 0.0)).rgb;
  c += texture(tMap, vUv + uTexel * vec2(0.0, -2.0)).rgb + texture(tMap, vUv + uTexel * vec2(0.0, 2.0)).rgb;
  c += 2.0 * (texture(tMap, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture(tMap, vUv + uTexel * vec2(1.0, 1.0)).rgb);
  c += 2.0 * (texture(tMap, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture(tMap, vUv + uTexel * vec2(1.0, -1.0)).rgb);
  outColor = vec4(c * uGain / 12.0, 1.0);
}`;

/** Glow of lamps, LEDs and glints: seven small passes over a chain that starts at a quarter of the resolution. */
export class Bloom {
  private readonly chain: WebGLRenderTarget[] = [];
  private readonly prefilter: RawShaderMaterial;
  private readonly down: RawShaderMaterial;
  private readonly up: RawShaderMaterial;

  constructor() {
    const uniforms = () => ({ tMap: { value: null as Texture | null }, uTexel: { value: new Vector2() } });
    this.prefilter = passMaterial('bloom-prefilter', uniforms(), PREFILTER);
    this.down = passMaterial('bloom-down', uniforms(), DOWN);
    this.up = passMaterial('bloom-up', { ...uniforms(), uGain: { value: 1.15 } }, UP, AdditiveBlending);
    for (let i = 0; i < LEVELS; i++) {
      this.chain.push(new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter }));
    }
  }

  /** Result of the last {@link render}. */
  get texture(): Texture { return this.chain[0]!.texture; }

  setSize(width: number, height: number): void {
    this.chain.forEach((t, i) => t.setSize(Math.max(1, Math.round(width / (4 << i))), Math.max(1, Math.round(height / (4 << i)))));
  }

  render(renderer: WebGLRenderer, screen: FullScreen, source: WebGLRenderTarget): void {
    const { chain } = this;
    this.pass(renderer, screen, this.prefilter, source, chain[0]!);
    for (let i = 1; i < LEVELS; i++) this.pass(renderer, screen, this.down, chain[i - 1]!, chain[i]!);
    for (let i = LEVELS - 1; i > 0; i--) this.pass(renderer, screen, this.up, chain[i]!, chain[i - 1]!);
  }

  dispose(): void {
    for (const t of this.chain) t.dispose();
    this.prefilter.dispose(); this.down.dispose(); this.up.dispose();
  }

  private pass(renderer: WebGLRenderer, screen: FullScreen, material: RawShaderMaterial, from: WebGLRenderTarget, to: WebGLRenderTarget): void {
    material.uniforms.tMap!.value = from.texture;
    (material.uniforms.uTexel!.value as Vector2).set(1 / from.width, 1 / from.height);
    screen.draw(renderer, material, to);
  }
}
