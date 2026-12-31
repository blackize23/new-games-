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
 * Probability of scoring a kick in a tie nobody plays: a least-squares fit over 180 000 kicks between the real brains in the
 * real KickSim (level pro, random squads and pressures; every weight ±0.01, habits ±0.025). Since the attributes were made to
 * matter on the pitch nothing has to be exaggerated here, so `gain` is 1 and a simulated tie is worth the same as a played one.
 */
export const KICK_MODEL = {
  base: 0.649,
  /** Attribute at which nothing is added. */
  neutral: 70,
  /** Exaggeration of the attributes in the bracket. */
  gain: 1,
  shooter: { power: 0.105, accuracy: 0.143, curve: 0.131, composure: 0.044 },
  keeper: { reflexes: 0.097, reach: 0.099, reading: 0.096, composure: 0.036 },
  habits: { center: -0.124, high: 0.012, panenka: 0.03, feint: 0.03 },
  /** Lost under full pressure by a kicker without composure. */
  nerves: 0.138,
  /** No kick is ever a formality. */
  limits: [0.4, 0.9],
} as const;
