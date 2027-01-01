import type { StadiumId } from '../core/contracts';
import { GOAL, SPOT } from '../core/constants';
import type { ShotName } from '../engine/viewContracts';
import { FRAME } from '../physics/goalGeometry';
import { CEREMONY } from './ceremony';
import { fovOf, frameFigure, lookAt, lookBeside, place, tangent, type Frame, type Window } from './lens';
import { clamp, ease, mix, wrap } from './motion';
import { faceoff, goalReaction, missReaction, saveReaction, trophy, walkup } from './performers';
import { ballFollow, replayBehindNet, replayKeeper, replayLow, replaySide } from './replays';
import { body, FREE, glass, onSide, tallness, upright, type Shot, type ShotInput } from './rig';

/** Shots of this department: exactly those of the contract. */
export type CameraShot = ShotName | 'stand';

// ── Gameplay ──

/** What each ground changes in the view of the shooter: height of the lens, metres, height in the picture and size of the goal. */
const VENUES: Record<StadiumId, { y: number; at: number; goal: number }> = {
  caldera: { y: 0, at: 0, goal: 1 }, harbor: { y: -0.4, at: -0.05, goal: 0.94 }, rooftop: { y: -0.45, at: -0.06, goal: 0.93 },
};

/** Half width of the goal including the woodwork. */
const GOAL_HALF = FRAME.x + FRAME.radius;
const GOAL_MID = GOAL.height / 2;

/**
 * Gameplay cameras. `wide` holds from 3:2 upwards and `tall` on phones held upright; in between they are mixed.
 * `goal` is the share of the picture width that the goal takes, `at` the height in the picture (NDC) of the anchor:
 * the ball for the shooter, the middle of the goal for the keeper.
 *
 * With the goal filling the width, the size of the shooter that the keeper has to read depends on one thing only: how far
 * `back` the lens stands. At 20 m he is twice as big as from the grass behind the net. Held upright not even the far end of
 * the ground is enough: there he and the ball are drawn `stature` times their size, as film makers do with a model.
 */
export const VIEWS = {
  kicker: { wide: { x: 1.05, y: 1.5, z: 20.5, at: -0.56 }, tall: { x: -0.62, y: 3.6, z: 21, at: -0.3 }, goal: { wide: 0.46, tall: 0.85, max: 0.9 }, run: 0.09, rise: { wide: 3.55, tall: 4.1, over: 0.55 }, still: { y: 4.6, z: 28, at: -0.47, goal: 0.85, tall: 4.1 }, pressure: { goal: 0.12, step: 0.3, sink: 0.22, behind: 0.35 }, narrow: 1.69 },
  keeper: { wide: { back: 20, y: 3.35, side: 3, at: -0.3 }, tall: { back: 31, y: 10.7, side: 0, at: -0.7, stature: 1.8 }, goal: { wide: 0.84, tall: 0.92 }, pull: 0.3, pressure: 0.1 },
} as const;

/** The shooter on his mark, metres: his outer arm and his place. The picture keeps `MARGIN` (NDC) outside that arm. */
const MARK = { x: 1.93, z: 14.1 }, MARGIN = 0.05;
/** Right edge of the goal at its largest, at the end of the run (NDC). */
const GOAL_EDGE = 0.86, GOAL_EDGE_TALL = 0.95;

