import { describe, expect, it } from 'vitest';
import { ENTRY, SCENES, SONG } from '../../../src/ceremony/score';
import type { GameEvents, MatchSetup, MatchStage, Side } from '../../../src/core/contracts';
import { SIM_DT } from '../../../src/core/constants';
import { EventBus } from '../../../src/core/EventBus';
import { ShooterHistory } from '../../../src/ai';
import { MatchFlow } from '../../../src/gameplay/MatchFlow';
import { COMPETITION } from '../../../src/tournaments/competition';
import { computePressure, isCupFinal, type PressureInput } from '../../../src/gameplay/pressure';
import { Replay } from '../../../src/gameplay/Replay';
import { Training } from '../../../src/gameplay/Training';
import { TUNING } from '../../../src/gameplay/tuning';
import { makeSetup, makeTeam } from './fixtures';
import { makeSim, playKick } from './helpers';

const DT = 1 / 60;
interface Run { flow: MatchFlow; stages: { stage: MatchStage; duration: number }[]; seconds: number; events: Record<string, number> }
function play(patch: Partial<MatchSetup>, o: { replays?: boolean; skip?: boolean; each?: (f: MatchFlow) => void; dt?: number } = {}): Run {
  const bus = new EventBus();
  const stages: Run['stages'] = [];
  const events: Record<string, number> = {};
  bus.on('match:stage', (e) => { stages.push(e); });
  for (const t of ['match:start', 'match:kickSetup', 'match:score', 'match:suddenDeath', 'match:end', 'world:whistle', 'kick:strike', 'kick:outcome', 'pressure:change'] as (keyof GameEvents)[]) bus.on(t, () => { events[t] = (events[t] ?? 0) + 1; });
  const flow = new MatchFlow({ setup: makeSetup(patch), bus, replays: () => o.replays ?? true });
  let seconds = 0;
  const dt = o.dt ?? DT;
  while (!flow.finished && seconds < 1200) { flow.update(dt); seconds += dt; if (o.skip) flow.skip(); o.each?.(flow); }
  return { flow, stages, seconds, events };
}

