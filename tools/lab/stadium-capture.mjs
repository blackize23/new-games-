/**
 * Captures the stadium lab.
 *   node tools/lab/stadium-capture.mjs <outDir> <shot,shot…> ["stadium=harbor&quality=low"] [--size 960x540] [--eval "code"]
 * Starts its own Vite server on port 5184 and stops it when done.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(`--${name}`); return i < 0 ? null : args.splice(i, 2)[1]; };
const [w, h] = (flag('size') ?? '960x540').split('x').map(Number);
const code = flag('eval');
const suffix = flag('suffix') ?? '';
const [out = 'quality/captures/stadium/tmp', list = 'kicker', query = ''] = args;
mkdirSync(out, { recursive: true });
const server = await createServer({
  logLevel: 'error', clearScreen: false, cacheDir: 'node_modules/.vite-stadium',
  server: { port: 5184, strictPort: true, host: '127.0.0.1', hmr: false, watch: null },
});
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: Math.max(w, 400), height: Math.max(h, 860) } });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|WebGL: too many|GL Driver Message/i.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 2500)); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message, (e.stack ?? '').slice(0, 600)));
  await page.goto(`http://127.0.0.1:5184/tools/lab/stadium.html?${query}`);
  await page.waitForFunction(() => window.lab !== undefined, null, { timeout: 45000 });
  await page.evaluate(() => window.lab.ready);
  if (code) { const r = await page.evaluate(code); if (r !== undefined) console.log(JSON.stringify(r)); }
  for (const n of list.split(',').filter(Boolean)) {
    const t = Date.now();
    await page.evaluate(([s, a, b]) => window.lab.shot(s, a, b), [n, w, h]);
    await page.locator('canvas').screenshot({ path: join(out, `${n}${suffix}.jpg`), type: 'jpeg', quality: 90 });
    console.log(n, `${Date.now() - t} ms`);
  }
  console.log(JSON.stringify(await page.evaluate(() => window.lab.info())));
} finally {
  await browser.close();
  await server.close();
}
