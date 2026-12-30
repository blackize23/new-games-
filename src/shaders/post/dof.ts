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

/** Samples of the disc. Every pixel turns and slides them its own way; the fill pass averages nine neighbours. */
const TAPS = 18;

const GATHER = /* glsl */ `
uniform sampler2D tScene; uniform vec2 uRadius;
${COC_GLSL}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  float depth = viewDepth(vUv), coc = confusion(depth);
  vec3 sum = min(texture(tScene, vUv).rgb, vec3(14.0));
  float total = 1.0, spread = coc;
  // Any block of 3 x 3 pixels holds nine evenly spread turns, which is what the fill pass needs to erase the pattern.
  float turn = 6.2832 * ign(gl_FragCoord.xy), slide = ign(gl_FragCoord.yx + 37.0);
  for (int i = 0; i < ${TAPS}; i++) {
    float r = sqrt((float(i) + slide) / ${TAPS}.0), a = float(i) * 2.39996 + turn;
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

const FILL = /* glsl */ `
uniform sampler2D tGather;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), last = textureSize(tGather, 0) - 1;
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec4 s = texelFetch(tGather, clamp(at + ivec2(x, y), ivec2(0), last), 0);
    // Sharp neighbours stay out of the blur.
    float w = s.a + 0.002;
    sum += s * w;
    total += w;
  }
  outColor = sum / total;
}`;

/** Lens blur of cinematic shots: a half-resolution disc gather and a small fill, only drawn while a shot asks for it. */
export class DepthOfField {
  /** The blurred picture; alpha is how much of it a pixel wants. */
  readonly target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  private readonly rough = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  private readonly gather: RawShaderMaterial;
  private readonly fill: RawShaderMaterial;

  /** `lens` = near, far, focus distance, range; shared with the composite. */
  constructor(lens: Vector4) {
    this.gather = passMaterial('dof-gather', {
      tScene: { value: null as Texture | null }, tDepth: { value: null as Texture | null }, uLens: { value: lens }, uRadius: { value: new Vector2() },
    }, GATHER);
    this.fill = passMaterial('dof-fill', { tGather: { value: this.rough.texture } }, FILL);
  }

  setSize(width: number, height: number): void {
    for (const t of [this.rough, this.target]) t.setSize(Math.max(1, width >> 1), Math.max(1, height >> 1));
  }

  /** `amount` scales the largest disc, 1 = 1.9 % of the picture height. */
  render(renderer: WebGLRenderer, screen: FullScreen, scene: Texture, depth: Texture, amount: number): void {
    const u = this.gather.uniforms;
    u.tScene!.value = scene;
    u.tDepth!.value = depth;
    const { width, height } = this.target;
    (u.uRadius!.value as Vector2).set((0.019 * amount * height) / width, 0.019 * amount);
    screen.draw(renderer, this.gather, this.rough);
    screen.draw(renderer, this.fill, this.target);
  }

  dispose(): void { for (const x of [this.rough, this.target, this.gather, this.fill]) x.dispose(); }
}
