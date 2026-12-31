import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../../src/core/contracts';
import { describeBatch, runBatch } from './simulate';

const KICKS = 2000;
const LEVELS: readonly Difficulty[] = ['rookie', 'pro', 'legend'];
/** Design bands (GAME_DESIGN.md §3): conversion of a competent human, ±4 points. */
const CONVERSION: Record<Difficulty, readonly [number, number]> = { rookie: [0.74, 0.82], pro: [0.68, 0.76], legend: [0.61, 0.69] };

describe('Balance over 2000 modelled kicks per level', () => {
  it('keeps the human shooter inside the design bands', () => {
    const rows: string[] = [];
    for (const d of LEVELS) {
      const r = runBatch({ shooter: 'human', keeper: 'ai', difficulty: d, kicks: KICKS });
      rows.push(describeBatch(`human vs AI keeper ${d}`, r));
      const rate = r.goals / r.kicks;
      expect(rate, d).toBeGreaterThan(CONVERSION[d][0]);
      expect(rate, d).toBeLessThan(CONVERSION[d][1]);
      expect(r.misses / r.kicks).toBeLessThan(0.08);
    }
    console.info(rows.join('\n'));
  }, 120000);

  it('keeps the human keeper between 25 % and 40 % of saves', () => {
    const rows: string[] = [];
    let last = 1;
    for (const d of LEVELS) {
      const r = runBatch({ shooter: 'ai', keeper: 'human', difficulty: d, kicks: KICKS });
      rows.push(describeBatch(`AI kicker vs human ${d}`, r));
      const rate = r.saves / r.kicks;
      expect(rate, d).toBeGreaterThan(0.25);
      expect(rate, d).toBeLessThan(0.4);
      expect(rate, d).toBeLessThan(last + 0.01);
      last = rate;
    }
    console.info(rows.join('\n'));
  }, 120000);
});
