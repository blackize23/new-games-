import { describe, expect, it } from 'vitest';
import type { Difficulty, GameEvents } from '../../../src/core/contracts';
import { GOAL, SIM_DT } from '../../../src/core/constants';
import { EventBus } from '../../../src/core/EventBus';
import { mixSeed, Rng } from '../../../src/gameplay/rng';
import { TUNING } from '../../../src/gameplay/tuning';
import { SHOOTER } from './fixtures';
import { freeKick, makeSim, playKick } from './helpers';

const run = (sim: ReturnType<typeof makeSim>, seconds: number): void => { for (let i = 0; i < Math.round(seconds / SIM_DT); i++) sim.step(SIM_DT); };

describe('KickSim timeline', () => {
  it('waits in ready, runs for 1.2 s and strikes 0.2 s after the plant when nobody releases', () => {
    const sim = makeSim();
    run(sim, 1);
    expect(sim.snapshot.phase).toBe('ready');
    sim.aim({ x: 2, y: 1 });
    sim.startRun();
    const t0 = sim.snapshot.time;
    while (sim.snapshot.phase === 'runup') sim.step(SIM_DT);
    expect(sim.snapshot.time - t0).toBeCloseTo(TUNING.run.time, 1);
    expect(sim.snapshot.meter.released).toBe(true);
    while (sim.sinceStrike < 0) sim.step(SIM_DT);
    expect(sim.snapshot.time - t0).toBeCloseTo(TUNING.run.time + TUNING.strike.lead, 1);
    expect(sim.solution!.timing).toBe('overhit');
  });

  it('connects within 0.45 s of a normal release, and never keeps a very early one waiting over 0.7 s', () => {
    for (const charge of [0.12, 0.3, 0.56, 0.62, 0.7, 0.78, 0.85, 0.95]) {
      const sim = makeSim({ keeperActive: false });
      let at = -1;
      playKick(sim, { seed: 1, first: { x: 2, y: 1 }, charge }, (s) => { if (at < 0 && s.snapshot.meter.released) at = s.snapshot.time; });
      expect(sim.struckAt).toBeGreaterThan(0);
      expect(sim.struckAt - at).toBeLessThanOrEqual(charge >= 0.55 ? 0.45 : 0.7);
    }
  });

  it('fills the meter with the run and shows the sweet zone it uses', () => {
    const sim = makeSim();
    sim.startRun();
    let last = 0;
    while (sim.snapshot.kicker.run01 < 0.99) {
      sim.step(SIM_DT);
      expect(sim.snapshot.meter.value).toBeGreaterThanOrEqual(last);
      last = sim.snapshot.meter.value;
    }
    expect(last).toBeGreaterThan(1.1);
  });

  it('stutters once: frozen run, recoiling meter, smaller sweet zone', () => {
    const sim = makeSim();
    sim.startRun();
    sim.feint();
    expect(sim.snapshot.kicker.phase).toBe('runup');
    while (sim.snapshot.kicker.run01 < 0.7) sim.step(SIM_DT);
    const before = { run: sim.snapshot.kicker.run01, value: sim.snapshot.meter.value, width: sim.snapshot.meter.sweetMax - sim.snapshot.meter.sweetMin };
    sim.feint();
    let frozen = 0;
    while (sim.snapshot.kicker.phase === 'stutter') { sim.step(SIM_DT); frozen += SIM_DT; expect(sim.snapshot.kicker.run01).toBe(before.run); }
    expect(frozen).toBeCloseTo(TUNING.run.stutterTime, 1);
    expect(sim.snapshot.meter.value).toBeCloseTo(before.value - TUNING.meter.feintRecoil, 2);
    expect((sim.snapshot.meter.sweetMax - sim.snapshot.meter.sweetMin) / before.width).toBeCloseTo(0.7, 5);
    sim.feint();
    expect(sim.snapshot.kicker.phase).toBe('runup');
    while (sim.snapshot.kicker.run01 < 0.999) sim.step(SIM_DT);
    expect(sim.snapshot.meter.value).toBeGreaterThan(1.1);
  });

  it('cannot be frozen inside the sweet zone with a feint', () => {
    const sim = makeSim();
    sim.startRun();
    while (sim.snapshot.kicker.run01 < 0.795) sim.step(SIM_DT);
    sim.feint();
    let inside = 0;
    while (sim.snapshot.kicker.phase === 'stutter') {
      sim.step(SIM_DT);
      const m = sim.snapshot.meter;
      if (m.value >= m.sweetMin && m.value <= m.sweetMax) inside += SIM_DT;
    }
    expect(inside).toBeLessThan(0.15);
  });

  it('locks the aim at the release', () => {
    const sim = makeSim();
    sim.aim({ x: 2, y: 1 });
    sim.startRun();
    run(sim, 0.8);
    sim.release();
    sim.aim({ x: -3, y: 2 });
    expect(sim.snapshot.aim).toEqual({ x: 2, y: 1 });
  });
});

