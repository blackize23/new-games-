import { AddEquation, Color, CustomBlending, DoubleSide, Float32BufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3 } from 'three';
import type { ShotStyle, TimingQuality, Vec3 } from '../core/contracts';
import { TRAIL } from './tuning';

/** Points along the drawn ribbon. */
const POINTS = 32;
/** Remembered ball positions: 1.3 s at 144 Hz. */
const MEMORY = 192;

const VERTEX = /* glsl */ `
uniform vec4 uPath[${POINTS}]; uniform float uWidth;
varying vec3 vRun;
void main() {
  int i = int(position.x);
  vec4 here = uPath[i], ahead = uPath[max(i - 1, 0)], back = uPath[min(i + 1, ${POINTS - 1})];
  vec3 v = (viewMatrix * vec4(here.xyz, 1.0)).xyz, a = (viewMatrix * vec4(ahead.xyz, 1.0)).xyz, b = (viewMatrix * vec4(back.xyz, 1.0)).xyz;
  vec2 along = a.xy / max(-a.z, 0.05) - b.xy / max(-b.z, 0.05);
  along = dot(along, along) < 1e-10 ? vec2(0.0, 1.0) : normalize(along);
  float width = max(uWidth, -v.z * 0.006);
  v.xy += vec2(-along.y, along.x) * position.y * width;
  vRun = vec3(position.x / ${(POINTS - 1).toFixed(1)}, position.y, here.w);
  gl_Position = projectionMatrix * vec4(v, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uCore, uEdge, uStyle; uniform float uHead, uGain, uTwist;
varying vec3 vRun;
float band(float v, float at, float w) { float aa = fwidth(v) + 0.02; return 1.0 - smoothstep(w - aa, w + aa, abs(v - at)); }
void main() {
  // Metres behind the ball: the first half metre stays clear so the ball always has air around it.
  float v = vRun.y, behind = uHead - vRun.z;
  float air = smoothstep(0.16, 0.75, behind) * smoothstep(0.0, 0.25, vRun.z);
  float tail = pow(1.0 - vRun.x, 1.25);
  float wake = 0.20 * (1.0 - v * v) * tail;
  float core = band(v, 0.0, 0.10 + 0.08 * tail) * tail;
  // Power: the two strokes of the "11" drawn by the air on both sides of a hard core.
  float strokes = (band(v, 0.62, 0.13) + band(v, -0.62, 0.13)) * pow(tail, 1.6);
  // Curl: one strand winds around the bent core in the direction of the spin, passes behind it and opens up as it ages.
  float phase = vRun.z * uTwist, front = cos(phase), open = 0.35 + 0.45 * smoothstep(0.0, 0.6, vRun.x);
  float strands = band(v, open * sin(phase), 0.1 + 0.09 * front) * (0.55 + 0.45 * front);
  // Panenka: leaning dashes left hanging in the air: the whole arc can be read.
  float dash = band(fract(vRun.z / ${TRAIL.dash.toFixed(2)} - v * 0.13) - 0.5, 0.0, 0.2) * band(v, 0.0, 0.34) * pow(1.0 - vRun.x, 0.7);
  float edge = wake * (1.0 - 0.6 * uStyle.z) + strokes * uStyle.x + strands * tail * uStyle.y;
  float middle = core * (0.35 + 0.65 * max(uStyle.x, uStyle.y)) * (1.0 - uStyle.z) + dash * uStyle.z;
  float a = clamp(edge * 0.8 + middle, 0.0, 1.0) * air * uGain;
  if (a < 0.004) discard;
  vec3 c = (uEdge * edge * 0.8 + uCore * middle) / max(edge * 0.8 + middle, 1e-3);
  gl_FragColor = vec4(c * a, a * 0.35);
}`;

/**
 * The wake of the ball: one ribbon laid along the real path, so its bend is the bend of the shot. What is drawn on it
 * tells the kind of strike: jet, winding strands or hanging dashes.
 */
export class BallTrail {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly path = new Float32Array(POINTS * 4);
  /** Ring of samples: time, x, y, z, metres travelled. */
  private readonly memory = new Float64Array(MEMORY * 5);
  private head = 0;
  private count = 0;
  private window: number = TRAIL.seconds.placed;
  private gain = 0;
  private fading = false;
  private lit = false;
  private readonly uniforms = {
    uPath: { value: this.path }, uWidth: { value: 0.1 }, uCore: { value: new Color() }, uEdge: { value: new Color() },
    uStyle: { value: new Vector3() }, uHead: { value: 0 }, uGain: { value: 0 }, uTwist: { value: 0 },
  };

