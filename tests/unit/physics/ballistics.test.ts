import { describe, expect, it } from 'vitest';
import type { Vec2 } from '../../../src/core/contracts';
import { GOAL } from '../../../src/core/constants';
import { predictCrossing, solveBallistic } from '../../../src/physics/ballistics';
import type { BallisticRequest } from '../../../src/physics/ballistics';
import { R, STILL, flying, length, run, v3 } from './helpers';

const SPOT_BALL = v3(0, R, 11);

/** Plays a solved shot on the real simulation and reports its first crossing of the goal line. */
function play(req: BallisticRequest) {
  const shot = solveBallistic(req);
  const seen = { at: null as Vec2 | null, time: 0, post: false, apex: 0, bounces: 0 };
  let now = 0;
  const sim = flying(req.from, shot.velocity, {
    onCross: (at) => { if (!seen.at) { seen.at = { ...at }; seen.time = now; } },
    onPost: () => { if (!seen.at) seen.post = true; },
    onBounce: () => { if (!seen.at) seen.bounces++; },
  }, shot.spin);
  run(sim, 2, (t) => {
    now = t;
    if (!seen.at) seen.apex = Math.max(seen.apex, sim.state.pos.y);
  });
  return { ...seen, shot, miss: seen.at ? Math.hypot(seen.at.x - req.target.x, seen.at.y - req.target.y) : Infinity };
}

describe('solveBallistic', () => {
  it('lands within 2 cm and on time over the whole goal, every pace and spin', () => {
    let tested = 0;
    for (const flightTime of [0.4, 0.46, 0.55, 0.72, 0.95]) {
      for (const x of [-3.45, -1.8, 0, 1.1, 3.45]) {
        for (const y of [R, 0.18, 0.3, 0.41, 0.6, 1.2, 1.9, 2.25]) {
          for (const sideSpin of [-60, 0, 35]) {
            for (const topSpin of [-25, 0, 35]) {
              const got = play({ from: SPOT_BALL, target: { x, y }, flightTime, sideSpin, topSpin });
              // A steep dipper aimed just under the bar may legitimately clip it on the way in.
              if (got.post) continue;
              tested++;
              const label = JSON.stringify({ flightTime, x, y, sideSpin, topSpin });
              expect(got.miss, label).toBeLessThan(0.02);
              expect(Math.abs(got.time - flightTime), label).toBeLessThan(0.02);
              expect(Math.abs(got.shot.flightTime - flightTime), label).toBeLessThan(0.01);
            }
          }
        }
      }
    }
    expect(tested).toBeGreaterThan(1750);
  });

  it('also reaches targets outside the frame', () => {
    for (const target of [{ x: 4.4, y: 1 }, { x: -5, y: 0.3 }, { x: 1, y: 3.4 }]) {
      expect(play({ from: SPOT_BALL, target, flightTime: 0.5, sideSpin: 20, topSpin: 0 }).miss).toBeLessThan(0.02);
    }
  });

  it('bends towards +X with positive sidespin and mirrors with negative', () => {
    const base = { from: SPOT_BALL, target: { x: 0, y: 1.2 }, flightTime: 0.7, topSpin: 0 };
    const bow = (sideSpin: number): number => {
      const shot = solveBallistic({ ...base, sideSpin });
      const sim = flying(SPOT_BALL, shot.velocity, undefined, shot.spin);
      let side = 0;
      run(sim, 0.68, () => { if (Math.abs(sim.state.pos.x) > Math.abs(side)) side = sim.state.pos.x; });
      return side;
    };
    expect(bow(60)).toBeLessThan(-0.35);
    expect(bow(-60)).toBeCloseTo(-bow(60), 6);
    expect(Math.abs(bow(0))).toBeLessThan(1e-3);
  });

  it('gives a banana of roughly 1.8 m against the straight line on a 0.7 s flight', () => {
    const shot = solveBallistic({ from: SPOT_BALL, target: { x: 0, y: 1.2 }, flightTime: 0.7, sideSpin: 60, topSpin: 0 });
    const clean = predictCrossing(SPOT_BALL, shot.velocity, STILL);
    const drift = -(clean?.at.x ?? 0);
    expect(drift).toBeGreaterThan(1.5);
    expect(drift).toBeLessThan(2.2);
  });

  it('keeps low shots low: "raso" skims along the grass instead of being lobbed onto the line', () => {
    for (const flightTime of [0.46, 0.55, 0.72, 0.95]) {
      const got = play({ from: SPOT_BALL, target: { x: 3.4, y: R }, flightTime, sideSpin: 0, topSpin: 0 });
      expect(got.apex).toBeLessThan(0.3);
      expect(got.at?.y).toBeCloseTo(R, 2);
    }
  });

  it('dips with topspin and floats with backspin', () => {
    const apex = (topSpin: number): number =>
      play({ from: SPOT_BALL, target: { x: 0, y: 1.8 }, flightTime: 0.7, sideSpin: 0, topSpin }).apex;
    expect(apex(35)).toBeGreaterThan(apex(0) + 0.1);
    expect(apex(-35)).toBeLessThan(apex(0));
  });

  it('chips a panenka over a diving keeper and under the bar', () => {
    const got = play({ from: SPOT_BALL, target: { x: 0, y: 1.5 }, flightTime: 1.05, sideSpin: 0, topSpin: -10 });
    expect(got.miss).toBeLessThan(0.02);
    expect(got.apex).toBeGreaterThan(2);
    expect(length(got.shot.velocity)).toBeLessThan(15);
  });

  it('is fast enough to call on every kick', () => {
    const start = performance.now();
    for (let i = 0; i < 200; i++) {
      solveBallistic({ from: SPOT_BALL, target: { x: (i % 7) - 3, y: 0.15 + (i % 9) * 0.25 }, flightTime: 0.6, sideSpin: 20, topSpin: 0 });
    }
    expect((performance.now() - start) / 200).toBeLessThan(5);
  });
});

describe('predictCrossing', () => {
  it('agrees with the simulation from any moment of the flight, bounces included', () => {
    const sim = flying(v3(0.5, R, 11), v3(-3, 2.2, -19), undefined, v3(-25, 30, 0));
    const expected = predictCrossing(sim.state.pos, sim.state.vel, sim.state.spin);
    expect(expected).not.toBeNull();
    run(sim, 0.4, (t) => {
      const now = predictCrossing(sim.state.pos, sim.state.vel, sim.state.spin);
      expect(now?.at.x).toBeCloseTo(expected!.at.x, 3);
      expect(now?.at.y).toBeCloseTo(expected!.at.y, 2);
      expect((now?.time ?? 0) + t).toBeCloseTo(expected!.time, 3);
    });
  });

  it('returns null when the ball is past the line, going away or stops short', () => {
    expect(predictCrossing(v3(0, 1, -1), v3(0, 0, -10), STILL)).toBeNull();
    expect(predictCrossing(v3(0, 1, 5), v3(0, 0, 10), STILL)).toBeNull();
    expect(predictCrossing(v3(0, R, 11), v3(0, 0, -2), STILL)).toBeNull();
  });

  it('never predicts a ball under the grass', () => {
    const p = predictCrossing(v3(0, 1.5, 9), v3(1, -6, -20), STILL);
    expect(p?.at.y).toBeGreaterThanOrEqual(R - 1e-9);
    expect(Math.abs(p?.at.x ?? 9)).toBeLessThan(GOAL.halfWidth);
  });
});
