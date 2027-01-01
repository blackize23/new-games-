import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAudio } from '../../../src/audio';
import { CRIES, roar } from '../../../src/audio/crowning';
import { ANTHEM, CHAMPION, trackInfo } from '../../../src/audio/library';
import manifest from '../../../src/audio/manifest.json';
import { SONG } from '../../../src/ceremony/score';
import type { KickSetup, MatchSetup, MatchStage, ScoreState } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import type { AudioEngine, FrameContext } from '../../../src/engine/viewContracts';
import { FakeHost, settings, type FakeNode } from './fakes';

const FINAL = { mode: 'tournament', humans: ['home'], stakes: 1 } as unknown as MatchSetup;
const KICK: KickSetup = { index: 7, shooter: 'home', round: 4, matchPoint: null, pressure: 0.6 };
const STEP = 0.05;
/** Lengths of the musical comments on a kick, which nothing else has. */
const STINGS = [manifest.sprites.moments.cues.sting_goal[0]![1]!, manifest.sprites.moments.cues.sting_miss[0]![1]!];
const frame = { dt: STEP, realDt: STEP, time: 0, snapshot: null, pressure: 0.6, camera: { matrixWorldInverse: { elements: [] }, projectionMatrix: { elements: [] } } } as unknown as FrameContext;

let host: FakeHost;
let bus: EventBus;
let audio: AudioEngine;
/** Second of the ceremony, as the flow of the match would tell it. */
let ceremony: number | null;

/** Both clocks walk together: the one of the sound and, unless it stands still, the one of the pictures. */
async function run(seconds: number, frozen = false): Promise<void> {
  for (let t = 0; t < seconds - 1e-9; t += STEP) {
    host.ctx.currentTime += STEP;
    if (ceremony !== null && !frozen) ceremony += STEP;
    audio.update({ ...frame, ceremony });
    await Promise.resolve();
  }
}
const settle = (): Promise<void> => new Promise((r) => { setTimeout(r, 0); });
const inMemory = (): string[] => [...(audio as unknown as { library: { loaded(): Iterable<string> } }).library.loaded()];
const score = (winner: 'home' | 'away'): ScoreState => ({ home: 0, away: 0, marks: { home: [], away: [] }, suddenDeath: false, winner });
const stage = (s: MatchStage): void => { bus.emit('match:stage', { stage: s, duration: 2 }); };
/** Every time that the song has been started. */
const all = (): FakeNode[] => host.ctx.nodes.filter((n) => n.kind === 'source' && n.started !== null && (n.buffer?.file.startsWith(CHAMPION) ?? false));
/** Files of music that sound, without the song of the champions. */
const others = (): string[] => host.ctx.playing('').filter((n) => STINGS.includes(n.started!.length) || (n.buffer!.file.startsWith('music_') && !n.buffer!.file.startsWith(CHAMPION))).map((n) => n.buffer!.file);

async function kickOff(setup = FINAL): Promise<void> {
  await audio.unlock();
  audio.setScene('match');
  bus.emit('app:screen', { screen: 'match', from: 'title' });
  bus.emit('match:start', setup);
  bus.emit('match:kickSetup', KICK);
  stage('ready');
  await settle();
  await run(0.5);
}
async function decide(setup = FINAL, winner: 'home' | 'away' = 'home', shooter: 'home' | 'away' = 'home'): Promise<void> {
  await kickOff(setup);
  bus.emit('match:kickSetup', { ...KICK, shooter, matchPoint: shooter === winner ? 'score-wins' : 'miss-loses' });
  await settle();
  const scored = shooter === winner;
  bus.emit('kick:outcome', { kind: scored ? 'goal' : 'save', scored, at: { x: 2, y: 1 }, topCorner: false, hitPost: false, touch: scored ? null : 'parry', style: 'power', timing: 'good', speedKmh: 90 });
  bus.emit('match:score', score(winner));
  bus.emit('match:decided', { setup, score: score(winner), stats: {} as never });
  stage('reaction');
  await run(1);
  await settle();
}
/** The slow motion begins, `at` seconds into the song (negative: before it). */
async function relive(at = -0.5): Promise<void> { stage('replay'); ceremony = at; await settle(); }
async function results(): Promise<void> { audio.setScene('results'); await settle(); }

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  host = new FakeHost();
  bus = new EventBus();
  audio = createAudio(bus, settings, host);
  ceremony = null;
});
afterEach(() => { audio.dispose(); vi.restoreAllMocks(); });

