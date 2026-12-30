import {
  Color, GLSL3, HalfFloatType, Mesh, OrthographicCamera, PlaneGeometry, RawShaderMaterial, Scene, Vector2, WebGLRenderTarget,
  type PerspectiveCamera, type WebGLRenderer,
} from 'three';
import type { QualitySettings } from '../../core/contracts';
import type { PostParams, PostPipeline } from '../../engine/viewContracts';

const VERTEX = /* glsl */ `
in vec3 position; in vec2 uv; out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 outColor;
uniform sampler2D tScene; uniform vec2 uFocus; uniform vec3 uFlashColor;
uniform float uExposure, uSaturation, uContrast, uVignette, uChroma, uRadial, uGrain, uFlash, uTension, uTime;
vec3 filmic(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float noise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453); }
void main() {
  vec2 d = vUv - uFocus;
  vec3 c = vec3(0.0);
  if (uRadial > 0.001) { for (int i = 0; i < 8; i++) c += texture(tScene, vUv - d * uRadial * float(i) / 8.0).rgb; c /= 8.0; }
  else c = vec3(texture(tScene, vUv + d * uChroma).r, texture(tScene, vUv).g, texture(tScene, vUv - d * uChroma).b);
  c = filmic(c * uExposure);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSaturation * (1.0 - 0.22 * uTension));
  c = mix(c, c * vec3(0.86, 0.97, 1.12), uTension * 0.6);
  c = (c - 0.5) * uContrast + 0.5;
  float r = length((vUv - 0.5) * vec2(1.05, 1.0));
  c *= 1.0 - (uVignette + 0.25 * uTension) * smoothstep(0.32, 0.86, r);
  c = mix(c, uFlashColor, uFlash);
  c = mix(12.92 * c, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  outColor = vec4(c + (noise(gl_FragCoord.xy) - 0.5) * (uGrain + 1.0 / 255.0), 1.0);
}`;

/** Placeholder pipeline (agent 06 replaces this folder): multisampled HDR target and one grading pass. */
class GradePipeline implements PostPipeline {
  readonly params: PostParams = {
    exposure: 1, saturation: 1.08, contrast: 1.04, vignette: 0.35, bloom: 0.5, chroma: 0, radialBlur: 0, focusX: 0.5, focusY: 0.5,
    dofAmount: 0, dofDistance: 10, dofRange: 5, grain: 0.012, flash: 0, flashColor: '#ffffff', tension: 0,
  };
  private target: WebGLRenderTarget;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: RawShaderMaterial;
  private readonly quad: Mesh<PlaneGeometry, RawShaderMaterial>;
  private readonly flash = new Color();

  constructor(private readonly renderer: WebGLRenderer, quality: QualitySettings) {
    this.target = this.createTarget(2, 2, quality.msaa);
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, depthTest: false, depthWrite: false,
      uniforms: {
        tScene: { value: this.target.texture }, uFocus: { value: new Vector2(0.5, 0.5) }, uFlashColor: { value: this.flash },
        uExposure: { value: 1 }, uSaturation: { value: 1 }, uContrast: { value: 1 }, uVignette: { value: 0 }, uChroma: { value: 0 },
        uRadial: { value: 0 }, uGrain: { value: 0 }, uFlash: { value: 0 }, uTension: { value: 0 }, uTime: { value: 0 },
      },
    });
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  setSize(width: number, height: number): void { this.target.setSize(width, height); }

  setQuality(q: QualitySettings): void {
    if (q.msaa === this.target.samples) return;
    const { width, height } = this.target;
    this.target.dispose();
    this.target = this.createTarget(width, height, q.msaa);
    this.material.uniforms.tScene!.value = this.target.texture;
  }

  render(scene: Scene, camera: PerspectiveCamera, dt: number): void {
    const p = this.params;
    const u = this.material.uniforms;
    u.uExposure!.value = p.exposure; u.uSaturation!.value = p.saturation; u.uContrast!.value = p.contrast; u.uVignette!.value = p.vignette;
    u.uChroma!.value = p.chroma; u.uRadial!.value = p.radialBlur; u.uGrain!.value = p.grain; u.uFlash!.value = p.flash; u.uTension!.value = p.tension;
    (u.uFocus!.value as Vector2).set(p.focusX, p.focusY);
    u.uTime!.value = (u.uTime!.value as number + dt) % 10;
    this.flash.set(p.flashColor);
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void { this.target.dispose(); this.material.dispose(); this.quad.geometry.dispose(); }

  private createTarget(w: number, h: number, samples: number): WebGLRenderTarget {
    return new WebGLRenderTarget(w, h, { type: HalfFloatType, samples, depthBuffer: true });
  }
}

/** Create the post-processing pipeline. */
export function createPostPipeline(renderer: WebGLRenderer, quality: QualitySettings): PostPipeline { return new GradePipeline(renderer, quality); }
