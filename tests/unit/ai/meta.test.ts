import { describe, expect, it } from 'vitest';
import type { Difficulty, KeeperSkill, ShooterSkill, Vec2 } from '../../../src/core/contracts';
import { SIM_DT } from '../../../src/core/constants';
import { AIKeeperBrain, ShooterHistory } from '../../../src/ai';
import { mixSeed, Rng } from '../../../src/gameplay/rng';
import { scaled } from '../../../src/gameplay/skills';
import { TUNING } from '../../../src/gameplay/tuning';
import { KEEPER, SHOOTER } from '../gameplay/fixtures';
import { makeSim } from '../gameplay/helpers';
import { ModelShooter } from './humanModels';

const N = 700;
/** Spread of the release of a competent player on the meter. */
const TIMING = 0.04;
interface Shot { y: readonly [number, number]; charge: number; sigma?: number; turn?: boolean; chip?: boolean; side?: number }
const SHOTS = {
  perfect: { y: [0.3, 1.6], charge: 0.9, sigma: 0.012 }, good: { y: [0.3, 1.6], charge: 0.74, sigma: 0.012 },
  overhit: { y: [0.3, 1.6], charge: 1.02, sigma: 0.012 }, lowOverhit: { y: [0.13, 0.3], charge: 1.02, sigma: 0.012 },
  lowGood: { y: [0.13, 0.3], charge: 0.74, sigma: 0.012 }, blown: { y: [0.13, 0.3], charge: 1.1, sigma: 0.012 },
  low: { y: [0.2, 0.5], charge: 0.9 }, high: { y: [1.75, 2.1], charge: 0.9 }, turn: { y: [0.3, 1.6], charge: 0.9, turn: true }, chip: { y: [0.13, 0.13], charge: 0.9, chip: true },
} satisfies Record<string, Shot>;

/** Conversion of one kind of corner kick against a level, with common luck between calls. */
function rate(shot: Shot, difficulty: Difficulty, o: { history?: ShooterHistory; keeper?: KeeperSkill; shooter?: ShooterSkill; kicks?: number } = {}): number {
  const kicks = o.kicks ?? N;
  let goals = 0;
  for (let i = 0; i < kicks; i++) {
    const seed = mixSeed(404, i);
    const r = new Rng(mixSeed(seed, 1));
    const sim = makeSim({ seed, difficulty, keeper: o.keeper ?? KEEPER, shooter: o.shooter ?? SHOOTER });
    const brain = new AIKeeperBrain({ skill: o.keeper ?? KEEPER, difficulty, seed: mixSeed(seed, 2), history: o.history });
    const side = shot.side ?? (r.chance(0.5) ? 1 : -1);
    const final: Vec2 = { x: shot.chip ? 0 : side * r.range(2.6, 3.25), y: r.range(shot.y[0], shot.y[1]) };
    const first: Vec2 = { x: r.range(1.8, 3) * (shot.turn ? -side : side), y: r.range(0.5, 1.5) };
    const turnAt = r.range(0.45, 0.68);
    const charge = shot.charge + r.gauss(shot.sigma ?? TIMING);
    sim.aim(shot.turn || shot.chip ? first : final);
    sim.startRun();
    while (!sim.done) {
      if (sim.snapshot.kicker.run01 >= turnAt) sim.aim(final);
      if (!sim.snapshot.meter.released && sim.snapshot.meter.value >= charge) sim.release({ panenka: shot.chip === true });
      brain.update(SIM_DT, sim.observeKeeper(), sim);
      sim.step(SIM_DT);
    }
    if (sim.snapshot.outcome!.scored) goals++;
  }
  return goals / kicks;
}

/** Conversion of the modelled competent player for a pair of squads. */
function human(shooter: ShooterSkill, keeper: KeeperSkill, difficulty: Difficulty, pressure: number): number {
  let goals = 0;
  const kicks = 1200;
  for (let i = 0; i < kicks; i++) {
    const seed = mixSeed(77, i);
    const sim = makeSim({ seed, difficulty, shooter, keeper, pressure });
    const player = new ModelShooter(mixSeed(seed, 21));
    const brain = new AIKeeperBrain({ skill: keeper, difficulty, seed: mixSeed(seed, 24), pressure, pace: scaled(shooter.power, TUNING.skill.power.flight) });
    while (!sim.done) { player.update(SIM_DT, sim.snapshot, sim); brain.update(SIM_DT, sim.observeKeeper(), sim); sim.step(SIM_DT); }
    if (sim.snapshot.outcome!.scored) goals++;
  }
  return goals / kicks;
}

