import type { KickOutcome, Side } from '../core/contracts';
import type { CueName } from './library';

/** One voice of the stands. */
export interface Reaction {
  cue: CueName;
  /** Linear gain over the desk level. */
  gain: number;
  /** Seconds after the event. */
  delay: number;
  /** Seconds after which it dies away. */
  until?: number;
  /** From the visitors: far, dark and to one side. */
  away: boolean;
}

/** What the stands know about a kick. */
export interface KickFacts { outcome: KickOutcome; shooter: Side; pressure: number; training: boolean }

/**
 * The ground belongs to the home side: it roars at its goals and at the misses of the visitors, and it groans at the opposite.
 * The away end does the reverse from its corner. Louder when more is at stake.
 */
export function react(k: KickFacts): Reaction[] {
  const { kind, scored, topCorner, touch } = k.outcome;
  const heat = 0.75 + 0.35 * Math.min(1, Math.max(0, k.pressure)) + (topCorner ? 0.1 : 0);
  const say = (cue: CueName, gain: number, delay = 0, away = false): Reaction => ({ cue, gain: gain * heat, delay, away });
  if (k.training) return scored ? [say('applause', 0.4, 0.15)] : [say('ooh', 0.22, 0.05)];
  const home = k.shooter === 'home';
  // The net gets its own instant before the roar covers everything.
  // A goal of the visitors empties the ground: one groan that nobody finishes, and far away the only people who are happy.
  if (scored) return home ? [say('goal', 1, 0.07), say('groan', 0.2, 0.1, true)] : [{ ...say('groan', 0.75), until: 0.55 }, say('goal', 0.13, 0.25, true)];
  if (home) {
    const miss = [say('groan', kind === 'save' ? 0.75 : 0.95, kind === 'save' ? 0.3 : 0.05), say(kind === 'save' ? 'save' : 'goal', 0.26, 0.12, true)];
    return kind === 'save' ? [say('ooh', 0.8), ...miss] : miss;
  }
  const relief = [say(kind === 'save' ? 'save' : 'goal', kind === 'save' ? 1 : 0.85), say('groan', 0.22, 0.12, true)];
  // Hands for the keeper, more of them when he had to fly.
  return kind === 'save' ? [...relief, say('applause', touch === 'fingertip' || touch === 'catch' ? 0.8 : 0.6, 1.2)] : relief;
}
