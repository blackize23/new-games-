/**
 * Weighs the sound of the real game: megabytes of decoded audio alive in every scene, and whether the first whistle was heard.
 *   node tools/audio/memory.mjs OUT.json [desktop|phone] [KB/s]
 * With a speed, every audio file takes as long as that line needs, and a match between two machines starts as soon as the menu is there: it
 * tells whether the first whistle and the first strike were heard, and with which sound.
 * The weight is the sum of length × channels × 4 of the AudioBuffers that survive a forced garbage collection.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { chromium } from '@playwright/test';
import { CHROMIUM_ARGS, serve } from '../capture/harness.mjs';

const [out, device = 'desktop', speed = '0'] = process.argv.slice(2);
if (!out) throw new Error('usage: memory.mjs OUT.json [desktop|phone] [KB/s]');
const phone = device === 'phone';
const { sprites } = JSON.parse(readFileSync(new URL('../../src/audio/manifest.json', import.meta.url)));

/** Runs in the page before the game: remembers every decoded buffer and every start, without keeping either alive. */
function spy() {
  const buffers = [], starts = [];
  for (const type of [AudioContext, OfflineAudioContext]) {
    const decode = type.prototype.decodeAudioData;
    type.prototype.decodeAudioData = function (...a) {
      return decode.apply(this, a).then((b) => { buffers.push({ ref: new WeakRef(b), length: b.length, channels: b.numberOfChannels, rate: b.sampleRate }); return b; });
    };
  }
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when, offset, length) {
    starts.push({ at: performance.now(), offset: offset ?? 0, length: length ?? 0, seconds: this.buffer?.duration ?? 0 });
    return start.call(this, when, offset, length);
  };
  window.__spy = {
    starts,
    weigh: async () => {
      for (let i = 0; i < 4; i++) { window.gc(); await new Promise((r) => { setTimeout(r, 120); }); }
      const alive = buffers.filter((b) => b.ref.deref());
      return { megabytes: +(alive.reduce((s, b) => s + b.length * b.channels * 4, 0) / 1e6).toFixed(1), buffers: alive.length, list: alive.map((b) => `${(b.length / b.rate).toFixed(1)}s×${b.channels}@${b.rate}`) };
    },
  };
}

const server = await serve();
const begin = Date.now();
const browser = await chromium.launch({ args: [...CHROMIUM_ARGS, '--js-flags=--expose-gc', '--autoplay-policy=user-gesture-required'] });
const report = { device, speed: Number(speed), scenes: {}, whistle: null, downloads: [], errors: [] };
try {
  const context = await browser.newContext(phone ? { viewport: { width: 640, height: 296 }, hasTouch: true, isMobile: true } : { viewport: { width: 640, height: 360 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => report.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('[audio]')) report.errors.push(m.text()); });
  await page.addInitScript(spy);
  if (Number(speed)) {
    // One line for all files: a download waits for the ones before it.
    let free = 0;
    await page.route('**/audio/*.mp3*', async (route) => {
      const body = readFileSync(new URL(`../../public/audio/${basename(new URL(route.request().url()).pathname)}`, import.meta.url));
      free = Math.max(free, Date.now()) + 300 + body.length / 1.024 / Number(speed);
      report.downloads.push(`${basename(new URL(route.request().url()).pathname)} ${(body.length / 1024).toFixed(0)} KB`);
      const name = report.downloads.length - 1;
      await new Promise((r) => { setTimeout(r, free - Date.now()); });
      report.downloads[name] += ` at ${((Date.now() - begin) / 1000).toFixed(1)} s`;
      await route.fulfill({ body, contentType: 'audio/mpeg' }).catch(() => undefined);
    });
  }
  await page.goto(`${server.url}?skip=1&quality=${phone ? 'low' : 'high'}`);
  await page.waitForFunction(() => window.__M11);
  await page.evaluate(() => window.__M11.ready);
  const weigh = async (name) => { report.scenes[name] = await page.evaluate(() => window.__spy.weigh()); console.log(device, name, report.scenes[name].megabytes, 'MB'); };
  const step = (ms) => page.waitForTimeout(ms);
  if (phone) await page.touchscreen.tap(4, 4); else await page.keyboard.press('Shift');
  if (!Number(speed)) { await step(9000); await weigh('menu'); }
  await page.evaluate(() => {
    window.__heard = {};
    window.__M11.on('app:screen', (e) => { if (e.screen === 'match') { window.__heard.screen = performance.now(); window.__heard.clock = Date.now(); } });
    window.__M11.on('world:whistle', () => { window.__heard.whistle ??= performance.now(); });
    window.__M11.on('kick:strike', () => { window.__heard.strike ??= performance.now(); });
  });
  await page.evaluate((alone) => window.__M11.startMatch(alone ? { stakes: 1, humans: [] } : { stakes: 1 }), Number(speed) > 0);
  await page.waitForFunction(() => window.__heard.whistle, null, { timeout: 100000 });
  await step(300);
  report.whistle = await page.evaluate((cues) => {
    const { screen, whistle, clock } = window.__heard;
    const near = window.__spy.starts.filter((s) => Math.abs(s.at - whistle) < 40);
    const heard = near.some((s) => cues.some(([at, length]) => Math.abs(s.length - length) < 1e-3 && Math.abs(s.offset - at) < 0.11));
    return { afterScreen: +((whistle - screen) / 1000).toFixed(2), heard, clock };
  }, Object.values(sprites).flatMap((s) => s.cues.whistle_short ?? []));
  report.whistle.screenAt = +((report.whistle.clock - begin) / 1000).toFixed(1);
  delete report.whistle.clock;
  if (Number(speed)) {
    await page.waitForFunction(() => window.__heard.strike, null, { timeout: 100000 });
    await step(300);
    report.strike = await page.evaluate((cues) => {
      const { screen, strike } = window.__heard;
      const near = window.__spy.starts.filter((s) => Math.abs(s.at - strike) < 40);
      const real = near.some((s) => cues.some(([at, length]) => Math.abs(s.length - length) < 1e-3 && Math.abs(s.offset - at) < 0.11));
      // A stand-in is played whole and is shorter than any sprite.
      const spare = near.some((s) => s.offset === 0 && s.seconds < 1.2 && s.length === s.seconds);
      return { afterScreen: +((strike - screen) / 1000).toFixed(2), sound: real ? 'recording' : spare ? 'stand-in' : 'none' };
    }, Object.entries(sprites.ball.cues).filter(([name]) => name.startsWith('strike')).flatMap(([, list]) => list));
    console.log(device, speed, 'first strike', JSON.stringify(report.strike));
  }
  console.log(device, speed, 'first whistle', JSON.stringify(report.whistle), report.downloads.join(', '));
  if (!Number(speed)) {
    await step(5000); await weigh('match');
    await page.evaluate(() => window.__M11.goto('results')).catch(() => undefined);
    await step(6000); await weigh('results');
    await page.evaluate(() => window.__M11.goto('title'));
    await step(9000); await weigh('menu again');
  }
} finally {
  await browser.close();
  await server.close();
  writeFileSync(out, JSON.stringify(report, null, 1));
}