const past = (make: (i: number) => { x: number; first: number; y: number; style?: 'panenka' }): ShooterHistory => new ShooterHistory(
  Array.from({ length: 10 }, (_, i) => { const k = make(i); return { initial: { x: k.first, y: 1 }, final: { x: k.x, y: k.y }, style: k.style ?? 'power', feinted: false, scored: true }; }));
const swing = (i: number): number => (i % 2 ? 3 : -3);
const shelf = (i: number): number => [0.4, 1, 1.8][i % 3]!;

describe('Shooting meta on legend', () => {
  it('pays skill: perfect timing beats good timing, and good timing beats any deliberate overhit', () => {
    const of = (k: keyof typeof SHOTS): number => rate(SHOTS[k], 'legend', { kicks: 1500 });
    const good = of('good'), low = of('lowGood');
    expect(of('perfect')).toBeGreaterThan(good + 0.03);
    // The same places for both: a low ball is a better ball, whatever the timing.
    expect(of('overhit')).toBeLessThan(good - 0.08);
    for (const k of ['lowOverhit', 'blown'] as const) expect(of(k), k).toBeLessThan(low - 0.08);
  }, 60000);

  it('has a counter for every habit: what beats a keeper who knows you is another shot', () => {
    const cases = {
      side: past((i) => ({ x: 3, first: 3, y: shelf(i) })), turn: past((i) => ({ x: swing(i), first: -swing(i), y: shelf(i) })),
      chip: past((i) => (i % 2 ? { x: 0, first: 2.6, y: 0.13, style: 'panenka' as const } : { x: 3, first: 3, y: 1 })), high: past((i) => ({ x: swing(i), first: swing(i), y: 1.95 })),
    };
    const same = { ...SHOTS.perfect, side: 1 };
    // The habit is punished…
    expect(rate(same, 'legend', { history: cases.side })).toBeLessThan(rate(same, 'legend') - 0.04);
    expect(rate(SHOTS.turn, 'legend', { history: cases.turn })).toBeLessThan(rate(SHOTS.turn, 'legend') - 0.03);
    expect(rate(SHOTS.chip, 'legend', { history: cases.chip })).toBeLessThan(rate(SHOTS.chip, 'legend') - 0.2);
    expect(rate(SHOTS.high, 'legend', { history: cases.high })).toBeLessThan(rate(SHOTS.high, 'legend') - 0.1);
    // …and opens something else.
    expect(rate(SHOTS.chip, 'legend', { history: cases.side })).toBeGreaterThan(rate(same, 'legend', { history: cases.side }) + 0.05);
    expect(rate(SHOTS.turn, 'legend', { history: cases.chip })).toBeGreaterThan(rate(SHOTS.chip, 'legend', { history: cases.chip }) + 0.3);
    expect(rate(SHOTS.low, 'legend', { history: cases.high })).toBeGreaterThan(rate(SHOTS.high, 'legend', { history: cases.high }) + 0.15);
  }, 90000);
});

describe('Attributes from 45 to 95 for a competent player', () => {
  it('are felt and never decide alone', () => {
    const rows: string[] = [];
    const check = (name: string, weak: number, strong: number): void => {
      rows.push(`${name.padEnd(20)} ${(100 * weak).toFixed(1)} → ${(100 * strong).toFixed(1)}`);
      expect(strong - weak, name).toBeGreaterThan(0.02);
      expect(strong - weak, name).toBeLessThan(0.14);
    };
    for (const k of ['power', 'accuracy'] as const) check(k, human({ ...SHOOTER, [k]: 45 }, KEEPER, 'pro', 0.35), human({ ...SHOOTER, [k]: 95 }, KEEPER, 'pro', 0.35));
    check('composure, P 0.8', human({ ...SHOOTER, composure: 45 }, KEEPER, 'pro', 0.8), human({ ...SHOOTER, composure: 95 }, KEEPER, 'pro', 0.8));
    check('curve, turned kicks', rate(SHOTS.turn, 'pro', { shooter: { ...SHOOTER, curve: 45 } }), rate(SHOTS.turn, 'pro', { shooter: { ...SHOOTER, curve: 95 } }));
    for (const k of ['reflexes', 'reach', 'reading'] as const) check(`keeper ${k}`, 1 - human(SHOOTER, { ...KEEPER, [k]: 45 }, 'pro', 0.35), 1 - human(SHOOTER, { ...KEEPER, [k]: 95 }, 'pro', 0.35));
    console.info(rows.join('\n'));
  }, 90000);
});
