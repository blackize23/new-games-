/**
 * Frame sequences of every effect in the real game, from any version of it, with what is needed to measure them.
 *   node tools/lab/effects-capture.mjs --out <folder> --only strike,corner [--tree <checkout>] [--size 960x540] [--quality medium] [--stadium caldera] [--calm] [--hud]
 * Each scene leaves `<scene>-NN.jpg` in the order of capture and a line in `index.json`: for every picture the rectangles of the stand
 * over the crossbar and of the far half of the goal mouth, in pixels, so that light on the stand can be compared between two frames, and the contacts of that frame.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { parseArgs } = await import('../capture/harness.mjs');
const args = parseArgs();
const tree = path.resolve(String(args.tree ?? '.')), out = path.resolve(String(args.out ?? 'quality/captures/effects/tmp'));
const [width, height] = String(args.size ?? '960x540').split('x').map(Number);
const stadium = String(args.stadium ?? 'caldera');
const { launch, openGame, serve } = await import(pathToFileURL(path.join(tree, 'tools/capture/harness.mjs')).href);

const flying = (s) => s.snapshot?.phase === 'flight' || s.snapshot?.phase === 'settled';
const touched = (s) => s.snapshot?.keeper.touch !== null || s.stage === 'reaction';
const settled = (s) => s.snapshot?.outcome !== null;
const rung = (s) => (s.snapshot?.phase === 'flight' && s.snapshot.ball.vel.z > -6 && s.snapshot.time > 0) || s.stage === 'reaction';
const landed = (s) => s.snapshot?.keeper.phase === 'land' || s.stage === 'replay';
/** Frames between pictures. The first ones are the frames before the moment; `hits` in the index tells what happened in each. */
const HIT = [1, 1, 1, 1, 1, 1, 2, 3, 5, 8, 12], FLIGHT = [2, 2, 3, 4, 5, 5, 6, 6, 6, 6, 8];
const low = { x: -2.4, y: 0.4, at: 0.05 }, there = { x: 2.6, y: 1.1, at: 0.1 };
const top = { aim: [3.25, 2.05], charge: 0.9, keeperDive: low };

/** Kicks: script, moment, frames between pictures, match. */
const KICKS = {
  strike: [{ aim: [2.7, 1.4], charge: 0.9, keeperDive: low }, flying, HIT],
  good: [{ aim: [2.6, 0.9], charge: 0.7, keeperDive: low }, flying, HIT],
  flight: [{ aim: [2.7, 1.4], charge: 0.9, keeperDive: low }, flying, FLIGHT],
  curl: [{ aim: [-1.5, 1.2], final: [2.9, 1.5], charge: 0.78, keeperDive: low }, flying, FLIGHT],
  panenka: [{ aim: [0.2, 1.2], charge: 0.88, panenka: true, keeperDive: { x: 2.4, y: 0.8, at: -0.1 } }, flying, [1, 8, 10, 10, 10, 10, 10, 12, 12]],
  corner: [top, settled, HIT],
  net: [{ aim: [1.9, 1.0], charge: 0.9, keeperDive: low }, settled, HIT],
  save: [{ aim: [2.6, 1.1], charge: 0.72, keeperDive: there }, touched, HIT],
  catch: [{ aim: [2.1, 0.9], charge: 0.62, keeperDive: { x: 2.1, y: 0.9, at: 0.18 } }, touched, HIT],
  keeperFlight: [{ aim: [2.6, 1.1], charge: 0.9, keeperDive: there }, flying, FLIGHT, { humans: ['away'] }],
  keeperTouch: [{ aim: [2.6, 1.1], charge: 0.72, keeperDive: there }, touched, HIT, { humans: ['away'] }],
  land: [{ aim: [2.6, 1.1], charge: 0.72, keeperDive: { x: 2.9, y: 0.5, at: 0.05 } }, landed, HIT],
  post: [{ aim: [3.66, 1.1], charge: 0.9, keeperDive: low }, rung, HIT],
  bar: [{ aim: [0.9, 2.49], charge: 0.9, keeperDive: low }, rung, HIT],
};

