/**
 * Captures the crowd in the real game through `window.__M11`.
 *   node tools/lab/crowd-game.mjs <outDir> <shot,shot…> [--stadium harbor] [--quality low] [--size 960x540] [--suffix _x] [--home selva] [--away neon]
 * Shots: menu, live, introWide, intro, kicker, keeper, goal, then goalLate and between on from it, replay, replayLate, miss, conceded. Starts its own server on port 5185.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(`--${name}`); return i < 0 ? null : args.splice(i, 2)[1]; };
const [w, h] = (flag('size') ?? '960x540').split('x').map(Number);
const stadium = flag('stadium') ?? 'caldera', quality = flag('quality') ?? 'high', suffix = flag('suffix') ?? '', stakes = Number(flag('stakes') ?? 0.6);
const home = flag('home') ?? '', away = flag('away') ?? '';
const [out = 'quality/captures/crowd/tmp', list = 'kicker'] = args;
mkdirSync(out, { recursive: true });

/** Each shot runs in the page. */
const SHOTS = {
  menu: async () => { await window.__M11.goto('title'); window.__M11.advance(3, 30, false); },
  introWide: async (o) => { await window.__M11.startMatch({ ...o, stakes: 1 }); window.__M11.advance(1.1, 30, false); },
  intro: async (o) => { await window.__M11.startMatch(o); window.__M11.advance(2.4, 30, false); },
  kicker: async (o) => { await window.__M11.startMatch(o); window.__M11.until('ready'); window.__M11.advance(1.4, 60, false); },
  keeper: async (o) => { await window.__M11.startMatch({ ...o, firstShooter: 'away' }); window.__M11.until('ready'); window.__M11.advance(0.5, 60, false); },
  goal: async (o) => {
    const api = window.__M11;
    await api.startMatch(o); api.until('ready'); api.advance(0.4, 60, false);
    api.playKick({ aim: [2.6, 1.7], charge: 0.8, keeperDive: { x: -2.2, y: 1, at: 0.1 } });
    api.until('reaction'); api.advance(0.9, 60, false);
  },
  goalLate: async () => { window.__M11.advance(1.2, 60, false); },
  replay: async (o) => {
    const api = window.__M11;
    await api.startMatch(o); api.until('ready'); api.advance(0.4, 60, false);
    api.playKick({ aim: [3.25, 2.05], charge: 0.8, keeperDive: { x: -2.2, y: 1, at: 0.1 } });
    api.until('replay', 12); api.advance(0.5, 60, false);
  },
  live: async (o) => {
    const api = window.__M11;
    await api.startMatch(o); api.until('ready'); api.advance(0.4, 60, false);
    api.playKick({ aim: [2.6, 1.7], charge: 0.8, keeperDive: { x: -2.2, y: 1, at: 0.1 } });
    api.until('live'); api.advance(0.7, 60, false);
  },
  replayLate: async () => { window.__M11.advance(2.2, 60, false); },
  between: async () => { window.__M11.until('between'); window.__M11.advance(0.8, 60, false); },
  conceded: async (o) => {
    const api = window.__M11;
    await api.startMatch({ ...o, firstShooter: 'away' }); api.until('reaction', 40); api.advance(1.2, 60, false);
  },
  miss: async (o) => {
    const api = window.__M11;
    await api.startMatch(o); api.until('ready'); api.advance(0.4, 60, false);
    api.playKick({ aim: [4.6, 1.7], charge: 0.8, keeperDive: { x: -2.2, y: 1, at: 0.1 } });
    api.until('reaction'); api.advance(1.3, 60, false);
  },
};
const server = await createServer({ configFile: fileURLToPath(new URL('./crowd.vite.config.mjs', import.meta.url)), logLevel: 'error', clearScreen: false });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|WebGL: too many|GL Driver Message|AudioContext/i.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 2500)); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message, (e.stack ?? '').slice(0, 600)));
  await page.goto(`http://127.0.0.1:5185/?manual=1&skip=1&quality=${quality}&seed=7`);
  await page.waitForFunction(() => window.__M11 !== undefined, null, { timeout: 50000 });
  await page.evaluate(() => window.__M11.ready);
  await page.evaluate(([h2, a2]) => {
    const api = window.__M11, start = api.startMatch;
    // Clubs by id, so every shot can be repeated with other colours.
    api.startMatch = (o) => start({ ...o, ...(h2 && { home: api.club(h2) }), ...(a2 && { away: api.club(a2) }) });
  }, [home, away]);
  for (const name of list.split(',')) {
    const t = Date.now();
    await page.evaluate(([code, o]) => new Function(`return (${code})`)()(o), [SHOTS[name].toString(), { stadium, stakes, humans: ['home'], firstShooter: 'home', seed: 7, clubs: [home, away] }]);
    await page.evaluate(() => window.__M11.advance(1 / 60));
    await page.screenshot({ path: join(out, `${stadium}_${quality}_${name}${suffix}.jpg`), type: 'jpeg', quality: 88, timeout: 60000 });
    const s = await page.evaluate(() => { const x = window.__M11.stats(), y = window.__M11.state(); return `${x.drawCalls} draws ${x.triangles} tris, stage ${y.stage}, pressure ${y.pressure.toFixed(2)}`; });
    console.log(name, `${Date.now() - t} ms`, s);
  }
  console.log('left on the GPU after dispose', JSON.stringify(await page.evaluate(() => window.__M11.dispose())));
} finally {
  await browser.close();
  await server.close();
}
