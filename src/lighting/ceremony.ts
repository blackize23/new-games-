/** The light of the ceremony of the champions, written on its song. A function of the second: it can begin anywhere. */
import { BEAT, beat, SONG, span } from '../ceremony/score';
import { LEVEL, MOODS, packMood, type MoodLevels } from './presets';

/** What only the ceremony has, besides the levels of a mood. */
export interface Show {
  /** 0 = the lamps look where they always do, 1 = at the plinth. */
  focus: number;
  /** One lamp on the cup when the towers are out, 0..1. */
  solo: number;
  /** Beams that sweep the night, 0..1, and how open their fan is: 0 = all of them on the cup. */
  beams: number;
  fan: number;
  /** Light of the party on the public, 0..1. */
  stands: number;
  /** Gold in every lamp of the ground and in its air, 0..1. */
  gild: number;
  /** Every tower, board and screen is out. */
  blackout: boolean;
  /** What the music adds now, 0..1. */
  breath: number;
}
type Extras = Pick<Show, 'focus' | 'solo' | 'beams' | 'fan' | 'stands' | 'gild'>;
interface Cue { at: number; fade: number; mood: Float64Array; extras: Extras }

const WALK = span('walk').at;
/** Share of a picture of the groove that breathes: half-height of the swell. */
const BREATH = 0.16;
/** The swell reaches its top this long after the beat (share of a beat): light that grows and dies, never a flash. */
const SWELL = 0.22;

const cue = (at: number, fade: number, base: MoodLevels, over: Partial<MoodLevels>, extras: Extras): Cue => ({ at, fade, mood: packMood({ ...base, ...over }), extras });

/** Light of each part, in order. Every fade is over before the next cue. */
const CUES: readonly Cue[] = [
  // The ground explodes with the first hit, in the colour of the club.
  cue(SONG.hit, 0.3, MOODS.goal, { key: 1.1, front: 0.25, house: 1.2, air: 1, exposure: 0.96, warmth: 0.22, bloom: 1.35, rim: 0.2 }, { focus: 0, solo: 0, beams: 0.35, fan: 1, stands: 0.55, gild: 0.1 }),
  cue(beat(-24), 1, MOODS.goal, { key: 1.05, front: 0.35, house: 1.05, exposure: 0.94, warmth: 0.3, bloom: 1.2, air: 1.3, rim: 0.2 }, { focus: 0.3, solo: 0, beams: 0.3, fan: 1, stands: 0.45, gild: 0.15 }),
  // It darkens, and a warm pool falls on the plinth.
  cue(WALK - 0.5, 1.7, MOODS.trophy, { key: 1.05, pool: 0.36, front: 0.55, back: 0.85, spread: 20, house: 0.2, air: 1.2, rim: 2.0, exposure: 0.88, vignette: 1.35, warmth: 0.85, club: 0.25 }, { focus: 1, solo: 0.4, beams: 0, fan: 0, stands: 0.1, gild: 0.5 }),
  cue(SONG.fill, 1.3, MOODS.trophy, { key: 1, pool: 0.24, front: 0.6, back: 0.6, spread: 14, house: 0.1, air: 1.2, rim: 2.2, exposure: 0.86, vignette: 1.5, warmth: 1, club: 0.1 }, { focus: 1, solo: 1, beams: 0, fan: 0, stands: 0, gild: 0.8 }),
  // Out with the bass: only the cup.
  cue(SONG.void, 0.12, MOODS.trophy, { key: 1.5, pool: 0.13, front: 0.85, back: 0, spread: 12, house: 0, air: 1.1, rim: 1.8, exposure: 0.82, vignette: 1.7, bloom: 1.1, warmth: 1, club: 0 }, { focus: 1, solo: 1, beams: 0, fan: 0, stands: 0, gild: 1 }),
  // Everything opens at once.
  cue(SONG.drop, 0.09, MOODS.trophy, { key: 0.92, pool: 0.95, front: 0.6, back: 1.55, spread: 120, house: 1.25, air: 1.52, rim: 2.3, exposure: 1.12, saturation: 1.08, contrast: 1.14, vignette: 0.75, bloom: 1.35, warmth: 0.95, club: 0.3 }, { focus: 0.8, solo: 0.3, beams: 1, fan: 0, stands: 1, gild: 1 }),
  cue(SONG.drop + 0.3, 1.5, MOODS.trophy, { key: 0.84, pool: 0.9, front: 0.6, back: 1.35, spread: 120, house: 1.05, air: 1.36, rim: 2.0, exposure: 0.91, saturation: 1.06, contrast: 1.14, vignette: 0.9, bloom: 1.2, warmth: 0.75, club: 0.45 }, { focus: 0.7, solo: 0, beams: 1, fan: 1, stands: 0.8, gild: 0.75 }),
  cue(SONG.turn, 0.4, MOODS.trophy, { key: 0.80, pool: 1, front: 0.45, back: 1.45, spread: 150, house: 1.15, air: 1.52, rim: 2.0, exposure: 0.91, saturation: 1.06, contrast: 1.14, vignette: 0.85, bloom: 1.25, warmth: 0.6, club: 0.55 }, { focus: 0.5, solo: 0, beams: 1, fan: 1, stands: 1, gild: 0.6 }),
  cue(SONG.anthem, 0.4, MOODS.trophy, { key: 0.80, pool: 0.8, front: 0.7, back: 1.4, spread: 110, house: 0.85, air: 1.36, rim: 2.2, exposure: 0.89, saturation: 1.05, contrast: 1.14, vignette: 1, bloom: 1.15, warmth: 0.9, club: 0.35 }, { focus: 0.8, solo: 0, beams: 0.9, fan: 1, stands: 0.8, gild: 0.85 }),
  // Golden calm, behind the numbers too.
  cue(SONG.last, 1.4, MOODS.trophy, { key: 0.78, pool: 0.6, front: 0.8, back: 1.2, spread: 50, house: 0.6, air: 1.4, rim: 2.0, exposure: 0.88, vignette: 1.1, bloom: 1, warmth: 1, club: 0.1 }, { focus: 0.9, solo: 0, beams: 0.35, fan: 1, stands: 0.45, gild: 1 }),
  cue(SONG.finale, 0.15, MOODS.trophy, { key: 0.84, pool: 0.9, front: 0.65, back: 1.5, spread: 120, house: 1, air: 1.44, rim: 2.2, exposure: 0.90, saturation: 1.05, vignette: 0.9, bloom: 1.2, warmth: 0.95, club: 0.35 }, { focus: 0.8, solo: 0, beams: 1, fan: 1, stands: 0.9, gild: 0.9 }),
  cue(SONG.close, 3, MOODS.trophy, { key: 0.78, pool: 0.6, front: 0.8, back: 1.15, spread: 45, house: 0.55, air: 1.35, rim: 2.0, exposure: 0.88, vignette: 1.1, bloom: 0.95, warmth: 1, club: 0.05 }, { focus: 0.9, solo: 0, beams: 0.3, fan: 1, stands: 0.35, gild: 1 }),
];

