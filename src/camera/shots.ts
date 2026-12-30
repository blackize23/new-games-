import type { KickOutcome, KickSnapshot, MatchStage, Vec3 } from '../core/contracts';
import { GOAL, SPOT } from '../core/constants';
import type { ShotName } from '../engine/viewContracts';
import { FRAME } from '../physics/goalGeometry';
import { fovOf, frameFigure, lookAt, lookBeside, place, tangent, type Figure, type Frame, type Window } from './lens';
import { clamp, ease, mix, wrap, type Follow } from './motion';
import { goalDepth, goalInSight, groundDistance, solidDepth } from './volumes';

/** Shots of this department: those of the contract plus the close-ups of the dressing room. */
export type CameraShot = ShotName;

/** Camera position around a performer: angle on the ground (0 = from +Z), its speed, half of the
 * picture's width as a tangent, how far the performer stands off centre
 * to push a post out of the picture (NDC), and how much the lens tightens when that is not enough (0..1);
 * `radius` is the distance in use, metres. */
export interface Rig { angle: number; speed: number; reach: number; shift: number; tight: number; radius: number }

/** Everything a shot may read. One object, reused every frame. */
export interface ShotInput {
  /** Seconds in this shot (slow motion included) and the last step. */
  t: number; dt: number;
  duration: number;
  aspect: number;
  /** First frame after a cut: choose instead of drifting. */
  first: boolean;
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
  outcome: KickOutcome | null;
  /** The shooter of this kick is the rival of the only human. */
  rival: boolean;
  /** Seconds since the outcome while a gameplay view lingers on it, else 0. */
  linger: number;
  /** The menu starts with its reveal instead of the settled orbit. */
  reveal: boolean;
  /** Reduced motion: nothing drifts on its own. */
  calm: boolean;
}

type Shot = (f: Frame, i: ShotInput) => void;

/** Half width of the goal including the woodwork. */
const GOAL_HALF = FRAME.x + FRAME.radius;
const GOAL_MID = GOAL.height / 2;

/**
 * Gameplay cameras. `wide` holds from 3:2 upwards and `tall` on phones held upright; in between they are mixed.
 * `goal` is the share of the picture width that the goal takes, `at` the height in the picture (NDC) of the anchor:
 * the ball for the shooter, the middle of the goal for the keeper.
 */
export const VIEWS = {
  kicker: { wide: { x: 1.05, y: 1.5, z: 20.5, at: -0.56 }, tall: { x: -0.62, y: 3.6, z: 21, at: -0.3 }, goal: { wide: 0.46, tall: 0.85, max: 0.9 }, run: 0.09, pressure: 0.06, narrow: 1.69 },
  keeper: { wide: { y: 2.75, z: -5.7, at: -0.25 }, tall: { y: 5, z: -7.7, at: -0.2 }, goal: { wide: 0.87, tall: 0.92 }, minTangent: 0.38 },
} as const;

/** Parts of the picture the interface leaves free, per situation. */
const FREE = {
  reaction: { left: -0.3, right: 0.72, bottom: -0.45, top: 0.76 }, reactionTall: { left: -0.9, right: 0.9, bottom: -0.44, top: 0.5 },
  final: { left: -0.8, right: 0.8, bottom: -0.23, top: 0.9 }, finalTall: { left: -0.94, right: 0.94, bottom: -0.25, top: 0.88 },
  walkup: { left: -0.2, right: 0.75, bottom: -0.6, top: 0.7 }, walkupTall: { left: -0.85, right: 0.85, bottom: -0.36, top: 0.56 },
  eyes: { left: -0.6, right: 0.6, bottom: -0.04, top: 0.93 }, eyesTall: { left: -0.9, right: 0.9, bottom: -0.04, top: 0.66 },
  hero: { left: 0.1, right: 0.8, bottom: -0.9, top: 0.74 }, heroTall: { left: -0.9, right: 0.9, bottom: -0.2, top: 0.9 },
  close: { left: 0.14, right: 0.92, bottom: -0.55, top: 0.72 }, closeTall: { left: -0.75, right: 0.75, bottom: 0.08, top: 0.86 },
  cup: { left: -0.18, right: 0.18, bottom: -0.27, top: 0.42 }, cupTall: { left: -0.8, right: 0.8, bottom: -0.2, top: 0.6 },
} as const satisfies Record<string, Window>;

