/**
 * Wins the final of the cup in a real browser, at the speed of the sound clock from the deciding kick on, and measures the song of the
 * champions against the pictures of the ceremony, the stands around it, the results and the way out to the menu.
 *   node tools/audio/champion.mjs [CASE] [--end goal|save|miss]
 *     whole   the ceremony to its end, the results until the song ends, the menu (80 s)      skip   the slow motion is skipped
 *     pause   three seconds of pause menu at second 12      early   the ceremony is left at second 14, and the results soon after
 *     lost    the final is lost                             round   a semi-final is won
 */
import { writeFileSync } from 'node:fs';
import { launch, openGame, parseArgs, serve } from '../capture/harness.mjs';

const args = parseArgs(), what = process.argv[2]?.startsWith('--') ? 'whole' : process.argv[2] ?? 'whole';
function spy() {
  const S = window.__spy = { songs: [], long: [], log: [], ctx: null, mark: {}, bus: [], checks: [] };
  const connect = AudioNode.prototype.connect;
  const meter = (node) => { const a = node.context.createAnalyser(); a.fftSize = 2048; connect.call(node, a); const d = new Float32Array(2048); return () => { a.getFloatTimeDomainData(d); let s = 0; for (const v of d) s += v * v; return Math.sqrt(s / d.length); }; };
  AudioNode.prototype.connect = function (to, ...r) {
    if (!(this.context instanceof OfflineAudioContext)) {
      if (to instanceof AudioDestinationNode) { S.ctx = this.context; if (!(this instanceof AudioBufferSourceNode)) S.out = meter(this); }
      // Music, crowd and loops, in this order, are the only three that go into the focus filter.
      if (this instanceof GainNode && to instanceof BiquadFilterNode && S.bus.length < 3) S.bus.push(meter(this));
      if (this instanceof AudioBufferSourceNode) this.__amp = to;
    }
    return connect.call(this, to, ...r);
  };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when = 0, offset = 0, length = undefined) {
    const d = this.buffer?.duration ?? 0, c = this.context;
    if (Math.abs(d - 57.32) < 0.06 && !(c instanceof OfflineAudioContext)) {
      const ear = c.createAnalyser(); ear.fftSize = 32768; connect.call(this, ear);
      const e = { when, offset, at: c.currentTime, screen: window.__M11.state().screen, ceremony: window.__M11.state().ceremony, latency: c.outputLatency, buffer: this.buffer, ear, amp: this.__amp, ended: null, stopped: null };
      const stop = this.stop.bind(this); this.stop = (t) => { e.stopped = t; stop(t); };
      this.addEventListener('ended', () => { e.ended = c.currentTime; }); S.songs.push(e);
    } else if (d > 4.5 && !(c instanceof OfflineAudioContext)) S.long.push({ seconds: +d.toFixed(2), at: when || c.currentTime, length });
    return length === undefined ? start.call(this, when, offset) : start.call(this, when, offset, length);
  };
  /** Where the samples that leave the engine now are in the song, looked up in the song itself. */
  S.lookUp = () => {
    const e = S.songs.at(-1), rate = S.ctx.sampleRate, now = S.ctx.currentTime, d = new Float32Array(32768), x = e.buffer.getChannelData(0), n = 8192;
    e.ear.getFloatTimeDomainData(d);
    const guess = Math.round((e.offset + now - e.when) * rate) - n, right = e.buffer.numberOfChannels > 1 ? e.buffer.getChannelData(1) : x;
    let best = -Infinity, lag = 0;
    for (let l = -6000; l <= 6000; l++) { let s = 0; for (let i = 0; i < n; i += 4) s += d[32768 - n + i] * (x[guess + l + i] + right[guess + l + i]); if (s > best) { best = s; lag = l; } }
    return { second: +(now - e.when + e.offset).toFixed(2), errorMs: +((lag / rate) * 1000).toFixed(1) };
  };
}
const server = await serve(), browser = await launch(), out = { what, end: args.end ?? 'goal' };
try {
  const page = await openGame(browser, server.url, { width: 480, height: 270, query: { quality: 'low' } });
  await page.evaluate(spy);
  await page.keyboard.press('Shift');
  /** The game at the speed of the clock until something happens. */
  const real = (ms, until) => page.evaluate(async ([ms, until]) => {
    const m = window.__M11, S = window.__spy, t0 = performance.now(); let last = t0;
    while (performance.now() - t0 < ms) {
      await new Promise((r) => setTimeout(r, 14));
      const now = performance.now(); m.advance(Math.min(0.5, (now - last) / 1000), 60, false); last = now;
      const s = m.state(), e = S.songs.at(-1), t = S.ctx.currentTime, live = e && t >= e.when && (e.stopped ?? e.ended ?? Infinity) > t;
      S.log.push({ t, c: s.ceremony, heard: live ? e.offset + t - S.ctx.outputLatency - e.when : null, screen: s.screen, stage: s.stage, music: S.bus[0](), crowd: S.bus[1](), loops: S.bus[2](), out: S.out(), latency: S.ctx.outputLatency });
      if (until && ((until.at !== undefined && s.ceremony >= until.at) || s.screen === until.screen || s.stage === until.stage || (until.over && e?.ended))) return true;
    }
    return !until;
  }, [ms, until]);
  const mark = (name) => page.evaluate((name) => { window.__spy.mark[name] = window.__spy.ctx.currentTime; }, name);
  const check = () => page.evaluate(() => { const S = window.__spy; S.checks.push({ ...S.lookUp(), t: S.ctx.currentTime }); });
  await real(1500);
  await page.evaluate(async ([what, end]) => {
    const m = window.__M11, S = window.__spy, pair = (home, away) => ({ home, away });
    m.on('match:decided', (r) => { S.mark.decided = S.ctx.currentTime; S.mark.winner = r.score.winner; });
    m.on('match:kickSetup', () => { S.mark.kick = performance.now(); });
    for (const e of ['match:stage', 'ceremony:scene', 'app:screen']) m.on(e, (d) => { (S.mark[e] ??= []).push([d.stage ?? d.scene ?? d.screen, +S.ctx.currentTime.toFixed(3), d.at]); });
    await m.startMatch({ mode: 'tournament', stakes: what === 'round' ? 0.67 : 1, humans: what === 'lost' ? ['home'] : end === 'goal' ? ['home'] : ['home', 'away'], home: m.club('marea'), away: m.club('trueno'), firstShooter: what === 'lost' ? 'away' : 'home', difficulty: 'rookie', stadium: 'caldera', seed: 11,
      resume: { kicks: end === 'goal' && what !== 'lost' ? '11111110' : '111111100', stats: { perfect: pair(2, 1), saves: pair(1, 1), topCorners: pair(1, 0), bestSpeedKmh: pair(104, 97) }, resumed: 0 } });
  }, [what, out.end]);
  await real(20000, { stage: 'ready' });
  await page.evaluate(([end, lost]) => {
    const m = window.__M11;
    if (lost) m.playKick({ aim: [3.9, 2.9], final: [3.9, 2.9], charge: 0.9 });
    else if (end === 'goal') m.playKick({ aim: [-2.75, 1.9], final: [-2.75, 1.9], charge: 0.9, keeperDive: { x: 2.4, y: 0.8, at: 0.05 } });
    else if (end === 'save') m.playKick({ aim: [-2, 1], final: [-2, 1], charge: 0.5, keeperDive: { x: -2, y: 1, at: -0.02 } });
    else m.playKick({ aim: [3.9, 2.9], final: [3.9, 2.9], charge: 0.9, keeperDive: { x: 2.4, y: 1.4, at: 0.05 } });
  }, [out.end, what === 'lost']);
  out.decided = await real(15000, { stage: 'reaction' });
  const menu = async () => { await real(1500); await mark('left'); await page.evaluate(() => { void window.__M11.goto('title'); }); await real(7000); };
  if (what === 'lost' || what === 'round') { await real(20000, { screen: 'results' }); await menu(); }
  else {
    await real(8000, { at: what === 'skip' ? 0.8 : 3 });
    if (what === 'skip') { await mark('skipped'); await page.keyboard.press('Enter'); await real(5000); await check(); }
    await real(20000, { at: 12 }); await check();
    if (what === 'pause') {
      await mark('paused'); await page.keyboard.press('Escape'); await real(3000); await mark('resumed');
      await page.keyboard.press('Escape'); await real(3000); await check();
    }
    if (what === 'early') { await real(5000, { at: 14 }); await page.keyboard.press('Enter'); await real(700); await page.keyboard.press('Enter'); await real(5000, { screen: 'results' }); await real(3000); await menu(); }
    if (what === 'whole') { await real(40000, { at: 44 }); await check(); await real(20000, { screen: 'results' }); await real(1500); await check(); await real(15000, { over: true }); await real(2500); await menu(); }
  }
  const { log, ...rest } = await page.evaluate(() => { const { songs, long, log, mark, checks } = window.__spy; return { log, mark, checks, long, songs: songs.map(({ when, offset, at, screen, ceremony, latency, ended, stopped }) => ({ when, offset, at, screen, ceremony, latency, ended, stopped })) }; });
  out.winner = rest.mark.winner;
  const { mark: k, songs } = rest, db = (v) => +(20 * Math.log10(v + 1e-9)).toFixed(1), rms = (a) => (a.length ? db(Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length)) : null);
  out.songs = songs.map((s) => ({ ...s, afterDecided: +(s.when - k.decided).toFixed(3), ceremony: s.ceremony && +s.ceremony.toFixed(3) }));
  out.stages = k['match:stage'].slice(-5); out.scenes = k['ceremony:scene']?.map(([n, , at]) => `${n} ${at.toFixed(2)}`).join(', '); out.screens = k['app:screen'];
  out.positionInSamples = rest.checks;
  const both = log.filter((l) => l.heard !== null && l.c !== null && l.heard < 57), errors = both.filter((l) => l.heard > 1 && !rest.checks.some((c) => l.t > c.t - 0.2 && l.t < c.t + 0.8) && !(k.skipped && l.t < k.skipped + 0.15) && !(k.resumed && Math.abs(l.t - k.resumed - 0.5) < 0.5)).map((l) => (l.c - l.heard) * 1000);
  // The look-up itself stops the page for 80 ms, and the pictures need most of a second to close that: it is not the game's.
  const sorted = errors.map(Math.abs).sort((a, b) => a - b), q = (p) => +(sorted[Math.floor(p * (sorted.length - 1))] ?? NaN).toFixed(1);
  out.errorMs = { frames: errors.length, mean: +(errors.reduce((a, b) => a + b, 0) / errors.length).toFixed(1), median: q(0.5), p95: q(0.95), max: q(1), framesOver50: sorted.filter((v) => v > 50).length, firstSecond: both.filter((l) => l.heard <= 1).map((l) => Math.round((l.c - l.heard) * 1000)).filter((_, i) => i % 6 === 0) };
  const at = (a, b) => { const r = log.filter((l) => l.c !== null && l.c >= a && l.c < b && l.heard !== null); return [`${a}–${b}`, ...['music', 'crowd', 'loops', 'out'].map((n) => rms(r.map((l) => l[n])))]; };
  out.levels = [['second', 'music', 'cries', 'loops', 'out'], ...[[0.3, 1.9], [2, 4], [4, 7], [8, 11], [11.5, 13], [14, 16], [18, 20], [20.6, 21.9], [22.1, 22.42], [22.5, 23.5], [23.5, 26], [27, 29.5], [31, 36], [37.3, 40], [41, 44], [46, 48.5], [49.3, 52], [52, 55], [55, 57.2]].map(([a, b]) => at(a, b))];
  if (k.left) out.wayOut = [-0.5, 0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5].map((d) => [d, ...['music', 'loops', 'out'].map((n) => rms(log.filter((l) => l.t >= k.left + d && l.t < k.left + d + 0.5).map((l) => l[n])))]);
  out.longPieces = rest.long.filter((l) => l.at > k.decided - 1).map((l) => `${l.seconds} s at ${(l.at - k.decided).toFixed(2)}`);
  out.latency = [Math.min(...log.map((l) => l.latency)), Math.max(...log.map((l) => l.latency))]; out.problems = page.problems;
  if (args.log) writeFileSync(args.log, JSON.stringify(log));
} catch (e) { out.error = String(e).slice(0, 600); } finally { await browser.close(); await server.close(); }
console.log(JSON.stringify(out, null, 1).replace(/\n\s{3,}/g, ' '));
