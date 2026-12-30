import { describe, expect, it } from 'vitest';
import type { CareerView, Progression } from '../../../src/core/AppApi';
import type { MatchResult, Side } from '../../../src/core/contracts';
import { mixSeed, Rng } from '../../../src/gameplay/rng';
import { captainChoices, CAPTAIN_OPTIONS, createProgression, DEFAULT_CAPTAIN, getTeam, parseCaptain, TEAMS } from '../../../src/tournaments';
import { UNLOCKABLES } from '../../../src/tournaments/unlockables';
import { makeSetup } from '../gameplay/fixtures';
import { decided, play } from './helpers';

const json = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const match = (rival = 'motu', mine = 'cime'): ReturnType<typeof makeSetup> => makeSetup({ home: getTeam(mine), away: getTeam(rival), humans: ['home'] });
const side = (home: number): Record<Side, number> => ({ home, away: 0 });
const item = (v: CareerView, id: string): CareerView['unlockables'][number] => v.unlockables.find((u) => u.id === id)!;

/** An average player: 72 % at the spot, rivals 60 %, stats like the ones measured with the modelled human. */
function average(i: number): MatchResult {
  const rng = new Rng(mixSeed(99, i));
  const setup = match(TEAMS[(i * 5 + 1) % 16]!.id, TEAMS[Math.floor(i / 6) % 4]!.id);
  const r = play(setup, { home: 0.72, away: 0.6 }, mixSeed(7, i));
  const kicks = r.score.marks.home.filter(Boolean).length;
  let perfect = 0, saves = 0, top = 0;
  for (let k = 0; k < kicks; k++) { if (rng.chance(0.6)) perfect++; if (rng.chance(0.08)) top++; }
  for (const m of r.score.marks.away) if (m === 'miss' && rng.chance(0.85)) saves++;
  return { ...r, stats: { perfect: side(perfect), saves: side(saves), topCorners: side(top), bestSpeedKmh: side(82 + Math.floor(rng.next() * 12)) } };
}

describe('Career', () => {
  it('adds up what happened', () => {
    const c = createProgression(null);
    c.recordMatch(decided(match(), true, { saves: side(2), perfect: side(3), topCorners: side(1), bestSpeedKmh: side(88.4) }), 'home', null);
    c.recordMatch(decided(match(), true), 'home', null);
    c.recordMatch(decided(match(), false), 'home', null);
    expect(c.view).toMatchObject({ matches: 3, wins: 2, goals: 6, saves: 2, perfects: 3, topCorners: 1, streak: 0, bestStreak: 2, bestSpeedKmh: 88, titles: 0 });
    c.recordTraining(640); c.recordTraining(120);
    expect(c.view.bestTraining).toBe(640);
  });

  it('counts for the side of the human', () => {
    const c = createProgression(null);
    const setup = { ...match(), humans: ['away' as const] };
    c.recordMatch(decided(setup, true, { saves: { home: 0, away: 4 } }), 'away', null);
    expect(c.view).toMatchObject({ wins: 1, goals: 3, saves: 4 });
  });

  it('tells once what each match unlocked', () => {
    const c = createProgression(null);
    const first = c.recordMatch(decided(match('kites'), true), 'home', null).map((u) => u.id);
    expect(first).toEqual(expect.arrayContaining(['celebration-plane', 'stadium-harbor', 'celebration-shush', 'boots-ice', 'gloves-night']));
    const again = c.recordMatch(decided(match('kites'), true), 'home', null).map((u) => u.id);
    expect(again.filter((id) => first.includes(id))).toEqual([]);
    expect(again).toContain('stadium-rooftop');
    expect(item(c.view, 'boots-ice').progress).toBe(1);
  });

  it('gives gold for titles, and the rarest ball only on Legend', () => {
    const c = createProgression(null);
    // The final of a Pro cup is played against a Legend rival: it is still a Pro cup.
    const got = c.recordMatch(decided({ ...match(), difficulty: 'legend' }, true), 'home', 'pro').map((u) => u.id);
    expect(got).toEqual(expect.arrayContaining(['boots-gold', 'title-champion']));
    expect(got).not.toContain('ball-gold');
    expect(c.recordMatch(decided({ ...match(), difficulty: 'legend' }, true), 'home', 'legend').map((u) => u.id)).toContain('ball-gold');
    expect(c.view.titles).toBe(2);
  });

  it('shows honest progress: never complete before it is', () => {
    const c = createProgression(null);
    for (const u of c.view.unlockables) expect(u.progress, u.id).toBe(0);
    c.recordMatch(decided(match(), false, { saves: side(2) }), 'home', null);
    expect(item(c.view, 'gloves-mint').progress).toBeCloseTo(0.4);
    for (const u of c.view.unlockables) { expect(u.progress).toBeGreaterThanOrEqual(0); expect(u.progress).toBeLessThanOrEqual(1); }
    c.recordTraining(799.9);
    expect(item(c.view, 'ball-ice').progress).toBeLessThan(1);
  });

  it('is never a grind for an average player', () => {
    for (let career = 0; career < 20; career++) {
      const c = createProgression(null);
      const at: number[] = [];
      for (let i = 0; i < 45; i++) {
        for (let n = c.recordMatch(average(career * 100 + i), 'home', i % 15 === 14 ? 'pro' : null).length; n > 0; n--) at.push(i + 1);
        if (i % 6 === 5) for (let n = c.recordTraining(500 + i * 30).length; n > 0; n--) at.push(i + 1);
      }
      expect(at[0]).toBe(1);
      expect(at.filter((m) => m <= 5).length, 'first session').toBeGreaterThanOrEqual(5);
      expect(at.length / UNLOCKABLES.length, 'after 45 matches').toBeGreaterThan(0.75);
      for (let m = 0; m < 12; m += 4) expect(at.some((x) => x > m && x <= m + 4), `something in matches ${m + 1}-${m + 4}`).toBe(true);
    }
  });
});

