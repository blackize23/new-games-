import { describe, expect, it } from 'vitest';
import type { KickOutcome, TouchKind } from '../../../src/core/contracts';
import { SIM_DT } from '../../../src/core/constants';
import { KickSim } from '../../../src/gameplay/KickSim';
import { TUNING } from '../../../src/gameplay/tuning';
import { KEEPER, SHOOTER } from './fixtures';
import { makeSim, playKick } from './helpers';

const MARK: Record<TouchKind, string> = { catch: 'C', parry: 'P', fingertip: 'f', body: 'B', feet: 'F' };
const XS = [-3.4, -3.1, -2.8, -2.4, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 2.4, 2.8, 3.1, 3.4];
const YS = [2.2, 1.9, 1.5, 1.1, 0.7, 0.3, 0.13];
const CHARGE = { perfect: 0.9, good: 0.68, soft: 0.35 } as const;

/** A straight shot at (x, y) and a dive exactly there, `at` seconds after the strike. */
function duel(x: number, y: number, pace: keyof typeof CHARGE, at: number, seed = 7): KickOutcome {
  const sim = new KickSim({ foot: 'R', shooter: { ...SHOOTER, accuracy: 100, curve: 0 }, keeper: KEEPER, seed, humanShooter: false, humanKeeper: false, difficulty: 'legend', pressure: 0 });
  return playKick(sim, { seed, first: { x, y }, charge: CHARGE[pace], dive: { at, target: { x, y } } }).snapshot.outcome!;
}
const heat = (pace: keyof typeof CHARGE, at: number): { text: string; share: number } => {
  let saved = 0;
  const rows = YS.map((y) => `${y.toFixed(2)} ` + XS.map((x) => {
    const o = duel(x, y, pace, at);
    if (o.kind === 'save') { saved++; return MARK[o.touch!]; }
    return o.kind === 'goal' ? (o.touch ? 'g' : '.') : o.kind === 'post' ? '|' : 'x';
  }).join(' '));
  return { text: rows.join('\n'), share: saved / (XS.length * YS.length) };
};

