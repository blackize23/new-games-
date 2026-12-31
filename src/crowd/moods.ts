/**
 * Moods of the stands. A mood is a cast of seven acts with the share of people that perform each one; an act swings
 * between two poses. Acts go from the loudest to the calmest: keen supporters pick from the front of the list.
 */
import { poseIndex, type PoseName } from './poses';

/** What comes with an act: a scarf stretched or twirled, a phone held up, the back turned to the pitch, or eyes on a neighbour. */
export const PROP = { none: 0, scarf: 1, twirl: 2, phone: 3, away: 4, friend: 5 } as const;

/** A repeated gesture. */
export interface Act {
  a: PoseName;
  b: PoseName;
  /** Part of the public that does it. */
  share: number;
  /** Swings per second. */
  rate: number;
  /** Height of the jumps, m. */
  hop: number;
  /** 0 = everyone at their own pace, 1 = in unison. */
  sync: number;
  /** Sideways swing of the body, rad. */
  sway: number;
  /** Code of `PROP`. */
  prop: number;
}

const act = (a: PoseName, b: PoseName, share: number, rate: number, o: Partial<Act> = {}): Act => ({ a, b, share, rate, hop: 0, sync: 0, sway: 0.03, prop: PROP.none, ...o });
const { scarf, twirl, phone, away, friend } = PROP;

