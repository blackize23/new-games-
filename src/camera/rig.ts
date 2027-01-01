import type { KickOutcome, KickSnapshot, MatchStage, StadiumId } from '../core/contracts';
import type { Figure, Frame, Window } from './lens';
import { ease, type Follow } from './motion';

/** What a shot remembers between frames; a cut resets what it needs. */
export interface Rig {
  /** Camera position around a performer: angle on the ground (0 = from +Z), its speed and the distance in use, metres. */
  angle: number; speed: number; radius: number;
  /** Half of the picture's width as a tangent. */
  reach: number;
  /** How far the performer stands off centre to push a post out of the picture (NDC). */
  shift: number;
  /** How much the lens tightens when that is not enough (0..1). */
  tight: number;
  /** Side on which the lens goes ahead of somebody who runs, 1 or -1: the side he runs to. */
  ahead: number;
  /** Smoothed direction and tangent of a camera that keeps several things in the picture. */
  yaw: number; pitch: number; tan: number;
  /** Part of a shot that has cuts of its own, and the second in which its key moment came (-1 = not yet). */
  beat: number; mark: number;
}

/** Everything a shot may read. One object, reused every frame. */
export interface ShotInput {
  /** Seconds in this shot (slow motion included) and the last step. */
  t: number; dt: number;
  duration: number;
  aspect: number;
  /** First frame after a cut: choose instead of drifting. */
  first: boolean;
  /** A shot sets this when it cuts by itself: this picture does not follow from the previous one. */
  jump: boolean;
  snap: KickSnapshot | null;
  /** The followed subject and the followed ball. */
  lead: Follow; ball: Follow;
  /** Where the performer faces, as actor yaw. */
  facing: number;
  rig: Rig;
  side: number;
  /** 1 for right-footed shooters, -1 for left-footed ones. */
  foot: number;
  pressure: number;
  stage: MatchStage | null;
  venue: StadiumId;
  outcome: KickOutcome | null;
  /** The shooter of this kick is the rival of the only human. */
  rival: boolean;
  /** 1-based round of this kick. */
  round: number;
  /** Seconds since the outcome while a gameplay view lingers on it, else 0. */
  linger: number;
  /** The menu starts with its reveal instead of the settled orbit. */
  reveal: boolean;
  /** Reduced motion: nothing drifts on its own. */
  calm: boolean;
}

/** Writes the picture of this moment into the frame. */
export type Shot = (f: Frame, i: ShotInput) => void;

/** A rig that has not filmed anything yet. */
export const createRig = (): Rig => ({ angle: 0, speed: 0, radius: 4, reach: 0.6, shift: 0, tight: 0, ahead: 1, yaw: 0, pitch: 0, tan: 0.4, beat: 0, mark: -1 });

/** Parts of the picture the interface leaves free, per situation. */
export const FREE = {
  // Right of the middle: a raised fist would run into the tag with the number of the kick.
  reaction: { left: -0.12, right: 0.74, bottom: -0.45, top: 0.76 }, reactionTall: { left: -0.95, right: 0.95, bottom: -0.46, top: 0.58 },
  final: { left: -0.8, right: 0.8, bottom: -0.23, top: 0.9 }, finalTall: { left: -0.94, right: 0.94, bottom: -0.25, top: 0.88 },
  walkup: { left: -0.2, right: 0.75, bottom: -0.6, top: 0.7 }, walkupTall: { left: -0.85, right: 0.85, bottom: -0.36, top: 0.56 },
  face: { left: 0, right: 0.74, bottom: -0.5, top: 0.7 }, faceTall: { left: -0.72, right: 0.72, bottom: -0.5, top: 0.6 },
  // Above the versus strip, each player over the name of his club and clear of the tag of the ground in the middle.
  eyes: { left: 0.14, right: 0.76, bottom: -0.38, top: 0.92 }, eyesTall: { left: -0.8, right: 0.8, bottom: -0.34, top: 0.66 },
  hero: { left: 0.1, right: 0.8, bottom: -0.9, top: 0.74 },  heroTall: { left: -0.9, right: 0.9, bottom: -0.2, top: 0.9 },
  // The title held upright: he stands on the logo, left of the middle, and the ball has the other half. Short pictures have a higher logo.
  posterTall: { left: -0.9, right: 0.24, bottom: 0.03, top: 0.9 }, posterShort: { left: -0.9, right: 0.24, bottom: 0.2, top: 0.9 },
  close: { left: 0.14, right: 0.92, bottom: -0.55, top: 0.72 }, closeTall: { left: -0.75, right: 0.75, bottom: 0.08, top: 0.86 },
  cup: { left: -0.18, right: 0.18, bottom: -0.27, top: 0.42 }, cupTall: { left: -0.8, right: 0.8, bottom: -0.2, top: 0.6 },
  // The panel of the champions takes 26 % of the height, 22 % held upright and 24 % on phones on their side.
  champion: { left: -0.8, right: 0.8, bottom: -0.44, top: 0.93 }, championTall: { left: -0.9, right: 0.9, bottom: -0.52, top: 0.86 },
  replay: { left: -0.86, right: 0.86, bottom: -0.7, top: 0.64 }, replayTall: { left: -0.86, right: 0.86, bottom: -0.66, top: 0.46 },
} as const satisfies Record<string, Window>;

/** 0 on wide pictures, 1 on phones held upright. */
export const tallness = (aspect: number): number => ease((1.55 - aspect) / 0.95);
/** The picture is higher than wide. */
export const upright = (i: ShotInput): boolean => i.aspect < 1;

const figure: Figure = { x: 0, z: 0, low: 0, high: 1.85, half: 0.5 };
const flipped: Window = { left: 0, right: 0, bottom: 0, top: 0 };

/** Describe the body to frame. The object is reused. */
export function body(x: number, z: number, low: number, high: number, half: number): Figure {
  figure.x = x; figure.z = z; figure.low = low; figure.high = high; figure.half = half;
  return figure;
}

/** Mirror a window when the subject belongs on the left. The object is reused. */
export function onSide(w: Window, side: number): Window {
  if (side > 0) return w;
  flipped.left = -w.right; flipped.right = -w.left; flipped.bottom = w.bottom; flipped.top = w.top;
  return flipped;
}

/** Depth of field and operator of a shot; the horizon is level. */
export function glass(f: Frame, blur: number, range: number, hand: number): void { f.blur = blur; f.range = range; f.hand = hand; f.roll = 0; }

/** Go to part `n` of a shot. A new part is a cut. */
export function beat(i: ShotInput, n: number): void {
  if (!i.first && i.rig.beat !== n) i.jump = true;
  i.rig.beat = n;
}
