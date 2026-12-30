import { describe, expect, it } from 'vitest';
import type { ShotIntent } from '../../../src/core/contracts';
import { BALL, GOAL } from '../../../src/core/constants';
import { mixSeed, Rng } from '../../../src/gameplay/rng';
import { baseFlightTime, classifyStyle, classifyTiming, solveShot, sweetWindow } from '../../../src/gameplay/shotSolver';
import { TUNING } from '../../../src/gameplay/tuning';
import { SHOOTER } from './fixtures';
import { freeKick, makeSim, playKick } from './helpers';

const from = { x: 0, y: BALL.radius, z: 11 };
const intent = (p: Partial<ShotIntent> = {}): ShotIntent => ({
  initialAim: { x: 3, y: 1 }, finalAim: { x: 3, y: 1 }, charge: 0.9, feinted: false, panenka: false, foot: 'R', skill: SHOOTER, ...p,
});
const mean = (p: Partial<ShotIntent>, pick: (s: ReturnType<typeof solveShot>) => number, n = 400): number => {
  let sum = 0;
  for (let i = 0; i < n; i++) sum += pick(solveShot(intent(p), from, new Rng(i)));
  return sum / n;
};

describe('Meter and shot solver', () => {
  it('has the documented timing windows', () => {
    expect([0, 0.549, 0.55, 0.839, 0.841, 0.959, 0.961, 1.15].map((c) => classifyTiming(c, false)))
      .toEqual(['soft', 'soft', 'good', 'good', 'perfect', 'perfect', 'overhit', 'overhit']);
    const plain = sweetWindow(false), feint = sweetWindow(true);
    expect((feint.max - feint.min) / (plain.max - plain.min)).toBeCloseTo(TUNING.meter.feintSweetScale, 6);
    expect((feint.max + feint.min) / 2).toBeCloseTo(0.9, 6);
  });

  it('gets faster with every bit of charge and matches the design flight times', () => {
    let last = Infinity;
    for (let c = 0.15; c <= 1.15; c += 0.01) { const t = baseFlightTime(c, false); expect(t).toBeLessThanOrEqual(last + 1e-9); last = t; }
    expect(baseFlightTime(0.35, false)).toBeCloseTo(0.95, 1);
    expect(baseFlightTime(0.7, false)).toBeCloseTo(0.72, 1);
    expect(baseFlightTime(0.9, false)).toBeCloseTo(0.55, 2);
    expect(baseFlightTime(1.05, false)).toBeCloseTo(0.47, 1);
  });

  it('puts every perfect shot aimed ≥ 0.25 m inside the frame in the net (2000 kicks released inside the ring on screen: any skill, pressure, switch or foot, real physics)', () => {
    let posts = 0;
    for (let i = 0; i < 2000; i++) {
      const r = new Rng(mixSeed(77, i));
      const final = { x: r.range(-1, 1) * (GOAL.halfWidth - 0.25), y: r.range(0.13, GOAL.height - 0.25) };
      const first = r.chance(0.5) ? final : { x: r.range(-3.4, 3.4), y: r.range(0.2, 2.2) };
      const v = r.range(0, 100);
      const foot = r.chance(0.5) ? 'L' : 'R';
      const skill = { power: 100 - v, accuracy: v, curve: r.range(0, 100), composure: r.range(0, 100) };
      const sim = makeSim({ seed: i, foot, shooter: skill, keeperActive: false, pressure: r.range(0, 1) });
      // The promise is about the zone the player sees, however narrow the moment makes it. One step of the meter is 0.009.
      const { sweetMin, sweetMax } = sim.snapshot.meter;
      playKick(sim, { seed: i, first, final, charge: r.range(sweetMin + 0.001, sweetMax - 0.01) });
      const out = sim.snapshot.outcome!;
      expect(out.timing).toBe('perfect');
      expect(out.kind, `seed ${i} aim ${final.x.toFixed(2)},${final.y.toFixed(2)} → ${out.at.x.toFixed(2)},${out.at.y.toFixed(2)}`).toBe('goal');
      if (out.hitPost) posts++;
    }
    expect(posts).toBe(0);
  }, 60000);

  it('makes an overhit ball rise and a blown meter fly over', () => {
    expect(mean({ charge: 1.0 }, (s) => s.target.y)).toBeGreaterThan(1.4);
    let over = 0;
    for (let i = 0; i < 400; i++) if (solveShot(intent({ charge: 1.15, finalAim: { x: 2.5, y: 0.6 } }), from, new Rng(i)).target.y > GOAL.height) over++;
    expect(over / 400).toBeGreaterThan(0.5);
  });

  it('has no cliff at the edge of the sweet zone', () => {
    const err = (charge: number): number => mean({ charge }, (s) => Math.hypot(s.target.x - 3, s.target.y - 1));
    expect(err(0.835)).toBeLessThan(0.16);
    expect(err(0.965)).toBeLessThan(0.2);
    expect(err(1.05)).toBeGreaterThan(0.7);
  });

  it('bends from the first side towards the final one, slower the bigger the switch', () => {
    const right = solveShot(intent({ initialAim: { x: -3, y: 1 } }), from, new Rng(1));
    const left = solveShot(intent({ initialAim: { x: 3, y: 1 }, finalAim: { x: -3, y: 1 } }), from, new Rng(1));
    const plain = solveShot(intent(), from, new Rng(1));
    // spin.y < 0 accelerates a ball travelling to −Z towards +X.
    expect(right.velocity.x / -right.velocity.z).toBeLessThan(plain.velocity.x / -plain.velocity.z - 0.02);
    expect(left.velocity.x / -left.velocity.z).toBeGreaterThan(-(plain.velocity.x / -plain.velocity.z) + 0.02);
    expect(right.flightTime).toBeGreaterThan(plain.flightTime * 1.15);
  });

  it('uses the same number of random draws whatever the intent', () => {
    for (const p of [{}, { charge: 0.3 }, { charge: 1.1 }, { panenka: true }, { initialAim: { x: -3, y: 2 } }] as Partial<ShotIntent>[]) {
      const a = new Rng(5), b = new Rng(5);
      solveShot(intent(p), from, a);
      solveShot(intent(), from, b);
      expect(a.next()).toBe(b.next());
    }
  });

  it('names styles from what was done', () => {
    expect(classifyStyle({ x: 0, y: 1 }, 'perfect', true)).toBe('panenka');
    expect(classifyStyle({ x: 0, y: 2 }, 'soft', false)).toBe('high');
    expect(classifyStyle({ x: 0, y: 0.2 }, 'perfect', false)).toBe('low');
    expect(classifyStyle({ x: 0, y: 1 }, 'perfect', false)).toBe('power');
    expect(classifyStyle({ x: 0, y: 1 }, 'good', false)).toBe('placed');
  });

  it('chips a panenka: 1.1–1.3 s, apex 2.3–2.7 m, dropping centrally under the bar', () => {
    for (let i = 0; i < 60; i++) {
      let apex = 0;
      const sim = freeKick({ seed: i, first: { x: 2.8, y: 1 }, final: { x: 0.6, y: 0.13 }, charge: 0.9, panenka: true }, (s) => { apex = Math.max(apex, s.snapshot.ball.pos.y); });
      const o = sim.snapshot.outcome!;
      expect(o.kind).toBe('goal');
      expect(o.style).toBe('panenka');
      expect(sim.sinceStrike).toBeGreaterThan(1.1);
      expect(sim.sinceStrike).toBeLessThan(1.3);
      expect(apex).toBeGreaterThan(2.3);
      expect(apex).toBeLessThan(2.7);
      expect(Math.abs(o.at.x)).toBeLessThan(1.2);
    }
  });
});
