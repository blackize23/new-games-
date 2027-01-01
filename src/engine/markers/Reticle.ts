import { Mesh, Vector3, type Camera, type PlaneGeometry, type ShaderMaterial } from 'three';
import type { MeterState, Vec2 } from '../../core/contracts';
import { GOAL } from '../../core/constants';
import { TUNING } from '../../gameplay/tuning';
import { overlay } from '../../shaders/post/overlay';
import { markerMaterial, markerQuad, trackPixelRatio } from './sdf';

/** Layout of the dial, in units of the reticle size. The sweet zone is centred on twelve o'clock whatever its width. */
export const DIAL = {
  /** Radius of the middle of the band. */
  radius: 0.82,
  /** Share of the full turn the whole meter takes, clockwise. */
  turn: 0.86,
} as const;

/** Half size of the quad in reticle units: room for the head, the zone, the pulse and the growth on small screens. */
const SPAN = 2.05;
/** The dial is never smaller than this many CSS pixels in radius, up to a growth that still leaves the keeper in sight. */
const MIN_RADIUS = 46;
const MAX_GROWTH = 1.35;
/** Outer edge of the dial in reticle units (head included), and the least room it leaves to the sides of the screen, in CSS pixels. */
const RIM = 1.02;
const MARGIN = 6;
/** Size of the reticle whose corners frame a whole goalkeeper at rest, and how far from him (metres) they have closed on the aim. */
const FIGURE_SIZE = 1.44;
const REST: Readonly<Vec2> = { x: 0, y: 1 };
const OPEN_WITHIN = 0.3;
const CLOSED_BEYOND = 1.05;
/** Where the dial waits when two players share the screen: over the bar, so that it says when but not where. */
const SHARED_SPOT: Readonly<Vec2> = { x: 0, y: GOAL.height + 0.85 };

/** How far the dial has to move sideways, in CSS pixels, so that it stays whole on a screen `width` wide. */
export function dialShift(centre: number, radius: number, width: number, margin = MARGIN): number {
  if (radius * 2 + margin * 2 > width) return 0;
  return Math.min(0, width - margin - (centre + radius)) + Math.max(0, margin - (centre - radius));
}
/** 1 while the aim of a goalkeeper rests on his own body, 0 once it has left it. */
export function frameOpen(at: Readonly<Vec2>): number {
  const t = Math.min(1, Math.max(0, (CLOSED_BEYOND - Math.hypot(at.x - REST.x, at.y - REST.y)) / (CLOSED_BEYOND - OPEN_WITHIN)));
  return t * t * (3 - 2 * t);
}