describe('the song of the champions', () => {
  it('is downloaded with the final and decoded before a kick that can win it', async () => {
    await kickOff();
    expect(host.requested.some((f) => f.startsWith(CHAMPION))).toBe(true);
    expect(inMemory()).not.toContain(CHAMPION);
    bus.emit('match:kickSetup', { ...KICK, matchPoint: 'score-wins' });
    await settle();
    expect(inMemory()).toContain(CHAMPION);
  });

  it.each([['a goal', 'home', 'home'], ['a save', 'home', 'away'], ['a goal away from home', 'away', 'away']] as const)('puts its second 0 on second 0 of the ceremony, after %s', async (_n, winner, shooter) => {
    host.ctx.outputLatency = 0.04;
    await decide({ ...FINAL, humans: [winner] }, winner, shooter);
    expect(all()).toHaveLength(0);
    await relive();
    const zero = host.ctx.currentTime + 0.5;
    await run(0.4);
    // Heard at 0: it leaves the engine one latency before.
    expect(all()).toHaveLength(1);
    expect(all()[0]!.started!.at).toBeCloseTo(zero - 0.04, 6);
    expect(all()[0]!.started!.offset).toBeCloseTo(trackInfo(CHAMPION).start, 6);
    await run(6);
    expect(audio.songTime).toBeCloseTo(ceremony!, 6);
    expect(all()).toHaveLength(1);
    expect(others()).toEqual([]);
  });

  it('enters inside of it when the replay does not leave it time', async () => {
    await decide();
    await relive(0.6);
    audio.update({ ...frame, ceremony });
    const { at, offset } = all()[0]!.started!;
    expect(offset - trackInfo(CHAMPION).start - (at - host.ctx.currentTime)).toBeCloseTo(0.6, 6);
  });

  it('removes the padding that some decoders leave', async () => {
    await decide();
    vi.spyOn((audio as unknown as { library: { track(n: string): { duration: number } } }).library, 'track').mockReturnValue({ duration: trackInfo(CHAMPION).length + 0.03 });
    await relive(-0.2);
    audio.update({ ...frame, ceremony });
    expect(host.ctx.nodes.filter((n) => n.kind === 'source').at(-1)!.started!.offset).toBeCloseTo(trackInfo(CHAMPION).start + 1105 / 48000, 6);
  });

  it('changes its place once, with a short crossfade, when the slow motion is skipped', async () => {
    await decide();
    await relive();
    await run(1);
    ceremony = 3.99;
    await run(0.05);
    const [before, after] = all();
    expect(all()).toHaveLength(2);
    expect(before!.stopped).toBe(true);
    expect(before!.to[0]!.gain.ramps.at(-1)).toMatchObject({ value: 0 });
    expect(before!.to[0]!.gain.ramps.at(-1)!.at - host.ctx.currentTime).toBeCloseTo(0.08, 6);
    expect(after!.stopped).toBe(false);
    await run(10);
    expect(all()).toHaveLength(2);
    expect(audio.songTime).toBeCloseTo(ceremony, 6);
  });

  it('leaves it to the pictures to catch up when they fall behind', async () => {
    await decide();
    await relive();
    await run(3);
    ceremony! -= 1;
    await run(1);
    expect(all()).toHaveLength(1);
  });

  it('waits behind the pause menu and goes on from the same second', async () => {
    await decide();
    await relive();
    await run(10);
    const at = ceremony!;
    audio.setPaused(true);
    expect(audio.songTime).toBeNull();
    expect(all()[0]!.stopped).toBe(true);
    await run(5, true);
    expect(all()).toHaveLength(1);
    audio.setPaused(false);
    await run(1);
    expect(all()).toHaveLength(2);
    expect(audio.songTime).toBeCloseTo(at + 1, 6);
  });

  it('goes on over the results to its own end, once, and leaves only people behind', async () => {
    await decide();
    await relive();
    await run(SONG.rest + 0.5);
    bus.emit('match:end', { setup: FINAL, score: score('home'), stats: {} as never });
    await results();
    await run(5);
    expect(all()).toHaveLength(1);
    expect(all()[0]!.stopped).toBe(false);
    expect(others()).toEqual([]);
    all()[0]!.onended!();
    expect(audio.songTime).toBeNull();
    // The pictures go on counting.
    await run(20);
    expect(all()).toHaveLength(1);
    expect(others()).toEqual([]);
    expect(host.ctx.playing('crowd_victory')).toHaveLength(1);
  });

  it('goes on over the results when the ceremony is left early, and gives way to the menu without a hole', async () => {
    await decide();
    await relive();
    await run(12);
    await results();
    await run(2);
    expect(all()).toHaveLength(1);
    const gain = all()[0]!.to[0]!.gain, points = gain.ramps.length, now = host.ctx.currentTime;
    ceremony = null;
    audio.setScene('menu');
    audio.update({ ...frame, ceremony });
    expect(audio.songTime).toBeNull();
    const ramps = gain.ramps.slice(points);
    expect(ramps.at(-1)!.value).toBe(0);
    expect(ramps.at(-1)!.at - now).toBeCloseTo(2.5, 6);
    await settle();
    await run(0.2);
    const menu = host.ctx.playing('music_menu')[0]!.started!.at - now;
    // The other one is still there when it begins, and no longer leads.
    expect(menu).toBeCloseTo(1.2, 6);
    expect(ramps.find((p) => Math.abs(p.at - now - menu) < 1e-6)!.value).toBeLessThan(0.5);
    await run(8);
    expect(inMemory()).not.toContain(CHAMPION);
  });

  it.each([
    ['a lost final', FINAL, 'away'],
    ['an earlier round', { ...FINAL, stakes: 0.7 }, 'home'],
    ['a quick match', { ...FINAL, mode: 'quick' }, 'home'],
    ['two players', { ...FINAL, mode: 'versus', humans: ['home', 'away'] }, 'home'],
    ['a final between machines', { ...FINAL, humans: [] }, 'home'],
  ] as const)('stays away from %s', async (_n, setup, winner) => {
    await decide(setup as MatchSetup, winner);
    await relive();
    await run(3);
    await results();
    await run(3);
    expect(all()).toHaveLength(0);
    expect(audio.songTime).toBeNull();
    if (setup !== FINAL) expect(host.requested.some((f) => f.startsWith(CHAMPION))).toBe(false);
  });

  it('stays away from practice', async () => {
    await audio.unlock();
    audio.setScene('match');
    bus.emit('app:screen', { screen: 'training', from: 'title' });
    bus.emit('match:kickSetup', { ...KICK, matchPoint: 'score-wins' });
    await settle();
    await run(3);
    expect(host.requested.some((f) => f.startsWith(CHAMPION))).toBe(false);
  });

  it('never meets the music of a quick victory, and the next cup has it again', async () => {
    for (let cup = 1; cup <= 2; cup++) {
      await decide();
      await relive();
      await run(4);
      await results();
      await run(1);
      ceremony = null;
      audio.setScene('menu');
      await run(4);
      expect(all()).toHaveLength(cup);
    }
    expect(host.ctx.playing(CHAMPION)).toHaveLength(0);
    expect(host.ctx.playing(ANTHEM)).toHaveLength(0);
  });

  it('leaves the usual victory to a player whose network lost the song', async () => {
    const fetch = host.fetch.bind(host);
    vi.spyOn(host, 'fetch').mockImplementation((f) => (f.startsWith(CHAMPION) ? Promise.reject(new Error('HTTP 404')) : fetch(f)));
    await decide();
    await relive();
    await run(5);
    await results();
    await run(1);
    expect(host.ctx.playing('music_victory')).toHaveLength(1);
  });

  it('obeys the music slider', async () => {
    await decide();
    await relive();
    await run(2);
    const fader = all()[0]!.to[0]!.to[0]!.to[0]!;
    expect(fader.gain.value).toBeGreaterThan(0);
    bus.emit('settings:change', { ...settings(), music: 0 });
    expect(fader.gain.value).toBe(0);
  });
});

describe('the stands of the ceremony', () => {
  it('roar on the lift, to the thousandth, and not before', async () => {
    await decide();
    await relive();
    await run(SONG.drop + 0.3);
    const shots = host.ctx.playing('stands').map((n) => n.started!.at), lift = host.ctx.currentTime - ceremony! + SONG.drop;
    expect(shots.filter((at) => Math.abs(at - lift) < 1e-3)).toHaveLength(1);
  });

  it('are written in order, and are loudest when the cup goes up', () => {
    for (let i = 1; i < CRIES.length; i++) expect(CRIES[i]!.at).toBeGreaterThan(CRIES[i - 1]!.at);
    const levels = [null, 1, 5, 12, 21, 30, 40, 47].map(roar);
    expect(Math.max(...levels)).toBeLessThan(roar(SONG.drop));
  });
});