/** Every mood by name. */
export const MOODS = {
  /** Waiting, chatting, filming the pitch. */
  idle: [
    act('clap', 'clapOpen', 0.1, 1.7), act('phone', 'phone', 0.1, 0.11, { prop: phone }), act('hug', 'hug', 0.12, 0.16, { sway: 0.05 }), act('chat', 'stand', 0.16, 0.17, { prop: friend }),
    act('cross', 'stand', 0.18, 0.13), act('rail', 'rail', 0.1, 0.1, { sway: 0.02 }), act('sit', 'sitCross', 0.24, 0.09),
  ],
  /** Singing with the team: the wall bounces together. */
  chant: [
    act('arms', 'fist', 0.18, 1.1, { hop: 0.12, sync: 0.85 }), act('scarf', 'scarf', 0.1, 1.1, { hop: 0.08, sync: 0.8, sway: 0.1, prop: scarf }), act('hug', 'hug', 0.24, 1.1, { hop: 0.13, sync: 0.9, sway: 0.08 }),
    act('point', 'fist', 0.08, 1.1, { sync: 0.7 }), act('clapHigh', 'clapHighOpen', 0.22, 2.2, { sync: 0.8 }), act('clap', 'clapOpen', 0.14, 2.2, { sync: 0.6 }), act('cross', 'stand', 0.04, 0.2),
  ],
  /** Scarves up while the teams come out. */
  anthem: [
    act('scarf', 'scarf', 0.5, 0.42, { sync: 0.8, sway: 0.13, prop: scarf }), act('hug', 'hug', 0.16, 0.42, { sync: 0.8, sway: 0.12 }), act('clapHigh', 'clapHighOpen', 0.1, 1.7, { sync: 0.5 }),
    act('phone', 'phone', 0.1, 0.2, { prop: phone }), act('arms', 'arms', 0.05, 0.3), act('relief', 'relief', 0.05, 0.2), act('stand', 'point', 0.04, 0.2, { prop: friend }),
  ],
  /** Booing the opponent's kicker. */
  jeer: [
    act('jeer', 'jeerDown', 0.24, 1.5, { sync: 0.1 }), act('point', 'jeer', 0.18, 1.1), act('arms', 'jeer', 0.12, 1.3), act('heavens', 'jeerDown', 0.12, 0.8),
    act('mouth', 'mouth', 0.12, 0.4), act('cross', 'stand', 0.14, 0.2), act('sitLean', 'sit', 0.08, 0.2),
  ],
  /** Applause that asks for more. */
  spur: [
    act('fist', 'vee', 0.14, 1.2, { hop: 0.05, sync: 0.4 }), act('scarf', 'scarf', 0.08, 0.5, { sync: 0.5, sway: 0.08, prop: scarf }), act('clapHigh', 'clapHighOpen', 0.28, 2.2, { sync: 0.75 }), act('point', 'fist', 0.08, 1.2),
    act('clap', 'clapOpen', 0.24, 2.2, { sync: 0.65 }), act('hug', 'hug', 0.08, 0.5, { sway: 0.06 }), act('sitClap', 'sitClapOpen', 0.1, 2.1, { sync: 0.3 }),
  ],
  /** Nobody breathes: everyone has their own way to wait. */
  hush: [
    act('scarf', 'scarf', 0.08, 0.14, { sway: 0.03, prop: scarf }), act('pray', 'hide', 0.15, 0.06, { sway: 0.02 }), act('hug', 'hug', 0.17, 0.2), act('phone', 'phone', 0.08, 0.1, { prop: phone }),
    act('mouth', 'cross', 0.17, 0.07, { sway: 0.02 }), act('chat', 'cross', 0.14, 0.09, { prop: friend }), act('rail', 'sitLean', 0.21, 0.05, { sway: 0.015 }),
  ],
  /** A decisive kick: hands together, neighbours held, phones and scarves up in silence, and some cannot look. */
  vigil: [
    act('scarf', 'scarf', 0.16, 0.18, { sync: 0.7, sway: 0.05, prop: scarf }), act('pray', 'hide', 0.24, 0.07, { sway: 0.02 }), act('hug', 'hug', 0.24, 0.18, { sync: 0.5, sway: 0.05 }), act('phone', 'phone', 0.06, 0.1, { prop: phone }),
    act('mouth', 'pray', 0.14, 0.09, { sway: 0.02 }), act('hide', 'cross', 0.06, 0.05, { prop: away }), act('sitLean', 'sitLean', 0.1, 0.24, { sway: 0.015 }),
  ],
  /** The run-up and the flight of the ball: bodies forward, hands in. Nobody holds their head before there is a reason. */
  rise: [
    act('pump', 'mouth', 0.24, 0.4), act('pray', 'pray', 0.16, 0.3, { sway: 0.01 }), act('hug', 'hug', 0.18, 0.3), act('rail', 'rail', 0.1, 0.3, { sway: 0.01 }),
    act('hide', 'hide', 0.05, 0.2, { prop: away }), act('mouth', 'mouth', 0.18, 0.4, { sway: 0.01 }), act('stand', 'pump', 0.09, 0.4),
  ],
  /** Goal: arms as long as they go. The leaps of the first seconds are the burst of the director, not these hops. */
  erupt: [
    act('arms', 'vee', 0.42, 1.7, { hop: 0.3, sway: 0.1 }), act('vee', 'arms', 0.16, 2.1, { hop: 0.26, sway: 0.08 }), act('scarf', 'scarf', 0.12, 1.8, { hop: 0.24, sway: 0.14, prop: scarf }), act('fist', 'fist', 0.05, 2.3, { hop: 0.24, prop: twirl }),
    act('hug', 'hug', 0.17, 1.6, { hop: 0.22, sway: 0.14, prop: friend }), act('fist', 'arms', 0.05, 1.5, { hop: 0.2 }), act('clapHigh', 'clapHighOpen', 0.03, 2.6, { hop: 0.1 }),
  ],
  /** What follows a goal: the stand jumps as one. */
  party: [
    act('scarf', 'scarf', 0.16, 1.25, { hop: 0.14, sync: 0.85, sway: 0.1, prop: scarf }), act('fist', 'arms', 0.22, 1.25, { hop: 0.22, sync: 0.9 }), act('hug', 'hug', 0.24, 1.25, { hop: 0.18, sync: 0.9 }),
    act('fist', 'fist', 0.08, 1.25, { hop: 0.16, sync: 0.8, prop: twirl }), act('point', 'fist', 0.08, 1.25, { hop: 0.06, sync: 0.6 }), act('clapHigh', 'clapHighOpen', 0.16, 2.5, { sync: 0.7 }), act('phone', 'phone', 0.06, 0.3, { prop: phone }),
  ],
  /** Our keeper stopped it or it went out: relief first, fists after. */
  roar: [
    act('pump', 'fist', 0.24, 1.9, { hop: 0.14 }), act('relief', 'arms', 0.16, 0.55), act('hug', 'hug', 0.18, 1.5, { hop: 0.12, prop: friend }), act('arms', 'fist', 0.14, 1.7, { hop: 0.18 }),
    act('point', 'clap', 0.08, 1), act('clapHigh', 'clapHighOpen', 0.14, 2.6), act('clap', 'clapOpen', 0.06, 2.8),
  ],
  /** Neutral approval. */
  applause: [
    act('arms', 'clapHigh', 0.12, 1.4), act('clapHigh', 'clapHighOpen', 0.16, 2.4), act('phone', 'phone', 0.06, 0.2, { prop: phone }), act('point', 'clap', 0.06, 0.7, { prop: friend }),
    act('clap', 'clapOpen', 0.32, 2.7), act('cross', 'stand', 0.06, 0.2), act('sitClap', 'sitClapOpen', 0.22, 2.6),
  ],
  /** So close. */
  groan: [
    act('headHold', 'headHold', 0.36, 0.3, { sway: 0.05 }), act('heavens', 'heavens', 0.13, 0.3), act('hide', 'hide', 0.13, 0.2, { sway: 0.02 }), act('bent', 'bent', 0.12, 0.2, { sway: 0.01 }),
    act('headHold', 'slump', 0.1, 0.18), act('cross', 'headHold', 0.08, 0.14, { prop: away }), act('sitCrushed', 'sitCrushed', 0.08, 0.2),
  ],
  /** It is over and we lost: nobody has the strength to lift an arm. */
  broken: [
    act('headHold', 'slump', 0.08, 0.08), act('hide', 'slump', 0.1, 0.07), act('slump', 'slump', 0.26, 0.1, { sway: 0.015 }), act('bent', 'bent', 0.08, 0.1, { sway: 0.01 }),
    act('cross', 'stand', 0.14, 0.06), act('slump', 'cross', 0.1, 0.05, { prop: away }), act('sitCrushed', 'sitCrushed', 0.24, 0.12),
  ],
} as const satisfies Record<string, readonly [Act, Act, Act, Act, Act, Act, Act]>;

/** Name of a mood. */
export type MoodName = keyof typeof MOODS;

/** Acts of a mood and numbers of an act in uniforms. */
export const ACTS = 7;
export const ACT_STRIDE = 8;

/** Write a mood at `offset`: poses, rate, hop | sync, accumulated share, sway, prop. `energy` scales jumps and pace. */
export function writeMood(name: MoodName, energy: number, out: Float32Array, offset: number): void {
  let sum = 0;
  for (let i = 0; i < ACTS; i++) {
    const a: Act = MOODS[name][i]!;
    sum += a.share;
    const o = offset + i * ACT_STRIDE;
    out[o] = poseIndex(a.a);
    out[o + 1] = poseIndex(a.b);
    out[o + 2] = a.rate * (0.92 + 0.12 * energy);
    out[o + 3] = a.hop * (0.55 + 0.6 * energy);
    out[o + 4] = a.sync;
    out[o + 5] = sum;
    out[o + 6] = a.sway;
    out[o + 7] = a.prop;
  }
}
