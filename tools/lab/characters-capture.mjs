/**
 * Captures character lab sheets as JPEG.
 *   node tools/lab/characters-capture.mjs <outDir> [sheet,sheet…]
 * Starts its own Vite server (port 5182 or M11_LAB_PORT, see characters.vite.config.mjs) and stops it when done.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const [out = 'quality/captures/characters/tmp', list = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const port = Number(process.env.M11_LAB_PORT ?? 5182);
const url = `http://localhost:${port}/tools/lab/characters.html`;
const server = spawn('npx', ['vite', '--config', 'tools/lab/characters.vite.config.mjs'], { stdio: ['ignore', 'ignore', 'inherit'], detached: true });
const stop = () => { try { process.kill(-server.pid); } catch { /* already gone */ } };
process.on('exit', stop);
for (let i = 0; i < 100; i++) {
  try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ }
  await new Promise((r) => setTimeout(r, 200));
}
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1300 } });
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|WebGL: too many/i.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 1500)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(`${url}?sheet=none${process.env.M11_LAB_LITE ? '&fine=0' : ''}`);
await page.waitForFunction(() => window.lab !== undefined, null, { timeout: 60000 });
await page.evaluate(() => window.lab.ready);
const names = list ? list.split(',') : await page.evaluate(() => window.lab.sheets);
for (const n of names) {
  const t = Date.now();
  await page.evaluate((s) => window.lab.show(s), n);
  await page.locator('canvas').screenshot({ path: join(out, `${n}.jpg`), type: 'jpeg', quality: 86 });
  console.log(n, `${Date.now() - t} ms`);
}
console.log('kicker', JSON.stringify(await page.evaluate(() => window.lab.info('kicker'))));
console.log('keeper', JSON.stringify(await page.evaluate(() => window.lab.info('keeper'))));
await browser.close();
stop();
