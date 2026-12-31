import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { createCameraDirector } from '../../../src/camera';
import type { StadiumId, Vec2 } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import { defaultSettings } from '../../../src/core/settings';
import { GoalProjection } from '../../../src/engine/GoalProjection';
import type { FrameContext } from '../../../src/engine/viewContracts';
import { MatchFlow } from '../../../src/gameplay/MatchFlow';
import { Training } from '../../../src/gameplay/Training';
import { TUNING } from '../../../src/gameplay/tuning';
import { HumanControllers } from '../../../src/input/HumanControllers';
import { makeSetup, makeTeam } from './fixtures';
import { DT, game, rig } from './inputRig';

type Kind = 'mouse' | 'touch';
const SCREENS = { '1280x720': [1280, 720], '844x390': [844, 390], '390x844': [390, 844] } as const;
const GROUNDS: StadiumId[] = ['caldera', 'harbor', 'rooftop'];
/** What the coordinator asks for: a still pointer is worth this much, a first small move does not jump more than this. */
const STILL = 0.01, JUMP = 0.02;
/** Pixels between the finger and the edge of the glass. */
const EDGE = 6;

/** The real camera, projection, input chain and match, in the order of `World.frame`. */
function scene(screen: keyof typeof SCREENS, stadium: StadiumId, pressure: number, human: 'shooter' | 'keeper' = 'shooter') {
  const [width, height] = SCREENS[screen];
  const bus = new EventBus();
  const camera = new PerspectiveCamera(40, width / height, 0.08, 260);
  const director = createCameraDirector(camera, bus, () => defaultSettings('es', false));
  director.setAspect(width / height);
  const projection = new GoalProjection(camera);
  const r = rig({ width, height, project: projection.toGoal });
  const flow = new MatchFlow({ setup: makeSetup({ humans: ['home'], firstShooter: human === 'shooter' ? 'home' : 'away', stadium }), bus, replays: () => false });
  const ctl = new HumanControllers(r.input, { aimAssist: () => false, mirrored: () => projection.mirrored });
  const view = human === 'shooter' ? 'kickerView' : 'keeperView';
  // As the staging does: a close-up first, then the view of the role.
  bus.on('match:stage', ({ stage, duration }) => {
    if (stage === 'walkup') director.shot('walkup', { subject: { x: 1.55, y: 1.3, z: 14.1 }, side: 1, duration });
    if (stage === 'ready') director.shot(view, { blend: 0.55 });
  });
  ctl.bind(flow);
  const context: FrameContext = { dt: DT, realDt: DT, time: 0, snapshot: null, camera, pressure };
  const tick = (n = 1): void => {
    for (let i = 0; i < n; i++) {
      r.input.update(DT); ctl.update(DT); flow.update(DT);
      context.snapshot = flow.view; context.time += DT;
      director.update(context);
    }
  };
  let guard = 0;
  while (flow.stage !== 'ready' && guard++ < 600) { tick(); if (flow.stage === 'walkup' && flow.stageTime > 0.3) flow.skip(); }
  const px = (x: number, y: number): [number, number] => {
    const ndc: Vec2 = { x: 0, y: 0 };
    projection.toScreen({ x, y, z: 0 }, ndc);
    return [(ndc.x + 1) * width / 2, (1 - ndc.y) * height / 2];
  };
  /** Pixel of the finger that puts the reticle there: the aim floats above it. */
  const finger = (kind: Kind, x: number, y: number): [number, number] => { const [a, b] = px(x, y); return [a, b + (kind === 'touch' ? r.input.touchLift * height / 2 : 0)]; };
  return { ...r, flow, ctl, tick, projection, px, finger, width, height };
}
type Scene = ReturnType<typeof scene>;
const run = (s: Scene, to: number): void => { let n = 0; while (s.flow.view.kicker.run01 < to && s.flow.view.phase !== 'strike' && n++ < 200) s.tick(); };
const gap = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
const copy = (p: Vec2): Vec2 => ({ x: p.x, y: p.y });
/** Every picture a shooter can see: three screens, three grounds, a calm kick and one that decides. */
const everywhere = (each: (s: Scene, what: string) => void): void => {
  for (const screen of Object.keys(SCREENS) as (keyof typeof SCREENS)[]) for (const stadium of GROUNDS) for (const pressure of [0, 1]) each(scene(screen, stadium, pressure), `${screen} ${stadium} pressure ${pressure}`);
};
const CORNERS: [number, number][] = [[-3.1, 0.3], [3.1, 0.3], [-3.1, 2.1], [3.1, 2.1]];

