import { describe, expect, it } from 'vitest';
import type { KickOutcome, KickSetup, Side } from '../../../src/core/contracts';
import { HintMemory } from '../../../src/ui/hud/hints';
import { firstMark, stake, verdict } from '../../../src/ui/hud/outcome';
import { tagSpot } from '../../../src/ui/hud/place';
import { WORDS } from '../../../src/ui/i18n';

const outcome = (patch: Partial<KickOutcome>): KickOutcome => ({
  kind: 'goal', scored: true, at: { x: 0, y: 1 }, topCorner: false, hitPost: false, touch: null, style: 'placed', timing: 'good', speedKmh: 80, ...patch,
});
const save = (touch: KickOutcome['touch'], patch: Partial<KickOutcome> = {}): KickOutcome => outcome({ kind: 'save', scored: false, touch, ...patch });

/** The nine ways a kick can end: words in both languages, and whose name goes with them. */
const NINE: readonly { what: string; o: KickOutcome; en: string; es: string; by: 'shooter' | 'keeper' }[] = [
  { what: 'goal', o: outcome({}), en: 'Goal', es: 'Gol', by: 'shooter' },
  { what: 'goal in off the post', o: outcome({ hitPost: true }), en: 'Goal', es: 'Gol', by: 'shooter' },
  { what: 'top corner', o: outcome({ topCorner: true }), en: 'Top corner', es: 'Por la escuadra', by: 'shooter' },
  { what: 'catch', o: save('catch'), en: 'Saved', es: 'Parada', by: 'keeper' },
  { what: 'parry onto the post', o: save('parry', { hitPost: true }), en: 'Saved', es: 'Parada', by: 'keeper' },
  { what: 'fingertips', o: save('fingertip'), en: 'What a save', es: 'Paradón', by: 'keeper' },
  { what: 'post', o: outcome({ kind: 'post', scored: false, hitPost: true }), en: 'Off the post', es: 'Al palo', by: 'shooter' },
  { what: 'wide', o: outcome({ kind: 'wide', scored: false }), en: 'Wide', es: 'Fuera', by: 'shooter' },
  { what: 'over the bar', o: outcome({ kind: 'over', scored: false }), en: 'Over the bar', es: 'Por encima', by: 'shooter' },
];
const rival = (s: Side): Side => (s === 'home' ? 'away' : 'home');

describe('verdict of a kick', () => {
  for (const { what, o, en, es, by } of NINE) {
    it(`${what}: signed by the ${by}, whoever plays`, () => {
      for (const humans of [['home'], ['away'], ['home', 'away'], []] as Side[][]) for (const shooter of ['home', 'away'] as const) {
        const v = verdict(o, { humans }, { shooter });
        expect(v.by).toBe(by === 'shooter' ? shooter : rival(shooter));
        expect(WORDS[v.word]).toEqual([en, es]);
      }
    });

    it(`${what}: glory, neutral or loss for the person who plays`, () => {
      const saved = o.kind === 'save';
      // Taking the kick: only a goal is good.
      expect(verdict(o, { humans: ['home'] }, { shooter: 'home' }).tone).toBe(o.scored ? 'glory' : 'loss');
      // In goal: a save is his; a kick that nobody stopped is a relief, not a feat.
      expect(verdict(o, { humans: ['home'] }, { shooter: 'away' }).tone).toBe(o.scored ? 'loss' : saved ? 'glory' : 'plain');
      // Two people, or none: nobody at the screen is told that he lost.
      for (const humans of [['home', 'away'], []] as Side[][]) expect(verdict(o, { humans }, { shooter: 'away' }).tone).toBe(o.scored || saved ? 'glory' : 'plain');
    });
  }
});

/** Storage that lives in memory. */
const shelf = (start: Record<string, string> = {}): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> => {
  const data = new Map(Object.entries(start));
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); }, removeItem: (k) => { data.delete(k); } };
};

