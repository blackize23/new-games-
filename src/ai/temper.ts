import type { TeamDef } from '../core/contracts';
import { mixSeed, Rng } from '../gameplay/rng';

/** What a kicker does between the whistle and his first step. The same man always does the same, so it can be learned. */
export type Temper = 'quick' | 'patient' | 'starer';

/** The three habits. */
export const TEMPERS: Readonly<Record<Temper, {
  /** Shortest and longest wait after the whistle, seconds. */
  wait: readonly [number, number];
  /** How often he lies with the body, relative to his level: whoever stares is hiding something. */
  lies: number;
}>> = {
  quick: { wait: [0.9, 1.5], lies: 0.6 },
  patient: { wait: [1.7, 2.6], lies: 1 },
  starer: { wait: [2.7, 3.6], lies: 1.6 },
};
/** Longer wait at full pressure: nobody hurries the kick that decides. */
export const TENSE_WAIT = 0.4;
/** Share of starers in a club that never feints, before its other habits count. */
const STARE = 0.2;

/** Habit of one kicker: bold clubs have quick feet, clubs that feint like to stare. `who` identifies the player. */
export function temperOf(t: TeamDef['tendencies'], who: number): Temper {
  const quick = t.boldness, patient = 1 - t.boldness, stare = STARE + t.feint;
  const pick = new Rng(mixSeed(who, 83)).next() * (quick + patient + stare);
  return pick < quick ? 'quick' : pick < quick + patient ? 'patient' : 'starer';
}
