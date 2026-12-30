import { describe, expect, it } from 'vitest';
import type { CharacterLook, KitSpec } from '../../../src/core/contracts';
import { BRAND } from '../../../src/core/constants';
import { awayKit, getTeam, isClub, kitDistance, overall, resolveKits, TEAMS } from '../../../src/tournaments';
import { colorDistance, hueGap, mix, toHex, toLab } from '../../../src/tournaments/color';
import { CLASH, KEEPER_CLASH, KEEPER_KITS } from '../../../src/tournaments/kits';

const HEX = /^#[0-9A-F]{6}$/i;
const unique = (list: readonly unknown[]): number => new Set(list).size;
const pairs = TEAMS.flatMap((a) => TEAMS.filter((b) => b !== a).map((b) => [a, b] as const));
const squad = (id: string): CharacterLook[] => [...getTeam(id).players.kickers, getTeam(id).players.keeper];

describe('The sixteen clubs', () => {
  it('are sixteen, complete and all different', () => {
    expect(TEAMS).toHaveLength(16);
    for (const key of ['id', 'name', 'short', 'city'] as const) expect(unique(TEAMS.map((t) => t[key])), key).toBe(16);
    expect(unique(TEAMS.map((t) => t.motto.es))).toBe(16);
    expect(unique(TEAMS.map((t) => t.motto.en))).toBe(16);
    for (const t of TEAMS) {
      expect(t.short).toMatch(/^[A-Z]{3}$/);
      expect(t.name.length).toBeLessThanOrEqual(16);
      for (const c of Object.values(t.colors)) expect(c).toMatch(HEX);
    }
  });

  it('resolve unknown ids to a playable club', () => {
    expect(getTeam('nobody')).toBe(TEAMS[0]);
    expect(isClub('nobody')).toBe(false);
    expect(isClub('toString')).toBe(false);
    expect(awayKit('toString')).toBeNull();
  });

  it('show stars that match their attributes', () => {
    for (const t of TEAMS) {
      const o = overall(t);
      const stars = o >= 78 ? 5 : o >= 70 ? 4 : 3;
      expect(t.stars, `${t.id} ${o.toFixed(1)}`).toBe(stars);
    }
    for (const s of [3, 4, 5]) expect(TEAMS.filter((t) => t.stars === s).length).toBeGreaterThanOrEqual(3);
  });

  it('all have something to fear and something to exploit', () => {
    for (const t of TEAMS) {
      const all = [...Object.values(t.shooter), ...Object.values(t.keeper)] as number[];
      expect(Math.max(...all), t.id).toBeGreaterThanOrEqual(88);
      expect(Math.min(...all), t.id).toBeLessThanOrEqual(60);
      for (const v of all) { expect(v).toBeGreaterThanOrEqual(35); expect(v).toBeLessThanOrEqual(99); }
    }
  });

  it('kick differently: no two clubs share habits', () => {
    for (const t of TEAMS) {
      const h = t.tendencies;
      expect(h.left + h.center + h.right, t.id).toBeCloseTo(1, 5);
      for (const v of Object.values(h)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    }
    for (const [a, b] of pairs) {
      const gap = (Object.keys(a.tendencies) as (keyof typeof a.tendencies)[]).reduce((s, k) => s + Math.abs(a.tendencies[k] - b.tendencies[k]), 0);
      expect(gap, `${a.id}-${b.id}`).toBeGreaterThan(0.2);
    }
  });
});

describe('The cast', () => {
  it('fields five kickers and a keeper with unique names and valid looks', () => {
    const all = TEAMS.flatMap((t) => squad(t.id));
    expect(all).toHaveLength(96);
    expect(unique(all.map((p) => p.name))).toBe(96);
    for (const p of all) {
      expect(p.name.length, p.name).toBeLessThanOrEqual(12);
      expect(p.skin).toBeGreaterThanOrEqual(0); expect(p.skin).toBeLessThanOrEqual(7);
      expect(p.face).toBeGreaterThanOrEqual(0); expect(p.face).toBeLessThanOrEqual(4);
      expect(p.height).toBeGreaterThanOrEqual(0.95); expect(p.height).toBeLessThanOrEqual(1.05);
      for (const c of [p.hairColor, p.boots, p.gloves]) expect(c, p.name).toMatch(HEX);
    }
  });

  it('gives every club one captain first, one keeper with number 1, unique numbers and at least one left foot', () => {
    for (const t of TEAMS) {
      const { kickers, keeper } = t.players;
      expect(kickers).toHaveLength(5);
      expect(kickers.map((p) => p.accessories.includes('captain'))).toEqual([true, false, false, false, false]);
      expect(kickers.every((p) => p.role === 'kicker' && p.kit === t.kit)).toBe(true);
      expect(keeper.role).toBe('keeper');
      expect(keeper.number).toBe(1);
      expect(keeper.kit).toBe(t.keeperKit);
      expect(unique(squad(t.id).map((p) => p.number)), t.id).toBe(6);
      expect(kickers.some((p) => p.foot === 'L'), t.id).toBe(true);
      expect(kickers.some((p) => p.foot === 'R'), t.id).toBe(true);
    }
  });

  it('is varied inside each club: no two teammates look alike', () => {
    for (const t of TEAMS) {
      const five = t.players.kickers;
      expect(unique(five.map((p) => p.hair)), t.id).toBe(5);
      expect(unique(five.map((p) => p.skin)), t.id).toBeGreaterThanOrEqual(3);
      expect(unique(five.map((p) => p.face)), t.id).toBeGreaterThanOrEqual(4);
      expect(unique(five.map((p) => p.build)), t.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('has sixteen captains nobody confuses', () => {
    const captains = TEAMS.map((t) => t.players.kickers[0]!);
    expect(unique(captains.map((c) => `${c.hair} ${c.hairColor}`))).toBe(16);
  });

  it('keeps lime for the player: no club wears the colour of the brand', () => {
    for (const t of TEAMS) for (const c of [...Object.values(t.colors), ...squad(t.id).flatMap((p) => [p.boots, p.gloves, p.kit.primary])]) expect(colorDistance(c, BRAND.lime), `${t.id} ${c}`).toBeGreaterThan(9);
  });
});

describe('Kits', () => {
  it('never lets two home shirts be confused', () => {
    for (const [a, b] of pairs) expect(kitDistance(a.kit, b.kit), `${a.id}-${b.id}`).toBeGreaterThan(16);
    expect(unique(TEAMS.map((t) => t.kit.pattern))).toBeGreaterThanOrEqual(9);
  });

  it('separates both teams and both keepers in all 240 possible matches', () => {
    let changes = 0;
    for (const [a, b] of pairs) {
      const [home, away] = resolveKits(a, b);
      expect(home.kit).toBe(a.kit);
      if (away.kit !== b.kit) changes++;
      const name = `${a.id}-${b.id}`;
      expect(kitDistance(home.kit, away.kit), name).toBeGreaterThanOrEqual(CLASH);
      for (const t of [home, away]) for (const other of [home, away]) expect(kitDistance(t.keeperKit, other.kit), `${name} keeper of ${t.id}`).toBeGreaterThanOrEqual(KEEPER_CLASH);
      expect(kitDistance(home.keeperKit, away.keeperKit), name).toBeGreaterThan(8);
      // The shot shows one shooter and the other keeper: nobody may call both "the pink one".
      for (const [k, o] of [[home, away], [away, home]] as const) expect(hueGap(k.keeperKit.primary, o.kit.primary), `${name} keeper of ${k.id}`).toBeGreaterThan(35);
      expect(away.players.kickers.every((p) => p.kit === away.kit)).toBe(true);
      expect(away.players.keeper.kit).toBe(away.keeperKit);
    }
    // Home shirts are the identity: most matches are played in them.
    expect(changes / pairs.length).toBeLessThan(0.3);
  });

  it('is stable when it is applied twice', () => {
    for (const [a, b] of pairs) {
      const [h1, a1] = resolveKits(a, b);
      const [h2, a2] = resolveKits(h1, a1);
      expect([h2.kit, a2.kit, h2.keeperKit, a2.keeperKit]).toEqual([h1.kit, a1.kit, h1.keeperKit, a1.keeperKit]);
    }
  });

  it('dresses both sides when a club meets itself', () => {
    for (const t of TEAMS) {
      const [home, away] = resolveKits(t, t);
      expect(kitDistance(home.kit, away.kit), t.id).toBeGreaterThanOrEqual(CLASH);
    }
  });

  it('never touches the shared clubs', () => {
    const before = JSON.stringify(TEAMS);
    for (const [a, b] of pairs) resolveKits(a, b);
    expect(JSON.stringify(TEAMS)).toBe(before);
  });

  it('never lets a player vanish on the turf', () => {
    for (const grass of ['#2FA84F', '#1F8741']) {
      const turf: KitSpec = { pattern: 'solid', primary: grass, secondary: grass, accent: grass, shorts: grass, socks: grass, number: grass };
      for (const t of TEAMS) for (const k of [t.kit, awayKit(t.id)!, t.keeperKit]) expect(kitDistance(k, turf), t.id).toBeGreaterThan(18);
    }
  });

  it('keeps keeper colours away from every shirt of the league', () => {
    const shirts: KitSpec[] = TEAMS.flatMap((t) => [t.kit, awayKit(t.id)!]);
    // `ember` is the exception on purpose: it is only worn where it is clear, which the test of the 240 matches proves.
    for (const [name, k] of Object.entries(KEEPER_KITS).filter(([id]) => id !== 'ember')) for (const s of shirts) expect(kitDistance(k, s), name).toBeGreaterThan(20);
  });
});

describe('Colour maths', () => {
  it('round-trips through OKLab', () => { for (const c of ['#000000', '#ffffff', '#e5361b', '#12bfb0', '#47207f']) expect(toHex(toLab(c))).toBe(c); });
  it('measures zero for the same colour and 100 from black to white', () => {
    expect(colorDistance('#123456', '#123456')).toBe(0);
    expect(colorDistance('#000000', '#ffffff')).toBeCloseTo(100, 0);
  });
  it('blends from one end to the other', () => {
    expect(mix('#ff0000', '#0000ff', 0)).toBe('#ff0000');
    expect(mix('#ff0000', '#0000ff', 1)).toBe('#0000ff');
  });
  it('sees confusable kits as close whatever their pattern', () => {
    const stripes: KitSpec = { pattern: 'stripes', primary: '#C8102E', secondary: '#FFFFFF', accent: '#111111', shorts: '#FFFFFF', socks: '#FFFFFF', number: '#111111' };
    expect(kitDistance(stripes, { ...stripes, pattern: 'hoops', primary: '#FFFFFF', secondary: '#C8102E' })).toBeLessThan(1);
    expect(kitDistance(stripes, { ...stripes, primary: '#1463E0' })).toBeGreaterThan(12);
  });
});
