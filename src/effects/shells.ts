import { AdditiveBlending, Color, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector4 } from 'three';
import { Dice } from './ballistics';
import { BURN, CLIMB, lastOf, PALETTE, SHAPE, SHELL_LIFE, SHELLS, type Shell } from './programme';

/** Shells that may be in the sky at once. */
const SLOTS = 36;
/** What an instance is: a spark, the light of the blast, or smoke that catches it. */
const SPARK = 0, BLAST = 1, SMOKE = 2;
/** How much thicker the sparks over the stand behind the goal are. */
const BOLD = 1.1;
/** Puffs of smoke of a shell. */
const PUFFS = 3;

const VERTEX = /* glsl */ `
attribute vec4 aSpark; attribute vec2 aOwn;
uniform float uTime, uCalm; uniform vec4 uShell[${SLOTS}], uLook[${SLOTS}], uInk[${SLOTS}]; uniform vec3 uInks[4];
varying vec2 vP; varying vec4 vC; varying float vKind;
const vec4 GONE = vec4(2.0, 2.0, 2.0, 1.0);
void main() {
  int slot = int(aOwn.x + 0.5);
  vec4 shell = uShell[slot], look = uLook[slot], ink = uInk[slot];
  float age = uTime - shell.w, kind = aSpark.w, n = aSpark.x, a1 = aSpark.y, a2 = aSpark.z;
  vP = position.xy; vC = vec4(0.0); vKind = kind;
  gl_Position = GONE;
  if (age > ${SHELL_LIFE.toFixed(2)} || (age < 0.0 && (ink.w < 0.5 || age < -${CLIMB.toFixed(2)} || kind > 0.5 || n > 0.0))) return;
  vec3 first = uInks[int(ink.x + 0.5)], heart = uInks[int(ink.y + 0.5)];
  vec3 head, tail; float width = 0.17, light = 1.0; vec3 tint = first;
  if (age < 0.0) {
    // It climbs, slower and slower, with a tail of gold.
    float k = 1.0 + age / ${CLIMB.toFixed(2)}, k0 = max(0.0, k - 0.28);
    vec3 from = vec3(shell.x * 0.96, shell.y * 0.35, shell.z * 0.96);
    head = mix(from, shell.xyz, 1.0 - (1.0 - k) * (1.0 - k)); tail = mix(from, shell.xyz, 1.0 - (1.0 - k0) * (1.0 - k0));
    light = 0.55 * (1.0 - 0.6 * k); tint = uInks[${PALETTE.gold}]; width = 0.16;
  } else if (look.x > 2.5) {
    // A fountain of sparks on the grass: each of them leaves at its own moment, as long as it burns.
    if (kind > 0.5) return;
    float v = look.y * (0.72 + 0.4 * a1), life = v / 9.8 * (1.1 + 0.5 * a2), t = mod(age + n * life, life), left = age - t;
    if (left < 0.0 || left > ${BURN.toFixed(2)}) return;
    float turn = a2 * 6.2831853, dying = 1.0 - 0.55 * smoothstep(${(BURN * 0.55).toFixed(2)}, ${BURN.toFixed(2)}, left);
    vec3 away = vec3(cos(turn), 0.0, sin(turn)) * v * 0.2 * sqrt(fract(a1 * 17.0)) + vec3(0.0, v * dying, 0.0);
    float t0 = max(0.0, t - 0.06);
    head = shell.xyz + away * t - vec3(0.0, 4.9 * t * t, 0.0); tail = shell.xyz + away * t0 - vec3(0.0, 4.9 * t0 * t0, 0.0);
    head.y = max(head.y, 0.02); tail.y = max(tail.y, 0.02);
    tint = mix(vec3(1.0, 0.78, 0.4), first * vec3(1.0, 0.8, 0.6), smoothstep(0.05, 0.6, t / life)); width = 0.032; light = 1.15 * (1.0 - t / life);
  } else if (kind < 0.5) {
    bool willow = look.x > 0.5 && look.x < 1.5, ring = look.x > 1.5, core = a2 > (ring ? 0.78 : 0.74);
    float life = (willow ? 3.4 : 2.3) * (0.72 + 0.28 * a1);
    if (age > life) return;
    float h = 1.0 - 2.0 * n, turn = n * 2017.0 + look.w * 40.0, r = sqrt(max(0.0, 1.0 - h * h));
    vec3 dir = vec3(r * cos(turn), h, r * sin(turn));
    if (ring && !core) { float q = n * 62.831853; vec3 u = normalize(vec3(0.9, 0.35 * sin(look.w * 20.0), 0.3)), w = normalize(cross(u, vec3(0.2, 0.5, 1.0))); dir = u * cos(q) + w * sin(q); }
    float reach = look.y * (core ? 0.42 : ring ? 1.0 : 0.86 + 0.14 * a1);
    // It opens at once, hangs, and falls.
    float drag = willow ? 1.5 : 2.3, back = willow ? 0.34 : 0.13, sink = willow ? 2.6 : 2.0;
    float t0 = max(0.0, age - back * smoothstep(0.0, 0.3, age));
    head = shell.xyz + dir * reach * (1.0 - exp(-drag * age)) - vec3(0.0, sink * (age - (1.0 - exp(-drag * age)) / drag), 0.0);
    tail = shell.xyz + dir * reach * (1.0 - exp(-drag * t0)) - vec3(0.0, sink * (t0 - (1.0 - exp(-drag * t0)) / drag), 0.0);
    float k = age / life;
    tint = core ? heart : first;
    // White from the blast, then its colour, and embers at the end.
    tint = mix(vec3(1.0, 0.95, 0.85), tint, smoothstep(0.0, 0.22, age));
    tint = mix(tint, uInks[${PALETTE.gold}] * vec3(1.0, 0.72, 0.5), 0.6 * smoothstep(0.62, 1.0, k));
    float twinkle = mix(1.0, 0.25 + 0.75 * step(0.45, fract(sin(floor(uTime * 11.0) + a1 * 311.0) * 43758.5)), smoothstep(0.55, 0.8, k) * (1.0 - uCalm));
    light = (1.0 - k * k) * twinkle * 1.9;
    width *= (1.0 + 0.5 * (1.0 - k)) * look.z;
  } else {
    float blast = step(kind, 1.5), k = age / (blast > 0.5 ? 0.7 : 3.2);
    if (k >= 1.0 || (blast > 0.5 && uCalm > 0.5)) return;
    vec3 at = shell.xyz + (1.0 - blast) * (vec3(a1 - 0.5, 0.5 * a2 - 0.35, n - 0.5) * look.y * 1.3 + vec3(0.9, 0.25, 0.3) * age);
    vec4 v = viewMatrix * vec4(at, 1.0);
    v.xy += position.xy * look.y * mix(0.55 + 0.4 * sqrt(k), 1.25, blast);
    gl_Position = projectionMatrix * v;
    vec3 lit = mix(first, vec3(dot(first, vec3(0.33))), 0.25);
    vC = vec4(mix(lit, vec3(1.0, 0.95, 0.85), 0.25 * blast), 1.0) * (blast > 0.5 ? 0.28 * (1.0 - k) * (1.0 - k) * smoothstep(0.0, 0.1, k) : 0.1 * smoothstep(0.0, 0.08, k) * pow(1.0 - k, 1.5));
    vP = position.xy; vC.a = a1 * 20.0;
    return;
  }
  vec3 h3 = (viewMatrix * vec4(head, 1.0)).xyz, t3 = (viewMatrix * vec4(tail, 1.0)).xyz;
  if (h3.z > -1.0 || t3.z > -1.0) return;
  vec2 way = h3.xy / -h3.z - t3.xy / -t3.z;
  way = dot(way, way) < 1e-9 ? vec2(0.0, 1.0) : normalize(way);
  // Never thinner than a pixel and a half: far sparks must not crawl.
  float w = max(width, -h3.z * 0.0021);
  vec3 v = mix(t3, h3, position.y * 0.5 + 0.5);
  v.xy += way * position.y * w + vec2(-way.y, way.x) * position.x * w;
  gl_Position = projectionMatrix * vec4(v, 1.0);
  vC = vec4(tint * light, 1.0);
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vP; varying vec4 vC; varying float vKind;
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(grain(i), grain(i + vec2(1.0, 0.0)), f.x), mix(grain(i + vec2(0.0, 1.0)), grain(i + 1.0), f.x), f.y); }
void main() {
  if (vKind < 0.5) {
    float a = exp(-vP.x * vP.x * 4.0) * smoothstep(-1.0, 0.9, vP.y) * smoothstep(1.0, 0.8, vP.y);
    gl_FragColor = vec4(mix(vC.rgb, vec3(dot(vC.rgb, vec3(0.4))), 0.35 * a * a) * a * 1.5, 1.0);
  } else {
    float r = dot(vP, vP);
    if (r > 1.0) discard;
    float soft = (1.0 - r) * (1.0 - r);
    if (vKind > 1.5) soft *= 0.25 + 1.1 * (0.65 * cloud(vP * 2.2 + vC.a) + 0.35 * cloud(vP * 5.1 - vC.a));
    gl_FragColor = vec4(vC.rgb * soft, 1.0);
  }
}`;

