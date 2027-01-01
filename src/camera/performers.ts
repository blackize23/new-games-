import { SPOT } from '../core/constants';
import { frameFigure, lookAt, place, tangent, type Frame } from './lens';
import { clamp, ease, mix } from './motion';
import { MAX_SHIFT, orbit, shiftFor } from './orbit';
import { beat, body, FREE, glass, onSide, tallness, upright, type Shot, type ShotInput } from './rig';

const moved = { left: 0, right: 0, bottom: 0, top: 0 };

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
  const keep = i.first ? 0 : Math.exp(-i.dt / 0.08);
  rig.shift = mix(clamp(shift, -MAX_SHIFT, MAX_SHIFT), rig.shift, keep);
  // Only the strip of the final hides the legs: before it they are part of the celebration.
  rig.tight = final ? mix(clamp((Math.abs(shift) - 0.3) / 0.25, 0, 1), rig.tight, keep) : 0;
  // Moving the window beyond the picture is fine: it only sets where the performer stands.
  const centre = clamp((free.left + free.right) / 2 + rig.shift, -MAX_SHIFT, MAX_SHIFT), half = (free.right - free.left) / 2;
  moved.left = centre - half; moved.right = centre + half; moved.bottom = free.bottom; moved.top = free.top;
  frameFigure(f, body(p.x, p.z, c.low + 0.5 * rig.tight, p.y + c.above, c.half), moved, i.aspect, c.min, 66);
  rig.reach = tangent(f.fov) * i.aspect;
  glass(f, c.blur, 14, c.hand);
}
const drift = (i: ShotInput, over: number): number => (i.calm ? 0.5 : ease(0.18 + (0.82 * i.t) / over));
const cover: Coverage = { radius: 4, height: 1, lead: 0.45, low: 0, above: 0.78, half: 0.9, blur: 0.4, hand: 1, min: 20 };

/** Whoever scored, low and pushing in while he roars. */
export const goalReaction: Shot = (f, i) => {
  // The strip of the final needs a longer step back.
  cover.radius = mix(5.4, 4.3, drift(i, 3.4));
  cover.height = clamp(i.lead.p.y * 0.72, 0.55, 0.95);
  // On the side he runs to, or he would turn his back on the lens.
  if (i.first) i.rig.ahead = i.lead.v.x > 0.4 ? -1 : 1;
  cover.lead = 0.3 * i.rig.ahead; cover.low = 0; cover.above = 0.8; cover.half = upright(i) && i.stage !== 'final' ? 0.78 : 0.92; cover.blur = 0.4; cover.hand = 1; cover.min = 20;
  perform(f, i, cover);
};
/** The keeper after his save. */
export const saveReaction: Shot = (f, i) => {
  cover.radius = mix(4.6, 3.8, drift(i, 3));
  cover.height = clamp(i.lead.p.y * 0.8, 0.45, 0.95);
  cover.lead = 0.4; cover.low = 0; cover.above = 0.82; cover.half = 0.95; cover.blur = 0.35; cover.hand = 1; cover.min = 20;
  perform(f, i, cover);
};
/** Slow retreat from whoever missed: he gets smaller and lonelier. */
export const missReaction: Shot = (f, i) => {
  cover.radius = mix(3.5, 5.8, drift(i, 3.6));
  cover.height = 1.15;
  cover.lead = 0.5; cover.low = -0.15; cover.above = 0.9 + 0.5 * drift(i, 3.6); cover.half = 0.8; cover.blur = 0.45; cover.hand = 0.7; cover.min = 18;
  perform(f, i, cover);
};


/**
 * The face of the shooter who has a match at his feet, from beside the ball. One slow push for as long as it lasts: it
 * starts on number and crest, comes round towards the line of his eyes, which are on the goal, and ends on them.
 */
function face(f: Frame, i: ShotInput): void {
  const { p } = i.lead;
  const k = i.calm ? 0.5 : ease(0.25 + (0.75 * i.t) / i.duration);
  place(f, p.x + mix(1.05, 0.5, k) * i.foot, mix(1.22, 1.5, k), p.z - mix(3.3, 2.6, k));
  frameFigure(f, body(p.x, p.z - 0.1, p.y + mix(-0.2, 0.2, k), p.y + 0.64, mix(0.34, 0.2, k)), upright(i) ? FREE.faceTall : FREE.face, i.aspect, 10, 46);
  glass(f, 0.85, 4, 0.9);
}

/** Seconds that an ordinary walk-up shows the shooter from the front, in the rounds that have it. */
const GLIMPSE = 0.85;

/**
 * The shooter backs away from the ball. `duration` is how long his face is seen first: the kicks that matter have one.
 * Of the others, every second round is seen from the front for a moment.
 */
export const walkup: Shot = (f, i) => {
  if (i.t < i.duration) { beat(i, 0); face(f, i); return; }
  const { p } = i.lead;
  const tall = tallness(i.aspect);
  if (i.rival || (i.duration === 0 && i.round % 2 === 0 && i.t < GLIMPSE)) {
    beat(i, 1);
    // From the grass in front of the ball, eye to eye while he backs away. The keeper sees his rival like this all the time.
    place(f, SPOT.x + 0.75 * i.foot, 0.62, 8.5 - 0.25 * i.t);
    frameFigure(f, body(p.x, p.z, 0.1, p.y + 0.72, 0.6), onSide(upright(i) ? FREE.walkupTall : FREE.walkup, i.foot), i.aspect, 16, 62);
    glass(f, 0.4, 9, 0.8);
    return;
  }
  beat(i, 2);
  // Behind the shooter: his back, the ball, the goal and as much stadium as the lens can hold. Pressure shortens the distance.
  place(f, mix(-0.15, -1.1, tall) * i.foot, mix(1.05, 1.5, tall), 17.7 - 0.6 * i.pressure - 0.2 * i.t);
  f.fov = mix(39, 62, tall);
  lookAt(f, 0, mix(2.15, 2.5, tall), 0);
  glass(f, 0, 12, 0.7);
};

