import { AddEquation, Color, CustomBlending, DoubleSide, Float32BufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2 } from 'three';
import { GUARD, InstancePool, type Guard } from './pool';

/** Flat pieces of light, air and dirt. */
export const SPRITE = { puff: 0, spark: 1, ring: 2, glow: 3, runner: 4, scar: 5, skid: 6 } as const;
export type Sprite = (typeof SPRITE)[keyof typeof SPRITE];

/**
 * Everything about one sprite. `a` and `b` depend on the kind:
 * puff, ring, glow: radius at birth and at the end · spark: half width and seconds of trail ·
 * runner: half width and length · scar, skid: half width and half length.
 * `v` is the velocity, except for rings (normal), glows (normal, or zero to face the lens) and runners (direction).
 */
export class SpriteSpec {
  x = 0; y = 0; z = 0; vx = 0; vy = 0; vz = 0;
  life = 1; kind: Sprite = SPRITE.puff; a = 0.1; b = 0.3; angle = 0;
  gravity = 0; drag = 1; alpha = 1;
  /** 0 covers what is behind, 1 only adds light. */
  glow = 0;
  /** Impact clock: light goes off in real time, whatever a hit-stop, a slow motion or a replay do to the rest. */
  impact = false;
  readonly tint = new Color();
}

