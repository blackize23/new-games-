import { expect, test } from '@playwright/test';
import { open, state, stepUntil } from './helpers';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

/** Two players share the phone. The pad is upside down, but the keeper must fly to the side of the screen that was tapped. */
for (const side of ['left', 'right'] as const) {
  test(`the versus pad dives to the ${side} of the screen`, async ({ page }) => {
    const problems = await open(page, 'manual=1&skip=1&quality=low&seed=5');
    await page.evaluate(() => window.__M11!.startMatch({ mode: 'versus', humans: ['home', 'away'], firstShooter: 'home' }));
    expect(await stepUntil(page, 'ready')).toBe(true);
    const zones = await page.locator('.pad-zone.is-high').evaluateAll((all) => all.map((z) => { const r = z.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
    expect(zones).toHaveLength(3);
    zones.sort((a, b) => a.x - b.x);
    const tap = side === 'left' ? zones[0]! : zones[2]!;

    await page.evaluate(() => window.__M11!.playKick({ aim: [0, 1], charge: 0.9 }));
    expect(await stepUntil(page, 'strike')).toBe(true);
    await page.touchscreen.tap(tap.x, tap.y);
    await page.evaluate(() => window.__M11!.advance(1 / 30));
    const { target } = (await state(page)).snapshot!.keeper;
    expect(target).not.toBeNull();
    const [middle, dive] = await page.evaluate((x) => [window.__M11!.project(0, 1, 0)!.x, window.__M11!.project(x, 1, 0)!.x], target!.x);
    expect(Math.sign(dive! - middle!)).toBe(side === 'left' ? -1 : 1);
    expect(target!.y, 'the row marked as high').toBeGreaterThan(1.4);
    expect(problems).toEqual([]);
  });
}
