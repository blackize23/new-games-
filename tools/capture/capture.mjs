/**
 * Real frames of the game with a deterministic clock.
 *   node tools/capture/capture.mjs --set shooter,strike --out quality/captures/iter3 [--size 1440x810] [--quality high]
 *        [--seed 7] [--lang es] [--stadium caldera] [--built] [--gpu] [--png]
 * Without `--set` every set is captured. Files: <out>/<set>[-n].jpg plus index.json (commit, settings, draw calls, problems).
 */
import { execSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { launch, openGame, parseArgs, ROOT, serve } from './harness.mjs';

const args = parseArgs();
const [width, height] = String(args.size ?? '1280x720').split('x').map(Number);
const out = path.resolve(ROOT, String(args.out ?? 'quality/captures/latest'));
const seed = String(args.seed ?? 7);
const quality = String(args.quality ?? 'high');

/** Inside the page. */
const adv = (page, s, fps = 60) => page.evaluate(([t, f]) => window.__M11.advance(t, f), [s, fps]);
const until = (page, stage) => page.evaluate((s) => window.__M11.until(s), stage);
const stadium = args.stadium ? { stadium: String(args.stadium) } : {};
const match = async (page, setup) => { await page.evaluate((s) => window.__M11.startMatch(s), { ...stadium, ...setup }); };
const kick = (page, script) => page.evaluate((s) => window.__M11.playKick(s), script);
/** Step until the simulated ball has flown `seconds`. */
const flown = (page, seconds) => page.evaluate((limit) => {
  const api = window.__M11;
  let struck = null;
  for (let i = 0; i < 900; i++) {
    const s = api.state().snapshot;
    if (s?.phase === 'flight') { struck ??= s.time; if (s.time - struck >= limit) break; }
    api.advance(1 / 120, 120, false);
  }
  api.advance(0);
}, seconds);
/** Both roles scripted: whatever has to happen, happens. */
const duel = { humans: ['home', 'away'], firstShooter: 'home' };

/** Repeat a scripted kick with other seeds until it ends as wanted; leaves the page at the start of the reaction. */
async function outcome(page, script, wanted) {
  for (let i = 0; i < 12; i++) {
    await match(page, { ...duel, seed: Number(seed) + i });
    await until(page, 'ready');
    await kick(page, script);
    await until(page, 'reaction');
    await adv(page, 1 / 30);
    const o = await page.evaluate(() => window.__M11.state().snapshot.outcome);
    if (o && wanted(o)) return;
  }
  throw new Error('the scripted kick never ended as wanted');
}

/** Play the rest of the match without drawing. The human's kicks and dives are scripted; the rival decides for itself. Returns the winner. */
const finish = (page) => page.evaluate(() => {
  const api = window.__M11;
  for (let i = 0; i < 40 && api.state().screen === 'match'; i++) {
    const { stage, role } = api.state();
    if (stage === 'ready') {
      const x = i % 4 < 2 ? 3.1 : -3.1;
      api.playKick(role === 'keeper' ? { aim: [0, 0], keeperDive: { x: x * 0.8, y: 0.8, at: 0.12 } } : { aim: [x, 0.5], charge: 0.9 });
      api.advance(2, 60, false);
    }
    for (let t = 0; t < 14 && api.state().screen === 'match' && api.state().stage !== 'ready'; t += 0.1) api.advance(0.1, 60, false);
  }
  const { winner } = api.state().score;
  api.advance(1.2);
  return winner;
});

const SETS = {
  menu: async (page, shot) => { await adv(page, 2.5); await shot(); },
  teamselect: async (page, shot) => { await page.evaluate(() => window.__M11.goto('teamselect')); await adv(page, 2.5); await shot(); },
  shooter: async (page, shot) => {
    await match(page, duel); await until(page, 'ready'); await adv(page, 0.9); await shot('ready');
    await kick(page, { aim: [-2.4, 0.8], final: [2.7, 1.5], charge: 0.9 }); await adv(page, 0.75); await shot('runup');
  },
  strike: async (page, shot) => {
    await match(page, duel); await until(page, 'ready');
    await kick(page, { aim: [2.7, 1.9], charge: 0.9, keeperDive: { x: -2, y: 1, at: 0.05 } }); await flown(page, 0); await shot('contact'); await adv(page, 1 / 12); await shot('after');
  },
  flight: async (page, shot) => {
    await match(page, duel); await until(page, 'ready');
    await kick(page, { aim: [2.7, 1.9], charge: 0.9, keeperDive: { x: 2.2, y: 1.2, at: 0.22 } }); await flown(page, 0.2); await shot('1'); await adv(page, 0.15); await shot('2');
  },
  'goal-topcorner': async (page, shot) => {
    await outcome(page, { aim: [3.25, 2.05], charge: 0.9, keeperDive: { x: -2.4, y: 1, at: 0 } }, (o) => o.scored && o.topCorner);
    await shot('net'); await adv(page, 1.1); await shot('celebration');
  },
  save: async (page, shot) => {
    await outcome(page, { aim: [2.1, 0.9], charge: 0.62, keeperDive: { x: 2.1, y: 0.9, at: 0.18 } }, (o) => o.kind === 'save');
    await shot('contact'); await adv(page, 1.0); await shot('reaction');
  },
  keeper: async (page, shot) => {
    await match(page, { humans: ['away'], firstShooter: 'home' }); await until(page, 'ready'); await adv(page, 0.6); await shot('ready');
    await kick(page, { aim: [0, 1], keeperDive: { x: 2.4, y: 1.1, at: 0.2 } }); await flown(page, 0.3); await shot('flight');
  },
  replay: async (page, shot) => {
    await outcome(page, { aim: [3.25, 2.05], charge: 0.9, keeperDive: { x: 2.6, y: 1.7, at: 0.1 } }, (o) => o.topCorner);
    await until(page, 'replay'); await adv(page, 0.8); await shot('1'); await adv(page, 1.2); await shot('2');
  },
  results: async (page, shot) => { 
    for (let i = 0; i < 12; i++) {
      await match(page, { ...duel, humans: ['home'], difficulty: 'rookie', seed: Number(seed) + i });
      if (await finish(page) === 'home') { await shot(); return; }
    }
    throw new Error('the scripted player never won');
  },
  bracket: async (page, shot) => {
    await page.evaluate(() => window.__M11.goto('tournament'));
    await page.evaluate(() => window.__M11.tournament.start(window.__M11.club('').id, 'pro')); await adv(page, 2); await shot();
  },
  training: async (page, shot) => { await page.evaluate(() => window.__M11.startTraining('shoot', true)); await until(page, 'ready'); await adv(page, 0.9); await shot(); },
  'mobile-portrait': async (page, shot) => {
    await adv(page, 2); await shot('menu');
    await match(page, duel); await until(page, 'ready'); await adv(page, 0.9); await shot('shooter');
    await match(page, { humans: ['away'], firstShooter: 'home' }); await until(page, 'ready'); await adv(page, 0.6); await shot('keeper');
  },
  'mobile-landscape': async (page, shot) => {
    await adv(page, 2); await shot('menu');
    await match(page, duel); await until(page, 'ready'); await adv(page, 0.9); await shot('shooter');
  },
};
const PHONE = { portrait: { width: 390, height: 844 }, landscape: { width: 844, height: 390 } };

const wanted = typeof args.set === 'string' ? args.set.split(',') : Object.keys(SETS);
const unknown = wanted.filter((s) => !SETS[s]);
if (unknown.length) { console.error(`Unknown set: ${unknown.join(', ')}. Available: ${Object.keys(SETS).join(', ')}`); process.exit(2); }

const commit = (() => { try { return execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim(); } catch { return 'unknown'; } })();
await mkdir(out, { recursive: true });
const server = await serve({ built: args.built === true });
const browser = await launch({ gpu: args.gpu === true });
const index = { commit, date: new Date().toISOString(), size: `${width}x${height}`, quality, seed, shots: [], failures: [] };
try {
  for (const name of wanted) {
    const phone = name.startsWith('mobile-') ? PHONE[name.slice(7)] : null;
    const device = phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {};
    const page = await openGame(browser, server.url, { ...(phone ?? { width, height }), device, query: { quality, seed } });
    if (args.lang) await page.evaluate((lang) => localStorage.setItem('m11.settings', JSON.stringify({ v: 1, data: { lang } })), args.lang).then(() => page.reload()).then(() => page.evaluate(() => window.__M11.ready));
    const shot = async (suffix = '') => {
      const file = `${name}${suffix ? `-${suffix}` : ''}.${args.png ? 'png' : 'jpg'}`;
      await page.screenshot({ path: path.join(out, file), ...(args.png ? {} : { type: 'jpeg', quality: 85 }) });
      const s = await page.evaluate(() => window.__M11.stats());
      index.shots.push({ file, drawCalls: s.drawCalls, triangles: s.triangles });
      console.log(`  ${file.padEnd(34)} ${String(s.drawCalls).padStart(4)} draws ${String(Math.round(s.triangles / 1000)).padStart(5)}k tris`);
    };
    try { await SETS[name](page, shot); } catch (e) { index.failures.push({ set: name, error: String(e.message ?? e) }); console.error(`  ${name} FAILED: ${e.message ?? e}`); }
    for (const p of new Set(page.problems)) { index.failures.push({ set: name, error: p.slice(0, 600) }); console.error(`  console: ${p.slice(0, 300)}`); }
    await page.context().close();
  }
} finally {
  await browser.close();
  await server.close();
}
await writeFile(path.join(out, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
console.log(`${index.shots.length} captures in ${path.relative(ROOT, out)}${index.failures.length ? `, ${index.failures.length} PROBLEMS` : ', no problems'}`);
process.exit(index.failures.length ? 1 : 0);
