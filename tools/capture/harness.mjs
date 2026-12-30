/**
 * Shared plumbing of the capture, performance and test tools: a private game server and a Chromium page with the
 * deterministic clock. Every run gets its own server (own port, own dependency cache, no file watching), so it neither
 * disturbs a dev server that is already open nor reloads in the middle of a session while somebody edits files.
 */
import { readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer, preview } from 'vite';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** Software GL works everywhere, including containers without a GPU. */
export const CHROMIUM_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'];

/** Dependency caches of the servers, one folder per process: two that share one overwrite each other's modules. */
const CACHES = path.join(ROOT, 'node_modules/.vite-tools');

/** Forget the caches of processes that are gone (killed ones cannot clean up). */
async function sweepCaches() {
  for (const name of await readdir(CACHES).catch(() => [])) {
    let alive = false;
    if (/^\d+$/.test(name)) try { process.kill(Number(name), 0); alive = true; } catch (e) { alive = e.code === 'EPERM'; }
    // `deps*` belongs to servers started before every process had its own folder.
    if (!alive && !name.startsWith('deps')) await rm(path.join(CACHES, name), { recursive: true, force: true });
  }
}

/** Start a server for the sources, or for `dist/` when `built` is set. */
export async function serve({ port = 0, built = false } = {}) {
  const common = { root: ROOT, logLevel: 'error', clearScreen: false };
  if (built) {
    const s = await preview({ ...common, preview: { port: port || 4390, strictPort: port !== 0, host: '127.0.0.1' } });
    return { url: s.resolvedUrls.local[0], close: () => s.close() };
  }
  await sweepCaches();
  const cacheDir = path.join(CACHES, String(process.pid));
  const s = await createServer({
    ...common,
    cacheDir,
    server: { port: port || 5390, strictPort: port !== 0, host: '127.0.0.1', hmr: false, watch: null },
  });
  await s.listen();
  return { url: s.resolvedUrls.local[0], close: async () => { await s.close(); await rm(cacheDir, { recursive: true, force: true }); } };
}

/** Launch Chromium. `gpu: true` keeps the machine's real GPU. */
export function launch({ gpu = false } = {}) {
  return chromium.launch({ args: gpu ? ['--ignore-gpu-blocklist', '--mute-audio'] : CHROMIUM_ARGS });
}

/** Open the game, wait for `__M11.ready` and collect every console problem in `page.problems`. */
export async function openGame(browser, base, { width = 960, height = 540, query = {}, device = {} } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, ...device });
  const page = await context.newPage();
  page.problems = [];
  page.on('console', (m) => { if (m.type() === 'error') page.problems.push(m.text()); });
  page.on('pageerror', (e) => page.problems.push(`${e.message}\n${e.stack ?? ''}`));
  const params = new URLSearchParams({ manual: '1', skip: '1', quality: 'medium', seed: '7', ...query });
  await page.goto(`${base}?${params}`);
  await page.waitForFunction(() => window.__M11 !== undefined, null, { timeout: 60_000 });
  await page.evaluate(() => window.__M11.ready);
  return page;
}

/** `--name value` and `--flag` arguments. */
export function parseArgs(argv = process.argv.slice(2)) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[argv[i].slice(2)] = true;
    else { out[argv[i].slice(2)] = next; i++; }
  }
  return out;
}
