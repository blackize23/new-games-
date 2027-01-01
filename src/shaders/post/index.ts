import {
  DepthTexture, HalfFloatType, Matrix4, Quaternion, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderTarget,
  type PerspectiveCamera, type RawShaderMaterial, type Scene, type Texture, type WebGLRenderer,
} from 'three';
import type { QualitySettings } from '../../core/contracts';
import type { PostParams, PostPipeline } from '../../engine/viewContracts';
import { sceneAir } from '../air';
import { sceneLook } from '../look';
import { Bloom } from './bloom';
import { COMPOSITE } from './composite';
import { DepthOfField } from './dof';
import { FullScreen, passMaterial } from './fullscreen';
import { Occlusion } from './occlusion';
import { OVERLAY } from './overlay';
import { Reflection } from './reflection';
import { Shade } from './shade';
import { Smear } from './smear';
import { rayOf } from './space';
import { Temporal } from './temporal';
import { VelocityPass } from './velocity';

/** Light the bloom chain adds at `bloom` = 1. */
const BLOOM_GAIN = 0.28;
/** Time between two pictures at which the shutter stays open for its whole share, s. */
const LONGEST = 1 / 60;
/** Between two pictures nobody carries a camera further than this, m/s plus m, or turns it more (cosine): it was a cut. */
const FASTEST = 45, LEAP = 0.6, TURN = Math.cos(0.3);

/** What a tier with a depth buffer does with it. */
interface Depths { velocity: VelocityPass; occlusion: Occlusion; reflection: Reflection | null; shade: Shade; temporal: Temporal; smear: Smear }

/**
 * Scene, through a lens shifted by a part of a pixel, into a multisampled half-float target → motion vectors of whoever moves → occlusion, contacts
 * and reflections at half the size → shade and air → accumulation over time at the size of the finished picture → bloom chain → lens blur when a shot
 * asks for it → one composite with motion blur, film curve and grade. The low tier goes straight from the scene to the composite and keeps the same grade.
 */
class GradePipeline implements PostPipeline {
  readonly params: PostParams = {
    exposure: 1, saturation: 1, contrast: 1, vignette: 0.42, bloom: 0.5, radialBlur: 0, focusX: 0.5, focusY: 0.5,
    dofAmount: 0, dofDistance: 10, dofRange: 5, grain: 0.014, tension: 0, shutter: 0.5,
  };
  private target: WebGLRenderTarget;
  private bloom: Bloom | null;
  private dof: DepthOfField | null;
  private depths: Depths | null;
  private readonly material: RawShaderMaterial;
  private readonly screen: FullScreen;
  /** near, far, focus distance, focus range. */
  private readonly lens = new Vector4(0.1, 100, 10, 5);
  private readonly near = new Vector2();
  private readonly ray = new Vector4();
  /** View and projection of this picture and of the last one, without jitter, and the way back from one to the other. */
  private readonly now = new Matrix4();
  private readonly last = new Matrix4();
  private readonly back = new Matrix4();
  private readonly lastPlace = new Vector3();
  private readonly lastTurn = new Quaternion();
  private readonly place = new Vector3();
  private readonly facing = new Quaternion();
  private readonly scratch = new Vector3();
  private known = false;
  private frame = 0;
  private time = 0;
  private width = 2;
  private height = 2;

  constructor(private readonly renderer: WebGLRenderer, quality: QualitySettings) {
    this.target = createTarget(2, 2, quality);
    this.bloom = quality.bloom ? new Bloom() : null;
    this.dof = quality.dof ? new DepthOfField(this.lens) : null;
    this.depths = this.createDepths(quality);
    const zero = (): { value: number } => ({ value: 0 });
    const map = (): { value: Texture | null } => ({ value: null });
    this.material = passMaterial('composite', {
      tScene: map(), tBloom: map(), tBlur: map(), tDepth: map(), tSmear: map(), tVelocity: map(), uLens: { value: this.lens },
      uFocus: { value: new Vector2(0.5, 0.5) },
      uLift: { value: sceneLook.lift }, uShadows: { value: sceneLook.shadows }, uHighlights: { value: sceneLook.highlights },
      uExposure: zero(), uSaturation: zero(), uContrast: zero(), uVignette: zero(), uBloom: zero(), uRadial: zero(),
      uGrain: zero(), uTension: zero(), uTime: zero(), uAspect: zero(), uDof: zero(), uShutter: zero(),
    }, COMPOSITE);
    this.compile(quality);
    this.screen = new FullScreen(this.material);
  }