const smooth = (t: number): number => t * t * (3 - 2 * t);
const EXTRAS = ['focus', 'solo', 'beams', 'fan', 'stands', 'gild'] as const;

/** First second with a light of its own: before it the replay of the kick keeps the one it had. */
export const LIT_FROM = CUES[0]!.at;

/** What the groove adds at a second, 0..1: one swell per beat, rising as softly as it falls. */
export function breathAt(t: number): number {
  if (t < SONG.drop || t >= SONG.rest) return 0;
  const k = ((t - SONG.drop) / BEAT) % 1, up = k < SWELL ? smooth(k / SWELL) : 1 - smooth((k - SWELL) / (1 - SWELL));
  return up * Math.min(1, (t - SONG.drop) / (2 * BEAT), (SONG.rest - t) / (4 * BEAT));
}

/** Write the light of second `t` into `levels` (a packed mood) and `show`. `calm` is for whoever wants less motion: no swell, and slow changes instead of blows. */
export function lightAt(t: number, calm: boolean, levels: Float64Array, show: Show): void {
  let i = 0;
  while (i + 1 < CUES.length && CUES[i + 1]!.at <= t) i++;
  const now = CUES[i]!, before = CUES[Math.max(0, i - 1)]!;
  const k = smooth(Math.min(1, Math.max(0, (t - now.at) / (calm ? Math.max(now.fade, 0.28) : now.fade))));
  for (let n = 0; n < levels.length; n++) levels[n] = before.mood[n]! + (now.mood[n]! - before.mood[n]!) * k;
  for (const e of EXTRAS) show[e] = before.extras[e] + (now.extras[e] - before.extras[e]) * k;
  show.blackout = t >= SONG.void && t < SONG.drop;
  const breath = show.breath = calm ? 0 : breathAt(t);
  levels[LEVEL.air]! *= 1 + 2 * BREATH * breath;
  levels[LEVEL.back]! *= 1 + BREATH * breath;
  levels[LEVEL.bloom]! *= 1 + BREATH * breath;
}

/** What the LED boards read of the light show: one object, like the hush. `breath` is the swell of the groove. */
export const party = { on: false, breath: 0, calm: false };
