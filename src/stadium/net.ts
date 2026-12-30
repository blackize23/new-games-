import {
  BufferAttribute, DataTexture, DoubleSide, FloatType, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshLambertMaterial,
  NearestFilter, RGBAFormat, Vector2, type WebGLRenderer,
} from 'three';
import type { QualitySettings } from '../core/contracts';
import type { FrameContext, NetView } from '../engine/viewContracts';
import { NET_SHAPE } from '../physics/goalGeometry';
import { NetSim } from '../physics/NetSim';

/** Drawn thickness of a thread and of the border ropes, m. A little stout: this is a big-headed world. */
const THREAD = 0.008;
const ROPE = 0.017;
/** Width of the knot texture. */
const WIDTH = 64;
/** Light left on back and side panels: the eye reads it as 30 % darker than the frame. */
const PANEL_SHADE = 0.32;
/** Breeze that keeps the mesh alive between kicks. */
const BREEZE = 0.25;

/**
 * The net as camera-facing ribbons, one per thread. Knot positions live in a small float texture, so a frame costs one
 * copy and no allocation. Threads have a constant width in the world; once that gets thinner than a pixel the ribbon
 * keeps the width of a pixel and loses opacity instead, which is what stops distant threads from flickering.
 */
class RibbonNet implements NetView {
  readonly object = new Group();
  private readonly sim: NetSim;
  private readonly knots: DataTexture;
  private readonly texels: Float32Array;
  private readonly mesh: Mesh<InstancedBufferGeometry, MeshLambertMaterial>;
  private readonly viewport = { value: new Vector2(960, 540) };

