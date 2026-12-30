import { describe, expect, it } from 'vitest';
import { TimeDirector } from '../../../src/core/TimeDirector';

const run = (t: TimeDirector, seconds: number, fps = 60): number => {
  let sum = 0;
  for (let i = 0; i < Math.round(seconds * fps); i++) sum += t.update(1 / fps);
  return sum;
};

describe('TimeDirector', () => {
  it('passes real time through when idle', () => {
    const t = new TimeDirector();
    expect(t.scale).toBe(1);
    expect(t.update(0.016)).toBeCloseTo(0.016, 12);
  });

  it('freezes for exactly the requested hit-stop, whatever the frame rate', () => {
    for (const fps of [30, 60, 144]) {
      const t = new TimeDirector();
      t.hitStop(70);
      expect(t.scale).toBe(0);
      expect(run(t, 1, fps)).toBeCloseTo(1 - 0.07, 9);
    }
  });

  it('keeps the longest of overlapping hit-stops and never freezes for long', () => {
    const t = new TimeDirector();
    t.hitStop(40);
    t.hitStop(90);
    t.hitStop(20);
    expect(run(t, 1)).toBeCloseTo(0.91, 9);
    t.hitStop(5000);
    expect(run(t, 1)).toBeGreaterThan(0.8);
  });

  it('eases into slow motion, holds it and returns to normal', () => {
    const t = new TimeDirector();
    t.slowmo(0.3, 0.5, 0.1, 0.2);
    run(t, 0.35);
    expect(t.scale).toBeCloseTo(0.3, 6);
    run(t, 0.5);
    expect(t.scale).toBe(1);
  });

  it('gives the same presentation time at any frame rate', () => {
    const spent = [30, 60, 120].map((fps) => { const t = new TimeDirector(); t.slowmo(0.35, 0.3, 0.1, 0.3); return run(t, 1, fps); });
    expect(spent[0]).toBeCloseTo(spent[1]!, 2);
    expect(spent[1]).toBeCloseTo(spent[2]!, 2);
  });

  it('lets a new slow motion take over without a jump', () => {
    const t = new TimeDirector();
    t.slowmo(0.4, 1, 0.1, 0.3);
    run(t, 0.5);
    t.slowmo(0.8, 0.2, 0.1, 0.1);
    expect(t.scale).toBeCloseTo(0.4, 6);
  });

  it('freezes the slow-motion clock during a hit-stop', () => {
    const t = new TimeDirector();
    t.slowmo(0.5, 0.1, 0, 0);
    t.hitStop(100);
    run(t, 0.1);
    expect(t.scale).toBe(0.5);
  });

  it('resets at once', () => {
    const t = new TimeDirector();
    t.slowmo(0.2, 9);
    t.hitStop(100);
    t.reset();
    expect(t.scale).toBe(1);
  });
});
