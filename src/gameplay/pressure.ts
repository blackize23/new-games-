import type { KickSetup, MatchSetup } from '../core/contracts';
import { clamp01 } from './math';
import { TUNING } from './tuning';

/** Inputs of THE PRESSURE SYSTEM. */
export interface PressureInput {
  /** 0..1 importance of the competition round. */
  stakes: number;
  /** 1-based round of kicks. */
  round: number;
  kicksEach: number;
  matchPoint: KickSetup['matchPoint'];
  suddenDeath: boolean;
  /** Longest current streak (goals or misses) of either side, absolute value. */
  streak: number;
  /** Absolute goal difference. */
  difference: number;
}

/**
 * True for the last tie of a competition: whoever wins it lifts the cup.
 *
 * ```ts
 * bus.on('match:start', (setup) => { cup = isCupFinal(setup); });
 * ```
 */
export function isCupFinal({ mode, stakes }: Pick<MatchSetup, 'mode' | 'stakes'>): boolean { return mode === 'tournament' && stakes >= 1; }

/**
 * THE PRESSURE SYSTEM: 0..1 tension of a kick. Besides the presentation it narrows the sweet zone on screen (TUNING.nerves,
 * skills.ts) and makes rivals err. It never touches the reticle of a person, and never adds latency or hidden dispersion.
 */
export function computePressure(i: PressureInput): number {
  const P = TUNING.pressure;
  const progress = clamp01((i.round - 1) / Math.max(1, i.kicksEach - 1));
  let p = P.base + P.stakes * clamp01(i.stakes) + P.progress * progress * progress;
  if (i.matchPoint) p += P.matchPoint + (i.matchPoint === 'both' ? P.bothMatchPoint : 0);
  if (i.suddenDeath) p += P.suddenDeath + P.suddenDeathRound * Math.max(0, i.round - i.kicksEach - 1);
  p += P.streak * Math.min(4, Math.max(0, i.streak - 1));
  if (i.difference <= 1) p += P.close * progress;
  return clamp01(p);
}