/** 0 on wide pictures, 1 on phones held upright. */
export const tallness = (aspect: number): number => ease((1.55 - aspect) / 0.95);
const upright = (i: ShotInput): boolean => i.aspect < 1;

const figure: Figure = { x: 0, z: 0, low: 0, high: 1.85, half: 0.5 };
const flipped: Window = { left: 0, right: 0, bottom: 0, top: 0 };
const moved: Window = { left: 0, right: 0, bottom: 0, top: 0 };
/** Describe the body to frame. The object is reused. */
function body(x: number, z: number, low: number, high: number, half: number): Figure {
  figure.x = x; figure.z = z; figure.low = low; figure.high = high; figure.half = half;
  return figure;
}
/** Mirror a window when the subject belongs on the left. */
function onSide(w: Window, side: number): Window {
  if (side > 0) return w;
  flipped.left = -w.right; flipped.right = -w.left; flipped.bottom = w.bottom; flipped.top = w.top;
  return flipped;
}
function lens(f: Frame, blur: number, range: number, hand: number): void { f.blur = blur; f.range = range; f.hand = hand; f.roll = 0; }

// ── Gameplay ──

const kickerView: Shot = (f, i) => {
  const V = VIEWS.kicker;
  const tall = tallness(i.aspect);
  const run = i.snap ? ease(i.snap.kicker.run01) : 0;
  const near = ease(i.linger / 0.5);
  // Beside the shooter on wide pictures; narrower ones pull the lens back behind him so that he stays in the frame.
  place(f, clamp(V.wide.x - V.narrow * (16 / 9 - i.aspect), V.tall.x, V.wide.x) * i.foot, mix(V.wide.y, V.tall.y, tall), mix(V.wide.z, V.tall.z, tall));
  // Share of the width: constant angle on anything wider than 16:9, growing as the picture gets narrower.
  const wide = i.aspect > 16 / 9 ? (V.goal.wide * (16 / 9)) / i.aspect : mix(V.goal.tall, V.goal.wide, clamp((i.aspect - 0.46) / (16 / 9 - 0.46), 0, 1));
  const share = Math.min(V.goal.max, wide * (1 + V.run * run + V.pressure * i.pressure + 0.05 * near));
  f.fov = fovOf(GOAL_HALF / (share * i.aspect * f.pos.z));
  lookBeside(f, SPOT.x, 0.13, SPOT.z, 0, mix(V.wide.at, V.tall.at, tall), i.aspect);
  f.yaw = Math.atan2(f.pos.x, f.pos.z);
  lens(f, 0, 10, 0.16);
  if (near > 0) glance(f, i, near * 0.2);
};

const keeperView: Shot = (f, i) => {
  const V = VIEWS.keeper;
  const tall = tallness(i.aspect);
  const near = ease(i.linger / 0.5);
  place(f, 0, mix(V.wide.y, V.tall.y, tall), mix(V.wide.z, V.tall.z, tall));
  const share = mix(V.goal.wide, V.goal.tall, tall);
  const at = mix(V.wide.at, V.tall.at, tall);
  const { y, z } = f.pos;
  const middle = Math.atan2(GOAL_MID - y, -z);
  let pitch = middle;
  let t = 0.4;
  for (let n = 0; n < 4; n++) {
    // The upper corners are nearer to the lens than the lower ones: they set the angle of view.
    const depth = -z * Math.cos(pitch) + (FRAME.y - y) * Math.sin(pitch);
    t = Math.max(V.minTangent, GOAL_HALF / (share * i.aspect * depth));
    pitch = middle - Math.atan(at * t);
  }
  f.fov = fovOf(t);
  f.yaw = Math.PI;
  f.pitch = pitch;
  f.focus = -z;
  lens(f, 0, 10, 0.16);
  if (near > 0) glance(f, i, near * 0.12);
};

