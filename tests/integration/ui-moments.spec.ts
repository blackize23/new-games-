import { expect, test, type Page } from '@playwright/test';
import { open, state } from './helpers';

/** Let an entrance finish on the manual clock. */
const settle = (page: Page, seconds = 1.2) => page.evaluate((s) => { for (let i = 0; i < 8; i++) window.__M11!.advance(s / 8, 4, i === 7); }, seconds);
const text = (page: Page, selector: string) => page.evaluate((s) => { const el = document.querySelector<HTMLElement>(`#ui ${s}`); return el?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? el.innerText.trim().toLowerCase() : null; }, selector);
const pair = (home: number, away: number) => ({ home, away });
/** A match taken up again after `kicks`, so that the next one is the one that matters. */
const resume = (page: Page, kicks: string, setup: { mode?: 'quick' | 'versus' | 'tournament'; humans?: ('home' | 'away')[]; stakes?: number } = {}) => page.evaluate(async ([k, s, stats]) => {
  await window.__M11!.startMatch({ humans: ['home'], firstShooter: 'home', difficulty: 'rookie', stadium: 'caldera', ...s, resume: { kicks: k, stats, resumed: 0 } });
}, [kicks, setup, { perfect: pair(1, 1), saves: pair(0, 0), topCorners: pair(0, 0), bestSpeedKmh: pair(90, 88) }] as const);
const shoot = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => { const api = window.__M11!; api.until('ready'); api.playKick({ aim: [x, y], final: [x, y], charge: 0.9 }); }, [x, y] as const);

test('a shot against the post is signed by the club that shot', async ({ page }) => {
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=7');
  await page.evaluate(async () => { const api = window.__M11!; await api.startMatch({ humans: ['home'], firstShooter: 'home', stadium: 'caldera' }); });
  await shoot(page, 3.66, 1);
  const kind = await page.evaluate(() => { const api = window.__M11!; let seen: string | null = null; api.on('kick:outcome', (o) => { seen = o.kind; }); api.until('reaction'); return seen; });
  await settle(page, 0.8);
  expect(kind).toBe('post');
  const home = await page.evaluate(() => document.querySelector('#ui .bug-side.is-home .bug-short')!.textContent!);
  expect(home).toBe('VCA');
  expect(await text(page, '.banner-by')).toBe('volcán caldera');
  expect(problems).toEqual([]);
});

for (const [lang, score, save] of [['es', 'marca y ganas', 'para y ganas'], ['en', 'score and win', 'save and win']] as const) {
  test(`a kick that can end the match says so in one line and nothing else (${lang})`, async ({ page }) => {
    const problems = await open(page, 'manual=1&skip=1&quality=low&seed=7');
    await page.evaluate((l) => window.__M11!.settings({ lang: l }), lang);
    // 4-3 with one kick each to go: the goal of the player ends it.
    for (const [kicks, line] of [['11111110', score], ['111111100', save]] as const) {
      await resume(page, kicks);
      await page.evaluate(() => window.__M11!.until('walkup'));
      await settle(page);
      expect(await text(page, '.stake')).toBe(line);
      for (const quiet of ['.third', '.bug-tab', '.gun', '.banner']) expect(await text(page, quiet), quiet).toBeNull();
    }
    // A visit to the settings does not break the moment, and leaving the match ends it.
    const quiet = () => page.evaluate(() => document.querySelector('#ui .hud')!.classList.contains('is-decisive'));
    await page.evaluate(async () => { const api = window.__M11!; api.until('ready'); document.querySelector<HTMLElement>('#ui .pause-btn')!.click(); api.advance(0.2); await api.goto('settings'); });
    await settle(page, 0.4);
    await page.keyboard.press('Escape');
    await expect.poll(async () => { await settle(page, 0.4); return (await state(page)).screen; }).toBe('match');
    expect(await quiet()).toBe(true);
    // The usual kick keeps its lower third and has no line.
    await resume(page, '11');
    await page.evaluate(() => window.__M11!.until('walkup'));
    await settle(page);
    expect(await text(page, '.stake')).toBeNull();
    expect(await text(page, '.third')).not.toBeNull();
    expect(problems).toEqual([]);
  });
}

