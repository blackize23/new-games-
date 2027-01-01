/**
 * The same pictures of the same kicks, to compare two versions of the renderer: fixed seed, fixed clock, phone-sized.
 *   node tools/capture/viewpoints.mjs --out DIR [--only shooter,keeper] [--quality high] [--root PATH] [--wide 1] [--stats 1]
 * `--root` is another checkout of the project (the version before). `--stats` also times the picture on this machine.
 * Files: <name>.png at the real pixels of a phone with two dots per point, plus index.json.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, ROOT } from './harness.mjs';

const a = parseArgs();
if (!a.out) throw new Error('usage: viewpoints.mjs --out DIR');
const root = path.resolve(String(a.root ?? ROOT));
const { launch, openGame, serve } = await import(pathToFileURL(path.join(root, 'tools/capture/harness.mjs')).href);
/** Frames drawn before the picture: what accumulates over time needs them, and the version before ignores them. */
const LEAD = 10;

/** Inside the page: everything that a viewpoint needs to get there. */
const go = {
  /** Draw the last frames one by one, so that history and movement are those of the real game. */
  settle: (page, seconds = LEAD / 60) => page.evaluate(([n]) => { for (let i = 0; i < n; i++) window.__M11.advance(1 / 60, 60, true); }, [Math.round(seconds * 60)]),
  skip: (page, s) => page.evaluate((t) => window.__M11.advance(t, 60, false), s),
  match: async (page, setup) => { await page.evaluate((s) => window.__M11.startMatch(s), { humans: ['home', 'away'], firstShooter: 'home', seed: 7, ...setup }); },
  until: (page, stage) => page.evaluate((s) => window.__M11.until(s), stage),
  kick: (page, k) => page.evaluate((s) => window.__M11.playKick(s), k),
  /** Until the ball has flown this long. */
  flown: (page, limit) => page.evaluate((t) => {
    const m = window.__M11;
    for (let i = 0, from = null; i < 900; i++) {
      const s = m.state().snapshot;
      if (s?.phase === 'flight') { from ??= s.time; if (s.time - from >= t) break; }
      // The flight is drawn whole: a picture that only remembers a jump shows crumbs that no player ever sees.
      if (from === null) m.advance(1 / 120, 120, false); else m.advance(1 / 60, 60, true);
    }
  }, limit),
};
const ready = async (page, setup, wait = 0.8) => { await go.match(page, setup); await go.until(page, 'ready'); await go.skip(page, wait); await go.settle(page); };

const VIEWS = {
  menu: async (page) => { await go.skip(page, 2.5); await go.settle(page); },
  shooter: (page) => ready(page, {}),
  harbor: (page) => ready(page, { stadium: 'harbor' }),
  rooftop: (page) => ready(page, { stadium: 'rooftop' }),
  keeper: (page) => ready(page, { humans: ['away'] }, 0.5),
  strike: async (page) => {
    await ready(page, {}, 0.1);
    await go.kick(page, { aim: [2.7, 1.9], charge: 0.9, keeperDive: { x: 2.2, y: 1.2, at: 0.16 } });
    await go.flown(page, 0); await go.settle(page, 5 / 60);
  },
  dive: async (page) => {
    await ready(page, {}, 0.1);
    await go.kick(page, { aim: [2.7, 1.9], charge: 0.9, keeperDive: { x: 2.2, y: 1.2, at: 0.1 } });
    await go.flown(page, 0.18); await go.settle(page, 5 / 60);
  },
  goal: async (page) => {
    await ready(page, {}, 0.1);
    await go.kick(page, { aim: [3.25, 2.05], charge: 0.9, keeperDive: { x: -2.4, y: 1, at: 0 } });
    await go.until(page, 'reaction'); await go.skip(page, 1.3); await go.settle(page);
  },
  hero: async (page) => { await page.evaluate(() => window.__M11.goto('customize')); await go.skip(page, 2); await go.settle(page); },
  cup: async (page) => {
    const pair = (home, away) => ({ home, away });
    await go.match(page, { mode: 'tournament', stakes: 1, resume: { kicks: '11111110', stats: { perfect: pair(2, 1), saves: pair(1, 1), topCorners: pair(1, 0), bestSpeedKmh: pair(104, 97) }, resumed: 0 } });
    await go.until(page, 'ready');
    await go.kick(page, { aim: [-2.75, 1.9], charge: 0.9, keeperDive: { x: 2.4, y: 0.8, at: 0.05 } });
    await go.until(page, 'reaction');
    await page.evaluate(() => { const m = window.__M11; for (let i = 0; i < 1500 && (m.state().ceremony ?? -1) < 21.2; i++) m.advance(1 / 30, 30, false); });
    await go.settle(page);
  },
};

const [width, height] = a.wide ? [844, 390] : [390, 844];
const names = typeof a.only === 'string' ? a.only.split(',') : Object.keys(VIEWS);
mkdirSync(a.out, { recursive: true });
const server = await serve(), browser = await launch(), index = [];
try {
  for (const name of names) {
    const page = await openGame(browser, server.url, { width, height, query: { quality: a.quality ?? 'high', seed: '7' }, device: { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } });
    try {
      await VIEWS[name](page);
      await page.screenshot({ path: path.join(a.out, `${name}.png`) });
      const s = await page.evaluate(() => window.__M11.stats());
      const entry = { name, draws: s.drawCalls, triangles: s.triangles, width: s.width, height: s.height };
      if (a.stats) entry.ms = await page.evaluate(() => {
        const gl = document.querySelector('canvas').getContext('webgl2'), px = new Uint8Array(4), t = [];
        for (let i = 0; i < 6; i++) { const at = performance.now(); window.__M11.advance(1 / 60, 60, true); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - at); }
        return Math.round(t.sort((x, y) => x - y)[2]);
      });
      index.push(entry);
      console.log(JSON.stringify(entry), [...new Set(page.problems)].slice(0, 2).join(' | ').slice(0, 1500));
    } catch (e) { console.log(name, 'FAILED', String(e.message ?? e).slice(0, 300)); }
    await page.context().close();
  }
} finally { await browser.close(); await server.close(); }
writeFileSync(path.join(a.out, 'index.json'), JSON.stringify(index, null, 1));