describe('MatchFlow', () => {
  it('always terminates AI against AI with a valid result (150 matches)', () => {
    const lengths: number[] = [];
    let sudden = 0;
    for (let seed = 0; seed < 150; seed++) {
      const { flow, events } = play({ seed, difficulty: (['rookie', 'pro', 'legend'] as const)[seed % 3], firstShooter: seed % 2 ? 'home' : 'away' }, { skip: true, dt: 1 / 30 });
      expect(flow.finished).toBe(true);
      const { score, stats } = flow.result();
      expect(score.winner).not.toBeNull();
      const w = score.winner!, l = w === 'home' ? 'away' : 'home';
      expect(score[w]).toBeGreaterThan(score[l]);
      const taken = [...score.marks.home, ...score.marks.away].filter((m) => m !== null).length;
      expect(events['kick:outcome']).toBe(taken);
      expect(events['match:kickSetup']).toBe(taken);
      expect(events['match:end']).toBe(1);
      expect(stats.bestSpeedKmh.home).toBeGreaterThan(30);
      if (score.suddenDeath) { sudden++; expect(events['match:suddenDeath']).toBe(1); }
      lengths.push(taken);
    }
    expect(Math.min(...lengths)).toBeGreaterThanOrEqual(6);
    expect(sudden).toBeGreaterThan(5);
  }, 120000);

  it('announces the result once, on the deciding kick, and again unchanged when the ceremony ends', () => {
    for (const seed of [5, 21, 33]) for (const mode of ['quick', 'tournament'] as const) {
      const bus = new EventBus();
      const log: string[] = [];
      let atDecision = '';
      const flow = new MatchFlow({ setup: makeSetup({ seed, mode, stakes: 1 }), bus, replays: () => true });
      for (const t of ['kick:outcome', 'match:score', 'match:decided', 'match:end'] as const) bus.on(t, () => { log.push(t); });
      bus.on('match:stage', (e) => { log.push(e.stage); });
      bus.on('match:decided', (r) => {
        atDecision = JSON.stringify(r);
        expect(flow.decided).toBe(true);
        expect(flow.finished).toBe(false);
        expect(r.score.winner).not.toBeNull();
      });
      bus.on('match:end', (r) => { expect(JSON.stringify(r)).toBe(atDecision); });
      for (let guard = 0; !flow.finished && guard < 40000; guard++) {
        expect(flow.decided).toBe(log.includes('match:decided'));
        flow.update(DT);
      }
      expect(log.filter((l) => l === 'match:decided')).toHaveLength(1);
      expect(log.filter((l) => l === 'match:end')).toHaveLength(1);
      const i = log.indexOf('match:decided');
      expect(log.slice(i - 2, i)).toEqual(['kick:outcome', 'match:score']);
      expect(log[i + 1]).toBe('reaction');
      expect(log[log.length - 1]).toBe('match:end');
    }
  }, 30000);

  it('follows the stage script with the documented durations and keeps goal → next kick under 6 s', () => {
    const { stages, seconds } = play({ seed: 5 });
    expect(stages.slice(0, 5).map((s) => s.stage)).toEqual(['intro', 'walkup', 'ready', 'live', 'reaction']);
    expect(stages[0]!.duration).toBe(3.2);
    expect(stages.filter((s) => s.stage === 'intro')).toHaveLength(1);
    expect(stages[stages.length - 1]).toEqual({ stage: 'final', duration: 4 });
    for (const s of stages) if (s.stage === 'replay') expect(s.duration).toBeLessThanOrEqual(3.6);
    const F = TUNING.flow;
    expect(F.reaction + F.between + F.walkup).toBeLessThan(6);
    expect(seconds).toBeGreaterThan(40);
    expect(seconds).toBeLessThan(240);
  });

  it('replays only what deserves it and respects the setting', () => {
    let replays = 0, kicks = 0;
    for (let seed = 0; seed < 12; seed++) {
      const r = play({ seed }, { dt: 1 / 30 });
      replays += r.stages.filter((s) => s.stage === 'replay').length;
      kicks += r.events['kick:outcome']!;
      const last = r.stages.map((s) => s.stage).lastIndexOf('live');
      expect(r.stages[last + 2]!.stage).toBe('replay');
    }
    expect(replays / kicks).toBeGreaterThan(0.12);
    expect(replays / kicks).toBeLessThan(0.55);
    expect(play({ seed: 5 }, { replays: false }).stages.some((s) => s.stage === 'replay')).toBe(false);
  }, 60000);

  it('is independent of the frame rate', () => {
    const a = play({ seed: 21 }, { dt: 1 / 144 }), b = play({ seed: 21 }, { dt: 1 / 48 });
    const strip = (r: Run): unknown => [r.flow.score.home, r.flow.score.away, r.flow.score.marks];
    expect(strip(a)).toEqual(strip(b));
  });

  it('assigns human roles, opens commands only while a kick is on and waits for the human', () => {
    const bus = new EventBus();
    const flow = new MatchFlow({ setup: makeSetup({ humans: ['home'], firstShooter: 'home' }), bus, replays: () => false });
    flow.update(DT);
    expect(flow.humanRole).toBe('shooter');
    flow.shooterCommands.startRun();
    flow.update(DT);
    expect(flow.stage).toBe('intro');
    expect(flow.view.phase).toBe('ready');
    flow.skip();
    flow.skip();
    expect(flow.stage).toBe('ready');
    for (let i = 0; i < 600; i++) flow.update(DT);
    expect(flow.stage).toBe('ready');
    flow.skip();
    expect(flow.stage).toBe('ready');
    flow.shooterCommands.aim({ x: 2.6, y: 0.8 });
    flow.shooterCommands.startRun();
    flow.update(DT);
    expect(flow.stage).toBe('live');
    let guard = 0;
    while (flow.stage === 'live' && guard++ < 600) { if (flow.view.meter.value > 0.88) flow.shooterCommands.release(); flow.update(DT); }
    expect(flow.stage).toBe('reaction');
    flow.skip();
    expect(flow.stage).toBe('reaction');
    for (let i = 0; i < 30; i++) flow.update(DT);
    flow.skip();
    expect(flow.stage).toBe('between');
    flow.skip();
    expect([flow.stage, flow.humanRole, flow.kick.index]).toEqual(['walkup', 'keeper', 1]);
    expect(new MatchFlow({ setup: makeSetup({ humans: ['home', 'away'] }), bus, replays: () => false }).humanRole).toBe('both');
    expect(new MatchFlow({ setup: makeSetup(), bus, replays: () => false }).humanRole).toBe('none');
  });

  it('offers focus and the landing marker only to a human keeper in flight', () => {
    const { flow } = { flow: new MatchFlow({ setup: makeSetup({ humans: ['away'], firstShooter: 'home' }), bus: new EventBus(), replays: () => false }) };
    let marker = 0, slow = 1;
    for (let i = 0; i < 1200 && flow.stage !== 'reaction'; i++) {
      flow.update(DT);
      flow.skip();
      if (flow.landing) { marker++; expect(flow.stage).toBe('live'); }
      slow = Math.min(slow, flow.focusScale);
    }
    expect(marker).toBeGreaterThan(5);
    expect(slow).toBeCloseTo(TUNING.assist.focusScale.pro, 1);
  });

  it('remembers human kicks and lifts the trophy only for a human who wins the final', () => {
    const history = new ShooterHistory();
    const bus = new EventBus();
    const stages: MatchStage[] = [];
    bus.on('match:stage', (e) => { stages.push(e.stage); });
    // The human always scores a perfect corner and never dives: enough to win some final among the seeds.
    let trophies = 0, finals = 0;
    for (let seed = 0; seed < 14; seed++) {
      const flow = new MatchFlow({ setup: makeSetup({ mode: 'tournament', stakes: 1, humans: ['home'], difficulty: 'rookie', seed }), bus, replays: () => false, history });
      stages.length = 0;
      let guard = 0;
      while (!flow.finished && guard++ < 60000) {
        flow.update(DT);
        flow.skip();
        if (flow.humanRole === 'shooter') {
          if (flow.stage === 'ready') { flow.shooterCommands.aim({ x: seed % 2 ? 3 : -3, y: 1.9 }); flow.shooterCommands.startRun(); }
          if (flow.view.meter.value > 0.88) flow.shooterCommands.release();
        } else if (flow.view.kicker.phase === 'follow') flow.keeperCommands.dive({ x: flow.view.kicker.tell.x, y: flow.view.kicker.tell.y });
      }
      finals++;
      const won = flow.score.winner === 'home';
      if (won) trophies++;
      expect(stages.includes('trophy')).toBe(won);
    }
    expect(finals).toBe(14);
    expect(trophies).toBeGreaterThan(0);
    expect(history.records.length).toBeGreaterThan(20);
  }, 60000);

  describe('the ceremony of the champions', () => {
    /** A final taken up again one kick from the end: the person shoots it, or the rival does and the person dives where his body says. */
    const attempt = (shoots: boolean, seed: number, patch: Partial<MatchSetup>) => {
      const bus = new EventBus();
      const log: string[] = [];
      let outcome = '', ends = 0;
      bus.on('match:stage', (e) => { log.push(e.stage); });
      bus.on('ceremony:scene', (e) => { log.push(e.scene); });
      bus.on('kick:outcome', (e) => { outcome ||= e.kind; });
      bus.on('match:end', () => { ends++; });
      const pair = (home: number, away: number) => ({ home, away });
      const resume = { kicks: shoots ? '11111110' : '111111100', stats: { perfect: pair(1, 1), saves: pair(0, 0), topCorners: pair(0, 0), bestSpeedKmh: pair(90, 88) }, resumed: 0 };
      // Replays are off in the settings: this one is not a replay, it is the beginning of the ceremony.
      const flow = new MatchFlow({ bus, replays: () => false, setup: makeSetup({ mode: 'tournament', stakes: 1, humans: ['home'], firstShooter: 'home', difficulty: 'rookie', seed, resume, ...patch }) });
      for (let i = 0; i < 6000 && !outcome; i++) {
        if (shoots && flow.stage === 'ready') { flow.shooterCommands.aim({ x: -2.75, y: 1.9 }); flow.shooterCommands.startRun(); }
        if (shoots && flow.view.meter.value > 0.88) flow.shooterCommands.release();
        if (!shoots && flow.view.kicker.phase === 'strike') flow.keeperCommands.dive({ ...flow.view.kicker.tell });
        flow.update(DT);
        if (flow.stage === 'intro' || flow.stage === 'walkup') flow.skip();
      }
      while (!flow.decided && flow.stage === 'live') flow.update(DT);
      return { flow, log, outcome, ends: () => ends };
    };
    const ENDS = { goal: ['goal'], save: ['save'], miss: ['over', 'wide', 'post'] };
    const finale = (how: keyof typeof ENDS, patch: Partial<MatchSetup> = {}) => {
      for (let seed = 1; seed < 80; seed++) {
        const a = attempt(how === 'goal', seed, patch);
        if (!ENDS[how].includes(a.outcome)) continue;
        a.log.length = 0;
        a.log.push(a.flow.stage);
        return a;
      }
      throw new Error(`no final ends in a ${how}`);
    };

    it.each(['goal', 'save', 'miss'] as const)('follows a final won by a %s: slow motion on the first hit, then the pictures, and the results once', (how) => {
      const { flow, log, ends } = finale(how);
      let key = Infinity, replayed = 0;
      const ball = { last: flow.view.ball.pos.z };
      for (let i = 0; i < 60 * 60 && !flow.finished; i++) {
        flow.update(DT);
        if (flow.stage === 'replay') {
          replayed += DT;
          const { z } = flow.view.ball.pos;
          if (how === 'goal' && ball.last > 0.3 && z <= 0.3) key = Math.min(key, flow.ceremony!);
          ball.last = z;
        }
      }
      expect(replayed).toBeGreaterThan(2);
      expect(log.slice(0, 3)).toEqual(['reaction', 'replay', 'trophy']);
      expect(log.slice(3)).toEqual(SCENES.slice(1).map((x) => x.name));
      if (how === 'goal') expect(Math.abs(key - SONG.hit)).toBeLessThan(0.45);
      expect(ends()).toBe(1);
      // The party goes on behind the results without telling the end again.
      const at = flow.ceremony!;
      for (let i = 0; i < 120; i++) flow.update(DT);
      expect(flow.ceremony!).toBeGreaterThan(at + 1.5);
      expect(ends()).toBe(1);
    });

    it('is for the person who wins the final of the cup and for nobody else', () => {
      for (const patch of [{ mode: 'quick' as const }, { stakes: 0.67 }, { humans: [] as Side[] }]) {
        const { flow, log } = finale('goal', patch);
        for (let i = 0; i < 60 * 30 && !flow.finished; i++) { flow.update(DT); expect(flow.ceremony).toBeNull(); }
        expect(log).not.toContain('trophy');
      }
    });

    it('is skipped in two steps: from the slow motion to the song, and from there only by asking twice', () => {
      const { flow, log, ends } = finale('goal');
      const wait = (s: number) => { for (let t = 0; t < s; t += DT) flow.update(DT); };
      wait(0.5); flow.skip();
      expect(flow.stage).toBe('replay');
      wait(0.5); flow.skip();
      expect(flow.stage).toBe('trophy');
      expect(flow.ceremony).toBeCloseTo(ENTRY);
      expect(log.at(-1)).toBe('hero');
      wait(0.5); flow.skip(); flow.skip();
      expect(flow.finished).toBe(false);
      wait(0.5); flow.skip();
      expect(flow.finished).toBe(true);
      expect(ends()).toBe(1);
    });
  });

  it('draws smoothly at any time scale: no frame repeats during the flight in slow motion', () => {
    const flow = new MatchFlow({ setup: makeSetup({ seed: 3 }), bus: new EventBus(), replays: () => false });
    let last = 99, frames = 0;
    for (let i = 0; i < 20000 && flow.stage !== 'reaction'; i++) {
      const flight = flow.view.phase === 'flight';
      flow.update(flight ? DT * 0.2 : DT);
      flow.skip();
      if (!flight || flow.view.phase !== 'flight' || flow.view.keeper.touch || flow.view.ball.pos.z < 1) { last = flow.view.ball.pos.z; continue; }
      const z = flow.view.ball.pos.z;
      const step = last - z;
      if (last < 10.9) { expect(step).toBeGreaterThan(0.01); expect(step).toBeLessThan(0.16); frames++; }
      last = z;
    }
    expect(frames).toBeGreaterThan(60);
  });

  it('stops for good when disposed', () => {
    const flow = new MatchFlow({ setup: makeSetup({ humans: ['home'] }), bus: new EventBus(), replays: () => false });
    flow.update(DT);
    flow.dispose();
    const t = flow.stageTime;
    flow.update(DT);
    expect(flow.stageTime).toBe(t);
  });
});

