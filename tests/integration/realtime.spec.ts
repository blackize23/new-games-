import { expect, test, type Page } from '@playwright/test';
import { open, state } from './helpers';

/**
 * Everything here runs on the display clock. The other suites use the manual one, where time stands still during an
 * `await`: whatever goes wrong while something loads can only be seen here.
 */

/** Start something and note the order of what the player is shown, until the first walk-up. */
const watchStart = (page: Page, start: 'match' | 'rematch' | 'training'): Promise<string[]> => page.evaluate(async (kind) => {
  const api = window.__M11!;
  const seen: string[] = [];
  const off = [
    api.on('app:screen', (e) => { seen.push(`screen ${e.screen}`); }),
    api.on('match:start', () => { seen.push('match:start'); }),
    api.on('match:stage', (e) => {
      seen.push(`stage ${e.stage}`);
      if (e.stage === 'intro') seen.push(document.querySelector('.hud:not([hidden]) .third.is-intro.is-on') ? 'presentation visible' : 'presentation missing');
    }),
  ];
  if (kind === 'training') await api.startTraining('shoot', true);
  // A ground nobody has visited: its shaders take many frames, which is when a match used to begin unseen.
  else await api.startMatch({ humans: ['home'], firstShooter: 'home', stadium: 'harbor', stakes: 1, seed: kind === 'match' ? 3 : 4 });
  while (!seen.includes('stage walkup')) await new Promise((next) => setTimeout(next, 30));
  for (const f of off) f();
  return seen;
}, start);

test('a match begins when its screen is up: first match, rematch and training', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const problems = await open(page, 'skip=1&quality=low&seed=5');
  const whole = ['screen match', 'match:start', 'stage intro', 'presentation visible', 'stage walkup'];
  expect(await watchStart(page, 'match')).toEqual(whole);
  expect(await watchStart(page, 'rematch')).toEqual(whole);
  await page.evaluate(() => window.__M11!.goto('title'));
  expect(await watchStart(page, 'training')).toEqual(['screen training', 'stage walkup']);
  expect(problems).toEqual([]);
});

test('a lost picture pauses the match, says so, offers a way out and never resumes on its own', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const problems = await open(page, 'skip=1&quality=low&seed=5');
  await page.evaluate(async () => { window.__M11!.settings({ lang: 'es' }); await window.__M11!.startMatch({ humans: ['home'], firstShooter: 'home' }); });
  await expect.poll(async () => (await state(page)).stageTime).toBeGreaterThan(0);
  const loseIt = (lose: boolean): Promise<void> => page.evaluate((on) => {
    const gl = (document.getElementById('game') as HTMLCanvasElement).getContext('webgl2')!;
    // The extension object survives the loss, but can only be asked for before it.
    const w = window as unknown as { lose?: WEBGL_lose_context };
    w.lose ??= gl.getExtension('WEBGL_lose_context')!;
    if (on) w.lose.loseContext(); else w.lose.restoreContext();
  }, lose);
  await loseIt(true);
  const notice = page.getByRole('alert');
  await expect(notice).toContainText('Sin imagen');
  expect((await state(page)).paused).toBe(true);
  await expect(page.locator('.pause')).toBeVisible();
  // Nobody can see that menu: no key may move in it, press it or leave the match.
  const chosen = (): Promise<string | null> => page.locator('.pause .is-focus').getAttribute('data-f');
  const before = await chosen();
  for (const key of ['ArrowDown', 'ArrowDown', 'Enter', 'ArrowDown', 'Enter', 'Escape']) await page.keyboard.press(key);
  expect(await chosen()).toBe(before);
  await page.waitForTimeout(700);
  expect(await state(page)).toMatchObject({ screen: 'match', paused: true });
  // Not an instant alarm: browsers usually bring it back at once.
  await expect(notice.getByRole('button')).toHaveCount(0);
  await expect(notice.getByRole('button', { name: 'Recargar' })).toBeVisible({ timeout: 15_000 });

  await loseIt(false);
  await expect(notice).toHaveCount(0);
  const { stage, stageTime, paused } = await state(page);
  expect(paused).toBe(true);
  await page.waitForTimeout(600);
  expect(await state(page)).toMatchObject({ stage, stageTime, paused: true });
  // The picture is there again behind the pause menu, and the match goes on when asked to.
  await expect.poll(() => page.evaluate(() => window.__M11!.stats().triangles)).toBeGreaterThan(1000);
  await page.locator('[data-f="resume"]').click();
  await expect.poll(async () => (await state(page)).stageTime !== stageTime).toBe(true);
  expect(problems.filter((p) => !/context/i.test(p))).toEqual([]);
});

test('odd words in the address do not stop the game', async ({ page }) => {
  const problems = await open(page, 'skip=1&quality=constructor&seed=x&manual=1');
  expect((await state(page)).screen).toBe('title');
  expect(problems).toEqual([]);
});
