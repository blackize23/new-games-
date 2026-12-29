import { describe, expect, it } from 'vitest';
import type { Difficulty, Vec2 } from '../../../src/core/contracts';
import { SIM_DT } from '../../../src/core/constants';
import { AIKeeperBrain, AIShooterBrain, ShooterHistory, type KickRecord } from '../../../src/ai';
import { mixSeed } from '../../../src/gameplay/rng';
import { KEEPER, SHOOTER, TENDENCIES } from '../gameplay/fixtures';
import { makeSim } from '../gameplay/helpers';

const record = (x: number, first = x, patch: Partial<KickRecord> = {}): KickRecord => ({ initial: { x: first, y: 1 }, final: { x, y: 0.6 }, style: 'placed', feinted: false, scored: true, ...patch });

/** Share of dives to +X by a keeper who watches a perfect kick from `first` to `final`. */
function diveSide(difficulty: Difficulty, history: ShooterHistory | undefined, first: Vec2, final: Vec2, switchAt = 0.5, n = 300): number {
  let right = 0, dives = 0;
  for (let i = 0; i < n; i++) {
    const sim = makeSim({ seed: mixSeed(6, i), difficulty });
    const brain = new AIKeeperBrain({ skill: KEEPER, difficulty, seed: mixSeed(7, i), history });
    sim.aim(first);
    sim.startRun();
    while (sim.sinceStrike < 0.12) {
      if (sim.snapshot.kicker.run01 >= switchAt) sim.aim(final);
      if (!sim.snapshot.meter.released && sim.snapshot.meter.value >= 0.9) sim.release();
      brain.update(SIM_DT, sim.observeKeeper(), sim);
      sim.step(SIM_DT);
    }
    const t = sim.snapshot.keeper.target;
    if (t) { dives++; if (t.x > 0) right++; }
  }
  return right / Math.max(1, dives);
}

describe('Keeper brain', () => {
  it('reads the body language better the higher the level', () => {
    const c = { x: 2.8, y: 0.8 };
    const rookie = diveSide('rookie', undefined, c, c), pro = diveSide('pro', undefined, c, c), legend = diveSide('legend', undefined, c, c);
    expect(rookie).toBeGreaterThan(0.5);
    expect(pro).toBeGreaterThan(rookie);
    expect(legend).toBeGreaterThan(pro);
    expect(legend).toBeLessThan(0.97);
  });

  it('learns a favourite side, more on legend than on pro and not at all on rookie', () => {
    const lover = new ShooterHistory(Array.from({ length: 12 }, () => record(3)));
    const neutral = { x: 0, y: 1 };
    const shift = (d: Difficulty): number => diveSide(d, lover, neutral, neutral) - diveSide(d, undefined, neutral, neutral);
    expect(shift('rookie')).toBe(0);
    expect(shift('pro')).toBeGreaterThan(0.08);
    expect(shift('legend')).toBeGreaterThan(shift('pro'));
  });

  it('learns to distrust a shooter who always changes sides', () => {
    const liar = new ShooterHistory(Array.from({ length: 12 }, (_, i) => (i % 2 ? record(3, -2.8) : record(-3, 2.8))));
    const naive = diveSide('legend', new ShooterHistory(), { x: -2.8, y: 1 }, { x: 3, y: 0.8 }, 0.68);
    const wise = diveSide('legend', liar, { x: -2.8, y: 1 }, { x: 3, y: 0.8 }, 0.68);
    expect(wise).toBeGreaterThan(naive);
    expect(wise).toBeGreaterThan(0.75);
  });

  it('sometimes buys a stutter, rookies more often than legends', () => {
    const bites = (d: Difficulty): number => {
      let n = 0;
      for (let i = 0; i < 300; i++) {
        const sim = makeSim({ seed: i, difficulty: d });
        const brain = new AIKeeperBrain({ skill: KEEPER, difficulty: d, seed: mixSeed(9, i) });
        sim.aim({ x: 2.5, y: 1 });
        sim.startRun();
        while (sim.snapshot.kicker.run01 < 0.5) sim.step(SIM_DT);
        sim.feint();
        while (sim.snapshot.kicker.phase === 'stutter') { brain.update(SIM_DT, sim.observeKeeper(), sim); sim.step(SIM_DT); }
        if (sim.snapshot.keeper.phase !== 'set') n++;
      }
      return n / 300;
    };
    const r = bites('rookie'), l = bites('legend');
    expect(r).toBeGreaterThan(0.35);
    expect(l).toBeGreaterThan(0.03);
    expect(l).toBeLessThan(0.25);
  });
});

