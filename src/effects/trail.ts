import { AddEquation, Color, CustomBlending, DoubleSide, Float32BufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial } from 'three';
import type { ShotStyle, TimingQuality, Vec3 } from '../core/contracts';
import { GUARD, type Guard } from './pool';
import { TRAIL } from './tuning';

/** Points along the drawn ribbon. */
const POINTS = 32;
/** Remembered ball positions: 1.3 s at 144 Hz. */
const MEMORY = 192;

const VERTEX = /* glsl */ `
uniform vec4 uPath[${POINTS}]; uniform float uWidth;
varying vec3 vRun; varying vec3 vView;
void main() {
  int i = int(position.x);
  vec4 here = uPath[i], ahead = uPath[max(i - 1, 0)], back = uPath[min(i + 1, ${POINTS - 1})];
  vec3 v = (viewMatrix * vec4(here.xyz, 1.0)).xyz, a = (viewMatrix * vec4(ahead.xyz, 1.0)).xyz, b = (viewMatrix * vec4(back.xyz, 1.0)).xyz;
  vec2 along = a.xy / max(-a.z, 0.05) - b.xy / max(-b.z, 0.05);
  along = dot(along, along) < 1e-10 ? vec2(0.0, 1.0) : normalize(along);
  // As wide as the ball where it leaves it and thinning all the way; far away it never gets thinner than a pixel.
  float age = position.x / ${(POINTS - 1).toFixed(1)}, width = max(uWidth * pow(1.0 - age, 0.8), -v.z * 0.0012);
  v.xy += vec2(-along.y, along.x) * position.y * width;
  vRun = vec3(age, position.y, here.w);
  vView = v;
  gl_Position = projectionMatrix * vec4(v, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor; uniform float uHead, uGain;
varying vec3 vRun; varying vec3 vView;
${GUARD}
void main() {
  // The last half metre stays clear: the ball flies in clean air.
  float air = smoothstep(${TRAIL.clear[0]}, ${TRAIL.clear[1]}, uHead - vRun.z) * smoothstep(0.0, 0.3, vRun.z);
  float soft = 1.0 - vRun.y * vRun.y, tail = pow(max(1.0 - vRun.x, 0.0), 1.3);
  float a = ${TRAIL.alpha} * soft * soft * tail * air * uGain * smoothstep(${TRAIL.lens[0].toFixed(1)}, ${TRAIL.lens[1].toFixed(1)}, -vView.z);
  if (uBall.w > 0.0) a *= clearOf(uBall.xyz, 0.115, vView, 0.0);
  if (a < 0.004) discard;
  gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.25 * soft * soft * soft * tail) * a, a);
}`;

/** The wake of the ball: one soft ribbon laid along the real path, so its bend is the bend of the shot. */
export class BallTrail {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly path = new Float32Array(POINTS * 4);
  /** Ring of samples: time, x, y, z, metres travelled. */
  private readonly memory = new Float64Array(MEMORY * 5);
  private head = 0;
  private count = 0;
  private window: number = TRAIL.seconds.placed;
  /** Simulation time of the first point: a young ribbon is short, and tapers all the same. */
  private since = 0;
  private gain = 0;
  private fading = false;
  private lit = false;
  private readonly uniforms;

  constructor(guard: Guard) {
    this.uniforms = {
      uPath: { value: this.path }, uWidth: { value: 0 }, uColor: { value: new Color() }, uHead: { value: 0 }, uGain: { value: 0 },
      uBall: guard.ball, uFace: guard.face,
    };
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

  /** The ball leaves the boot. `curl` is the side spin in rad/s: a bent shot shows more of its path. */
  start(style: ShotStyle, timing: TimingQuality, power: number, curl: number, calm: boolean): void {
    const T = TRAIL, s = T.seconds;
    const bent = Math.min(1, Math.max(0, (Math.abs(curl) - T.curlFrom) / (T.curlFull - T.curlFrom)));
    const hard = Math.min(1, Math.max(0, (power - T.powerFrom) / (T.powerFull - T.powerFrom)));
    this.window = style === 'panenka' ? s.panenka : Math.max(s.placed + (s.power - s.placed) * hard, s.placed + (s.curl - s.placed) * bent);
    const u = this.uniforms;
    u.uWidth.value = style === 'panenka' ? T.width.placed : T.width.placed + (T.width.power - T.width.placed) * hard;
    const perfect = timing === 'perfect';
    u.uColor.value.set(perfect ? T.colors.perfect : T.colors.plain).multiplyScalar(perfect ? 1.9 : 1.4);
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
    if (this.count === 0) this.since = time;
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
    const shown = Math.min(this.window, time - this.since);
    let back = 1;
    for (let i = 1; i < POINTS; i++) {
      const t = time - (shown * i) / (POINTS - 1);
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
