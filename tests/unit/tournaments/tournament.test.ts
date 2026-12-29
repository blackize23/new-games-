import { describe, expect, it } from 'vitest';
import type { Difficulty, KickMark, MatchSetup } from '../../../src/core/contracts';
import { SIM_DT } from '../../../src/core/constants';
import { AIKeeperBrain, AIShooterBrain } from '../../../src/ai';
import { KickSim } from '../../../src/gameplay/KickSim';
import { mixSeed } from '../../../src/gameplay/rng';
import { COMPETITION, createTournament, getTeam, overall, TEAMS, type TournamentState } from '../../../src/tournaments';
import { conversion, recordTie, replay, simulateTie } from '../../../src/tournaments/simulate';
import { makeSetup } from '../gameplay/fixtures';
import { decided, finish, finishRandomly, play } from './helpers';

const START = [0, 8, 12, 14] as const;
const run = (seed: number, teamId = 'motu', difficulty: Difficulty = 'pro'): ReturnType<typeof createTournament> => createTournament({ teamId, difficulty, seed });

/**
 * Every rule of a bracket that `v` breaks. Returns names instead of asserting one by one: thousands of brackets go
 * through here and one assertion per state keeps the suite fast on a busy machine.
 */
function faults(v: TournamentState): string[] {
  const out: string[] = [];
  const must = (ok: boolean, rule: string): void => { if (!ok) out.push(rule); };
  const goals = (marks: readonly KickMark[] | undefined): number => marks?.filter((m) => m === 'goal').length ?? -1;
  must(v.ties.length === 15, 'fifteen ties');
  must(new Set(v.ties.slice(0, 8).flatMap((t) => [t.home, t.away])).size === 16, 'sixteen different clubs');
  v.ties.forEach((t, i) => {
    must(START[t.round] + t.slot === i, `tie ${i} is in its place`);
    if (t.score) {
      const [h, a] = t.score;
      must(h !== a, `tie ${i} is not a draw`);
      must(t.winner === (h > a ? t.home : t.away), `tie ${i} is won by the higher score`);
      must(Math.abs(h - a) <= 3, `tie ${i} stops when decided`);
      must(goals(t.marks?.home) === h && goals(t.marks?.away) === a, `tie ${i} marks add up to the score`);
    } else must(t.winner === null, `tie ${i} has no winner before it is played`);
    if (t.round < 3) {
      const up = v.ties[START[(t.round + 1) as 1 | 2 | 3] + (t.slot >> 1)]!;
      must((t.slot % 2 === 0 ? up.home : up.away) === t.winner, `winner of tie ${i} moves on`);
    }
    if (t.human && t.home && t.away) must(t.home === v.teamId || t.away === v.teamId, `tie ${i} is really mine`);
  });
  for (const r of [0, 1, 2, 3]) {
    const round = v.ties.filter((t) => t.round === r), mine = round.filter((t) => t.human).length;
    must(mine <= 1 && (r > v.round || mine === 1), `one tie of mine in round ${r}`);
    must(new Set(round.map((t) => t.winner !== null)).size === 1, `round ${r} is played by everybody or nobody`);
  }
  if (v.status === 'playing') {
    must(v.next !== null && v.next === v.ties.find((t) => t.round === v.round && t.human), 'next is my pending tie');
    must(v.next?.winner === null, 'next is not played yet');
    must(v.champion === null, 'no champion while playing');
  } else {
    must(v.next === null, 'nothing left to play');
    must(v.champion !== null && v.champion === v.ties[14]!.winner, 'champion won the final');
    must((v.champion === v.teamId) === (v.status === 'champion'), 'status tells who won');
  }
  return out;
}
const checkBracket = (v: TournamentState): void => { expect(faults(v)).toEqual([]); };

