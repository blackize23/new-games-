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
export interface KickFacts {
  outcome: KickOutcome;
  shooter: Side;
  /** 0..1, see `weight` in mix.ts. */
  weight: number;
  training: boolean;
}

/**
 * The ground belongs to the home side: it roars at its goals and is glad when the visitors miss, and it suffers at the opposite. Every ending
 * has an answer of its own, so that the eight of them are known with closed eyes; the away end does the reverse from its corner.
 */
export function react(k: KickFacts): Reaction[] {
  const { kind, scored, topCorner, hitPost, touch } = k.outcome;
  // Joy grows more than sorrow: the goal that decides is another animal.
  const joy = 0.6 + 0.5 * k.weight, sorrow = 0.78 + 0.27 * k.weight;
  const say = (cue: CueName, gain: number, delay = 0, away = false): Reaction => ({ cue, gain, delay, away });
  if (k.training) return scored ? [say('applause', 0.3, 0.15)] : [say('ooh', 0.18, 0.05)];
  const home = k.shooter === 'home';
  if (scored && home) {
    // The net gets its own instant before the roar covers everything, and the woodwork a longer one: nobody believes it at first.
    const roar = [say('goal', joy, hitPost ? 0.34 : 0.07), say('groan', 0.17, 0.1, true)];
    return topCorner ? [...roar, say('wow', 0.35 + joy, 0.2)] : roar;
  }
  // A goal of the visitors empties the ground: one groan that nobody finishes, and far away the only people who are happy.
  if (scored) return [{ ...say('groan', 0.75 * sorrow), until: 0.55 }, say('goal', 0.12, 0.25, true)];
  if (home) {
    const far = say(kind === 'save' ? 'save' : 'relief', kind === 'post' ? 0.16 : 0.24, 0.12, true);
    switch (kind) {
      // Beaten away: a cry, and the groan behind it.
      case 'save': return touch === 'catch' ? [{ ...say('groan', 0.5 * sorrow, 0.22), until: 0.7 }, far] : [say('ooh', 0.85 * sorrow), say('groan', 0.75 * sorrow, 0.42), far];
      // The wood has already made them shout: that cry is the answer, and what follows is only its end.
      case 'post': return [say('groan', 0.45 * sorrow, 0.5), far];
      // Never on target: air through teeth, and hands on knees.
      case 'wide': return [say('sigh', 1.05 * sorrow, 0.16), far];
      default: return [say('groan', 0.95 * sorrow, 0.05), far];
    }
  }
  const far = say('groan', 0.2, 0.12, true);
  if (kind !== 'save') return [say('relief', 1.05 * sorrow, 0.02), far];
  // A catch is a calm thing: hands at once. A ball beaten away is a fight: the roar first.
  return touch === 'catch' ? [say('save', 0.5 * sorrow, 0.1), say('applause', 1.1 * sorrow, 0.35), far] : [say('save', 1.05 * sorrow), say('applause', (touch === 'fingertip' ? 0.9 : 0.6) * sorrow, 1.2), far];
}
