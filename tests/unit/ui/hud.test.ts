import { describe, expect, it } from 'vitest';
import type { KickOutcome } from '../../../src/core/contracts';
import { HintMemory } from '../../../src/ui/hud/hints';
import { verdict } from '../../../src/ui/hud/outcome';

const outcome = (patch: Partial<KickOutcome>): KickOutcome => ({
  kind: 'goal', scored: true, at: { x: 0, y: 1 }, topCorner: false, hitPost: false, touch: null, style: 'placed', timing: 'good', speedKmh: 80, ...patch,
});
const SAVE = outcome({ kind: 'save', scored: false, touch: 'parry' });
const WIDE = outcome({ kind: 'wide', scored: false });

describe('verdict of a kick', () => {
  it('is glory when the human scores or saves, loss when it is the rival', () => {
    expect(verdict(outcome({}), { humans: ['home'] }, { shooter: 'home' })).toEqual({ word: 'goal', tone: 'glory', hero: 'home' });
    expect(verdict(outcome({}), { humans: ['home'] }, { shooter: 'away' })).toEqual({ word: 'goal', tone: 'loss', hero: 'away' });
    expect(verdict(SAVE, { humans: ['home'] }, { shooter: 'away' })).toEqual({ word: 'saved', tone: 'glory', hero: 'home' });
    expect(verdict(SAVE, { humans: ['home'] }, { shooter: 'home' })).toEqual({ word: 'saved', tone: 'loss', hero: 'away' });
  });

  it('does not celebrate a kick that nobody saved', () => {
    expect(verdict(WIDE, { humans: ['home'] }, { shooter: 'away' })).toEqual({ word: 'wide', tone: 'plain', hero: 'home' });
  });

  it('never tells two humans that one of them lost', () => {
    for (const o of [outcome({}), SAVE, WIDE]) for (const shooter of ['home', 'away'] as const) expect(verdict(o, { humans: ['home', 'away'] }, { shooter }).tone).not.toBe('loss');
  });

  it('names top corners and fingertip saves', () => {
    expect(verdict(outcome({ topCorner: true }), { humans: ['home'] }, { shooter: 'home' }).word).toBe('top_corner');
    expect(verdict({ ...SAVE, touch: 'fingertip' }, { humans: ['home'] }, { shooter: 'away' }).word).toBe('great_save');
  });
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
