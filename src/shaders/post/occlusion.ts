import type { Matrix4, Vector4} from 'three';
import { Vector2, Vector3, WebGLRenderTarget, type RawShaderMaterial, type Texture, type WebGLRenderer } from 'three';
import { passMaterial, type FullScreen } from './fullscreen';
import { SPACE_GLSL } from './space';

/** Steps of the walk towards the lamp that looks for contacts, and its length in metres at arm's length from the lens. */
const WALK = 8, REACH = 0.34;

/**
 * Two kinds of darkness out of the depth buffer, at half the size. R: how much of the sky a point sees, with a radius that grows with distance,
 * so a boot in the grass and a stand under its roof both get their shade. G: whether something very near hides the key lamp: the shadow right
 * under a stud, a chin or the ball, which is thinner than a texel of the shadow map.
 */
const gather = (taps: number): string => /* glsl */ `
uniform vec2 uSize; uniform vec3 uKey; uniform float uTurn;
${SPACE_GLSL}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy) * 2, last = textureSize(tDepth, 0) - 1;
  float z = texelFetch(tDepth, min(at, last), 0).r;
  float d = metres(z);
  if (z >= 1.0 || d > 90.0) { outColor = vec4(1.0, 1.0, 0.0, 1.0); return; }
  vec2 px = 1.0 / vec2(textureSize(tDepth, 0)), uv = (vec2(at) + 0.5) * px;
  vec3 p = viewAt(uv, d);
  // The flatter side of every axis belongs to the surface, the other one may be somebody else's.
  float r = metres(texelFetch(tDepth, min(at + ivec2(1, 0), last), 0).r), l = metres(texelFetch(tDepth, max(at - ivec2(1, 0), ivec2(0)), 0).r);
  float t = metres(texelFetch(tDepth, min(at + ivec2(0, 1), last), 0).r), b = metres(texelFetch(tDepth, max(at - ivec2(0, 1), ivec2(0)), 0).r);
  vec3 dx = abs(r - d) < abs(d - l) ? viewAt(uv + vec2(px.x, 0.0), r) - p : p - viewAt(uv - vec2(px.x, 0.0), l);
  vec3 dy = abs(t - d) < abs(d - b) ? viewAt(uv + vec2(0.0, px.y), t) - p : p - viewAt(uv - vec2(0.0, px.y), b);
  vec3 n = normalize(cross(dx, dy));
  float noise = ign(gl_FragCoord.xy), turn = (noise + uTurn) * 6.28318;
  float radius = clamp(0.24 + d * 0.035, 0.3, 2.4);
  vec2 wide = min(radius / d / uRay.xy * 0.5, vec2(0.11, 0.11 * uRay.x / uRay.y));
  float dark = 0.0;
  for (int i = 0; i < ${taps}; i++) {
    float k = (float(i) + fract(noise * 7.0 + uTurn)) / ${taps}.0, a = float(i) * 2.39996 + turn;
    vec2 q = uv + vec2(cos(a), sin(a)) * wide * (0.06 + 0.94 * k * k);
    vec3 v = viewAt(q, metres(textureLod(tDepth, q, 0.0).r)) - p;
    float vv = dot(v, v), up = dot(v, n) / sqrt(vv + 1e-6);
    // What lies further than the radius does not count, or every outline would wear a halo.
    dark += max(up - 0.08, 0.0) * smoothstep(1.0, 0.25, vv / (radius * radius));
  }
  float open = clamp(1.0 - dark * 2.5 / ${taps}.0, 0.0, 1.0);

  vec3 to = normalize(uKey - p);
  float lit = 1.0, reach = ${REACH.toFixed(2)} * (0.6 + 0.05 * d), step1 = reach / ${WALK}.0;
  if (dot(to, n) > 0.02 && d < 45.0) {
    vec3 s = p + n * (0.004 + 0.0012 * d) + to * step1 * (0.35 + 0.65 * fract(noise * 13.0 + uTurn));
    for (int i = 0; i < ${WALK}; i++) {
      vec2 q = screenAt(s);
      float gap = -s.z - metres(textureLod(tDepth, q, 0.0).r);
      if (gap > 0.004 + 0.0012 * d && gap < 0.1 + 0.016 * d) { lit = float(i) / ${WALK}.0 * 0.55; break; }
      s += to * step1;
    }
  }
  outColor = vec4(open * open * (3.0 - 2.0 * open) * 0.4 + open * 0.6, lit, 0.0, 1.0);
}`;

/** Sixteen neighbours hold the whole pattern of the noise; those at another depth keep their darkness to themselves. */
const SMOOTH = /* glsl */ `
uniform sampler2D tRough; uniform vec2 uSize;
${SPACE_GLSL}
void main() {
  float d = metres(texture(tDepth, vUv).r), all = 0.0;
  vec2 sum = vec2(0.0);
  for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
    vec2 q = vUv + (vec2(x, y) + 0.5) / uSize;
    float w = max(0.0, 1.0 - abs(metres(texture(tDepth, q).r) - d) / (0.05 + 0.035 * d)) + 1e-3;
    sum += texture(tRough, q).rg * w; all += w;
  }
  outColor = vec4(sum / all, 0.0, 1.0);
}`;

/** Ambient occlusion and contact shadows. */
export class Occlusion {
  /** R = open sky, G = direct light, 1 = all of it. */
  readonly target = new WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly rough = new WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly gather: RawShaderMaterial;
  private readonly smooth: RawShaderMaterial;
  private readonly size = new Vector2(1, 1);
  private readonly key = new Vector3();

  constructor(taps: number, near: Vector2, ray: Vector4) {
    const shared = (): Record<string, { value: unknown }> => ({ tDepth: { value: null }, uNear: { value: near }, uRay: { value: ray }, uSize: { value: this.size } });
    this.gather = passMaterial('occlusion', { ...shared(), uKey: { value: this.key }, uTurn: { value: 0 } }, gather(taps));
    this.smooth = passMaterial('occlusion-smooth', { ...shared(), tRough: { value: this.rough.texture } }, SMOOTH);
  }

  setSize(width: number, height: number): void {
    const w = Math.max(1, width >> 1), h = Math.max(1, height >> 1);
    this.rough.setSize(w, h); this.target.setSize(w, h); this.size.set(w, h);
  }

  /** `turn` 0..1 changes with every picture: time adds up what one picture cannot pay. */
  render(renderer: WebGLRenderer, screen: FullScreen, depth: Texture, lamp: Vector3, view: Matrix4, turn: number): void {
    this.key.copy(lamp).applyMatrix4(view);
    this.gather.uniforms.tDepth!.value = this.smooth.uniforms.tDepth!.value = depth;
    this.gather.uniforms.uTurn!.value = turn;
    screen.draw(renderer, this.gather, this.rough);
    screen.draw(renderer, this.smooth, this.target);
  }

  dispose(): void { for (const x of [this.rough, this.target, this.gather, this.smooth]) x.dispose(); }
}