const VERTEX = /* glsl */ `
attribute vec4 aFrom, aVel, aForm, aTint, aPhys;
uniform vec2 uTime;
varying vec2 vP; varying vec4 vTint, vInfo; varying vec3 vView;
${GUARD}
const vec4 GONE = vec4(2.0, 2.0, 2.0, 1.0);
/** Offset in the plane across n. */
vec3 across(vec3 n, vec2 p) {
  n = normalize(n);
  vec3 u = normalize(abs(n.y) > 0.9 ? cross(n, vec3(0.0, 0.0, 1.0)) : cross(vec3(0.0, 1.0, 0.0), n));
  return u * p.x + cross(n, u) * p.y;
}
void main() {
  float impact = step(0.5, aPhys.w), age = mix(uTime.x, uTime.y, impact) - aFrom.w, life = aVel.w;
  vP = position.xy; vTint = aTint; vInfo = vec4(0.0); vView = vec3(0.0);
  if (age < 0.0 || age >= life) { gl_Position = GONE; return; }
  float kind = aForm.z, k = age / life, alpha = aPhys.z, drag = aPhys.x;
  float f = (1.0 - exp(-drag * age)) / drag;
  float out3 = 1.0 - (1.0 - k) * (1.0 - k) * (1.0 - k);
  vec2 p = position.xy;
  vec3 v;
  if (kind < 1.5) {
    vec3 at = aFrom.xyz + aVel.xyz * f;
    at.y -= aPhys.y * (age - f) / drag;
    if (kind < 0.5) {
      float size = mix(aForm.x, aForm.y, out3);
      at.y = max(at.y, size * 0.45);
      v = (viewMatrix * vec4(at, 1.0)).xyz;
      alpha *= smoothstep(0.0, 0.08, k) * pow(1.0 - k, 1.4) * smoothstep(0.5, 2.0, -v.z);
      // Wider than tall: dust spreads over the grass.
      v.xy += p * size * vec2(1.3, 0.75);
    } else {
      vec3 vel = aVel.xyz * exp(-drag * age);
      vel.y -= aPhys.y * f;
      at.y = max(at.y, 0.01);
      vec3 head = (viewMatrix * vec4(at, 1.0)).xyz;
      vec3 tail = (viewMatrix * vec4(at - vel * min(age, aForm.y), 1.0)).xyz;
      vec2 along = head.xy / -head.z - tail.xy / -tail.z;
      along = dot(along, along) < 1e-9 ? vec2(0.0, 1.0) : normalize(along);
      // Thinner than a pixel it would crawl: far sparks keep a minimum width and pay for it with light.
      float w = max(aForm.x, -head.z * 0.0011);
      alpha *= (1.0 - k * k) * smoothstep(0.4, 1.5, -head.z) * mix(1.0, aForm.x / w, 0.6);
      v = mix(tail, head, p.y * 0.5 + 0.5);
      v.xy += along * p.y * w + vec2(-along.y, along.x) * p.x * w;
    }
  } else if (kind < 2.5) {
    float r = mix(aForm.x, aForm.y, 1.0 - pow(1.0 - k, 4.0)) * 1.15;
    v = (viewMatrix * vec4(aFrom.xyz + across(aVel.xyz, p) * r, 1.0)).xyz;
  } else if (kind < 3.5) {
    float r = mix(aForm.x, aForm.y, out3);
    if (dot(aVel.xyz, aVel.xyz) > 0.01) v = (viewMatrix * vec4(aFrom.xyz + across(aVel.xyz, p) * r, 1.0)).xyz;
    else {
      // Behind whatever was hit: the ball stays whole in the middle of its own flash, and once it has flown past it shows through.
      v = (viewMatrix * vec4(aFrom.xyz, 1.0)).xyz;
      v *= 1.0 + 0.32 / max(0.3, -v.z);
      v.xy += p * r;
    }
  } else if (kind < 4.5) {
    // It begins half a width before the point, so that its first end is round. y counts from the point, 1 is the far end.
    vec3 along = normalize(aVel.xyz), side = normalize(cross(along, vec3(0.0, 0.0, 1.0)));
    vP.y = mix(-aForm.x / aForm.y, 1.0, p.y * 0.5 + 0.5);
    v = (viewMatrix * vec4(aFrom.xyz + along * vP.y * aForm.y + side * p.x * aForm.x, 1.0)).xyz;
  } else {
    float s = sin(aForm.w), c = cos(aForm.w);
    vec2 q = p * aForm.xy;
    v = (viewMatrix * vec4(aFrom.xyz + vec3(q.x * c + q.y * s, 0.0, -q.x * s + q.y * c), 1.0)).xyz;
    alpha *= 1.0 - smoothstep(0.85, 1.0, k);
  }
  vInfo = vec4(kind, k, alpha, kind > 3.5 && kind < 4.5 ? aForm.y / aForm.x : aForm.w);
  vView = v;
  gl_Position = projectionMatrix * vec4(v, 1.0);
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vP; varying vec4 vTint, vInfo; varying vec3 vView;
${GUARD}
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
/** Height of this point over the grass: what stands on it must not end in a cut. */
float height() { return dot(viewMatrix[1].xyz, vView) + cameraPosition.y; }
void main() {
  float kind = vInfo.x, k = vInfo.y, a = 0.0, r = length(vP);
  vec3 c = vTint.rgb;
  vec2 q = vP + vInfo.w * 17.0;
  if (kind < 0.5) {
    // Dust hangs in clumps and is lit from above.
    float n = 0.55 * noise(q * 2.1 + vec2(0.0, k * 0.7)) + 0.3 * noise(q * 5.3 + k) + 0.15 * noise(q * 11.0);
    // It thins from the edges and from inside, so no puff ever looks like a ball.
    a = smoothstep(0.95, 0.1, r + (n - 0.5) * 1.3) * smoothstep(0.18 + 0.4 * k, 0.7 + 0.3 * k, n + 0.35 * (1.0 - r)) * smoothstep(0.0, 0.07, height());
    c *= 0.7 + 0.4 * smoothstep(-0.7, 0.8, vP.y + (n - 0.5) * 1.6);
    a *= guard(vView, 0.0);
  } else if (kind < 1.5) {
    a = exp(-vP.x * vP.x * 5.0) * smoothstep(-1.0, 1.0, vP.y) * smoothstep(1.0, 0.75, vP.y);
    c = mix(c, vec3(1.0), 0.6 * a * a);
    a *= guard(vView, 0.0);
  } else if (kind < 2.5) {
    // Four blades sweep around the blow, cut with the lean of the logo.
    float d = r * 1.15, turn = atan(vP.y, vP.x) / 6.2831853 * 4.0 + vInfo.w + d * 0.75;
    float id = mod(floor(turn), 4.0), reach = (0.2 + 0.26 * hash(vec2(id, vInfo.w * 91.0))) * (1.0 - 0.45 * k), at = abs(fract(turn) - 0.5) / reach;
    // Brush strokes: each blade has its own length, is thick in the middle and gets thin fast.
    float w = (0.1 * pow(1.0 - k, 2.2) + 0.014) * max(0.0, 1.0 - at * at), off = abs(d - 0.84) / (w + fwidth(d));
    a = smoothstep(1.0, 0.35, off) * step(at, 1.0) * (1.0 - k * k) * faceGuard(vView, 0.0) * smoothstep(0.0, 0.05, height());
  } else if (kind < 3.5) {
    // A lamp that goes off for an instant: a white heart, a wide soft skirt and no edge anywhere.
    float soft = max(0.0, 1.0 - r * r), turn = atan(vP.y, vP.x);
    float rays = 0.82 + 0.18 * sin(turn * 3.0 + vInfo.w * 40.0) * sin(turn * 5.0 - vInfo.w * 23.0);
    // The ball stands in the middle: the light has to be alive where it ends.
    float heart = exp(-r * r * 9.0);
    a = soft * soft * exp(-r * r * 1.6 / rays) * pow(1.0 - k, 1.6) * guard(vView, 0.0) * smoothstep(0.0, 0.16, height());
    c = mix(c, vec3(1.0) * max(c.r, c.g), 0.7 * heart);
  } else if (kind < 4.5) {
    // The tube lights up where it is nearest to the blow, then the light runs away along it.
    float y = max(vP.y, 0.0), cap = min(vP.y, 0.0) * vInfo.w, d2 = vP.x * vP.x + cap * cap;
    float head = 1.18 * (1.0 - (1.0 - k) * (1.0 - k)), lag = head - y;
    float run = smoothstep(-0.03, 0.0, lag) * exp(-max(lag, 0.0) * 5.5) * (1.0 - k * k * k);
    float lit = (1.0 - k) * (1.0 - k) * exp(-y * 3.0);
    a = max(run, lit) * (exp(-d2 * 22.0) + 0.22 * exp(-d2 * 3.5)) * smoothstep(1.0, 0.3, d2) * smoothstep(1.0, 0.9, y);
    c = mix(c, vec3(1.0), 0.6 * exp(-d2 * 60.0) * max(run, lit));
  } else {
    bool skid = kind > 5.5;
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

/** Dust, sparks, rings, flashes and marks: one transparent draw call for all of them. */
export class SpriteField {
  readonly mesh: Mesh;
  readonly spec = new SpriteSpec();
  private readonly pool: InstancePool;
  /** Presentation clock and impact clock. */
  private readonly time = { value: new Vector2() };

  constructor(size: number, marks: number, guard: Guard) {
    const position = new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3);
    this.pool = new InstancePool({ position, index: [0, 1, 2, 2, 1, 3] }, size + marks, marks);
    this.mesh = new Mesh(this.pool.geometry, new ShaderMaterial({
      name: 'effects-sprites', uniforms: { uTime: this.time, uBall: guard.ball, uFace: guard.face }, vertexShader: VERTEX, fragmentShader: FRAGMENT,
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