/** Turn a little towards the ball: the operator reacts to where it went. */
function glance(f: Frame, i: ShotInput, amount: number): void {
  if (!i.snap) return;
  const { x, y, z } = i.ball.p;
  const dx = x - f.pos.x, dy = y - f.pos.y, dz = z - f.pos.z;
  const room = 0.1 * tangent(f.fov);
  f.yaw += clamp(wrap(Math.atan2(-dx, -dz) - f.yaw) * amount, -room * i.aspect, room * i.aspect);
  f.pitch += clamp((Math.atan2(dy, Math.hypot(dx, dz)) - f.pitch) * amount, -room, room);
}

// ── Performers ──

/** How much a camera angle around the performer spoils the picture. */
function spoiled(i: ShotInput, angle: number, radius: number, height: number, best: number, ahead: number): number {
  const { p, v } = i.lead;
  const sx = p.x + v.x * ahead, sz = p.z + v.z * ahead;
  const x = sx + Math.sin(angle) * radius, z = sz + Math.cos(angle) * radius;
  const off = wrap(angle - best);
  let cost = off * off;
  // In front of the goal line there is always a clear view; behind it only outside the posts.
  cost += 3 * Math.min(1, solidDepth(x, height, z, 0.6)) + 6 * Math.min(1, goalDepth(x, height, z, 0.9));
  aim.x = sx; aim.y = 1; aim.z = sz;
  cost += 7 * goalInSight(x, height, z, aim, sz < 1.2 && i.facing !== Math.PI ? 1.1 : 0.4);
  cost += woodwork(x, z, sx, sz, i.rig.reach);
  if (i.snap) {
    const other = i.facing === 0 ? null : i.snap.keeper.chest;
    if (other) cost += 2.5 * Math.max(0, 1 - groundDistance(other, x, z, sx, sz) / 1.1);
    const ball = i.snap.ball.pos;
    if (Math.hypot(ball.x - p.x, ball.z - p.z) > 0.9) cost += 3 * Math.max(0, 1 - groundDistance(ball, x, z, sx, sz) / 0.9);
  }
  return cost;
}
const aim: Vec3 = { x: 0, y: 1, z: 0 };

/** Furthest a performer may stand off centre to leave a post outside, NDC. */
const MAX_SHIFT = 0.46;
/** Post or stanchion `n` of 6 as seen from (`x`, `z`) next to a performer: angle to his right in radians, NaN when it is behind him or behind the lens. */
function postBeside(n: number, x: number, z: number, sx: number, sz: number): number {
  const px = (n % 2 ? 1 : -1) * FRAME.x - x, pz = -1.1 * (n >> 1) - z;
  if (Math.hypot(px, pz) > Math.hypot(sx - x, sz - z) + 0.2) return NaN;
  const off = wrap(Math.atan2(sx - x, sz - z) - Math.atan2(px, pz));
  return Math.abs(off) > 1.35 ? NaN : off;
}
/** Cost of the woodwork between lens and performer that no composition can leave outside the picture. */
function woodwork(x: number, z: number, sx: number, sz: number, reach: number): number {
  const limit = Math.atan(reach) - Math.atan(MAX_SHIFT * reach) + 0.06;
  let cost = 0;
  for (let n = 0; n < 6; n++) {
    const off = Math.abs(postBeside(n, x, z, sx, sz));
    if (off < limit) cost += 4.5 * (1.15 - off / limit);
  }
  return cost;
}
/** Where the performer has to stand in the picture, NDC, so that every post in front of him falls outside. */
function shiftFor(i: ShotInput, x: number, z: number, reach: number): number {
  const { p } = i.lead;
  let left = 9, right = -9;
  for (let n = 0; n < 6; n++) {
    const off = postBeside(n, x, z, p.x, p.z);
    if (Number.isNaN(off)) continue;
    // Room for the thickness of the post and the hands of the operator.
    const room = Math.tan(Math.abs(off) - Math.atan(reach) - 0.05) / reach;
    if (off < 0) left = Math.min(left, room); else right = Math.max(right, -room);
  }
  // Posts on both sides: stay in the middle. Values beyond MAX_SHIFT tell how much is missing.
  return left < right ? 0 : clamp(0, right, left);
}
/** Now, and where the performer will be in half a second and in one second: nobody discovers a post when it is too late. */
const cost = (i: ShotInput, a: number, radius: number, height: number, best: number): number =>
  0.7 * (spoiled(i, a, radius, height, best, 0) + spoiled(i, a, radius, height, best, 0.5) + spoiled(i, a, radius, height, best, 1));