  constructor(quality: QualitySettings) {
    this.sim = new NetSim(quality.netDetail);
    const { positions, threads } = this.sim;
    const count = positions.length / 3;
    const height = Math.ceil(count / WIDTH);
    this.texels = new Float32Array(WIDTH * height * 4);
    this.knots = new DataTexture(this.texels, WIDTH, height, RGBAFormat, FloatType);
    this.knots.minFilter = this.knots.magFilter = NearestFilter;

    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    // three.js would switch to flat shading without normals; the shader computes its own.
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(12), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const n = threads.length / 2;
    const ends = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = threads[i * 2]!, b = threads[i * 2 + 1]!;
      ends.set([a, b, this.isRope(a) && this.isRope(b) ? ROPE : THREAD], i * 3);
    }
    geometry.setAttribute('aThread', new InstancedBufferAttribute(ends, 3));
    geometry.instanceCount = n;
    this.mesh = new Mesh(geometry, this.createMaterial());
    this.mesh.name = 'net';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.onBeforeRender = (renderer: WebGLRenderer): void => {
      const target = renderer.getRenderTarget();
      if (target) this.viewport.value.set(target.width, target.height); else renderer.getDrawingBufferSize(this.viewport.value);
    };
    this.object.name = 'net';
    this.object.add(this.mesh);
    this.upload();
  }

  update(frame: FrameContext): void {
    const ball = frame.snapshot?.ball ?? null;
    this.sim.step(frame.dt, ball ? ball.pos : null, ball ? ball.vel : null, BREEZE);
    this.upload();
  }

  reset(): void {
    this.sim.reset();
    this.upload();
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.knots.dispose();
  }

  /** Border ropes: the crest between roof and back, and the line pegged to the grass. */
  private isRope(knot: number): boolean {
    const { positions } = this.sim;
    const y = positions[knot * 3 + 1]!, z = positions[knot * 3 + 2]!;
    const crest = Math.abs(y - NET_SHAPE.height) < 0.12 && Math.abs(z - NET_SHAPE.roofBack.z) < 0.06;
    return crest || (y < 0.03 && z < NET_SHAPE.frontZ - 0.01);
  }

  private upload(): void {
    const { positions } = this.sim;
    const { texels } = this;
    for (let i = 0, j = 0; i < positions.length; i += 3, j += 4) {
      texels[j] = positions[i]!;
      texels[j + 1] = positions[i + 1]!;
      texels[j + 2] = positions[i + 2]!;
    }
    this.knots.needsUpdate = true;
  }

  private createMaterial(): MeshLambertMaterial {
    const m = new MeshLambertMaterial({ color: '#f2f6fa', transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true });
    m.name = 'net';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uKnots: { value: this.knots }, uViewport: this.viewport });
      s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */ `#include <common>
attribute vec3 aThread; uniform sampler2D uKnots; uniform vec2 uViewport;
varying float vSide; varying float vHalf; varying float vCover; varying float vDeep;
vec3 knot(float i) { int k = int(i + 0.5); return texelFetch(uKnots, ivec2(k % ${WIDTH}, k / ${WIDTH}), 0).xyz; }`)
        .replace('#include <beginnormal_vertex>', /* glsl */ `
vec3 kA = knot(aThread.x), kB = knot(aThread.y);
vec3 onThread = mix(kA, kB, position.x);
vec3 toCamera = normalize(cameraPosition - onThread);
vec3 along = normalize(kB - kA);
// Light a thread as the round cord it is: its normal leans to the sky, never along the thread.
vec3 objectNormal = toCamera * 0.55 + vec3(0.0, 0.8, 0.25);
objectNormal = normalize(objectNormal - along * dot(objectNormal, along) * 0.8);`)
        .replace('#include <begin_vertex>', 'vec3 transformed = onThread;')
        .replace('#include <project_vertex>', /* glsl */ `
vec4 mvPosition = viewMatrix * vec4(transformed, 1.0);
gl_Position = projectionMatrix * mvPosition;
{
  vec4 cA = projectionMatrix * viewMatrix * vec4(kA, 1.0), cB = projectionMatrix * viewMatrix * vec4(kB, 1.0);
  vec2 dir = (cB.xy / max(cB.w, 0.05) - cA.xy / max(cA.w, 0.05)) * uViewport;
  dir /= max(length(dir), 1e-4);
  float pixels = aThread.z * projectionMatrix[1][1] * uViewport.y * 0.5 / max(gl_Position.w, 0.05);
  float drawn = max(pixels, 1.0);
  vHalf = drawn * 0.5;
  // One pixel of soft edge on each side.
  float half01 = vHalf + 0.75;
  vSide = position.y * half01;
  vCover = pow(pixels / drawn, 0.72);
  // Close to the lens (a camera behind the goal) the net steps back so the keeper stays readable.
  vCover *= mix(0.4, 0.88, smoothstep(2.5, 11.0, gl_Position.w));
  // Seen from inside or behind, the mesh lies over keeper, ball and shooter: let them through.
  float behind = smoothstep(0.0, -4.0, cameraPosition.z);
  // The rear panel, nearest to that camera, steps back most; the woodwork end keeps its shape.
  vCover *= mix(1.0, mix(0.26, 0.55, smoothstep(5.0, 9.5, gl_Position.w)), behind);
  // Panels sink into the goal: the front edge is as white as the woodwork, back and sides a third darker.
  vDeep = mix(1.0, mix(${PANEL_SHADE.toFixed(2)}, 0.8, behind), smoothstep(0.02, -0.55, onThread.z));
  gl_Position.xy += vec2(-dir.y, dir.x) * position.y * half01 * 2.0 / uViewport * gl_Position.w;
}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSide; varying float vHalf; varying float vCover; varying float vDeep;')
        .replace('#include <color_fragment>', /* glsl */ `
float edge = smoothstep(vHalf + 0.5, vHalf - 0.5, abs(vSide));
diffuseColor.a *= edge * vCover;
diffuseColor.rgb *= vDeep;
// Round shading once a thread is wide enough to show it.
diffuseColor.rgb *= 1.0 - 0.4 * smoothstep(1.5, 4.0, vHalf) * (vSide * vSide) / (vHalf * vHalf);`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    return m;
  }
}

/** Create the net of the goal, driven by the cloth of src/physics. */
export function createNetView(quality: QualitySettings): NetView { return new RibbonNet(quality); }
