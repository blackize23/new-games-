/**
 * Records the audio engine while it plays a real match (or the menu) and writes a WAV plus the event log.
 * node tools/lab/audio-capture.mjs OUT.wav '{"scene":"match","seconds":30,"from":8,"stakes":1}'
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const [out, plan = '{"scene":"menu","seconds":20}'] = process.argv.slice(2);
if (!out) throw new Error('usage: audio-capture.mjs OUT.wav PLAN');
const server = await createServer({ configFile: new URL('./audio.vite.config.mjs', import.meta.url).pathname, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() !== 'debug') console.log(`[page] ${m.text()}`); });
  page.on('pageerror', (e) => console.log(`[page] ${e.message}`));
  await page.goto('http://localhost:5197/tools/lab/audio.html');
  await page.waitForFunction(() => window.lab !== undefined);
  const take = await page.evaluate((p) => window.lab.record(p), JSON.parse(plan));
  const pcm = Buffer.from(take.pcm, 'base64');
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22);
  head.writeUInt32LE(take.rate, 24); head.writeUInt32LE(take.rate * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
  writeFileSync(out, Buffer.concat([head, pcm]));
  writeFileSync(out.replace(/\.wav$/, '.json'), JSON.stringify(take.log, null, 1));
  console.log(`${out}: ${(pcm.length / 4 / take.rate).toFixed(1)} s at ${take.rate} Hz, ${take.log.length} events`);
} finally {
  await browser.close();
  await server.close();
}
