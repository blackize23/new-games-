/**
 * Frame sequences of every effect in the real game, played through `window.__M11`.
 *   node tools/lab/effects-capture.mjs <outDir> <scene,scene…> [--size 960x540] [--quality medium] [--stadium caldera] [--calm 1]
 * `M11_MARKER=1` tries the landing marker this department asks for (scene `marker`). Starts its own server on port 5193. Each scene leaves `<scene>-<k>.jpg`, k in the order of capture.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const argv = process.argv.slice(2);
const flag = (name, fallback) => { const k = argv.indexOf(`--${name}`); return k < 0 ? fallback : argv.splice(k, 2)[1]; };
const [width, height] = flag('size', '960x540').split('x').map(Number);
const quality = flag('quality', 'medium'), stadium = flag('stadium', 'caldera'), calm = flag('calm', '') !== '';
const [out = 'quality/captures/effects/tmp', list = 'power'] = argv;
mkdirSync(out, { recursive: true });

/** Advance frame by frame until `test(state)` holds; the frame that satisfies it is drawn. */
const stepTo = (page, test, limit = 900) => page.evaluate(([code, max]) => {
  const ok = new Function('s', `return (${code})(s)`), api = window.__M11;
  for (let n = 0; n < max; n++) { if (ok(api.state())) { api.advance(0); return n; } api.advance(1 / 60, 60, false); }
  return -1;
}, [test.toString(), limit]);

const flying = (s) => s.snapshot?.phase === 'flight' || s.snapshot?.phase === 'settled';
const touched = (s) => s.snapshot?.keeper.touch !== null || s.stage === 'reaction';
const settled = (s) => s.snapshot?.outcome !== null;
const netted = (s) => s.snapshot?.ball.inNet === true || s.stage === 'replay';
const rung = (s) => (s.snapshot?.phase === 'flight' && s.snapshot.ball.vel.z > -6 && s.snapshot.time > 0) || s.stage === 'reaction';
const landed = (s) => s.snapshot?.keeper.phase === 'land' || s.stage === 'replay';
const BURST = [0, 1, 1, 2, 3, 4, 6, 10];
const away = { x: -2.2, y: 0.9, at: 0.05 };

/** [script, moment, frames between pictures, setup] */
const kicks = {
  power: [{ aim: [2.6, 0.9], charge: 0.8, keeperDive: away }, flying, BURST],
  perfect: [{ aim: [-2.7, 1.4], charge: 0.9, keeperDive: { x: 2.2, y: 1, at: 0.05 } }, flying, BURST],
  curl: [{ aim: [-1.5, 1.2], final: [2.9, 1.5], charge: 0.78, keeperDive: away }, flying, [3, 5, 6, 6, 6, 6, 6, 8]],
  placed: [{ aim: [-2.4, 0.5], charge: 0.66, keeperDive: { x: 2.2, y: 1, at: 0.05 } }, flying, [2, 4, 5, 6, 7, 8, 8, 8]],
  panenka: [{ aim: [0.2, 1.2], charge: 0.88, panenka: true, keeperDive: { x: 2.4, y: 0.8, at: -0.1 } }, flying, [0, 5, 10, 10, 10, 10, 12, 12]],
  corner: [{ aim: [3.36, 2.14], charge: 0.9, keeperDive: away }, settled, [0, 1, 2, 3, 4, 6, 8, 14]],
  net: [{ aim: [1.9, 1.0], charge: 0.9, keeperDive: away }, netted, [0, 1, 1, 2, 3, 5, 8, 12]],
  save: [{ aim: [2.6, 1.1], charge: 0.72, keeperDive: { x: 2.6, y: 1.1, at: 0.1 } }, touched, BURST],
  keeper: [{ aim: [2.6, 1.1], charge: 0.72, keeperDive: { x: 2.6, y: 1.1, at: 0.1 } }, touched, BURST, { humans: ['away'] }],
  land: [{ aim: [2.6, 1.1], charge: 0.72, keeperDive: { x: 2.9, y: 0.5, at: 0.05 } }, landed, BURST],
  post: [{ aim: [3.66, 1.1], charge: 0.9, keeperDive: away }, rung, BURST],
  bar: [{ aim: [0.9, 2.49], charge: 0.9, keeperDive: away }, rung, BURST],
};

