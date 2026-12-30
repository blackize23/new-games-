/**
 * Moods of the stands. A mood is a cast of up to four acts with the share of people that perform each one; an act swings
 * between two poses. Acts go from the loudest to the calmest: keen supporters pick from the front of the list.
 */
import { poseIndex, type PoseName } from './poses';

/** What the scarf does during an act: 0 round the neck, 1 stretched between the hands, 2 twirled overhead. */
export type ScarfUse = 0 | 1 | 2;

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
  scarf: ScarfUse;
}

const act = (a: PoseName, b: PoseName, share: number, rate: number, o: Partial<Act> = {}): Act => ({ a, b, share, rate, hop: 0, sync: 0, sway: 0.03, scarf: 0, ...o });

/** Every mood by name. */
export const MOODS = {
  /** Waiting, chatting, filming the pitch. */
  idle: [act('clap', 'clapOpen', 0.12, 1.7), act('stand', 'phone', 0.2, 0.11), act('cross', 'stand', 0.24, 0.13), act('sit', 'sitCross', 0.44, 0.09)],
  /** Singing with the team: the wall bounces together. */
  chant: [act('arms', 'fist', 0.22, 1.1, { hop: 0.12, sync: 0.85 }), act('hug', 'hug', 0.26, 1.1, { hop: 0.13, sync: 0.9, sway: 0.08 }), act('clapHigh', 'clapHighOpen', 0.3, 2.2, { sync: 0.8 }), act('clap', 'clapOpen', 0.22, 2.2, { sync: 0.6 })],
  /** Scarves up while the teams come out. */
  anthem: [act('scarf', 'scarf', 0.62, 0.42, { sync: 0.8, sway: 0.13, scarf: 1 }), act('hug', 'hug', 0.12, 0.42, { sync: 0.8, sway: 0.12 }), act('clapHigh', 'clapHighOpen', 0.12, 1.7, { sync: 0.5 }), act('phone', 'phone', 0.14, 0.2)],
  /** Booing the opponent's kicker. */
  jeer: [act('jeer', 'jeerDown', 0.3, 1.5, { sync: 0.1 }), act('point', 'jeer', 0.2, 1.1), act('arms', 'jeer', 0.2, 1.3), act('cross', 'stand', 0.3, 0.2)],
  /** Applause that asks for more. */
  spur: [act('fist', 'arms', 0.16, 1.2, { hop: 0.05, sync: 0.4 }), act('clapHigh', 'clapHighOpen', 0.32, 2.2, { sync: 0.75 }), act('clap', 'clapOpen', 0.34, 2.2, { sync: 0.65 }), act('sitClap', 'sitClapOpen', 0.18, 2.1, { sync: 0.3 })],
  /** Nobody breathes. */
  hush: [act('mouth', 'mouth', 0.3, 0.25, { sway: 0.02 }), act('hug', 'hug', 0.2, 0.2, { sway: 0.03 }), act('cross', 'mouth', 0.24, 0.12, { sway: 0.02 }), act('sitLean', 'sitLean', 0.26, 0.2, { sway: 0.015 })],
  /** A decisive kick: hands together, neighbours held, phones and scarves up in silence. */
  vigil: [act('scarf', 'scarf', 0.2, 0.18, { sync: 0.7, sway: 0.05, scarf: 1 }), act('mouth', 'headHold', 0.32, 0.12, { sway: 0.02 }), act('hug', 'hug', 0.24, 0.18, { sync: 0.5, sway: 0.05 }), act('phone', 'mouth', 0.24, 0.1)],
  /** The run-up and the flight of the ball. */
  rise: [act('pump', 'mouth', 0.4, 0.5), act('mouth', 'mouth', 0.3, 0.4), act('hug', 'hug', 0.12, 0.3), act('stand', 'pump', 0.18, 0.4)],
  /** Goal. */
  erupt: [act('arms', 'clapHighOpen', 0.4, 2.1, { hop: 0.34 }), act('fist', 'arms', 0.26, 1.9, { hop: 0.28 }), act('hug', 'arms', 0.16, 1.7, { hop: 0.24 }), act('fist', 'fist', 0.18, 2.3, { hop: 0.22, scarf: 2 })],
  /** What follows a goal: the stand jumps as one. */
  party: [act('scarf', 'scarf', 0.2, 1.25, { hop: 0.14, sync: 0.85, sway: 0.1, scarf: 1 }), act('fist', 'arms', 0.3, 1.25, { hop: 0.2, sync: 0.9, scarf: 2 }), act('hug', 'hug', 0.24, 1.25, { hop: 0.18, sync: 0.9 }), act('clapHigh', 'clapHighOpen', 0.26, 2.5, { sync: 0.7 })],
  /** The kick was stopped by our keeper or went out. */
  roar: [act('arms', 'fist', 0.34, 1.7, { hop: 0.18 }), act('pump', 'fist', 0.24, 1.9, { hop: 0.12 }), act('clapHigh', 'clapHighOpen', 0.24, 2.6), act('clap', 'clapOpen', 0.18, 2.8)],
  /** Neutral approval. */
  applause: [act('arms', 'clapHigh', 0.14, 1.4), act('clapHigh', 'clapHighOpen', 0.18, 2.4), act('clap', 'clapOpen', 0.42, 2.7), act('sitClap', 'sitClapOpen', 0.26, 2.6)],
  /** So close. */
  groan: [act('headHold', 'headHold', 0.46, 0.3, { sway: 0.05 }), act('headHold', 'slump', 0.18, 0.18), act('jeerDown', 'mouth', 0.16, 0.35), act('slump', 'cross', 0.2, 0.14)],
  /** It is over and we lost. */
  broken: [act('headHold', 'slump', 0.18, 0.1), act('slump', 'slump', 0.26, 0.1), act('cross', 'stand', 0.18, 0.08), act('sitCrushed', 'sitCrushed', 0.38, 0.12)],
} as const satisfies Record<string, readonly [Act, Act, Act, Act]>;

/** Name of a mood. */
export type MoodName = keyof typeof MOODS;

/** Acts of a mood and numbers of an act in uniforms. */
export const ACTS = 4;
export const ACT_STRIDE = 8;

/** Write a mood at `offset`: poses, rate, hop | sync, accumulated share, sway, scarf. `energy` scales jumps and pace. */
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
    out[o + 7] = a.scarf;
  }
}
