import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { KeeperObservation, Vec2 } from '../../../src/core/contracts';
import { SIM_DT } from '../../../src/core/constants';
import { AIKeeperBrain } from '../../../src/ai';
import { TUNING } from '../../../src/gameplay/tuning';
import { KEEPER } from '../gameplay/fixtures';
import { makeSim } from '../gameplay/helpers';

interface Frame { t: number; run01: number; tell: Vec2; rest: string; sinceStrike: number }
/** Everything a keeper sees when the aim jumps from `first` to `final` at `switchAt`. */
function watch(final: Vec2, switchAt: number, charge = 0.9): { frames: Frame[]; switchTime: number } {
  const sim = makeSim({ seed: 42 });
  const frames: Frame[] = [];
  let switchTime = Infinity;
  sim.aim({ x: -2.5, y: 1 });
  sim.startRun();
  while (sim.sinceStrike < 0.2) {
    const s = sim.snapshot;
    if (s.kicker.run01 >= switchAt && switchTime === Infinity) { switchTime = s.time; sim.aim(final); }
    if (!s.meter.released && s.meter.value >= charge) sim.release();
    sim.step(SIM_DT);
    const { tell, ...rest } = sim.observeKeeper();
    frames.push({ t: s.time, run01: rest.run01, tell: { ...tell }, rest: JSON.stringify(rest), sinceStrike: rest.sinceStrike });
  }
  return { frames, switchTime };
}

describe('AI fairness', () => {
  it('gives an observation with exactly the agreed fields, and never the reticle, the meter or the solution', () => {
    const sim = makeSim();
    const final = { x: 3.123, y: 1.777 };
    sim.aim(final);
    sim.startRun();
    const allowed: (keyof KeeperObservation)[] = ['time', 'phase', 'run01', 'stuttering', 'tell', 'ballPos', 'ballVel', 'sinceStrike', 'self'];
    while (sim.sinceStrike < 0) {
      if (sim.snapshot.meter.value > 0.9) sim.release();
      const o = sim.observeKeeper();
      expect(Object.keys(o).sort()).toEqual([...allowed].sort());
      expect(Object.keys(o.self).sort()).toEqual(['phase', 'x']);
      const text = JSON.stringify(o);
      expect(text).not.toContain('3.123');
      expect(text).not.toContain('1.777');
      if (o.sinceStrike < 0) expect(o.ballVel).toEqual({ x: 0, y: 0, z: 0 });
      sim.step(SIM_DT);
    }
  });

  it('shows two shots that differ only in the final aim identically until the strike, apart from the lagged tell', () => {
    for (const at of [0.4, 0.6, 0.75]) {
      const a = watch({ x: 3, y: 0.4 }, at), b = watch({ x: -3.2, y: 2 }, at);
      let differs = 0;
      for (let i = 0; i < a.frames.length; i++) {
        const x = a.frames[i]!, y = b.frames[i]!;
        if (x.sinceStrike >= 0) break;
        expect(x.rest).toBe(y.rest);
        const gap = Math.hypot(x.tell.x - y.tell.x, x.tell.y - y.tell.y);
        // Nothing before the body's delay has passed; afterwards the hips follow gradually, never jump.
        if (x.t < a.switchTime + TUNING.tell.delay - 2 * SIM_DT) expect(gap).toBe(0);
        if (gap > 0) differs++;
      }
      if (at < 0.5) expect(differs).toBeGreaterThan(20);
    }
  });

  it('hides a change made in the very last stride completely until the ball moves', () => {
    const sim = (final: Vec2): string[] => {
      const { frames } = watch(final, 0.79);
      return frames.filter((f) => f.t < frames.find((g) => g.sinceStrike >= 0)!.t - 0.1).map((f) => JSON.stringify(f));
    };
    expect(sim({ x: 3, y: 0.4 })).toEqual(sim({ x: -3.2, y: 2 }));
  });

  it('gives the body language away gradually: the tell lags the reticle and carries noise', () => {
    const { frames, switchTime } = watch({ x: 3, y: 1 }, 0.4);
    const at = (dt: number): number => frames.find((f) => f.t >= switchTime + dt)!.tell.x;
    expect(at(0.2)).toBeLessThan(-1.2);
    expect(at(0.75)).toBeGreaterThan(1);
  });

  it('keeps the keeper brain ignorant by construction: it imports no simulation and no solver of shots', () => {
    const source = readFileSync(new URL('../../../src/ai/KeeperBrain.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/KickSim|KickSnapshot|solveShot|ShotSolution|snapshot/);
  });

  it('makes the same decision for the same observations whatever the hidden aim is', () => {
    for (let seed = 0; seed < 40; seed++) {
      const decide = (final: Vec2): string => {
        const sim = makeSim({ seed });
        const brain = new AIKeeperBrain({ skill: KEEPER, difficulty: 'legend', seed });
        sim.aim({ x: -2.5, y: 1 });
        sim.startRun();
        while (sim.sinceStrike < 0) {
          // The change happens in the last stride: the body cannot show it before the contact minus a blink.
          if (sim.snapshot.kicker.run01 >= 0.79) sim.aim(final);
          if (!sim.snapshot.meter.released && sim.snapshot.meter.value >= 0.9) sim.release();
          const contact = sim.snapshot.phase === 'strike' ? TUNING.strike.lead - sim.snapshot.kicker.t : 1;
          if (contact < 0.1) break;
          brain.update(SIM_DT, sim.observeKeeper(), sim);
          sim.step(SIM_DT);
        }
        return JSON.stringify([sim.snapshot.keeper.phase, sim.snapshot.keeper.target]);
      };
      expect(decide({ x: 3, y: 0.3 })).toBe(decide({ x: -3, y: 2.1 }));
    }
  });
});