/** Keep the camera on the side that shows the face, sliding around the goal, the ball and the other player. */
function orbit(i: ShotInput, radius: number, height: number, lead: number): void {
  const { rig } = i;
  const best = i.facing + lead;
  if (i.first) {
    rig.reach = 0.38 * Math.max(0.75, i.aspect);
    rig.tight = 0;
    let least = Infinity;
    for (let n = 0; n < 48; n++) {
      const a = best + ((n % 2 ? 1 : -1) * Math.ceil(n / 2) * Math.PI) / 24;
      const c = cost(i, a, radius, height, best);
      if (c < least - 1e-6) { least = c; rig.angle = a; }
    }
    rig.speed = 0;
    return;
  }
  const e = 0.09;
  const slope = (cost(i, rig.angle + e, radius, height, best) - cost(i, rig.angle - e, radius, height, best)) / (2 * e);
  const want = clamp(-slope * 1.4, -1.5, 1.5);
  rig.speed += (want - rig.speed) * (1 - Math.exp(-i.dt / 0.22));
  rig.angle += rig.speed * i.dt;
}

/** How to film somebody acting. */
interface Coverage { radius: number; height: number; lead: number; low: number; above: number; half: number; blur: number; hand: number; min: number }

/** Film the followed subject from the front, whole and above the interface, for as long as the shot lasts. */
function perform(f: Frame, i: ShotInput, c: Coverage): void {
  const { p, v } = i.lead;
  const { rig } = i;
  orbit(i, c.radius, c.height, c.lead);
  const tall = upright(i);
  const final = i.stage === 'final';
  // A performer coming towards the goal pushes the lens back to the line: step closer before getting there.
  const sin = Math.sin(rig.angle), cos = Math.cos(rig.angle);
  const line = Math.min(p.z, p.z + v.z * 0.25) - 0.85;
  const room = cos < -0.05 && Math.abs(p.x + sin * c.radius) < 4.7 && line > 0 ? clamp(line / -cos, 2.6, c.radius) : c.radius;
  rig.radius = i.first ? room : mix(room, rig.radius, Math.exp(-i.dt / 0.12));
  place(f, p.x + sin * rig.radius, c.height, p.z + cos * rig.radius);
  const free = final ? (tall ? FREE.finalTall : FREE.final) : tall ? FREE.reactionTall : FREE.reaction;
  // Decide with the lens as it would be without tightening, or both corrections would chase each other.
  const shift = shiftFor(i, f.pos.x, f.pos.z, rig.reach / (1 - 0.24 * rig.tight));
  const keep = i.first ? 0 : Math.exp(-i.dt / 0.14);
  rig.shift = mix(clamp(shift, -MAX_SHIFT, MAX_SHIFT), rig.shift, keep);
  rig.tight = mix(clamp((Math.abs(shift) - 0.3) / 0.25, 0, 1), rig.tight, keep);
  // Moving the window beyond the picture is fine: it only sets where the performer stands.
  const centre = clamp((free.left + free.right) / 2 + rig.shift, -MAX_SHIFT, MAX_SHIFT), half = (free.right - free.left) / 2;
  moved.left = centre - half; moved.right = centre + half; moved.bottom = free.bottom; moved.top = free.top;
  frameFigure(f, body(p.x, p.z, c.low + 0.5 * rig.tight, p.y + c.above, c.half), moved, i.aspect, c.min, 66);
  rig.reach = tangent(f.fov) * i.aspect;
  lens(f, c.blur, 14, c.hand);
}
const drift = (i: ShotInput, over: number): number => (i.calm ? 0.5 : ease(0.18 + (0.82 * i.t) / over));
const cover: Coverage = { radius: 4, height: 1, lead: 0.45, low: 0, above: 0.78, half: 0.9, blur: 0.4, hand: 1, min: 20 };

