import { HalfFloatType, Vector2, WebGLRenderTarget, type RawShaderMaterial, type Texture, type Vector4, type WebGLRenderer } from 'three';
import { passMaterial, type FullScreen } from './fullscreen';

/**
 * Circle of confusion, 0..1, from the depth buffer. uLens = near, far, focus distance, range over which focus is lost;
 * negative depth differences (foreground) lose it at the same pace.
 */
export const COC_GLSL = /* glsl */ `
uniform sampler2D tDepth; uniform vec4 uLens;
float viewDepth(vec2 uv) { float z = texture(tDepth, uv).r; return uLens.x * uLens.y / (uLens.y - z * (uLens.y - uLens.x)); }
float confusion(float depth) { return smoothstep(0.12, 1.0, abs(depth - uLens.z) / uLens.w); }`;

const GATHER = /* glsl */ `
uniform sampler2D tScene; uniform vec2 uRadius;
${COC_GLSL}
void main() {
  float depth = viewDepth(vUv), coc = confusion(depth);
  vec3 sum = min(texture(tScene, vUv).rgb, vec3(14.0));
  float total = 1.0, spread = coc;
  float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  for (int i = 1; i <= 26; i++) {
    float r = sqrt(float(i) / 26.0), a = float(i) * 2.39996 + turn * 0.35;
    vec2 at = vUv + vec2(cos(a), sin(a)) * r * uRadius;
    float d = viewDepth(at), c = confusion(d);
    // Something behind the point cannot spill over it further than the point's own blur.
    if (d > depth + 0.1) c = min(c, coc * 1.6);
    float w = smoothstep(r - 0.18, r + 0.06, c);
    sum += min(texture(tScene, at).rgb, vec3(14.0)) * w;
    total += w;
    if (d < depth - 0.1) spread = max(spread, c * w);
  }
  outColor = vec4(sum / total, spread);
}`;

/** Lens blur of cinematic shots: one half-resolution disc gather, only drawn while a shot asks for it. */
export class DepthOfField {
  readonly target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  private readonly material: RawShaderMaterial;

  /** `lens` = near, far, focus distance, range; shared with the composite. */
  constructor(lens: Vector4) {
    this.material = passMaterial('dof', {
      tScene: { value: null as Texture | null }, tDepth: { value: null as Texture | null }, uLens: { value: lens }, uRadius: { value: new Vector2() },
    }, GATHER);
  }

  setSize(width: number, height: number): void { this.target.setSize(Math.max(1, width >> 1), Math.max(1, height >> 1)); }

  /** `amount` scales the largest disc, 1 = 1.9 % of the picture height. */
  render(renderer: WebGLRenderer, screen: FullScreen, scene: Texture, depth: Texture, amount: number): void {
    const u = this.material.uniforms;
    u.tScene!.value = scene;
    u.tDepth!.value = depth;
    const { width, height } = this.target;
    (u.uRadius!.value as Vector2).set((0.019 * amount * height) / width, 0.019 * amount);
    screen.draw(renderer, this.material, this.target);
  }

  dispose(): void { this.target.dispose(); this.material.dispose(); }
}
