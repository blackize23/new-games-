import { SONG } from '../ceremony/score';
import type { CueName } from './library';

/** One voice of the stands during the ceremony of the champions. */
export interface Cry {
  /** Second of the song on which it falls. */
  at: number;
  cue: CueName;
  gain: number;
  /** Enter the recording here. */
  from?: number;
  /** Let it go after so many seconds, this fast. */
  until?: number;
  die?: number;
}

/** The recorded swell reaches its top at this second. */
const TOP = 2.6;
const UP = SONG.void - SONG.fill;

/**
 * What the stands shout, by second of the song. Between the big ones they only sing (`roar`): the song leads. They do not clap in time,
 * because no recording of the crowd is made on its beat.
 */
export const CRIES: readonly Cry[] = [
  { at: SONG.push, cue: 'goal', gain: 0.75 },
  { at: SONG.answer, cue: 'applause', gain: 1.1 },
  // Everybody draws breath with the drum fill, and keeps it while the music has no floor.
  { at: SONG.fill, cue: 'swell', gain: 2.6, from: TOP - UP, until: UP, die: 0.04 },
  { at: SONG.void + 0.03, cue: 'gasp', gain: 2.4 },
  { at: SONG.drop, cue: 'goal', gain: 1.2 },
  { at: SONG.drop + 0.06, cue: 'wow', gain: 1 },
  { at: SONG.drop + 1.6, cue: 'applause', gain: 1 },
  { at: SONG.drop + 3.7, cue: 'goal', gain: 0.85 },
  { at: SONG.turn, cue: 'goal', gain: 0.8 },
  { at: SONG.anthem, cue: 'goal', gain: 0.85 },
  { at: SONG.last, cue: 'applause', gain: 1.1 },
  { at: SONG.finale, cue: 'goal', gain: 0.4 },
];

/** Level of the singing stands at a second of the song; null while there is no song. */
export function roar(second: number | null): number {
  if (second === null) return 1.3;
  // The slow motion is a memory: the first hit wakes everybody up.
  if (second < SONG.hit - 0.1) return 0.7;
  if (second < SONG.push) return 1.35;
  if (second < SONG.fill) return 1.15;
  if (second < SONG.drop) return 1.5;
  return second < SONG.turn ? 1.7 : 1.35;
}
