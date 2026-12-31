import { describe, expect, it } from 'vitest';
import type { Unlockable } from '../../../src/core/AppApi';
import { nextPrize } from '../../../src/ui/screens/title';

const prize = (id: string, progress: number, kind: Unlockable['kind'] = 'boots'): Unlockable => ({ id, kind, value: '', name: { es: id, en: id }, goal: { es: '', en: '' }, progress });

describe('the prize shown on the title', () => {
  it('is the closest one that is still locked', () => {
    expect(nextPrize([prize('a', 0.2), prize('b', 1), prize('c', 0.8), prize('d', 0.5)])?.id).toBe('c');
  });

  it('starts with a ground, which opens with the first match', () => {
    expect(nextPrize([prize('boots', 0), prize('harbor', 0, 'stadium')])?.id).toBe('harbor');
  });

  it('is nothing when everything has been earned', () => {
    expect(nextPrize([prize('a', 1), prize('b', 1)])).toBeNull();
  });
});