describe('the shot goes where the reticle is', () => {
  it('keeps the target of a pointer that does not move, from the press to the release', () => {
    let worst = 0;
    for (const kind of ['mouse', 'touch'] as const) everywhere((s, what) => {
      s.tick(60);
      const at = s.finger(kind, 3.1, 0.3);
      if (kind === 'mouse') { s.pixel(kind, 'pointermove', ...at, 0); s.tick(30); }
      s.pixel(kind, 'pointerdown', ...at);
      const start = copy(s.ctl.reticle);
      expect(gap(start, { x: 3.1, y: 0.3 }), what).toBeLessThan(0.05);
      run(s, 0.8);
      const shown = copy(s.flow.view.aim);
      s.pixel(kind, 'pointerup', ...at, 0);
      s.tick();
      expect(s.flow.view.meter.released, what).toBe(true);
      worst = Math.max(worst, gap(s.flow.view.aim, shown), gap(s.flow.view.aim, start));
    });
    expect(worst).toBeLessThan(STILL);
  });

  it('never chips a panenka that the reticle did not announce: a still finger at the foot of a post', () => {
    everywhere((s, what) => {
      s.tick(60);
      const at = s.finger('touch', 3.1, 0.05);
      s.pixel('touch', 'pointerdown', ...at);
      run(s, 0.8);
      expect(s.ctl.panenkaArmed, what).toBe(false);
      s.pixel('touch', 'pointerup', ...at, 0);
      let n = 0;
      while (s.flow.view.phase !== 'flight' && n++ < 100) s.tick();
      expect(s.flow.view.kicker.style, what).not.toBe('panenka');
    });
  });

  it('moves the target by what the pointer moved, without a jump at the first small move', () => {
    let worst = 0;
    everywhere((s, what) => {
      s.tick(60);
      const [x, y] = s.finger('touch', -2.6, 1.2);
      s.pixel('touch', 'pointerdown', x, y);
      run(s, 0.75);
      const before = copy(s.flow.view.aim);
      s.pixel('touch', 'pointermove', x + 0.5, y);
      s.tick();
      worst = Math.max(worst, gap(s.flow.view.aim, before));
      // A real drag moves it by the same distance that the finger covers over the goal of that moment.
      const from = copy(s.projection.toGoal(((x + 0.5) / s.width) * 2 - 1, 0)!), to = copy(s.projection.toGoal(((x + 60) / s.width) * 2 - 1, 0)!);
      const start = copy(s.ctl.reticle);
      s.pixel('touch', 'pointermove', x + 60, y);
      expect(s.ctl.reticle.x - start.x, what).toBeCloseTo(to.x - from.x, 1);
    });
    expect(worst).toBeLessThan(JUMP);
  });

  it('reaches every corner with the finger in portrait, whichever corner the run started at', () => {
    for (const stadium of GROUNDS) for (const pressure of [0, 1]) for (const first of CORNERS) for (const last of CORNERS) {
      const s = scene('390x844', stadium, pressure);
      s.tick(60);
      const at = s.finger('touch', ...first);
      s.pixel('touch', 'pointerdown', ...at);
      run(s, 0.6);
      let [x, y] = at;
      const what = `${stadium} pressure ${pressure} from ${first} to ${last}`;
      // Drag as a person does: towards the corner until the reticle is there or the glass ends.
      for (let n = 0; n < 60 && gap(s.ctl.reticle, { x: last[0], y: last[1] }) > 0.08; n++) {
        const here = s.px(s.ctl.reticle.x, s.ctl.reticle.y), there = s.px(...last);
        x = Math.min(s.width - EDGE, Math.max(EDGE, x + there[0] - here[0]));
        y = Math.min(s.height - EDGE, Math.max(EDGE, y + there[1] - here[1]));
        s.pixel('touch', 'pointermove', x, y);
      }
      expect(gap(s.ctl.reticle, { x: last[0], y: last[1] }), what).toBeLessThan(0.1);
    }
  });

  it('puts the reticle under a mouse that was already waiting when the picture arrives', () => {
    everywhere((s, what) => {
      s.pixel('mouse', 'pointermove', s.width * 0.7, s.height * 0.45, 0);
      s.tick(60);
      const under = copy(s.projection.toGoal(0.4, 0.1)!);
      expect(gap(s.ctl.reticle, under), what).toBeLessThan(0.05);
    });
  });

  it('keeps the target of a goalkeeper whose pointer does not move, and dives there', () => {
    for (const screen of Object.keys(SCREENS) as (keyof typeof SCREENS)[]) for (const stadium of GROUNDS) {
      const s = scene(screen, stadium, 1, 'keeper');
      s.tick(50);
      const at = s.finger('mouse', 2.4, 1.4);
      s.pixel('mouse', 'pointermove', ...at, 0);
      const start = copy(s.ctl.reticle);
      let n = 0;
      while (s.flow.view.phase !== 'flight' && n++ < 600) s.tick();
      s.tick(6);
      expect(gap(s.ctl.reticle, start), screen).toBeLessThan(STILL);
      s.pixel('mouse', 'pointerdown', ...at);
      s.tick();
      expect(gap(s.flow.view.keeper.target!, start), screen).toBeLessThan(STILL);
    }
  });
});

