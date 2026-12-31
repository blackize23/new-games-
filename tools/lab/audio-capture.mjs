/**
 * Renders the audio engine while it plays a real match (or the menu) and writes a WAV plus the event log.
 *   node tools/lab/audio-capture.mjs OUT.wav '{"scene":"match","seconds":12,"stakes":1,"human":"home","want":{"last":true,"winner":"home"}}'
 *   node tools/lab/audio-capture.mjs PLANS.json      many takes: { "OUT.wav": plan, … }
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const [out, plan = '{"scene":"menu","seconds":20}'] = process.argv.slice(2);
if (!out) throw new Error('usage: audio-capture.mjs OUT.wav PLAN | PLANS.json');
const takes = Object.entries(out.endsWith('.json') ? JSON.parse(readFileSync(out, 'utf8')) : { [out]: JSON.parse(plan) });
const server = await createServer({ configFile: new URL('./audio.vite.config.mjs', import.meta.url).pathname, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() !== 'debug') console.log(`[page] ${m.text()}`); });
  page.on('pageerror', (e) => console.log(`[page] ${e.message}`));
  await page.goto(`${server.resolvedUrls.local[0]}tools/lab/audio.html`);
  await page.waitForFunction(() => window.lab !== undefined);
  for (const [file, wish] of takes) {
    const take = await page.evaluate((p) => window.lab.record(p), wish);
    const pcm = Buffer.from(take.pcm, 'base64');
    const head = Buffer.alloc(44);
    head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8);
    head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22);
    head.writeUInt32LE(take.rate, 24); head.writeUInt32LE(take.rate * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34);
    head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
    writeFileSync(file, Buffer.concat([head, pcm]));
    writeFileSync(file.replace(/\.wav$/, '.json'), JSON.stringify(take.log, null, 1));
    console.log(`${file}: ${(pcm.length / 4 / take.rate).toFixed(1)} s, ${take.log.length} events`);
  }
} finally {
  await browser.close();
  await server.close();
}
