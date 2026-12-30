import { Mesh, type PlaneGeometry, type ShaderMaterial } from 'three';
import type { MeterState, Vec2 } from '../../core/contracts';
import { TUNING } from '../../gameplay/tuning';
import { markerMaterial, markerQuad } from './sdf';

const DECL = 'uniform float uAlpha, uValue, uMeter, uPerfect, uPanenka, uPulse, uKeeper; uniform vec2 uSweet;';
/** The gauge opens 270° around the aim, starting at the lower left. */
const BODY = /* glsl */ `
  float grow = 1.0 + 0.10 * uPulse;
  vec2 p = vP / grow;
  vec2 q = lean(p);
  float open = mix(0.36, 0.29, uMeter);
  float line = mix(brackets(q, open, 0.17, 0.052), brackets(vec2(q.x, abs(q.y)), open, 0.10, 0.075), uKeeper);
  float dotD = abs(q.x) + abs(q.y) - 0.06;
  float shapes = min(line, dotD);
  // Panenka: the square turns into a rising chevron.
  float chev = max(abs(q.y - 0.16 + abs(q.x) * 0.62) - 0.055, abs(q.x) - 0.32);
  float chev2 = max(abs(q.y + 0.10 + abs(q.x) * 0.62) - 0.055, abs(q.x) - 0.32);
  shapes = mix(shapes, min(chev, chev2), step(0.5, uPanenka));
  float r = length(p);
  float ang = atan(-p.x, -p.y);
  float turn = (ang + 3.14159265) / 6.2831853;
  // turn runs 0..1 clockwise from the top; the gauge uses the 270 degrees that leave the bottom open.
  float g = fract(turn + 0.375) / 0.75;
  float ring = abs(r - 0.70) - 0.055;
  float ticks = abs(fract(g * 27.0) - 0.5) - 0.40;
  float inside = step(0.0, g) * step(g, 1.0);
  float track = ink(ring) * inside * step(0.0, ticks + 0.36);
  float sweet = step(uSweet.x, g) * step(g, uSweet.y) * inside;
  float over = step(uSweet.y, g) * inside;
  float filled = step(g, uValue) * inside;
  vec3 tone = mix(WHITE, LIME, sweet);
  tone = mix(tone, DANGER, over * filled);
  float strength = mix(0.20, 1.0, filled);
  strength = mix(strength, max(strength, 0.62), sweet);
  strength = mix(strength, 0.30, over * (1.0 - filled));
  float wide = ink(abs(r - 0.70) - 0.085) * sweet;
  float gauge = max(track * strength, wide * mix(0.62, 1.0, filled)) * uMeter;
  // Head of the gauge: a blade crossing the ring.
  float head = ink(max(abs(g - uValue) * 3.3 - 0.018, abs(r - 0.70) - 0.13)) * inside * uMeter;
  vec3 aimTone = mix(WHITE, LIME, uPerfect);
  float a = ink(shapes);
  float halo = (1.0 - smoothstep(0.0, 0.07, shapes)) * 0.34;
  float back = max(halo, (1.0 - smoothstep(0.0, 0.05, abs(r - 0.70) - 0.085)) * 0.42 * inside * uMeter);
  vec3 rgb = CARBON;
  float al = back;
  rgb = mix(rgb, tone, gauge); al = max(al, gauge);
  rgb = mix(rgb, WHITE, head); al = max(al, head);
  rgb = mix(rgb, aimTone, a); al = max(al, a);
  float wave = ink(abs(r - 0.70 - uPulse * 0.28) - 0.02 * (1.0 - uPulse)) * step(0.01, uPulse) * (1.0 - uPulse) * uPerfect;
  rgb = mix(rgb, LIME, wave); al = max(al, wave);
  col = vec4(rgb, al * uAlpha);
`;

/** What the reticle needs each frame. */
export interface ReticleInput {
  /** Goal-plane position. */
  at: Vec2;
  visible: boolean;
  /** Half size in metres. */
  size: number;
  /** Camera looks from behind the goal. */
  mirrored: boolean;
  keeper: boolean;
  panenka: boolean;
  meter: MeterState | null;
}

/** Aim brackets with the run-up gauge around them. Drawn over everything, one draw call. */
export class Reticle {
  readonly object: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly u: Record<string, { value: number }>;
  private readonly sweet = { x: 0, y: 1 };
  private alpha = 0;
  private gauge = 0;
  private pulse = 0;
  private hold = 0;
  private wasReleased = false;

  constructor() {
    const uniforms = {
      uAlpha: { value: 0 }, uValue: { value: 0 }, uMeter: { value: 0 }, uPerfect: { value: 0 }, uPanenka: { value: 0 }, uPulse: { value: 0 },
      uKeeper: { value: 0 }, uSweet: { value: this.sweet },
    };
    this.u = uniforms as unknown as Record<string, { value: number }>;
    this.object = new Mesh(markerQuad(), markerMaterial(uniforms, DECL, BODY, false));
    this.object.renderOrder = 50;
    this.object.name = 'reticle';
    this.object.frustumCulled = false;
  }

  update(dt: number, i: ReticleInput): void {
    const u = this.u;
    const m = i.meter;
    const max = TUNING.meter.max;
    const released = m?.released ?? false;
    if (released && !this.wasReleased) { this.pulse = 0.001; this.hold = 0.55; u.uPerfect!.value = m!.value >= m!.sweetMin && m!.value <= m!.sweetMax ? 1 : 0; }
    if (!released) u.uPerfect!.value = 0;
    this.wasReleased = released;
    if (this.pulse > 0) { this.pulse += dt / 0.32; if (this.pulse >= 1) this.pulse = 0; }
    this.hold = Math.max(0, this.hold - dt);
    // After the release the result stays readable for half a second, then gets out of the way of the ball.
    const show = i.visible && (!released || this.hold > 0) ? 1 : 0;
    const charging = m !== null && (m.active || released) ? 1 : 0;
    this.alpha += (show - this.alpha) * (1 - Math.exp(-dt / (show ? 0.05 : 0.08)));
    this.gauge += (charging - this.gauge) * (1 - Math.exp(-dt / 0.06));
    this.object.visible = this.alpha > 0.01;
    if (!this.object.visible) return;
    u.uAlpha!.value = this.alpha;
    u.uMeter!.value = this.gauge;
    u.uPulse!.value = this.pulse;
    u.uKeeper!.value = i.keeper ? 1 : 0;
    u.uPanenka!.value = i.panenka ? 1 : 0;
    if (m) { u.uValue!.value = m.value / max; this.sweet.x = m.sweetMin / max; this.sweet.y = m.sweetMax / max; }
    this.object.position.set(i.at.x, i.at.y, 0.02);
    this.object.scale.set(i.mirrored ? -i.size : i.size, i.size, 1);
  }

  dispose(): void { this.object.geometry.dispose(); this.object.material.dispose(); }
}
