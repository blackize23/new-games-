/**
 * What flies during the ceremony of the champions, written on its song: paper, rolls and shells. Everything is a function of the second of
 * the song, so that any second can be the first one that somebody sees. Nothing here imports three.js: the lights read it too.
 */
import { beat, ENTRY, SONG, span } from '../ceremony/score';
import { HUG, PLINTH } from '../ceremony/marks';
import { Dice } from './ballistics';

/** Colours of the party: both of the club, gold and white. */
export const PALETTE = { first: 0, second: 1, gold: 2, white: 3 } as const;
type Tint = (typeof PALETTE)[keyof typeof PALETTE];
/** Shapes of a shell: a round one with a heart, one that hangs and weeps, a ring with a heart; and a fountain of sparks that burns on the grass. */
export const SHAPE = { peony: 0, willow: 1, ring: 2, fountain: 3 } as const;
type Shape = (typeof SHAPE)[keyof typeof SHAPE];

/** Paper cannons around a point of the pitch. */
export interface Volley {
  at: number;
  /** Centre of the circle of cannons and its radius, m. */
  x: number; z: number; radius: number;
  /** 0..1 */
  strength: number;
  /** Share of the paper that is gold. */
  gold: number;
}
const volley = (at: number, where: { x: number; z: number }, radius: number, strength: number, gold: number): Volley => ({ at, x: where.x, z: where.z, radius, strength, gold });

/** Every volley, in order. Two of them may be in the air at once, never three. */
export const VOLLEYS: readonly Volley[] = [
  volley(ENTRY, { x: 0, z: 9 }, 10, 0.6, 0), volley(SONG.lead, HUG, 8, 0.75, 0), volley(SONG.drop, PLINTH, 7.5, 1, 0.45), volley(SONG.turn, PLINTH, 9, 0.9, 0.3),
  volley(SONG.anthem, PLINTH, 9, 0.9, 0.35), volley(SONG.last, PLINTH, 8, 0.8, 0.6), volley(SONG.finale, PLINTH, 8.5, 1, 0.45),
];
/** Seconds at which the rolls of paper are thrown. */
export const ROLLS: readonly number[] = [SONG.drop, SONG.turn, SONG.finale];
/** Longest time that a roll is in the picture, s. */
export const ROLL_LIFE = 6.5;

/** Index of the last entry of `list` that has begun at `t`, -1 before the first. */
export function lastOf(list: readonly { at: number }[], t: number): number {
  let i = -1;
  while (i + 1 < list.length && list[i + 1]!.at <= t) i++;
  return i;
}

/** A level that goes in a straight line from one point to the next: second and value. */
type Line = readonly (readonly [at: number, value: number])[];
/** Value of a line at a second of the song. */
export function along(line: Line, t: number): number {
  if (t <= line[0]![0]) return line[0]![1];
  for (let i = 1; i < line.length; i++) {
    const [b, to] = line[i]!;
    if (t >= b) continue;
    const [a, from] = line[i - 1]!;
    return from + ((to - from) * (t - a)) / (b - a);
  }
  return line[line.length - 1]![1];
}

const HUG_AT = span('hug').at, WALK = span('walk').at;
/** Amount of paper that falls everywhere, 0..1. After the last chord a few pieces go on for as long as somebody looks. */
export const RAIN: Line = [
  [HUG_AT, 0], [HUG_AT + 1.2, 0.35], [SONG.answer, 0.55], [WALK, 0.3], [WALK + 1.5, 0.06], [SONG.void, 0.03], [SONG.drop, 0.05], [SONG.drop + 0.7, 0.9], [SONG.turn, 0.7],
  [SONG.turn + 1, 0.95], [SONG.anthem, 0.7], [SONG.anthem + 1.2, 1], [SONG.last, 0.8], [SONG.rest, 0.45], [SONG.finale, 0.35], [SONG.finale + 0.9, 0.9], [SONG.close, 0.8], [SONG.end + 3, 0.1],
];
/** How heavy and slow it falls, 0..1. */
export const SLOW: Line = [[SONG.anthem - 1, 0], [SONG.anthem + 1, 1]];
/** Share of gold in that paper. */
export const GILT: Line = [[SONG.drop, 0], [SONG.drop + 0.1, 0.4], [SONG.last, 0.4], [SONG.last + 1, 0.6]];
/** Paper lying on the grass, 0..1. */
export const FALLEN: Line = [[HUG_AT + 3, 0], [WALK, 0.16], [SONG.drop + 2, 0.18], [SONG.turn, 0.5], [SONG.anthem, 0.72], [SONG.last, 1]];

/** One shell over the roofs, or one fountain on the grass. */
export interface Shell {
  at: number;
  x: number; y: number; z: number;
  /** Radius at which it hangs, m; for a fountain the speed of its sparks, m/s. */
  size: number;
  shape: Shape;
  tint: Tint; heart: Tint;
  /** It is seen climbing before it opens. */
  climbs: boolean;
  /** 0..1, for everything that should not repeat. */
  seed: number;
}

/** Seconds that a shell climbs and that it lives once open. */
export const CLIMB = 0.85, SHELL_LIFE = 3.6;
/** Seconds that a fountain burns. */
export const BURN = 2.2;
/** Directions of the sky from the plinth: over the stand behind the goal, over the far one, and over the sides. */
const HOME = 0, FAR = 1, SIDE = 2;