describe('THE PRESSURE SYSTEM', () => {
  const base: PressureInput = { stakes: 0.3, round: 1, kicksEach: 5, matchPoint: null, suddenDeath: false, streak: 0, difference: 0 };
  it('knows a cup final from any other great night', () => {
    expect(isCupFinal({ mode: 'tournament', stakes: COMPETITION.stakes.at(-1)! })).toBe(true);
    for (const stakes of COMPETITION.stakes.slice(0, -1)) expect(isCupFinal({ mode: 'tournament', stakes })).toBe(false);
    expect(isCupFinal({ mode: 'quick', stakes: 1 })).toBe(false);
  });

  it('grows with stakes, rounds, match point, streaks and sudden death, inside 0..1', () => {
    const p = computePressure(base);
    expect(p).toBeLessThan(0.3);
    for (const patch of [{ stakes: 1 }, { round: 5 }, { matchPoint: 'score-wins' as const }, { suddenDeath: true, round: 6 }, { streak: 4 }]) expect(computePressure({ ...base, ...patch })).toBeGreaterThan(p);
    expect(computePressure({ ...base, stakes: 1, round: 5, matchPoint: 'both', suddenDeath: true, streak: 6 })).toBe(1);
    expect(computePressure({ ...base, stakes: 1, round: 5, matchPoint: 'score-wins' })).toBeGreaterThan(0.75);
  });
});