describe('KickSim rules', () => {
  it('resolves every kick within 3.5 s of the strike, with consistent outcomes (1500 random kicks and dives)', () => {
    const kinds: Record<string, number> = {};
    for (let i = 0; i < 1500; i++) {
      const r = new Rng(mixSeed(31, i));
      const sim = makeSim({ seed: i });
      playKick(sim, {
        seed: i, first: { x: r.range(-4.4, 4.4), y: r.range(0.1, 3) }, final: { x: r.range(-4.4, 4.4), y: r.range(0.1, 3) }, charge: r.range(0.12, 1.2), panenka: r.chance(0.08),
        feintAt: r.chance(0.2) ? 0.5 : undefined, dive: { at: r.range(-0.3, 0.4), target: { x: r.range(-3.6, 3.6), y: r.range(0.1, 2.4) } },
      });
      const o = sim.snapshot.outcome;
      expect(o).not.toBeNull();
      expect(sim.sinceStrike).toBeLessThanOrEqual(TUNING.outcome.maxFlight + 0.02);
      kinds[o!.kind] = (kinds[o!.kind] ?? 0) + 1;
      expect(o!.scored).toBe(o!.kind === 'goal');
      if (o!.kind === 'goal') { expect(Math.abs(o!.at.x)).toBeLessThan(GOAL.halfWidth); expect(o!.at.y).toBeLessThan(GOAL.height); expect(sim.snapshot.ball.pos.z).toBeLessThanOrEqual(-0.13); }
      if (o!.kind === 'save') expect(o!.touch).not.toBeNull();
      if (o!.kind === 'post') { expect(o!.hitPost).toBe(true); expect(o!.touch).toBeNull(); }
      if (o!.kind === 'wide' || o!.kind === 'over') expect(o!.touch).toBeNull();
      if (o!.topCorner) expect(o!.kind).toBe('goal');
      // The kick is over: nothing that happens later may contradict the scoreboard.
      for (let j = 0; j < 260; j++) sim.step(SIM_DT);
      const p = sim.snapshot.ball.pos;
      if (!o!.scored) expect(p.z < -0.13 && p.z > -1 && Math.abs(p.x) < GOAL.halfWidth - 0.13 && p.y < GOAL.height - 0.13, `kick ${i} ${o!.kind} ended in the net`).toBe(false);
    }
    for (const k of ['goal', 'save', 'post', 'wide', 'over']) expect(kinds[k] ?? 0, k).toBeGreaterThan(5);
  }, 60000);

  it('is deterministic for a seed and different for another', () => {
    const play = (seed: number): string => {
      const log: string[] = [];
      const sim = makeSim({ seed });
      playKick(sim, { seed, first: { x: 3, y: 1 }, final: { x: -2.6, y: 0.7 }, charge: 0.75, dive: { at: 0.05, target: { x: -2.5, y: 0.8 } } }, (s) => log.push(JSON.stringify(s.snapshot)));
      return log.join('\n');
    };
    expect(play(12)).toBe(play(12));
    expect(play(12)).not.toBe(play(13));
  });

  it('keeps a caught ball in the gloves', () => {
    const sim = makeSim({ seed: 3 });
    playKick(sim, { seed: 3, first: { x: 0.2, y: 1.1 }, charge: 0.35 });
    expect(sim.snapshot.outcome!.touch).toBe('catch');
    run(sim, 1.5);
    const { ball, keeper } = sim.snapshot;
    expect(ball.held && keeper.holding).toBe(true);
    expect(Math.hypot(ball.pos.x - keeper.hands.x, ball.pos.y - keeper.hands.y, ball.pos.z - keeper.hands.z)).toBeLessThan(0.2);
    expect(ball.pos.z).toBeGreaterThan(0);
  });

  it('falls with long arms when he catches in a side dive, then folds round the ball in front of the line', () => {
    const sim = makeSim({ seed: 2 });
    const to = { x: 1.3, y: 1.2 };
    playKick(sim, { seed: 2, first: to, charge: 0.3, dive: { at: 0.45, target: to } });
    expect(sim.snapshot.outcome!.touch).toBe('catch');
    const { ball, keeper: k } = sim.snapshot;
    const reach = (): number => Math.hypot(k.hands.x - k.chest.x, k.hands.y - k.chest.y);
    let inAir = 0;
    for (let t = 0; t < 1.5; t += SIM_DT) {
      sim.step(SIM_DT);
      if (k.phase !== 'dive') continue;
      inAir++;
      expect(reach()).toBeGreaterThan(0.75);
    }
    expect(inAir).toBeGreaterThan(20);
    expect(reach()).toBeLessThan(0.2);
    expect(ball.pos.z).toBeGreaterThan(0.6);
  });

  it('shows a landing marker that always contains the truth, starts vague and tightens', () => {
    for (let i = 0; i < 60; i++) {
      const sim = makeSim({ seed: i, keeperActive: false });
      const radii: number[] = [];
      playKick(sim, { seed: i, first: { x: 2.4, y: 1.4 }, charge: 0.6 }, (s) => {
        const h = s.landing;
        if (!h) return;
        radii.push(h.radius);
        expect(Math.hypot(h.at.x - s.solution!.target.x, h.at.y - s.solution!.target.y)).toBeLessThanOrEqual(h.radius + 1e-9);
      });
      expect(radii[0]!).toBeGreaterThan(1);
      expect(radii[radii.length - 1]!).toBeLessThan(0.35);
      for (let j = 1; j < radii.length; j++) expect(radii[j]!).toBeLessThanOrEqual(radii[j - 1]! + 1e-9);
    }
  });

  it('emits the story of a kick in order with full payloads', () => {
    const bus = new EventBus();
    const log: string[] = [];
    const types: (keyof GameEvents)[] = ['kick:runStart', 'kick:footstep', 'kick:feint', 'kick:release', 'kick:strike', 'keeper:dive', 'keeper:land', 'keeper:touch', 'ball:net', 'ball:post', 'ball:bounce', 'kick:outcome'];
    for (const t of types) bus.on(t, () => { log.push(t); });
    const steps: GameEvents['kick:footstep'][] = [];
    bus.on('kick:footstep', (e) => { steps.push(e); });
    const sim = makeSim({ bus, seed: 4 });
    playKick(sim, { seed: 4, first: { x: 2.8, y: 0.8 }, charge: 0.9, feintAt: 0.4, dive: { at: 0, target: { x: -2.8, y: 1 } } });
    run(sim, 1);
    expect(log.filter((l) => l === 'kick:footstep')).toHaveLength(TUNING.run.steps.length);
    const main = ['kick:runStart', 'kick:feint', 'kick:release', 'kick:strike', 'kick:outcome'];
    expect(log.filter((l) => main.includes(l))).toEqual(main);
    expect(log).toContain('keeper:dive');
    expect(log).toContain('keeper:land');
    expect(log).toContain('ball:net');
    const last = steps.at(-1)!;
    expect(steps[0]!.pos.z).toBeGreaterThan(last.pos.z);
    expect(last.strength).toBeGreaterThan(steps[0]!.strength);
  });

  it('mirrors the footsteps of left-footed kickers', () => {
    const xs = (foot: 'L' | 'R'): number[] => {
      const bus = new EventBus();
      const out: number[] = [];
      bus.on('kick:footstep', (e) => { out.push(e.pos.x); });
      const sim = makeSim({ bus, foot });
      sim.startRun();
      run(sim, 1.3);
      return out;
    };
    expect(xs('L')).toEqual(xs('R').map((x) => -x));
  });

  it('never lets difficulty touch a human shot', () => {
    const at = (difficulty: Difficulty): string => {
      const sim = makeSim({ seed: 9, keeperActive: false, pressure: 0.8, difficulty });
      playKick(sim, { seed: 9, first: { x: 2, y: 1 }, final: { x: -2, y: 2 }, charge: 0.7 });
      return JSON.stringify([sim.solution, sim.snapshot.meter]);
    };
    expect(at('legend')).toBe(at('rookie'));
  });

  it('narrows the ring of a human under pressure and nothing else: exact reticle, same latency, same dispersion', () => {
    const at = (pressure: number, composure: number): { width: number; sway: number; drift: number; struck: number } => {
      const sim = makeSim({ seed: 9, keeperActive: false, pressure, shooter: { ...SHOOTER, composure } });
      const aim = { x: 2, y: 1 };
      let sway = 0;
      playKick(sim, { seed: 9, first: aim, charge: 0.9 }, (s) => { sway = Math.max(sway, Math.hypot(s.snapshot.aim.x - aim.x, s.snapshot.aim.y - aim.y)); });
      const { sweetMin, sweetMax } = sim.snapshot.meter;
      // The ball goes where the reticle was when the button was released: the picture is the truth.
      expect(sim.intent!.finalAim).toEqual(sim.snapshot.aim);
      const { target } = sim.solution!;
      return { width: sweetMax - sweetMin, sway, drift: Math.hypot(target.x - sim.snapshot.aim.x, target.y - sim.snapshot.aim.y), struck: sim.struckAt };
    };
    const calm = at(0, 72), tense = at(1, 72), nervous = at(1, 40), ice = at(1, 100);
    expect(calm.sway).toBe(0);
    expect(calm.width).toBeCloseTo(0.12, 6);
    expect(tense.width).toBeLessThan(calm.width);
    expect(nervous.width).toBeLessThan(tense.width);
    expect(nervous.width).toBeGreaterThanOrEqual(0.12 * TUNING.nerves.sweetFloor - 1e-9);
    expect(ice.width).toBeGreaterThan(0.11);
    for (const p of [tense, nervous, ice]) { expect(p.sway).toBe(0); expect(p.struck).toBe(calm.struck); expect(p.drift).toBeCloseTo(calm.drift, 6); }
  });

  it('makes a nervous rival tremble, towards the middle and never onto the frame', () => {
    for (let seed = 0; seed < 40; seed++) for (const x of [-3.42, 3.42]) {
      const sim = makeSim({ seed, pressure: 1, humanShooter: false, shooter: { ...SHOOTER, composure: 0 } });
      sim.aim({ x, y: 2.19 });
      let moved = 0;
      for (let i = 0; i < 400; i++) {
        sim.step(SIM_DT);
        expect(Math.abs(sim.snapshot.aim.x)).toBeLessThanOrEqual(3.42 + 1e-9);
        expect(sim.snapshot.aim.y).toBeLessThanOrEqual(2.19 + 1e-9);
        moved = Math.max(moved, Math.hypot(sim.snapshot.aim.x - x, sim.snapshot.aim.y - 2.19));
      }
      expect(moved).toBeGreaterThan(0.05);
    }
  });

  it('plays an empty goal when the keeper is off', () => {
    const sim = freeKick({ seed: 1, first: { x: 0, y: 1 }, charge: 0.9 });
    expect(sim.snapshot.outcome!.kind).toBe('goal');
  });
});
