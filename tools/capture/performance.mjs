/**
 * Performance report: `node tools/capture/performance.mjs [--matches 4] [--quality high] [--size 640x360] [--gpu] [--skip-build] [--sites 12] [--out file]`.
 * Writes quality/reports/performance.json unless `--out` says otherwise. Everything measured on a software renderer is labelled as such: CPU time, draw calls,
 * triangles, memory and bundle size are real, frame rate is NOT.
 */
import { execFileSync, execSync } from 'node:child_process';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { cpus, loadavg } from 'node:os';
import path from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { launch, openGame, parseArgs, ROOT, serve } from './harness.mjs';

const args = parseArgs();
// CPU cost, draw calls and memory do not depend on the size of the picture; a software renderer does. Use a real size with --gpu.
const [width, height] = String(args.size ?? '640x360').split('x').map(Number);
const matches = Math.max(1, Number(args.matches ?? 4));
const quality = String(args.quality ?? 'high');
/** Soft limits. The report states them; people decide. */
const BUDGET = { drawCalls: 150, triangles: 900_000, simMs: 1, frameMs: 6, allocPerFrame: 2048, heapGrowthPerMatch: 100_000, jsGzip: 420_000 };
const TICK = 1 / 60;

/** Files of `dist` by kind, raw and compressed. */
async function bundle() {
  const dist = path.join(ROOT, 'dist');
  if (!args['skip-build']) execFileSync('npx', ['vite', 'build', '--bypass-lock', '--logLevel', 'error'], { cwd: ROOT, stdio: 'inherit' });
  const files = [];
  const walk = async (dir) => { for (const e of await readdir(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) await walk(f); else files.push(f); } };
  try { await stat(dist); await walk(dist); } catch { return null; }
  const kinds = {};
  for (const f of files) {
    const ext = path.extname(f).slice(1) || 'other';
    const data = await readFile(f);
    const k = (kinds[ext] ??= { files: 0, bytes: 0, gzip: 0, brotli: 0 });
    k.files++; k.bytes += data.length;
    if (/js|css|html|json|svg/.test(ext)) { k.gzip += gzipSync(data).length; k.brotli += brotliCompressSync(data).length; } else { k.gzip += data.length; k.brotli += data.length; }
  }
  return { kinds, totalBytes: Object.values(kinds).reduce((a, k) => a + k.bytes, 0), totalTransfer: Object.values(kinds).reduce((a, k) => a + k.brotli, 0) };
}

/** Play a whole match without drawing; both roles scripted. */
const playMatch = (page, seed) => page.evaluate(async ([s, dt]) => {
  const api = window.__M11;
  await api.startMatch({ humans: ['home', 'away'], firstShooter: 'home', seed: s });
  let kicks = 0;
  for (let i = 0; i < 60 && api.state().screen === 'match'; i++) {
    if (api.state().stage === 'ready') {
      const x = i % 3 === 0 ? -2.6 : 2.6;
      api.playKick({ aim: [x, 1.2], charge: 0.9, keeperDive: { x: i % 2 ? x : -x, y: 1, at: 0.05 } });
      kicks++;
    }
    for (let t = 0; t < 14; t += 0.1) { api.advance(0.1, 1 / dt, false); if (api.state().screen !== 'match' || (t > 3 && api.state().stage === 'ready')) break; }
  }
  api.advance(0.2);
  return kicks;
}, [seed, TICK]);

const report = {
  date: new Date().toISOString(), commit: (() => { try { return execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim(); } catch { return 'unknown'; } })(),
  size: `${width}x${height}`, quality, machine: { cores: cpus().length, load: Number(loadavg()[0].toFixed(1)) }, budget: BUDGET,
};
report.bundle = await bundle();

