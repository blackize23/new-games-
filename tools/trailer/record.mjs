/**
 * Films the shots of the trailer, frame by frame, with the clock of the game: real pictures of the real game at any speed of this machine.
 *   node tools/trailer/record.mjs --out DIR [--only 01-strike,05-scorer] [--quality high] [--step 1]
 * A frame that is already there is not drawn again, so an interrupted film goes on. `--step 12` draws one of every twelve, to choose.
 */
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { launch, openGame, parseArgs, serve } from '../capture/harness.mjs';
import { FPS, HEIGHT, SHOTS, WIDTH } from './edit.mjs';

const a = parseArgs(), DOTS = 3, LEAD = 8, step = Number(a.step ?? 1);
if (!a.out) throw new Error('usage: record.mjs --out DIR');
const shots = typeof a.only === 'string' ? SHOTS.filter((s) => a.only.split(',').some((n) => s.name.startsWith(n))) : SHOTS;
const server = await serve(), browser = await launch();
try {
  for (const shot of shots) {
    const dir = path.join(a.out, shot.name), began = Date.now();
    mkdirSync(dir, { recursive: true });
    const page = await openGame(browser, server.url, { width: WIDTH / DOTS, height: HEIGHT / DOTS, query: { quality: a.quality ?? shot.quality ?? 'high', seed: '7' }, device: { deviceScaleFactor: DOTS, isMobile: true, hasTouch: true } });
    if (!shot.hud) await page.addStyleTag({ content: '#ui{visibility:hidden!important}#ui *{visibility:hidden!important}' });
    const at = await page.evaluate(async ([s, lead]) => {
      const m = window.__M11, pair = (home, away) => ({ home, away });
      m.settings({ lang: 'es' });
      if (s.screen) { await m.goto(s.screen); m.advance(s.at, 60, false); } else if (s.song !== undefined) {
        // Four to three with a kick to go: the goal that wins the cup, and its ceremony.
        await m.startMatch({ mode: 'tournament', stakes: 1, humans: ['home', 'away'], firstShooter: 'home', stadium: 'caldera', seed: 7, home: m.club('marea'), away: m.club('caldera'),
          resume: { kicks: '11111110', stats: { perfect: pair(2, 1), saves: pair(1, 1), topCorners: pair(1, 0), bestSpeedKmh: pair(104, 97) }, resumed: 0 } });
        m.until('ready');
        m.playKick({ aim: [-2.75, 1.9], charge: 0.9, keeperDive: { x: 2.4, y: 0.8, at: 0.05 } });
        m.until('reaction');
        for (let i = 0; i < 9000 && (m.state().ceremony ?? -9) < s.song - lead / 60 - 1e-3; i++) m.advance(1 / 60, 60, false);
      } else {
        await m.startMatch({ humans: ['home', 'away'], firstShooter: 'home', seed: 7, ...s.setup, home: m.club(s.setup.home), away: m.club(s.setup.away) });
        if (s.stage !== 'intro') { m.until('ready'); m.advance(0.3, 60, false); m.playKick(s.kick); for (let i = 0; i < 2400 && m.state().stage !== s.stage; i++) m.advance(1 / 120, 120, false); }
        for (let i = 0; i < 3000 && m.state().stage === s.stage && m.state().stageTime < s.at - lead / 60; i++) m.advance(1 / 120, 120, false);
      }
      for (let i = 0; i < lead; i++) m.advance(1 / 60, 60, true);
      return [m.state().stage, m.state().stageTime, m.state().ceremony, m.stats().width, m.stats().height];
    }, [shot, LEAD]);
    for (let f = 0; f < shot.to - shot.from; f++) {
      const file = path.join(dir, `${String(f).padStart(4, '0')}.jpg`), draw = f % step === 0 && !existsSync(file);
      if (f) await page.evaluate(([dt, d]) => window.__M11.advance(dt, 60, d), [1 / FPS, draw]);
      if (draw) await page.screenshot({ path: file, type: 'jpeg', quality: 96 });
    }
    console.log(shot.name, JSON.stringify(at), `${shot.to - shot.from} frames`, `${Math.round((Date.now() - began) / 1000)} s`, page.problems.slice(0, 1).join('').slice(0, 200));
    await page.context().close();
  }
} finally { await browser.close(); await server.close(); }
