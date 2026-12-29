/** Every number of the competition: rounds, stakes, difficulty ramp, seeding and the model of the ties nobody plays. */
import type { Difficulty, StadiumId } from '../core/contracts';

/** Round number: 0 = last 16, 1 = quarter-finals, 2 = semi-finals, 3 = final. */
export type RoundIndex = 0 | 1 | 2 | 3;
/** One value per round. */
type PerRound<T> = readonly [T, T, T, T];

/** Shape of the tournament and what changes from round to round. */
export const COMPETITION = {
  clubs: 16,
  /** Name of each round as shown by the scoreboards. */
  labels: ['LAST 16', 'QUARTER-FINAL', 'SEMI-FINAL', 'FINAL'],
  /** Input of THE PRESSURE SYSTEM. 1 is the final and makes MatchFlow hand over the trophy. */
  stakes: [0.35, 0.55, 0.8, 1],
  /** Level of the rival in each round: the first tie is an invitation, the final is an exam. */
  ladder: {
    rookie: ['rookie', 'rookie', 'rookie', 'pro'],
    pro: ['rookie', 'pro', 'pro', 'legend'],
    legend: ['pro', 'legend', 'legend', 'legend'],
  } satisfies Record<Difficulty, PerRound<Difficulty>>,
  /** Every run visits the three grounds once and always comes back to La Caldera for the final. */
  tours: [
    ['harbor', 'caldera', 'rooftop', 'caldera'], ['rooftop', 'caldera', 'harbor', 'caldera'],
    ['caldera', 'harbor', 'rooftop', 'caldera'], ['caldera', 'rooftop', 'harbor', 'caldera'],
  ] satisfies readonly PerRound<StadiumId>[],
  /** 1σ of the "season form" added to the strength of a club when the seeds are chosen, in attribute points. */
  form: 1.6,
} as const;

/**
 * Probability of scoring a kick in a tie nobody plays. The weights are a least-squares fit over 240 000 kicks between
 * the real brains in the real KickSim (level pro, ±0.6 points). `gain` then widens what attributes do: on the pitch the
 * hands of the player matter more than stars, but in the rest of the bracket stars have to mean something.
 */
export const KICK_MODEL = {
  base: 0.664,
  /** Attribute at which nothing is added. */
  neutral: 70,
  gain: 2.4,
  shooter: { power: 0.017, accuracy: 0.069, curve: 0.005, composure: 0.012 },
  keeper: { reflexes: 0.081, reach: 0.012, reading: 0.022, composure: 0.014 },
  habits: { center: -0.133, high: 0.018, panenka: -0.079, feint: 0.052 },
  /** Lost under full pressure by a kicker without composure. */
  nerves: 0.126,
  /** No kick is ever a formality. */
  limits: [0.4, 0.9],
} as const;
