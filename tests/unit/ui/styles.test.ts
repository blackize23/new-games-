import { describe, expect, it } from 'vitest';

const SHEETS = import.meta.glob<string>('../../../src/**/*.css', { query: '?raw', import: 'default', eager: true });
const LONE = ['translate', 'rotate', 'scale'];

describe('style sheets', () => {
  it('never set transform together with translate, rotate or scale: the minifier of the production build drops the second', () => {
    const mixed: string[] = [];
    for (const [file, css] of Object.entries(SHEETS)) {
      for (const [, selector, block] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{([^{}]+)\}/g)) {
        const names = [...block!.matchAll(/(?:^|;)\s*([a-z-]+)\s*:/g)].map((m) => m[1]!);
        if (names.includes('transform') && LONE.some((n) => names.includes(n))) mixed.push(`${file} ${selector!.trim()}`);
      }
    }
    expect(Object.keys(SHEETS).length).toBeGreaterThan(0);
    expect(mixed).toEqual([]);
  });
});
