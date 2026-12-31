import { describe, expect, it } from 'vitest';
import { createTranslate, WORDS, type Key } from '../../../src/ui/i18n';

const keys = Object.keys(WORDS) as Key[];
const slots = (text: string): string[] => (text.match(/\{\w+\}/g) ?? []).sort();
/** Words that are the same in both languages on purpose: names, units and shared sports terms. */
const SHARED = new Set<Key>([
  'vs', 'studio', 'rival', 'pro', 'caldera', 'harbor', 'rooftop', 'st_panenka', 'kmh', 'round_3', 'hair_afro', 'q_auto', 'q_ultra', 'cr_type_line', 'cr_open_line', 'cr_team',
]);

describe('dictionary', () => {
  it('has every text in both languages, none of them empty', () => {
    for (const k of keys) { expect(WORDS[k], k).toHaveLength(2); for (const text of WORDS[k]) expect(text.trim(), k).not.toBe(''); }
  });

  it('uses the same variables in both languages', () => {
    for (const k of keys) expect(slots(WORDS[k][1]), k).toEqual(slots(WORDS[k][0]));
  });

  it('leaves nothing in English inside the Spanish text', () => {
    expect(keys.filter((k) => WORDS[k].every((text) => text === WORDS[k][0]) && !SHARED.has(k))).toEqual([]);
  });

  it('keeps first-time hints within six words', () => {
    for (const k of keys.filter((x) => x.startsWith('hint_'))) for (const text of WORDS[k]) expect(text.split(/\s+/).length, text).toBeLessThanOrEqual(6);
  });

  it('follows the language live and fills variables', () => {
    let lang: 'en' | 'es' = 'en';
    const t = createTranslate(() => lang);
    expect(t('club_scores', { club: 'Neon Hoshi' })).toBe('If it goes in, Neon Hoshi win');
    lang = 'es';
    expect(t('club_scores', { club: 'Neon Hoshi' })).toContain('Neon Hoshi');
    expect(t('back')).toBe(WORDS.back[1]);
  });
});
