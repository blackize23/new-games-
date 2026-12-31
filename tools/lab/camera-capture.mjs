/**
 * Frames of every camera in the real game, played through `window.__M11`.
 *   node tools/lab/camera-capture.mjs <outDir> [scene,scene…] [--size 960x540] [--stadium caldera] [--quality medium] [--calm yes] [--port 5191]
 * Needs the camera lab server: npx vite --config tools/lab/camera.vite.config.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const argv = process.argv.slice(2);
const flag = (name, fallback) => { const k = argv.indexOf(`--${name}`); return k < 0 ? fallback : argv.splice(k, 2)[1]; };
const [width, height] = flag('size', '960x540').split('x').map(Number);
const stadium = flag('stadium', 'caldera'), quality = flag('quality', 'medium'), port = flag('port', '5191');
const calm = flag('calm', 'no') === 'yes';
const [out = 'quality/captures/camera/tmp', list = ''] = argv;
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: width < height });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 400)); });
await page.goto(`http://localhost:${port}/?manual=1&seed=7&quality=${quality}&screen=title`);
await page.waitForFunction(() => window.__M11 !== undefined, null, { timeout: 60000 });
await page.evaluate(async () => { await window.__M11.ready; window.__M11.settings({ lang: 'es' }); });
if (calm) await page.evaluate(() => window.__M11.settings({ reducedMotion: true }));

let scene = '';
const index = [];
/** Save the picture and write down what it really shows. */
const snap = async (name) => {
  const file = `${scene}-${name}.jpg`;
  await page.screenshot({ path: join(out, file), type: 'jpeg', quality: 86 });
  index.push({ file, ...(await page.evaluate(() => { const { screen, stage, stageTime, score } = window.__M11.state(); return { screen, stage, stageTime, score: score ? `${score.home}-${score.away}` : null, shot: window.__cam.active }; })) });
};
const adv = (s, draw = true) => page.evaluate(([t, d]) => window.__M11.advance(t, 60, d), [s, draw]);
const until = (stage) => page.evaluate((s) => window.__M11.until(s), stage);
const start = (setup) => page.evaluate((s) => window.__M11.startMatch(s), { stadium, humans: ['home', 'away'], firstShooter: 'home', seed: 7, ...setup });
const kick = (script) => page.evaluate((s) => window.__M11.playKick(s), script);
/** Frames `n` times, `every` seconds apart. */
const strip = async (label, n, every) => { for (let k = 0; k < n; k++) { await adv(k ? every : 1 / 60); await snap(`${label}${k}`); } };
const ask = (name, options, seconds = 0.1) => page.evaluate(([n, o, s]) => { window.__cam.shot(n, o); window.__M11.advance(s, 60); }, [name, options, seconds]);

/** Up to the moment in which the ball leaves the boot. */
const struck = async () => {
  if ((await page.evaluate(() => window.__M11.state().stage)) !== 'live') await until('live');
  await page.evaluate(() => {
    let gone = false;
    const off = window.__M11.on('kick:strike', () => { gone = true; });
    for (let n = 0; n < 300 && !gone; n++) window.__M11.advance(1 / 60, 60, false);
    off();
  });
};

const GOAL = { aim: [2.9, 1.9], charge: 0.9, keeperDive: { x: -1.6, y: 0.8, at: 0.05 } };
const LOW = { aim: [-3, 0.4], charge: 0.9, keeperDive: { x: 1.6, y: 0.8, at: 0.05 } };
const SAVE = { aim: [2.6, 1.1], charge: 0.72, keeperDive: { x: 2.6, y: 1.1, at: 0.1 } };
const MISS = { aim: [3.3, 2.3], charge: 1.12, keeperDive: { x: -1.5, y: 0.8, at: 0 } };

/**
 * Play a whole match with both sides scripted and stop in its closing scene. `goal`: the home side wins with its last
 * kick; `save`: the home keeper wins it; `miss`: the home side loses it with a shot off target. Fails when the closing scene is not reached.
 */
const decide = async (by, wanted = 'final') => {
  const end = await page.evaluate(([how, good, bad, wide, goal]) => {
    const api = window.__M11;
    for (let n = 0; n < 4000; n++) {
      const s = api.state();
      if ((s.stage === goal && s.score.winner) || s.screen !== 'match') { api.advance(0); return s.stage; }
      if (s.stage === 'ready') { api.playKick(how === 'miss' ? (s.kick === 2 || s.kick === 8 ? wide : good) : s.kick % 2 === 1 && (how === 'save' || s.kick === 1) ? bad : good); api.advance(0.6, 60, false); }
      api.advance(0.05, 60, false);
    }
    return 'timeout';
  }, [by, GOAL, SAVE, MISS, wanted]);
  if (end !== wanted) throw new Error(`${scene}: the match stopped in "${end}", not in "${wanted}"`);
};