  setSize(width: number, height: number, sceneWidth = width, sceneHeight = height): void {
    this.width = width; this.height = height;
    this.target.setSize(sceneWidth, sceneHeight);
    this.bloom?.setSize(width, height);
    this.dof?.setSize(sceneWidth, sceneHeight);
    const d = this.depths;
    if (!d) return;
    for (const pass of [d.velocity, d.occlusion, d.reflection, d.shade, d.smear]) pass?.setSize(sceneWidth, sceneHeight);
    d.temporal.setSize(width, height, sceneWidth, sceneHeight);
  }

  setQuality(q: QualitySettings): void {
    const { width, height } = this.target;
    this.target.depthTexture?.dispose();
    this.target.dispose();
    this.target = createTarget(width, height, q);
    if (q.bloom !== (this.bloom !== null)) { this.bloom?.dispose(); this.bloom = q.bloom ? new Bloom() : null; }
    if (q.dof !== (this.dof !== null)) { this.dof?.dispose(); this.dof = q.dof ? new DepthOfField(this.lens) : null; }
    this.disposeDepths();
    this.depths = this.createDepths(q);
    this.known = false;
    this.compile(q);
    this.setSize(this.width, this.height, width, height);
  }

  private createDepths(q: QualitySettings): Depths | null {
    if (!q.temporal) return null;
    const { near, ray } = this, temporal = new Temporal();
    return {
      temporal, velocity: new VelocityPass(), occlusion: new Occlusion(q.occlusion, near, ray),
      reflection: q.reflections > 0 ? new Reflection(q.reflections, near, ray) : null,
      shade: new Shade(near, ray, q.reflections > 0), smear: new Smear(new Vector2(1, 1), temporal.jitter),
    };
  }

  private disposeDepths(): void {
    if (this.depths) for (const pass of Object.values(this.depths) as ({ dispose(): void } | null)[]) pass?.dispose();
    this.depths = null;
  }

  /** A tier gets a composite that only contains what it pays for. */
  private compile(q: QualitySettings): void {
    this.material.defines = {
      ...(q.dof ? { LENS_BLUR: 1 } : {}), ...(q.temporal ? { REBUILT: 1 } : {}), ...(q.temporal && q.motionBlur > 0 ? { SMEAR: q.motionBlur } : {}),
    };
    this.material.needsUpdate = true;
  }

  render(scene: Scene, camera: PerspectiveCamera, dt: number): void {
    const { renderer, target, bloom, dof, params: p, depths } = this;
    const u = this.material.uniforms;
    let picture = target;
    const clears = renderer.autoClear;
    if (depths) {
      const cut = this.follow(camera, dt), undo = this.shift(camera, depths.temporal.next());
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.autoClear = false;
      picture = this.rebuild(scene, camera, depths, cut);
      undo();
    } else {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.autoClear = false;
    }
    if (bloom) bloom.render(renderer, this.screen, picture);
    const blurred = dof !== null && target.depthTexture !== null && p.dofAmount > 0.001;
    if (blurred) {
      this.lens.set(camera.near, camera.far, p.dofDistance, Math.max(0.05, p.dofRange));
      dof.render(renderer, this.screen, picture.texture, target.depthTexture!, p.dofAmount);
    }
    this.time = (this.time + dt) % 60;
    u.tScene!.value = picture.texture;
    // Samplers always need something bound; a zero gain keeps it out of the picture.
    u.tBloom!.value = bloom?.texture ?? picture.texture;
    u.tBlur!.value = blurred ? dof.target.texture : null;
    u.tDepth!.value = blurred ? target.depthTexture : null;
    u.tSmear!.value = depths?.smear.target.texture ?? null;
    u.tVelocity!.value = depths?.velocity.target.texture ?? null;
    // The exposure is a time and not a share of a picture: at thirty of them per second nobody gets twice the blur.
    u.uShutter!.value = p.shutter * Math.min(1, LONGEST / Math.max(dt, 1e-3));
    u.uDof!.value = blurred ? 1 : 0;
    u.uBloom!.value = bloom ? p.bloom * sceneLook.bloom * BLOOM_GAIN : 0;
    u.uExposure!.value = p.exposure * sceneLook.exposure;
    u.uSaturation!.value = p.saturation * sceneLook.saturation;
    u.uContrast!.value = p.contrast * sceneLook.contrast;
    u.uVignette!.value = p.vignette * sceneLook.vignette;
    u.uRadial!.value = p.radialBlur;
    u.uGrain!.value = p.grain;
    u.uTension!.value = p.tension;
    u.uTime!.value = this.time;
    u.uAspect!.value = target.width / target.height;
    (u.uFocus!.value as Vector2).set(p.focusX, p.focusY);
    this.screen.draw(renderer, this.material, null);
    this.instruments(scene, camera);
    renderer.autoClear = clears;
  }

