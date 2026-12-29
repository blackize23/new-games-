/**
 * Captures in-game animation sheets as JPEG and prints the measured errors.
 *   node tools/lab/clips-capture.mjs <outDir> [scenario,scenario…]
 * Starts its own Vite server on port 5183 and stops it when done.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const [out = 'quality/captures/animations/iter1/ingame', list = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const url = 'http://localhost:5183/tools/lab/clips.html';
const server = spawn('npx', ['vite', '--config', 'tools/lab/clips.vite.config.mjs'], { stdio: ['ignore', 'ignore', 'inherit'], detached: true });
const stop = () => { try { process.kill(-server.pid); } catch { /* already gone */ } };
process.on('exit', stop);
for (let i = 0; i < 100; i++) {
  try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ }
  await new Promise((r) => setTimeout(r, 200));
}
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 2060, height: 1300 } });
page.on('console', (m) => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 800)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(url);
await page.waitForFunction(() => window.clipLab !== undefined, null, { timeout: 60000 });
const names = list ? list.split(',') : await page.evaluate(() => window.clipLab.names);
for (const n of names) {
  const text = await page.evaluate((s) => window.clipLab.sheet(s), n);
  await page.locator('canvas').screenshot({ path: join(out, `${n}.jpg`), type: 'jpeg', quality: 78 });
  console.log(n.padEnd(10), text, JSON.stringify(await page.evaluate((s) => window.clipLab.measure(s), n)));
}
await browser.close();
stop();
