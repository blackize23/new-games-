import { describe, expect, it } from 'vitest';
import type { Unlockable } from '../../../src/core/AppApi';
import { defaultCaptain, isOpen, openOnly, readCaptain, splitCaptain } from '../../../src/core/captain';
import { createProgression } from '../../../src/tournaments';

const fresh = createProgression(null).view;
const item = (kind: Unlockable['kind']): Unlockable => fresh.unlockables.find((u) => u.kind === kind)!;
/** The same career with one item earned. */
const having = (id: string) => ({ unlockables: fresh.unlockables.map((u) => (u.id === id ? { ...u, progress: 1 } : u)) });

describe('captain', () => {
  it('starts with things that are free', () => {
    const c = defaultCaptain();
    expect(openOnly(c, fresh)).toEqual(c);
  });

  it.each([['boots', 'boots'], ['gloves', 'gloves'], ['hair', 'hairColor'], ['celebration', 'celebration'], ['ball', 'ball'], ['title', 'title']] as const)('opens %s only when earned', (kind, part) => {
    const u = item(kind);
    expect(isOpen(part, u.value, fresh)).toBe(false);
    expect(openOnly({ [part]: u.value, number: 7 }, fresh)).toEqual({ number: 7 });
    expect(openOnly({ [part]: u.value }, having(u.id))).toEqual({ [part]: u.value });
  });

  it('refuses things that do not exist and accepts free colours in any case', () => {
    expect(isOpen('ball', '#ffffff,#000000,#123456', fresh)).toBe(false);
    expect(isOpen('boots', '#123456', fresh)).toBe(false);
    expect(isOpen('boots', '#ffffff', fresh)).toBe(true);
    expect(isOpen('title', '', fresh)).toBe(true);
  });

  it('reads captains stored before balls and titles existed', () => {
    const { ball: _ball, title: _title, ...old } = defaultCaptain();
    expect(readCaptain({ ...old, name: 'Nova' })).toEqual({ ...defaultCaptain(), name: 'Nova' });
    expect(readCaptain({ ...old, ball: 4 })?.ball).toBe('');
    expect(readCaptain(null)).toBeNull();
  });

  it('separates the body from the style', () => {
    const { look, style } = splitCaptain({ ...defaultCaptain(), title: 'wall' });
    expect(style).toEqual({ celebration: 'celebrate_kneeslide', ball: '', title: 'wall' });
    expect(look).not.toHaveProperty('ball');
    expect(look.name).toBe(defaultCaptain().name);
  });
});
