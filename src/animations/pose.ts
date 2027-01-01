import type { CharacterPose, ClipMarkers, ClipName, FaceExpression, PoseLayer, Vec3 } from '../core/contracts';
import { sampleTrack } from './tracks';

/** Marker table loaded from `public/models/clips.json`. */
export type MarkerTable = Readonly<Record<ClipName, ClipMarkers>>;

/** Clamp to 0..1. */
export const sat = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Linear interpolation. */
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Hermite step from 0 at `a` to 1 at `b`. */
export const ease = (a: number, b: number, v: number): number => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Numeric marker of a clip; throws early when clips.json and the code disagree. */
export function marker(table: MarkerTable, clip: ClipName, name: string): number {
  const v = table[clip]?.[name];
  if (typeof v !== 'number') throw new Error(`clips.json: ${clip} has no marker "${name}"`);
  return v;
}

/**
 * Builds one reusable `CharacterPose`. Every layer brings its own world frame (where its clip origin sits and which way
 * it faces); `finish` finds the single actor transform that puts the blended root where the weighted frames want it, so
 * cross-fades between clips with different root offsets never drag the body.
 */
export class PoseBuilder {
  /** The pose handed to the actor. Reused every frame: copy it if you need to keep it. */
  readonly pose: CharacterPose = {
    layers: [], position: { x: 0, y: 0, z: 0 }, yaw: 0, rootScale: { x: 1, y: 1, z: 1 },
    lookAt: null, lookWeight: 0, hands: null, handsWeight: 0, handsGrip: 1, armStretch: 0, hipYaw: 0, chestYaw: 0,
    footTarget: null, footWeight: 0, face: 'neutral', faceWeight: 0, nerves: 0,
  };
  private readonly pool: PoseLayer[] = [];
  private readonly frames: { x: number; z: number; yaw: number }[] = [];
  private readonly look: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly grip: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly boot: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly tmp: Vec3 = { x: 0, y: 0, z: 0 };

  /** Start a new frame. */
  reset(): void {
    const p = this.pose;
    p.layers.length = 0;
    p.position.x = p.position.y = p.position.z = 0;
    p.rootScale.x = p.rootScale.y = p.rootScale.z = 1;
    p.yaw = p.hipYaw = p.chestYaw = p.nerves = 0;
    p.lookAt = p.hands = p.footTarget = null;
    p.lookWeight = p.handsWeight = p.footWeight = p.faceWeight = p.armStretch = 0;
    p.face = 'neutral';
  }

  /** Add a clip at `time` with `weight`, whose clip origin stands at world (x, z) facing `yaw`. */
  layer(clip: ClipName, time: number, weight: number, x: number, z: number, yaw: number): void {
    if (weight <= 1e-4) return;
    const layers = this.pose.layers;
    const i = layers.length;
    let l = this.pool[i];
    let f = this.frames[i];
    if (!l) { l = { clip, time, weight }; this.pool[i] = l; }
    if (!f) { f = { x, z, yaw }; this.frames[i] = f; }
    l.clip = clip; l.time = time; l.weight = weight;
    f.x = x; f.z = z; f.yaw = yaw;
    layers.push(l);
  }

  /** Move the frames of every layer added since index `first` sideways (world X). */
  shiftFrom(first: number, dx: number): void {
    for (let i = first; i < this.pose.layers.length; i++) this.frames[i]!.x += dx;
  }

  /** Scale the weights of everything added so far (to fade a finished pose under a new layer). */
  fade(factor: number): void {
    for (const l of this.pose.layers) l.weight *= factor;
  }

  /** Normalise weights and solve the actor transform. Call after the last `layer`. */
  finish(): void {
    const p = this.pose;
    let sum = 0;
    for (const l of p.layers) sum += l.weight;
    const k = sum > 0 ? 1 / sum : 1;
    const base = this.frames[0]?.yaw ?? 0;
    let yaw = 0, wx = 0, wz = 0, rx = 0, rz = 0;
    for (let i = 0; i < p.layers.length; i++) {
      const l = p.layers[i]!;
      const f = this.frames[i]!;
      l.weight *= k;
      sampleTrack('root', l.clip, l.time, this.tmp);
      const s = Math.sin(f.yaw), c = Math.cos(f.yaw);
      wx += l.weight * (f.x + this.tmp.x * c + this.tmp.z * s);
      wz += l.weight * (f.z - this.tmp.x * s + this.tmp.z * c);
      rx += l.weight * this.tmp.x;
      rz += l.weight * this.tmp.z;
      yaw += l.weight * (base + wrap(f.yaw - base));
    }
    const s = Math.sin(yaw), c = Math.cos(yaw);
    p.yaw = yaw;
    p.position.x = wx - (rx * c + rz * s);
    p.position.z = wz - (rz * c - rx * s);
  }