describe('Catalogue', () => {
  it('covers every kind with clear goals in both languages', () => {
    expect(new Set(UNLOCKABLES.map((u) => u.id)).size).toBe(UNLOCKABLES.length);
    expect(new Set(UNLOCKABLES.map((u) => u.kind))).toEqual(new Set(['boots', 'gloves', 'hair', 'celebration', 'ball', 'stadium', 'title']));
    for (const u of UNLOCKABLES) {
      for (const t of [u.name.es, u.name.en, u.goal.es, u.goal.en]) { expect(t.length, u.id).toBeGreaterThan(2); expect(t.length, u.id).toBeLessThanOrEqual(38); }
      expect(u.goal.es).not.toBe(u.goal.en);
      if (u.kind === 'boots' || u.kind === 'gloves' || u.kind === 'hair') expect(u.value).toMatch(/^#[0-9A-F]{6}$/);
      if (u.kind === 'ball') expect(u.value).toMatch(/^#[0-9A-F]{6},#[0-9A-F]{6},#[0-9A-F]{6}$/);
      if (u.kind === 'celebration') expect(u.value).toMatch(/^celebrate_/);
      if (u.kind === 'stadium') expect(['harbor', 'rooftop']).toContain(u.value);
    }
  });
});

describe('Career saves', () => {
  const veteran = (): Progression => { const c = createProgression(null); for (let i = 0; i < 12; i++) c.recordMatch(average(i), 'home', i === 9 ? 'pro' : null); c.recordTraining(900); return c; };

  it('survive a round trip', () => {
    const c = veteran();
    const back = createProgression(json(c.serialize()));
    expect(back.view).toEqual(c.view);
    expect(back.serialize()).toEqual(c.serialize());
  });

  it('read the first format', () => {
    const v = createProgression({ matches: 9, wins: 6, goals: 25, saves: 11, perfects: 14, topCorners: 3, titles: 1, streak: 2, bestStreak: 4, bestSpeedKmh: 92, bestTraining: 850 }).view;
    expect(v).toMatchObject({ matches: 9, wins: 6, titles: 1, bestTraining: 850 });
    expect(item(v, 'boots-gold').progress).toBe(1);
  });

  it('recover from anything', () => {
    const fresh = createProgression(null).view;
    for (const bad of [undefined, 4, 'x', [], [1, 2], { schema: 99, stats: { wins: 50, matches: 60 } }, { stats: null }, { schema: 2, stats: 'x', wonWith: 3, beaten: {}, unlocked: 'all' }]) expect(createProgression(bad).view).toEqual(fresh);
    const v = createProgression({ schema: 2, stats: { matches: 4, wins: 400, goals: -3, saves: NaN, titles: 9, streak: 8, bestStreak: 1e12, bestSpeedKmh: '90' }, beaten: ['motu', 'motu', 'atlantis', 7], unlocked: ['boots-gold', 'boots-gold', 'ferrari', null] }).view;
    expect(v).toMatchObject({ matches: 4, wins: 4, goals: 0, saves: 0, titles: 4, streak: 0, bestStreak: 0, bestSpeedKmh: 0 });
    expect(item(v, 'hair-mint').progress).toBeCloseTo(0.2);
    expect(item(v, 'boots-gold').progress).toBe(1);
  });

  it('keep what was earned even if the counters are lost', () => {
    const save = json(veteran().serialize()) as { stats: unknown; unlocked: string[] };
    const back = createProgression({ ...save, stats: null });
    for (const id of save.unlocked) expect(item(back.view, id).progress, id).toBe(1);
  });
});

describe('The captain', () => {
  it('is valid by default and stable when read again', () => {
    expect(parseCaptain(DEFAULT_CAPTAIN)).toEqual(DEFAULT_CAPTAIN);
    expect(parseCaptain(json(DEFAULT_CAPTAIN))).toEqual(DEFAULT_CAPTAIN);
    for (const bad of [null, undefined, 3, 'x', []]) expect(parseCaptain(bad)).toBeNull();
  });

  it('keeps the good fields and replaces the broken ones', () => {
    const c = parseCaptain({ name: '  Ñandú   Ødegård-3 ', number: 100, skin: 7, hair: 'helmet', hairColor: 'red', face: 2.5, height: 3, boots: '#00ff00', accessories: ['captain', 'crown', 'headband'], celebration: 'k_idle', kit: { evil: true } })!;
    expect(c).toMatchObject({ name: 'Ñandú Ødegår', number: DEFAULT_CAPTAIN.number, skin: 7, hair: DEFAULT_CAPTAIN.hair, hairColor: DEFAULT_CAPTAIN.hairColor, face: DEFAULT_CAPTAIN.face, height: DEFAULT_CAPTAIN.height, boots: '#00ff00', accessories: ['captain', 'headband'], celebration: DEFAULT_CAPTAIN.celebration });
    expect(Object.keys(c).sort()).toEqual(Object.keys(DEFAULT_CAPTAIN).sort());
    expect(parseCaptain({ name: '<b>!!</b>' })!.name).toBe('bb');
    expect(parseCaptain({ name: '   ' })!.name).toBe(DEFAULT_CAPTAIN.name);
    expect(parseCaptain({ accessories: [] })!.accessories).toEqual([]);
  });

  it('lists free values first and explains what is locked', () => {
    const fresh = createProgression(null);
    const boots = captainChoices('boots', fresh.view);
    expect(boots.slice(0, CAPTAIN_OPTIONS.boots.length).every((b) => b.lock === null)).toBe(true);
    expect(boots.filter((b) => b.lock).map((b) => b.lock!.goal.en)).toContain('Win a tournament');
    fresh.recordMatch(decided(match(), true), 'home', 'pro');
    const after = captainChoices('boots', fresh.view);
    expect(after.find((b) => b.value === '#F4C430')!.lock).toBeNull();
    expect(new Set(after.map((b) => b.value)).size).toBe(after.length);
    expect(captainChoices('hairColor', fresh.view).length).toBeGreaterThan(CAPTAIN_OPTIONS.hairColors.length);
    expect(captainChoices('celebration', fresh.view)[0]!.value).toBe('celebrate_kneeslide');
  });
});
