import type { Vector2, Vector4} from 'three';
import { HalfFloatType, Matrix4, WebGLRenderTarget, type PerspectiveCamera, type RawShaderMaterial, type Texture, type WebGLRenderer } from 'three';
import { passMaterial, type FullScreen } from './fullscreen';
import { SPACE_GLSL } from './space';
import { STILL } from './velocity';

/** Height under which a point belongs to the lawn, m. */
const LAWN = 0.05;

/**
 * What the damp grass mirrors: from every point of the lawn a ray goes to the other side of it and the picture itself says what it meets. The
 * blades tilt the ray up and down much more than sideways, so a lamp becomes a tall soft streak, as on a real pitch after the sprinklers.
 */
const trace = (steps: number): string => /* glsl */ `
uniform sampler2D tScene, tVelocity; uniform mat4 uWorld; uniform mat4 uTurnView; uniform float uTurn;
${SPACE_GLSL}
void main() {
  float z = texture(tDepth, vUv).r, d = metres(z);
  outColor = vec4(0.0);
  vec3 p = viewAt(vUv, d), w = (uWorld * vec4(p, 1.0)).xyz;
  if (z >= 1.0 || w.y > ${LAWN} || d > 60.0) return;
  vec3 eye = normalize(w - uWorld[3].xyz);
  float noise = ign(gl_FragCoord.xy + uTurn * 61.0), other = ign(gl_FragCoord.yx + uTurn * 37.0 + 11.0);
  vec3 n = normalize(vec3((other - 0.5) * 0.05, 1.0, 0.0) + vec3(eye.x, 0.0, eye.z) * (noise - 0.5) * 0.34);
  vec3 ray = reflect(eye, n);
  ray.y = max(ray.y, 0.02);
  vec3 go = mat3(uTurnView) * ray;
  float reach = 0.25 + 0.35 * other, past = 0.0;
  for (int i = 0; i < ${steps}; i++) {
    vec3 s = p + go * reach;
    if (s.z > -0.1) return;
    vec2 q = screenAt(s);
    if (q.x < 0.0 || q.x > 1.0 || q.y > 1.0) return;
    float gap = -s.z - metres(textureLod(tDepth, q, 0.0).r);
    if (gap > 0.0 && gap < (reach - past) * 1.4 + 0.4) {
      // Bodies and ball stand in the grass, not on a mirror: their pale ghost under a white boot made them float.
      if (textureLod(tVelocity, q, 0.0).r < ${(STILL / 2).toFixed(1)}) return;
      vec3 c = min(textureLod(tScene, q, 0.0).rgb, vec3(6.0));
      // Blades scatter what is dim; what reaches the eye are the lamps, the boards and what stands right there.
      c *= 0.07 + 0.93 * smoothstep(3.4, 6.0, max(c.r, max(c.g, c.b)));
      vec2 rim = smoothstep(vec2(0.0), vec2(0.08), q) * smoothstep(vec2(1.0), vec2(0.92), q);
      float grazing = 1.0 - max(-eye.y, 0.0);
      // Fresnel of water (F0 = 2 %), with the share of the lawn that is a wet blade turned to the light.
      float mirror = (0.02 + 0.98 * pow(max(grazing, 0.0), 5.0)) * smoothstep(60.0, 30.0, d);
      outColor = vec4(c, 1.0) * mirror * rim.x * rim.y;
      return;
    }
    past = reach;
    reach *= ${Math.pow(70 / 0.4, 1 / steps).toFixed(3)};
  }
}`;

/** Reflections on the lawn, at half the size. Premultiplied by how much of them is seen. */
export class Reflection {
  readonly target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  private readonly material: RawShaderMaterial;

  constructor(steps: number, near: Vector2, ray: Vector4) {
    this.material = passMaterial('reflection', {
      tDepth: { value: null }, tScene: { value: null }, tVelocity: { value: null }, uNear: { value: near }, uRay: { value: ray },
      uWorld: { value: new Matrix4() }, uTurnView: { value: new Matrix4() }, uTurn: { value: 0 },
    }, trace(steps));
  }

  setSize(width: number, height: number): void { this.target.setSize(Math.max(1, width >> 1), Math.max(1, height >> 1)); }

  render(renderer: WebGLRenderer, screen: FullScreen, scene: Texture, velocity: Texture, depth: Texture, camera: PerspectiveCamera, turn: number): void {
    const u = this.material.uniforms;
    u.tScene!.value = scene;
    u.tVelocity!.value = velocity;
    u.tDepth!.value = depth;
    (u.uWorld!.value as Matrix4).copy(camera.matrixWorld);
    (u.uTurnView!.value as Matrix4).copy(camera.matrixWorldInverse);
    u.uTurn!.value = turn;
    screen.draw(renderer, this.material, this.target);
  }

  dispose(): void { this.target.dispose(); this.material.dispose(); }
}
