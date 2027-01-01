/**
 * Plays a whole match in a real browser, at the speed of the sound clock from the kick that can decide it on, and measures the music of a quick victory.
 *   node tools/audio/victory.mjs CASE     win (and a rematch), lose, cup, training, phone, mute (music at 0), solo (crowd and effects at 0)
 */
import { launch, openGame, serve } from '../capture/harness.mjs';

const what = process.argv[2] ?? 'win';
function spy() {
  const S = window.__spy = { anthem: [], other: [], log: [], out: null, ctx: null, mark: {} };
  const connect = AudioNode.prototype.connect;
  const meter = (ctx, node) => { const a = ctx.createAnalyser(); a.fftSize = 2048; connect.call(node, a); const d = new Float32Array(2048); return () => { a.getFloatTimeDomainData(d); let s = 0; for (const v of d) s += v * v; return Math.sqrt(s / d.length); }; };
  AudioNode.prototype.connect = function (to, ...r) {
    if (to instanceof AudioDestinationNode && !(this.context instanceof OfflineAudioContext)) { S.ctx = this.context; if (!(this instanceof AudioBufferSourceNode)) S.out = meter(this.context, this); }
    if (this instanceof AudioBufferSourceNode) this.__amp = to;
    return connect.call(this, to, ...r);
  };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when, offset, length) {
    const d = this.buffer?.duration ?? 0;
    if (d > 30 && d < 31) { const e = { at: this.context.currentTime, when: when ?? 0, offset, loop: this.loop, rms: meter(this.context, this.__amp), gain: () => this.__amp.gain.value, ended: null }; this.addEventListener('ended', () => { e.ended = this.context.currentTime; }); S.anthem.push(e); }
    else if (d > 7 && !(this.context instanceof OfflineAudioContext)) S.other.push({ d: +d.toFixed(1), at: +this.context.currentTime.toFixed(2) });
    return start.call(this, when, offset, length);
  };
}
const server = await serve(), browser = await launch();
const out = { what };
try {
  const page = await openGame(browser, server.url, { width: 480, height: 270, query: { quality: 'low' }, device: what === 'phone' ? { viewport: { width: 640, height: 296 }, hasTouch: true, isMobile: true } : {} });
  // The module graph is loaded: the spy goes in before the first gesture, which is what creates the sound.
  await page.evaluate(spy);
  if (what === 'phone') await page.touchscreen.tap(4, 4); else await page.keyboard.press('Shift');
  const real = (ms, until) => page.evaluate(async ([ms, until]) => {
    const m = window.__M11, S = window.__spy, t0 = performance.now(); let last = t0;
    while (performance.now() - t0 < ms) {
      await new Promise((r) => setTimeout(r, 25));
      const now = performance.now(); m.advance(Math.min(0.1, (now - last) / 1000), 60, false); last = now;
      S.log.push([S.ctx.currentTime, S.anthem.at(-1)?.rms() ?? 0, S.out(), m.state().screen, m.state().stage, S.anthem.at(-1)?.gain() ?? 0]);
      if (until && (m.state().screen === until || m.state().stage === until)) return true;
    }
    return !until;
  }, [ms, until]);
  await real(1500);
  if (what === 'mute') await page.evaluate(() => window.__M11.settings({ music: 0 }));
  if (what === 'solo') await page.evaluate(() => window.__M11.settings({ crowd: 0, sfx: 0 }));
  if (what === 'training') { await page.evaluate(() => window.__M11.startTraining('shoot', true)); await real(8000); }
  else {
    await page.evaluate(async (what) => {
      const m = window.__M11, S = window.__spy;
      m.on('match:decided', (r) => { S.mark.decided = S.ctx.currentTime; S.mark.winner = r.score.winner; S.mark.mode = r.setup.mode; S.mark.anthemAlready = S.anthem.length; });
      let mp = null; m.on('match:kickSetup', (k) => { mp = k.matchPoint; }); window.__last = async () => mp !== null;
      m.on('app:screen', (e) => { S.mark[e.screen] ??= []; S.mark[e.screen].push(S.ctx.currentTime); });
      if (what === 'cup') m.tournament.start('marea', 'rookie'); else await m.startMatch({ home: m.club('marea'), away: m.club('trueno'), humans: ['home'], firstShooter: 'home', seed: 11 });
    }, what);
    if (what === 'cup') await real(2500);
    if (what === 'cup' && (await page.evaluate(() => window.__M11.state().screen)) !== 'match') { await page.evaluate(() => window.__M11.tournament.playNext()); }
    await page.evaluate(() => { window.__M11.on('match:decided', (r) => { window.__side = r.setup.humans[0]; }); });
    // Kicks go by fast until one can decide; that one is played at the speed of the clock.
    for (let i = 0; i < 24; i++) {
      const done = await page.evaluate(async (what) => {
        const m = window.__M11;
        if (!m.until('ready', 30)) return 'no ready ' + m.state().stage;
        const mine = m.state().role === 'shooter', good = what === 'lose' ? !mine : mine;
        // Decoding runs on the real clock.
        for (let k = 0; k < 6; k++) { await new Promise((r) => setTimeout(r, 30)); m.advance(0.05, 60, false); }
        m.playKick({ aim: [-2.6, 1.1], final: [-2.6, 1.1], charge: 0.62, keeperDive: good ? { x: 2.6, y: 0.6, at: 0.1 } : { x: -2.6, y: 1.1, at: 0.02 } });
        if (await window.__last()) return 'live';
        if (!m.until('reaction', 12)) return 'no reaction';
        return window.__spy.mark.decided ? 'decided' : 'next';
      }, what);
      if (done === 'live') { await real(12000, 'reaction'); await real(60); if (!(await page.evaluate(() => window.__spy.mark.decided))) continue; out.end = 'decided live'; break; }
      if (done !== 'next') { out.end = done; break; }
    }
    out.toResults = await real(30000, 'results');
    await real(3000);
    if (what === 'win') {
      out.button = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /rematch|revancha/i.test(x.textContent)); window.__spy.mark.left = window.__spy.ctx.currentTime; b?.click(); return b?.textContent ?? null; });
      await real(4500);
    }
    else { await page.evaluate(() => { window.__spy.mark.left = window.__spy.ctx.currentTime; void window.__M11.goto('title'); }); await real(4500); }
  }
  Object.assign(out, await page.evaluate(() => {
    const S = window.__spy, { decided: d, left } = S.mark, db = (v) => +(20 * Math.log10(v + 1e-9)).toFixed(0);
    const win = (a, b, i) => { const r = S.log.filter((x) => x[0] >= a && x[0] < b); return r.length ? db(Math.sqrt(r.reduce((s, x) => s + x[i] ** 2, 0) / r.length)) : null; };
    return { mark: S.mark, side: window.__side, plays: S.anthem.map((e) => ({ afterDecidedMs: Math.round((Math.max(e.at, e.when) - d) * 1000), offset: e.offset, loop: e.loop, lasted: e.ended && +(e.ended - e.at).toFixed(2), endedAfterLeavingMs: e.ended && left && Math.round((e.ended - left) * 1000) })),
      anthemDb: d ? [0, 1, 2, 4, 6, 8, 10].map((k) => win(d + k, d + k + 1, 1)) : null, outDb: d ? [-2, 0, 1, 2, 4, 6, 8, 10].map((k) => win(d + k, d + k + 1, 2)) : win(0, 99, 2),
      fadeDb: left ? [-0.3, 0, 0.2, 0.4, 0.6, 0.8, 1, 1.3].map((k) => win(left + k, left + k + 0.2, 1)) : null,
      fade: left ? (() => { const g = S.log.filter((x) => x[0] >= left), a = g.findIndex((x) => x[5] < 0.999), b = g.findIndex((x) => x[5] <= 0.002); return a < 0 ? null : { startsMs: Math.round((g[a][0] - left) * 1000), silentMs: Math.round(((g[b] ?? g.at(-1))[0] - left) * 1000) }; })() : null,
      stagesWithAnthem: [...new Set(S.log.filter((x) => x[1] > 1e-3).map((x) => `${x[3]}:${x[4]}`))], music: S.other.filter((o) => [7.5, 23.5, 24.5].some((v) => Math.abs(o.d - v) < 0.15)) };
  }));
  out.problems = page.problems;
} catch (e) { out.error = String(e).slice(0, 400); } finally { await browser.close(); await server.close(); }
console.log(JSON.stringify(out));
