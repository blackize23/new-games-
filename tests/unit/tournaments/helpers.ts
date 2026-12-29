import type { TournamentRun } from '../../../src/core/AppApi';
import type { MatchResult, MatchSetup, MatchStats, Side } from '../../../src/core/contracts';
import { mixSeed, Rng } from '../../../src/gameplay/rng';
import { other, Shootout } from '../../../src/gameplay/Shootout';

const both = (home: number, away: number): Record<Side, number> => ({ home, away });
export const stats = (patch: Partial<MatchStats> = {}): MatchStats => ({ perfect: both(0, 0), saves: both(0, 0), topCorners: both(0, 0), bestSpeedKmh: both(0, 0), ...patch });

/** Plays a match where each side scores with a fixed probability. */
export function play(setup: MatchSetup, rate: Record<Side, number>, seed: number, patch: Partial<MatchStats> = {}): MatchResult {
  const rng = new Rng(seed);
  const rules = new Shootout(setup.firstShooter);
  while (!rules.finished) rules.register(rng.chance(rate[rules.shooter]));
  return { setup, score: rules.score, stats: stats(patch) };
}

/** A match that the human wins (or loses) without any luck. */
export function decided(setup: MatchSetup, humanWins: boolean, patch: Partial<MatchStats> = {}): MatchResult {
  const human = setup.humans[0]!;
  return play(setup, humanWins ? { [human]: 1, [other(human)]: 0 } as Record<Side, number> : { [human]: 0, [other(human)]: 1 } as Record<Side, number>, 1, patch);
}

/** Reports results until the run ends; `wins` ties are won before losing one. */
export function finish(run: TournamentRun, wins: number): void {
  for (let i = 0; run.view.status === 'playing' && i < 5; i++) run.report(decided(run.nextMatch()!, i < wins));
}

/** A run where the human's luck comes from a seed. */
export function finishRandomly(run: TournamentRun, seed: number): void {
  for (let i = 0; run.view.status === 'playing' && i < 5; i++) run.report(play(run.nextMatch()!, { home: 0.7, away: 0.7 }, mixSeed(seed, i)));
}
