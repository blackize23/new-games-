import { describe, expect, it } from 'vitest';
import type { KickSetup, Side } from '../../../src/core/contracts';
import { Rng } from '../../../src/gameplay/rng';
import { other, Shootout } from '../../../src/gameplay/Shootout';

/** Shootouts played by the test, and the range of their scoring rates: from hopeless kickers to infallible ones. */
const SHOOTOUTS = 600;
const RATES = [0.2, 0.95] as const;
const EACH = 5;

/** Results that the regular kicks still to come can lead to, found by playing every one of them. */
function futures(home: number, away: number, left: readonly Side[]): Set<Side | 'level'> {
  if (left.length === 0) return new Set([home === away ? 'level' : home > away ? 'home' : 'away']);
  const [side, ...rest] = left;
  const saved = futures(home, away, rest);
  const scored = futures(home + (side === 'home' ? 1 : 0), away + (side === 'away' ? 1 : 0), rest);
  return new Set([...saved, ...scored]);
}

/** Referee written without looking at the rules of the game: it only counts goals and tries every future. */
function referee(first: Side, kicks: readonly boolean[]): Side | null {
  const who = (i: number): Side => (i % 2 === 0 ? first : other(first));
  const goals = { home: 0, away: 0 };
  kicks.forEach((goal, i) => { if (goal) goals[who(i)]++; });
  if (kicks.length < EACH * 2) {
    const left = Array.from({ length: EACH * 2 - kicks.length }, (_, i) => who(kicks.length + i));
    const all = futures(goals.home, goals.away, left);
    const [only] = all;
    return all.size === 1 && only !== 'level' ? only! : null;
  }
  return kicks.length % 2 === 0 && goals.home !== goals.away ? (goals.home > goals.away ? 'home' : 'away') : null;
}

describe('what a kick decides', () => {
  it('announces "score and win" and "miss and lose" exactly when the next kick can end the shootout', () => {
    const rng = new Rng(17);
    const seen = new Map<KickSetup['matchPoint'], number>();
    let sudden = 0;
    for (let n = 0; n < SHOOTOUTS; n++) {
      const first: Side = rng.chance(0.5) ? 'home' : 'away';
      const rate = rng.range(...RATES);
      const rules = new Shootout(first);
      const kicks: boolean[] = [];
      while (!rules.finished) {
        const shooter = rules.shooter;
        const wins = referee(first, [...kicks, true]) === shooter;
        const loses = referee(first, [...kicks, false]) === other(shooter);
        const announced = rules.matchPoint();
        expect(announced, `${first} first, ${kicks.map(Number).join('')}`).toBe(wins && loses ? 'both' : wins ? 'score-wins' : loses ? 'miss-loses' : null);
        seen.set(announced, (seen.get(announced) ?? 0) + 1);
        kicks.push(rng.chance(rate));
        rules.register(kicks.at(-1)!);
        expect(rules.score.winner).toBe(referee(first, kicks));
      }
      if (rules.score.suddenDeath) sudden++;
    }
    // The sample is worth something only if every kind of kick was in it.
    expect(sudden).toBeGreaterThan(50);
    for (const kind of ['score-wins', 'miss-loses', null] as const) expect(seen.get(kind) ?? 0, String(kind)).toBeGreaterThan(100);
  });
});