const kickerView: Shot = (f, i) => {
  const V = VIEWS.kicker;
  const tall = tallness(i.aspect);
  // Reduced motion: one still picture from the run to the net, so high and so far back that he never hides the keeper.
  const still = i.calm ? V.still : null;
  const run = i.snap && !still ? ease(i.snap.kicker.run01) : 0;
  const near = still ? 0 : ease(i.linger / 0.5);
  // Beside the shooter on wide pictures; narrower ones pull the lens back behind him so that he stays in the frame.
  // When it matters the lens comes closer, sinks and goes further behind him.
  const heavy = ease((i.pressure - 0.25) / 0.6), own = VENUES[i.venue];
  const beside = clamp(V.wide.x - V.narrow * (16 / 9 - i.aspect), V.tall.x, V.wide.x) - V.pressure.behind * heavy * (1 - tall);
  place(f, beside * i.foot,
    mix(still ? still.y : V.wide.y + own.y, still ? still.tall : V.tall.y, tall) - (still ? 0 : V.pressure.sink * heavy),
    mix(still ? still.z : V.wide.z, V.tall.z, tall) - V.pressure.step * heavy);
  // Share of the width: constant angle on anything wider than 16:9, growing as the picture gets narrower.
  const wide = i.aspect > 16 / 9 ? (V.goal.wide * (16 / 9)) / i.aspect : mix(V.goal.tall, V.goal.wide, clamp((i.aspect - 0.46) / (16 / 9 - 0.46), 0, 1));
  const grown = 1 + V.run * run + 0.05 * near;
  // The whole back of the shooter stays in the picture: the goal gives way to the other side, and grows no further than
  // both fit. `back` is where his outer arm is, in half widths of the goal; it does not depend on the run, so nothing
  // slides under the aim.
  const back = ((MARK.x + (beside * MARK.z) / f.pos.z) * f.pos.z) / (GOAL_HALF * (f.pos.z - MARK.z));
  const room = 1 - MARGIN;
  const size = Math.min(wide * mix(still ? still.goal : own.goal, 1, tall) * (1 + V.pressure.goal * heavy), (mix(GOAL_EDGE, GOAL_EDGE_TALL, tall) + room) / (1 + V.run + back));
  const aside = Math.max(0, back * size - room);
  const share = Math.min(V.goal.max, size * grown);
  f.fov = fovOf(GOAL_HALF / (share * i.aspect * f.pos.z));
  lookBeside(f, SPOT.x, 0.13, SPOT.z, 0, mix(still ? still.at : V.wide.at + own.at, V.tall.at, tall) - 0.03 * heavy, i.aspect);
  f.yaw = Math.atan2(f.pos.x, f.pos.z) + i.foot * Math.atan(aside * tangent(f.fov) * i.aspect);
  // The ball has gone and there is nothing left to aim: the lens rises over the shooter until keeper, ball and net stand
  // clear of his back. It tilts as it rises, so the goal stays where it was in the picture.
  const free = still || !i.snap || i.snap.kicker.phase !== 'follow' ? 0 : ease(i.snap.kicker.t / V.rise.over);
  if (free > 0) {
    const y = mix(f.pos.y, mix(V.rise.wide, V.rise.tall, tall), free);
    f.pitch += Math.atan2(GOAL_MID - y, f.pos.z) - Math.atan2(GOAL_MID - f.pos.y, f.pos.z);
    f.pos.y = y;
  }
  glass(f, 0, 10, 0.16);
  if (near > 0) glance(f, i, near * 0.2);
};

/** The boards behind the goal, metres: where their front is and how high they reach. The keeper's lens films from beyond them. */
const BOARDS = { z: -6.9, top: 1.6 };

/**
 * What the kick does to the people: low in the box, the net that still moves and the beaten keeper in front, and the home
 * stand behind them. It looks to the side where the ball went, for less than a second, between the goal and whoever scored.
 */
const stand: Shot = (f, i) => {
  const s = (i.outcome?.at.x ?? 1) < 0 ? -1 : 1;
  const tall = tallness(i.aspect);
  const push = i.calm ? 0.5 : ease(0.2 + (0.8 * i.t) / i.duration);
  if (i.outcome && !i.outcome.scored) {
    // No net to look at: the first rows, near enough to see where they put their hands.
    place(f, s * 2.5, 1.7, 3.5);
    f.fov = mix(mix(31, 44, tall), mix(27, 38, tall), push);
    lookAt(f, s * 11, 3.3, -11);
  } else {
    // The post and the net at one side, and so near to the people that one sees them jump.
    place(f, s * mix(0.6, 1.2, tall), 0.9, mix(4.4, 5.6, tall));
    f.fov = mix(mix(36, 52, tall), mix(29, 44, tall), push);
    lookAt(f, s * mix(6.9, 6.7, tall), mix(2.9, 2.2, tall), -7.5);
  }
  glass(f, 0, 14, 0.9);
};

