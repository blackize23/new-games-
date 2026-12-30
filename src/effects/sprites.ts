import { AddEquation, Color, CustomBlending, DoubleSide, Float32BufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2, type Vector4 } from 'three';
import { BALL_GUARD, InstancePool } from './pool';

/** Flat pieces of light, air and dirt. */
export const SPRITE = { puff: 0, spark: 1, drop: 2, ring: 3, star: 4, runner: 5, scar: 6, skid: 7 } as const;
export type Sprite = (typeof SPRITE)[keyof typeof SPRITE];

/**
 * Everything about one sprite. `a` and `b` depend on the kind:
 * puff, ring, star: radius at birth and at the end · spark: half width and seconds of trail · drop: radius ·
 * runner: half width and length · scar, skid: half width and half length.
 * `v` is the velocity, except for rings (normal) and runners (direction).
 */
export class SpriteSpec {
  x = 0; y = 0; z = 0; vx = 0; vy = 0; vz = 0;
  life = 1; kind: Sprite = SPRITE.puff; a = 0.1; b = 0.3; angle = 0;
  gravity = 0; drag = 1; alpha = 1;
  /** 0 covers what is behind, 1 only adds light. */
  glow = 0;
  /** Impact clock: keeps running while a hit-stop freezes the rest. */
  impact = false;
  readonly tint = new Color();
}