describe('Replay', () => {
  it('reproduces the recorded kick and plays the key moment slowly inside its time budget', () => {
    const replay = new Replay();
    const sim = makeSim({ seed: 2 });
    const truth: { t: number; x: number; z: number; hand: number }[] = [];
    playKick(sim, { seed: 2, first: { x: 2.8, y: 1.6 }, charge: 0.9, dive: { at: 0, target: { x: 2.8, y: 1.6 } } }, (s) => {
      replay.record(s.snapshot);
      truth.push({ t: s.snapshot.time, x: s.snapshot.ball.pos.x, z: s.snapshot.ball.pos.z, hand: s.snapshot.keeper.hands.x });
    });
    for (let i = 0; i < 60; i++) { sim.step(SIM_DT); replay.record(sim.snapshot); }
    for (const p of truth.filter((_, i) => i % 7 === 0)) {
      const s = replay.sample(p.t);
      expect(Math.abs(s.ball.pos.z - p.z)).toBeLessThan(0.2);
      expect(Math.abs(s.keeper.hands.x - p.hand)).toBeLessThan(0.1);
    }
    const key = truth[truth.length - 1]!.t;
    const duration = replay.play(key);
    expect(duration).toBeGreaterThan(1.5);
    expect(duration).toBeLessThanOrEqual(TUNING.flow.replayMax);
    let time = 0, last = -1, sawKey = false;
    while (time < duration) { const s = replay.advance(DT); time += DT; expect(s.time).toBeGreaterThanOrEqual(last); last = s.time; if (Math.abs(s.time - key) < 0.02) sawKey = true; }
    expect(sawKey).toBe(true);
    expect(last).toBeGreaterThan(key + 0.3);
    // After a save the picture leaves with the glove still on the ball.
    const saved = replay.play(key, TUNING.replay.afterSave);
    let end = 0;
    for (let t = 0; t < saved; t += DT) end = replay.advance(DT).time;
    expect(end).toBeGreaterThan(key);
    expect(end).toBeLessThanOrEqual(key + TUNING.replay.afterSave + 1e-6);
  });

  it('survives wrapping around its ring', () => {
    const replay = new Replay(60, 1);
    const sim = makeSim();
    for (let i = 0; i < 600; i++) { sim.step(SIM_DT); replay.record(sim.snapshot); }
    expect(replay.end - replay.start).toBeGreaterThan(0.9);
    expect(replay.sample(replay.end - 0.5).time).toBeCloseTo(replay.end - 0.5, 5);
    expect(replay.sample(-10).time).toBe(replay.start);
  });
});