/**
 * Over the goalkeeper with a long lens from the stand behind him, filming through it. On wide pictures it stands a step
 * to the side of the run-up, so that keeper, ball and shooter are next to each other, and just high enough for the whole
 * shooter to fit under the crossbar with the boards and the far goal above it. Held upright there is no room under the
 * bar: from higher up he stands over it. The run pulls the lens back while it zooms: the goal does not move, so neither
 * does the target, and the shooter grows.
 */
const keeperView: Shot = (f, i) => {
  const V = VIEWS.keeper;
  const tall = ease((1.25 - i.aspect) / 0.4);
  const run = i.snap ? ease(i.snap.kicker.run01) : 0;
  const near = ease(i.linger / 0.5);
  const pull = 1 + (i.calm ? 0 : V.pull * run) + V.pressure * ease((i.pressure - 0.25) / 0.6);
  const back = mix(V.wide.back, V.tall.back, tall) * pull;
  // Held upright it also rises as it goes back: on the same line of sight the ball stays over the crossbar until it is hit.
  place(f, -mix(V.wide.side, V.tall.side, tall) * i.foot, mix(V.wide.y, V.tall.y * pull, tall), -back);
  const { x, y, z } = f.pos;
  const far = Math.sqrt(x * x + z * z);
  // Constant angle on anything wider than 16:9, like the view of the shooter.
  const share = mix(V.goal.wide * Math.min(1, 16 / 9 / i.aspect), V.goal.tall, tall);
  // The squarer the picture the lower the goal, or it would show where the turf ends.
  const at = mix(V.wide.at - 0.2 * clamp(16 / 9 - i.aspect, 0, 0.5), V.tall.at, tall);
  // One post is nearer to the lens than the other: turn and zoom until both are at the same distance from the middle, or
  // the goal would slide while the lens moves back.
  let yaw = Math.atan2(x, z), pitch = 0, t = 0.2;
  for (let n = 0; n < 4; n++) {
    const sin = Math.sin(yaw), cos = Math.cos(yaw), rise = (GOAL_MID - y) * Math.sin(pitch), level = Math.cos(pitch);
    const a = (cos * (GOAL_HALF - x) + sin * z) / ((z * cos - (GOAL_HALF - x) * sin) * level + rise);
    const b = (cos * (-GOAL_HALF - x) + sin * z) / ((z * cos + (GOAL_HALF + x) * sin) * level + rise);
    t = Math.abs(b - a) / (2 * share * i.aspect);
    yaw -= Math.atan((a + b) / 2);
    pitch = Math.atan2(GOAL_MID - y, far) - Math.atan(at * t);
  }
  f.fov = fovOf(t);
  f.yaw = yaw;
  f.pitch = pitch;
  f.focus = far;
  // The near plane is square to the lens: the corner of the picture that reaches it first has to be past the boards.
  const past = ((BOARDS.z - z) * far) / (-z - Math.abs(x) * t * i.aspect);
  f.near = past * Math.cos(pitch) + (y - BOARDS.top) * Math.sin(-pitch);
  f.stature = mix(1, V.tall.stature, tall);
  glass(f, 0, 10, 0.16);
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

// ── Menus ──

/** Seconds from the ball to the whole ground when the menu opens. */
const REVEAL = 9;
const menuOrbit: Shot = (f, i) => {
  const out = i.reveal ? ease((i.t - 0.5) / REVEAL) : 1;
  const a = i.calm ? -0.04 : -0.04 + 0.2 * Math.sin(i.t * 0.09);
  const tall = tallness(i.aspect);
  const r = mix(mix(1.15, 1.5, tall), 5.6, out);
  place(f, Math.sin(a) * r, mix(0.2, mix(0.62, 0.95, tall), out), SPOT.z + Math.cos(a) * r);
  f.fov = mix(mix(34, 46, tall), mix(39, 54, tall), out);
  // The interface lives on the left (or below, held upright): ball and goal take the free side.
  lookBeside(f, SPOT.x, 0.13, SPOT.z, mix(i.aspect > 2 ? 0.62 : 0.3, 0, tall), mix(mix(-0.12, -0.3, out), mix(0.24, 0.3, out), tall), i.aspect);
  // Phones on their side leave even less room.
  const free = i.aspect > 2 ? 0.66 : 0.36;
  const goal = Math.atan2(f.pos.x, f.pos.z) + Math.atan(mix(free, 0, tall) * tangent(f.fov) * i.aspect);
  f.yaw = mix(f.yaw, mix(goal, f.yaw, 0.2), out);
  glass(f, mix(0.75, 0.12, out), mix(5, 16, out), 0.5);
};

const splash: Shot = (f, i) => {
  place(f, 0, 7.5, 34 - (i.calm ? 0 : 3 * ease(i.t / 8)));
  f.fov = upright(i) ? 66 : 44;
  lookAt(f, 0, 5, 0);
  glass(f, 0, 20, 0.3);
};

const stadiumIntro: Shot = (f, i) => {
  // A crane move that comes down on the goal; in the menus it goes up again and never stops.
  const period = Math.max(0.5, i.duration);
  const k = i.calm ? 0.7 : 0.5 - 0.5 * Math.cos(Math.PI * (i.t / period));
  place(f, mix(20, 7, k), mix(11, 4.4, k), mix(36, 27.5, k));
  f.fov = upright(i) ? 64 : mix(46, 42, k);
  lookBeside(f, 0, 1.2, 0, 0, mix(0.02, 0.2, k), i.aspect);
  glass(f, 0, 20, 0.35);
};

/** The hero of the menus from head to toe, in the part of a picture held upright that `tallWindow` gives him. */
const POSTER_SIDE = -0.12;
const wholeHero = (tallWindow: (aspect: number) => Window): Shot => (f, i) => {
  const { p } = i.lead;
  const tall = upright(i);
  const a = i.calm ? 0 : 0.035 * Math.sin(i.t * 0.3);
  const d = tall ? 6.2 : 5.4;
  place(f, p.x + Math.sin(a) * d, 1.2, p.z + Math.cos(a) * d);
  frameFigure(f, body(p.x, p.z, 0, 1.92, 0.42), onSide(tall ? tallWindow(i.aspect) : FREE.hero, i.side), i.aspect, 18, 60);
  glass(f, 0.3, 9, 0.35);
};
const portrait = wholeHero(() => FREE.heroTall);
/** The title: from the grass, close, with a wide lens. He towers over the ground that burns behind him, and the ball waits on his free side. */
const poster: Shot = (f, i) => {
  const { p } = i.lead;
  const tall = upright(i), stocky = tall && i.aspect > 0.53, d = stocky ? 5.3 : tall ? 4.1 : 4.3;
  // A slow breath of the crane: sideways, and a hand up and down.
  const a = POSTER_SIDE + (i.calm ? 0 : 0.05 * Math.sin(i.t * 0.24));
  place(f, p.x + Math.sin(a) * d, 0.5 + (i.calm ? 0 : 0.07 * Math.sin(i.t * 0.17)), p.z + Math.cos(a) * d);
  frameFigure(f, body(p.x, p.z, 0, 1.92, 0.42), onSide(stocky ? FREE.posterShort : tall ? FREE.posterTall : FREE.hero, i.side), i.aspect, 18, 66);
  glass(f, 0.22, 9, 0.35);
};
/** Dressing room close-ups: `low` to `high` metres of the hero, seen from `height`. */
const closeUp = (low: number, high: number, half: number, height: number, distance: number): Shot => (f, i) => {
  const { p } = i.lead;
  const a = i.calm ? 0.16 : 0.16 + 0.05 * Math.sin(i.t * 0.32);
  place(f, p.x + Math.sin(a) * distance, height, p.z + Math.cos(a) * distance);
  frameFigure(f, body(p.x, p.z + 0.1, low, high, half), onSide(upright(i) ? FREE.closeTall : FREE.close, i.side), i.aspect, 12, 60);
  glass(f, 0.7, 5, 0.35);
};

/** Every shot by name. */
export const SHOTS: Record<CameraShot, Shot> = {
  menuOrbit, splash, stadiumIntro, faceoff, walkup, kickerView, keeperView, versusView: kickerView, training: kickerView,
  stand, ballFollow, goalReaction, saveReaction, missReaction, replayBehindNet, replaySide, replayLow, replayKeeper,
  portrait, poster, portraitHead: closeUp(1.3, 2, 0.24, 1.62, 2.5), portraitFeet: closeUp(-0.04, 0.62, 0.34, 0.62, 2.5), trophy, ...CEREMONY,
};
