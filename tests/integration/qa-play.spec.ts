import { expect, test, type Page } from '@playwright/test';
import type { MatchStage, Side } from '../../src/core/contracts';
import { goalPixel, open, state } from './helpers';

/** Step the manual clock to a stage or to the results. The simulation runs at its own fixed rate, so coarse frames change nothing but the time it takes. */
const reach = (page: Page, goal: MatchStage | 'results', limit = 30): Promise<boolean> => page.evaluate(([to, seconds]) => {
  const api = window.__M11!;
  for (let t = 0; t < seconds;) {
    const s = api.state();
    if (to === 'results' ? s.screen === to : s.stage === to) return true;
    const dt = s.stage === 'live' ? 1 / 20 : 1 / 10;
    api.advance(dt, 1 / dt, false);
    t += dt;
  }
  return false;
}, [goal, limit] as const);

/** What the score bug shows: goals and the five visible marks of each side (`1` goal, `0` miss, `-` open). */
const scoreBug = (page: Page): Promise<{ goals: number[]; marks: string[] }> => page.evaluate(() => ({
  goals: [...document.querySelectorAll('.bug-num')].map((n) => Number(n.textContent)),
  marks: ['home', 'away'].map((side) => [...document.querySelectorAll(`.bug-side.is-${side} .mark`)].map((m) => (m.classList.contains('is-goal') ? '1' : m.classList.contains('is-miss') ? '0' : '-')).join('')),
}));
const lastFive = (kicks: readonly number[], length: number): string => Array.from({ length }, (_, i) => kicks[i] ?? '-').slice(-5).join('');

test('two people reach sudden death and the score bug, the results and the count agree on every kick', async ({ page }) => {
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=3');
  await page.evaluate(async () => { const api = window.__M11!; api.settings({ aimAssist: false }); await api.startMatch({ mode: 'versus', humans: ['home', 'away'], firstShooter: 'home', seed: 3 }); });
  // Level after ten kicks, and then the pair that decides.
  const script = [1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 0];
  const taken: Record<Side, number[]> = { home: [], away: [] };
  const goals = (side: Side): number => taken[side].reduce((a, b) => a + b, 0);
  for (const [i, goal] of script.entries()) {
    expect(await reach(page, 'ready')).toBe(true);
    const side: Side = i % 2 === 0 ? 'home' : 'away';
    const { score, kick } = await state(page);
    expect(kick).toBe(i);
    expect(score!.winner).toBeNull();
    expect(score!.suddenDeath).toBe(i >= 10);
    const shown = i < 10 ? 5 : (i >> 1) + 1;
    expect(await scoreBug(page)).toEqual({ goals: [goals('home'), goals('away')], marks: [lastFive(taken.home, shown), lastFive(taken.away, shown)] });
    await page.evaluate((scores) => window.__M11!.playKick({ aim: scores ? [3, 1.2] : [4.4, 1.2], charge: 0.9 }), goal === 1);
    expect(await reach(page, 'reaction')).toBe(true);
    taken[side].push(goal);
    await page.evaluate(() => window.__M11!.advance(0.5, 10, false));
    await page.mouse.click(480, 300);
  }
  expect((await state(page)).score).toMatchObject({ home: goals('home'), away: goals('away'), winner: 'home' });
  expect(await reach(page, 'results')).toBe(true);
  await page.evaluate(() => window.__M11!.advance(1.5, 10));
  expect(await page.locator('.res-num').allTextContents()).toEqual([String(goals('home')), String(goals('away'))]);
  expect(problems).toEqual([]);
});

test('Escape stops every stage of a kick and Escape goes on from the same instant, the run once somebody holds', async ({ page }) => {
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=5');
  await page.evaluate(async () => { const api = window.__M11!; api.settings({ aimAssist: true }); await api.startMatch({ mode: 'versus', humans: ['home', 'away'], firstShooter: 'home', seed: 5 }); });
  const advance = (seconds: number): Promise<void> => page.evaluate((s) => window.__M11!.advance(s, 30, false), seconds);
  const meter = (value: number): Promise<void> => page.evaluate((v) => {
    const api = window.__M11!;
    for (let i = 0; i < 240 && (api.state().snapshot?.meter.value ?? 9) < v; i++) api.advance(1 / 120, 120, false);
  }, value);
  for (const stage of ['intro', 'walkup', 'ready', 'live', 'reaction', 'replay', 'between'] as const) {
    if (stage === 'live') {
      // Into the top corner: that is always worth a replay.
      await advance(0.8);
      const corner = await goalPixel(page, 3.25, 2.1);
      await page.mouse.move(corner.x, corner.y);
      await page.mouse.down();
      await meter(0.5);
    } else expect(await reach(page, stage), stage).toBe(true);
    await page.keyboard.press('Escape');
    const before = await state(page);
    expect(before.stage).toBe(stage);
    expect(before.paused, stage).toBe(true);
    await advance(3);
    expect(await state(page), stage).toEqual(before);
    if (stage === 'live') await page.mouse.up();
    await page.keyboard.press('Escape');
    if (stage === 'live') {
      await advance(2);
      expect((await state(page)).stageTime, 'the run waits for a hand').toBe(before.stageTime);
      await page.mouse.down();
    }
    // Longer than the hit-stop that opens a reaction and than the hold that ends a pause.
    await advance(0.3);
    const after = await state(page);
    expect(after.paused, stage).toBe(false);
    expect(after.stage === stage ? after.stageTime : Infinity, stage).toBeGreaterThan(before.stageTime);
    if (stage === 'live') {
      await meter(0.9);
      await page.mouse.up();
    }
  }
  expect(problems).toEqual([]);
});

test('letting go of the mouse outside the window strikes with the aim at the frame', async ({ page }) => {
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=5');
  await page.evaluate(async () => { const api = window.__M11!; api.settings({ aimAssist: true }); await api.startMatch({ humans: ['home'], firstShooter: 'home', seed: 5 }); });
  await reach(page, 'ready');
  const from = await goalPixel(page, -2.9, 0.6);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(-60, from.y, { steps: 3 });
  await page.evaluate(() => { const api = window.__M11!; for (let i = 0; i < 240 && (api.state().snapshot?.meter.value ?? 9) < 0.9; i++) api.advance(1 / 120, 120, false); });
  await page.mouse.up();
  await page.evaluate(() => window.__M11!.advance(1 / 60, 60, false));
  const { meter, aim } = (await state(page)).snapshot!;
  expect(meter.released).toBe(true);
  expect(aim.x).toBeLessThan(-3);
  expect(aim.x).toBeGreaterThan(-3.66);
  expect(problems).toEqual([]);
});