/** Everything else: [match, how to get there, frames between pictures]. */
const STORIES = {
  goal: [{ stakes: 0.1 }, (g) => g.play(KICKS.net[0], 'reaction'), [6, 12, 12, 12, 14, 16, 16, 20]],
  party: [{ stakes: 1 }, (g) => g.play(top, 'reaction'), [6, 12, 12, 12, 14, 16, 16, 20]],
  replayGoal: [{}, (g) => g.play(top, 'replay'), [2, 18, 14, 10, 10, 12, 14, 18, 18]],
  replaySave: [{}, (g) => g.play(KICKS.catch[0], 'replay'), [2, 18, 14, 10, 10, 12, 14, 18, 18]],
  /** The strike from beside the ball. */
  matter: [{}, (g) => g.play(top, 'replay'), [44, 3, 2, 2, 2, 2, 3, 4, 6, 8, 10]],
  slide: [{ stakes: 1 }, (g) => g.slide(), [1, 2, 3, 4, 6, 8, 12, 16]],
  decisive: [{ mode: 'tournament', stakes: 1, seed: 5 }, (g) => g.decide(null), HIT],
  final: [{ mode: 'tournament', stakes: 1, seed: 5 }, (g) => g.decide('final'), [4, 20, 10, 14, 24, 30, 40, 40]],
  trophy: [{ mode: 'tournament', stakes: 1, seed: 5 }, (g) => g.decide('trophy'), [6, 24, 30, 40, 50, 60, 60, 60]],
};

/** Runs in the page: the drivers of a scene. */
function driver() {
  const api = window.__M11;
  let winning = false, hits = [];
  for (const name of ['kick:strike', 'keeper:touch', 'ball:post', 'ball:net', 'kick:outcome', 'kicker:slide']) api.on(name, () => hits.push(name));
  api.on('match:kickSetup', (k) => { winning = k.matchPoint === 'score-wins'; });
  const rect = (points) => {
    const p = points.map(([x, y, z]) => api.project(x, y, z));
    if (p.some((q) => !q)) return null;
    const xs = p.map((q) => ((q.x + 1) / 2) * innerWidth), ys = p.map((q) => ((1 - q.y) / 2) * innerHeight);
    const clip = (v, max) => Math.min(max, Math.max(0, Math.round(v)));
    return [clip(Math.min(...xs), innerWidth), clip(Math.min(...ys), innerHeight), clip(Math.max(...xs), innerWidth), clip(Math.max(...ys), innerHeight)];
  };
  window.fxLab = {
    /** One frame before `test` holds. The game cannot go back, so the moment is found by playing the same kick twice. */
    stepTo(code) {
      const ok = new Function('s', `return (${code})(s)`);
      let n = 0;
      while (n < 900 && !ok(api.state())) { api.advance(1 / 60, 60, false); n++; }
      return n;
    },
    skip(n) { for (let i = 0; i < n; i++) api.advance(1 / 60, 60, false); api.advance(0); hits = []; },
    play(script, stage) { api.until('ready'); api.playKick(script); return api.until(stage); },
    toSlide(script) {
      window.fxLab.play(script, 'reaction');
      hits = [];
      for (let i = 0; i < 150 && !hits.includes('kicker:slide'); i++) api.advance(1 / 60, 60, false);
      api.advance(0);
      return hits.includes('kicker:slide');
    },
    /** Play until the home side wins and stop in `stage`; with no stage, stop on the frame before the winning ball goes in. */
    decide(stage) {
      const good = { aim: [2.9, 1.9], charge: 0.9, keeperDive: { x: -1.6, y: 0.8, at: 0.05 } }, bad = { aim: [2.6, 1.1], charge: 0.72, keeperDive: { x: 2.6, y: 1.1, at: 0.1 } };
      for (let n = 0; n < 5000; n++) {
        const s = api.state();
        if (stage && s.stage === stage && s.score.winner) { api.advance(0); return stage; }
        if (s.screen !== 'match') return s.screen;
        if (s.stage === 'ready') {
          api.playKick(s.kick % 2 === 1 && s.kick < 4 ? bad : good);
          if (!stage && winning) {
            for (let i = 0; i < 400; i++) {
              const b = api.state().snapshot.ball;
              if (b.vel.z < -1 && b.pos.z + b.vel.z / 60 < -0.05) break;
              api.advance(1 / 60, 60, false);
            }
            api.advance(0);
            return 'decisive';
          }
          api.advance(0.6, 60, false);
        }
        api.advance(0.05, 60, false);
      }
      return 'timeout';
    },
    regions: () => ({ hits: hits.splice(0), stand: rect([[-6, 2.75, 0], [6, 2.75, 0], [-6, 6, 0], [6, 6, 0]]), mouth: rect([[-3.4, 1.35, 0], [-0.8, 1.35, 0], [-3.4, 2.3, 0], [-0.8, 2.3, 0]]) }),
    note: () => { const t = api.stats(), s = api.state(), o = s.snapshot?.outcome; return `${t.drawCalls} draws ${t.triangles} tris ${s.stage} ${o ? `${o.kind}${o.topCorner ? ' topCorner' : ''} ${o.timing} touch=${o.touch}` : ''}`; },
  };
}

