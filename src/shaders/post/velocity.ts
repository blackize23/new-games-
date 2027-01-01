import {
  DataTexture, FloatType, GLSL3, HalfFloatType, Matrix4, NearestFilter, NoBlending, RGBAFormat, RGFormat, ShaderMaterial, SkinnedMesh, Vector2,
  WebGLRenderTarget, type Camera, type IUniform, type Mesh, type Object3D, type PerspectiveCamera, type Scene, type Skeleton, type Texture, type WebGLRenderer,
} from 'three';

/** Layer of whatever moves by itself. The camera of the game does not know about it: everything stays in layer 0 as well. */
const MOVING = 1;
/** Written where nothing moves by itself: there the movement follows from depth and camera. */
export const STILL = 8;

/** Where a mesh, or the skeleton of several, was in the last picture that showed it. */
interface Trace { now: Matrix4; before: Matrix4; frame: number }
interface Pose { now: Float32Array; before: DataTexture; frame: number }

/** Uniforms of the running pass; the hooks of every mesh write their own part just before it is drawn. */
interface VelocityUniforms {
  [name: string]: IUniform;
  uBefore: IUniform<Matrix4>; uBones: IUniform<Texture | null>; uView: IUniform<Matrix4>; uViewBefore: IUniform<Matrix4>;
  tDepth: IUniform<Texture | null>; uTexel: IUniform<Vector2>;
}

const uniforms: VelocityUniforms = {
  uBefore: { value: new Matrix4() }, uBones: { value: null }, uView: { value: new Matrix4() }, uViewBefore: { value: new Matrix4() },
  tDepth: { value: null }, uTexel: { value: new Vector2() },
};

/** Draws how far every point has moved on the screen, in shares of its size, since the last picture: joint by joint for footballers. */
const material = new ShaderMaterial({
  name: 'velocity', glslVersion: GLSL3, uniforms, blending: NoBlending,
  vertexShader: /* glsl */ `
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform mat4 uBefore, uView, uViewBefore; out vec4 vNow, vBefore;
#ifdef USE_SKINNING
uniform highp sampler2D uBones;
mat4 boneBefore(const in float i) {
  int size = textureSize(uBones, 0).x, j = int(i) * 4, x = j % size, y = j / size;
  return mat4(texelFetch(uBones, ivec2(x, y), 0), texelFetch(uBones, ivec2(x + 1, y), 0), texelFetch(uBones, ivec2(x + 2, y), 0), texelFetch(uBones, ivec2(x + 3, y), 0));
}
#endif
void main() {
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  vec3 rest = transformed;
  #include <skinning_vertex>
  vec4 at = modelMatrix * vec4(transformed, 1.0);
  vNow = uView * at;
#ifdef USE_SKINNING
  mat4 was = skinWeight.x * boneBefore(skinIndex.x) + skinWeight.y * boneBefore(skinIndex.y) + skinWeight.z * boneBefore(skinIndex.z) + skinWeight.w * boneBefore(skinIndex.w);
  vBefore = uViewBefore * vec4((was * bindMatrix * vec4(rest, 1.0)).xyz, 1.0);
#else
  vBefore = uViewBefore * uBefore * vec4(rest, 1.0);
#endif
  gl_Position = projectionMatrix * viewMatrix * at;
}`,
  fragmentShader: /* glsl */ `
uniform highp sampler2D tDepth; uniform vec2 uTexel; in vec4 vNow, vBefore; out vec4 outColor;
void main() {
  // Hidden by something that stands still: the picture has its own depth, this target has not.
  if (1.0 - texture(tDepth, gl_FragCoord.xy * uTexel).r > (1.0 - gl_FragCoord.z) * 1.012) discard;
  outColor = vec4((vNow.xy / vNow.w - vBefore.xy / vBefore.w) * 0.5, 0.0, 1.0);
}`,
});

const traces = new WeakMap<Object3D, Trace>();
const poses = new WeakMap<Skeleton, Pose>();
/** Pictures drawn so far. */
let frame = 0;

