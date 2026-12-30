import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { GOAL } from '../../src/core/constants';
import { open, state, stepUntil } from '../integration/helpers';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../test-results/visual');
mkdirSync(OUT, { recursive: true });

interface Look { mean: number; deviation: number; colours: number }

/** Save what is on screen (interface included) and measure it: brightness, contrast and number of distinct colours. */
async function look(page: Page, name: string): Promise<Look> {
  const png = await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  return page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const ctx = new OffscreenCanvas(160, 90).getContext('2d')!;
    ctx.drawImage(image, 0, 0, 160, 90);
    const px = ctx.getImageData(0, 0, 160, 90).data;
    const seen = new Set<number>();
    let sum = 0, squares = 0;
    for (let i = 0; i < px.length; i += 4) {
      const l = px[i]! * 0.2126 + px[i + 1]! * 0.7152 + px[i + 2]! * 0.0722;
      sum += l; squares += l * l;
      seen.add(((px[i]! >> 4) << 8) | ((px[i + 1]! >> 4) << 4) | (px[i + 2]! >> 4));
    }
    const n = px.length / 4, mean = sum / n;
    return { mean, deviation: Math.sqrt(squares / n - mean * mean), colours: seen.size };
  }, png.toString('base64'));
}

/** Neither black, nor burnt, nor a flat colour. */
function expectPicture(l: Look): void {
  expect(l.mean).toBeGreaterThan(12);
  expect(l.mean).toBeLessThan(225);
  expect(l.deviation).toBeGreaterThan(10);
  expect(l.colours).toBeGreaterThan(40);
}

/** Outer edges of the frame in NDC: both posts at the ground and at the crossbar. */
const corners = (page: Page) => page.evaluate(([x, y]) => [[-x!, 0], [x!, 0], [-x!, y!], [x!, y!]].map(([cx, cy]) => window.__M11!.project(cx!, cy!, 0)),
  [GOAL.width / 2 + 2 * GOAL.postRadius, GOAL.height + 2 * GOAL.postRadius]);

/** The whole goal must be on screen, with some air, and large enough to aim at. */
async function expectGoalInView(page: Page, when: string): Promise<void> {
  const c = await corners(page);
  for (const p of c) {
    expect(p, `${when}: goal behind the camera`).not.toBeNull();
    expect(Math.abs(p!.x), `${when}: goal cut at the side`).toBeLessThan(0.99);
    expect(Math.abs(p!.y), `${when}: goal cut above or below`).toBeLessThan(0.95);
  }
  const { width } = page.viewportSize()!;
  expect((Math.abs(c[1]!.x - c[0]!.x) / 2) * width, `${when}: goal too small to aim at, in pixels`).toBeGreaterThan(Math.min(300, width * 0.6));
}

const VIEWPORTS = { desktop: [1280, 720], fullhd: [1920, 1080], ultrawide: [2560, 1080], laptop: [1366, 768], tablet: [768, 1024], phone: [390, 844], 'small-phone': [360, 640], 'phone-landscape': [844, 390] } as const;

test('every key screen shows a real picture without console errors', async ({ page }) => {
  const problems = await open(page, 'manual=1&skip=1&quality=medium&seed=7');
  const shot = async (name: string, seconds: number): Promise<void> => {
    await page.evaluate((s) => window.__M11!.advance(s), seconds);
    const l = await look(page, name);
    await test.step(`${name}: brightness ${l.mean.toFixed(0)}, contrast ${l.deviation.toFixed(0)}, ${l.colours} colours`, () => expectPicture(l));
  };
  await shot('title', 2.5);
  for (const screen of ['teamselect', 'settings', 'customize', 'tournament', 'credits'] as const) {
    await page.evaluate((s) => window.__M11!.goto(s), screen);
    expect((await state(page)).screen).toBe(screen);
    await shot(screen, 1.5);
    await page.evaluate(() => window.__M11!.goto('title'));
  }
  await page.evaluate(() => window.__M11!.startMatch({ humans: ['home', 'away'], firstShooter: 'home' }));
  await shot('faceoff', 2.6);
  await stepUntil(page, 'ready');
  await shot('shooter', 0.8);
  await page.evaluate(() => window.__M11!.playKick({ aim: [2.6, 1.2], charge: 0.9, keeperDive: { x: -2.4, y: 1, at: 0 } }));
  await stepUntil(page, 'strike');
  await shot('flight', 0.2);
  await stepUntil(page, 'reaction');
  await shot('reaction', 1);
  expect(problems).toEqual([]);
});

for (const [name, [width, height]] of Object.entries(VIEWPORTS)) {
  test(`the goal stays in view for both roles: ${name} ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const problems = await open(page, 'manual=1&skip=1&quality=low&seed=7');
    for (const role of ['shooter', 'keeper'] as const) {
      await page.evaluate((r) => window.__M11!.startMatch(r === 'shooter' ? { humans: ['home'], firstShooter: 'home' } : { humans: ['away'], firstShooter: 'home' }), role);
      expect(await stepUntil(page, 'ready')).toBe(true);
      expect((await state(page)).role).toBe(role);
      await page.evaluate(() => window.__M11!.advance(0.7));
      await expectGoalInView(page, `${role}, waiting`);
      expectPicture(await look(page, `${name}-${role}`));
      const ball = await page.evaluate(() => window.__M11!.project(0, 0.11, 11));
      expect(ball, 'ball behind the camera').not.toBeNull();
      expect(Math.max(Math.abs(ball!.x), Math.abs(ball!.y)), 'ball off screen').toBeLessThan(0.97);
      // The run-up moves the camera: the target may never leave the picture while the player still decides.
      if (role === 'shooter') await page.evaluate(() => window.__M11!.playKick({ aim: [2, 1], charge: 0.8 }));
      for (let i = 0; i < 120 && (await state(page)).snapshot!.phase !== 'flight'; i++) {
        await page.evaluate(() => window.__M11!.advance(0.1, 60, false));
        if ((await state(page)).snapshot!.phase !== 'flight') await expectGoalInView(page, `${role}, run-up`);
      }
    }
    expect(problems).toEqual([]);
  });
}

test('turning the phone during a kick keeps the picture sharp and the goal in view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=7');
  await page.evaluate(() => window.__M11!.startMatch({ humans: ['home'], firstShooter: 'home' }));
  await stepUntil(page, 'ready');
  for (const [width, height] of [[844, 390], [390, 844], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.evaluate(() => { const s = window.__M11!.stats(); return s.width / s.height; })).toBeCloseTo(width / height, 1);
    await page.evaluate(() => window.__M11!.advance(0.7));
    await expectGoalInView(page, `${width}x${height}`);
  }
  expectPicture(await look(page, 'after-rotation'));
  expect(problems).toEqual([]);
});
