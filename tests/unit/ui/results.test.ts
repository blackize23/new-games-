import { describe, expect, it } from 'vitest';
import { nextLevel } from '../../../src/ui/screens/results';

describe('the next level', () => {
  it('is offered after an easy win or two in a row', () => {
    expect(nextLevel('rookie', 2, 1)).toBe('pro');
    expect(nextLevel('pro', 1, 2)).toBe('legend');
  });

  it('is not pushed on whoever has just made it, and ends with the last one', () => {
    expect(nextLevel('rookie', 1, 1)).toBeNull();
    expect(nextLevel('legend', 3, 5)).toBeNull();
  });
});
