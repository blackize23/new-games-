/** Ties between two rivals, kick by kick, with the real shootout rules and pressure. */
import type { ScoreState, Side, TeamDef } from '../core/contracts';
import { clamp } from '../gameplay/math';
import { computePressure } from '../gameplay/pressure';
import { Rng } from '../gameplay/rng';
import { other, Shootout } from '../gameplay/Shootout';
import { TUNING } from '../gameplay/tuning';
import { KICK_MODEL } from './competition';

/** What is remembered of a finished tie: enough to rebuild its scoreboard. */
export interface TieResult {
  /** Goals of the home and away clubs. */
  score: [home: number, away: number];
  /** Who kicked first. */
  first: Side;
  /** One character per kick in order: `1` goal, `0` miss. Null when only the score is known. */
  kicks: string | null;
}

/** Probability that `shooter` beats `keeper` from the spot at a given pressure (see KICK_MODEL). */
export function conversion(shooter: TeamDef, keeper: TeamDef, pressure: number): number {
  const M = KICK_MODEL;
  const over = (skills: object, weights: Readonly<Record<string, number>>): number =>
    Object.entries(weights).reduce((sum, [name, w]) => sum + (w * ((skills as Record<string, number>)[name]! - M.neutral)) / 100, 0);
  const t = shooter.tendencies;
  const habits = M.habits.center * t.center + M.habits.high * t.high + M.habits.panenka * t.panenka + M.habits.feint * t.feint;
  const nerves = M.nerves * pressure * (1.2 - shooter.shooter.composure / 100);
  return clamp(M.base + M.gain * (over(shooter.shooter, M.shooter) - over(keeper.keeper, M.keeper)) + habits - nerves, M.limits[0], M.limits[1]);
}

/** Plays a whole tie. The same seed always gives the same tie. */
export function simulateTie(home: TeamDef, away: TeamDef, seed: number, stakes: number): TieResult {
  const rng = new Rng(seed);
  const first: Side = rng.chance(0.5) ? 'home' : 'away';
  const rules = new Shootout(first);
  const teams: Record<Side, TeamDef> = { home, away };
  let kicks = '';
  while (!rules.finished) {
    const side = rules.shooter;
    const pressure = computePressure({
      stakes, round: rules.round, kicksEach: TUNING.flow.kicksEach, matchPoint: rules.matchPoint(), suddenDeath: rules.score.suddenDeath,
      streak: Math.max(Math.abs(rules.streak('home')), Math.abs(rules.streak('away'))), difference: Math.abs(rules.score.home - rules.score.away),
    });
    const goal = rng.chance(conversion(teams[side], teams[other(side)], pressure));
    rules.register(goal);
    kicks += goal ? '1' : '0';
  }
  return { score: [rules.score.home, rules.score.away], first, kicks };
}

/** Longest shootout accepted from a save game, in kicks. */
const MAX_KICKS = 200;

/** Replays a kick list with the real rules. Null unless it is exactly one finished shootout. */
export function replay(kicks: string, first: Side): ScoreState | null {
  if (kicks.length > MAX_KICKS || !/^[01]+$/.test(kicks)) return null;
  const rules = new Shootout(first);
  for (const k of kicks) {
    if (rules.finished) return null;
    rules.register(k === '1');
  }
  return rules.finished ? rules.score : null;
}

/** Packs the scoreboard of a played match. Null when the match has no winner. */
export function recordTie(score: ScoreState, first: Side): TieResult | null {
  if (score.winner === null || score.home === score.away) return null;
  let kicks = '';
  const taken: Record<Side, number> = { home: 0, away: 0 };
  for (let side = first, mark = score.marks[side][0]; mark; side = other(side), mark = score.marks[side][taken[side]]) {
    taken[side]++;
    kicks += mark === 'goal' ? '1' : '0';
  }
  const check = replay(kicks, first);
  const same = check !== null && check.home === score.home && check.away === score.away;
  return { score: [score.home, score.away], first, kicks: same ? kicks : null };
}

/** Largest goal difference a shootout can end with. */
const MAX_LEAD = 3;
const isGoals = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= MAX_KICKS / 2;

/** Reads one tie of a save game. Null when it could not have happened. */
export function readTie(raw: unknown): TieResult | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { score, first, kicks } = raw as Record<string, unknown>;
  if (!Array.isArray(score) || score.length !== 2 || !isGoals(score[0]) || !isGoals(score[1])) return null;
  const [home, away] = score as [number, number];
  if (home === away || Math.abs(home - away) > MAX_LEAD || (first !== 'home' && first !== 'away')) return null;
  if (typeof kicks !== 'string') return { score: [home, away], first, kicks: null };
  const played = replay(kicks, first);
  return played && played.home === home && played.away === away ? { score: [home, away], first, kicks } : null;
}