describe('a tap is not a kick', () => {
  /** In the walk-up, one frame before the whistle. */
  const walkup = (humans: ('home' | 'away')[], first: 'home' | 'away' = 'home') => {
    const g = game(humans, first);
    g.tick(3); g.flow.skip(); g.tick(30);
    expect(g.flow.stage).toBe('walkup');
    return g;
  };
  /** Seconds between the two taps, and how long each one lasts. */
  const TAPS = [[0.09, 0.05], [0.15, 0.07], [0.22, 0.1], [0.28, 0.16]] as const;
  const frames = (s: number): number => Math.round(s / DT);
  type Device = 'mouse' | 'touch' | 'key' | 'pad';
  const down = (g: ReturnType<typeof game>, d: Device): void => { if (d === 'mouse') g.mouse('pointerdown', 2, 1, 1); else if (d === 'touch') g.touch('pointerdown', 7, 2, 1); else if (d === 'key') g.key('keydown', 'Enter'); else g.pad([0, 0], [0]); };
  const up = (g: ReturnType<typeof game>, d: Device): void => { if (d === 'mouse') g.mouse('pointerup', 2, 1, 0); else if (d === 'touch') g.touch('pointerup', 7, 2, 1); else if (d === 'key') g.key('keyup', 'Enter'); else g.pad([0, 0], []); };

  it('ignores the second tap of whoever skips the walk-up, on every device', () => {
    for (const d of ['mouse', 'touch', 'key', 'pad'] as const) for (const [apart, long] of TAPS) {
      const g = walkup(['home']);
      down(g, d); g.tick(Math.max(1, frames(long))); up(g, d);
      g.tick(Math.max(1, frames(apart - long)));
      expect(g.flow.stage, d).toBe('ready');
      down(g, d); g.tick(Math.max(1, frames(long))); up(g, d);
      g.tick(30);
      expect(g.flow.stage, `${d} ${apart}`).toBe('ready');
      expect(g.flow.view.phase, `${d} ${apart}`).toBe('ready');
      expect(g.flow.view.kicker.run01, `${d} ${apart}`).toBe(0);
    }
  });

  it('does not lose a hold that comes right after a skip: it starts as soon as it cannot be a tap', () => {
    const g = walkup(['home']);
    down(g, 'touch'); g.tick(4); up(g, 'touch'); g.tick(4);
    down(g, 'touch');
    let n = 0;
    while (g.flow.stage !== 'live' && n++ < 60) g.tick();
    expect((n + 8) * DT).toBeLessThanOrEqual(TUNING.input.echo + 2 * DT);
    g.until(0.9);
    up(g, 'touch'); g.tick();
    expect(g.flow.view.meter.released).toBe(true);
  });

  it('starts an honest press in the same frame', () => {
    const g = walkup(['home']);
    g.flow.skip(); g.tick(25);
    down(g, 'mouse'); g.tick();
    expect(g.flow.stage).toBe('live');
    expect(g.flow.view.kicker.run01).toBeGreaterThan(0);
  });

  it('takes the run back when the finger leaves before the first foot lands, and the kick is still there', () => {
    const g = game(['home']);
    const heard: string[] = [];
    for (const t of ['kick:release', 'kick:strike', 'world:whistle'] as const) g.bus.on(t, () => { heard.push(t); });
    g.ready(); g.tick(30);
    heard.length = 0;
    for (const long of [1, 4, 8, 11]) {
      down(g, 'touch'); g.tick(long);
      const reached = g.flow.view.kicker.run01;
      expect(reached).toBeGreaterThan(0);
      up(g, 'touch');
      // He steps back to his mark: no cut in the picture.
      let last = reached;
      for (let n = 0; n < 30; n++) { g.tick(); const now = g.flow.view.kicker.run01; expect(now).toBeLessThanOrEqual(last); expect(last - now).toBeLessThan(0.04); last = now; }
      expect(g.flow.stage).toBe('ready');
      expect(g.flow.view.phase).toBe('ready');
      expect(g.flow.view.kicker.phase).toBe('idle');
      expect(g.flow.view.meter.value).toBe(0);
      expect(g.flow.view.meter.active).toBe(false);
    }
    expect(heard).toEqual([]);
    down(g, 'touch'); g.until(0.9); up(g, 'touch');
    let n = 0;
    while (g.flow.stage === 'live' && n++ < 600) g.tick();
    expect(g.flow.score.marks.home[0]).not.toBeNull();
  });

  it('never adds taps up: what was taken back is gone, however fast they come', () => {
    // Seconds of press and gap: QA made a shot out of each of these.
    for (const [long, gap] of [[0.09, 0.07], [0.1, 0.06], [0.12, 0.09], [0.15, 0.05], [0.18, 0.03]] as const) {
      const g = game(['home']);
      g.ready(); g.tick(40);
      for (let n = 0; n < 30; n++) {
        g.mouse('pointerdown', 2, 1, 1); g.tick(Math.round(long / DT)); g.mouse('pointerup', 2, 1, 0); g.tick(Math.max(1, Math.round(gap / DT)));
        expect(g.flow.view.meter.released, `${long} ${gap} tap ${n + 1}`).toBe(false);
        expect(g.flow.view.kicker.run01, `${long} ${gap} tap ${n + 1}`).toBeLessThan(TUNING.run.steps[0]!);
      }
      g.tick(30);
      expect(g.flow.stage).toBe('ready');
    }
  });

  it('starts a new run from the mark for a press that comes while he walks back, only if it is still held', () => {
    const g = game(['home']);
    g.ready(); g.tick(40);
    down(g, 'touch'); g.tick(10); up(g, 'touch'); g.tick(2);
    const back = g.flow.view.kicker.run01;
    expect(back).toBeGreaterThan(0.05);
    down(g, 'touch');
    // Down to the mark, and only from there up again. The turn may fall inside a frame.
    const path = [back];
    while (path.length < 30) { g.tick(); path.push(g.flow.view.kicker.run01); }
    const turn = path.indexOf(Math.min(...path));
    expect(turn).toBeGreaterThan(1);
    expect(path[turn]).toBeLessThan((2 * DT) / TUNING.run.time);
    for (let n = 1; n < path.length; n++) if (n <= turn) expect(path[n]).toBeLessThan(path[n - 1]!); else expect(path[n]).toBeGreaterThan(path[n - 1]!);
    g.until(0.9); up(g, 'touch'); g.tick();
    expect(g.flow.view.meter.released).toBe(true);
  });

  it('starts the run of whoever presses in the walk-up and keeps holding, where the finger is', () => {
    for (const d of ['mouse', 'touch', 'key', 'pad'] as const) {
      const g = walkup(['home']);
      down(g, d);
      g.tick(1);
      expect(g.flow.stage, d).toBe('ready');
      let n = 1;
      while (g.flow.stage === 'ready' && n++ < 60) g.tick();
      expect(n * DT, d).toBeGreaterThanOrEqual(TUNING.input.echo - DT);
      expect(n * DT, d).toBeLessThanOrEqual(TUNING.input.echo + 3 * DT);
      if (d === 'mouse') expect(g.flow.view.aim.x).toBeCloseTo(2, 2);
      g.until(0.9); up(g, d); g.tick(2);
      expect(g.flow.view.meter.released, d).toBe(true);
    }
    // In goal a hold asks for nothing.
    const k = walkup(['away']);
    down(k, 'touch'); k.tick(60);
    expect(k.flow.view.keeper.phase).toBe('set');
  });

  it('never dives with a tap that skips, nor for a run that can still be taken back', () => {
    for (const d of ['mouse', 'touch', 'key', 'pad'] as const) for (const [apart, long] of TAPS) {
      const g = walkup(['away']);
      down(g, d); g.tick(Math.max(1, frames(long))); up(g, d);
      g.tick(Math.max(1, frames(apart - long)));
      // The rival starts at the worst moment: under the second tap.
      down(g, d); g.tick(3); up(g, d); g.tick(3);
      expect(g.flow.view.keeper.phase, d).toBe('set');
    }
    // Two players: a tap of the shooter does not empty the goal, and the pad of the keeper does not dive with the tap that skipped.
    const g = walkup(['home', 'away']);
    g.ctl.padDive(0.8, 0); expect(g.flow.stage).toBe('ready');
    g.tick(20);
    down(g, 'touch'); g.tick(3); g.ctl.padDive(0.8, 0); g.tick(3); up(g, 'touch'); g.tick(30);
    expect(g.flow.view.keeper.phase).toBe('set');
    expect(g.flow.stage).toBe('ready');
    down(g, 'touch'); g.tick(4); g.ctl.padDive(0.8, 0); g.tick(4);
    // An honest dive in the first instants of the run is kept until the run is certain.
    expect(g.flow.view.keeper.phase).toBe('set');
    g.tick(8);
    expect(g.flow.view.keeper.phase).not.toBe('set');
    expect(g.flow.view.keeper.target!.x).toBeGreaterThan(2);
  });
});

