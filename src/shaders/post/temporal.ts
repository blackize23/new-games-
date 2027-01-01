import { HalfFloatType, Matrix4, Vector2, WebGLRenderTarget, type RawShaderMaterial, type Texture, type WebGLRenderer } from 'three';
import { passMaterial, type FullScreen } from './fullscreen';
import { STILL } from './velocity';

/** Share of a new picture in the accumulated one while nothing moves. */
const FRESH = 0.09;

/**
 * Every picture is drawn through a lens shifted by a part of a pixel; here they add up to one with more pixels than any of them. What was
 * there before is looked up where it was (motion vectors for bodies, depth for the rest) and only believed as far as the neighbours of today allow.
 */
const RESOLVE = /* glsl */ `
uniform sampler2D tNow, tVelocity, tBefore; uniform highp sampler2D tDepth; uniform vec2 uScene, uFull, uJitter; uniform mat4 uBack; uniform float uCut;
vec3 tint(vec3 c) { return vec3(0.25 * c.r + 0.5 * c.g + 0.25 * c.b, 0.5 * (c.r - c.b), 0.5 * c.g - 0.25 * (c.r + c.b)); }
vec3 untint(vec3 c) { float t = c.x - c.z; return vec3(t + c.y, c.x + c.z, t - c.y); }
// Accumulate after a soft shoulder, or one lamp outweighs all its neighbours and edges crawl.
vec3 squash(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 stretch(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-3); }
/** Catmull-Rom in five fetches: the past stays sharp however often it is moved. */
vec3 past(vec2 uv) {
  vec2 at = uv * uFull, mid = floor(at - 0.5) + 0.5, f = at - mid;
  vec2 a = f * (-0.5 + f * (1.0 - 0.5 * f)), b = 1.0 + f * f * (-2.5 + 1.5 * f), c = f * (0.5 + f * (2.0 - 1.5 * f)), d = f * f * (-0.5 + 0.5 * f);
  vec2 bc = b + c, p0 = (mid - 1.0) / uFull, p1 = (mid + c / bc) / uFull, p2 = (mid + 2.0) / uFull;
  vec4 s = vec4(texture(tBefore, vec2(p1.x, p0.y)).rgb, 1.0) * bc.x * a.y + vec4(texture(tBefore, vec2(p0.x, p1.y)).rgb, 1.0) * a.x * bc.y
    + vec4(texture(tBefore, p1).rgb, 1.0) * bc.x * bc.y + vec4(texture(tBefore, vec2(p2.x, p1.y)).rgb, 1.0) * d.x * bc.y + vec4(texture(tBefore, vec2(p1.x, p2.y)).rgb, 1.0) * bc.x * d.y;
  return max(s.rgb / s.a, vec3(0.0));
}
void main() {
  vec2 at = vUv * uScene + uJitter;
  ivec2 mid = ivec2(floor(at)), last = ivec2(uScene) - 1;
  vec3 sum = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), lo = vec3(1e3), hi = vec3(-1e3);
  float all = 0.0, best = 0.0, near = 2.0;
  ivec2 front = mid;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 q = clamp(mid + ivec2(x, y), ivec2(0), last);
    vec3 c = tint(squash(max(texelFetch(tNow, q, 0).rgb, vec3(0.0))));
    vec2 off = vec2(mid + ivec2(x, y)) + 0.5 - at;
    float w = exp(-2.6 * dot(off, off));
    sum += c * w; all += w; best = max(best, w);
    m1 += c; m2 += c * c; lo = min(lo, c); hi = max(hi, c);
    float z = texelFetch(tDepth, q, 0).r;
    if (z < near) { near = z; front = q; }
  }
  vec3 now = sum / all;
  // The nearest of the nine decides how this point has moved: the edge of a body travels with the body.
  vec2 v = texelFetch(tVelocity, front, 0).rg;
  float body = 1.0;
  if (v.x > ${(STILL / 2).toFixed(1)}) {
    body = -1.0;
    vec2 uv = (vec2(front) + 0.5 - uJitter) / uScene;
    vec4 was = uBack * vec4(uv * 2.0 - 1.0, near * 2.0 - 1.0, 1.0);
    v = uv - (was.xy / was.w * 0.5 + 0.5);
  }
  vec2 from = vUv - v;
  if (uCut > 0.5 || from.x < 0.0 || from.y < 0.0 || from.x > 1.0 || from.y > 1.0) { outColor = vec4(stretch(untint(now)), body); return; }
  vec3 old = tint(squash(past(from)));
  m1 /= 9.0;
  float speed = length(v * uFull);
  vec3 spread = sqrt(max(m2 / 9.0 - m1 * m1, vec3(0.0))) * mix(1.35, 0.9, smoothstep(0.5, 12.0, speed));
  vec3 low = max(lo, m1 - spread), high = min(hi, m1 + spread), centre = 0.5 * (low + high), half01 = 0.5 * (high - low) + 1e-4;
  vec3 gone = (old - centre) / half01;
  float out01 = max(abs(gone.x), max(abs(gone.y), abs(gone.z)));
  if (out01 > 1.0) old = centre + (old - centre) / out01;
  // Alpha remembers for how many pictures this point has been seen, and its sign who was there. What a body leaves behind starts again:
  // the grass that a goalkeeper uncovers must not keep his shape for ten pictures.
  float was = texelFetch(tBefore, clamp(ivec2(from * uFull), ivec2(0), ivec2(uFull) - 1), 0).a, age = min(abs(was), 32.0);
  if (was * body < 0.0 && out01 > 1.0) { age = 0.0; now = mix(now, m1, 0.4); }
  // A picture counts as much as its nearest sample is close to this point.
  float share = ${FRESH} * mix(0.35, 1.6, best);
  share = mix(share, 0.24, smoothstep(2.0, 40.0, speed));
  share = max(share, 1.0 / (age + 1.0));
  outColor = vec4(stretch(clamp(untint(mix(old, now, share)), 0.0, 0.998)), body * (age + 1.0));
}`;