const goalReaction: Shot = (f, i) => {
  // Low and pushing in while he roars; the strip of the final needs a longer step back.
  cover.radius = mix(5.4, 4.3, drift(i, 3.4));
  cover.height = clamp(i.lead.p.y * 0.72, 0.55, 0.95);
  cover.lead = 0.3; cover.low = 0; cover.above = 0.8; cover.half = 0.92; cover.blur = 0.4; cover.hand = 1; cover.min = 20;
  perform(f, i, cover);
};
const saveReaction: Shot = (f, i) => {
  cover.radius = mix(4.6, 3.8, drift(i, 3));
  cover.height = clamp(i.lead.p.y * 0.8, 0.45, 0.95);
  cover.lead = 0.4; cover.low = 0; cover.above = 0.82; cover.half = 0.95; cover.blur = 0.35; cover.hand = 1; cover.min = 20;
  perform(f, i, cover);
};
const missReaction: Shot = (f, i) => {
  // Slow retreat: he gets smaller and lonelier.
  cover.radius = mix(3.5, 5.8, drift(i, 3.6));
  cover.height = 1.15;
  cover.lead = 0.5; cover.low = -0.15; cover.above = 0.9 + 0.5 * drift(i, 3.6); cover.half = 0.8; cover.blur = 0.45; cover.hand = 0.7; cover.min = 18;
  perform(f, i, cover);
};

const walkup: Shot = (f, i) => {
  const { p } = i.lead;
  const tall = upright(i);
  if (i.rival) {
    // The keeper's rival: from the grass in front of the ball, eye to eye while he backs away.
    place(f, SPOT.x + 0.75 * i.foot, 0.62, 8.5 - 0.25 * i.t);
    frameFigure(f, body(p.x, p.z, 0.1, p.y + 0.72, 0.6), onSide(tall ? FREE.walkupTall : FREE.walkup, i.foot), i.aspect, 16, 62);
    lens(f, 0.4, 9, 0.8);
    return;
  }
  // Behind the shooter: his back, the ball, the goal and as much stadium as the lens can hold.
  place(f, mix(-0.15, -1.1, tallness(i.aspect)) * i.foot, mix(1.05, 1.5, tallness(i.aspect)), 17.7 - 0.2 * i.t);
  f.fov = mix(39, 62, tallness(i.aspect));
  lookAt(f, 0, mix(2.15, 2.5, tallness(i.aspect)), 0);
  lens(f, 0, 12, 0.7);
};

/** Shooter's eyes, then the keeper's. */
const FACEOFF_CUT = 0.6;
const faceoff: Shot = (f, i) => {
  const eyes = upright(i) ? FREE.eyesTall : FREE.eyes;
  const second = i.t >= FACEOFF_CUT && i.snap !== null;
  const t = second ? i.t - FACEOFF_CUT : i.t;
  const d = 2.5 - (i.calm ? 0 : 0.35 * t);
  if (second) {
    const k = i.snap!.keeper.chest;
    place(f, k.x + 0.75, 1.5, k.z + d);
    frameFigure(f, body(k.x, k.z + 0.25, 1.1, 1.74, 0.32), eyes, i.aspect, 14, 60);
  } else {
    const { p } = i.lead;
    place(f, p.x - 0.8, 1.55, p.z - d);
    frameFigure(f, body(p.x, p.z, 1.22, 1.96, 0.32), eyes, i.aspect, 14, 60);
  }
  lens(f, 0.8, 5, 0.8);
};

// ── Replays ──

/** Corner of the goal the kick went to: -1 or 1. */
const corner = (i: ShotInput): number => ((i.outcome?.at.x ?? i.ball.p.x) < 0 ? -1 : 1);

/** Strike camera on the grass beside the ball, on the far side of the run-up. */
const replayLow: Shot = (f, i) => {
  const { p } = i.ball;
  const gone = ease((SPOT.z - p.z) / SPOT.z);
  const tall = tallness(i.aspect);
  place(f, mix(0.8, 0.3, tall) * i.foot, 0.3 + 0.25 * gone, 13 - 1.6 * gone);
  f.fov = mix(mix(44, 68, tall), mix(27, 46, tall), gone);
  // The ball starts on the side of the run-up, so the whole goal is behind it.
  lookBeside(f, p.x, Math.max(0.13, p.y), p.z, mix(mix(-0.3, -0.06, tall), 0, gone) * i.foot, mix(-0.5, -0.1, gone), i.aspect);
  lens(f, 0.4, 7, 0.9);
};

