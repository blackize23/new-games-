import { describe, expect, it } from 'vitest';
import { Dice, heightAt, landingTime } from '../../../src/effects/ballistics';

/** The same flight stepped finely: the closed form must agree with physics, not with itself. */
function stepped(y0: number, vy: number, gravity: number, drag: number, ground: number): number {
  const dt = 1e-4;
  let y = y0, v = vy, t = 0;
  while ((y > ground || v > 0) && t < 60) { v -= (gravity + drag * v) * dt; y += v * dt; t += dt; }
  return t;
}

describe('ballistics', () => {
  it.each([
    ['clod', 0.03, 3.6, 9.8, 0.6], ['paper', 6, -0.5, 4, 2.4], ['paper shot up', 0.4, 15, 4.5, 2.6], ['heavy drag', 2, 0, 9.8, 6],
  ])('finds the landing of a %s', (_name, y0, vy, gravity, drag) => {
    const t = landingTime(y0, vy, gravity, drag, 0.012);
    expect(t).toBeCloseTo(stepped(y0, vy, gravity, drag, 0.012), 1);
    expect(heightAt(y0, vy, gravity, drag, t)).toBeCloseTo(0.012, 3);
  });

  it('lands at once when it starts on the ground', () => { expect(landingTime(0, 0, 9.8, 1, 0.012)).toBe(0); });

  it('repeats the same throw for the same seed', () => {
    const a = new Dice(), b = new Dice();
    a.seed(42); b.seed(42);
    const first = Array.from({ length: 50 }, () => a.next());
    expect(first).toEqual(Array.from({ length: 50 }, () => b.next()));
    expect(Math.min(...first)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...first)).toBeLessThan(1);
    b.seed(43);
    expect(b.next()).not.toBe(first[0]);
  });
});