/** The fireworks of the ceremony: one draw call, and the processor only says which shells are in the sky. */
export class Shells {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  /** First and second colour of the club, gold and white, as light. */
  readonly inks = [new Color(), new Color(), new Color(1, 0.62, 0.2), new Color(1, 0.95, 0.86)] as const;
  private readonly shell = Array.from({ length: SLOTS }, () => new Vector4(0, 0, 0, 1e6));
  private readonly look = Array.from({ length: SLOTS }, () => new Vector4());
  private readonly ink = Array.from({ length: SLOTS }, () => new Vector4());
  private readonly uniforms;
  /** Last shell written, so that an idle sky writes nothing. */
  private written = -1;

  constructor(sparks: number) {
    const per = sparks + 1 + PUFFS, dice = new Dice(), own = new Float32Array(SLOTS * per * 2), spark = new Float32Array(SLOTS * per * 4);
    dice.seed(5);
    for (let i = 0; i < SLOTS * per; i++) {
      const n = i % per, kind = n < sparks ? SPARK : n === sparks ? BLAST : SMOKE;
      own[i * 2] = Math.floor(i / per);
      spark.set([kind === SPARK ? n / sparks : dice.next(), dice.next(), dice.next(), kind], i * 4);
    }
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    g.setAttribute('aSpark', new InstancedBufferAttribute(spark, 4));
    g.setAttribute('aOwn', new InstancedBufferAttribute(own, 2));
    g.instanceCount = SLOTS * per;
    this.uniforms = { uTime: { value: 0 }, uCalm: { value: 0 }, uShell: { value: this.shell }, uLook: { value: this.look }, uInk: { value: this.ink }, uInks: { value: this.inks } };
    this.mesh = new Mesh(g, new ShaderMaterial({
      name: 'ceremony-shells', uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, fog: false, toneMapped: false, blending: AdditiveBlending,
    }));
    this.mesh.name = 'ceremony-shells';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    // After the sky and before the crowd lets light through.
    this.mesh.renderOrder = 2.5;
    this.mesh.visible = false;
  }

