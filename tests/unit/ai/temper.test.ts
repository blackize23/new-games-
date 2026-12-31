import { describe, expect, it } from 'vitest';
import type { Side } from '../../../src/core/contracts';
import { SIM_DT } from '../../../src/core/constants';
import { EventBus } from '../../../src/core/EventBus';
import { ShooterHistory, temperOf, TEMPERS } from '../../../src/ai';
import { MatchFlow } from '../../../src/gameplay/MatchFlow';
import { TUNING } from '../../../src/gameplay/tuning';
import { TEAMS } from '../../../src/tournaments';
import { makeSetup } from '../gameplay/fixtures';

/** Plays a match in which the person in goal never moves, and tells how long each rival waited after the whistle. */
function waits(o: { seed: number; stakes?: number; newcomer?: boolean; kicks?: number; patience?: boolean }): number[] {
  const flow = new MatchFlow({ setup: makeSetup({ humans: ['home'], firstShooter: 'away', seed: o.seed, stakes: o.stakes ?? 0.3, away: TEAMS[o.seed % TEAMS.length]! }), bus: new EventBus(), replays: () => false, newcomer: o.newcomer ?? false });
  const out: number[] = [];
  for (let i = 0; i < 400_000 && out.length < (o.kicks ?? 5) && !flow.finished; i++) {
    flow.update(SIM_DT);
    if (flow.stage !== 'ready' && flow.stage !== 'live') { flow.skip(); continue; }
    if (flow.humanRole === 'shooter' && flow.stage === 'ready') { flow.shooterCommands.startRun(); continue; }
    if (flow.humanRole === 'keeper' && flow.stage === 'ready') { out.push(0); while (flow.stage === 'ready') { flow.update(SIM_DT); out[out.length - 1]! += SIM_DT; } }
  }
  return out;
}

describe('the rival waits for the whistle', () => {
  it('never runs on it: every kick gives time to look, the first one of a match 2.5 s and the first of a newcomer more', () => {
    const later: number[] = [];
    for (let seed = 1; seed <= 12; seed++) {
      const [first, ...rest] = waits({ seed });
      expect(first).toBeGreaterThanOrEqual(2.5 - SIM_DT);
      for (const w of rest) expect(w).toBeGreaterThanOrEqual(TEMPERS.quick.wait[0] - SIM_DT);
      later.push(...rest);
      expect(waits({ seed, newcomer: true, kicks: 1 })[0]).toBeGreaterThanOrEqual(TUNING.assist.firstRead.newcomer - SIM_DT);
    }
    // Once he has read the hint, the quick ones are quick again.
    expect(Math.min(...later)).toBeLessThan(TEMPERS.quick.wait[1]);
  });

  it('has three habits that belong to the player and that every league of clubs shows', () => {
    const seen = new Set<string>();
    for (const t of TEAMS) for (const k of t.players.kickers) {
      expect(temperOf(t.tendencies, k.number)).toBe(temperOf(t.tendencies, k.number));
      seen.add(temperOf(t.tendencies, k.number));
    }
    expect([...seen].sort()).toEqual(['patient', 'quick', 'starer']);
    expect(TEMPERS.quick.wait[1]).toBeLessThan(TEMPERS.patient.wait[0]);
    expect(TEMPERS.patient.wait[1]).toBeLessThan(TEMPERS.starer.wait[0]);
    expect(TEMPERS.starer.lies).toBeGreaterThan(TEMPERS.quick.lies);
  });

  it('takes longer over a tense kick', () => {
    const mean = (stakes: number): number => { let sum = 0, n = 0; for (let seed = 1; seed <= 16; seed++) for (const w of waits({ seed, stakes }).slice(1)) { sum += w; n++; } return sum / n; };
    expect(mean(1)).toBeGreaterThan(mean(0) * 1.05);
  });
});

describe('what rivals remember', () => {
  const play = (humans: Side[]): number => {
    const history = new ShooterHistory();
    const flow = new MatchFlow({ setup: makeSetup({ humans, seed: 3 }), bus: new EventBus(), replays: () => false, history });
    let kicks = 0;
    flow.shooterCommands.aim({ x: 2, y: 1 });
    for (let i = 0; i < 200_000 && kicks < 4; i++) {
      const before = flow.stage;
      flow.update(SIM_DT);
      if (flow.stage === 'reaction' && before === 'live') kicks++;
      if (flow.stage === 'ready') flow.shooterCommands.startRun();
      if (flow.view.meter.value > 0.9) flow.shooterCommands.release();
      if (flow.stage !== 'ready' && flow.stage !== 'live') flow.skip();
    }
    return history.records.length;
  };
  it('are the kicks against them, not the ones between two friends', () => {
    expect(play(['home'])).toBe(2);
    expect(play(['home', 'away'])).toBe(0);
  });
});