  constructor() {
    const g = new InstancedBufferGeometry();
    const position: number[] = [];
    const index: number[] = [];
    for (let i = 0; i < POINTS; i++) {
      position.push(i, -1, 0, i, 1, 0);
      if (i > 0) { const o = (i - 1) * 2; index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
    }
    g.setAttribute('position', new Float32BufferAttribute(position, 3));
    g.setIndex(index);
    g.instanceCount = 0;
    this.mesh = new Mesh(g, new ShaderMaterial({
      name: 'effects-trail', uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false,
      side: DoubleSide, fog: false, toneMapped: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    }));
    this.mesh.name = 'effects-trail';
    this.mesh.renderOrder = 5;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
  }

  /** The ball leaves the boot. `curl` is the side spin in rad/s with its sign. */
  start(style: ShotStyle, timing: TimingQuality, power: number, curl: number, calm: boolean): void {
    const T = TRAIL;
    const chip = style === 'panenka' ? 1 : 0;
    const bent = chip ? 0 : Math.min(1, Math.max(0, (Math.abs(curl) - T.curlFrom) / (T.curlFull - T.curlFrom)));
    const hard = chip ? 0 : Math.min(1, Math.max(0, (power - T.powerFrom) / (T.powerFull - T.powerFrom))) * (1 - 0.65 * bent);
    const s = T.seconds;
    this.window = chip ? s.panenka : s.placed + (s.power - s.placed) * hard + (s.curl - s.placed) * bent;
    const u = this.uniforms;
    u.uStyle.value.set(hard, bent, chip);
    u.uWidth.value = T.width.placed + (T.width.power - T.width.placed) * hard + (T.width.curl - T.width.placed) * bent;
    if (chip) u.uWidth.value = T.width.panenka;
    u.uTwist.value = -Math.sign(curl) * T.twist;
    u.uCore.value.set(timing === 'perfect' ? T.colors.perfect : T.colors.core).multiplyScalar(timing === 'perfect' ? 1.5 : 1.15);
    u.uEdge.value.set(timing === 'overhit' ? T.colors.overhit : T.colors.edge);
    this.gain = calm ? T.calmGain : 1;
    this.fading = false;
    this.lit = true;
    this.head = 0;
    this.count = 0;
  }

  /** Let it dissolve: the ball was caught by a net, a glove or a post. */
  end(): void { this.fading = true; }
  clear(): void { this.lit = false; this.count = 0; this.head = 0; this.mesh.geometry.instanceCount = 0; }

  /** Remember where the ball is and lay the ribbon. `time` is simulation time, `dt` presentation seconds. */
  update(time: number, ball: Vec3, dt: number): void {
    if (!this.lit) return;
    const m = this.memory;
    const last = ((this.head - 1 + MEMORY) % MEMORY) * 5;
    let run = 0;
    if (this.count > 0) {
      const dx = ball.x - m[last + 1]!, dy = ball.y - m[last + 2]!, dz = ball.z - m[last + 3]!;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      run = m[last + 4]! + d;
      // The replay jumped or the ball was put back: this ribbon is over.
      if (time < m[last]! || d > TRAIL.jump) { this.clear(); return; }
    }
    if (this.count === 0 || time - m[last]! > 1 / 150) {
      const o = this.head * 5;
      m[o] = time; m[o + 1] = ball.x; m[o + 2] = ball.y; m[o + 3] = ball.z; m[o + 4] = run;
      this.head = (this.head + 1) % MEMORY;
      this.count = Math.min(MEMORY, this.count + 1);
    }
    if (this.fading) this.gain *= Math.exp(-dt / TRAIL.fade);
    this.uniforms.uGain.value = this.gain;
    if (this.gain < 0.01) { this.clear(); return; }
    this.lay(time, ball, run);
    // A ball at rest has caught up with its own wake: nothing left to draw.
    const length = run - this.path[POINTS * 4 - 1]!;
    this.mesh.geometry.instanceCount = this.count > 1 && length > TRAIL.shortest ? 1 : 0;
  }

  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }

  /** Points at even steps of time from the ball backwards. */
  private lay(time: number, ball: Vec3, run: number): void {
    const { path, memory: m } = this;
    path[0] = ball.x; path[1] = ball.y; path[2] = ball.z; path[3] = run;
    this.uniforms.uHead.value = run;
    let back = 1;
    for (let i = 1; i < POINTS; i++) {
      const t = time - (this.window * i) / (POINTS - 1);
      while (back < this.count && m[this.slot(back)]! > t) back++;
      const a = this.slot(back);
      const b = this.slot(Math.max(1, back - 1));
      const span = m[b]! - m[a]!;
      const k = span > 1e-6 ? Math.min(1, Math.max(0, (t - m[a]!) / span)) : 0;
      for (let c = 0; c < 4; c++) path[i * 4 + c] = m[a + 1 + c]! + (m[b + 1 + c]! - m[a + 1 + c]!) * k;
    }
  }

  /** Offset of the n-th newest sample, 1 = newest. */
  private slot(n: number): number { return ((this.head - Math.min(n, this.count) + MEMORY) % MEMORY) * 5; }
}
