import { expect, test, type Page } from '@playwright/test';
import { TUNING } from '../../src/gameplay/tuning';
import { DIAL } from '../../src/engine/markers/Reticle';
import { open, state } from './helpers';

const PHONES = [[390, 844], [360, 640], [844, 390]] as const;
const SCREENS = ['title', 'teamselect', 'customize', 'settings', 'credits', 'tournament'] as const;

/** Let the entrance of a screen finish on the manual clock. */
const settle = (page: Page, seconds = 1.6) => page.evaluate((s) => { for (let i = 0; i < 8; i++) window.__M11!.advance(s / 8, 4, i === 7); }, seconds);
const go = async (page: Page, screen: (typeof SCREENS)[number]): Promise<void> => {
  await page.evaluate(async (s) => { const api = window.__M11!; if (api.state().screen !== 'title') await api.goto('title'); if (s === 'tournament') await api.tournament.start('neon', 'pro'); else if (s !== 'title') await api.goto(s); }, screen);
  await settle(page);
};
/** What breaks the size rules of phones: targets under 48 px, text under 14 px, words cut by their slab, things past the edges. */
const audit = (page: Page) => page.evaluate(() => {
  const found: string[] = [];
  let looked = 0;
  const name = (el: Element) => `${el.className || el.tagName}: ${(el.textContent ?? '').trim().slice(0, 24)}`;
  const seen = (el: Element) => (el as HTMLElement).checkVisibility({ opacityProperty: true, visibilityProperty: true });
  for (const el of document.querySelectorAll<HTMLElement>('#ui [data-f], #ui button')) {
    if (!seen(el)) continue;
    looked++;
    if (el.offsetHeight < 47.5 || el.offsetWidth < 47.5) found.push(`target ${el.offsetWidth}x${el.offsetHeight} ${name(el)}`);
  }
  const texts = document.createTreeWalker(document.querySelector('#ui')!, NodeFilter.SHOW_TEXT);
  for (let n = texts.nextNode(); n; n = texts.nextNode()) {
    const el = n.parentElement!;
    if (!n.textContent!.trim() || !seen(el)) continue;
    looked++;
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size < 13.9) found.push(`text ${size}px ${name(el)}`);
    const range = document.createRange();
    range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    if (!el.closest('.scroll') && (r.left < -1 || r.right > innerWidth + 1)) found.push(`outside ${Math.round(r.left)}..${Math.round(r.right)} ${name(el)}`);
    const slab = el.closest<HTMLElement>('.btn');
    if (slab) { const b = slab.getBoundingClientRect(); if (r.left < b.left - 1 || r.right > b.right + 1) found.push(`cut ${name(slab)}`); }
  }
  for (const el of document.querySelectorAll<HTMLElement>('#ui .row .step-arrow')) {
    const row = el.closest('.row')!.getBoundingClientRect();
    if (seen(el) && el.getBoundingClientRect().right > row.right + 1) found.push(`arrow outside its row ${name(el.closest('.row')!)}`);
  }
  // A screen always has something to read and something to press.
  if (looked < 6) found.push(`only ${looked} things on screen`);
  return found;
});

/** What lies over the captain of the menus, at his head and at the middle of his shirt. */
const covered = (page: Page) => page.evaluate(() => {
  const found: string[] = [];
  for (const [part, y] of [['head', 1.72], ['shirt', 1.22]] as const) {
    const at = window.__M11!.project(-0.9, y, 13.4);
    if (!at) { found.push(`${part} out of the picture`); continue; }
    const px = ((at.x + 1) / 2) * innerWidth;
    const py = ((1 - at.y) / 2) * innerHeight;
    for (const el of document.querySelectorAll('.title-logo, .ctx, .record, .menu-item')) { const r = el.getBoundingClientRect(); if (r.width > 0 && px > r.left && px < r.right && py > r.top && py < r.bottom) found.push(`${el.className} over his ${part}`); }
  }
  return found;
});

