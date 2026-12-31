import {
  Color, DepthTexture, HalfFloatType, UnsignedIntType, Vector2, Vector4, WebGLRenderTarget,
  type PerspectiveCamera, type RawShaderMaterial, type Scene, type Texture, type WebGLRenderer,
} from 'three';
import type { QualitySettings } from '../../core/contracts';
import type { PostParams, PostPipeline } from '../../engine/viewContracts';
import { sceneLook } from '../look';
import { Bloom } from './bloom';
import { COMPOSITE } from './composite';
import { DepthOfField } from './dof';
import { FullScreen, passMaterial } from './fullscreen';

/** Light the bloom chain adds at `bloom` = 1. */
const BLOOM_GAIN = 0.3;

/**
 * Scene into a multisampled half-float target → bloom chain → lens blur when a shot asks for it → one composite.
 * The low tier drops samples, bloom and lens blur and keeps exactly the same grade.
 */
class GradePipeline implements PostPipeline {
  readonly params: PostParams = {
    exposure: 1, saturation: 1, contrast: 1, vignette: 0.42, bloom: 0.5, chroma: 0, radialBlur: 0, focusX: 0.5, focusY: 0.5,
    dofAmount: 0, dofDistance: 10, dofRange: 5, grain: 0.014, flash: 0, flashColor: '#ffffff', tension: 0,
  };
  private target: WebGLRenderTarget;
  private bloom: Bloom | null;
  private dof: DepthOfField | null;
  private readonly material: RawShaderMaterial;
  private readonly screen: FullScreen;
  private readonly flash = new Color();
  /** near, far, focus distance, focus range. */
  private readonly lens = new Vector4(0.1, 100, 10, 5);
  private time = 0;

  constructor(private readonly renderer: WebGLRenderer, quality: QualitySettings) {
    this.target = createTarget(2, 2, quality);
    this.bloom = quality.bloom ? new Bloom() : null;
    this.dof = quality.dof ? new DepthOfField(this.lens) : null;
    const zero = (): { value: number } => ({ value: 0 });
    const map = (): { value: Texture | null } => ({ value: null });
    this.material = passMaterial('composite', {
      tScene: map(), tBloom: map(), tBlur: map(), tDepth: map(), uLens: { value: this.lens },
      uFocus: { value: new Vector2(0.5, 0.5) }, uFlashColor: { value: this.flash },
      uLift: { value: sceneLook.lift }, uShadows: { value: sceneLook.shadows }, uHighlights: { value: sceneLook.highlights },
      uExposure: zero(), uSaturation: zero(), uContrast: zero(), uVignette: zero(), uBloom: zero(), uChroma: zero(), uRadial: zero(),
      uGrain: zero(), uFlash: zero(), uTension: zero(), uTime: zero(), uAspect: zero(), uDof: zero(),
    }, COMPOSITE);
    this.compile();
    this.screen = new FullScreen(this.material);
  }

  setSize(width: number, height: number): void {
    this.target.setSize(width, height);
    this.bloom?.setSize(width, height);
    this.dof?.setSize(width, height);
  }

  setQuality(q: QualitySettings): void {
    const { width, height, samples } = this.target;
    if (q.msaa !== samples || q.dof !== (this.dof !== null)) {
      this.target.depthTexture?.dispose();
      this.target.dispose();
      this.target = createTarget(width, height, q);
    }
    if (q.bloom !== (this.bloom !== null)) { this.bloom?.dispose(); this.bloom = q.bloom ? new Bloom() : null; }
    if (q.dof !== (this.dof !== null)) { this.dof?.dispose(); this.dof = q.dof ? new DepthOfField(this.lens) : null; this.compile(); }
    this.setSize(width, height);
  }

  /** Tiers without lens blur get a composite that does not contain it. */
  private compile(): void {
    this.material.defines = this.dof ? { LENS_BLUR: 1 } : {};
    this.material.needsUpdate = true;
  }

  render(scene: Scene, camera: PerspectiveCamera, dt: number): void {
    const { renderer, target, bloom, dof, params: p } = this;
    const u = this.material.uniforms;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);

    const clears = renderer.autoClear;
    renderer.autoClear = false;
    if (bloom) bloom.render(renderer, this.screen, target);
    const blurred = dof !== null && target.depthTexture !== null && p.dofAmount > 0.001;
    if (blurred) {
      this.lens.set(camera.near, camera.far, p.dofDistance, Math.max(0.05, p.dofRange));
      dof.render(renderer, this.screen, target.texture, target.depthTexture!, p.dofAmount);
    }
    this.time = (this.time + dt) % 60;
    u.tScene!.value = target.texture;
    // Samplers always need something bound; a zero gain keeps it out of the picture.
    u.tBloom!.value = bloom?.texture ?? target.texture;
    u.tBlur!.value = blurred ? dof.target.texture : null;
    u.tDepth!.value = blurred ? target.depthTexture : null;
    u.uDof!.value = blurred ? 1 : 0;
    u.uBloom!.value = bloom ? p.bloom * sceneLook.bloom * BLOOM_GAIN : 0;
    u.uExposure!.value = p.exposure * sceneLook.exposure;
    u.uSaturation!.value = p.saturation * sceneLook.saturation;
    u.uContrast!.value = p.contrast * sceneLook.contrast;
    u.uVignette!.value = p.vignette * sceneLook.vignette;
    u.uChroma!.value = p.chroma;
    u.uRadial!.value = p.radialBlur;
    u.uGrain!.value = p.grain;
    u.uFlash!.value = Math.min(1, p.flash);
    u.uTension!.value = p.tension;
    u.uTime!.value = this.time;
    u.uAspect!.value = target.width / target.height;
    (u.uFocus!.value as Vector2).set(p.focusX, p.focusY);
    this.flash.set(p.flashColor);
    this.screen.draw(renderer, this.material, null);
    renderer.autoClear = clears;
  }

  dispose(): void {
    this.target.depthTexture?.dispose();
    this.target.dispose();
    this.bloom?.dispose();
    this.dof?.dispose();
    this.material.dispose();
    this.screen.dispose();
  }
}

/** Linear HDR picture of the scene. Its depth is only kept when the lens blur needs to read it. */
function createTarget(width: number, height: number, q: QualitySettings): WebGLRenderTarget {
  const t = new WebGLRenderTarget(width, height, { type: HalfFloatType, samples: q.msaa, depthBuffer: true, resolveDepthBuffer: q.dof });
  if (q.dof) t.depthTexture = new DepthTexture(width, height, UnsignedIntType);
  return t;
}

/** Create the post-processing pipeline. */
export function createPostPipeline(renderer: WebGLRenderer, quality: QualitySettings): PostPipeline { return new GradePipeline(renderer, quality); }