test('the cup path keeps every score in one line in a low window', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 });
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=7');
  await resume(page, '11111110', { mode: 'tournament', stakes: 1 });
  await shoot(page, -2.75, 1.9);
  expect(await page.evaluate(() => window.__M11!.until('trophy', 60))).toBe(true);
  await settle(page, 2);
  const path = await page.evaluate(() => {
    const strip = document.querySelector('#ui .path')!;
    // A final played on its own has one step; a whole cup has four, one of them long.
    while (strip.children.length < 4) strip.append(strip.firstElementChild!.cloneNode(true));
    strip.children[2]!.querySelector('b')!.textContent = '10-9';
    return { lines: [...strip.querySelectorAll('b')].map((b) => b.getBoundingClientRect().height / parseFloat(getComputedStyle(b).fontSize)), left: strip.getBoundingClientRect().left, right: strip.getBoundingClientRect().right, word: document.querySelector('#ui .champ-word')!.getBoundingClientRect().right };
  });
  expect(path.lines).toHaveLength(4);
  for (const height of path.lines) expect(height).toBeLessThan(1.5);
  expect(path.right).toBeLessThanOrEqual(960);
  expect(path.left).toBeGreaterThan(path.word);
  expect(problems).toEqual([]);
});

for (const [width, height] of [[1280, 720], [844, 390], [390, 844]] as const) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height }, ...(width < 900 ? { hasTouch: true, isMobile: true } : {}) });

    test('the timing word stays over the crossbar, away from the kicker and the ball', async ({ page }) => {
      const problems = await open(page, 'manual=1&skip=1&quality=low&seed=7');
      await page.evaluate(async () => { await window.__M11!.startMatch({ humans: ['home'], firstShooter: 'home' }); });
      await shoot(page, -2.4, 0.6);
      const at = await page.evaluate(() => {
        const api = window.__M11!;
        for (let i = 0; i < 900 && !api.state().snapshot?.meter.released; i++) api.advance(1 / 60, 60, false);
        const y = (metres: number, z: number) => ((1 - api.project(0, metres, z)!.y) / 2) * innerHeight;
        const bar = y(2.44, 0);
        for (let i = 0; i < 4; i++) api.advance(0.08, 60, i === 3);
        const r = document.querySelector('#ui .timing b')!.getBoundingClientRect();
        return { bar, top: r.top, bottom: r.bottom, left: r.left, right: r.right, bug: document.querySelector('#ui .bug')!.getBoundingClientRect().bottom };
      });
      expect(at.bottom).toBeLessThanOrEqual(at.bar);
      expect(at.top).toBeGreaterThanOrEqual(at.bug);
      expect(at.left).toBeGreaterThanOrEqual(0);
      expect(at.right).toBeLessThanOrEqual(width);
      expect(problems).toEqual([]);
    });
  });
}

test('a cup left half way is the first thing on the title', async ({ page }) => {
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=7');
  await settle(page);
  expect(await page.evaluate(() => document.activeElement?.getAttribute('data-f'))).toBe('play_now');
  await page.evaluate(async () => { const api = window.__M11!; api.settings({ lang: 'es' }); await api.tournament.start('neon', 'pro'); await api.goto('title'); });
  await settle(page);
  const main = await page.evaluate(() => { const b = document.querySelector<HTMLElement>('.menu-item.is-main')!; return { id: b.dataset.f, focus: b.classList.contains('is-focus'), sub: b.querySelector('.menu-sub')!.textContent }; });
  expect(main).toMatchObject({ id: 'tournament', focus: true });
  expect(main.sub).toMatch(/^Octavos: \S/);
  expect(problems).toEqual([]);
});
