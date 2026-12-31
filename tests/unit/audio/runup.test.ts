import { PerspectiveCamera } from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAudio } from '../../../src/audio';
import manifest from '../../../src/audio/manifest.json';
import { RunUp } from '../../../src/audio/runup';
import type { CueName } from '../../../src/audio/library';
import type { MatchSetup, MatchStage } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import type { AudioEngine, FrameContext } from '../../../src/engine/viewContracts';
import { KickSim } from '../../../src/gameplay/KickSim';
import { TUNING } from '../../../src/gameplay/tuning';
import { FakeHost, settings, type FakeNode } from './fakes';

const DT = 1 / 60;
const SETUP = { mode: 'quick', humans: ['home'], stakes: 0.2 } as unknown as MatchSetup;

describe('run-up follower', () => {
  it('rises once, lets go when the run stands still or goes back, and rises again', () => {
    const r = new RunUp();
    expect(r.follow(0, DT)).toBeNull();
    expect(r.follow(0.1, DT)).toBe('rise');
    expect(r.follow(0.2, DT)).toBeNull();
    // One picture without a step of the simulation is not a stop.
    expect(r.follow(0.2, DT)).toBeNull();
    const held = Array.from({ length: 20 }, () => r.follow(0.2, DT));
    expect(held.filter((x) => x === 'fall')).toHaveLength(1);
    expect(r.follow(0.25, DT)).toBe('rise');
    expect(r.follow(0, DT)).toBe('fall');
    expect(r.follow(0.05, DT)).toBe('rise');
  });
});

describe('the stands and the run', () => {
  let host: FakeHost, bus: EventBus, audio: AudioEngine, sim: KickSim;
  const camera = new PerspectiveCamera(24, 16 / 9);
  const frame = { dt: DT, realDt: DT, time: 0, snapshot: null, pressure: 0.3, camera } as unknown as FrameContext;
  /** Sources of one cue that have not been told to stop. */
  const sounding = (cue: CueName): FakeNode[] => {
    const lengths = Object.values(manifest.sprites).flatMap((s) => (s.cues as Record<string, number[][]>)[cue] ?? []);
    return host.ctx.nodes.filter((n) => n.kind === 'source' && !n.stopped && n.started !== null && lengths.some(([at, length]) => n.started!.offset >= at! - 0.01 && Math.abs(n.started!.offset + n.started!.length - at! - length!) < 0.01));
  };
  /** How many seconds into the recording a sound entered. */
  const entered = (n: FakeNode): number => n.started!.offset - manifest.sprites.stands.cues.swell.find(([at, length]) => n.started!.offset >= at! && n.started!.offset < at! + length!)![0]!;
  const stage = (s: MatchStage): void => { bus.emit('match:stage', { stage: s, duration: 0 }); };
  const show = (seconds: number, moving = true): void => {
    for (let t = 0; t < seconds; t += DT) {
      if (moving) sim.step(DT);
      host.ctx.currentTime += DT;
      audio.update({ ...frame, snapshot: sim.snapshot });
    }
  };

  beforeEach(async () => {
    host = new FakeHost();
    bus = new EventBus();
    audio = createAudio(bus, settings, host);
    await audio.unlock();
    audio.setScene('match');
    bus.emit('match:start', SETUP);
    await new Promise((r) => { setTimeout(r, 0); });
    sim = new KickSim({
      foot: 'R', shooter: { power: 75, accuracy: 85, curve: 60, composure: 80 }, keeper: { reflexes: 80, reach: 80, reading: 60, composure: 70 },
      seed: 7, humanShooter: false, humanKeeper: false, difficulty: 'legend', pressure: 0.3, bus,
    });
    stage('ready');
    show(0.3);
  });
  afterEach(() => { audio.dispose(); });
  const go = (): void => { sim.startRun(); stage('live'); };

  it('rises with the run so that its top is the strike', () => {
    expect(sounding('swell')).toHaveLength(0);
    go();
    show(0.4);
    const [swell] = sounding('swell');
    const left = TUNING.run.time + TUNING.strike.lead;
    expect(entered(swell!)).toBeCloseTo(2.6 - left, 1);
  });

  it('falls when the run is taken back, and starts again with the next one', () => {
    go();
    show(0.5);
    expect(sounding('swell')).toHaveLength(1);
    stage('ready');
    expect(sounding('swell')).toHaveLength(0);
    show(1, false);
    expect(sounding('swell')).toHaveLength(0);
    stage('live');
    show(0.3);
    expect(sounding('swell')).toHaveLength(1);
  });

  it('waits behind a pause and after it, as long as the run is frozen, and goes on from there', () => {
    go();
    show(0.6);
    audio.setPaused(true);
    expect(sounding('swell')).toHaveLength(0);
    show(1, false);
    audio.setPaused(false);
    show(2, false);
    expect(sounding('swell')).toHaveLength(0);
    const { run01 } = sim.snapshot.kicker;
    show(0.1);
    const [swell] = sounding('swell');
    expect(entered(swell!)).toBeCloseTo(2.6 - (1 - run01) * TUNING.run.time - TUNING.strike.lead, 1);
  });

  it('lets go when the picture stops without any pause at all', () => {
    go();
    show(0.6);
    show(0.3, false);
    expect(sounding('swell')).toHaveLength(0);
  });

  it.each([
    { name: 'wide', aim: { x: 5.6, y: 0.2 }, sound: 'board', silent: 'seats' },
    { name: 'over', aim: { x: 0.5, y: 4.6 }, sound: 'seats', silent: 'board' },
  ] as const)('follows a real ball that goes $name to where it ends', ({ aim, sound, silent, name }) => {
    let kind = '';
    bus.on('kick:outcome', (o) => { kind = o.kind; });
    sim.aim(aim);
    go();
    let heard = 0, other = 0;
    for (let t = 0; t < 4; t += DT) {
      const k = sim.snapshot.kicker;
      if (k.run01 >= 0.78 && k.phase === 'runup') sim.release({ panenka: false });
      show(DT / 2);
      heard = Math.max(heard, sounding(sound).length);
      other = Math.max(other, sounding(silent).length);
    }
    expect(kind).toBe(name);
    expect(heard).toBe(1);
    expect(other).toBe(0);
    expect(sounding('whiff').length).toBe(1);
  });

  it('slides on the knees for as long as the picture', () => {
    bus.emit('kicker:slide', { pos: { x: 2, y: 0, z: 8 }, duration: 1.2 });
    const [slide] = sounding('slide');
    expect(slide!.playbackRate.value).toBeCloseTo(1, 1);
  });
});
