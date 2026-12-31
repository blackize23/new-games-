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
  /** 0..1 reading of the visible run: how soon the kicker released gives away the pace, so the dive can wait. Without it who leaves early is past a slow ball at mid height, and a poor release beats a perfect one. */
  pace: number;
  /** 0..1 use of what everybody knows about the power of the kicker to time the dive. */
  scout: number;
  /** Seconds of hip rotation the eye extrapolates: how well a late change of side is noticed. */
  trend: number;
  /** Expected probability that an unknown kicker changes side during the run. */
  doubt: number;
  /** Accuracy of the chosen spot when committing, metres (1σ). */
  aimError: number;
  /** 0..1 use of the memory of previous kicks. */
  memory: number;
  /** Metres the keeper stands towards the favourite side of a kicker who repeats it: the player can see that they have been read. */
  lean: number;
  /** Probability of buying a stutter feint. */
  bite: number;
  /** Growth of the reading and placing errors at full pressure for a keeper without composure, and the extra reaction delay in seconds. */
  nerves: number; freeze: number;
}

/** How a rival kicker of a given level behaves. */
export interface ShooterProfile {
  /** 1σ error of the release on the meter with a cool head, and its extra under full pressure for composure 0. */
  meterSigma: number; nerves: number;
  /** Growth of the reticle error at full pressure and composure 0. */
  shake: number;
  /** Mean lateness of the release on the meter. */
  meterBias: number;
  /** 1σ error of the reticle, metres. */
  aimSigma: number;
  /** Probability of changing sides during the run, and the stretch of the run (run01) where it happens: earlier is easier to read. */
  deceive: number; turnAt: readonly [number, number];
  /** Probability of choosing a slow placed shot / a normal one instead of hunting the sweet zone. */
  soft: number; safe: number;
  /** Closest intended distance to the frame, metres. */
  margin: number;
  /** Probability of noticing a keeper who leaves early, and the delay to do so in seconds. */
  punish: number; punishDelay: number;
}

/** Keeper behaviour per difficulty, tuned with tests/unit/ai/balance.test.ts. */
export const KEEPER_PROFILES: Record<Difficulty, KeeperProfile> = {
  rookie: { reaction: 0.35, reactionSigma: 0.04, ballError: 0.5, tellNoise: 0.95, commit: 0.8, hunch: 0.6, commitAt: -0.08, commitSigma: 0.08, pace: 1, scout: 0.3, trend: 0.05, doubt: 0.5, aimError: 0.45, memory: 0, lean: 0, bite: 0.35, nerves: 0.9, freeze: 0.04 },
  pro: { reaction: 0.25, reactionSigma: 0.03, ballError: 0.26, tellNoise: 0.6, commit: 0.72, hunch: 0.42, commitAt: -0.01, commitSigma: 0.05, pace: 0.6, scout: 0.8, trend: 0.05, doubt: 0.4, aimError: 0.25, memory: 0.75, lean: 0.4, bite: 0.22, nerves: 0.8, freeze: 0.03 },
  legend: { reaction: 0.21, reactionSigma: 0.02, ballError: 0.14, tellNoise: 0.35, commit: 0.79, hunch: 0.38, commitAt: -0.01, commitSigma: 0.025, pace: 1, scout: 1, trend: 0.05, doubt: 0.38, aimError: 0.16, memory: 1, lean: 0.55, bite: 0.18, nerves: 0.7, freeze: 0.02 },
};

/** Kicker behaviour per difficulty, tuned with tests/unit/ai/balance.test.ts. */
export const SHOOTER_PROFILES: Record<Difficulty, ShooterProfile> = {
  rookie: { meterSigma: 0.12, nerves: 0.14, shake: 0.7, meterBias: 0.01, aimSigma: 0.34, deceive: 0.3, turnAt: [0.5, 0.6], soft: 0.3, safe: 0.36, margin: 0.62, punish: 0.25, punishDelay: 0.3 },
  pro: { meterSigma: 0.075, nerves: 0.12, shake: 0.7, meterBias: 0.005, aimSigma: 0.22, deceive: 0.4, turnAt: [0.55, 0.68], soft: 0.16, safe: 0.32, margin: 0.42, punish: 0.65, punishDelay: 0.24 },
  legend: { meterSigma: 0.045, nerves: 0.045, shake: 0.5, meterBias: 0, aimSigma: 0.13, deceive: 0.5, turnAt: [0.55, 0.72], soft: 0.08, safe: 0.18, margin: 0.28, punish: 0.92, punishDelay: 0.19 },
};
