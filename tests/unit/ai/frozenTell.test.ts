import { describe, expect, it } from 'vitest';
import type { Difficulty, KeeperObservation, Vec2 } from '../../../src/core/contracts';
import { SIM_DT } from '../../../src/core/constants';
import { AIKeeperBrain } from '../../../src/ai';
import { mixSeed } from '../../../src/gameplay/rng';
import { KEEPER } from '../gameplay/fixtures';
import { makeSim } from '../gameplay/helpers';

const KICKS = 150;
const FIRST: Vec2 = { x: 1.5, y: 1 };
/** Three places as far apart as the goal allows. */
const FINALS: readonly Vec2[] = [{ x: 3.2, y: 0.3 }, { x: -3.2, y: 2.1 }, { x: 0, y: 1 }];
/** Progress of the run where the player changes the aim and the body stops telling, and meter of the release. */
const CHANGE_AT = 0.5;
const CHARGE = 0.9;

/** Dive decided before the strike when the body says nothing about a late change of aim; empty when the keeper waits. */
function decision(difficulty: Difficulty, seed: number, final: Vec2): string {
  const sim = makeSim({ seed, difficulty });
  const brain = new AIKeeperBrain({ skill: KEEPER, difficulty, seed, pressure: 0.35 });
  const s = sim.snapshot;
  let frozen: Vec2 | null = null;
  sim.aim(FIRST);
  sim.startRun();
  while (sim.sinceStrike < 0 && !s.keeper.target) {
    if (s.phase === 'runup' && s.kicker.run01 >= CHANGE_AT) {
      frozen ??= { ...s.kicker.tell };
      sim.aim(final);
      if (s.meter.value >= CHARGE) sim.release();
    }
    const seen: KeeperObservation = { ...sim.observeKeeper() };
    if (frozen) seen.tell = frozen;
    brain.update(SIM_DT, seen, sim);
    sim.step(SIM_DT);
  }
  const { target } = s.keeper;
  return target ? `${s.time} ${target.x} ${target.y}` : '';
}

describe('the keeper and the final aim', () => {
  for (const difficulty of ['rookie', 'pro', 'legend'] as const) {
    it(`decides the same on ${difficulty} wherever the ball will go when the body shows the same`, () => {
      let early = 0;
      for (let i = 0; i < KICKS; i++) {
        const all = FINALS.map((final) => decision(difficulty, mixSeed(78, i), final));
        expect(new Set(all).size, `kick ${i}: ${all.join(' | ')}`).toBe(1);
        if (all[0]) early++;
      }
      // Many of them do leave before the strike: those are the decisions that a leak would change.
      expect(early).toBeGreaterThan(KICKS / 5);
    });
  }
});