const VERTEX = /* glsl */ `
attribute vec4 aFrom, aVel, aForm, aTint, aPhys;
uniform vec2 uTime;
varying vec2 vP; varying vec4 vTint; varying vec4 vInfo;
${BALL_GUARD}
const vec4 GONE = vec4(2.0, 2.0, 2.0, 1.0);
void main() {
  float impact = step(0.5, aPhys.w), age = mix(uTime.x, uTime.y, impact) - aFrom.w, life = aVel.w;
  vP = position.xy; vTint = aTint; vInfo = vec4(0.0);
  if (age < 0.0 || age >= life) { gl_Position = GONE; return; }
  float kind = aForm.z, k = age / life, alpha = aPhys.z, drag = aPhys.x;
  float f = (1.0 - exp(-drag * age)) / drag;
  float out3 = 1.0 - (1.0 - k) * (1.0 - k) * (1.0 - k);
  vec2 p = position.xy;
  vec3 v;
  if (kind < 2.5) {
    vec3 at = aFrom.xyz + aVel.xyz * f;
    at.y -= aPhys.y * (age - f) / drag;
    if (kind < 0.5) {
      float size = mix(aForm.x, aForm.y, out3);
      at.y = max(at.y, size * 0.55);
      v = (viewMatrix * vec4(at, 1.0)).xyz;
      alpha *= smoothstep(0.0, 0.06, k) * pow(1.0 - k, 1.4) * smoothstep(0.4, 1.6, -v.z) * ballGuard(v, size * 0.6);
      // Wider than tall: dust spreads over the grass.
      v.xy += p * size * vec2(1.25, 0.8);
    } else if (kind < 1.5) {
      vec3 vel = aVel.xyz * exp(-drag * age);
      vel.y -= aPhys.y * f;
      vec3 head = (viewMatrix * vec4(at, 1.0)).xyz;
      vec3 tail = (viewMatrix * vec4(at - vel * min(age, aForm.y), 1.0)).xyz;
      vec2 along = head.xy / -head.z - tail.xy / -tail.z;
      along = dot(along, along) < 1e-9 ? vec2(0.0, 1.0) : normalize(along);
      // Thinner than a pixel it would crawl: far sparks keep a minimum width.
      float w = max(aForm.x, -head.z * 0.0011);
      alpha *= (1.0 - k * k) * ballGuard(head, w);
      v = mix(tail, head, p.y * 0.5 + 0.5);
      v.xy += along * p.y * w + vec2(-along.y, along.x) * p.x * w;
    } else {
      at.y = max(at.y, 0.015);
      v = (viewMatrix * vec4(at, 1.0)).xyz;
      float size = max(aForm.x * (1.0 - 0.5 * k), -v.z * 0.0014);
      alpha *= (1.0 - k * k * k) * (0.55 + 0.45 * sin(age * 34.0 + aForm.w * 6.0)) * ballGuard(v, size);
      v.xy += p * size;
    }
  } else if (kind < 3.5) {
    vec3 n = normalize(aVel.xyz), u = normalize(abs(n.y) > 0.9 ? cross(n, vec3(0.0, 0.0, 1.0)) : cross(vec3(0.0, 1.0, 0.0), n)), w = cross(n, u);
    float r = mix(aForm.x, aForm.y, 1.0 - pow(1.0 - k, 4.0)) * 1.15;
    v = (viewMatrix * vec4(aFrom.xyz + (u * p.x + w * p.y) * r, 1.0)).xyz;
  } else if (kind < 4.5) {
    // Behind whatever was hit: the ball stays whole in the middle of its own flash.
    v = (viewMatrix * vec4(aFrom.xyz, 1.0)).xyz;
    v *= 1.0 + 0.24 / max(0.3, -v.z);
    float s = sin(aForm.w), c = cos(aForm.w), r = mix(aForm.x, aForm.y, out3);
    v.xy += mat2(c, s, -s, c) * p * r;
  } else if (kind < 5.5) {
    vec3 along = normalize(aVel.xyz), side = normalize(cross(along, vec3(0.0, 0.0, 1.0)));
    v = (viewMatrix * vec4(aFrom.xyz + along * (p.y * 0.5 + 0.5) * aForm.y + side * p.x * aForm.x, 1.0)).xyz;
  } else {
    float s = sin(aForm.w), c = cos(aForm.w);
    vec2 q = p * aForm.xy;
    v = (viewMatrix * vec4(aFrom.xyz + vec3(q.x * c + q.y * s, 0.0, -q.x * s + q.y * c), 1.0)).xyz;
    alpha *= 1.0 - smoothstep(0.85, 1.0, k);
  }
  vInfo = vec4(kind, k, alpha, aForm.w);
  gl_Position = projectionMatrix * vec4(v, 1.0);
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vP; varying vec4 vTint; varying vec4 vInfo;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
float ink(float d) { float aa = fwidth(d) * 0.75 + 1e-5; return 1.0 - smoothstep(-aa, aa, d); }
void main() {
  float kind = vInfo.x, k = vInfo.y, a = 0.0, r = length(vP);
  vec3 c = vTint.rgb;
  vec2 q = vP + vInfo.w * 17.0;
  if (kind < 0.5) {
    // Dust hangs in clumps and is lit from above.
    float n = 0.55 * noise(q * 2.1 + vec2(0.0, k * 0.7)) + 0.3 * noise(q * 5.3 + k) + 0.15 * noise(q * 11.0);
    // It thins from the edges and from inside, so no puff ever looks like a ball.
    a = smoothstep(0.9, 0.2, r + (n - 0.5) * 1.3) * smoothstep(0.18 + 0.4 * k, 0.62 + 0.3 * k, n + 0.35 * (1.0 - r));
    c *= 0.7 + 0.4 * smoothstep(-0.7, 0.8, vP.y + (n - 0.5) * 1.6);
  } else if (kind < 1.5) {
    a = exp(-vP.x * vP.x * 5.0) * smoothstep(-1.0, 1.0, vP.y) * smoothstep(1.0, 0.75, vP.y);
    c = mix(c, vec3(1.0), 0.75 * a * a);
  } else if (kind < 2.5) {
    a = smoothstep(1.0, 0.35, r);
    c = mix(c, vec3(1.0), smoothstep(0.6, 0.0, length(vP - vec2(-0.2, 0.25))));
  } else if (kind < 3.5) {
    // Four blades sweep around the blow, cut with the lean of the logo; a thin echo runs ahead.
    float d = r * 1.15, turn = atan(vP.y, vP.x) / 6.2831853 * 4.0 + vInfo.w + d * 0.75;
    float id = mod(floor(turn), 4.0), reach = (0.2 + 0.26 * hash(vec2(id, vInfo.w * 91.0))) * (1.0 - 0.45 * k), at = abs(fract(turn) - 0.5) / reach;
    // Brush strokes: each blade has its own length, is thick in the middle and gets thin fast.
    float w = (0.17 * pow(1.0 - k, 2.6) + 0.012) * sqrt(max(0.0, 1.0 - at * at));
    a = (ink(abs(d - 0.84) - w) * step(at, 1.0) + 0.3 * ink(abs(d - 0.98) - 0.007)) * (1.0 - k * k);
  } else if (kind < 4.5) {
    // Two long leaning blades and two short ones.
    vec2 s = vec2(vP.x - vP.y * 0.325, vP.y);
    float cross_ = sqrt(abs(s.x) * 1.9) + sqrt(abs(s.y));
    vec2 t = vec2(vP.x + vP.y, vP.y - vP.x) * 1.15;
    float small = sqrt(abs(t.x) * 1.6) + sqrt(abs(t.y) * 1.6);
    a = max(smoothstep(1.0, 0.78, cross_), 0.8 * smoothstep(1.0, 0.8, small)) * (1.0 - k) + 0.25 * exp(-r * r * 9.0) * (1.0 - k);
  } else if (kind < 5.5) {
    // Light running along the woodwork, with a tail.
    float y = vP.y * 0.5 + 0.5, head = 1.18 * (1.0 - (1.0 - k) * (1.0 - k)), lag = head - y;
    float run = smoothstep(-0.03, 0.0, lag) * exp(-max(lag, 0.0) * 5.5);
    a = run * (exp(-vP.x * vP.x * 22.0) + 0.28 * exp(-vP.x * vP.x * 3.5)) * (1.0 - k * k * k) * smoothstep(1.0, 0.7, abs(vP.x));
    c = mix(c, vec3(1.0), 0.6 * exp(-vP.x * vP.x * 60.0) * run);
  } else {
    bool skid = kind > 6.5;
    float n = noise(q * vec2(4.0, skid ? 1.2 : 3.0)), m = noise(q * vec2(11.0, skid ? 2.5 : 8.0));
    float edge = r + (n - 0.5) * 0.7 + (m - 0.5) * 0.35;
    a = smoothstep(0.86, 0.6, edge) * (skid ? 0.35 + 0.65 * smoothstep(0.35, 0.75, m) : 1.0);
    // The lip of torn turf catches the light on the far side.
    float lip = smoothstep(0.55, 0.72, edge) * (skid ? 0.3 : 1.0);
    c = mix(c * (0.55 + 0.7 * m), vec3(0.22, 0.30, 0.07) * (0.6 + 0.8 * m), lip);
  }
  a *= vInfo.z;
  if (a < 0.004) discard;
  gl_FragColor = vec4(c * a, a * (1.0 - vTint.a));
}`;