/** Behind the net, opposite the corner the ball flies to: it grows into the lens and shakes the net in front of it. */
const replayBehindNet: Shot = (f, i) => {
  const { p } = i.ball;
  const s = corner(i);
  const at = i.outcome?.at;
  const wideOf = clamp(at?.x ?? 0, -3.4, 3.4);
  place(f, wideOf * 0.4 - s * 0.75, clamp(0.75 + 0.35 * (at?.y ?? 1), 0.8, 1.7), -4.75);
  f.fov = upright(i) ? 76 : 57;
  const keeper = i.snap?.keeper.chest;
  // Held upright there is no room for both: the ball is the story.
  const x = mix(p.x, keeper?.x ?? p.x, upright(i) ? 0.06 : 0.22);
  lookAt(f, x, mix(Math.max(0.6, p.y), 1.1, 0.35), Math.max(-2, p.z));
  lens(f, 0.3, 9, 0.7);
};

/** Tracking camera on the side the ball goes to. */
const replaySide: Shot = (f, i) => {
  const { p } = i.ball;
  const z = clamp(p.z, -1.6, 11);
  place(f, corner(i) * 8.2, 1.45, 4.3 + Math.max(-0.5, z) * 0.4);
  f.fov = upright(i) ? 60 : 34;
  lookAt(f, p.x * (upright(i) ? 0.85 : 0.55), mix(1.05, Math.max(0.5, p.y), 0.4), z * 0.86);
  lens(f, 0.25, 12, 0.6);
};

/** On the grass in front of the keeper, towards the middle: his whole flight and the ball coming past the lens. */
const replayKeeper: Shot = (f, i) => {
  const keeper = i.snap?.keeper.chest;
  const s = corner(i);
  const at = clamp(i.outcome?.at.x ?? 0, -3.4, 3.4);
  place(f, at - s * 1.95, 0.62, 3.5 - 0.12 * i.t);
  f.fov = upright(i) ? 66 : 45;
  const kx = keeper?.x ?? 0, ky = keeper?.y ?? 1.1;
  const near = ease((4 - i.ball.p.z) / 4);
  lookAt(f, mix(kx, clamp(i.ball.p.x, -4.2, 4.2), 0.5 * near), mix(ky, i.ball.p.y, 0.3 * near) + 0.1, 0);
  lens(f, 0.25, 10, 0.8);
};

const ballFollow: Shot = (f, i) => {
  const { p } = i.ball;
  // Wide of the follow-through of the shooter, then in line with the ball.
  place(f, p.x * 0.8 + 2.3 * i.foot * ease(p.z / 9), Math.max(0.45, p.y * 0.6 + 0.4), Math.max(1.6, p.z + 3.3));
  f.fov = upright(i) ? 62 : 44;
  lookBeside(f, p.x, p.y, p.z, 0, -0.12, i.aspect);
  lens(f, 0.2, 9, 0.6);
};

// ── Menus and ceremony ──

/** Seconds from the ball to the whole ground when the menu opens. */
const REVEAL = 9;
const menuOrbit: Shot = (f, i) => {
  const out = i.reveal ? ease((i.t - 0.5) / REVEAL) : 1;
  const a = i.calm ? -0.04 : -0.04 + 0.2 * Math.sin(i.t * 0.09);
  const tall = tallness(i.aspect);
  const r = mix(1.15, 5.6, out);
  place(f, Math.sin(a) * r, mix(0.2, mix(0.62, 0.95, tall), out), SPOT.z + Math.cos(a) * r);
  f.fov = mix(mix(34, 46, tall), mix(39, 54, tall), out);
  // The interface lives on the left (or below, held upright): ball and goal take the free side.
  lookBeside(f, SPOT.x, 0.13, SPOT.z, mix(i.aspect > 2 ? 0.62 : 0.3, 0, tall), mix(mix(-0.12, -0.3, out), mix(0.3, 0.33, out), tall), i.aspect);
  // Phones on their side leave even less room.
  const free = i.aspect > 2 ? 0.66 : 0.36;
  const goal = Math.atan2(f.pos.x, f.pos.z) + Math.atan(mix(free, 0, tall) * tangent(f.fov) * i.aspect);
  f.yaw = mix(f.yaw, mix(goal, f.yaw, 0.2), out);
  lens(f, mix(0.75, 0.12, out), mix(5, 16, out), 0.5);
};

