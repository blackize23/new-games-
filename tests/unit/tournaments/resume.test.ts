import { describe, expect, it } from 'vitest';
import type { MatchResult, MatchSetup, Side } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import { MatchFlow } from '../../../src/gameplay/MatchFlow';
import { Rng } from '../../../src/gameplay/rng';
import { createTournament, restoreTournament } from '../../../src/tournaments';

const SEEDS = [77, 5, 1234];
/** Four kicks that decide nothing: 2-1 for whoever shoots first. */
const HALF = '1011';
const DAMAGED = 1500, LONGEST = 24;
const JUNK = '0123456789"{}[],:ax-.';

const open = (setup: MatchSetup): MatchFlow => new MatchFlow({ setup, bus: new EventBus(), replays: () => false });
const reload = (t: ReturnType<typeof createTournament>) => restoreTournament(JSON.parse(JSON.stringify(t.serialize())))!;
const other = (s: Side): Side => (s === 'home' ? 'away' : 'home');

/** A win of the person in three rounds of kicks. */
function win(setup: MatchSetup): MatchResult {
  const me = setup.humans[0]!, him = other(me);
  const three = <T>(v: T): T[] => [v, v, v];
  const score = { home: me === 'home' ? 3 : 0, away: me === 'away' ? 3 : 0, winner: me, suddenDeath: false, round: 3, marks: { [me]: three('goal'), [him]: three('miss') } };
  return { setup, score, stats: open(setup).progress.stats } as unknown as MatchResult;
}

describe('a cup tie left half way', () => {
  it('goes on in every round, up to the final, at the same score, with the same shooter and at the same stakes', () => {
    for (const seed of SEEDS) {
      let cup = createTournament({ teamId: 'aurea', difficulty: 'rookie', seed });
      for (let round = 0; round < 4; round++) {
        const before = cup.nextMatch()!;
        cup.keep({ ...open(before).progress, kicks: HALF });
        cup = reload(cup);
        const after = cup.nextMatch()!;
        const { resume, ...same } = after;
        expect(same, `seed ${seed}, round ${round}`).toEqual(before);
        const match = open(after);
        const first = before.firstShooter;
        expect([match.score[first], match.score[other(first)]]).toEqual([2, 1]);
        expect(match.kick).toMatchObject({ index: HALF.length, shooter: first });
        expect(resume!.kicks).toBe(HALF);
        cup.report(win(after));
        expect(cup.view.resume).toBeNull();
      }
      expect(cup.view.status).toBe('champion');
    }
  });

  it('never opens a match that is already decided or that has no score, however damaged the save is', () => {
    const cup = createTournament({ teamId: 'aurea', difficulty: 'pro', seed: 5 });
    cup.keep({ ...open(cup.nextMatch()!).progress, kicks: '0110' });
    const text = JSON.stringify(cup.serialize());
    const rng = new Rng(9);
    let read = 0;
    for (let i = 0; i < DAMAGED; i++) {
      let s = text;
      for (let hits = 1 + Math.floor(rng.range(0, 4)); hits > 0; hits--) {
        const at = Math.floor(rng.range(0, s.length));
        s = s.slice(0, at) + JUNK[Math.floor(rng.range(0, JUNK.length))]! + s.slice(at + (rng.chance(0.5) ? 1 : 0));
      }
      let data: unknown;
      try { data = JSON.parse(s); } catch { continue; }
      // One in two also gets a list of kicks that somebody could have typed: most of them are over long before their end.
      if (i % 2 && typeof (data as { playing?: unknown }).playing === 'object' && (data as { playing: object | null }).playing) {
        Object.assign((data as { playing: object }).playing, { kicks: Array.from({ length: Math.floor(rng.range(0, LONGEST)) }, () => (rng.chance(0.6) ? '1' : '0')).join('') });
      }
      const setup = restoreTournament(data)?.nextMatch();
      if (!setup) continue;
      read++;
      const { score } = open(setup);
      expect(score.winner, s).toBeNull();
      expect(Number.isInteger(score.home) && Number.isInteger(score.away), s).toBe(true);
    }
    expect(read).toBeGreaterThan(100);
  });
});
