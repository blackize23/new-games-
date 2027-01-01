import { describe, expect, it } from 'vitest';
import { CeremonyClock } from '../../../src/ceremony/CeremonyClock';
import { BEAT, CURTAIN, ENTRY, pulse, sceneAt, SCENES, SONG, span } from '../../../src/ceremony/score';
import { EventBus } from '../../../src/core/EventBus';

const DT = 1 / 60;
function open(): { clock: CeremonyClock; scenes: string[]; asks: () => number } {
  const bus = new EventBus(), scenes: string[] = [];
  let asks = 0;
  bus.on('ceremony:scene', (e) => { scenes.push(e.scene); });
  bus.on('ceremony:leaving', () => { asks++; });
  return { clock: new CeremonyClock(bus), scenes, asks: () => asks };
}

describe('the score of the ceremony', () => {
  it('keeps its pictures in order, long enough to be seen, and changes them on the music', () => {
    for (let i = 1; i < SCENES.length; i++) expect(SCENES[i]!.at - SCENES[i - 1]!.at, SCENES[i]!.name).toBeGreaterThan(1.2);
    for (const { name, at } of SCENES.slice(2)) {
      const beats = (at - SONG.drop) / BEAT;
      expect(Object.values(SONG).some((t) => t === at) || Math.abs(beats - Math.round(beats)) < 1e-6, name).toBe(true);
    }
    expect(span('cup')).toEqual({ at: SONG.last, end: CURTAIN });
    expect(SCENES[sceneAt(SONG.drop)]!.name).toBe('lift');
  });

  it('beats only while the drums do', () => {
    expect(pulse(SONG.drop - 0.1)).toBe(0);
    expect(pulse(SONG.drop)).toBe(1);
    expect(pulse(SONG.drop + BEAT * 0.9)).toBeLessThan(0.05);
    expect(pulse(SONG.rest)).toBe(0);
  });
});

describe('CeremonyClock', () => {
  it('puts the key moment on the first hit and tells each picture once', () => {
    const { clock, scenes } = open();
    expect(clock.advance(DT, null)).toBe(DT);
    clock.start(1.8);
    expect(clock.time).toBeCloseTo(SONG.hit - 1.8);
    for (let t = 0; t < 2.6; t += DT) clock.advance(DT, null);
    expect(scenes).toEqual([]);
    clock.raise();
    clock.open();
    while (!clock.over) clock.advance(DT, null);
    expect(scenes).toEqual(SCENES.slice(1).map((s) => s.name));
  });

  it('follows the music: jumps over a frozen picture, never goes back, and closes small gaps without being seen', () => {
    const { clock } = open();
    clock.start(1);
    expect(clock.advance(DT, 3)).toBeCloseTo(2);
    let heard = clock.time! + 0.1;
    for (let i = 0; i < 90; i++) { heard += DT; const step = clock.advance(DT, heard); expect(step).toBeLessThan(DT * 2); }
    expect(Math.abs(heard - clock.time!)).toBeLessThan(0.01);
    const before = clock.time!;
    for (let i = 0; i < 30; i++) expect(clock.advance(DT, before - 5)).toBeGreaterThanOrEqual(0);
    expect(clock.time!).toBeGreaterThanOrEqual(before);
  });

  it('comes in on the music when the slow motion is skipped, and is left only by asking twice', () => {
    const { clock, scenes, asks } = open();
    clock.raise(true);
    clock.open();
    expect(clock.time).toBe(ENTRY);
    expect(scenes).toEqual(['hero']);
    expect(clock.ask()).toBe(false);
    clock.advance(0.1, null);
    expect(clock.ask()).toBe(false);
    clock.advance(0.3, null);
    expect(clock.ask()).toBe(true);
    for (let i = 0; i < 40; i++) clock.advance(0.1, null);
    expect(clock.ask()).toBe(false);
    expect(asks()).toBe(2);
  });
});