/** The bones of the last picture, and those of this one for the next. Several meshes share a skeleton: the first one does the work. */
function poseOf(s: Skeleton): DataTexture {
  let p = poses.get(s);
  if (!p || p.now.length !== s.boneMatrices!.length) {
    const size = Math.sqrt(s.boneMatrices!.length / 4);
    p = { now: new Float32Array(s.boneMatrices!), before: new DataTexture(new Float32Array(s.boneMatrices!), size, size, RGBAFormat, FloatType), frame };
    p.before.needsUpdate = true;
    poses.set(s, p);
    // Whoever frees the bones of the picture frees their trace.
    const { dispose } = s;
    const mine = p;
    s.dispose = function (this: Skeleton): void { mine.before.dispose(); dispose.call(this); };
  } else if (p.frame !== frame) {
    // Out of the picture for a while: where it was does not matter any more.
    (p.before.image.data as Float32Array).set(p.frame === frame - 1 ? p.now : s.boneMatrices!);
    p.before.needsUpdate = true;
    p.now.set(s.boneMatrices!);
    p.frame = frame;
  }
  return p.before;
}

function before(this: Object3D, _gl: WebGLRenderer, _scene: unknown, _camera: Camera, _geometry: unknown, used: unknown): void {
  if (used !== material) return;
  if (this instanceof SkinnedMesh) uniforms.uBones.value = poseOf(this.skeleton);
  else {
    let t = traces.get(this);
    if (!t) { t = { now: this.matrixWorld.clone(), before: this.matrixWorld.clone(), frame }; traces.set(this, t); }
    else if (t.frame !== frame) {
      t.before.copy(t.frame === frame - 1 ? t.now : this.matrixWorld);
      t.now.copy(this.matrixWorld);
      t.frame = frame;
    }
    uniforms.uBefore.value.copy(t.before);
  }
  material.uniformsNeedUpdate = true;
}

/** From now on the movement of this mesh is part of the motion vectors of the picture. */
export function leaveTrace(mesh: Mesh): void {
  mesh.layers.enable(MOVING);
  mesh.onBeforeRender = before as Mesh['onBeforeRender'];
}

/** Motion vectors of everybody who moves. */
export class VelocityPass {
  /** Movement since the last picture, in shares of the screen; `STILL` where only the camera moves. */
  readonly target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, format: RGFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: true });

  setSize(width: number, height: number): void { this.target.setSize(width, height); uniforms.uTexel.value.set(1 / width, 1 / height); }

  /** `now` and `last` = view and projection, without jitter, of this picture and of the one before. */
  render(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, depth: Texture, now: Matrix4, last: Matrix4): void {
    frame++;
    uniforms.uView.value.copy(now);
    uniforms.uViewBefore.value.copy(last);
    uniforms.tDepth.value = depth;
    const { shadowMap } = renderer, shadows = shadowMap.autoUpdate, walks = scene.matrixWorldAutoUpdate, mask = camera.layers.mask, { environment, fog } = scene;
    shadowMap.autoUpdate = false;
    scene.matrixWorldAutoUpdate = false;
    scene.overrideMaterial = material;
    scene.environment = null;
    scene.fog = null;
    camera.layers.set(MOVING);
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0xffffff, 1);
    this.clear(renderer);
    renderer.render(scene, camera);
    camera.layers.mask = mask;
    scene.overrideMaterial = null;
    scene.environment = environment;
    scene.fog = fog;
    scene.matrixWorldAutoUpdate = walks;
    shadowMap.autoUpdate = shadows;
  }

  private readonly empty = new Float32Array([STILL, STILL, 0, 1]);

  /** A clear colour of three.js stops at 1: the mark of what stands still does not. */
  private clear(renderer: WebGLRenderer): void {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    renderer.state.buffers.color.setMask(true);
    renderer.state.buffers.depth.setMask(true);
    renderer.state.buffers.depth.setClear(1);
    gl.clearBufferfv(gl.COLOR, 0, this.empty);
    gl.clearBufferfv(gl.DEPTH, 0, this.one);
  }
  private readonly one = new Float32Array([1]);

  dispose(): void { this.target.dispose(); }
}
