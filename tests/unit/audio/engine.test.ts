import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAudio } from '../../../src/audio';
import { MAX_VOICES } from '../../../src/audio/shots';
import type { KickSetup, MatchSetup, ScoreState, ShotSolution } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import type { AudioEngine, FrameContext } from '../../../src/engine/viewContracts';
import { FakeHost, settings, type FakeNode } from './fakes';

const SHOT: ShotSolution = { velocity: { x: 0, y: 2, z: -25 }, spin: { x: 0, y: 0, z: 0 }, target: { x: 2, y: 1 }, timing: 'good', style: 'power', power01: 0.9, flightTime: 0.45 };
const SPOT = { x: 0, y: 0.13, z: 11 };
const SETUP = { mode: 'quick', humans: ['home'], stakes: 0.2 } as unknown as MatchSetup;
const KICK: KickSetup = { index: 0, shooter: 'home', round: 1, matchPoint: null, pressure: 0.2 };
const frame = { dt: 0.016, realDt: 0.016, time: 0, snapshot: null, pressure: 0, camera: { matrixWorldInverse: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -2, -21, 1] } } } as unknown as FrameContext;

let host: FakeHost;
let bus: EventBus;
let audio: AudioEngine;

/** Let the audio clock and the engine run. */
async function run(seconds: number, pressure = 0): Promise<void> {
  for (let t = 0; t < seconds; t += 0.05) {
    host.ctx.currentTime += 0.05;
    audio.update({ ...frame, pressure });
    await Promise.resolve();
  }
}
/** Start a match after unlocking. */
async function kickOff(pressure = 0.2): Promise<void> {
  await audio.unlock();
  audio.setScene('menu');
  bus.emit('match:start', SETUP);
  bus.emit('match:kickSetup', { ...KICK, pressure });
  bus.emit('match:stage', { stage: 'intro', duration: 3 });
  audio.setScene('match');
  bus.emit('match:stage', { stage: 'ready', duration: 0 });
  await run(0.5, pressure);
}
/** Gain of the layer that plays a file. */
const level = (file: string): number => (host.ctx.playing(file)[0]?.to[0] as FakeNode | undefined)?.gain.value ?? 0;

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  host = new FakeHost();
  bus = new EventBus();
  audio = createAudio(bus, settings, host);
});
afterEach(() => { audio.dispose(); vi.restoreAllMocks(); });