const server = await createServer({ configFile: fileURLToPath(new URL('./effects.vite.config.mjs', import.meta.url)), logLevel: 'error', clearScreen: false });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|too many|GL Driver|AudioContext|KHR_parallel|preloaded using|no audio context|WebGL: INVALID_VALUE: texImage/i.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 1800)); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message, (e.stack ?? '').slice(0, 500)));
  await page.goto(`http://127.0.0.1:5193/?manual=1&seed=7&quality=${quality}&screen=title`);
  await page.waitForFunction(() => window.__M11 !== undefined, null, { timeout: 50000 });
  await page.evaluate(async (reducedMotion) => { await window.__M11.ready; window.__M11.settings({ lang: 'es', reducedMotion }); }, calm);
  const start = (setup) => page.evaluate((s) => window.__M11.startMatch(s), { stadium, humans: ['home', 'away'], firstShooter: 'home', seed: 7, stakes: 0.4, ...setup });
  const kick = (script) => page.evaluate((s) => window.__M11.playKick(s), script);
  const until = (stage) => page.evaluate((s) => window.__M11.until(s), stage);
  const shoot = async (scene, gaps, from = 0) => {
    let peak = '';
    for (let k = 0; k < gaps.length; k++) {
      if (gaps[k] > 0) await page.evaluate((n) => window.__M11.advance(n / 60, 60), gaps[k]);
      await page.screenshot({ path: join(out, `${scene}-${from + k}.jpg`), type: 'jpeg', quality: 88 });
      if (k === 2) peak = await page.evaluate(() => { const s = window.__M11.stats(), y = window.__M11.state(); return `${s.drawCalls} draws ${s.triangles} tris · ${y.snapshot?.outcome?.kind ?? '-'} ${y.snapshot?.outcome?.topCorner ? 'topCorner' : ''} ${y.snapshot?.outcome?.style ?? ''} ${y.snapshot?.outcome?.timing ?? ''}`; });
    }
    return peak;
  };
  /** Play until the home side (or its keeper) wins and stop in `wanted`. */
  const decide = (wanted) => page.evaluate((goal) => {
    const api = window.__M11;
    const good = { aim: [2.9, 1.9], charge: 0.9, keeperDive: { x: -1.6, y: 0.8, at: 0.05 } }, bad = { aim: [2.6, 1.1], charge: 0.72, keeperDive: { x: 2.6, y: 1.1, at: 0.1 } };
    for (let n = 0; n < 5000; n++) {
      const s = api.state();
      if (s.stage === goal && s.score.winner) { api.advance(0); return goal; }
      if (s.screen !== 'match') return s.screen;
      if (s.stage === 'ready') { api.playKick(s.kick % 2 === 1 && s.kick < 4 ? bad : good); api.advance(0.6, 60, false); }
      api.advance(0.05, 60, false);
    }
    return 'timeout';
  }, wanted);
  for (const scene of list.split(',')) {
    const t = Date.now();
    let note = '';
    if (scene === 'final' || scene === 'trophy') {
      await start({ mode: 'tournament', stakes: 1, seed: 5 });
      note = `${await decide(scene)} ${await shoot(scene, scene === 'final' ? [4, 20, 10, 14, 24, 30, 40, 40] : [6, 24, 30, 40, 50, 60, 60, 60])}`;
    } else if (scene === 'replay') {
      await start({}); await until('ready'); await kick(kicks.corner[0]); await until('replay');
      note = await shoot(scene, [2, 18, 18, 18, 18, 18, 18, 18]);
    } else if (scene === 'goal' || scene === 'party') {
      await start({ stakes: scene === 'party' ? 1 : 0.1 }); await until('ready'); await kick({ ...(scene === 'party' ? kicks.corner[0] : kicks.net[0]) }); await until('reaction');
      note = await shoot(scene, [6, 12, 12, 12, 14, 16, 16, 20]);
    } else if (scene === 'marker') {
      // The keeper's role against the machine: the same instants of three kicks.
      let n = 0;
      for (const seed of [3, 12, 21]) {
        await start({ humans: ['away'], seed }); await until('ready'); await stepTo(page, flying);
        note = await shoot(scene, [6, 8, 10], n); n += 3;
      }
    } else {
      const [script, moment, gaps, setup] = kicks[scene];
      await start(setup ?? {}); await until('ready'); await kick(script);
      note = `${await stepTo(page, moment)} ${await shoot(scene, gaps)}`;
    }
    console.log(scene, `${Date.now() - t} ms`, note);
  }
} finally {
  await browser.close();
  await server.close();
}