const scenes = {
  menu: async () => { await page.evaluate(() => window.__M11.goto('title')); await ask('menuOrbit', {}, 0.1); await snap('0'); for (const [k, s] of [[1, 3], [2, 3], [3, 4], [4, 12]]) { await adv(s); await snap(k); } },
  opening: async () => {
    // The way a player arrives: splash first, then the title through the game's own navigation.
    await page.goto(`http://localhost:${port}/?manual=1&seed=7&quality=${quality}`);
    await page.waitForFunction(() => window.__M11 !== undefined, null, { timeout: 60000 });
    await page.evaluate(() => window.__M11.ready);
    await adv(1); await snap('splash'); await page.evaluate(() => window.__M11.goto('title')); await adv(1.2); await snap('0'); await adv(2.5); await snap('1'); await adv(6); await snap('2');
  },
  intro: async () => { await start({ seed: 7 }); await strip('', 4, 0.6); await adv(0.35); await snap('eyes1'); await adv(0.6); await snap('eyes2'); },
  shooter: async () => { await start({ humans: ['home'] }); await until('walkup'); await strip('walk', 2, 1.2); await until('ready'); await strip('ready', 3, 0.3); await kick({ aim: [2.6, 1.7] }); await adv(0.4); await snap('run'); await adv(0.35); await snap('run2'); },
  keeper: async () => { await start({ humans: ['away'] }); await until('walkup'); await strip('walk', 2, 1.2); await until('ready'); await adv(0.6); await snap('ready'); await adv(1.6); await snap('wait'); },
  goal: async () => { await start(); await kick(GOAL); await until('live'); await until('reaction'); await strip('', 6, 0.38); if ((await page.evaluate(() => window.__M11.state().stage)) !== 'replay') await until('replay'); await strip('replay', 7, 0.5); },
  replaygoal: async () => { await start(); await kick(GOAL); await until('live'); await until('replay'); await strip('', 7, 0.5); },
  low: async () => { await start({ seed: 11 }); await kick(LOW); await until('live'); await until('reaction'); await strip('', 6, 0.38); },
  save: async () => { await start(); await kick(SAVE); await until('live'); await until('reaction'); await strip('', 6, 0.38); if ((await page.evaluate(() => window.__M11.state().stage)) === 'replay') await strip('replay', 6, 0.55); },
  miss: async () => { await start(); await kick(MISS); await until('live'); await until('reaction'); await strip('', 6, 0.38); if ((await page.evaluate(() => window.__M11.state().stage)) === 'replay') await strip('replay', 6, 0.55); },
  final: async () => { for (const clip of ['celebrate_fistpump', 'celebrate_kneeslide', 'celebrate_plane', 'celebrate_shush']) { await finale(clip); await strip(`${clip.slice(10)}-`, 4, 1.1); } },
  run: async () => { for (const clip of ['celebrate_plane', 'celebrate_kneeslide']) { await page.evaluate((c) => { window.__celebrate = c; }, clip); await start({ seed: 9 }); await kick(LOW); await until('live'); await until('reaction'); await adv(0.7, false); await strip(`${clip.slice(10)}-`, 4, 0.36); await page.evaluate(() => { delete window.__celebrate; }); } },
  plane: async () => { await finale('celebrate_plane'); await strip('', 4, 1.1); },
  finalkeeper: async () => { await start({ seed: 5 }); await decide('save'); await strip('', 4, 1.1); },
  replaysave: async () => { await start({ seed: 5 }); await decide('save', 'replay'); await strip('', 7, 0.5); },
  // The last instants of the replay of a save, for gloves on both sides, high and low, and for a ball that gets away.
  gloves: async () => {
    // Without drawing until the replay is at the gloves, then to its end.
    const ending = async (name) => {
      await adv(1.5, false);
      for (let n = 0; n < 12; n++) {
        await adv(0.1);
        if ((await page.evaluate(() => window.__M11.state().stage)) !== 'replay') break;
        await snap(`${name}${String(n).padStart(2, '0')}`);
      }
    };
    for (const [name, x, y, charge] of [['high', 2.3, 1.9, 0.6], ['low', -2.5, 0.4, 0.6], ['far', 3, 0.9, 0.7]]) {
      await start(); await kick({ aim: [x, y], charge, keeperDive: { x, y, at: 0.1 } }); await until('live'); await until('reaction');
      const stage = await page.evaluate(() => { for (let n = 0; n < 200 && window.__M11.state().stage === 'reaction'; n++) window.__M11.advance(1 / 60, 60, false); return window.__M11.state().stage; });
      if (stage === 'replay') await ending(name); else console.log(name, 'no replay');
    }
    await start({ seed: 5 }); await decide('save', 'replay'); await ending('catch');
  },
  replayside: async () => { await start({ seed: 5 }); await decide('goal', 'replay');
    // The director makes its second cut by itself: ask for the side camera after it, or that cut would replace it.
    for (let n = 0; n < 60 && await page.evaluate(() => window.__cam.active) === 'replayLow'; n++) await adv(0.05, false);
    await page.evaluate(() => window.__cam.shot('replaySide')); await strip('', 4, 0.45);
    const strays = index.filter((r) => r.file.startsWith('replayside') && r.shot !== 'replaySide');
    if (strays.length) throw new Error(`replayside shows ${strays[0].shot}`);
  },
  trophy: async () => {
    // Moments of the ceremony in seconds: takes the cup, lifts it, roars, shares it with the stand.
    await start({ mode: 'tournament', stakes: 1 }); await decide('goal'); await until('trophy');
    let now = 0;
    for (const t of [0.45, 0.9, 1.3, 1.6, 2, 2.9, 3.8, 5, 6.2, 8.6]) { await adv(t - now, false); now = t; await adv(1 / 60); await snap(t.toFixed(2)); }
  },
  // The last kick of a cup final: the heaviest walk-up of the game, then the view from which it is taken.
  heavy: async () => {
    await start({ humans: ['home'], mode: 'tournament', stakes: 1, difficulty: 'pro' });
    for (let n = 0; n < 9; n++) {
      await until('ready');
      const own = await page.evaluate(() => { const s = window.__M11.state(); return { kick: s.kick, pressure: s.pressure }; });
      if (own.kick >= 8) break;
      await kick(GOAL); await adv(0.6, false); await until('between'); await until('walkup');
      if ((await page.evaluate(() => window.__M11.state().kick)) >= 8) { await strip('walk', 5, 0.33); await until('ready'); await adv(0.7); await snap('ready'); return; }
    }
  },
  // The first two walk-ups of the shooter: from behind, then from the front for a moment.
  second: async () => {
    await start({ humans: ['home'] }); await until('ready'); await kick(GOAL); await adv(0.6, false); await until('between'); await until('ready');
    await adv(0.6, false); await until('between'); await until('walkup'); await strip('walk', 5, 0.33);
  },
  // From the strike until the cut to whoever celebrates, with the keeper diving to the side of the ball.
  follow: async () => {
    await start(); await kick({ aim: [-2.7, 1.3], charge: 0.8, keeperDive: { x: -1.9, y: 1, at: 0.05 } }); await struck();
    await strip('left', 6, 0.16);
    await start(); await kick({ aim: [2.7, 0.5], charge: 0.8, keeperDive: { x: 1.9, y: 0.5, at: 0.05 } }); await struck();
    await strip('right', 6, 0.16);
  },
  // The other half of the match: the rival's kick from the run to the picture after it, dived at.
  dive: async () => {
    await start({ humans: ['away'] }); await kick({ aim: [2.2, 1.2], charge: 0.7, keeperDive: { x: -2.1, y: 1.2, at: 0.05 } }); await until('live'); await adv(0.5); await snap('run'); await struck();
    await strip('', 7, 0.16);
  },
  // From the ball in the net to whoever acts: an ordinary goal, then the goal and the miss that end a match.
  moment: async () => {
    await start({ humans: ['home'] }); await until('ready'); await kick({ aim: [2.7, 1.3], charge: 0.8, keeperDive: { x: -1.9, y: 1, at: 0.05 } }); await until('reaction'); await strip('goal', 11, 0.2);
  },
  deciding: async () => { await start({ seed: 5 }); await decide('goal', 'reaction'); await strip('', 13, 0.24); },
  losing: async () => { await start({ seed: 5 }); await decide('miss', 'reaction'); await strip('', 13, 0.24); },
  saving: async () => { await start({ seed: 5 }); await decide('save', 'reaction'); await strip('', 9, 0.24); },
  hero: async () => {
    await page.evaluate(async () => { await window.__M11.goto('title'); await window.__M11.goto('customize'); }); await adv(1.2); await snap('body');
    const at = { subject: { x: -0.9, y: 0, z: 13.4 }, side: 1 };
    await ask('portraitHead', { ...at, blend: 0.6 }, 1); await snap('head'); await ask('portraitFeet', { ...at, blend: 0.6 }, 1); await snap('feet');
  },
  cup: async () => { await page.evaluate(() => { window.__M11.tournament.start('vca', 'pro'); }); await adv(1.4); await snap(''); },
};
/** A match won by a chosen celebration: the captain takes the deciding kick. */
async function finale(clip) {
  await page.evaluate((c) => { window.__celebrate = c; }, clip);
  await start({ seed: 5 });
  await decide('goal');
  await page.evaluate(() => { delete window.__celebrate; });
}

for (const name of list ? list.split(',') : Object.keys(scenes)) {
  const t = Date.now();
  scene = name;
  await scenes[name]();
  console.log(name, `${Date.now() - t} ms`);
}
writeFileSync(join(out, `index-${list.replaceAll(',', '_') || 'all'}.json`), JSON.stringify(index, null, 1));
await browser.close();
