import { describe, expect, it } from 'vitest';
import { blinkAt } from '../../../src/characters/faceMotion';

const FPS = 60, SECONDS = 240;
const SEEDS = Array.from({ length: 24 }, (_, i) => i * 0.37);
/** Lids of one actor, frame by frame. */
const lids = (seed: number): number[] => Array.from({ length: FPS * SECONDS }, (_, i) => blinkAt(i / FPS, seed));
/** First frame and length of every run of frames that pass a test. */
function runs(frames: number[], test: (lid: number) => boolean): { start: number; length: number }[] {
  const out: { start: number; length: number }[] = [];
  frames.forEach((lid, i) => {
    if (!test(lid)) return;
    const last = out.at(-1);
    if (last && last.start + last.length === i) last.length++; else out.push({ start: i, length: 1 });
  });
  return out;
}

describe('blinking', () => {
  it('keeps the eyes shut for at most 4 % of the time', () => {
    for (const seed of SEEDS) {
      const frames = lids(seed);
      expect(frames.filter((lid) => lid > 0.4).length / frames.length).toBeLessThanOrEqual(0.04);
    }
  });

  it('lasts 0.12 to 0.15 seconds and is fully shut for no more than two frames', () => {
    for (const seed of SEEDS) {
      for (const { length } of runs(lids(seed), (lid) => lid > 0)) expect(Math.abs(length / FPS - 0.135)).toBeLessThanOrEqual(0.015 + 1 / FPS);
      for (const { length } of runs(lids(seed), (lid) => lid > 0.9)) expect(length).toBeLessThanOrEqual(2);
    }
  });

  it('comes once every 2.5 to 5 seconds', () => {
    for (const seed of SEEDS) {
      const starts = runs(lids(seed), (lid) => lid > 0).map(({ start }) => start / FPS);
      expect(starts.length).toBeGreaterThan(SECONDS / 5);
      starts.slice(1).forEach((t, i) => { expect(t - starts[i]!).toBeGreaterThanOrEqual(2.5); expect(t - starts[i]!).toBeLessThanOrEqual(5); });
    }
  });
});
