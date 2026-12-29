import { describe, expect, it } from 'vitest';
import { mixSeed, Rng } from '../../../src/gameplay/rng';

describe('Seeded randomness', () => {
  it('gives neighbouring seeds their own streams: no luck is shared between consecutive matches', () => {
    const seen = new Set<number>();
    for (let seed = 0; seed < 300; seed++) for (let stream = 0; stream < 300; stream++) seen.add(mixSeed(seed, stream));
    // 90 000 draws from 2^32 collide about once by chance.
    expect(seen.size).toBeGreaterThan(90000 - 8);
  });

  it('is uniform, normal where asked, and repeatable', () => {
    const a = new Rng(5), b = new Rng(5);
    let mean = 0, g = 0, g2 = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) { mean += a.next(); const z = a.gauss(2); g += z; g2 += z * z; b.next(); b.gauss(2); }
    expect(mean / n).toBeCloseTo(0.5, 1);
    expect(Math.abs(g / n)).toBeLessThan(0.05);
    expect(Math.sqrt(g2 / n)).toBeGreaterThan(1.9);
    expect(Math.sqrt(g2 / n)).toBeLessThan(2.05);
    expect(a.next()).toBe(b.next());
  });

  it('is independent between first draws of consecutive seeds', () => {
    let sum = 0;
    const n = 5000;
    for (let i = 0; i < n; i++) sum += (new Rng(mixSeed(i, 1)).next() - 0.5) * (new Rng(mixSeed(i + 1, 1)).next() - 0.5);
    expect(Math.abs((12 * sum) / n)).toBeLessThan(0.06);
  });
});