/** Halton points (2, 3): sixteen places inside a pixel, evenly spread in any order. */
const halton = (i: number, base: number): number => { let f = 1, r = 0; for (let n = i; n > 0; n = Math.floor(n / base)) { f /= base; r += f * (n % base); } return r; };
const PLACES = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5] as const);

/** Antialiasing and upsampling over time. */
export class Temporal {
  /** Shift of the lens for this picture, in pixels of the scene. */
  readonly jitter = new Vector2();
  private readonly pair: [WebGLRenderTarget, WebGLRenderTarget];
  private readonly material: RawShaderMaterial;
  private readonly scene = new Vector2(1, 1);
  private readonly full = new Vector2(1, 1);
  private turn = 0;
  private empty = true;

  constructor() {
    const target = (): WebGLRenderTarget => new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
    this.pair = [target(), target()];
    this.material = passMaterial('temporal', {
      tNow: { value: null }, tVelocity: { value: null }, tBefore: { value: null }, tDepth: { value: null },
      uScene: { value: this.scene }, uFull: { value: this.full }, uJitter: { value: this.jitter }, uBack: { value: new Matrix4() }, uCut: { value: 1 },
    }, RESOLVE);
  }

  /** The finished picture. */
  get target(): WebGLRenderTarget { return this.pair[this.turn & 1]!; }

  setSize(width: number, height: number, sceneWidth: number, sceneHeight: number): void {
    this.scene.set(sceneWidth, sceneHeight);
    if (width === this.full.x && height === this.full.y) return;
    this.full.set(width, height);
    for (const t of this.pair) t.setSize(width, height);
    this.empty = true;
  }

  /** Move on to the next picture. */
  next(): Vector2 { this.turn++; const [x, y] = PLACES[this.turn % PLACES.length]!; return this.jitter.set(x, y); }

  /** `back` takes a point of this picture (NDC, without jitter) to the one before. `cut`: the past shows something else. */
  render(renderer: WebGLRenderer, screen: FullScreen, now: Texture, velocity: Texture, depth: Texture, back: Matrix4, cut: boolean): void {
    const u = this.material.uniforms;
    u.tNow!.value = now; u.tVelocity!.value = velocity; u.tDepth!.value = depth;
    u.tBefore!.value = this.pair[(this.turn + 1) & 1]!.texture;
    (u.uBack!.value as Matrix4).copy(back);
    u.uCut!.value = cut || this.empty ? 1 : 0;
    this.empty = false;
    screen.draw(renderer, this.material, this.target);
  }

  dispose(): void { for (const t of this.pair) t.dispose(); this.material.dispose(); }
}
