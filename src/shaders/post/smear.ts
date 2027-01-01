import type { Vector2} from 'three';
import { HalfFloatType, LinearFilter, Matrix4, WebGLRenderTarget, type RawShaderMaterial, type Texture, type WebGLRenderer } from 'three';
import { passMaterial, type FullScreen } from './fullscreen';
import { STILL } from './velocity';

/** Pixels of the scene under one tile. */
const TILE = 16;

/** The fastest movement of a tile and of those around it: how far, and in which direction, a point may be smeared (RG), and whether a body did it (B). */
const FASTEST = /* glsl */ `
uniform sampler2D tVelocity; uniform highp sampler2D tDepth; uniform mat4 uBack; uniform vec2 uJitter, uScene;
void main() {
  vec2 best = vec2(0.0); float top = -1.0, body = 0.0;
  // Five by five points over two tiles: a boot is never thinner than the distance between them for long.
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 q = clamp(vUv + vec2(x, y) * ${(TILE * 0.5).toFixed(1)} / uScene, vec2(0.0), vec2(1.0));
    vec2 v = texture(tVelocity, q).rg;
    float own = 1.0;
    if (v.x > ${(STILL / 2).toFixed(1)}) {
      vec2 uv = q - uJitter / uScene;
      vec4 was = uBack * vec4(uv * 2.0 - 1.0, texture(tDepth, q).r * 2.0 - 1.0, 1.0);
      v = uv - (was.xy / was.w * 0.5 + 0.5);
      own = 0.0;
    }
    float l = dot(v * uScene, v * uScene);
    if (l > top) { top = l; best = v; body = own; }
  }
  outColor = vec4(best, body, 1.0);
}`;

/** Directions of the motion blur; the blur itself is part of the composite. */
export class Smear {
  readonly target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
  private readonly material: RawShaderMaterial;

  constructor(private readonly scene: Vector2, jitter: Vector2) {
    this.material = passMaterial('smear', { tVelocity: { value: null }, tDepth: { value: null }, uBack: { value: new Matrix4() }, uJitter: { value: jitter }, uScene: { value: scene } }, FASTEST);
  }

  setSize(width: number, height: number): void { this.scene.set(width, height); this.target.setSize(Math.ceil(width / TILE), Math.ceil(height / TILE)); }

  render(renderer: WebGLRenderer, screen: FullScreen, velocity: Texture, depth: Texture, back: Matrix4): void {
    const u = this.material.uniforms;
    u.tVelocity!.value = velocity; u.tDepth!.value = depth;
    (u.uBack!.value as Matrix4).copy(back);
    screen.draw(renderer, this.material, this.target);
  }

  dispose(): void { this.target.dispose(); this.material.dispose(); }
}