/** Dust, sparks, water, rings, flashes and marks: one transparent draw call for all of them. */
export class SpriteField {
  readonly mesh: Mesh;
  readonly spec = new SpriteSpec();
  private readonly pool: InstancePool;
  /** Presentation clock and impact clock. */
  private readonly time = { value: new Vector2() };

  constructor(size: number, marks: number, ball: { value: Vector4 }) {
    const position = new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3);
    this.pool = new InstancePool({ position, index: [0, 1, 2, 2, 1, 3] }, size + marks, marks);
    this.mesh = new Mesh(this.pool.geometry, new ShaderMaterial({
      name: 'effects-sprites', uniforms: { uTime: this.time, uBall: ball }, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      transparent: true, depthWrite: false, side: DoubleSide, fog: false, toneMapped: false,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    this.mesh.name = 'effects-sprites';
    this.mesh.renderOrder = 6;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
  }

  /** Show the sprite described by `spec`. */
  add(): void { const s = this.spec; this.write(this.pool.take(this.time.value.x + s.life), s.impact ? this.time.value.y : this.time.value.x); }
  /** The same for something that stays until the next kick. */
  mark(): void { this.write(this.pool.takeMark(), this.time.value.x); }

  /** Move both clocks before spawning: presentation and impact. */
  tick(now: Float64Array): void { const t = this.time.value; t.x = now[0]!; t.y = now[1]!; }
  commit(now: Float64Array): void { this.pool.commit(now); }
  clear(): void { this.pool.clear(); }
  /** Drop everything in the air and keep the marks on the grass. */
  settle(): void { this.pool.settle(); }
  get capacity(): number { return this.pool.size; }
  dispose(): void { this.pool.geometry.dispose(); (this.mesh.material as ShaderMaterial).dispose(); }

  private write(offset: number, born: number): void {
    const s = this.spec;
    const { data } = this.pool;
    let o = offset;
    data[o++] = s.x; data[o++] = s.y; data[o++] = s.z; data[o++] = born;
    data[o++] = s.vx; data[o++] = s.vy; data[o++] = s.vz; data[o++] = s.life;
    data[o++] = s.a; data[o++] = s.b; data[o++] = s.kind; data[o++] = s.angle;
    data[o++] = s.tint.r; data[o++] = s.tint.g; data[o++] = s.tint.b; data[o++] = s.glow;
    data[o++] = s.drag; data[o++] = s.gravity; data[o++] = s.alpha; data[o] = s.impact ? 1 : 0;
  }
}
