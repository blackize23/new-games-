import { expect, test } from '@playwright/test';
import { open, state, stepUntil } from './helpers';

const GOLD = '#F4C430,#2B1D06,#FFF4C8';

/** Store a captain and a career, as a returning player would have them. */
const stored = (legendTitles: number) => ({
  'm11.customization': { v: 1, data: { name: 'Nova', number: 9, celebration: 'celebrate_plane', ball: GOLD, title: 'champion' } },
  'm11.progress': { v: 1, data: { lastTeam: 'caldera', career: { schema: 2, stats: { matches: 9, wins: legendTitles * 5, titles: legendTitles, legendTitles } } } },
});

for (const [name, titles, expected] of [
  ['a champion brings the earned ball, celebration and title to the match', 1, { celebration: 'celebrate_plane', ball: GOLD, title: 'champion' }],
  ['things that are still locked never reach the match', 0, { celebration: 'celebrate_kneeslide', ball: '', title: '' }],
] as const) {
  test(name, async ({ page }) => {
    await page.addInitScript((slots) => { for (const [k, v] of Object.entries(slots)) localStorage.setItem(k, JSON.stringify(v)); }, stored(titles));
    const problems = await open(page, 'manual=1&skip=1&quality=low&seed=7');
    await page.evaluate(() => window.__M11!.startMatch({ humans: ['home'], firstShooter: 'home' }));
    expect((await state(page)).captain).toEqual(expected);
    await page.evaluate(() => window.__M11!.startMatch({ humans: ['home', 'away'], mode: 'versus' }));
    expect((await state(page)).captain, 'versus is played by the clubs as they are').toBeNull();
    await stepUntil(page, 'ready');
    expect(problems).toEqual([]);
  });
}