const server = await serve();
const browser = await launch({ gpu: args.gpu === true });
try {
  const t0 = Date.now();
  const page = await openGame(browser, server.url, { width, height, query: { quality } });
  const { gpu, software } = await page.evaluate(() => window.__M11.stats());
  report.renderer = gpu;
  report.gpuFps = software ? 'NOT MEASURED (software renderer: no GPU in this environment)' : null;
  report.readyMs = { value: Date.now() - t0, note: 'development server, uncompressed modules' };
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('HeapProfiler.enable');
  const heap = async (collect) => { if (collect) await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize; };

  // Scenes
  report.scenes = {};
  const scene = async (name, prepare) => {
    await prepare();
    // Median: other programs on the machine disturb single frames, not half of them.
    const { p50, p95, s } = await page.evaluate(() => {
      const ms = [];
      for (let i = 0; i < 40; i++) { const t = performance.now(); window.__M11.advance(1 / 60); ms.push(performance.now() - t); }
      ms.sort((a, b) => a - b);
      return { p50: ms[20], p95: ms[38], s: window.__M11.stats() };
    });
    report.scenes[name] = { drawCalls: s.drawCalls, triangles: s.triangles, cpuFrameMs: Number(p50.toFixed(2)), cpuFrameP95: Number(p95.toFixed(2)), cpuSimMs: Number(s.simMs.toFixed(3)) };
  };
  await scene('menu', async () => undefined);
  await scene('kickerView', () => page.evaluate(async () => { await window.__M11.startMatch({ humans: ['home', 'away'], firstShooter: 'home' }); window.__M11.until('ready'); }));
  await scene('keeperView', () => page.evaluate(async () => { await window.__M11.startMatch({ humans: ['away'], firstShooter: 'home' }); window.__M11.until('ready'); }));

  // Allocation in the hot path, simulation and views without drawing, in the three phases a player goes through. The kick and
  // what follows allocate more than the wait, so a figure of the wait alone says little.
  const place = (n) => `${n.callFrame.functionName || '(anonymous)'} ${n.callFrame.url.replace(/^.*?\/(src|node_modules)\//, '$1/').replace(/\?.*$/, '')}:${n.callFrame.lineNumber + 1}`;
  const bump = (map, key, bytes) => map.set(key, (map.get(key) ?? 0) + bytes);
  // Built-ins and libraries are charged to the game code that called them; that is who can change it.
  const visit = (into, node, owner, area) => {
    const own = /\/src\/([^/]+)\//.exec(node.callFrame.url);
    const mine = own ? place(node) : owner;
    const folder = own ? own[1] : area;
    if (node.selfSize > 0) {
      bump(into.sites, own ? mine : `${node.callFrame.functionName || '(native)'} <- ${mine}`, node.selfSize);
      bump(into.areas, folder, node.selfSize);
      into.bytes += node.selfSize;
    }
    for (const c of node.children) visit(into, c, mine, folder);
  };
  const phases = {};
  /** Run `step` in the page (it returns the frames it advanced) and charge what it allocates to a phase. */
  const sample = async (phase, step) => {
    const into = (phases[phase] ??= { frames: 0, bytes: 0, sites: new Map(), areas: new Map() });
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 512, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    into.frames += await step();
    const { profile } = await cdp.send('HeapProfiler.stopSampling');
    visit(into, profile.head, '(browser)', 'browser');
  };
  /** Advance frame by frame until a stage begins. Asking for the state would allocate, so the stage comes from an event. */
  const reach = (stages) => page.evaluate((wanted) => {
    const api = window.__M11;
    let there = false, frames = 0;
    const off = api.on('match:stage', (e) => { if (wanted.includes(e.stage)) there = true; });
    for (; !there && frames < 2400; frames++) api.advance(1 / 60, 60, false);
    off();
    return frames;
  }, stages);
  const kick = (i) => page.evaluate((n) => { const x = n % 3 === 0 ? -2.6 : 2.6; window.__M11.playKick({ aim: [x, 1.2], charge: 0.9, keeperDive: { x: n % 2 ? x : -x, y: 1, at: 0.05 } }); }, i);
  await page.evaluate(() => window.__M11.startMatch({ humans: ['home', 'away'], firstShooter: 'home', seed: 40 }));
  // The first kicks compile the code and build what is seen for the first time.
  for (let i = 0; i < 8; i++) {
    const warm = i >= 3;
    if (!warm) { await reach(['ready']); await kick(i); await reach(['reaction']); await reach(['walkup', 'final']); continue; }
    await reach(['ready']);
    await sample('wait', () => page.evaluate(() => { window.__M11.advance(4, 60, false); return 240; }));
    await kick(i);
    await sample('kick', () => reach(['reaction']));
    await sample('reaction', () => reach(['walkup', 'final']));
    if (await page.evaluate(() => window.__M11.state().stage === 'final')) break;
  }
  const perFrame = (map, n, frames) => [...map].sort((x, y) => y[1] - x[1]).slice(0, n).map(([key, bytes]) => ({ key, bytesPerFrame: Math.round(bytes / frames) }));
  report.allocation = {
    note: 'no drawing; sampled, so small figures are approximate',
    phases: Object.fromEntries(Object.entries(phases).map(([name, p]) => [name, {
      frames: p.frames, bytesPerFrame: Math.round(p.bytes / p.frames),
      byArea: Object.fromEntries(perFrame(p.areas, 20, p.frames).map((r) => [r.key, r.bytesPerFrame])), top: perFrame(p.sites, args.sites ? Number(args.sites) : 12, p.frames),
    }])),
  };

  // Leaks: the same list of matches twice. New faces and kits are built the first time they appear, so the first round may
  // grow; the second one shows nothing new and every extra object or byte in it is a leak.
  report.matches = [];
  for (let i = 0; i < matches * 2; i++) {
    const t = Date.now();
    const kicks = await playMatch(page, 100 + (i % matches));
    const s = await page.evaluate(() => window.__M11.stats());
    report.matches.push({ round: i < matches ? 1 : 2, kicks, wallMs: Date.now() - t, heapBytes: await heap(true), geometries: s.geometries, textures: s.textures, programs: s.programs });
  }
  const [warm, last] = [report.matches[matches - 1], report.matches.at(-1)];
  report.heapGrowthPerMatch = Math.round((last.heapBytes - warm.heapBytes) / matches);
  report.gpuGrowth = Object.fromEntries(['geometries', 'textures', 'programs'].map((k) => [k, last[k] - warm[k]]));
  report.problems = [...new Set(page.problems)];
} finally {
  await browser.close();
  await server.close();
}

