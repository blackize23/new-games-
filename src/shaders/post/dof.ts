import { HalfFloatType, Vector2, WebGLRenderTarget, type RawShaderMaterial, type Texture, type Vector4, type WebGLRenderer } from 'three';
import { passMaterial, type FullScreen } from './fullscreen';

/**
 * Circle of confusion, 0..1, from the depth buffer. uLens = near, far, focus distance, range over which focus is lost;
 * negative depth differences (foreground) lose it at the same pace. `defocus` = how much of a pixel is taken from the blurred
 * picture: a disc smaller than a pixel and a half shows nothing, so up to there a point counts as sharp.
 */
export const COC_GLSL = /* glsl */ `
uniform sampler2D tDepth; uniform vec4 uLens;
float viewDepth(vec2 uv) { float z = texture(tDepth, uv).r; return uLens.x * uLens.y / (uLens.y - z * (uLens.y - uLens.x)); }
float confusion(float depth) { return smoothstep(0.12, 1.0, abs(depth - uLens.z) / uLens.w); }
float defocus(float coc) { return smoothstep(0.1, 0.32, coc); }`;

/** Samples of the disc. Every pixel turns and slides them its own way; the fill pass averages nine neighbours. */
const TAPS = 18;

/**
 * Two layers in one target. Everything behind the focus is blurred from points that are out of focus themselves, also under a
 * sharp body: the colour that belongs behind its edge, so the edge can be cut later at full resolution. Whatever floats out of
 * focus in front of the lens covers the rest by the share of its disc, which is the alpha.
 */
const GATHER = /* glsl */ `
uniform sampler2D tScene; uniform vec2 uRadius;
${COC_GLSL}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  float depth = viewDepth(vUv), coc = confusion(depth), soft = defocus(coc);
  const float ALL = ${TAPS}.0 + 1.0;
  vec3 own = min(texture(tScene, vUv).rgb, vec3(14.0));
  // A sharp point only speaks for itself when nothing blurred is within reach.
  vec4 behind = vec4(own, 1.0) * mix(0.004, 1.0, soft), front = vec4(0.0);
  if (depth < uLens.z) front = vec4(own, 1.0) * soft / max(coc * coc, 1.0 / ALL);
  // Any block of 3 x 3 pixels holds nine evenly spread turns, which is what the fill pass needs to erase the pattern.
  float turn = 6.2832 * ign(gl_FragCoord.xy), slide = ign(gl_FragCoord.yx + 37.0);
  for (int i = 0; i < ${TAPS}; i++) {
    float r = sqrt((float(i) + slide) / ${TAPS}.0), a = float(i) * 2.39996 + turn;
    vec2 at = vUv + vec2(cos(a), sin(a)) * r * uRadius;
    float d = viewDepth(at), c = confusion(d), w = defocus(c);
    // Something behind a point that is a little soft cannot spill over it further than the point's own blur.
    if (d > depth + 0.1 && soft > 0.0) c = min(c, coc * 1.6);
    w *= smoothstep(r - 0.18, r + 0.06, c);
    vec4 light = vec4(min(texture(tScene, at).rgb, vec3(14.0)), 1.0) * w;
    if (d < uLens.z) front += light / max(c * c, 1.0 / ALL);
    if (d >= uLens.z || depth < uLens.z) behind += light;
  }
  float cover = min(front.a / ALL, 1.0);
  // Over a sharp point the layer in front keeps its own colour; over a blurred one it is already mixed with what it covers.
  outColor = vec4(mix(behind.rgb / behind.a, front.rgb / max(front.a, 1e-4), mix(smoothstep(0.0, 0.2, cover), cover, soft)), cover);
}`;

const FILL = /* glsl */ `
uniform sampler2D tGather;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), last = textureSize(tGather, 0) - 1;
  vec4 sum = vec4(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) sum += texelFetch(tGather, clamp(at + ivec2(x, y), ivec2(0), last), 0);
  outColor = sum / 9.0;
}`;

/** Lens blur of cinematic shots: a half-resolution disc gather and a small fill, only drawn while a shot asks for it. */
export class DepthOfField {
  /** The blurred picture; alpha is how much of a pixel something out of focus in front of the lens covers. */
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
