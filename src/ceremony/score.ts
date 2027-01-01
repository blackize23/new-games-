/**
 * The ceremony of the champions, written on the song that the user gave for it ("Champion victory"). Every time here is a second of that
 * recording, measured in the file (see quality/reports/ceremony.md), and the song is the clock: cameras, bodies, paper, fire, light and words read `FrameContext.ceremony`.
 * Nothing in this folder imports three.js.
 */

/** Seconds of one beat (130 BPM) and the downbeat that the whole grid hangs from: the drop. */
export const BEAT = 0.4616;
/** What happens in the music. */
export const SONG = {
  /** A breath that swells from nothing ends in the first hit. */
  hit: 2.0,
  /** Second hit: the theme moves. */
  second: 7.24,
  /** The drums start to push. */
  push: 11.43,
  /** The lead comes in over full chords. */
  lead: 13.18,
  /** Its answer, the sharpest attack of the first half. */
  answer: 16.88,
  /** Drum fill (+3 dB): it can only end in one thing. */
  fill: 20.59,
  /** The bottom falls out of the music (-4 dB)... */
  void: 22.0,
  /** ...and comes back at once with the beat (+4 dB): the biggest step of the recording. */
  drop: 22.46,
  /** Second half of the groove. */
  turn: 29.84,
  /** The lead returns, now over the groove: everything plays. */
  anthem: 37.23,
  /** Last phrase of the lead. */
  last: 44.62,
  /** Everything stops but the chord. */
  rest: 48.77,
  /** Roll... */
  roll: 50.13,
  /** ...into the loudest bar of the song, when the results are already up. */
  finale: 52.0,
  /** Last chord. */
  close: 54.77,
  end: 57.3,
} as const;

/** Downbeat or beat `n` counted from the drop (negative before it). */
export const beat = (n: number): number => SONG.drop + n * BEAT;
/** 1 on the beat, falling to 0 before the next one. Only the groove beats; outside of it the answer is 0. */
export function pulse(t: number): number {
  if (t < SONG.drop || t >= SONG.rest) return 0;
  const k = ((t - SONG.drop) / BEAT) % 1;
  return (1 - k) * (1 - k);
}

/** Pictures of the ceremony in order. Each one lasts until the next begins. */
export const SCENES = [
  // 1. Victory
  /** The deciding moment again, slowly: glove, net or post falls on the first hit. */
  { name: 'impact', at: 0 },
  /** The one who decided it runs and roars. */
  { name: 'hero', at: 2.5 },
  /** His end of the ground, flags up. */
  { name: 'stand', at: beat(-36) },
  /** Close on him, on the second hit. */
  { name: 'roar', at: SONG.second },
  // 2. Celebration
  /** The team-mates come running. */
  { name: 'mates', at: beat(-28) },
  /** They reach him on the push and jump on him; the lead finds them in one embrace. */
  { name: 'hug', at: SONG.push },
  /** Flags, flashes and paper over the stands, on the answer. */
  { name: 'flags', at: SONG.answer },
  // 3. The cup
  /** The cup waits; the captain walks to it between his men. */
  { name: 'walk', at: beat(-8) },
  /** His hands on the gold during the fill. */
  { name: 'grip', at: SONG.fill },
  /** The lights go out with the bass, and the cup goes up with the drop. */
  { name: 'lift', at: SONG.void },
  /** Round the team, who jump on the beat. */
  { name: 'orbit', at: beat(4) },
  /** From behind them: the whole ground on its feet, fire over the roof. */
  { name: 'ground', at: SONG.turn },
  /** Low among them, faces and gold. */
  { name: 'team', at: beat(24) },
  // 4. Champions
  /** The word. */
  { name: 'champions', at: SONG.anthem },
  /** Crest and name of the club. */
  { name: 'club', at: beat(40) },
  /** The cup alone, and the numbers of the run. */
  { name: 'cup', at: SONG.last },
] as const;
/** Name of a picture of the ceremony. */
export type CeremonyScene = (typeof SCENES)[number]['name'];

/** Second of the song at which the ceremony hands over to the results. The song goes on over them. */
export const CURTAIN = SONG.rest;
/** Second of the song at which whoever skips the slow motion comes in. */
export const ENTRY = 3.99;

/** Index in `SCENES` of the picture at a second of the song. */
export function sceneAt(t: number): number {
  let i = 0;
  while (i + 1 < SCENES.length && SCENES[i + 1]!.at <= t) i++;
  return i;
}
/** First and last second of a picture. */
export function span(name: CeremonyScene): { at: number; end: number } {
  const i = SCENES.findIndex((s) => s.name === name);
  return { at: SCENES[i]!.at, end: SCENES[i + 1]?.at ?? CURTAIN };
}
