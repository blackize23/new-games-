import type { Difficulty } from '../core/contracts';

/** How a rival keeper of a given level behaves. Difficulty never adds information, only quality. */
export interface KeeperProfile {
  /** Mean and spread of the delay between the strike and a decision based on the ball, seconds. */
  reaction: number; reactionSigma: number;
  /** Error when extrapolating the ball, metres (1σ). */
  ballError: number;
  /** Error when reading the body language, metres (1σ, one draw per kick). */
  tellNoise: number;
  /** Probability of committing on the body language instead of waiting for the ball. */
  commit: number;
  /** Probability of trusting a hunch (habits, gut) over the body language when committing. */
  hunch: number;
  /** When committing: mean and spread relative to the strike, seconds (negative = before). */
  commitAt: number; commitSigma: number;
  /** 0..1 reading of the visible run: how soon the kicker released gives away the pace, so the dive can wait. */
  pace: number;
  /** Seconds of hip rotation the eye extrapolates: how well a late change of side is noticed. */
  trend: number;
  /** Accuracy of the chosen spot when committing, metres (1σ). */
  aimError: number;
  /** 0..1 use of the memory of previous kicks. */
  memory: number;
  /** Probability of buying a stutter feint. */
  bite: number;
}

/** How a rival kicker of a given level behaves. */
export interface ShooterProfile {
  /** 1σ error of the release on the meter with a cool head, and its extra under full pressure for composure 0. */
  meterSigma: number; nerves: number;
  /** Mean lateness of the release on the meter. */
  meterBias: number;
  /** 1σ error of the reticle, metres. */
  aimSigma: number;
  /** Probability of changing sides during the run. */
  deceive: number;
  /** Probability of choosing a slow placed shot / a normal one instead of hunting the sweet zone. */
  soft: number; safe: number;
  /** Closest intended distance to the frame, metres. */
  margin: number;
  /** Probability of noticing a keeper who leaves early, and the delay to do so in seconds. */
  punish: number; punishDelay: number;
}

/** Keeper behaviour per difficulty, tuned with tests/unit/ai/balance.test.ts. */
export const KEEPER_PROFILES: Record<Difficulty, KeeperProfile> = {
  rookie: { reaction: 0.31, reactionSigma: 0.04, ballError: 0.5, tellNoise: 1.3, commit: 0.55, hunch: 0.8, commitAt: -0.17, commitSigma: 0.12, pace: 0, trend: 0, aimError: 0.55, memory: 0, bite: 0.6 },
  pro: { reaction: 0.25, reactionSigma: 0.03, ballError: 0.26, tellNoise: 0.75, commit: 0.66, hunch: 0.52, commitAt: -0.02, commitSigma: 0.05, pace: 0.6, trend: 0.08, aimError: 0.28, memory: 0.55, bite: 0.34 },
  legend: { reaction: 0.21, reactionSigma: 0.02, ballError: 0.14, tellNoise: 0.35, commit: 0.79, hunch: 0.34, commitAt: -0.01, commitSigma: 0.025, pace: 1, trend: 0.16, aimError: 0.16, memory: 1, bite: 0.14 },
};

/** Kicker behaviour per difficulty, tuned with tests/unit/ai/balance.test.ts. */
export const SHOOTER_PROFILES: Record<Difficulty, ShooterProfile> = {
  rookie: { meterSigma: 0.12, nerves: 0.14, meterBias: 0.01, aimSigma: 0.34, deceive: 0.12, soft: 0.3, safe: 0.36, margin: 0.62, punish: 0.25, punishDelay: 0.3 },
  pro: { meterSigma: 0.075, nerves: 0.12, meterBias: 0.005, aimSigma: 0.22, deceive: 0.28, soft: 0.16, safe: 0.32, margin: 0.42, punish: 0.65, punishDelay: 0.24 },
  legend: { meterSigma: 0.045, nerves: 0.09, meterBias: 0, aimSigma: 0.13, deceive: 0.42, soft: 0.08, safe: 0.18, margin: 0.28, punish: 0.92, punishDelay: 0.19 },
};