const DECL = 'uniform float uAlpha, uAim, uValue, uMeter, uPerfect, uPanenka, uPulse, uKeeper, uDot, uHalf, uOpen; uniform vec2 uSweet;';
const BODY = /* glsl */ `
  vec2 p = vP * ${SPAN};
  float unit = pixel(p);
  float px = unit * uDot; // one CSS pixel
  float grow = clamp(px * ${MIN_RADIUS}.0 / ${DIAL.radius}, 1.0, ${MAX_GROWTH});
  p /= grow; unit /= grow; px /= grow;
  // Near the edge of the screen the dial steps inwards and the aim stays where it is.
  vec2 a = p + vec2(uHalf * px, 0.0);
  p.x -= uHalf * px;
  float T = max(0.066, 2.8 * px); // half stroke of the band
  float O = max(0.042, 1.8 * px); // dark outline
  const float R = ${DIAL.radius};

  // g is the meter value of this direction: linear, with the middle of the sweet zone straight up.
  float mid = 0.5 * (uSweet.x + uSweet.y);
  float t = atan(p.x, p.y) / 6.2831853;
  float past = (1.0 - mid) * ${DIAL.turn};
  t -= step(past + 0.5 * (1.0 - ${DIAL.turn}), t);
  t += step(t, past + 0.5 * (1.0 - ${DIAL.turn}) - 1.0);
  float g = mid + t / ${DIAL.turn};
  float arc = 6.2831853 * R * ${DIAL.turn}; // length of the whole meter
  float band = abs(length(p) - R);
  float ends = max(-g, g - 1.0) * arc;
  float outside = max(uSweet.x - g, g - uSweet.y) * arc;
  float track = max(max(band - T, ends), O * 0.8 - outside);
  float zone = max(band - T * 1.75, outside);
  float full = (g - uValue) * arc;
  float hot = step(uSweet.x, uValue) * step(uValue, uSweet.y);
  float late = step(uSweet.y, g);

  put(col, min(max(band - T, ends), zone) - O, CARBON, 0.88 * uMeter, unit);
  put(col, max(track, band - T * mix(1.0, 0.55, late)), mix(WHITE, DANGER, late), mix(0.14, 0.75, late) * uMeter, unit);
  put(col, max(track, full), mix(mix(WHITE, LIME, hot), DANGER, step(uSweet.y, uValue)), uMeter, unit);
  put(col, zone, LIME, uMeter, unit);
  float head = max(abs(full) - max(0.036, 1.6 * px), band - T * 2.5);
  put(col, head - O, CARBON, uMeter, unit);
  put(col, head, WHITE, uMeter, unit);

  // The aim: open corners that frame what is behind them, and one mark.
  vec2 q = lean(a);
  float heavy = T * mix(1.8, 1.3, uMeter) * mix(1.0, 0.5, uOpen);
  float corners = brackets(q, mix(0.64, 0.42, uMeter), mix(mix(0.25, 0.20, uMeter), 0.15, uOpen), heavy);
  float mark = (abs(q.x) + abs(q.y) - max(0.09, 4.4 * px)) * 0.707;
  // Panenka: the mark turns into a double chevron that rises.
  float chevron = min(max(abs(q.y - 0.12 + abs(q.x) * 0.62) - 0.07, abs(q.x) - 0.28), max(abs(q.y + 0.14 + abs(q.x) * 0.62) - 0.07, abs(q.x) - 0.28));
  // A goalkeeper only needs the area: the mark would sit on his own shirt number.
  float shapes = min(corners, mix(mix(mark, chevron, uPanenka), 1e3, uKeeper));
  put(col, shapes - O, CARBON, 0.88 * uAim, unit);
  put(col, shapes, mix(WHITE, LIME, max(uPerfect, uPanenka)), uAim, unit);

  float wave = max(abs(length(p) - R - T - uPulse * 0.42) - 0.035 * (1.0 - uPulse), ends);
  put(col, wave, LIME, step(0.001, uPulse) * (1.0 - uPulse) * uPerfect, unit);
  col.a *= uAlpha;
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
  /** The goalkeeper is a person on the same screen: from the first stride only the dial is drawn, away from the aim. */
  shared?: boolean;
}

/** Aim corners and the run-up dial around them. Drawn over everything, one draw call. */
export class Reticle {
  readonly object: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly u: Record<string, { value: number }>;
  private readonly sweet = { x: 0, y: 1 };
  private readonly probe = new Vector3();
  private size = 1;
  private alpha = 0;
  private gauge = 0;
  private pulse = 0;
  private hold = 0;
  private wasReleased = false;

  constructor() {
    const uDot = { value: 1 };
    const uniforms = {
      uAlpha: { value: 0 }, uAim: { value: 1 }, uValue: { value: 0 }, uMeter: { value: 0 }, uPerfect: { value: 0 }, uPanenka: { value: 0 },
      uPulse: { value: 0 }, uKeeper: { value: 0 }, uHalf: { value: 0 }, uOpen: { value: 0 }, uDot, uSweet: { value: this.sweet },
    };
    this.u = uniforms as unknown as Record<string, { value: number }>;
    this.object = new Mesh(markerQuad(), markerMaterial(uniforms, DECL, BODY, false));
    this.object.renderOrder = 50;
    this.object.name = 'reticle';
    overlay(this.object);
    this.object.frustumCulled = false;
    trackPixelRatio(this.object, uDot, (camera, width) => this.fit(camera, width));
  }

  /** Keep the dial whole on narrow screens. The quad stands half way between the dial and the aim, so that it covers both. */
  private fit(camera: Camera, width: number): void {
    const { position, matrixWorld } = this.object;
    let half = 0;
    if (this.gauge > 0.01 && this.u.uAim!.value === 1) {
      const x = (this.probe.copy(position).project(camera).x + 1) * width / 2;
      this.probe.copy(position).x += 1;
      const metre = (this.probe.project(camera).x + 1) * width / 2 - x;
      const unit = metre * this.size;
      const grow = Math.min(MAX_GROWTH, Math.max(1, MIN_RADIUS / DIAL.radius / unit));
      half = dialShift(x, RIM * grow * unit, width) / 2;
      matrixWorld.elements[12] = position.x + half / metre;
    }
    this.u.uHalf!.value = half;
  }

  /** Meter interval painted as the sweet zone, in the units of `MeterState.value`. */
  get zone(): { min: number; max: number } { return { min: this.sweet.x * TUNING.meter.max, max: this.sweet.y * TUNING.meter.max }; }
  /** The dial is showing a release inside the zone. */
  get perfect(): boolean { return this.u.uPerfect!.value === 1; }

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
    const secret = i.shared === true && charging === 1;
    this.alpha += (show - this.alpha) * (1 - Math.exp(-dt / (show ? 0.05 : 0.08)));
    // The dial jumps to its shared spot at once: it must not travel from the aim.
    this.gauge = secret ? charging : this.gauge + (charging - this.gauge) * (1 - Math.exp(-dt / 0.06));
    this.object.visible = this.alpha > 0.01;
    if (!this.object.visible) return;
    u.uAlpha!.value = this.alpha;
    u.uAim!.value = secret ? 0 : 1;
    u.uMeter!.value = this.gauge;
    u.uPulse!.value = this.pulse;
    u.uKeeper!.value = i.keeper ? 1 : 0;
    u.uPanenka!.value = i.panenka && !secret ? 1 : 0;
    if (m) { u.uValue!.value = m.value / max; this.sweet.x = m.sweetMin / max; this.sweet.y = m.sweetMax / max; }
    const at = secret ? SHARED_SPOT : i.at;
    this.object.position.set(at.x, at.y, 0.02);
    // A goalkeeper at rest is framed whole, his number and the kicker behind him in the clear; the frame closes as the aim leaves him.
    const open = i.keeper ? frameOpen(at) : 0;
    u.uOpen!.value = open;
    this.size = i.size + (Math.max(i.size, FIGURE_SIZE) - i.size) * open;
    const s = this.size * SPAN;
    this.object.scale.set(i.mirrored ? -s : s, s, 1);
  }

  dispose(): void { this.object.geometry.dispose(); this.object.material.dispose(); }
}