describe('a pause in the run', () => {
  const hold = { mouse: (g: G) => g.mouse('pointerdown', 0, 0, 1), touch: (g: G) => g.touch('pointerdown', 9, 0, -0.3), key: (g: G) => g.key('keydown', 'Enter'), pad: (g: G) => g.pad([0, 0], [0]) };
  const drop = { mouse: (g: G) => g.mouse('pointerup', 0, 0, 0), touch: (g: G) => g.touch('pointerup', 9, 0, -0.3), key: (g: G) => g.key('keyup', 'Enter'), pad: (g: G) => g.pad([0, 0], []) };
  type G = ReturnType<typeof game>;
  /** In the run, aiming at (2.5, 1.2), with the meter at `value`. */
  const running = (value = 0.5, humans: ('home' | 'away')[] = ['home']): G => {
    const g = game(humans);
    g.ready(); g.tick(30);
    g.mouse('pointerdown', 2.5, 1.2, 1);
    g.until(value);
    return g;
  };
  const state = (g: G) => ({ run: g.flow.view.kicker.run01, meter: g.flow.view.meter.value, aim: copy(g.flow.view.aim), keeper: g.flow.view.keeper.x, time: g.flow.view.time, stage: g.flow.stageTime });

  it('stands still after it until the player holds again with any device, and then goes on', () => {
    for (const d of ['mouse', 'touch', 'key', 'pad'] as const) {
      const g = running();
      const before = state(g);
      g.pause();
      g.mouse('pointerup', 0, 0, 0);
      g.mouse('pointermove', -1, 0.2, 0);
      g.resume();
      expect(g.flow.waiting, d).toBe(true);
      g.tick(400);
      g.mouse('pointermove', -2, 2, 0);
      g.tick(5);
      expect(state(g), d).toEqual(before);
      hold[d](g);
      g.tick(Math.ceil(TUNING.input.hold / DT) + 2);
      expect(g.flow.waiting, d).toBe(false);
      const after = state(g);
      expect(after.run, d).toBeGreaterThan(before.run);
      expect(after.run - before.run, d).toBeLessThan(0.05);
      expect(gap(after.aim, before.aim), d).toBeLessThan(1e-6);
      g.until(0.9);
      drop[d](g);
      g.tick(2);
      expect(g.flow.view.meter.released, d).toBe(true);
      expect(gap(g.flow.view.aim, before.aim), d).toBeLessThan(1e-6);
      expect(g.ctl.panenkaArmed, d).toBe(false);
    }
  });

  it('does not go on with a tap, so a double click on "resume" shoots nothing', () => {
    const g = running();
    g.pause(); g.resume();
    const before = state(g);
    for (let i = 0; i < 4; i++) { g.mouse('pointerdown', 0, 1, 1); g.tick(7); g.mouse('pointerup', 0, 1, 0); g.tick(7); }
    expect(state(g)).toEqual(before);
    expect(g.flow.waiting).toBe(true);
  });

  it('moves the aim after it by what the pointer moves', () => {
    const g = running();
    g.pause(); g.mouse('pointerup', 0, 0, 0); g.resume();
    g.mouse('pointerdown', 0, 0.4, 1);
    g.tick(20);
    g.mouse('pointermove', 0.5, 0.9, 1);
    g.tick();
    expect(g.flow.view.aim.x).toBeCloseTo(3, 5);
    expect(g.flow.view.aim.y).toBeCloseTo(1.7, 5);
  });

  it('stops the goalkeeper of the other player too', () => {
    const g = running(0.5, ['home', 'away']);
    g.pause(); g.mouse('pointerup', 0, 0, 0); g.resume();
    const before = state(g);
    g.key('keydown', 'KeyD'); g.tick(60); g.key('keydown', 'Enter'); g.tick(60);
    g.ctl.padDive(0.8, 0); g.tick(10);
    expect(state(g)).toEqual(before);
    expect(g.flow.view.keeper.phase).toBe('set');
    // The keyboard belongs to the goalkeeper: only the shooter moves the kick on.
    expect(g.flow.waiting).toBe(true);
    hold.touch(g); g.tick(20);
    expect(g.flow.waiting).toBe(false);
  });

  it('asks for nothing when nobody was holding: before the run, after the release and for a goalkeeper', () => {
    const early = game(['home']);
    early.ready(); early.pause(); early.resume(); early.tick(5);
    expect(early.flow.waiting).toBe(false);
    const late = running(0.9);
    late.mouse('pointerup', 2.5, 1.2, 0);
    late.pause(); late.resume();
    expect(late.flow.waiting).toBe(false);
    let n = 0;
    while (late.flow.stage === 'live' && n++ < 600) late.tick();
    expect(late.flow.score.marks.home[0]).not.toBeNull();
    const keeper = game(['away']);
    keeper.ready();
    n = 0;
    while (keeper.flow.view.kicker.run01 < 0.4 && n++ < 600) keeper.tick();
    keeper.pause(); keeper.resume();
    expect(keeper.flow.waiting).toBe(false);
  });

  it('is what happens when the system takes the finger or the gamepad away: no kick that nobody made', () => {
    const g = game(['home']);
    g.ready(); g.tick(30);
    g.touch('pointerdown', 5, 2, 1);
    g.until(0.6);
    g.touch('pointercancel', 5, 2, 1);
    g.tick(60);
    expect(g.flow.view.meter.released).toBe(false);
    expect(g.flow.waiting).toBe(true);
    const p = game(['home']);
    p.ready(); p.tick(30);
    p.pad([0, 0], [0]);
    p.until(0.6);
    p.pads.length = 0;
    p.tick(60);
    expect(p.flow.view.meter.released).toBe(false);
    expect(p.flow.waiting).toBe(true);
  });

  it('can be ended by a finger although nobody told that the one before had left', () => {
    const g = game(['home']);
    g.ready(); g.tick(30);
    g.touch('pointerdown', 5, 2, 1);
    g.until(0.5);
    g.pause(); g.resume();
    g.el.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'touch', pointerId: 8, isPrimary: true, buttons: 1, clientX: 500, clientY: 250 }));
    g.tick(20);
    expect(g.flow.waiting).toBe(false);
    expect(g.flow.view.kicker.phase).toBe('runup');
  });

  it('works the same in training, and so does a tap', () => {
    const r = rig();
    const flow = new Training({ mode: 'shoot', keeper: true, difficulty: 'pro', seed: 4, team: makeTeam('home'), bus: new EventBus() });
    const ctl = new HumanControllers(r.input, { aimAssist: () => false, mirrored: () => false });
    ctl.bind(flow);
    const tick = (n: number): void => { for (let i = 0; i < n; i++) { r.input.update(DT); ctl.update(DT); flow.update(DT); } };
    tick(60);
    r.mouse('pointerdown', 2, 1, 1); tick(6); r.mouse('pointerup', 2, 1, 0); tick(30);
    expect(flow.stage).toBe('ready');
    expect(flow.kicks).toBe(0);
    r.mouse('pointerdown', 2, 1, 1); tick(40); r.mouse('pointerup', 2, 1, 0);
    expect(flow.view.meter.released || flow.stage === 'live').toBe(true);
    let n = 0;
    while (flow.kicks === 0 && n++ < 600) tick(1);
    tick(200);
    expect(flow.stage).toBe('ready');
    r.mouse('pointerdown', 2, 1, 1); tick(30);
    ctl.interrupt();
    const { run01 } = flow.view.kicker;
    tick(120);
    expect(flow.waiting).toBe(true);
    expect(flow.view.kicker.run01).toBe(run01);
    // Another kind of practice is another kick: nothing waits any more.
    flow.setMode('save');
    expect(flow.waiting).toBe(false);
  });

  it('comes with the focus: a window that is left while a gamepad holds the run asks for the pause', () => {
    const g = game(['home']);
    let asked = 0;
    g.input.on('pause', () => { asked++; });
    g.ready(); g.tick(30);
    g.pad([0, 0], [0]);
    g.until(0.4);
    g.host.dispatchEvent(new Event('blur'));
    expect(asked).toBe(1);
  });
});