describe('first-time hints', () => {
  it('retires a hint once the player has done it a few times, also after a reload', () => {
    const store = shelf();
    const memory = new HintMemory(store);
    expect(memory.needs('hold')).toBe(true);
    for (let i = 0; i < 5; i++) memory.learn('hold');
    expect(memory.needs('hold')).toBe(false);
    expect(memory.needs('dive')).toBe(true);
    expect(new HintMemory(store).needs('hold')).toBe(false);
    memory.forget();
    expect(new HintMemory(store).needs('hold')).toBe(true);
  });

  it('survives damaged or blocked storage', () => {
    expect(new HintMemory(shelf({ '11m.hints': '{broken' })).needs('hold')).toBe(true);
    const blocked = new HintMemory({ getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } });
    expect(() => { blocked.learn('hold'); blocked.forget(); }).not.toThrow();
  });
});

describe('what is at stake', () => {
  const line = (matchPoint: KickSetup['matchPoint'], shooter: Side, humans: Side[]): string | null => stake({ matchPoint, shooter }, { humans })?.line ?? null;

  it('says nothing about a kick that ends nothing', () => {
    for (const humans of [['home'], ['home', 'away'], []] as Side[][]) expect(line(null, 'home', humans)).toBeNull();
  });

  it('is told from the side of the person who plays', () => {
    expect(line('score-wins', 'home', ['home'])).toBe('score_wins');
    expect(line('miss-loses', 'home', ['home'])).toBe('miss_loses');
    expect(line('score-wins', 'away', ['home'])).toBe('concede_loses');
    expect(line('miss-loses', 'away', ['home'])).toBe('save_wins');
    expect(line('both', 'away', ['home'])).toBe('both_decides');
  });

  it('names the club that would win when two people share the screen', () => {
    expect(stake({ matchPoint: 'score-wins', shooter: 'away' }, { humans: ['home', 'away'] })).toEqual({ line: 'club_scores', club: 'away' });
    expect(stake({ matchPoint: 'miss-loses', shooter: 'away' }, { humans: ['home', 'away'] })).toEqual({ line: 'club_misses', club: 'home' });
  });
});

describe('the timing word', () => {
  /** Every shape of screen: size, pixels per metre at the goal, height of the crossbar and bottom of the score bug. */
  const SCREENS = [
    { name: '1280x720', width: 1280, metre: 86, bar: 226, top: 72 }, { name: '844x390', width: 844, metre: 47, bar: 128, top: 44 },
    { name: '390x844', width: 390, metre: 47, bar: 272, top: 70 }, { name: '360x640', width: 360, metre: 43, bar: 205, top: 64 },
  ];

  it('stays over the crossbar, clear of the dial and whole on every screen, wherever the aim is', () => {
    for (const s of SCREENS) for (const x of [-4.2, -3.5, 0, 2, 3.6, 4.2]) for (const y of [0.2, 1.2, 2.4]) {
      const tag = { w: s.width < 500 ? 230 : 180, h: 44 };
      const dial = { x: s.width / 2 + x * s.metre, y: s.bar + (2.44 - y) * s.metre };
      const at = tagSpot({ dial, bar: s.bar, metre: s.metre, tag, width: s.width, top: s.top });
      const where = `${s.name} aim ${x},${y}`;
      expect(at.x, where).toBeGreaterThanOrEqual(0);
      expect(at.x + tag.w, where).toBeLessThanOrEqual(s.width);
      expect(at.y, where).toBeGreaterThanOrEqual(s.top);
      expect(at.y + tag.h, where).toBeLessThanOrEqual(s.bar);
    }
  });

  it('stands beside a dial that leaves no room under the score, as in a duel', () => {
    const at = tagSpot({ dial: { x: 422, y: 100 }, bar: 128, metre: 47, tag: { w: 160, h: 32 }, width: 844, top: 44 });
    expect(at.x).toBeGreaterThan(422 + 58);
    expect(at.y).toBeGreaterThanOrEqual(44);
  });
});

describe('the row of kicks', () => {
  const five = ['goal', 'goal', 'goal', 'miss', 'goal'] as const;
  it('stays put while the kick that opens sudden death is being shown', () => {
    expect(firstMark([...five, null], true)).toBe(0);
  });
  it('makes room when the next kick is set up', () => {
    expect(firstMark([...five, null], false)).toBe(1);
    expect(firstMark([...five, 'goal', 'miss', null], false)).toBe(3);
  });
  it('never moves inside the first five kicks', () => {
    for (const decided of [true, false]) for (let taken = 0; taken <= 5; taken++) expect(firstMark(Array.from({ length: 5 }, (_, i) => (i < taken ? 'goal' : null)), decided)).toBe(0);
  });
});
