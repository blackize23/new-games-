/**
 * Captures the crowd lab: a script of steps separated by spaces.
 *   node tools/lab/crowd-capture.mjs <outDir> "intro:0.5 run:2 shot:front stage:ready,0.8 run:3 shot:faces=tense outcome:goal run:1 shot:kicker" ["stadium=harbor&quality=low"] [--size 960x540]
 * Starts its own server on port 5185 and stops it when done.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(`--${name}`); return i < 0 ? null : args.splice(i, 2)[1]; };
const [w, h] = (flag('size') ?? '960x540').split('x').map(Number);
const [out, script, query = ''] = args;
mkdirSync(out, { recursive: true });
const server = await createServer({ configFile: fileURLToPath(new URL('./crowd.vite.config.mjs', import.meta.url)), logLevel: 'error', clearScreen: false });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|WebGL: too many|GL Driver Message|parallel_shader/i.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 2500)); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message, (e.stack ?? '').slice(0, 600)));
  await page.goto(`http://127.0.0.1:5185/tools/lab/crowd.html?${query}`);
  await page.waitForFunction(() => window.crowdLab !== undefined, null, { timeout: 50000 });
  for (const step of script.split(/\s+/).filter(Boolean)) {
    const [verb, rest = ''] = step.split(':');
    const [arg, name = arg] = rest.split('=');
    if (verb === 'shot') {
      const info = await page.evaluate(([c, a, b]) => window.crowdLab.shot(c, a, b), [arg, w, h]);
      await page.locator('canvas').screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 92 });
      console.log(name, info);
    } else await page.evaluate(([v, list]) => window.crowdLab[v](...list), [verb, arg.split(',').map((x) => (x !== '' && !Number.isNaN(Number(x)) ? Number(x) : x))]);
  }
} finally {
  await browser.close();
  await server.close();
}
