import type { Color, Vector4} from 'three';
import { HalfFloatType, Matrix4, Vector2, Vector3, WebGLRenderTarget, type PerspectiveCamera, type RawShaderMaterial, type Texture, type WebGLRenderer } from 'three';
import { sceneAir } from '../air';
import { passMaterial, type FullScreen } from './fullscreen';
import { SPACE_GLSL } from './space';

/**
 * The drawn scene meets what only the whole picture knows: the shade of corners and contacts, the reflections on the lawn and the air between the
 * lens and every point. The air is worked out, not painted: the haze lies low and thins out with height, and every tower lights the droplets
 * along the line of sight by the inverse square of its distance, which has an exact sum (the two arc tangents).
 */
const SHADE = /* glsl */ `
uniform sampler2D tScene, tShade, tMirror; uniform vec2 uHalf; uniform mat4 uWorld; uniform vec4 uLamps[4]; uniform vec3 uGlow, uHaze, uAir;
${SPACE_GLSL}
void main() {
  vec3 c = texture(tScene, vUv).rgb;
  // A value that is no number would stay in the history of the next pass and grow.
  if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
  float z = texture(tDepth, vUv).r, d = metres(z);
  vec3 p = viewAt(vUv, d);
  if (z < 1.0) {
    // The four nearest points of the half-size pass, but only those at this depth.
    vec2 at = vUv * uHalf - 0.5, f = fract(at);
    vec2 base = (floor(at) + 0.5) / uHalf, px = 1.0 / uHalf;
    vec4 w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
    vec4 deep = vec4(metres(texture(tDepth, base).r), metres(texture(tDepth, base + vec2(px.x, 0.0)).r), metres(texture(tDepth, base + vec2(0.0, px.y)).r), metres(texture(tDepth, base + px).r));
    w = w * max(vec4(0.0), 1.0 - abs(deep - d) / (0.04 + 0.03 * d)) + 1e-4;
    w /= dot(w, vec4(1.0));
    vec2 s = texture(tShade, base).rg * w.x + texture(tShade, base + vec2(px.x, 0.0)).rg * w.y + texture(tShade, base + vec2(0.0, px.y)).rg * w.z + texture(tShade, base + px).rg * w.w;
    // Light that bounces about in a corner keeps its colour: bright things lose less than dark ones (Jimenez 2016).
    vec3 tone = clamp(c * 0.8, 0.0, 0.85);
    vec3 ao = max(vec3(s.r), ((2.0404 * tone - 0.3324) * s.r - (4.7951 * tone - 0.6417)) * s.r * s.r + (2.7552 * tone + 0.6903) * s.r);
    // Lamps shine through: darkness is for surfaces.
    float surface = smoothstep(2.6, 1.3, max(c.r, max(c.g, c.b)));
    c *= mix(vec3(1.0), ao * mix(0.42, 1.0, s.g), surface);
#ifdef MIRROR
    // Rough blades blur upwards much more than sideways. Twelve points, weighted so that one lucky ray does not become a crumb of light.
    vec4 m = vec4(0.0, 0.0, 0.0, 1e-3);
    if ((uWorld * vec4(p, 1.0)).y < 0.1) for (int i = 0; i < 12; i++) {
      float k = (float(i) + ign(gl_FragCoord.xy)) / 12.0 - 0.5;
      vec3 r = texture(tMirror, vUv + px * vec2(2.5 * sin(float(i) * 2.4), 18.0 * k)).rgb;
      m += vec4(r, 1.0) / (1.0 + 14.0 * max(r.r, max(r.g, r.b)));
    }
    c += m.rgb / m.a * uAir.z;
#endif
  }
  // The air up to this point; beyond the last stand the sky has its own.
  vec3 eye = uWorld[3].xyz, ray = mat3(uWorld) * p;
  float far = length(ray), way = min(far, 150.0);
  ray /= far;
  float low = max(eye.y, 0.0) / uAir.y, slope = ray.y / uAir.y;
  float thick = uAir.x * exp(-low) * (abs(slope * way) < 1e-3 ? way : (1.0 - exp(-clamp(slope * way, -20.0, 20.0))) / slope);
  float veil = 1.0 - exp(-thick);
  c = mix(c, uHaze, veil * (z < 1.0 ? 1.0 : 0.25));
  float glow = 0.0;
  for (int i = 0; i < 4; i++) {
    vec3 to = uLamps[i].xyz - eye;
    float along = dot(to, ray), off = sqrt(max(dot(to, to) - along * along, 1.2));
    // Droplets send light forwards: a lamp glows in the face of whoever looks at it.
    float ahead = along / max(length(to), 1e-3), phase = 0.35 + 0.65 * pow(max(ahead, 0.0), 6.0);
    glow += uLamps[i].w * phase * (atan((way - along) / off) + atan(along / off)) / off;
  }
  c += uGlow * glow;
  outColor = vec4(c, 1.0);
}`;

/** Corners, contacts, reflections and air over the drawn scene. */
export class Shade {
  readonly target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  private readonly material: RawShaderMaterial;
  private readonly half = new Vector2(1, 1);

  constructor(near: Vector2, ray: Vector4, mirror: boolean) {
    this.material = passMaterial('shade', {
      tScene: { value: null }, tShade: { value: null }, tMirror: { value: null }, tDepth: { value: null }, uNear: { value: near }, uRay: { value: ray }, uHalf: { value: this.half },
      uWorld: { value: new Matrix4() }, uLamps: { value: sceneAir.lamps }, uGlow: { value: sceneAir.glow as Color }, uHaze: { value: sceneAir.haze as Color }, uAir: { value: new Vector3() },
    }, SHADE);
    if (mirror) this.material.defines = { MIRROR: 1 };
  }

  setSize(width: number, height: number): void { this.target.setSize(width, height); this.half.set(Math.max(1, width >> 1), Math.max(1, height >> 1)); }

  render(renderer: WebGLRenderer, screen: FullScreen, scene: Texture, depth: Texture, shade: Texture, mirror: Texture | null, camera: PerspectiveCamera): void {
    const u = this.material.uniforms;
    u.tScene!.value = scene; u.tDepth!.value = depth; u.tShade!.value = shade; u.tMirror!.value = mirror;
    (u.uWorld!.value as Matrix4).copy(camera.matrixWorld);
    (u.uAir!.value as Vector3).set(sceneAir.density, sceneAir.height, sceneAir.damp);
    screen.draw(renderer, this.material, this.target);
  }

  dispose(): void { this.target.dispose(); this.material.dispose(); }
}
