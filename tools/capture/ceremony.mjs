/**
 * Pictures of the ceremony of the champions, by second of its song.
 *   node tools/capture/ceremony.mjs --out DIR [--at 4,7.5,22.6] [--end goal|save|miss] [--tier low|medium|high|ultra] [--size 960x540] [--club ID] [--side home|away]
 *        [--cup 1]  after a whole cup, so that its four ties are there (always won by a goal)
 *        [--every 0.5 --from 2 --to 8]  a sheet of consecutive frames besides, to judge movement
 *        [--ui 0]  without the interface       [--stats]  draw calls, triangles and ms of each picture
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launch, openGame, parseArgs, serve } from './harness.mjs';

const a = parseArgs();
if (!a.out) throw new Error('usage: ceremony.mjs --out DIR [--at 4,7.5]');
const [width, height] = (a.size ?? '960x540').split('x').map(Number);
const times = a.every ? [] : (a.at ?? '1.2,2.2,4.5,6.4,8.4,10.5,12,14.5,17.8,19.6,21.4,22.7,24,27,31,35,37.8,42,46.5').split(',').map(Number);
if (a.every) for (let t = Number(a.from ?? 2); t <= Number(a.to ?? 8); t += Number(a.every)) times.push(+t.toFixed(3));
mkdirSync(a.out, { recursive: true });
const server = await serve(), browser = await launch();
const stats = [];
try {
  const page = await openGame(browser, server.url, { width, height, query: { quality: a.tier ?? 'high' } });
  if (a.ui === '0') await page.addStyleTag({ content: '#ui{display:none!important}' });
  await page.evaluate(async ([end, club, side, cup]) => {
    const m = window.__M11, pair = (home, away) => ({ home, away });
    m.settings({ lang: 'es' });
    /** One kick from the end of a tie that `us` wins. Two people where the rival has to shoot, so that the script aims for him. */
    const win = async (setup, us, how) => {
      // 4-3 with one kick each to go: a goal of ours ends it. Or 4-3 after nine, and the last kick of theirs has to go in.
      await m.startMatch({ mode: 'tournament', firstShooter: us, difficulty: 'rookie', stadium: 'caldera', seed: 11, ...setup, humans: how === 'goal' ? [us] : ['home', 'away'],
        resume: { kicks: how === 'goal' ? '11111110' : '111111100', stats: { perfect: pair(2, 1), saves: pair(1, 1), topCorners: pair(1, 0), bestSpeedKmh: pair(104, 97) }, resumed: 0 } });
      m.until('ready');
      if (how === 'goal') m.playKick({ aim: [-2.75, 1.9], final: [-2.75, 1.9], charge: 0.9, keeperDive: { x: 2.4, y: 0.8, at: 0.05 } });
      else if (how === 'save') m.playKick({ aim: [-2, 1], final: [-2, 1], charge: 0.5, keeperDive: { x: -2, y: 1, at: -0.02 } });
      else m.playKick({ aim: [3.9, 2.9], final: [3.9, 2.9], charge: 0.9, keeperDive: { x: 2.4, y: 1.4, at: 0.05 } });
      m.until('reaction');
      if (m.state().stage !== 'reaction') throw new Error('the deciding kick did not decide');
    };
    const mine = club ?? 'marea', us = side ?? 'home', them = us === 'home' ? 'away' : 'home';
    if (cup) {
      // A whole cup, tie by tie, each from its last kick.
      await m.goto('tournament');
      await m.tournament.start(mine, 'rookie');
      while (m.tournament.view.next && m.tournament.view.round < 3) {
        const next = m.tournament.view.next, round = next.round;
        await win({ stakes: round / 3, home: m.club(next.home), away: m.club(next.away) }, next.home === mine ? 'home' : 'away', 'goal');
        for (let i = 0; i < 300 && m.tournament.view.round === round; i++) m.advance(1 / 10, 30, false);
        await m.goto('tournament');
      }
      const last = m.tournament.view.next;
      await win({ stakes: 1, home: m.club(last.home), away: m.club(last.away) }, last.home === mine ? 'home' : 'away', 'goal');
    } else await win({ stakes: 1, [us]: m.club(mine), [them]: m.club(mine === 'trueno' ? 'marea' : 'trueno') }, us, end);
  }, [a.end ?? 'goal', a.club, a.side, Boolean(a.cup)]);
  for (const at of times) {
    const state = await page.evaluate((t) => {
      const m = window.__M11;
      // In small steps: what integrates over time has to see them all.
      for (let i = 0; i < 9000 && (m.state().ceremony ?? -9) < t - 1e-3; i++) m.advance(1 / 30, 30, false);
      // What accumulates over time needs a few frames in a row.
      for (let i = 0; i < 8; i++) m.advance(1 / 60, 60, true);
      const s = m.state(), w = m.stats();
      return { song: s.ceremony, stage: s.stage, drawCalls: w.drawCalls, triangles: w.triangles, programs: w.programs, geometries: w.geometries };
    }, at);
    const file = path.join(a.out, `t${at.toFixed(2).padStart(5, '0')}.png`);
    await page.screenshot({ path: file });
    stats.push({ at, ...state });
  }
  if (a.stats) { console.table(stats); writeFileSync(path.join(a.out, 'stats.json'), JSON.stringify(stats, null, 1)); }
  console.log(`${times.length} pictures in ${a.out}; problems: ${page.problems.length ? page.problems.join(' | ') : 'none'}`);
} finally { await browser.close(); await server.close(); }