for (const [width, height] of PHONES) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
    test('every menu respects target, text and edge rules in both languages', async ({ page }) => {
      const problems = await open(page, 'manual=1&skip=1&quality=low&seed=5');
      const found: string[] = [];
      for (const lang of ['es', 'en'] as const) {
        await page.evaluate((l) => window.__M11!.settings({ lang: l }), lang);
        for (const screen of SCREENS) {
          await go(page, screen);
          found.push(...(await audit(page)).map((x) => `${lang} ${screen} ${x}`));
          // The title is a poster: nothing is printed over the head or the number of the captain.
          if (screen === 'title') found.push(...(await covered(page)).map((x) => `${lang} title ${x}`));
        }
      }
      expect(found).toEqual([]);
      expect(problems).toEqual([]);
    });
  });
}

test('the whole menu works with the keyboard, and the language switches live', async ({ page }) => {
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=5');
  await settle(page);
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute('data-f') ?? null);
  const press = async (key: string): Promise<void> => { await page.keyboard.press(key); await settle(page, 0.4); };
  /** The wipe covers the screen before it changes. */
  const arrive = async (screen: string): Promise<void> => { await expect.poll(async () => { await settle(page, 0.4); return (await state(page)).screen; }).toBe(screen); await settle(page); };

  await page.evaluate(() => window.__M11!.settings({ lang: 'en' }));
  await settle(page);
  for (let i = 0; i < 5; i++) await press('ArrowDown');
  await press('Enter');
  await arrive('settings');
  expect(await focused()).toBe('lang');
  await expect(page.locator('.head-title')).toHaveText('Settings');
  await press('ArrowRight');
  await expect(page.locator('.head-title')).toHaveText('Ajustes');
  expect(await focused(), 'changing the language keeps the cursor').toBe('lang');
  await press('Escape');
  await arrive('title');
  expect(problems).toEqual([]);
});

test('pause, settings and back return to the same kick', async ({ page }) => {
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=5');
  await page.evaluate(async () => { const api = window.__M11!; await api.startMatch({ humans: ['home'], firstShooter: 'home' }); api.until('ready'); });
  const click = async (selector: string): Promise<void> => { await page.locator(selector).click(); await settle(page, 0.6); };
  await click('.pause-btn');
  expect((await state(page)).paused).toBe(true);
  await click('.pause-list [data-f="settings"]');
  await expect.poll(async () => { await settle(page, 0.4); return (await state(page)).screen; }).toBe('settings');
  await settle(page);
  await page.keyboard.press('Escape');
  await expect.poll(async () => { await settle(page, 0.4); return (await state(page)).screen; }).toBe('match');
  await settle(page);
  expect((await state(page)).paused).toBe(true);
  await click('.pause-list [data-f="resume"]');
  expect(await state(page)).toMatchObject({ paused: false, stage: 'ready', kick: 0 });
  expect(problems).toEqual([]);
});

test('a system that asks for less motion gets short fades and no movement', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=5');
  expect(await page.evaluate(() => document.querySelector('.is-calm') !== null)).toBe(true);
  await page.evaluate(() => window.__M11!.goto('credits'));
  const look = () => page.evaluate(() => {
    const parts = [...document.querySelectorAll<HTMLElement>('#ui .screen h1, #ui .cr-studio > *, #ui .cr-crafts li')];
    return { parts: parts.length, moved: parts.filter((e) => e.style.transform !== '').length, faint: parts.filter((e) => Number(getComputedStyle(e).opacity) < 1).length };
  });
  for (let i = 0; i < 8; i++) {
    await page.evaluate(() => window.__M11!.advance(0.08));
    expect((await look()).moved).toBe(0);
  }
  expect(await look()).toMatchObject({ faint: 0 });
  expect((await look()).parts).toBeGreaterThan(6);
  expect(problems).toEqual([]);
});