  /** What helps to aim goes over the finished picture, sharp. */
  private instruments(scene: Scene, camera: PerspectiveCamera): void {
    const { renderer } = this, { shadowMap } = renderer, { mask } = camera.layers, shadows = shadowMap.autoUpdate, walks = scene.matrixWorldAutoUpdate;
    shadowMap.autoUpdate = false;
    scene.matrixWorldAutoUpdate = false;
    camera.layers.set(OVERLAY);
    renderer.render(scene, camera);
    camera.layers.mask = mask;
    scene.matrixWorldAutoUpdate = walks;
    shadowMap.autoUpdate = shadows;
  }

  /** Everything between the drawn scene and the picture that time has put together. */
  private rebuild(scene: Scene, camera: PerspectiveCamera, d: Depths, cut: boolean): WebGLRenderTarget {
    const { renderer, screen, target } = this, depth = target.depthTexture!, turn = (this.frame++ % 8) / 8;
    this.near.set(camera.near, camera.far);
    rayOf(camera, this.ray);
    d.velocity.render(renderer, scene, camera, depth, this.now, this.last);
    d.occlusion.render(renderer, screen, depth, sceneAir.key, camera.matrixWorldInverse, turn);
    d.reflection?.render(renderer, screen, target.texture, d.velocity.target.texture, depth, camera, turn);
    d.shade.render(renderer, screen, target.texture, depth, d.occlusion.target.texture, d.reflection?.target.texture ?? null, camera);
    d.temporal.render(renderer, screen, d.shade.target.texture, d.velocity.target.texture, depth, this.back, cut);
    d.smear.render(renderer, screen, d.velocity.target.texture, depth, this.back);
    return d.temporal.target;
  }

  /** Remember where the camera is and work out the way back to the last picture. True when there is none: the first one, or a cut. */
  private follow(camera: PerspectiveCamera, dt: number): boolean {
    camera.updateMatrixWorld();
    this.last.copy(this.now);
    this.now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    camera.matrixWorld.decompose(this.place, this.facing, this.scratch);
    const turned = Math.abs(this.facing.dot(this.lastTurn));
    const cut = !this.known || this.place.distanceTo(this.lastPlace) > LEAP + FASTEST * dt || turned < TURN;
    this.known = true;
    this.lastPlace.copy(this.place);
    this.lastTurn.copy(this.facing);
    if (cut) this.last.copy(this.now);
    this.back.copy(this.now).invert().premultiply(this.last);
    return cut;
  }

  /** Move the lens by `jitter` pixels of the scene. Returns what puts it back. */
  private shift(camera: PerspectiveCamera, jitter: Vector2): () => void {
    const e = camera.projectionMatrix.elements;
    this.shifted = camera;
    this.e8 = e[8]!; this.e9 = e[9]!;
    e[8] = this.e8 - (2 * jitter.x) / this.target.width;
    e[9] = this.e9 - (2 * jitter.y) / this.target.height;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    return this.unshift;
  }
  private shifted: PerspectiveCamera | null = null;
  private e8 = 0;
  private e9 = 0;
  private readonly unshift = (): void => {
    const camera = this.shifted!, e = camera.projectionMatrix.elements;
    e[8] = this.e8; e[9] = this.e9;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  };

  dispose(): void {
    this.target.depthTexture?.dispose();
    this.target.dispose();
    this.bloom?.dispose();
    this.dof?.dispose();
    this.disposeDepths();
    this.material.dispose();
    this.screen.dispose();
  }
}

/** Linear HDR picture of the scene. Its depth is only kept when somebody needs to read it. */
function createTarget(width: number, height: number, q: QualitySettings): WebGLRenderTarget {
  const deep = q.dof || q.temporal;
  const t = new WebGLRenderTarget(width, height, { type: HalfFloatType, samples: q.msaa, depthBuffer: true, resolveDepthBuffer: deep });
  if (deep) t.depthTexture = new DepthTexture(width, height, UnsignedIntType);
  return t;
}

/** Create the post-processing pipeline. */
export function createPostPipeline(renderer: WebGLRenderer, quality: QualitySettings): PostPipeline { return new GradePipeline(renderer, quality); }
