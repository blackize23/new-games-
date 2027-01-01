import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAudio } from '../../../src/audio';
import { ANTHEM } from '../../../src/audio/library';
import manifest from '../../../src/audio/manifest.json';
import { MAX_VOICES } from '../../../src/audio/shots';
import type { KickSetup, MatchSetup, ScoreState, ShotSolution } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import type { AudioEngine, FrameContext } from '../../../src/engine/viewContracts';
import { FakeHost, settings, type FakeNode } from './fakes';

const SHOT: ShotSolution = { velocity: { x: 0, y: 2, z: -25 }, spin: { x: 0, y: 0, z: 0 }, target: { x: 2, y: 1 }, timing: 'good', style: 'power', power01: 0.9, flightTime: 0.45 };
const SPOT = { x: 0, y: 0.13, z: 11 };
const SETUP = { mode: 'quick', humans: ['home'], stakes: 0.2 } as unknown as MatchSetup;
const KICK: KickSetup = { index: 0, shooter: 'home', round: 1, matchPoint: null, pressure: 0.2 };
const frame = { dt: 0.016, realDt: 0.016, time: 0, snapshot: null, pressure: 0, camera: { matrixWorldInverse: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -2, -21, 1] }, projectionMatrix: { elements: [2.6, 0, 0, 0, 0, 4.6, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0] } } } as unknown as FrameContext;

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
/** Let every download and decode that is under way finish. */
const settle = (): Promise<void> => new Promise((r) => { setTimeout(r, 0); });
/** Files with samples in memory. */
const inMemory = (): string[] => [...(audio as unknown as { library: { loaded(): Iterable<string> } }).library.loaded()].sort();
/** Start a match after unlocking, in the order of the game: screen, then kick-off. */
async function kickOff(pressure = 0.2, setup = SETUP): Promise<void> {
  await audio.unlock();
  audio.setScene('menu');
  await settle();
  audio.setScene('match');
  bus.emit('app:screen', { screen: 'match', from: 'title' });
  bus.emit('match:start', setup);
  bus.emit('match:kickSetup', { ...KICK, pressure });
  bus.emit('match:stage', { stage: 'intro', duration: 3 });
  await settle();
  bus.emit('match:stage', { stage: 'ready', duration: 0 });
  await run(0.5, pressure);
}
/** Gain of the layer that plays a file. */
const level = (file: string): number => { const amp = host.ctx.playing(file)[0]?.to[0]; return (file.startsWith('music_menu') ? amp?.to[0] : amp)?.gain.value ?? 0; };

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  host = new FakeHost();
  bus = new EventBus();
  audio = createAudio(bus, settings, host);
});
afterEach(() => { audio.dispose(); vi.restoreAllMocks(); });