const wanted = String(args.only ?? 'strike').split(',');
const index = {};
await mkdir(out, { recursive: true });
const server = await serve();
const browser = await launch();
try {
  const page = await openGame(browser, server.url, { width, height, query: { quality: String(args.quality ?? 'medium'), screen: 'title' } });
  page.setDefaultTimeout(180_000);
  await page.evaluate((reducedMotion) => window.__M11.settings({ lang: 'es', reducedMotion }), args.calm === true);
  if (!args.hud) await page.addStyleTag({ content: '#ui, #hud { visibility: hidden !important; } #ui *, #hud * { visibility: hidden !important; }' });
  await page.evaluate(driver);
  const start = (setup) => page.evaluate((s) => window.__M11.startMatch(s), { stadium, humans: ['home', 'away'], firstShooter: 'home', seed: 7, stakes: 0.4, ...setup });
  const story = { play: (script, stage) => page.evaluate(([k, s]) => window.fxLab.play(k, s), [script, stage]), decide: (stage) => page.evaluate((s) => window.fxLab.decide(s), stage), slide: async () => {
    // Not every goal is celebrated on the knees: try matches until one is.
    for (let seed = 1; seed < 14; seed++) {
      await start({ stakes: 1, seed });
      if (await page.evaluate((k) => window.fxLab.toSlide(k), top)) return;
    }
    console.log('slide: nobody went down on his knees');
  } };
  for (const scene of wanted) {
    const began = Date.now();
    let gaps;
    if (KICKS[scene]) {
      const [script, moment, frames, setup] = KICKS[scene];
      gaps = frames;
      const ready = async () => { await start(setup ?? {}); await page.evaluate((k) => { window.__M11.until('ready'); window.__M11.playKick(k); }, script); };
      await ready();
      const n = await page.evaluate((c) => window.fxLab.stepTo(c), moment.toString());
      await ready();
      // The freeze of the strike keeps the ball on the ground for four more frames.
      await page.evaluate((k) => window.fxLab.skip(k), n - (moment === flying ? 7 : 3));
    } else {
      const [setup, go, frames] = STORIES[scene];
      gaps = frames;
      await start(setup);
      await go(story);
    }
    const rows = [];
    let note = '';
    for (let k = 0; k <= gaps.length; k++) {
      if (k > 0) await page.evaluate((n) => window.__M11.advance(n / 60, 60), gaps[k - 1]);
      const file = `${scene}-${String(k).padStart(2, '0')}.jpg`;
      await page.screenshot({ path: path.join(out, file), type: 'jpeg', quality: 90 });
      rows.push({ file, ...(await page.evaluate(() => window.fxLab.regions())) });
      if (k === 2) note = await page.evaluate(() => window.fxLab.note());
    }
    index[scene] = rows;
    console.log(scene, `${Date.now() - began} ms`, note);
  }
  if (page.problems.length) console.log([...new Set(page.problems)].slice(0, 6).map((p) => p.slice(0, 900)).join('\n'));
} finally {
  await browser.close();
  await server.close();
}
await writeFile(path.join(out, 'index.json'), JSON.stringify(index));