for (const [width, height] of [[960, 540], [1280, 600]] as const) {
  test.describe(`low window ${width}x${height}`, () => {
    test.use({ viewport: { width, height } });
    test('no menu cuts its controls and the title never covers the logo', async ({ page }) => {
      const problems = await open(page, 'manual=1&skip=1&quality=low&seed=5');
      const found: string[] = [];
      for (const screen of SCREENS) {
        await go(page, screen);
        found.push(...await page.evaluate((name) => {
          const list: string[] = [];
          const controls = [...document.querySelectorAll<HTMLElement>('#ui [data-f], #ui button')].filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest('.scroll'));
          if (controls.length === 0) list.push(`${name}: no controls`);
          for (const el of controls) {
            const r = el.getBoundingClientRect();
            if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) list.push(`${name}: ${el.className} outside`);
          }
          const logo = document.querySelector('.title-logo')?.getBoundingClientRect();
          const menu = document.querySelector('.title .menu')?.getBoundingClientRect();
          for (const el of document.querySelectorAll('.title-side > *')) { const r = el.getBoundingClientRect(); if (r.right > innerWidth + 1 || r.top < -1) list.push(`${name}: ${el.className} outside`); }
          if (logo && menu && menu.top < logo.bottom - 1) list.push(`${name}: menu over logo by ${Math.round(logo.bottom - menu.top)} px`);
          return list;
        }, screen));
      }
      expect(found).toEqual([]);
      expect(problems).toEqual([]);
    });
  });
}

test('with a mouse, the club you click is the club you play with', async ({ page }) => {
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=5');
  await page.setViewportSize({ width: 1280, height: 720 });
  await go(page, 'teamselect');
  const centre = async (selector: string) => { const b = (await page.locator(selector).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const kickOff = await centre('.teamselect [data-f="go"]');
  const clubs = await page.locator('.teamselect .tile').evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.f!));
  expect(clubs).toHaveLength(16);
  const changed: string[] = [];
  for (const club of clubs) {
    const tile = await centre(`.teamselect .tile[data-f="${club}"]`);
    await page.mouse.move(tile.x, tile.y);
    await page.mouse.down();
    await page.mouse.up();
    // The straight way to the button crosses other crests.
    await page.mouse.move(kickOff.x, kickOff.y, { steps: 24 });
    const now = await page.locator('.teamselect .tile.is-mine').getAttribute('data-f');
    if (now !== club) changed.push(`${club} -> ${now}`);
  }
  expect(changed).toEqual([]);
  const last = clubs.at(-1)!;
  await expect(page.locator('.club-name')).toHaveText(await page.evaluate((id) => document.querySelector(`.tile[data-f="${id}"]`)!.getAttribute('aria-label')!.replaceAll(' ', ''), last));
  expect(problems).toEqual([]);
});

test('the lime arc on the screen is the zone of the rules, straight above the aim', async ({ page }) => {
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=5');
  await page.evaluate(async () => { const api = window.__M11!; await api.startMatch({ humans: ['home'], firstShooter: 'home' }); api.until('ready'); api.playKick({ aim: [1.8, 1.4], final: [1.8, 1.4], charge: 0.9 }); });
  const kick = await page.evaluate(() => {
    const api = window.__M11!;
    for (let i = 0; i < 400; i++) { api.advance(1 / 120, 120, false); if ((api.state().snapshot?.meter.value ?? 0) >= 0.6) break; }
    api.advance(1 / 120, 120);
    const { meter, aim } = api.state().snapshot!;
    const { x, y } = api.project(aim.x, aim.y, 0.02)!;
    return { value: meter.value, min: meter.sweetMin, max: meter.sweetMax, x: ((x + 1) / 2) * innerWidth, y: ((1 - y) / 2) * innerHeight };
  });
  expect(kick.value).toBeLessThan(kick.min);
  const picture = (await page.screenshot()).toString('base64');
  const arc = await page.evaluate(async ([b64, cx, cy]) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
    c.drawImage(bitmap, 0, 0);
    const { data } = c.getImageData(0, 0, bitmap.width, bitmap.height);
    const lime = (x: number, y: number): boolean => { const i = (Math.round(y) * bitmap.width + Math.round(x)) * 4; return data[i]! > 130 && data[i]! < 235 && data[i + 1]! > 200 && data[i + 2]! < 90; };
    let best = { from: 0, to: 0, radius: 0 };
    for (let r = 30; r < 120; r++) {
      const hits: number[] = [];
      for (let a = -60; a <= 60; a += 0.25) if (lime(cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180))) hits.push(a);
      if (hits.length > (best.to - best.from) * 4 + 1) best = { from: hits[0]!, to: hits.at(-1)!, radius: r };
    }
    return best;
  }, [picture, kick.x, kick.y] as const);
  const degrees = ((kick.max - kick.min) / TUNING.meter.max) * DIAL.turn * 360;
  expect(arc.radius, 'the dial is big enough to be read').toBeGreaterThan(40);
  // One pixel at each end of the arc.
  const pixel = 57.3 / arc.radius;
  expect(Math.abs(arc.to - arc.from - degrees)).toBeLessThan(2 * pixel);
  expect(Math.abs(arc.to + arc.from) / 2).toBeLessThan(pixel);
  expect(problems).toEqual([]);
});

