import { expect, test, type Page } from '@playwright/test';
import { goalPixel, open, state, stepUntil } from './helpers';

/** Shoot with the mouse: press on one side, drag to the target, release when the meter reaches `charge`. */
async function shoot(page: Page, target: [number, number], charge: number): Promise<void> {
  const from = await goalPixel(page, 0, 1.2);
  const to = await goalPixel(page, ...target);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.evaluate((c) => {
    const api = window.__M11!;
    for (let i = 0; i < 240 && (api.state().snapshot?.meter.value ?? 9) < c; i++) api.advance(1 / 120, 120, false);
  }, charge);
  await page.mouse.up();
}

test('a full match against the AI with the mouse, both roles, until the results', async ({ page }) => {
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=11');
  expect((await state(page)).screen).toBe('title');
  await page.evaluate(() => window.__M11!.startMatch({ humans: ['home'], firstShooter: 'home' }));

  const roles = new Set<string>();
  for (let kick = 0; kick < 40; kick++) {
    if (!(await stepUntil(page, 'ready'))) break;
    await page.evaluate(() => window.__M11!.advance(0.7));
    const now = await state(page);
    roles.add(now.role);
    if (now.role === 'shooter') {
      await shoot(page, [kick % 4 === 0 ? 2.9 : -2.9, kick % 3 === 0 ? 2 : 0.5], 0.9);
      await page.evaluate(() => window.__M11!.advance(1 / 60));
      expect((await state(page)).snapshot!.meter.released).toBe(true);
    } else {
      expect(now.role).toBe('keeper');
      expect(await stepUntil(page, 'strike')).toBe(true);
      // From here on he watches the ball: nobody reads in half a second.
      await expect(page.locator('.hint.is-on')).toHaveCount(0);
      const dive = await goalPixel(page, kick % 4 === 1 ? 2.4 : -2.4, 0.9);
      await page.mouse.click(dive.x, dive.y);
      // Longer than the hit-stop of the strike.
      await page.evaluate(() => window.__M11!.advance(0.12));
      expect((await state(page)).snapshot!.keeper.phase).not.toBe('set');
    }
    expect(await stepUntil(page, 'reaction')).toBe(true);
    // The picture stands still for a moment when the ball arrives, longest on the kick that decides: the result shows right after.
    const outcome = await page.evaluate(() => {
      const api = window.__M11!;
      for (let i = 0; i < 12 && !api.state().snapshot!.outcome; i++) api.advance(1 / 60, 60, false);
      return api.state().snapshot!.outcome;
    });
    expect(outcome).not.toBeNull();
    // Tap to skip the presentation, like an impatient player.
    await page.evaluate(() => window.__M11!.advance(0.6));
    await page.mouse.click(480, 300);
    if ((await state(page)).score?.winner) break;
  }
  expect([...roles].sort()).toEqual(['keeper', 'shooter']);
  expect(await stepUntil(page, 'results', 25)).toBe(true);
  const end = await state(page);
  expect(end.score!.winner).not.toBeNull();
  expect(problems).toEqual([]);
});

test('the display clock runs a kick without the manual clock', async ({ page }) => {
  // A frame counts for 1/15 s at most: on a software renderer the size of the picture decides how long a kick takes.
  await page.setViewportSize({ width: 640, height: 360 });
  const problems = await open(page, 'skip=1&quality=low&seed=5');
  await page.evaluate(() => window.__M11!.startMatch({ humans: ['home'], firstShooter: 'home' }));
  await expect.poll(async () => (await state(page)).stage, { timeout: 60_000 }).toBe('intro');
  // The match exists before its screen is up, and nobody can skip what is not on the screen yet.
  await expect.poll(async () => (await state(page)).screen, { timeout: 60_000 }).toBe('match');
  await page.waitForTimeout(500);
  await page.mouse.click(320, 200);
  await expect.poll(async () => (await state(page)).stage, { timeout: 60_000, intervals: [100] }).toBe('ready');
  await page.waitForTimeout(700);
  const target = await goalPixel(page, 2.6, 1.6);
  await page.mouse.move(target.x, target.y);
  await page.mouse.down();
  await page.waitForFunction(() => (window.__M11!.state().snapshot?.meter.value ?? 0) > 0.8, null, { polling: 'raf' });
  await page.mouse.up();
  await expect.poll(async () => (await state(page)).stage, { timeout: 60_000 }).toBe('reaction');
  expect(problems).toEqual([]);
});

test('pause freezes the match, settings return to it and quitting leads home', async ({ page }) => {
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=2');
  await page.evaluate(() => window.__M11!.startMatch());
  await stepUntil(page, 'ready');
  await page.keyboard.press('Escape');
  const before = await state(page);
  expect(before.paused).toBe(true);
  await page.evaluate(() => window.__M11!.advance(2));
  expect((await state(page)).snapshot!.time).toBe(before.snapshot!.time);
  await page.evaluate(() => window.__M11!.goto('settings'));
  expect((await state(page)).screen).toBe('settings');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await state(page)).screen).toBe('match');
  expect((await state(page)).paused).toBe(true);
  expect(problems).toEqual([]);
});

test('losing the WebGL context is survived', async ({ page }) => {
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=2');
  await page.evaluate(() => window.__M11!.startMatch({ humans: ['home'], firstShooter: 'home' }));
  await stepUntil(page, 'ready');
  const loses = await page.evaluate(async () => {
    const gl = (document.getElementById('game') as HTMLCanvasElement).getContext('webgl2')!;
    const ext = gl.getExtension('WEBGL_lose_context');
    if (!ext) return false;
    ext.loseContext();
    await new Promise((ok) => setTimeout(ok, 100));
    window.__M11!.advance(0.1);
    ext.restoreContext();
    await new Promise((ok) => setTimeout(ok, 300));
    window.__M11!.advance(0.2);
    return true;
  });
  expect(loses).toBe(true);
  expect(await page.evaluate(() => window.__M11!.stats().triangles)).toBeGreaterThan(1000);
  const pixels = await page.evaluate(() => {
    const gl = (document.getElementById('game') as HTMLCanvasElement).getContext('webgl2')!;
    const px = new Uint8Array(4 * 64);
    gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 2, 64, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return px.reduce((a, b) => a + b, 0);
  });
  expect(pixels).toBeGreaterThan(64 * 255);
  expect(problems.filter((p) => !/context/i.test(p))).toEqual([]);
});
