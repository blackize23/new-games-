import { describe, expect, it } from 'vitest';
import type { Difficulty, ShooterSkill, TimingQuality } from '../../../src/core/contracts';
import { GOAL, SIM_DT } from '../../../src/core/constants';
import { EventBus } from '../../../src/core/EventBus';
import { dialShift, frameOpen, Reticle, type ReticleInput } from '../../../src/engine/markers/Reticle';
import { KickSim } from '../../../src/gameplay/KickSim';
import { KEEPER, SHOOTER } from '../gameplay/fixtures';

const input = (sim: KickSim, over: Partial<ReticleInput> = {}): ReticleInput => ({
  at: sim.snapshot.aim, visible: true, size: 0.7, mirrored: false, keeper: false, panenka: false, meter: sim.snapshot.meter, ...over,
});
const kick = (shooter: ShooterSkill, difficulty: Difficulty, pressure: number): { sim: KickSim; released: () => TimingQuality | null } => {
  const bus = new EventBus();
  let timing: TimingQuality | null = null;
  bus.on('kick:release', (e) => { timing = e.timing; });
  const sim = new KickSim({ foot: 'R', shooter, keeper: KEEPER, seed: 11, bus, humanShooter: true, humanKeeper: false, difficulty, pressure });
  return { sim, released: () => timing };
};

describe('the sweet zone of the reticle', () => {
  it('says perfect exactly when the rules do, for every skill, difficulty, pressure and feint', () => {
    const wrong: string[] = [];
    let perfect = 0;
    let other = 0;
    for (const skill of [30, 65, 99]) for (const difficulty of ['rookie', 'pro', 'legend'] as const) for (const pressure of [0, 0.6, 1]) for (const feint of [false, true]) {
      // Releases on both sides of both edges, one simulation step apart, and in the middle.
      for (const [edge, off] of [['min', -0.012], ['min', 0], ['mid', 0], ['max', -0.012], ['max', 0]] as const) {
        const { sim, released } = kick({ ...SHOOTER, accuracy: skill, composure: 100 - skill }, difficulty, pressure);
        const reticle = new Reticle();
        sim.startRun();
        if (feint) { while (sim.snapshot.kicker.run01 < 0.4) sim.step(SIM_DT); sim.feint(); }
        const m = sim.snapshot.meter;
        const goal = (): number => (edge === 'min' ? m.sweetMin : edge === 'max' ? m.sweetMax : (m.sweetMin + m.sweetMax) / 2) + off;
        while (sim.snapshot.kicker.phase === 'stutter' || m.value < goal()) { sim.step(SIM_DT); reticle.update(SIM_DT, input(sim)); }
        const drawn = reticle.zone;
        sim.release();
        reticle.update(SIM_DT, input(sim));
        const inside = m.value >= drawn.min - 1e-9 && m.value <= drawn.max + 1e-9;
        const rules = released() === 'perfect';
        if (rules) perfect++; else other++;
        if (rules !== reticle.perfect || rules !== inside) wrong.push(`${skill} ${difficulty} ${pressure} ${feint} at ${m.value}: rules ${released()}, zone ${drawn.min}..${drawn.max}`);
        reticle.dispose();
      }
    }
    expect(wrong).toEqual([]);
    expect(perfect).toBeGreaterThan(100);
    expect(other).toBeGreaterThan(80);
  });
});

describe('the reticle in a duel on one screen', () => {
  it('shows the aim until the run-up starts, and then only the dial, away from it', () => {
    const { sim } = kick(SHOOTER, 'pro', 0);
    const reticle = new Reticle();
    sim.aim({ x: 2.4, y: 0.6 });
    sim.step(SIM_DT);
    reticle.update(SIM_DT, input(sim, { shared: true }));
    expect(reticle.object.position.x).toBeCloseTo(sim.snapshot.aim.x);
    sim.startRun();
    for (const x of [-2, 0.5, 2.8]) {
      sim.aim({ x, y: 1.5 });
      sim.step(SIM_DT);
      reticle.update(SIM_DT, input(sim, { shared: true }));
      expect(reticle.object.position.x).toBe(0);
      expect(reticle.object.position.y).toBeGreaterThan(GOAL.height);
    }
    reticle.dispose();
  });
});

describe('the dial near the edge of a narrow screen', () => {
  it('moves just enough to be whole, and not at all when there is room', () => {
    // 390 pixels wide, a post at 366: the dial used to lose a quarter.
    for (const centre of [359, 366, 380, 24, 31]) {
      const at = centre + dialShift(centre, 58, 390);
      expect(at - 58).toBeGreaterThanOrEqual(6);
      expect(at + 58).toBeLessThanOrEqual(384);
    }
    expect(dialShift(195, 58, 390)).toBe(0);
    expect(dialShift(326, 58, 390)).toBe(0);
  });
});

describe('the frame of the goalkeeper', () => {
  it('is wide open while the aim rests on his body and closed before it reaches a corner', () => {
    expect(frameOpen({ x: 0, y: 1 })).toBe(1);
    expect(frameOpen({ x: 0.25, y: 1.1 })).toBe(1);
    const half = frameOpen({ x: 0.7, y: 1 });
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(1);
    for (const at of [{ x: 1.4, y: 1 }, { x: 2.8, y: 2 }, { x: -2.8, y: 0.3 }]) expect(frameOpen(at)).toBe(0);
  });
});