const splash: Shot = (f, i) => {
  place(f, 0, 7.5, 34 - (i.calm ? 0 : 3 * ease(i.t / 8)));
  f.fov = upright(i) ? 66 : 44;
  lookAt(f, 0, 5, 0);
  lens(f, 0, 20, 0.3);
};

const stadiumIntro: Shot = (f, i) => {
  // A crane move that comes down on the goal; in the menus it goes up again and never stops.
  const period = Math.max(0.5, i.duration);
  const k = i.calm ? 0.7 : 0.5 - 0.5 * Math.cos(Math.PI * (i.t / period));
  place(f, mix(20, 7, k), mix(11, 4.4, k), mix(36, 27.5, k));
  f.fov = upright(i) ? 64 : mix(46, 42, k);
  lookBeside(f, 0, 1.2, 0, 0, mix(0.02, 0.2, k), i.aspect);
  lens(f, 0, 20, 0.35);
};

const portrait: Shot = (f, i) => {
  const { p } = i.lead;
  const tall = upright(i);
  const a = i.calm ? 0 : 0.035 * Math.sin(i.t * 0.3);
  const d = tall ? 6.2 : 5.4;
  place(f, p.x + Math.sin(a) * d, 1.2, p.z + Math.cos(a) * d);
  frameFigure(f, body(p.x, p.z, 0, 1.92, 0.42), onSide(tall ? FREE.heroTall : FREE.hero, i.side), i.aspect, 18, 60);
  lens(f, 0.3, 9, 0.35);
};
/** Dressing room close-ups: `low` to `high` metres of the hero, seen from `height`. */
const closeUp = (low: number, high: number, half: number, height: number, distance: number): Shot => (f, i) => {
  const { p } = i.lead;
  const a = i.calm ? 0.16 : 0.16 + 0.05 * Math.sin(i.t * 0.32);
  place(f, p.x + Math.sin(a) * distance, height, p.z + Math.cos(a) * distance);
  frameFigure(f, body(p.x, p.z + 0.1, low, high, half), onSide(upright(i) ? FREE.closeTall : FREE.close, i.side), i.aspect, 12, 60);
  lens(f, 0.7, 5, 0.35);
};

const trophy: Shot = (f, i) => {
  const { p } = i.lead;
  const tall = upright(i);
  const a = i.calm ? 0.25 : 0.42 * Math.sin(i.t * 0.24 + 0.5);
  if (i.stage !== 'trophy') {
    // The cup alone on its plinth, in the gap the bracket leaves.
    place(f, p.x + Math.sin(a) * 4.4, 1.25, p.z + Math.cos(a) * 4.4);
    frameFigure(f, body(p.x, p.z, 0.72, 1.98, 0.3), tall ? FREE.cupTall : FREE.cup, i.aspect, 20, 60);
    lens(f, 0.45, 8, 0.35);
    return;
  }
  // Close on the captain and the cup in his hands; the picture opens and rises with the lift.
  const lift = ease((i.t - 0.95) / 0.95);
  const d = mix(4.2, 5.4, lift) - (i.calm ? 0 : 0.7 * ease((i.t - 2.4) / 6));
  place(f, p.x + Math.sin(a) * d, mix(1.25, 0.9, lift), p.z + Math.cos(a) * d);
  frameFigure(f, body(p.x, p.z, mix(0.2, 0.5, lift), mix(1.9, 2.98, lift), 0.62), tall ? FREE.finalTall : FREE.final, i.aspect, 20, 66);
  lens(f, 0.4, 12, 0.7);
};

/** Every shot by name. */
export const SHOTS: Record<CameraShot, Shot> = {
  menuOrbit, splash, stadiumIntro, faceoff, walkup, kickerView, keeperView, versusView: kickerView, training: kickerView,
  ballFollow, goalReaction, saveReaction, missReaction, replayBehindNet, replaySide, replayLow, replayKeeper,
  portrait, portraitHead: closeUp(1.3, 2, 0.24, 1.62, 2.5), portraitFeet: closeUp(-0.04, 0.62, 0.34, 0.62, 2.5), trophy,
};