describe('Training', () => {
  const make = (mode: 'shoot' | 'save', keeper: boolean): Training => new Training({ mode, keeper, difficulty: 'pro', seed: 4, team: makeTeam('train'), bus: new EventBus() });
  const shootAt = (t: Training, pick: () => { x: number; y: number }, charge = 0.88): void => {
    let guard = 0;
    while (t.stage !== 'ready' && guard++ < 600) { t.update(DT); t.skip(); }
    t.shooterCommands.aim(pick());
    t.shooterCommands.startRun();
    while (t.stage !== 'reaction' && guard++ < 1200) { t.shooterCommands.aim(pick()); if (t.view.meter.value > charge) t.shooterCommands.release(); t.update(DT); }
  };

  it('rewards hitting targets with points and a growing combo, and a miss resets it', () => {
    const t = make('shoot', false);
    let firstPoints = 0;
    for (let i = 0; i < 6; i++) {
      shootAt(t, () => { const g = t.targets.find((x) => !x.hit)!; return { x: g.x, y: g.y }; });
      if (i === 0) firstPoints = t.lastPoints;
    }
    expect(t.combo).toBeGreaterThanOrEqual(4);
    expect(firstPoints).toBeGreaterThanOrEqual(150);
    expect(t.score).toBeGreaterThan(firstPoints * 5);
    expect(t.targets).toHaveLength(TUNING.training.targets);
    shootAt(t, () => ({ x: 4.5, y: 3.2 }));
    expect([t.combo, t.lastPoints]).toEqual([0, 0]);
    expect(t.bestCombo).toBeGreaterThanOrEqual(4);
    expect(t.kicks).toBe(7);
  });

  it('keeps every target inside the goal', () => {
    const t = make('shoot', false);
    for (let i = 0; i < 3000; i++) { t.update(DT); for (const g of t.targets) { expect(Math.abs(g.x) + g.radius).toBeLessThanOrEqual(3.67); expect(g.y - g.radius).toBeGreaterThan(0); expect(g.y + g.radius).toBeLessThan(2.44); } }
  });

  it('sends an endless line of kickers in save mode and scores saves', () => {
    const t = make('save', true);
    let guard = 0;
    while (t.kicks < 25 && guard++ < 40000) {
      t.update(DT);
      t.skip();
      const at = t.landing?.at;
      if (at && t.landing!.radius < 1) t.keeperCommands.dive(at);
    }
    expect(t.kicks).toBe(25);
    expect(t.humanRole).toBe('keeper');
    expect(t.successes).toBeGreaterThan(3);
    expect(t.score).toBeGreaterThan(300);
  });

  it('switches modes and keeper on the fly', () => {
    const t = make('shoot', false);
    t.update(DT);
    expect(t.keeperVisible).toBe(false);
    t.setKeeper(true);
    expect([t.keeperVisible, t.stage]).toEqual([true, 'walkup']);
    t.setMode('save');
    expect([t.humanRole, t.targets.length]).toEqual(['keeper', 0]);
  });
});
