import { describe, expect, it } from 'vitest';
import type { Side } from '../../../src/core/contracts';
import { Shootout } from '../../../src/gameplay/Shootout';

const N = 5;
/** Ground truth by brute force: every way the remaining regular kicks can end. */
function forced(results: boolean[], first: Side): Side | null {
  const second: Side = first === 'home' ? 'away' : 'home';
  const left = 2 * N - results.length;
  const seen = new Set<string>();
  for (let m = 0; m < 1 << left; m++) {
    const g = { home: 0, away: 0 };
    for (let i = 0; i < 2 * N; i++) {
      const scored = i < results.length ? results[i]! : ((m >> (i - results.length)) & 1) === 1;
      if (scored) g[i % 2 === 0 ? first : second]++;
    }
    seen.add(g.home > g.away ? 'home' : g.away > g.home ? 'away' : 'draw');
    if (seen.size > 1) return null;
  }
  const only = [...seen][0]!;
  return only === 'draw' ? null : (only as Side);
}

describe('Shootout rules', () => {
  it('finishes exactly when the result is mathematically decided, for all 1024 regular sequences and both starters', () => {
    let early = 0;
    for (const first of ['home', 'away'] as const) for (let mask = 0; mask < 1024; mask++) {
      const s = new Shootout(first);
      const taken: boolean[] = [];
      while (!s.finished && taken.length < 2 * N) {
        const scored = ((mask >> taken.length) & 1) === 1;
        const expectAfter = (r: boolean): Side | null => forced([...taken, r], first);
        const wins = expectAfter(true) === s.shooter;
        const loses = expectAfter(false) !== null && expectAfter(false) !== s.shooter;
        expect(s.matchPoint()).toBe(wins && loses ? 'both' : wins ? 'score-wins' : loses ? 'miss-loses' : null);
        s.register(scored);
        taken.push(scored);
        expect(s.score.winner).toBe(forced(taken, first));
      }
      if (taken.length < 2 * N) early++;
      if (taken.length === 2 * N && !s.finished) {
        expect(s.score.suddenDeath).toBe(true);
        expect(s.score.home).toBe(s.score.away);
      }
    }
    expect(early).toBeGreaterThan(500);
  });

  it('plays sudden death in complete pairs', () => {
    const s = new Shootout('home');
    for (let i = 0; i < 10; i++) s.register(true);
    expect(s.score.suddenDeath).toBe(true);
    expect(s.score.marks.home).toHaveLength(6);
    for (let i = 0; i < 6; i++) { expect(s.finished).toBe(false); s.register(false); }
    expect(s.round).toBe(9);
    expect(s.matchPoint()).toBeNull();
    s.register(true);
    expect(s.finished).toBe(false);
    expect(s.matchPoint()).toBe('miss-loses');
    s.register(false);
    expect(s.score.winner).toBe('home');
  });

  it('gives the second shooter a winning kick after a sudden-death miss', () => {
    const s = new Shootout('away');
    for (let i = 0; i < 10; i++) s.register(false);
    s.register(false);
    expect(s.shooter).toBe('home');
    expect(s.matchPoint()).toBe('score-wins');
    s.register(true);
    expect(s.score.winner).toBe('home');
  });

  it('alternates shooters, counts rounds and streaks, and ignores kicks after the end', () => {
    const s = new Shootout('away');
    expect([s.shooter, s.round, s.index]).toEqual(['away', 1, 0]);
    s.register(true); s.register(false); s.register(true); s.register(false);
    expect([s.shooter, s.round, s.index]).toEqual(['away', 3, 4]);
    expect(s.streak('away')).toBe(2);
    expect(s.streak('home')).toBe(-2);
    s.register(true); s.register(false);
    expect(s.score.winner).toBe('away');
    s.register(true);
    expect(s.index).toBe(6);
    expect(s.score.marks.away).toEqual(['goal', 'goal', 'goal', null, null]);
  });
});