describe('Bracket', () => {
  it('is consistent at every step of 1000 tournaments', () => {
    const ends = { champion: 0, eliminated: 0, playing: 0 };
    for (let seed = 0; seed < 1000; seed++) {
      const t = run(seed, TEAMS[seed % 16]!.id);
      for (let i = 0; t.view.status === 'playing' && i < 5; i++) {
        checkBracket(t.view);
        t.report(play(t.nextMatch()!, { home: 0.7, away: 0.7 }, mixSeed(seed, i)));
      }
      checkBracket(t.view);
      ends[t.view.status]++;
    }
    expect(ends.playing).toBe(0);
    expect(ends.champion).toBeGreaterThan(20);
    expect(ends.eliminated).toBeGreaterThan(800);
  });

  it('is checked by rules that do catch a broken bracket', () => {
    const t = run(3);
    finish(t, 1);
    const damaged = (change: (v: TournamentState) => void): string[] => { const v = structuredClone(t.view); change(v); return faults(v); };
    expect(damaged(() => undefined)).toEqual([]);
    expect(damaged((v) => { v.ties[0]!.home = v.ties[1]!.home; })).toContain('sixteen different clubs');
    expect(damaged((v) => { v.ties[2]!.score = [3, 3]; })).toContain('tie 2 is not a draw');
    expect(damaged((v) => { const x = v.ties[4]!; x.winner = x.winner === x.home ? x.away : x.home; })).toEqual(expect.arrayContaining(['tie 4 is won by the higher score', 'winner of tie 4 moves on']));
    expect(damaged((v) => { v.ties[5]!.winner = null; })).toContain('round 0 is played by everybody or nobody');
    expect(damaged((v) => { v.champion = v.ties[0]!.home; v.status = 'champion'; })).toContain('champion won the final');
  });

  it('gives the same tournament for the same seed and another one for the next', () => {
    const a = run(5), b = run(5), c = run(6);
    finish(a, 2); finish(b, 2);
    expect(a.view).toEqual(b.view);
    expect(c.view.ties.map((t) => t.home)).not.toEqual(run(5).view.ties.map((t) => t.home));
  });

  it('keeps favourites apart until the end', () => {
    const met = [0, 0, 0, 0];
    for (let seed = 0; seed < 600; seed++) {
      const t = run(seed);
      const slot = new Map(t.view.ties.slice(0, 8).flatMap((x) => [[x.home!, x.slot * 2], [x.away!, x.slot * 2 + 1]] as const));
      const five = TEAMS.filter((x) => x.stars === 5).map((x) => slot.get(x.id)!);
      for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) for (const r of [0, 1, 2, 3] as const) if (five[i]! >> (r + 1) === five[j]! >> (r + 1)) { met[r]!++; break; }
    }
    expect(met[0]).toBe(0);
    expect(met[1]).toBeLessThan(6);
    expect(met[3]).toBeGreaterThan(met[2]!);
  });

  it('puts every club everywhere: draws do not repeat rivals', () => {
    const rivals = new Set<string>();
    for (let seed = 0; seed < 200; seed++) { const n = run(seed).view.next!; rivals.add(n.home === 'motu' ? n.away! : n.home!); }
    expect(rivals.size).toBeGreaterThanOrEqual(8);
  });
});

describe('The human run', () => {
  it('goes from the last 16 to the trophy in four wins', () => {
    const t = run(11, 'ulivo');
    const seen: MatchSetup[] = [];
    while (t.view.status === 'playing') { const m = t.nextMatch()!; seen.push(m); t.report(decided(m, true)); }
    expect(t.view.status).toBe('champion');
    expect(t.view.champion).toBe('ulivo');
    expect(t.nextMatch()).toBeNull();
    expect(seen.map((m) => m.stakes)).toEqual([...COMPETITION.stakes]);
    expect(seen[3]!.stakes).toBe(1);
    expect(seen.map((m) => m.roundLabel)).toEqual([...COMPETITION.labels]);
    expect(new Set(seen.map((m) => m.stadium)).size).toBe(3);
    expect(seen[3]!.stadium).toBe('caldera');
    expect(new Set(seen.map((m) => m.seed)).size).toBe(4);
    for (const m of seen) {
      expect(m.mode).toBe('tournament');
      expect(m.humans).toHaveLength(1);
      expect(m[m.humans[0]!].id).toBe('ulivo');
      expect(m.home.id).not.toBe(m.away.id);
    }
  });

  it('gets harder round by round and never easier', () => {
    const order: Difficulty[] = ['rookie', 'pro', 'legend'];
    for (const d of order) {
      const t = run(3, 'motu', d);
      const levels: number[] = [];
      while (t.view.status === 'playing') { const m = t.nextMatch()!; levels.push(order.indexOf(m.difficulty)); t.report(decided(m, true)); }
      expect([...levels].sort((a, b) => a - b)).toEqual(levels);
      expect(levels[3]).toBeGreaterThan(levels[0]!);
    }
  });

  it('lets the tournament go on after an elimination', () => {
    for (let wins = 0; wins < 4; wins++) {
      const t = run(21, 'cime');
      finish(t, wins);
      expect(t.view.status).toBe('eliminated');
      expect(t.view.round).toBe(wins);
      expect(t.view.champion).not.toBeNull();
      expect(t.view.champion).not.toBe('cime');
      expect(t.view.ties.filter((x) => x.human)).toHaveLength(wins + 1);
    }
  });

  it('ignores results that are not its pending tie', () => {
    const t = run(8);
    const m = t.nextMatch()!;
    const before = t.view;
    t.report(decided(makeSetup({ humans: ['home'] }), true));
    expect(t.view).toBe(before);
    const open = decided(m, true);
    t.report({ ...open, score: { ...open.score, winner: null } });
    expect(t.view).toBe(before);
    t.report(open);
    const after = t.view;
    expect(after.round).toBe(1);
    t.report(open);
    expect(t.view).toBe(after);
  });

  it('accepts a score without marks and hands out a new view only when something changed', () => {
    const t = run(8);
    const m = t.nextMatch()!;
    expect(t.view).toBe(t.view);
    const human = m.humans[0]!;
    t.report({ ...decided(m, true), score: { home: human === 'home' ? 4 : 2, away: human === 'home' ? 2 : 4, marks: { home: [], away: [] }, suddenDeath: false, winner: human } });
    expect(t.view.round).toBe(1);
    expect(t.view.ties.find((x) => x.human && x.round === 0)!.marks).toBeNull();
  });
});