const worst = (key) => Math.max(...Object.values(report.scenes).map((s) => s[key]));
report.withinBudget = {
  drawCalls: worst('drawCalls') <= BUDGET.drawCalls, triangles: worst('triangles') <= BUDGET.triangles, simMs: worst('cpuSimMs') <= BUDGET.simMs, frameMs: worst('cpuFrameMs') <= BUDGET.frameMs,
  allocation: Object.values(report.allocation.phases).every((p) => p.bytesPerFrame <= BUDGET.allocPerFrame), heap: report.heapGrowthPerMatch <= BUDGET.heapGrowthPerMatch,
  gpuObjects: Object.values(report.gpuGrowth).every((n) => n <= 0),
  bundle: report.bundle === null || report.bundle.kinds.js.gzip <= BUDGET.jsGzip,
};
const out = path.resolve(ROOT, String(args.out ?? 'quality/reports/performance.json'));
await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, `${JSON.stringify(report, null, 2)}\n`);

console.log(`Renderer: ${report.renderer}`);
console.log(`Machine: ${report.machine.cores} cores, load ${report.machine.load}${report.machine.load > report.machine.cores ? ' (busy: CPU times are pessimistic)' : ''}`);
console.log(`GPU FPS: ${report.gpuFps ?? 'real GPU present; use the browser profiler for frame rate'}`);
console.table(report.scenes);
for (const [phase, p] of Object.entries(report.allocation.phases)) {
  console.log(`Allocation, ${phase}: ${p.bytesPerFrame} bytes/frame`, p.byArea);
  console.table(p.top);
}
console.table(report.matches);
if (report.bundle) console.table(report.bundle.kinds);
console.log('Within budget:', report.withinBudget);
if (report.problems.length) console.error('Console problems:', report.problems);
process.exit(report.problems.length ? 1 : 0);
