/**
 * Performance report: `node tools/capture/performance.mjs [--matches 4] [--quality high] [--size 640x360] [--gpu] [--skip-build]`.
 * Writes quality/reports/performance.json. Everything measured on a software renderer is labelled as such: CPU time, draw calls,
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
const BUDGET = { drawCalls: 180, triangles: 1_100_000, simMs: 1, frameMs: 6, allocPerFrame: 2048, heapGrowthPerMatch: 100_000, jsGzip: 420_000 };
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

  // Allocation in the hot path: simulation and views without drawing, then with it.
  await page.evaluate(async () => { await window.__M11.startMatch({ humans: ['home', 'away'], firstShooter: 'home' }); window.__M11.until('ready'); window.__M11.advance(5, 60, false); });
  await cdp.send('HeapProfiler.startSampling', { samplingInterval: 512, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  const FRAMES = 1200;
  await page.evaluate(([n]) => window.__M11.advance(n / 60, 60, false), [FRAMES]);
  const { profile } = await cdp.send('HeapProfiler.stopSampling');
  const sites = new Map();
  const areas = new Map();
  let allocated = 0;
  const place = (n) => `${n.callFrame.functionName || '(anonymous)'} ${n.callFrame.url.replace(/^.*?\/(src|node_modules)\//, '$1/').replace(/\?.*$/, '')}:${n.callFrame.lineNumber + 1}`;
  const bump = (map, key, bytes) => map.set(key, (map.get(key) ?? 0) + bytes);
  // Built-ins and libraries are charged to the game code that called them; that is who can change it.
  const visit = (node, owner, area) => {
    const own = /\/src\/([^/]+)\//.exec(node.callFrame.url);
    const mine = own ? place(node) : owner;
    const folder = own ? own[1] : area;
    if (node.selfSize > 0) {
      bump(sites, own ? mine : `${node.callFrame.functionName || '(native)'} <- ${mine}`, node.selfSize);
      bump(areas, folder, node.selfSize);
      allocated += node.selfSize;
    }
    for (const c of node.children) visit(c, mine, folder);
  };
  visit(profile.head, '(browser)', 'browser');
  const perFrame = (map, n) => [...map].sort((x, y) => y[1] - x[1]).slice(0, n).map(([key, bytes]) => ({ key, bytesPerFrame: Math.round(bytes / FRAMES) }));
  report.allocation = {
    frames: FRAMES, bytesPerFrame: Math.round(allocated / FRAMES), note: 'waiting for the kick, no drawing; sampled, so small figures are approximate',
    byArea: Object.fromEntries(perFrame(areas, 20).map((r) => [r.key, r.bytesPerFrame])), top: perFrame(sites, 12),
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
  allocation: report.allocation.bytesPerFrame <= BUDGET.allocPerFrame, heap: report.heapGrowthPerMatch <= BUDGET.heapGrowthPerMatch,
  gpuObjects: Object.values(report.gpuGrowth).every((n) => n <= 0),
  bundle: report.bundle === null || report.bundle.kinds.js.gzip <= BUDGET.jsGzip,
};
const out = path.join(ROOT, 'quality/reports');
await mkdir(out, { recursive: true });
await writeFile(path.join(out, 'performance.json'), `${JSON.stringify(report, null, 2)}\n`);

console.log(`Renderer: ${report.renderer}`);
console.log(`Machine: ${report.machine.cores} cores, load ${report.machine.load}${report.machine.load > report.machine.cores ? ' (busy: CPU times are pessimistic)' : ''}`);
console.log(`GPU FPS: ${report.gpuFps ?? 'real GPU present; use the browser profiler for frame rate'}`);
console.table(report.scenes);
console.log(`Allocation: ${report.allocation.bytesPerFrame} bytes/frame`, report.allocation.byArea);
console.table(report.allocation.top);
console.table(report.matches);
if (report.bundle) console.table(report.bundle.kinds);
console.log('Within budget:', report.withinBudget);
if (report.problems.length) console.error('Console problems:', report.problems);
process.exit(report.problems.length ? 1 : 0);