describe('audio engine', () => {
  it('is silent and harmless before the first gesture', () => {
    audio.setScene('menu');
    bus.emit('ui:click', {});
    bus.emit('kick:strike', { solution: SHOT, pos: SPOT });
    audio.update(frame);
    expect(host.ctx.nodes).toHaveLength(0);
    expect(host.requested).toHaveLength(0);
  });

  it('downloads the menu before the gesture but decodes nothing', () => {
    bus.emit('app:ready', {});
    expect(host.requested.map((f) => f.split('.')[0])).toEqual(['ui', 'music_menu']);
  });

  it('starts the menu music in a loop after unlocking', async () => {
    await audio.unlock();
    audio.setScene('menu');
    await run(0.3);
    const [music] = host.ctx.playing('music_menu');
    expect(host.ctx.state).toBe('running');
    expect(music?.loop).toBe(true);
    expect(music!.loopEnd - music!.loopStart).toBeCloseTo(61.44, 4);
  });

  it('answers the first press with the logo it could not play, and lets the groove enter after it', async () => {
    bus.emit('ui:logo', {});
    await audio.unlock();
    bus.emit('ui:confirm', {});
    audio.setScene('menu');
    await run(0.5);
    expect(host.ctx.playing('ui.mp3')).toHaveLength(1);
    expect(host.ctx.playing('music_menu')).toHaveLength(0);
    await run(4);
    expect(host.ctx.playing('music_menu')).toHaveLength(1);
  });

  it.each(['missing', 'broken', 'no-audio'] as const)('survives a whole kick when audio is %s', async (mode) => {
    host.mode = mode;
    await kickOff();
    bus.emit('kick:strike', { solution: SHOT, pos: SPOT });
    bus.emit('ball:post', { part: 'bar', pos: SPOT, speed: 20 });
    bus.emit('world:whistle', { long: true });
    await run(0.5);
    audio.setPaused(true);
    audio.setPaused(false);
    expect(host.ctx.playing('game')).toHaveLength(0);
  });

  it('plays the strike in place and makes the stands hold their breath', async () => {
    await kickOff();
    const before = host.ctx.nodes.length;
    bus.emit('kick:strike', { solution: SHOT, pos: { x: 1, y: 0.1, z: 11 } });
    const made = host.ctx.nodes.slice(before);
    expect(made.some((n) => n.kind === 'source' && n.buffer?.file.startsWith('game'))).toBe(true);
    expect(made.find((n) => n.kind === 'panner')!.pan.value).toBeGreaterThan(0);
    const ducks = host.ctx.nodes.filter((n) => n.kind === 'gain' && n.gain.calls.length === 2 && n.gain.calls[1]!.target === 1 && n.gain.calls[0]!.target < 0.5);
    expect(ducks.length).toBeGreaterThanOrEqual(2);
    for (const d of ducks) expect(d.gain.calls[1]!.at).toBeGreaterThan(host.ctx.currentTime + 0.4);
  });

  it('changes the mix with pressure: drums and climb appear, conversation retires', async () => {
    await kickOff(0.1);
    await run(1, 0.1);
    const calm = { base: level('crowd_base'), drums: level('bed_drums') };
    await run(1, 0.95);
    expect(level('bed_drums')).toBeGreaterThan(calm.drums + 0.5);
    expect(level('bed_riser')).toBeGreaterThan(0.5);
    expect(level('crowd_base')).toBeLessThan(calm.base);
  });

  it('starts late layers on the bar grid of the ones already playing', async () => {
    await kickOff(0.1);
    await run(1.3, 0.1);
    const pulse = host.ctx.playing('bed_pulse')[0]!;
    await run(1, 0.95);
    const drums = host.ctx.playing('bed_drums')[0]!;
    const phase = (n: FakeNode): number => ((n.started!.offset - n.loopStart - n.started!.at) % 2.4 + 4.8) % 2.4;
    expect(phase(drums)).toBeCloseTo(phase(pulse), 6);
    expect(drums.started!.at).toBeGreaterThan(pulse.started!.at + 1);
  });

  it('limits voices', async () => {
    await kickOff();
    for (let i = 0; i < 90; i++) { host.ctx.currentTime += 0.2; bus.emit('kick:footstep', { pos: SPOT, strength: 1 }); bus.emit('ball:bounce', { pos: SPOT, speed: 6 }); bus.emit('ui:click', {}); }
    expect(host.ctx.playing('game').length + host.ctx.playing('ui.mp3').length).toBeLessThanOrEqual(MAX_VOICES);
  });

  it('frees the nodes of a finished sound', async () => {
    await kickOff();
    bus.emit('ball:net', { pos: SPOT, vel: { x: 0, y: 0, z: -20 } });
    const source = host.ctx.playing('game').at(-1)!;
    expect(source.to).toHaveLength(1);
    source.onended?.();
    expect(source.to).toHaveLength(0);
  });

  it('suspends in a hidden tab and comes back', async () => {
    await kickOff();
    host.hide(true);
    audio.setPaused(true);
    expect(host.ctx.state).toBe('suspended');
    host.hide(false);
    audio.setPaused(false);
    expect(host.ctx.state).toBe('running');
  });

  it('keeps the buttons audible and the match on hold behind the pause menu, also through the settings screen', async () => {
    await kickOff();
    audio.setPaused(true);
    expect(host.ctx.state).toBe('running');
    audio.setScene('menu');
    await run(0.3);
    expect(level('music_menu')).toBe(0);
    expect(level('bed_pulse')).toBeGreaterThan(0);
    bus.emit('ui:click', {});
    expect(host.ctx.playing('ui.mp3').length).toBeGreaterThan(0);
    audio.setScene('match');
    audio.setPaused(false);
    await run(0.3);
    expect(level('bed_pulse')).toBeGreaterThan(0);
  });

  it('plays the right ending for the player', async () => {
    const end = async (winner: 'home' | 'away'): Promise<void> => {
      await kickOff();
      const score = { home: 0, away: 0, marks: { home: [], away: [] }, suddenDeath: false, winner } as ScoreState;
      bus.emit('match:score', score);
      bus.emit('match:stage', { stage: 'final', duration: 4 });
      bus.emit('match:end', { setup: SETUP, score, stats: {} as never });
      audio.setScene('results');
      await run(0.4);
    };
    await end('away');
    expect(level('music_defeat')).toBe(1);
    expect(host.ctx.playing('music_victory')).toHaveLength(0);
    await run(8);
    expect(level('music_menu')).toBeGreaterThan(0.3);
    await end('home');
    expect(level('music_victory')).toBeGreaterThan(0.5);
  });

  it('removes every listener on dispose', async () => {
    await kickOff();
    audio.dispose();
    expect(host.listeners).toBe(0);
    expect(host.ctx.state).toBe('closed');
    const n = host.ctx.nodes.length;
    bus.emit('ui:click', {});
    audio.update(frame);
    expect(host.ctx.nodes).toHaveLength(n);
  });
});