/** What has to stay above the versus strip, metres: the crest on the chest of the shooter, and of a keeper who crouches. */
const FACEOFF = { shooter: 1.12, keeper: 0.88 };

/** Shooter's eyes, then the keeper's, each on his half of the versus strip. `side` is the half of the shooter. */
export const faceoff: Shot = (f, i) => {
  // Without a duration it is the keeper's turn at once.
  const half = Math.max(i.duration / 2, 1e-3);
  const second = i.t >= half && i.snap !== null;
  beat(i, second ? 1 : 0);
  const t = second ? i.t - half : i.t;
  const side = second ? -i.side : i.side;
  const free = upright(i) ? FREE.eyesTall : onSide(FREE.eyes, side);
  const d = 2.7 - (i.calm ? 0 : 0.3 * ease(0.3 + (0.7 * t) / half));
  // Both look across the strip, towards the other one.
  if (second) {
    const k = i.snap!.keeper.chest;
    place(f, k.x + 0.75 * side, 1.5, k.z + d);
    frameFigure(f, body(k.x, k.z + 0.25, FACEOFF.keeper, 1.76, 0.3), free, i.aspect, 10, 60);
  } else {
    const { p } = i.lead;
    place(f, p.x - 0.8 * side, 1.55, p.z - d);
    frameFigure(f, body(p.x, p.z, FACEOFF.shooter, 1.96, 0.3), free, i.aspect, 10, 60);
  }
  glass(f, 0.8, 5, 0.8);
};

/** Hands above this height carry the cup over the head; below `BELT` its blades cross the face from the front and from his left. Metres. */
const RAISED = 1.72, BELT = 1;
/** Seconds after the lift at which the ceremony goes close, and then wide. */
const ROAR = 1.9, CROWD = 3.9;

/**
 * The cup. In the menus it stands alone on its plinth. In the ceremony the height of the subject is that of the captain's
 * hands, so the pictures follow what he does: he takes it (from the side when it would cover his face, where both stand
 * next to each other), lifts it (the lens sinks and comes round to the front), roars (close, the face between his arms)
 * and shares it with the stand (low and wide: the cup rises over the crossbar).
 */
export const trophy: Shot = (f, i) => {
  const { p } = i.lead;
  const { rig } = i;
  const tall = upright(i);
  if (i.stage !== 'trophy') {
    const a = i.calm ? 0.25 : 0.42 * Math.sin(i.t * 0.24 + 0.5);
    place(f, p.x + Math.sin(a) * 4.4, 1.25, p.z + Math.cos(a) * 4.4);
    frameFigure(f, body(p.x, p.z, 0.72, 1.98, 0.3), tall ? FREE.cupTall : FREE.cup, i.aspect, 20, 60);
    glass(f, 0.45, 8, 0.35);
    return;
  }
  const free = tall ? FREE.championTall : FREE.champion;
  if (i.first) { rig.mark = -1; rig.angle = p.y < BELT ? -0.9 : -1.15; }
  if (rig.mark < 0 && (p.y > RAISED || i.t > 4)) rig.mark = i.t;
  const since = rig.mark < 0 ? 0 : i.t - rig.mark;
  if (since < ROAR) {
    beat(i, 0);
    const up = ease((p.y - 1.15) / (RAISED + 0.2 - 1.15));
    const round = i.calm ? up : ease((since + 0.25) / 1.3) * up;
    const a = mix(rig.angle - (i.calm ? 0 : 0.1 * ease(i.t / 1.2)), -0.3, round);
    const d = mix(2.9, 4.1, up);
    place(f, p.x + Math.sin(a) * d, mix(1.45, 0.72, up), p.z + Math.cos(a) * d);
    // From the belt to the tips of the cup, wherever the hands are.
    frameFigure(f, body(p.x + 0.12, p.z + 0.12, mix(p.y - 0.3, 0.95, up), Math.max(1.95, p.y + 0.92), 0.5), free, i.aspect, 14, 66);
    glass(f, 0.5, 9, 0.8);
  } else if (since < CROWD) {
    beat(i, 1);
    const k = i.calm ? 0.5 : ease(0.15 + (0.85 * (since - ROAR)) / (CROWD - ROAR));
    const a = mix(0.16, 0.3, k), d = mix(3.5, 3, k);
    place(f, p.x + Math.sin(a) * d, 1.35, p.z + Math.cos(a) * d);
    // The blades end 0.55 m over his hands, which never stop.
    frameFigure(f, body(p.x, p.z, 1.28, p.y + 0.7, 0.42), free, i.aspect, 14, 66);
    glass(f, 0.6, 8, 1);
  } else {
    beat(i, 2);
    const k = i.calm ? 0.6 : ease(0.12 + (0.88 * (since - CROWD)) / 5);
    const a = mix(-0.16, 0.08, k), d = mix(5.6, 7.4, k);
    place(f, p.x + Math.sin(a) * d, mix(0.8, 1.3, k), p.z + Math.cos(a) * d);
    moved.left = free.left; moved.right = free.right; moved.bottom = free.bottom; moved.top = mix(0.74, 0.56, k);
    frameFigure(f, body(p.x, p.z, 0, p.y + 0.7, 0.6), moved, i.aspect, 20, 62);
    glass(f, mix(0.3, 0, k), 14, 0.6);
  }
};