describe('Goalkeeper body', () => {
  it('prints the map of savable zones by dive delay', () => {
    const lines = ['Savable zones (exact dive). C catch, P parry, f fingertip, B body, F feet, g touched but goal, . goal'];
    for (const pace of ['perfect', 'good', 'soft'] as const) for (const at of [-0.3, -0.1, 0, 0.1, 0.2, 0.3, 0.45]) {
      const h = heat(pace, at);
      lines.push(`── ${pace}, dive ${at >= 0 ? '+' : ''}${at.toFixed(2)} s after the strike: ${(h.share * 100).toFixed(0)} %`, h.text);
    }
    console.info(lines.join('\n'));
    expect(lines.length).toBe(43);
  });

  it('reaches the post low and at mid height with an early full dive, and the top corner only at full stretch', () => {
    for (const s of [-1, 1]) {
      expect(duel(3.4 * s, 0.3, 'perfect', 0).kind).toBe('save');
      expect(duel(3.4 * s, 1.1, 'perfect', 0).kind).toBe('save');
      expect(duel(3.1 * s, 2.1, 'perfect', 0).kind).toBe('save');
      // The last centimetres of the top corner belong to the shooter against an ordinary keeper.
      const stretch = duel(3.45 * s, 2.25, 'perfect', 0.06);
      expect(stretch.kind === 'goal' || stretch.touch === 'fingertip' || stretch.touch === 'parry').toBe(true);
    }
  });

  it('never rewards late dives: +0.2 s against a perfect corner, +0.4 s against a good one', () => {
    for (const x of [-3.3, -2.8, 2.8, 3.3]) for (const y of [0.3, 1.1, 1.9]) for (let seed = 0; seed < 4; seed++) {
      expect(duel(x, y, 'perfect', 0.2, seed).scored).toBe(true);
      expect(duel(x, y, 'good', 0.4, seed).scored).toBe(true);
    }
  });

  it('punishes diving too early at height, and never saves on the wrong side', () => {
    for (const x of [-3, 3]) {
      expect(duel(x, 1.9, 'good', -0.3).scored).toBe(true);
      expect(duel(x, 1.5, 'soft', 0).scored).toBe(true);
      for (let seed = 0; seed < 12; seed++) {
        const sim = makeSim({ seed });
        playKick(sim, { seed, first: { x, y: 1 }, charge: 0.9, dive: { at: 0, target: { x: -x, y: 1 } } });
        expect(sim.snapshot.outcome!.scored).toBe(true);
      }
    }
  });

  it('is left-right symmetric', () => {
    for (const x of [0.7, 1.6, 2.6, 3.3]) for (const y of [0.3, 1, 1.8]) {
      const reach = (s: number): number => {
        const sim = makeSim();
        sim.startRun();
        sim.dive({ x: x * s, y });
        let far = 0;
        for (let i = 0; i < 90; i++) { sim.step(SIM_DT); far = Math.max(far, sim.snapshot.keeper.hands.x * s); }
        return far;
      };
      expect(reach(1)).toBeCloseTo(reach(-1), 6);
    }
  });

  it('moves continuously: no teleporting gloves or chest, phases in order, dives cannot be cancelled', () => {
    for (const target of [{ x: 3.4, y: 2.2 }, { x: -3.2, y: 0.2 }, { x: 0.1, y: 2.3 }, { x: 0.7, y: 0.2 }, { x: -1.4, y: 1 }]) {
      const sim = makeSim({ humanShooter: false });
      sim.startRun();
      sim.dive(target);
      sim.dive({ x: -target.x, y: 1 });
      const k = sim.snapshot.keeper;
      expect(k.target!.x).toBeCloseTo(target.x, 5);
      const seen: string[] = [k.phase];
      let h = { ...k.hands }, c = { ...k.chest }, e = 0;
      for (let i = 0; i < 200; i++) {
        sim.step(SIM_DT);
        expect(Math.hypot(k.hands.x - h.x, k.hands.y - h.y, k.hands.z - h.z)).toBeLessThan(20 * SIM_DT);
        expect(Math.hypot(k.chest.x - c.x, k.chest.y - c.y, k.chest.z - c.z)).toBeLessThan(12 * SIM_DT);
        expect(Math.abs(k.extend - e)).toBeLessThan(0.12);
        h = { ...k.hands }; c = { ...k.chest }; e = k.extend;
        if (seen[seen.length - 1] !== k.phase) seen.push(k.phase);
        expect(k.hands.y).toBeGreaterThan(0.05);
        expect(k.extend).toBeLessThanOrEqual(1);
      }
      expect(seen).toEqual(['load', 'dive', 'land', 'down']);
    }
  });

  it('takes the documented time: 0.1 s of load, full extension about 0.34 s later', () => {
    const sim = makeSim({ humanShooter: false });
    sim.startRun();
    sim.dive({ x: 3.3, y: 1.1 });
    let launch = 0, full = 0, t = 0;
    while (full === 0 && t < 1) {
      sim.step(SIM_DT);
      t += SIM_DT;
      if (!launch && sim.snapshot.keeper.phase === 'dive') launch = t;
      if (sim.snapshot.keeper.extend > 0.999) full = t;
    }
    expect(launch).toBeCloseTo(TUNING.dive.load, 1);
    expect(full - launch).toBeGreaterThan(0.3);
    expect(full - launch).toBeLessThan(0.36);
  });

  it('shuffles at most 1.1 m, ignores dives before the run-up, and a shuffled keeper reaches further on that side', () => {
    const sim = makeSim();
    sim.dive({ x: 3, y: 1 });
    expect(sim.snapshot.keeper.phase).toBe('set');
    sim.shuffle(1);
    for (let i = 0; i < 240; i++) sim.step(SIM_DT);
    expect(sim.snapshot.keeper.x).toBeCloseTo(TUNING.keeper.shuffleRange, 3);
    expect(sim.snapshot.keeper.vx).toBe(0);
    sim.startRun();
    sim.dive({ x: -3.3, y: 1 });
    let left = 0;
    for (let i = 0; i < 70; i++) { sim.step(SIM_DT); left = Math.min(left, sim.snapshot.keeper.hands.x); }
    expect(left).toBeGreaterThan(-2.7);
  });

  it('answers contacts by offset and speed: soft and centred sticks, hard is parried, edges are fingertips', () => {
    const touches = (pace: keyof typeof CHARGE, at: number, x: number, y: number): Record<string, number> => {
      const c: Record<string, number> = {};
      for (let i = 0; i < 40; i++) { const o = duel(x, y, pace, at, i); if (o.touch) c[o.touch] = (c[o.touch] ?? 0) + 1; }
      return c;
    };
    const soft = touches('soft', 0.45, 2, 1), hard = touches('perfect', 0, 2.6, 1);
    expect(soft.catch ?? 0).toBeGreaterThan(30);
    expect(hard.parry ?? 0).toBeGreaterThan(20);
    // 25 cm short at full stretch only the fingers arrive: tipped away, onto the post or into the net.
    const tips: Record<string, number> = {};
    for (let i = 0; i < 80; i++) {
      const o = playKick(makeSim({ seed: i }), { seed: i, first: { x: 3.1, y: 1.6 }, charge: 0.9, dive: { at: 0.05, target: { x: 2.85, y: 1.6 } } }).snapshot.outcome!;
      if (o.touch === 'fingertip') { tips[o.kind] = (tips[o.kind] ?? 0) + 1; if (o.hitPost) tips.post = (tips.post ?? 0) + 1; }
    }
    for (const k of ['save', 'goal', 'post']) expect(tips[k] ?? 0, k).toBeGreaterThan(2);
  });
});
