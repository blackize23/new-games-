import { describe, expect, it } from 'vitest';
import type { ScreenId } from '../../../src/core/contracts';
import { backTarget, canGo, PARENT, TRANSITIONS } from '../../../src/core/navigation';

const screens = Object.keys(TRANSITIONS) as ScreenId[];

describe('navigation', () => {
  it('reaches every screen from the splash', () => {
    const seen = new Set<ScreenId>(['splash']);
    for (const s of seen) for (const n of TRANSITIONS[s]) seen.add(n);
    expect([...seen].sort()).toEqual([...screens].sort());
  });

  it('never traps the player: back is always a legal move', () => {
    for (const s of screens) for (const from of [null, ...screens]) {
      const to = backTarget(s, from);
      if (to !== s) expect(canGo(s, to), `${s} → ${to}`).toBe(true);
    }
    for (const s of screens) if (s !== 'title') expect(canGo(s, PARENT[s])).toBe(true);
  });

  it('returns to a paused match from the settings', () => {
    expect(backTarget('settings', 'match')).toBe('match');
    expect(backTarget('settings', 'title')).toBe('title');
    expect(backTarget('customize', 'teamselect')).toBe('teamselect');
    expect(backTarget('tournament', 'results')).toBe('title');
  });
});