describe('Ties nobody plays', () => {
  it('follow the real rules', () => {
    for (let i = 0; i < 2000; i++) {
      const r = simulateTie(TEAMS[i % 16]!, TEAMS[(i * 7 + 3) % 16]!, i, 0.5);
      const s = replay(r.kicks!, r.first)!;
      expect([s.home, s.away]).toEqual(r.score);
      expect(recordTie(s, r.first)).toEqual(r);
    }
  });

  it('agree with the real simulation of the kick', () => {
    // Average of the whole league: AI brains in KickSim against the closed formula.
    let real = 0, model = 0, n = 0;
    for (const [i, a] of TEAMS.entries()) for (const [j, b] of TEAMS.entries()) {
      if (i === j) continue;
      for (let k = 0; k < 6; k++) {
        const seed = mixSeed(77, i * 1000 + j * 10 + k);
        const sim = new KickSim({ foot: 'R', shooter: a.shooter, keeper: b.keeper, seed, humanShooter: false, humanKeeper: false, difficulty: 'pro', pressure: 0.45 });
        const shooter = new AIShooterBrain({ skill: a.shooter, tendencies: a.tendencies, difficulty: 'pro', pressure: 0.45, seed: mixSeed(seed, 1) });
        const keeper = new AIKeeperBrain({ skill: b.keeper, difficulty: 'pro', seed: mixSeed(seed, 2) });
        for (let s = 0; s < 1600 && !sim.done; s++) { shooter.update(SIM_DT, sim.snapshot, sim); keeper.update(SIM_DT, sim.observeKeeper(), sim); sim.step(SIM_DT); }
        if (sim.snapshot.outcome!.scored) real++;
        model += conversion(a, b, 0.45);
        n++;
      }
    }
    expect(Math.abs(real / n - model / n), `real ${(real / n).toFixed(3)} model ${(model / n).toFixed(3)}`).toBeLessThan(0.05);
  }, 30000);
});

describe('Balance of the league', () => {
  it('lets all sixteen clubs win, and the strong ones more often', () => {
    const N = 3200;
    const titles = new Map(TEAMS.map((t) => [t.id, 0]));
    for (let seed = 0; seed < N; seed++) {
      // Nobody watching: the human's club rotates and leaves at once, so every club pays the same.
      const t = run(seed + 5000, TEAMS[seed % 16]!.id);
      finish(t, 0);
      titles.set(t.view.champion!, titles.get(t.view.champion!)! + 1);
    }
    const share = (id: string): number => titles.get(id)! / N;
    for (const t of TEAMS) { expect(share(t.id), t.id).toBeGreaterThan(0.008); expect(share(t.id), t.id).toBeLessThan(0.2); }
    const tier = (stars: number): number => { const c = TEAMS.filter((t) => t.stars === stars); return c.reduce((s, t) => s + share(t.id), 0) / c.length; };
    expect(tier(5)).toBeGreaterThan(tier(4) * 1.25);
    expect(tier(4)).toBeGreaterThan(tier(3) * 1.25);
    // Pearson between strength and titles: clear, not a law.
    const x = TEAMS.map(overall), y = TEAMS.map((t) => share(t.id));
    const mean = (l: number[]): number => l.reduce((a, b) => a + b, 0) / l.length;
    const mx = mean(x), my = mean(y);
    const cov = x.reduce((s, v, i) => s + (v - mx) * (y[i]! - my), 0);
    const r = cov / Math.sqrt(x.reduce((s, v) => s + (v - mx) ** 2, 0) * y.reduce((s, v) => s + (v - my) ** 2, 0));
    expect(r).toBeGreaterThan(0.55);
    expect(r).toBeLessThan(0.98);
  }, 30000);

  it('never makes a single tie a formality', () => {
    for (const [a, b] of [['kites', 'baobab'], ['aurea', 'ulivo'], ['caldera', 'motu']] as const) {
      let wins = 0;
      for (let i = 0; i < 1500; i++) { const r = simulateTie(getTeam(a), getTeam(b), i, 0.5); if (r.score[0] > r.score[1]) wins++; }
      expect(wins / 1500, `${a}-${b}`).toBeGreaterThan(0.52);
      expect(wins / 1500, `${a}-${b}`).toBeLessThan(0.82);
    }
  });

  it('can be won with any club', () => {
    for (const club of TEAMS) {
      let won = false;
      for (let seed = 0; seed < 200 && !won; seed++) { const t = run(seed, club.id); finishRandomly(t, seed); won = t.view.status === 'champion'; }
      expect(won, club.id).toBe(true);
    }
  });
});