describe('audio engine', () => {
  it('is silent before the first gesture, and brings the whistle and the ball with the first wave', () => {
    audio.setScene('menu');
    bus.emit('ui:click', {});
    bus.emit('kick:strike', { solution: SHOT, pos: SPOT });
    audio.update(frame);
    expect(host.ctx.nodes).toHaveLength(0);
    expect(host.requested.map((f) => f.split('.')[0])).toEqual(['core', 'ball']);
  });

  it('downloads the menu before the gesture, first sounds first, but decodes nothing', async () => {
    bus.emit('app:ready', {});
    await settle();
    expect(host.rates.size).toBe(0);
    expect(host.requested.map((f) => f.split('.')[0])).toEqual(['core', 'ball', 'stings', 'music_menu-0']);
  });

  it('starts the menu song after unlocking, and has its second part ready long before it is needed', async () => {
    await audio.unlock();
    audio.setScene('menu');
    await run(0.3);
    await settle();
    await run(0.3);
    expect(host.ctx.state).toBe('running');
    const [first, second] = host.ctx.playing('music_menu');
    expect(first!.buffer!.file).toMatch(/^music_menu-0/);
    expect(second!.buffer!.file).toMatch(/^music_menu-1/);
    expect(second!.started!.at).toBeGreaterThan(host.ctx.currentTime + 9);
  });

  it('answers the first press with the logo it could not play, and lets the groove enter after it', async () => {
    bus.emit('ui:logo', {});
    await audio.unlock();
    bus.emit('ui:confirm', {});
    audio.setScene('menu');
    await run(0.5);
    const [sting] = host.ctx.playing('stings');
    expect(host.ctx.playing('music_menu')).toHaveLength(0);
    // The pictures get stuck for a second and a half while the menu is built.
    await run(0.5);
    host.ctx.currentTime += 1.5;
    await run(2);
    // Two bars at 133.5 BPM later, on the beat and not on the next picture.
    expect(host.ctx.playing('music_menu')[0]!.started!.at - sting!.started!.at).toBeCloseTo((8 * 60) / 133.5, 6);
  });

  it('strikes with the monogram of the studio, and never late if the browser was still silent', async () => {
    bus.emit('ui:studio', {});
    await audio.unlock();
    await run(0.5);
    expect(host.ctx.playing('stings')).toHaveLength(0);
    bus.emit('ui:studio', {});
    await run(0.1);
    expect(host.ctx.playing('stings')).toHaveLength(1);
  });

  it.each(['missing', 'broken', 'no-audio'] as const)('survives a whole kick when audio is %s', async (mode) => {
    audio.dispose();
    host.mode = mode;
    audio = createAudio(bus, settings, host);
    await kickOff();
    bus.emit('kick:strike', { solution: SHOT, pos: SPOT });
    bus.emit('ball:post', { part: 'bar', pos: SPOT, speed: 20 });
    bus.emit('world:whistle', { long: true });
    await run(0.5);
    audio.setPaused(true);
    audio.setPaused(false);
    expect(host.ctx.playing('ball')).toHaveLength(0);
    expect(host.ctx.playing('stand-in').length > 0).toBe(mode !== 'no-audio');
  });

  it('plays the strike in place and makes the stands hold their breath', async () => {
    await kickOff();
    const before = host.ctx.nodes.length;
    bus.emit('kick:strike', { solution: SHOT, pos: { x: 1, y: 0.1, z: 11 } });
    const made = host.ctx.nodes.slice(before);
    expect(made.some((n) => n.kind === 'source' && n.buffer?.file.startsWith('ball'))).toBe(true);
    expect(made.find((n) => n.kind === 'panner')!.pan.value).toBeGreaterThan(0);
    const ducks = host.ctx.nodes.filter((n) => n.kind === 'gain' && n.gain.calls.length === 2 && n.gain.calls[1]!.target === 1 && n.gain.calls[0]!.target < 0.5);
    expect(ducks.length).toBeGreaterThanOrEqual(2);
    for (const d of ducks) expect(d.gain.calls[1]!.at).toBeGreaterThan(host.ctx.currentTime + 0.4);
  });

  it('changes the mix with pressure: drums and climb appear, conversation retires', async () => {
    await kickOff(0.1);
    bus.emit('match:stage', { stage: 'walkup', duration: 2 });
    await run(1, 0.1);
    const calm = { base: level('crowd_base'), drums: level('bed_drums') };
    await run(1, 0.95);
    expect(level('bed_drums')).toBeGreaterThan(calm.drums + 0.5);
    expect(level('bed_riser')).toBeGreaterThan(0.4);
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
    expect(host.ctx.playing('ball').length + host.ctx.playing('core').length).toBeLessThanOrEqual(MAX_VOICES);
  });

  it('frees the nodes of a finished sound', async () => {
    await kickOff();
    bus.emit('ball:net', { pos: SPOT, vel: { x: 0, y: 0, z: -20 } });
    const source = host.ctx.playing('ball').at(-1)!;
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
    expect(host.ctx.playing('core').length).toBeGreaterThan(0);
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
      bus.emit('match:decided', { setup: SETUP, score, stats: {} as never });
      await settle();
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
    expect(host.ctx.playing(ANTHEM)).toHaveLength(0);
  });

  describe('the music of a quick victory', () => {
    const setup = (o: Partial<MatchSetup>): MatchSetup => ({ ...SETUP, ...o });
    const score = (winner: 'home' | 'away'): ScoreState => ({ home: 0, away: 0, marks: { home: [], away: [] }, suddenDeath: false, winner });
    /** The kick that decides falls, and the reaction begins in the same picture. */
    const decide = async (of: MatchSetup, winner: 'home' | 'away' = 'home'): Promise<void> => {
      await kickOff(0.2, of);
      bus.emit('match:kickSetup', { ...KICK, matchPoint: 'score-wins' });
      await settle();
      bus.emit('kick:outcome', { kind: 'goal', scored: true, at: { x: 2, y: 1 }, topCorner: false, hitPost: false, touch: null, style: 'power', timing: 'good', speedKmh: 90 });
      bus.emit('match:score', score(winner));
      bus.emit('match:decided', { setup: of, score: score(winner), stats: {} as never });
      bus.emit('match:stage', { stage: 'reaction', duration: 2.2 });
    };
    const all = (): FakeNode[] => host.ctx.nodes.filter((n) => n.kind === 'source' && n.started !== null && (n.buffer?.file.startsWith(ANTHEM) ?? false));

    it('is decoded before the kick that can win, and enters whole with the next picture', async () => {
      await kickOff();
      expect(inMemory()).not.toContain(ANTHEM);
      expect(host.requested.some((f) => f.startsWith(ANTHEM))).toBe(true);
      await decide(SETUP);
      expect(all()).toHaveLength(0);
      const now = host.ctx.currentTime;
      audio.update(frame);
      const [source] = all();
      expect(source!.started!.at).toBe(now);
      expect(source!.to[0]!.gain.ramps.at(-1)).toEqual({ value: 1.9, at: now });
      expect(source!.loop).toBe(false);
    });

    it('goes on through the results, once, and louder stands go with it', async () => {
      await decide(SETUP);
      await run(1);
      expect(level('crowd_victory')).toBeGreaterThan(1.1);
      for (const [stage, seconds] of [['replay', 3.6], ['final', 4]] as const) { bus.emit('match:stage', { stage, duration: seconds }); await run(seconds); }
      bus.emit('match:end', { setup: SETUP, score: score('home'), stats: {} as never });
      audio.setScene('results');
      await settle();
      await run(2);
      expect(all()).toHaveLength(1);
      expect(all()[0]!.stopped).toBe(false);
      expect(level('crowd_victory')).toBeGreaterThan(0.3);
      // It steps down a little for the results, without a jump.
      expect(all()[0]!.to[0]!.gain.calls.at(-1)).toMatchObject({ target: 1.3, tau: 0.35 });
      expect(host.ctx.playing('music_victory')).toHaveLength(0);
      all()[0]!.onended!();
      await run(20);
      expect(all()).toHaveLength(1);
    });

    it.each(['menu', 'match'] as const)('leaves in one second towards: %s', async (scene) => {
      await decide(SETUP);
      await run(1);
      audio.setScene('results');
      await run(1);
      const [source] = all(), { gain } = source!.to[0]!, points = gain.ramps.length;
      audio.setScene(scene);
      audio.update(frame);
      const now = host.ctx.currentTime;
      const [a, b] = gain.ramps.slice(points);
      expect(a!.at).toBe(now);
      expect(b!.value).toBe(0);
      expect(b!.at - now).toBeCloseTo(1, 6);
      await run(3);
      expect(host.ctx.playing(ANTHEM)).toHaveLength(0);
    });

    it('plays again, alone, when the rematch is won too', async () => {
      await decide(SETUP);
      await run(1);
      audio.setScene('results');
      await run(1);
      audio.setScene('match');
      await run(3);
      await decide(SETUP);
      await run(1);
      expect(all()).toHaveLength(2);
      expect(host.ctx.playing(ANTHEM)).toHaveLength(1);
    });

    it.each([
      ['a defeat', SETUP, 'away'],
      ['a cup tie', setup({ mode: 'tournament' }), 'home'],
      ['two players', setup({ mode: 'versus', humans: ['home', 'away'] }), 'home'],
    ] as const)('stays away from %s', async (_n, of, winner) => {
      await decide(of, winner);
      await run(1);
      audio.setScene('results');
      await settle();
      await run(2);
      expect(all()).toHaveLength(0);
      expect(level(winner === 'home' ? 'music_victory' : 'music_defeat')).toBeGreaterThan(0.5);
    });

    it('stays away from practice, whatever was played before', async () => {
      await decide(SETUP);
      audio.setScene('menu');
      await run(4);
      audio.setScene('match');
      bus.emit('app:screen', { screen: 'training', from: 'title' });
      bus.emit('match:kickSetup', { ...KICK, matchPoint: 'score-wins' });
      await settle();
      await run(6);
      expect(host.ctx.playing(ANTHEM)).toHaveLength(0);
      expect(inMemory()).not.toContain(ANTHEM);
    });

    it('obeys the music slider', async () => {
      await decide(SETUP);
      await run(0.5);
      const bus_ = all()[0]!.to[0]!.to[0]!;
      const before = bus_.gain.value;
      bus.emit('settings:change', { ...settings(), music: 0 });
      expect(before).toBeGreaterThan(0);
      expect(bus_.gain.value).toBe(0);
    });
  });

  it('keeps in memory only what the scene needs, and always the whistle', async () => {
    await audio.unlock();
    audio.setScene('menu');
    await settle();
    await run(5);
    expect(inMemory()).toEqual(['core', 'music_menu-0', 'music_menu-1']);
    // The match is downloaded behind the menu, so a slow line has all that time.
    expect(host.requested.map((f) => f.split('.')[0])).toEqual(expect.arrayContaining(['ball', 'stands', 'bed_riser', 'crowd_victory']));
    await kickOff();
    await run(5);
    expect(inMemory()).toEqual(expect.arrayContaining(['core', 'ball', 'stands', 'bed_riser']));
    expect(inMemory().filter((f) => f.startsWith('music_'))).toEqual([]);
    audio.setScene('menu');
    await settle();
    await run(8);
    expect(inMemory()).toEqual(['core', 'music_menu-0', 'music_menu-1']);
    // Nothing is downloaded twice, however often it was let go.
    expect(new Set(host.requested).size).toBe(host.requested.length);
  });

  it('asks for every file at the rate it was made for', async () => {
    await kickOff();
    expect(host.rates.get('ball')).toBe(44100);
    expect(host.rates.get('stands')).toBe(24000);
    expect(host.rates.get('hands')).toBe(32000);
    expect(host.rates.get('bed_pulse')).toBe(24000);
  });

  it('asks again for what the network lost', async () => {
    audio.dispose();
    host.mode = 'missing';
    audio = createAudio(bus, settings, host);
    await kickOff();
    expect(inMemory()).toEqual([]);
    host.mode = 'ok';
    await run(17);
    await settle();
    expect(inMemory()).toEqual(expect.arrayContaining(['core', 'ball', 'stands']));
  });

  it('starts the clock again when a phone leaves it standing', async () => {
    await kickOff();
    const off = vi.spyOn(host.ctx, 'suspend');
    for (let i = 0; i < 70; i++) audio.update(frame);
    expect(off).not.toHaveBeenCalled();
    for (let i = 0; i < 20; i++) audio.update(frame);
    await settle();
    expect(off).toHaveBeenCalledTimes(1);
    expect(host.ctx.state).toBe('running');
  });

  it('draws the breath when the foot is planted, and the last kick has a blow of its own', async () => {
    await kickOff();
    const seconds = (cue: number[][]): number[] => cue.map((c) => c[1]!);
    const playedOf = (sprite: string): number[] => host.ctx.playing(sprite).map((n) => n.started!.length);
    bus.emit('kick:footstep', { pos: SPOT, strength: 0.7 });
    expect(playedOf('stands').some((l) => seconds(manifest.sprites.stands.cues.gasp).includes(l))).toBe(false);
    bus.emit('kick:footstep', { pos: SPOT, strength: 1 });
    expect(playedOf('stands').some((l) => seconds(manifest.sprites.stands.cues.gasp).includes(l))).toBe(true);
    bus.emit('match:kickSetup', { ...KICK, matchPoint: 'score-wins' });
    bus.emit('kick:strike', { solution: SHOT, pos: SPOT });
    expect(playedOf('moments')).toContain(manifest.sprites.moments.cues.verdict[0]![1]);
  });

  it('knows practice from a match without a trace of the last one', async () => {
    await kickOff(0.9);
    await run(1, 0.9);
    expect(level('bed_drums')).toBeGreaterThan(0);
    audio.setScene('menu');
    audio.setScene('match');
    bus.emit('app:screen', { screen: 'training', from: 'title' });
    bus.emit('match:stage', { stage: 'ready', duration: 0 });
    await settle();
    await run(1, 0.9);
    expect(level('bed_drums')).toBe(0);
    expect(level('bed_pulse')).toBeCloseTo(0.45);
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
