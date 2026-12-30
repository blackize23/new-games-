/**
 * The same moments from any version of the game, for blind pairs: same seed, same script, same clock, same quality.
 *   node tools/compare/scenes.mjs --tree <checkout> --out <folder> [--only kicker,save] [--size 1280x720] [--quality high] [--seed 7]
 * The interface is hidden unless the scene is about it, so that scores and words do not tell the versions apart. Pictures that keep a
 * recognisable mark say so in `scenes.json`: pass it on with `npm run compare -- --marks`.
 */
import { execSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { parseArgs } = await import('../capture/harness.mjs');
const args = parseArgs();
const tree = path.resolve(String(args.tree ?? '.'));
const out = path.resolve(String(args.out ?? 'quality/captures/blind'));
const [width, height] = String(args.size ?? '1280x720').split('x').map(Number);
const seed = Number(args.seed ?? 7);
const PATIENCE = 180_000;
// The server and the page helpers of that version: it is judged with its own files.
const { launch, openGame, serve } = await import(pathToFileURL(path.join(tree, 'tools/capture/harness.mjs')).href);

const run = (page, stadium, kick, stop) => page.evaluate(async ([ground, script, where, s]) => {
  const api = window.__M11;
  await api.startMatch({ humans: ['home', 'away'], firstShooter: 'home', stadium: ground, seed: s });
  if (!script) { api.until('ready'); api.advance(where.wait); return; }
  api.until('ready');
  api.playKick(script);
  if (where.stage) { api.until(where.stage); api.advance(where.wait); return; }
  // Step without drawing until the ball has flown that long, then draw a little so that trails and particles exist.
  let struck = null;
  for (let i = 0; i < 900; i++) {
    const snap = api.state().snapshot;
    if (snap?.phase === 'flight') { struck ??= snap.time; if (snap.time - struck >= where.flown - 0.1) break; }
    api.advance(1 / 120, 120, false);
  }
  api.advance(0.1, 60);
}, [stadium, kick, stop, seed]);

/** `marks`: what could give the version away. */
const SCENES = {
  kicker: { marks: [], play: (p) => run(p, 'caldera', null, { wait: 0.9 }) },
  harbor: { marks: [], play: (p) => run(p, 'harbor', null, { wait: 0.9 }) },
  rooftop: { marks: [], play: (p) => run(p, 'rooftop', null, { wait: 0.9 }) },
  net: { marks: [], play: (p) => run(p, 'caldera', { aim: [3.25, 2.05], charge: 0.9, keeperDive: { x: -2.4, y: 1, at: 0 } }, { stage: 'reaction', wait: 1 / 30 }) },
  celebration: { marks: [], play: (p) => run(p, 'caldera', { aim: [3.25, 2.05], charge: 0.9, keeperDive: { x: -2.4, y: 1, at: 0 } }, { stage: 'reaction', wait: 1.6 }) },
  save: { marks: [], play: (p) => run(p, 'caldera', { aim: [2.1, 0.9], charge: 0.62, keeperDive: { x: 2.1, y: 0.9, at: 0.18 } }, { stage: 'reaction', wait: 1 / 30 }) },
  menu: { marks: ['logo'], interface: true, play: (p) => p.evaluate(() => { window.__M11.advance(2.5); }) },
  hud: { marks: ['hud'], interface: true, play: (p) => run(p, 'caldera', null, { wait: 0.9 }) },
};

const wanted = typeof args.only === 'string' ? args.only.split(',') : Object.keys(SCENES);
const unknown = wanted.filter((s) => !SCENES[s]);
if (unknown.length) { console.error(`Unknown scene: ${unknown.join(', ')}. Available: ${Object.keys(SCENES).join(', ')}`); process.exit(2); }

await mkdir(out, { recursive: true });
const commit = execSync('git rev-parse --short HEAD', { cwd: tree }).toString().trim();
const server = await serve();
const browser = await launch();
// On a busy machine without a GPU the first picture in high quality takes about half a minute: the usual 30 s are not enough.
const newContext = browser.newContext.bind(browser);
browser.newContext = async (options) => { const c = await newContext(options); c.setDefaultTimeout(PATIENCE); c.setDefaultNavigationTimeout(PATIENCE); return c; };
const index = { commit, size: `${width}x${height}`, seed, scenes: {}, problems: [] };
try {
  for (const name of wanted) {
    const scene = SCENES[name];
    const page = await openGame(browser, server.url, { width, height, query: { quality: String(args.quality ?? 'high'), seed: String(seed) } });
    if (!scene.interface) await page.addStyleTag({ content: '#ui, #hud { visibility: hidden !important; } #ui *, #hud * { visibility: hidden !important; }' });
    try {
      await scene.play(page);
      await page.screenshot({ path: path.join(out, `${name}.png`) });
      index.scenes[name] = { marks: scene.marks, outcome: await page.evaluate(() => window.__M11.state().snapshot?.outcome?.kind ?? null) };
      console.log(`  ${name}`);
    } catch (e) { index.problems.push(`${name}: ${e.message ?? e}`); console.error(`  ${name} FAILED: ${e.message ?? e}`); }
    index.problems.push(...page.problems.map((p) => `${name}: ${p.slice(0, 300)}`));
    await page.context().close();
  }
} finally {
  await browser.close();
  await server.close();
}
await writeFile(path.join(out, 'scenes.json'), `${JSON.stringify(index, null, 2)}\n`);
console.log(`${Object.keys(index.scenes).length} scenes of ${commit}${index.problems.length ? `, ${index.problems.length} PROBLEMS` : ''}`);
process.exit(index.problems.length ? 1 : 0);
