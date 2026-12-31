import { describe, expect, it } from 'vitest';
import type { Difficulty, Vec2 } from '../../../src/core/contracts';
import { SIM_DT } from '../../../src/core/constants';
import { AIShooterBrain } from '../../../src/ai';
import { KickSim } from '../../../src/gameplay/KickSim';
import { mixSeed, Rng } from '../../../src/gameplay/rng';
import { TUNING } from '../../../src/gameplay/tuning';
import { KEEPER, SHOOTER, TENDENCIES } from '../gameplay/fixtures';

const KICKS = 400;
/** Seconds of the simulation that pass between seeing the hips and diving. */
const EYE = 0.17;

interface Kick { target: Vec2; flight: number; at: number }
/** One kick of a rival against a person who dives when `when` says so. */
function kick(seed: number, difficulty: Difficulty, dive: ((sim: KickSim) => Vec2 | null) | null): { saved: boolean; shot: Kick } {
  const sim = new KickSim({ foot: 'R', shooter: SHOOTER, keeper: KEEPER, seed, humanShooter: false, humanKeeper: true, difficulty, pressure: 0.35 });
  const rival = new AIShooterBrain({ skill: SHOOTER, tendencies: TENDENCIES, difficulty, pressure: 0.35, seed: mixSeed(seed, 22) });
  let gone = false;
  while (!sim.done) {
    rival.update(SIM_DT, sim.snapshot, sim);
    const to = !gone && dive ? dive(sim) : null;
    if (to) { gone = true; sim.dive(to); }
    sim.step(SIM_DT);
  }
  return { saved: sim.snapshot.outcome!.kind === 'save', shot: { target: { ...sim.solution!.target }, flight: sim.solution!.flightTime, at: sim.struckAt } };
}

/** Share of the shots on target that are saved by somebody who knows the shot, up to an error of place (metres) and of time. */
function oracle(d: Difficulty, off: number, late = 0): number {
  let on = 0, saves = 0;
  for (let i = 0; i < KICKS; i++) {
    const seed = mixSeed(271, i);
    const { shot: { target: t, flight, at } } = kick(seed, d, null);
    if (Math.abs(t.x) > 3.55 || t.y > 2.33) continue;
    on++;
    const far = Math.min(1, Math.abs(t.x) / TUNING.keeper.fullWidth);
    const needs = TUNING.dive.load + TUNING.dive.extendTime * (TUNING.keeper.nearExtend + (1 - TUNING.keeper.nearExtend) * far);
    const go = at + Math.max(0, flight - needs - 0.03) + late;
    if (kick(seed, d, (sim) => (sim.snapshot.time >= go ? { x: t.x - Math.sign(t.x) * off, y: t.y } : null)).saved) saves++;
  }
  return saves / on;
}

/** Saves of somebody who reads the hips at the strike with an error, or of one who guesses the side. */
function person(d: Difficulty, read: number | null): number {
  let saves = 0;
  for (let i = 0; i < KICKS * 2; i++) {
    const seed = mixSeed(270, i), r = new Rng(mixSeed(seed, 5)), error = r.gauss(read ?? 0), side = r.chance(0.5) ? 1 : -1, high = r.range(0.4, 1.6);
    const seen: Vec2[] = [];
    if (kick(seed, d, (sim) => {
      const tell = sim.snapshot.kicker.tell;
      seen.push({ x: tell.x, y: tell.y });
      if (sim.sinceStrike < 0) return null;
      if (read === null) return { x: side * 2.7, y: high };
      const old = seen[Math.max(0, seen.length - 1 - Math.round(EYE / SIM_DT))]!, x = old.x + error;
      return { x: Math.abs(x) < 0.8 ? 0 : Math.sign(x) * Math.min(3.1, Math.max(2.3, Math.abs(x))), y: old.y };
    }).saved) saves++;
  }
  return saves / (KICKS * 2);
}

describe('goalkeeping pays skill', () => {
  it('saves the right spot at the right time, and less with every step away from either', () => {
    for (const d of ['rookie', 'pro', 'legend'] as const) {
      const exact = oracle(d, 0), near = oracle(d, 0.3), far = oracle(d, 1);
      expect(exact, d).toBeGreaterThanOrEqual(0.92);
      expect(near, d).toBeLessThan(exact);
      expect(far, d).toBeLessThan(near - 0.3);
      expect(oracle(d, 0, 0.05), d).toBeLessThan(0.4);
    }
  }, 120000);

  it('pays reading over guessing, and reading well over reading badly', () => {
    for (const d of ['rookie', 'pro', 'legend'] as const) {
      const good = person(d, 0.45), poor = person(d, 0.9), guess = person(d, null);
      expect(guess, d).toBeGreaterThan(0.08);
      expect(guess, d).toBeLessThan(0.18);
      expect(poor, d).toBeGreaterThan(guess + 0.05);
      expect(good, d).toBeGreaterThan(poor + 0.03);
      expect(good, d).toBeLessThan(0.48);
    }
  }, 120000);
});