  /** Move to a second of the song: load the shells of that moment and hide everything when the sky is empty. */
  tick(t: number, calm: boolean): void {
    this.uniforms.uTime.value = t;
    this.uniforms.uCalm.value = calm ? 1 : 0;
    let last = lastOf(SHELLS, t + CLIMB);
    // Those of the first salvo are not seen coming.
    while (last >= 0 && !SHELLS[last]!.climbs && SHELLS[last]!.at > t) last--;
    if (last !== this.written) {
      for (let i = Math.max(0, last - SLOTS + 1); i <= last; i++) this.load(SHELLS[i]!, i % SLOTS);
      this.written = last;
    }
    this.mesh.visible = last >= 0 && t < SHELLS[last]!.at + SHELL_LIFE;
  }

  /** Empty sky. */
  clear(): void {
    this.mesh.visible = false;
    this.written = -1;
    for (const s of this.shell) s.w = 1e6;
  }

  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }

  private load(s: Shell, slot: number): void {
    this.shell[slot]!.set(s.x, s.y, s.z, s.at);
    // Those behind the goal are seen by lenses that look at a face: out of focus, only bold strokes survive.
    this.look[slot]!.set(s.shape, s.size * (s.shape === SHAPE.willow ? 1.15 : 1), s.z < 0 ? BOLD : 1, s.seed);
    this.ink[slot]!.set(s.tint, s.heart, 0, s.climbs ? 1 : 0);
  }
}
