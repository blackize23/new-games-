import { describe, expect, it } from 'vitest';
import type { TournamentRun } from '../../../src/core/AppApi';
import type { MatchStats } from '../../../src/core/contracts';
import { mixSeed, Rng } from '../../../src/gameplay/rng';
import { createTournament, restoreTournament } from '../../../src/tournaments';
import { decided, finish } from './helpers';

const json = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const begin = (wins: number, seed = 31): ReturnType<typeof createTournament> => {
  const t = createTournament({ teamId: 'bruma', difficulty: 'legend', seed });
  for (let i = 0; i < wins; i++) t.report(decided(t.nextMatch()!, true));
  return t;
};
type Raw = { schema: number; teamId: unknown; difficulty: unknown; seed: unknown; draw: unknown[]; results: (Record<string, unknown> | null)[] };
const raw = (t: TournamentRun): Raw => json(t.serialize()) as Raw;

describe('Tournament saves', () => {
  it('survive a round trip at every point of the run', () => {
    for (let wins = 0; wins <= 4; wins++) {
      const t = begin(wins);
      const back = restoreTournament(raw(t))!;
      expect(back.view).toEqual(t.view);
      expect(back.nextMatch()).toEqual(t.nextMatch());
      expect(raw(back)).toEqual(raw(t));
    }
    const lost = begin(2);
    finish(lost, 0);
    expect(restoreTournament(raw(lost))!.view).toEqual(lost.view);
  });

  it('do not share memory with the run', () => {
    const t = begin(1);
    const save = t.serialize() as Raw;
    save.draw[0] = 'x'; save.results[0] = null;
    expect(t.serialize()).not.toEqual(save);
    expect(t.view.round).toBe(1);
  });

  it('reject what is not a tournament', () => {
    for (const bad of [null, undefined, 0, 'x', [], {}, { schema: 2 }, { ...raw(begin(1)), teamId: 'atlantis' }, { ...raw(begin(1)), teamId: 7 }, { ...raw(begin(1)), schema: 99 }]) {
      expect(restoreTournament(bad), JSON.stringify(bad)?.slice(0, 40)).toBeNull();
    }
  });

  it('repair a rival tie to the very same result', () => {
    const t = begin(2);
    for (let i = 0; i < 12; i++) {
      if (t.view.ties[i]!.human) continue;
      for (const damage of [null, 7, {}, { score: [9, 0], first: 'home', kicks: null }, { score: ['3', 2], first: 'home' }, { ...raw(t).results[i], kicks: '1111' }, { ...raw(t).results[i], first: 'left' }]) {
        const save = raw(t);
        save.results[i] = damage as never;
        expect(restoreTournament(save)!.view, `tie ${i} ${JSON.stringify(damage)}`).toEqual(t.view);
      }
    }
  });

  it('go back to the round whose result was lost', () => {
    const t = begin(3);
    const save = raw(t);
    save.results[t.view.ties.findIndex((x) => x.human && x.round === 1)] = null;
    const back = restoreTournament(save)!;
    expect(back.view.status).toBe('playing');
    expect(back.view.round).toBe(1);
    expect(back.view.ties.filter((x) => x.round >= 1).every((x) => x.winner === null)).toBe(true);
    expect(back.view.ties.slice(0, 8)).toEqual(t.view.ties.slice(0, 8));
  });

  it('start the same run again when the draw is broken', () => {
    const t = begin(2);
    for (const draw of [undefined, [], ['bruma'], raw(t).draw.map(() => 'bruma'), raw(t).draw.map((d, i) => (i === 3 ? 'atlantis' : d))]) {
      const back = restoreTournament({ ...raw(t), draw })!;
      expect(back.view).toEqual(begin(0).view);
    }
  });

  it('fill in a missing seed or difficulty', () => {
    for (const patch of [{ seed: 'x' }, { seed: null }, { difficulty: 'nightmare' }]) {
      const back = restoreTournament({ ...raw(begin(1)), ...patch })!;
      expect(back.view.round).toBe(1);
      expect(back.nextMatch()).not.toBeNull();
    }
  });

  it('never throw nor produce an impossible bracket whatever is damaged', () => {
    const junk = [null, 0, -1, 1e99, NaN, '', 'x', [], {}, true, [1, 2, 3], { score: [1, 1] }];
    for (let seed = 0; seed < 1500; seed++) {
      const rng = new Rng(mixSeed(seed, 3));
      const save = json(begin(seed % 5, seed).serialize()) as Record<string, unknown>;
      for (let n = 0; n < 3; n++) {
        let node: Record<string, unknown> = save;
        for (let depth = 0; depth < 4; depth++) {
          const keys = Object.keys(node);
          const key = keys[Math.floor(rng.next() * keys.length)];
          if (key === undefined) break;
          const child = node[key];
          if (typeof child === 'object' && child !== null && rng.chance(0.7)) node = child as Record<string, unknown>;
          else { node[key] = junk[Math.floor(rng.next() * junk.length)]; break; }
        }
      }
      const back = restoreTournament(save);
      if (!back) continue;
      const v = back.view;
      for (const t of v.ties) if (t.winner) expect([t.home, t.away]).toContain(t.winner);
      if (v.status === 'playing') { back.report(decided(back.nextMatch()!, true)); expect(back.view).not.toBe(v); }
    }
  });

  it('remember an unfinished tie, and forget one that could not have happened', () => {
    const run = createTournament({ teamId: 'kites', difficulty: 'pro', seed: 5 });
    const setup = run.nextMatch()!;
    expect(setup.resume).toBeUndefined();
    const stats: MatchStats = { perfect: { home: 1, away: 0 }, saves: { home: 0, away: 1 }, topCorners: { home: 1, away: 0 }, bestSpeedKmh: { home: 91, away: 88 } };
    run.keep({ kicks: '101', stats, resumed: 2 });
    expect(run.view.resume).toEqual(setup.firstShooter === 'home' ? [2, 0] : [0, 2]);
    const back = restoreTournament(JSON.parse(JSON.stringify(run.serialize())))!;
    expect(back.view.resume).toEqual(run.view.resume);
    expect(back.nextMatch()).toEqual({ ...setup, resume: { kicks: '101', stats, resumed: 2 } });
    const save = run.serialize() as { playing: Record<string, unknown> };
    for (const playing of [undefined, null, 7, {}, { ...save.playing, round: 1 }, { ...save.playing, kicks: '1x' }, { ...save.playing, kicks: '10101010' + '1'.repeat(300) }, { ...save.playing, kicks: '101010' }]) {
      const read = restoreTournament({ ...save, playing })!;
      expect(read.view.resume, JSON.stringify(playing)).toBeNull();
      expect(read.nextMatch()!.resume).toBeUndefined();
    }
    // Numbers that make no sense count as none.
    const odd = restoreTournament({ ...save, playing: { ...save.playing, stats: { perfect: { home: -3, away: 'x' } }, resumed: 1e99 } })!.nextMatch()!.resume!;
    expect(odd.kicks).toBe('101');
    expect(odd.stats).toEqual({ perfect: { home: 0, away: 0 }, saves: { home: 0, away: 0 }, topCorners: { home: 0, away: 0 }, bestSpeedKmh: { home: 0, away: 0 } });
    expect(odd.resumed).toBe(0);
  });

  it('migrate the prototype format', () => {
    const t = begin(2);
    const old = {
      teamId: 'bruma', difficulty: 'legend', seed: 31, round: 2, status: 'playing',
      ties: json(t.view.ties).map((x) => ({ round: x.round, slot: x.slot, home: x.home, away: x.away, score: x.score, winner: x.winner, human: x.human })),
    };
    const back = restoreTournament(old)!;
    expect(back.view.round).toBe(2);
    expect(back.view.ties.map((x) => [x.home, x.away, x.score])).toEqual(t.view.ties.map((x) => [x.home, x.away, x.score]));
    // Clubs that changed their id.
    const renamed = JSON.parse(JSON.stringify(old).replaceAll('"kites"', '"harbor"').replaceAll('"vrana"', '"raven"')) as unknown;
    expect(restoreTournament(renamed)!.view).toEqual(back.view);
  });
});
