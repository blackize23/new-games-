import { describe, expect, it } from 'vitest';
import { createTranslate, DICTIONARY, type Key } from '../../../src/ui/i18n';

const keys = Object.keys(DICTIONARY.en) as Key[];
const slots = (text: string): string[] => (text.match(/\{\w+\}/g) ?? []).sort();
/** Words that are the same in both languages on purpose: names, units and shared sports terms. */
const SHARED = new Set<Key>([
  'vs', 'studio', 'rival', 'pro', 'caldera', 'harbor', 'rooftop', 'st_panenka', 'kmh', 'round_3', 'hair_afro', 'q_auto', 'q_ultra', 'cr_type_line', 'cr_open_line', 'cr_team',
]);

describe('dictionary', () => {
  it('has the same keys in both languages, none of them empty', () => {
    expect(Object.keys(DICTIONARY.es).sort()).toEqual([...keys].sort());
    for (const lang of ['en', 'es'] as const) for (const k of keys) expect(DICTIONARY[lang][k].trim(), `${lang}.${k}`).not.toBe('');
  });

  it('uses the same variables in both languages', () => {
    for (const k of keys) expect(slots(DICTIONARY.es[k]), k).toEqual(slots(DICTIONARY.en[k]));
  });

  it('leaves nothing in English inside the Spanish text', () => {
    expect(keys.filter((k) => DICTIONARY.en[k] === DICTIONARY.es[k] && !SHARED.has(k))).toEqual([]);
  });

  it('keeps first-time hints within six words', () => {
    for (const lang of ['en', 'es'] as const) {
      for (const k of keys.filter((x) => x.startsWith('hint_'))) expect(DICTIONARY[lang][k].split(/\s+/).length, `${lang}.${k}`).toBeLessThanOrEqual(6);
    }
  });

  it('follows the language live and fills variables', () => {
    let lang: 'en' | 'es' = 'en';
    const t = createTranslate(() => lang);
    expect(t('ctx_cup_next', { rival: 'Neon Hoshi' })).toBe('Next up: Neon Hoshi');
    lang = 'es';
    expect(t('ctx_cup_next', { rival: 'Neon Hoshi' })).toContain('Neon Hoshi');
    expect(t('back')).toBe(DICTIONARY.es.back);
  });
});