function compose(): Shell[] {
  const all: Shell[] = [], dice = new Dice();
  dice.seed(1111);
  const open = (at: number, sky: number, across: number, high: number, big = 1): void => {
    const n = all.length, ring = n % 5 === 3, willow = n % 4 === 1;
    // The lens of the lift looks up from the grass: whatever opens under 48 degrees is behind the roof, and over 60 out of the picture.
    const d = sky === HOME ? dice.range(31, 36) : sky === FAR ? dice.range(118, 136) : dice.range(56, 64);
    const lift = sky === FAR ? 2 : sky === SIDE ? 1.25 : 1, turn = sky === HOME ? Math.PI : sky === FAR ? 0 : across > 0 ? Math.PI / 2 : -Math.PI / 2;
    const a = turn + (sky === SIDE ? dice.spread(0.35) : across * (sky === FAR ? 0.44 : 0.8));
    all.push({
      at, x: PLINTH.x + Math.sin(a) * d, y: sky === HOME ? 43 + 9 * high + dice.spread(1) : (25 + 13 * high + dice.spread(1.5)) * lift, z: PLINTH.z + Math.cos(a) * d, size: dice.range(10, 13.5) * big * (sky === FAR ? 2 : sky === HOME ? 0.8 : 1),
      shape: willow ? SHAPE.willow : ring ? SHAPE.ring : SHAPE.peony, tint: willow ? PALETTE.gold : n % 3 === 2 ? PALETTE.second : PALETTE.first, heart: n % 2 ? PALETTE.white : PALETTE.gold,
      climbs: at > SONG.drop + 2, seed: dice.next(),
    });
  };
  /** A whole sky at once. */
  const wall = (at: number): void => {
    for (const across of [-0.62, -0.24, 0.2, 0.58]) open(at, HOME, across, across * across < 0.1 ? 0.95 : 0.6, 1.15);
    for (const across of [-0.95, -0.4, 0.15, 0.8]) open(at, FAR, across, Math.abs(across) < 0.5 ? 0.9 + across * 0.4 : 0.35, 1.15);
  };
  /** One at each end, never in the same place twice running. */
  const pair = (at: number, n: number): void => {
    const side = n % 2 ? 1 : -1;
    open(at, HOME, side * dice.range(0.25, 0.9), dice.next());
    open(at, FAR, -side * dice.range(0.1, 0.9), dice.next());
  };
  /** Sparks from the grass, where a lens that looks at the heroes cannot miss them: beside the goal, or on the other side of them. */
  const fountains = (at: number, z: number, places: readonly number[]): void => {
    for (const x of places) for (const side of [1, -1]) {
      all.push({ at, x: side * x, y: 0.05, z: z - Math.abs(x) * 0.08 * Math.sign(z), size: z < 0 ? 15 - x * 0.35 : 12.5 - x * 0.2, shape: SHAPE.fountain, tint: PALETTE.gold, heart: PALETTE.white, climbs: false, seed: dice.next() });
    }
  };
  const BAR = 4;
  wall(SONG.drop);
  fountains(SONG.drop, -1.6, [5.2, 8.4, 11.6]);
  pair(beat(2), 0); pair(beat(3), 1);
  for (let n = 1; beat(n * BAR) < SONG.turn - 1; n++) { pair(beat(n * BAR), n); if (n % 2) open(beat(n * BAR), SIDE, 1, 0.6); else open(beat(n * BAR), SIDE, -1, 0.6); }
  wall(SONG.turn);
  fountains(SONG.turn, 24, [6, 11]);
  for (let n = 17; n <= 24; n++) if (n !== 20) pair(beat(n), n); else { pair(beat(n), n); open(beat(n), HOME, 0, 1, 1.2); }
  pair(beat(28), 1);
  wall(SONG.anthem);
  fountains(SONG.anthem, -1.6, [5.2, 8.4, 11.6]);
  for (let n = 34; n <= 40; n += 2) pair(beat(n), n / 2);
  pair(beat(44), 0);
  wall(SONG.finale);
  fountains(SONG.finale, -1.6, [5.2, 8.4, 11.6]);
  for (let n = 1; n <= 4; n++) pair(SONG.finale + n * (beat(1) - beat(0)), n);
  // The last one alone, large and golden, and it takes its time to fall.
  all.push({ at: SONG.close, x: 3, y: 50, z: PLINTH.z - 35, size: 13, shape: SHAPE.willow, tint: PALETTE.gold, heart: PALETTE.white, climbs: true, seed: 0.5 });
  return all;
}
/** Every shell of the night, in order. */
export const SHELLS: readonly Shell[] = compose();

/** Light that the open shells throw on the ground, 0..1. It swells and dies softly: those that open together are one light, and there are never more than three in a second. */
export function skyLight(t: number): number {
  if (t < SONG.drop) return 0;
  let sum = 0, last = NaN;
  for (const s of SHELLS) {
    const age = t - s.at;
    if (age < 0) break;
    if (age > 2.5 || s.at === last || s.shape === SHAPE.fountain) continue;
    last = s.at;
    sum += (age / 0.16) * Math.exp(1 - age / 0.16) * 0.35 + 0.5 * Math.min(1, age / 0.2) * Math.exp(-age / 0.7);
  }
  return sum / (1 + 0.6 * sum);
}
