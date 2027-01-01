import { expect, test, type Page } from '@playwright/test';
import { open, state, stepUntil } from './helpers';

/** Play the current match to its end without drawing. The human's kicks are perfect and the dives guess right. */
const playOut = (page: Page): Promise<string | null> => page.evaluate(() => {
  const api = window.__M11!;
  for (let i = 0; i < 60 && api.state().screen === 'match'; i++) {
    const { stage, role } = api.state();
    if (stage === 'ready') {
      const x = i % 3 === 0 ? 2.9 : -2.9;
      api.playKick(role === 'keeper' ? { aim: [0, 0], keeperDive: { x, y: 0.9, at: 0 } } : { aim: [x, 0.6], charge: 0.9 });
      api.advance(2, 60, false);
    }
    for (let t = 0; t < 20 && api.state().screen === 'match' && api.state().stage !== 'ready'; t += 0.1) api.advance(0.1, 60, false);
  }
  return api.state().score?.winner ?? null;
});

test('a tournament can be played to its end and survives a reload', async ({ page }) => {
  let problems = await open(page, 'manual=1&skip=1&quality=low&seed=21');
  await page.evaluate(async () => { const api = window.__M11!; await api.goto('tournament'); await api.tournament.start(api.club('').id, 'rookie'); });
  const view = () => page.evaluate(() => structuredClone(window.__M11!.tournament.view));
  const first = await view();
  expect(first).not.toBeNull();

  await page.reload();
  await page.waitForFunction(() => window.__M11 !== undefined);
  await page.evaluate(() => window.__M11!.ready);
  expect(await view()).toEqual(first);

  let ties = 0;
  for (; ties < 8; ties++) {
    if (!(await page.evaluate(async () => { const api = window.__M11!; await api.goto('tournament'); await api.tournament.playNext(); return api.state().screen === 'match'; }))) break;
    expect(await playOut(page)).not.toBeNull();
    expect((await state(page)).screen).toBe('results');
  }
  expect(ties).toBeGreaterThan(0);
  expect(ties).toBeLessThan(8);
  problems = problems.filter(Boolean);
  expect(problems).toEqual([]);
});

test('training runs in both modes and quits home', async ({ page }) => {
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=4');
  for (const mode of ['shoot', 'save'] as const) {
    await page.evaluate((m) => window.__M11!.startTraining(m, true), mode);
    expect((await state(page)).screen).toBe('training');
    for (let i = 0; i < 3; i++) {
      expect(await stepUntil(page, 'ready')).toBe(true);
      expect((await state(page)).role).toBe(mode === 'shoot' ? 'shooter' : 'keeper');
      await page.evaluate(() => window.__M11!.playKick({ aim: [2.2, 1], charge: 0.85, keeperDive: { x: 2.2, y: 1, at: 0.1 } }));
      expect(await stepUntil(page, 'reaction')).toBe(true);
    }
  }
  await page.evaluate(() => window.__M11!.goto('title'));
  expect((await state(page)).screen).toBe('title');
  expect(problems).toEqual([]);
});

test('a kick can be taken with the keyboard alone', async ({ page }) => {
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=8');
  await page.evaluate(() => window.__M11!.startMatch({ humans: ['home'], firstShooter: 'home' }));
  await stepUntil(page, 'ready');
  await page.keyboard.down('ArrowRight');
  await page.evaluate(() => window.__M11!.advance(0.5, 60, false));
  await page.keyboard.up('ArrowRight');
  await page.keyboard.down('Enter');
  await page.evaluate(() => { const api = window.__M11!; for (let i = 0; i < 240 && (api.state().snapshot?.meter.value ?? 9) < 0.85; i++) api.advance(1 / 120, 120, false); });
  await page.keyboard.up('Enter');
  expect(await stepUntil(page, 'reaction')).toBe(true);
  await page.evaluate(() => window.__M11!.advance(1 / 30));
  const { outcome } = (await state(page)).snapshot!;
  expect(outcome).not.toBeNull();
  expect(problems).toEqual([]);
});

test('settings persist, quality changes on the fly and nothing piles up on the GPU', async ({ page }) => {
  // Eleven sets of shaders on a software renderer take minutes. What is counted does not depend on the size of the picture.
  test.setTimeout(420_000);
  await page.setViewportSize({ width: 480, height: 270 });
  const problems = await open(page, 'manual=1&skip=1&seed=6');
  await page.evaluate(() => window.__M11!.startMatch({ humans: ['home'], firstShooter: 'home' }));
  await stepUntil(page, 'ready');
  const memory = await page.evaluate(async () => {
    const api = window.__M11!;
    const seen: { tier: string; geometries: number; textures: number }[] = [];
    for (const tier of ['medium', 'high', 'low', 'ultra', 'low', 'ultra', 'low', 'ultra', 'low', 'ultra'] as const) {
      api.settings({ quality: tier });
      api.advance(0.1);
      const s = api.stats();
      seen.push({ tier: api.state().quality, geometries: s.geometries, textures: s.textures });
    }
    api.settings({ quality: 'low' });
    return seen;
  });
  expect(memory.map((m) => m.tier)).toEqual(['medium', 'high', 'low', 'ultra', 'low', 'ultra', 'low', 'ultra', 'low', 'ultra']);
  // Some things are built the first time they are seen, so only later visits count: a leak keeps climbing, lazy content does not.
  for (const [last, before] of [[8, 6], [9, 7]] as const) {
    expect(memory[last]!.geometries, JSON.stringify(memory)).toBeLessThanOrEqual(memory[before]!.geometries);
    expect(memory[last]!.textures, JSON.stringify(memory)).toBeLessThanOrEqual(memory[before]!.textures);
  }
  await page.reload();
  await page.waitForFunction(() => window.__M11 !== undefined);
  await page.evaluate(() => window.__M11!.ready);
  expect((await state(page)).quality).toBe('low');
  expect(problems).toEqual([]);
});

test('dynamic resolution draws a smaller scene on a machine that cannot keep up, and the picture keeps its size', async ({ page }) => {
  // The software renderer of the test machine is exactly such a machine.
  await page.setViewportSize({ width: 1600, height: 900 });
  const problems = await open(page, 'skip=1&quality=high&seed=6');
  await expect.poll(() => page.evaluate(() => window.__M11!.stats().renderScale), { timeout: 40_000 }).toBeLessThan(1);
  const s = await page.evaluate(() => window.__M11!.stats());
  expect(s.sceneWidth).toBeLessThan(1600);
  expect(s.sceneWidth / s.sceneHeight).toBeCloseTo(16 / 9, 1);
  expect([s.width, s.height]).toEqual([1600, 900]);
  expect(problems).toEqual([]);
});

test('dispose leaves nothing on the GPU and stops listening', async ({ page }) => {
  const problems = await open(page, 'manual=1&skip=1&quality=medium&seed=6');
  await page.evaluate(() => window.__M11!.startMatch({ humans: ['home'], firstShooter: 'home', mode: 'tournament' }));
  await stepUntil(page, 'ready');
  await page.evaluate(() => window.__M11!.advance(0.5));
  const left = await page.evaluate(() => window.__M11!.dispose());
  await page.keyboard.press('Escape');
  await page.mouse.click(300, 300);
  await page.setViewportSize({ width: 500, height: 700 });
  await page.waitForTimeout(200);
  expect(problems).toEqual([]);
  expect(left.geometries).toBe(0);
  // three.js keeps one texture of its own: the 1x1 placeholder it binds to samplers that are still empty.
  expect(left.textures).toBeLessThanOrEqual(1);
});