describe('a picture that changes under the pointer', () => {
  it('does not move the target when the screen turns in the run, and follows the finger again afterwards', () => {
    const g = game(['home']);
    g.ready(); g.tick(40);
    g.pixel('touch', 'pointerdown', 700, 250);
    g.until(0.4);
    const held = copy(g.flow.view.aim);
    for (const [w, h] of [[500, 1000], [1000, 500], [1000, 400]] as const) {
      g.el.resize(w, h);
      // The same finger is at another share of another picture.
      g.pixel('touch', 'pointermove', 0.3 * w, 0.7 * h);
      g.tick();
      expect(gap(g.flow.view.aim, held), `${w}x${h}`).toBeLessThan(1e-9);
    }
    g.pixel('touch', 'pointermove', 300 + 100, 280);
    g.tick();
    expect(g.flow.view.aim.x).toBeCloseTo(held.x + 1, 5);
  });
});

describe('a button that went down somewhere else', () => {
  it('does not start the run when the pause button is dragged over the pitch', () => {
    const g = game(['home']);
    g.ready(); g.tick(30);
    // The press belongs to the button of the interface: the pitch only sees the mouse arrive with it down.
    for (let i = 0; i < 6; i++) { g.mouse('pointermove', -4 + i, 1, 1); g.tick(3); }
    g.mouse('pointermove', 2, 1, 3); g.tick(3);
    g.mouse('pointerup', 2, 1, 0);
    g.tick(5);
    expect(g.flow.stage).toBe('ready');
    expect(g.flow.view.phase).toBe('ready');
    expect(g.ctl.reticle.x).toBeCloseTo(2, 5);
    g.mouse('pointerdown', 2, 1, 1); g.tick();
    expect(g.flow.stage).toBe('live');
  });
});