test.describe('the words of a kick on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('fit the picture and are gone on the first frame of the replay', async ({ page }) => {
    const problems = await open(page, 'manual=1&skip=1&quality=low&seed=5');
    await page.evaluate(async () => { const api = window.__M11!; api.settings({ lang: 'es' }); await api.startMatch({ humans: ['home'], firstShooter: 'home', difficulty: 'rookie' }); api.until('ready'); api.playKick({ aim: [2.75, 1.9], final: [2.75, 1.9], charge: 0.9 }); api.until('reaction'); });
    await settle(page, 0.8);
    const words = () => page.evaluate(() => ['.banner', '.gun', '.timing'].map((s) => document.querySelector(`#ui ${s}`)!).filter((e) => (e as HTMLElement).checkVisibility()).map((e) => ({ is: e.classList[0]!, right: Math.round(Math.max(...[...e.querySelectorAll('b, span')].map((x) => x.getBoundingClientRect().right))) })));
    const during = await words();
    expect(during.map((w) => w.is)).toEqual(expect.arrayContaining(['banner', 'gun']));
    for (const w of during) expect(w.right, w.is).toBeLessThanOrEqual(390);
    const stage = await page.evaluate(() => { const api = window.__M11!; for (let i = 0; i < 900; i++) { api.advance(1 / 60, 60, false); const s = api.state().stage; if (s !== 'reaction') return s; } return null; });
    expect(stage).toBe('replay');
    expect(await words()).toEqual([]);
    expect(problems).toEqual([]);
  });
});

test('the panel of the winner holds its words, whatever the club and the window', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 });
  const problems = await open(page, 'manual=1&skip=1&quality=low&seed=7');
  await page.evaluate(async () => {
    const api = window.__M11!;
    // Two people play, so the panel names the club: the longest name of all wins with three saves.
    await api.startMatch({ home: api.club('hammer'), humans: ['home', 'away'], firstShooter: 'home', seed: 7 });
    for (let n = 0; n < 4000 && api.state().stage !== 'final'; n++) {
      if (api.state().stage === 'ready') {
        api.playKick(api.state().kick % 2 === 1 ? { aim: [2.6, 1.1], charge: 0.72, keeperDive: { x: 2.6, y: 1.1, at: 0.1 } } : { aim: [2.9, 1.9], charge: 0.9, keeperDive: { x: -1.6, y: 0.8, at: 0.05 } });
        api.advance(0.6, 60, false);
      }
      api.advance(0.05, 60, false);
    }
  });
  for (const [width, height] of [[960, 540], [390, 844], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    await settle(page, 0.8);
    const { panel, parts } = await page.evaluate(() => {
      const box = (e: Element) => { const { left, top, right, bottom } = e.getBoundingClientRect(); return { left, top, right, bottom }; };
      return { panel: box(document.querySelector('#ui .final')!), parts: [...document.querySelectorAll('#ui .final > *')].map((e) => ({ is: e.className, ...box(e) })) };
    });
    expect(parts).toHaveLength(3);
    for (const p of parts) {
      const at = `${p.is} at ${width}x${height}`;
      expect(p.top, at).toBeGreaterThanOrEqual(panel.top); expect(p.bottom, at).toBeLessThanOrEqual(panel.bottom);
      expect(p.left, at).toBeGreaterThan(8); expect(p.right, at).toBeLessThan(width - 8);
    }
  }
  expect(problems).toEqual([]);
});
