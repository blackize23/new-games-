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
const ROPE = 0.021;
/** Half length of a knot, m. */
const KNOT = 0.015;
/** Width of the knot texture. */
const WIDTH = 64;
/** Light left on back and side panels: the eye reads it as 30 % darker than the frame. */
const PANEL_SHADE = 0.32;
/** Sway of the hanging panels between kicks, m. The shader adds it, so that the solver may sleep. */
const BREEZE = 0.013;
/** Displacement at which a thread starts to catch the light, and at which it is fully lit, m. */
const TAUT = [0.05, 0.38] as const;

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
  /** Where every knot hangs when nobody has scored. */
  private readonly rest: Float32Array;
  private readonly time = { value: 0 };
  private readonly mesh: Mesh<InstancedBufferGeometry, MeshLambertMaterial>;
  private readonly viewport = { value: new Vector2(960, 540) };

  constructor(quality: QualitySettings) {
    this.sim = new NetSim(quality.netDetail);
    const { positions, threads } = this.sim;
    const count = positions.length / 3;
    this.rest = Float32Array.from(positions);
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
    this.time.value = frame.time;
    // Without wind the cloth goes to sleep by itself and then costs nothing until the next ball.
    this.sim.step(frame.dt, ball ? ball.pos : null, ball ? ball.vel : null);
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

  /** Copy the knots that moved, with their distance from rest in the fourth channel. A net at rest is not sent again. */
  private upload(): void {
    const { positions } = this.sim;
    const { texels, rest } = this;
    let moved = false;
    for (let i = 0, j = 0; i < positions.length; i += 3, j += 4) {
      const x = positions[i]!, y = positions[i + 1]!, z = positions[i + 2]!;
      if (texels[j] === x && texels[j + 1] === y && texels[j + 2] === z) continue;
      moved = true;
      texels[j] = x;
      texels[j + 1] = y;
      texels[j + 2] = z;
      const a = x - rest[i]!, b = y - rest[i + 1]!, c = z - rest[i + 2]!;
      texels[j + 3] = Math.sqrt(a * a + b * b + c * c);
    }
    if (moved) this.knots.needsUpdate = true;
  }

  private createMaterial(): MeshLambertMaterial {
    const m = new MeshLambertMaterial({ color: '#f2f6fa', transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true });
    m.name = 'net';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uKnots: { value: this.knots }, uViewport: this.viewport, uTime: this.time });
      s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */ `#include <common>
attribute vec3 aThread; uniform sampler2D uKnots; uniform vec2 uViewport; uniform float uTime;
varying float vSide; varying float vHalf; varying float vCover; varying float vDeep; varying vec3 vEnds;
vec4 knot(float i) {
  int k = int(i + 0.5);
  vec4 p = texelFetch(uKnots, ivec2(k % ${WIDTH}, k / ${WIDTH}), 0);
  // Roof and back breathe between the ropes that hold them.
  float free = smoothstep(0.0, -0.5, p.z) * smoothstep(0.03, 0.5, p.y) * smoothstep(3.62, 3.1, abs(p.x)) * smoothstep(0.03, 0.4, distance(p.yz, vec2(${NET_SHAPE.height.toFixed(3)}, ${NET_SHAPE.roofBack.z.toFixed(3)})));
  float wave = 0.6 * sin(uTime * 1.3 + p.x * 1.1 + p.y * 0.7) + 0.4 * sin(uTime * 2.3 - p.x * 2.3 + p.z * 1.9);
  return p + vec4(0.0, 0.3, 1.0, 0.0) * free * wave * ${BREEZE.toFixed(4)};
}`)
        .replace('#include <beginnormal_vertex>', /* glsl */ `
vec4 endA = knot(aThread.x), endB = knot(aThread.y);
vec3 kA = endA.xyz, kB = endB.xyz;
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
  // Knots are thicker than the thread, so the ribbon leaves room for them.
  float half01 = vHalf * 1.8 + 0.75;
  vSide = position.y * half01;
  float span = distance(kA, kB);
  vEnds.xy = vec2(position.x, 1.0 - position.x) * span / ${KNOT.toFixed(4)};
  vCover = pow(pixels / drawn, 0.72);
  // Close to the lens (a camera behind the goal) the net steps back so the keeper stays readable.
  vCover *= mix(0.4, 0.88, smoothstep(2.5, 11.0, gl_Position.w));
  // Seen from inside or behind, the mesh lies over keeper, ball and shooter: let them through.
  float behind = smoothstep(0.0, -4.0, cameraPosition.z);
  // The rear panel, nearest to that camera, steps back most; the woodwork end keeps its shape.
  vCover *= mix(1.0, mix(0.26, 0.55, smoothstep(5.0, 9.5, gl_Position.w)), behind);
  // The keeper's long lens looks through roof and back at a man who runs up: there only the mouth and the ropes keep their shape.
  float veil = behind * smoothstep(12.0, 16.0, gl_Position.w) * smoothstep(-0.04, -0.3, onThread.z) * step(aThread.z, 0.012);
  vCover *= 1.0 - 0.62 * veil;
  // Panels sink into the goal: the front edge is as white as the woodwork, back and sides a third darker.
  vDeep = mix(1.0, mix(${PANEL_SHADE.toFixed(2)}, 0.8, behind), smoothstep(0.02, -0.55, onThread.z));
  // A cord under tension catches the light: the bulge of a goal reads from any side, also from behind and far away.
  float taut = smoothstep(${TAUT[0].toFixed(2)}, ${TAUT[1].toFixed(2)}, mix(endA.w, endB.w, position.x));
  vCover = mix(vCover, max(vCover, 0.95 * pow(pixels / drawn, 0.45)), taut);
  vDeep = mix(vDeep, 1.25, taut);
  // From the keeper's side slack knots would be a grid of dots over the game: only a stretched one shows there.
  vEnds.z = mix(1.0, taut, behind);
  gl_Position.xy += vec2(-dir.y, dir.x) * position.y * half01 * 2.0 / uViewport * gl_Position.w;
}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSide; varying float vHalf; varying float vCover; varying float vDeep; varying vec3 vEnds;')
        .replace('#include <color_fragment>', /* glsl */ `
float knot = smoothstep(1.0, 0.45, min(vEnds.x, vEnds.y)) * vEnds.z;
float wide = vHalf * (1.0 + 0.8 * knot);
float edge = smoothstep(wide + 0.5, wide - 0.5, abs(vSide));
diffuseColor.a *= edge * min(1.0, vCover * (1.0 + 0.35 * knot));
diffuseColor.rgb *= vDeep;
// Round shading once a thread is wide enough to show it.
diffuseColor.rgb *= 1.0 - 0.4 * smoothstep(1.5, 4.0, vHalf) * (vSide * vSide) / (wide * wide);`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    return m;
  }
}

/** Create the net of the goal, driven by the cloth of src/physics. */
export function createNetView(quality: QualitySettings): NetView { return new RibbonNet(quality); }
