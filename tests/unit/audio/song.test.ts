import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Library, songOf, type FileName } from '../../../src/audio/library';
import { Song } from '../../../src/audio/song';
import { FakeContext, FakeNode } from './fakes';

const { parts, length, start } = songOf('music_menu');

describe('a song in parts', () => {
  let ctx: FakeContext, library: Library, song: Song, out: FakeNode, asked: string[], line: () => Promise<void>;

  beforeEach(async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    ctx = new FakeContext();
    asked = [];
    line = () => Promise.resolve();
    library = new Library({
      fetch: async (file) => { asked.push(file.split('.')[0]!); await line(); return new TextEncoder().encode(file).buffer as ArrayBuffer; },
      decode: async (data) => (await ctx.decodeAudioData(data)) as unknown as AudioBuffer,
      now: () => ctx.currentTime,
      standIn: () => null,
    });
    out = new FakeNode('gain');
    song = new Song(ctx as unknown as BaseAudioContext, library, 'music_menu', out as unknown as AudioNode);
    await library.load('music_menu-0');
  });
  const sources = (): FakeNode[] => ctx.nodes.filter((n) => n.kind === 'source');
  /** Let time go by: sources end when they are over, and the engine keeps following. */
  const pass = async (seconds: number, step = 0.08): Promise<void> => {
    for (let t = 0; t < seconds; t += step) {
      ctx.currentTime += step;
      for (const n of sources()) if (n.onended && n.started!.at + n.started!.length <= ctx.currentTime) { const { onended } = n; n.onended = null; onended(); }
      song.follow();
      await new Promise((r) => { setTimeout(r, 0); });
    }
  };

  it('is whole: the parts follow each other and add up to the way back to the first bar', () => {
    let at = 0;
    for (const p of parts) { expect(p.at).toBeCloseTo(at, 6); at += p.length; }
    expect(at).toBeCloseTo(length, 6);
    // On whole samples at every rate, so that no part begins between two of them.
    for (const p of parts) for (const rate of [32000, 44100, 48000]) expect(Math.abs(p.length * rate - Math.round(p.length * rate))).toBeLessThan(1e-3);
  });

  it('plays without a hole through the last part and into the first again', async () => {
    song.start(1);
    await pass(length + 30, 0.4);
    const heard = sources();
    const fades = ctx.nodes.filter((n) => n.kind === 'gain').map((n) => n.gain.ramps);
    expect(heard.length).toBeGreaterThanOrEqual(parts.length + 2);
    let end = 1;
    heard.forEach((n, i) => {
      const { at, offset, length: lasts } = n.started!;
      const rise = i === 0 ? 0 : 0.02;
      expect(n.buffer!.file).toMatch(new RegExp(`^music_menu-${i % parts.length}\\.`));
      expect(at).toBeCloseTo(end - rise, 6);
      expect(offset).toBeCloseTo(start - rise, 6);
      end = at + lasts;
      // Where one part comes in the other one leaves: together they are always one.
      const [, , leave, gone] = i === 0 ? [null, null, ...fades[i]!] : fades[i]!;
      expect(leave).toMatchObject({ value: 1 });
      expect(gone).toMatchObject({ value: 0 });
      expect(gone!.at - leave!.at).toBeCloseTo(0.02, 6);
      expect(gone!.at).toBeCloseTo(end, 6);
    });
    expect(end).toBeGreaterThan(length + 10);
  });

  it('never needs more than two parts, and says which', async () => {
    song.start(0);
    await pass(40);
    const needed = parts.filter((_, i) => song.uses(`music_menu-${i}`));
    expect(needed.length).toBeLessThanOrEqual(3);
    expect(sources().filter((n) => n.onended !== null)).toHaveLength(2);
    expect(song.uses('music_menu-0')).toBe(false);
    // One request for each part, and none before its turn.
    expect(asked).toEqual(['music_menu-0', 'music_menu-1', 'music_menu-2', 'music_menu-3', 'music_menu-4']);
  });

  it('waits for a part that the network brings late, and goes on with the same bar', async () => {
    let arrive = (): void => undefined;
    line = () => new Promise((r) => { arrive = r; });
    song.start(0);
    await pass(parts[0]!.length + 3);
    expect(sources()).toHaveLength(1);
    arrive();
    await pass(0.3);
    const late = sources()[1]!;
    expect(late.started!.at).toBeGreaterThan(parts[0]!.length + 3);
    expect(late.started!.offset).toBeCloseTo(start - 0.05, 6);
  });

  it('stops at once and starts again from the top', async () => {
    song.start(0);
    await pass(13);
    song.stop();
    expect(song.playing).toBe(false);
    expect(sources().slice(-2).every((n) => n.stopped)).toBe(true);
    song.start(ctx.currentTime);
    expect(sources().at(-1)!.buffer!.file).toMatch(/^music_menu-0/);
    expect((['music_menu-1', 'music_menu-0'] as FileName[]).every((f) => song.uses(f))).toBe(true);
  });
});