  /** Aim head and eyes. */
  lookAt(x: number, y: number, z: number, weight: number): void {
    this.look.x = x; this.look.y = y; this.look.z = z;
    this.pose.lookAt = this.look;
    this.pose.lookWeight = sat(weight);
  }

  /** Glove midpoint goal. */
  hands(at: Vec3, weight: number, grip = 1): void {
    this.grip.x = at.x; this.grip.y = at.y; this.grip.z = at.z;
    this.pose.hands = weight > 1e-3 ? this.grip : null;
    this.pose.handsWeight = sat(weight);
    this.pose.handsGrip = sat(grip);
  }

  /** Instep goal of the kicking leg: the point 62 % of the way from ankle to toes. */
  foot(at: Vec3, weight: number): void {
    this.boot.x = at.x; this.boot.y = at.y; this.boot.z = at.z;
    this.pose.footTarget = weight > 1e-3 ? this.boot : null;
    this.pose.footWeight = sat(weight);
  }

  /** Facial expression. */
  face(face: FaceExpression, weight: number): void {
    this.pose.face = face;
    this.pose.faceWeight = sat(weight);
  }
}

/** A finished clip keeps breathing: its last moments play back and forth, this deep and this slowly (seconds). */
const HOLD_DEPTH = 0.4, HOLD_PERIOD = 1.7;

/** Clip time for `at` seconds into a timeline that ends at `end`: past the end it breathes instead of freezing. */
export function lively(at: number, end: number): number {
  return at <= end ? at : end - (HOLD_DEPTH / 2) * (1 - Math.cos(((at - end) / HOLD_PERIOD) * Math.PI * 2));
}

/** Wrap an angle to (-π, π]. */
export function wrap(a: number): number {
  const t = (a + Math.PI) % (2 * Math.PI);
  return (t <= 0 ? t + 2 * Math.PI : t) - Math.PI;
}

/** Transform a clip-space point by an actor frame: out = position + R(yaw)·p. */
export function toWorld(p: Vec3, x: number, z: number, yaw: number, out: Vec3): Vec3 {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const px = p.x, pz = p.z;
  out.x = x + px * c + pz * s;
  out.y = p.y;
  out.z = z + pz * c - px * s;
  return out;
}

/** A reaction clip playing over (or after) the simulated kick. Produced by `ReactionDirector`. */
export interface AnimReaction {
  clip: ClipName;
  /** Clip time in seconds. */
  t: number;
  /** World position and heading of the clip origin. */
  origin: Vec3;
  yaw: number;
  /** 0..1 weight over the kick pose. Defaults to a 0.25 s ease from `t` = 0. */
  blend?: number;
  /** Clip being left behind, already fading: weight = 1 - `mixIn`. */
  prev?: { clip: ClipName; t: number; origin: Vec3; yaw: number } | null;
  /** 0..1 progress of the cross-fade from `prev`. */
  mixIn?: number;
  face?: FaceExpression;
  faceWeight?: number;
  /** World centre of the ball while the performer carries it, null with empty hands. */
  ball?: Vec3 | null;
  /** 0..1 how firmly both gloves are pulled onto `ball`: only until the clip has taken over from the simulated hug. */
  hug?: number;
  /** 0..1 share of the left and the right glove in the grip: a hand that lets go stops counting. */
  gripL?: number;
  gripR?: number;
}

/** Everything the snapshot does not carry. */
export interface PoseExtras {
  /** 0..1 visible nervousness. */
  nerves: number;
  /** Presentation clock in seconds: drives idle loops only. */
  time: number;
  reaction: AnimReaction | null;
}

/** Lay a reaction over whatever the builder already holds; returns its weight. Call right before `finish`. */
export function overlayReaction(b: PoseBuilder, r: AnimReaction | null): number {
  if (!r) return 0;
  const w = sat(r.blend ?? ease(0, 0.25, r.t));
  if (w <= 0) return 0;
  b.fade(1 - w);
  const m = r.prev ? sat(r.mixIn ?? 1) : 1;
  if (r.prev && m < 1) b.layer(r.prev.clip, r.prev.t, w * (1 - m), r.prev.origin.x, r.prev.origin.z, r.prev.yaw);
  b.layer(r.clip, r.t, w * m, r.origin.x, r.origin.z, r.yaw);
  return w;
}