describe('Shooter brain', () => {
  const plan = (seed: number, patch: Partial<ConstructorParameters<typeof AIShooterBrain>[0]> = {}, keeperDive?: { at: number; target: Vec2 }): ReturnType<typeof makeSim> => {
    const sim = makeSim({ seed, keeperActive: true, humanShooter: false });
    const brain = new AIShooterBrain({ skill: SHOOTER, tendencies: TENDENCIES, difficulty: 'pro', pressure: 0.2, seed, ...patch });
    for (let i = 0; i < 1600 && sim.sinceStrike < 0; i++) {
      if (keeperDive && sim.snapshot.kicker.run01 >= keeperDive.at) sim.dive(keeperDive.target);
      brain.update(SIM_DT, sim.snapshot, sim);
      sim.step(SIM_DT);
    }
    return sim;
  };

  it('waits 0.8–2.2 s and always strikes', () => {
    for (let i = 0; i < 200; i++) {
      const sim = plan(i);
      const start = sim.struckAt;
      expect(start).toBeGreaterThan(0.8 + 0.7);
      expect(start).toBeLessThan(2.2 + 1.2 + 0.42 + 0.2 + 0.05);
    }
  });

  it('follows the habits of its club', () => {
    let left = 0, chips = 0;
    for (let i = 0; i < 300; i++) if (plan(i, { tendencies: { ...TENDENCIES, left: 0.8, center: 0.05, right: 0.15 } }).intent!.finalAim.x < -1) left++;
    for (let i = 0; i < 300; i++) if (plan(i, { tendencies: { ...TENDENCIES, panenka: 0.3 } }).intent!.panenka) chips++;
    expect(left / 300).toBeGreaterThan(0.65);
    expect(chips / 300).toBeGreaterThan(0.2);
    expect(chips / 300).toBeLessThan(0.4);
  });

  it('has cleaner timing on higher levels and shakier timing under pressure', () => {
    const perfect = (difficulty: Difficulty, pressure: number): number => {
      let n = 0;
      for (let i = 0; i < 500; i++) if (plan(i, { difficulty, pressure }).solution!.timing === 'perfect') n++;
      return n / 500;
    };
    const table = { rookie: perfect('rookie', 0.2), pro: perfect('pro', 0.2), legend: perfect('legend', 0.2), nervous: perfect('legend', 1) };
    expect(table.pro).toBeGreaterThan(table.rookie);
    expect(table.legend).toBeGreaterThan(table.pro);
    expect(table.nervous).toBeLessThan(table.legend - 0.05);
  });

  it('punishes a keeper who leaves during the run', () => {
    let same = 0, n = 0;
    for (let i = 0; i < 300; i++) {
      const sim = plan(i, { difficulty: 'legend' }, { at: 0.2, target: { x: 3, y: 1 } });
      n++;
      if (sim.intent!.finalAim.x > 1) same++;
    }
    expect(same / n).toBeLessThan(0.15);
  });
});

describe('Shooter memory', () => {
  it('digests habits with more weight on recent kicks', () => {
    const h = new ShooterHistory();
    for (let i = 0; i < 10; i++) h.add(record(-3));
    for (let i = 0; i < 4; i++) h.add(record(3, -3, { feinted: true }));
    const d = h.habits();
    expect(d.left + d.center + d.right).toBeCloseTo(1, 6);
    expect(d.right).toBeGreaterThan(4 / 14);
    expect(d.switches).toBeCloseTo(d.right, 6);
    expect(d.feints).toBeCloseTo(d.right, 6);
    expect(d.width).toBeCloseTo(3, 6);
  });

  it('is bounded and survives a round trip through JSON and hostile data', () => {
    const h = new ShooterHistory();
    for (let i = 0; i < 100; i++) h.add(record(i / 100));
    expect(h.records).toHaveLength(40);
    expect(ShooterHistory.fromJSON(JSON.parse(JSON.stringify(h))).habits()).toEqual(h.habits());
    for (const bad of [null, 3, 'x', {}, [null, 1, {}, { initial: { x: 'a', y: 0 }, final: { x: 1, y: 1 }, style: 'low' }, { initial: { x: 0, y: 0 }, final: { x: 1, y: NaN }, style: 'low' }, { initial: { x: 0, y: 0 }, final: { x: 1, y: 1 }, style: 'cheat' }]]) {
      expect(ShooterHistory.fromJSON(bad).records).toHaveLength(0);
    }
    expect(new ShooterHistory().habits().weight).toBe(0);
  });
});
