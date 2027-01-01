import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { ENTRY, SONG } from '../../../src/ceremony/score';
import { calm } from '../../../src/effects/calm';
import { QUALITY } from '../../../src/engine/quality';
import type { FrameContext } from '../../../src/engine/viewContracts';
import { breathAt, lightAt, party, type Show } from '../../../src/lighting/ceremony';
import { NightRig } from '../../../src/lighting/LightRig';
import { LEVEL, MOODS, packMood, PRESETS } from '../../../src/lighting/presets';
import { sceneLook } from '../../../src/shaders/look';

const TOWERS = [new Vector3(-34, 22, -15), new Vector3(34, 22, -15), new Vector3(-34, 22, 110), new Vector3(34, 22, 110)];
const look = (t: number, still = false) => {
  const levels = packMood(MOODS.match), show: Show = { focus: 0, solo: 0, beams: 0, fan: 0, stands: 0, gild: 0, blackout: false, breath: 0 };
  lightAt(t, still, levels, show);
  return { level: (name: keyof typeof LEVEL): number => levels[LEVEL[name]]!, show };
};

describe('the light of the champions', () => {
  it('darkens from the walk on, leaves only the cup in the void and opens at once on the drop', () => {
    const party_ = look(15), walk = look(20.3), dark = look(22.3), open = look(SONG.drop + 0.1);
    expect(walk.level('house')).toBeLessThan(party_.level('house') * 0.3);
    expect(walk.level('pool')).toBeLessThan(0.5);
    expect(dark.level('house')).toBe(0);
    expect(dark.level('back')).toBe(0);
    expect(dark.show.blackout).toBe(true);
    expect(dark.show.solo).toBe(1);
    expect(dark.level('key')).toBeGreaterThan(0.4);
    expect(open.show.blackout).toBe(false);
    expect(open.level('house')).toBeGreaterThan(1.1);
    expect(open.show.beams).toBeGreaterThan(0.9);
  });

  it('breathes once per beat of the groove and nowhere else, rising softly', () => {
    for (const t of [0, 10, SONG.void, SONG.rest, 60, 1e4]) expect(breathAt(t)).toBe(0);
    let tops = 0, last = breathAt(30), rising = true, steepest = 0;
    for (let t = 30; t < 40; t += 1 / 120) { const b = breathAt(t); steepest = Math.max(steepest, Math.abs(b - last)); if (b < last && rising) tops++; rising = b >= last; last = b; }
    // 130 beats per minute: 2.17 in a second, under the three that photosensitive players can take.
    expect(tops / 10).toBeLessThan(2.4);
    expect(steepest).toBeLessThan(0.15);
  });

  it('changes the light of the whole picture less than a quarter with the music', () => {
    for (let t = 32; t < 36; t += 1 / 60) expect(look(t).level('exposure')).toBeCloseTo(look(32).level('exposure'), 5);
    const air = Array.from({ length: 60 }, (_, i) => look(32 + i / 60).level('back'));
    expect(Math.max(...air) / Math.min(...air)).toBeLessThan(1.25);
  });

  it('holds still for whoever wants calm', () => {
    const levels = Array.from({ length: 60 }, (_, i) => look(33 + i / 60, true).level('air'));
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(1e-9);
  });

  it('stays in a golden calm for as long as somebody looks', () => {
    for (const name of ['house', 'key', 'warmth'] as const) expect(look(1e5).level(name)).toBe(look(60).level(name));
    expect(look(1e5).level('warmth')).toBe(1);
  });
});

describe('the rig during the ceremony', () => {
  afterEach(() => { calm.on = false; party.on = false; });

  it('puts out the lamps of the ground for the void only, also when somebody leaves in the middle of it', () => {
    const power: number[] = [], rig = new NightRig(PRESETS.caldera, TOWERS, QUALITY.low, (p) => power.push(p));
    const frame = { realDt: 1 / 60, dt: 1 / 60, time: 0, camera: new PerspectiveCamera(), ceremony: null } as unknown as FrameContext;
    const at = (t: number | null): void => { frame.ceremony = t; frame.time += 1 / 60; rig.update(frame); };
    at(null); at(1); at(ENTRY); at(21);
    expect(power).toEqual([]);
    at(22.1); at(22.3);
    expect(power).toEqual([0]);
    at(null);
    expect(power).toEqual([0, 1]);
    expect(party.on).toBe(false);
    at(22.1); at(22.5); at(30);
    expect(power).toEqual([0, 1, 0, 1]);
    expect(party.on).toBe(true);
    rig.dispose();
    expect(party.on).toBe(false);
  });

  it('goes back to the mood of the next match', () => {
    const still = (ceremony: number | null): number => {
      const rig = new NightRig(PRESETS.caldera, TOWERS, QUALITY.low);
      rig.setMood('match', true);
      const frame = { realDt: 1 / 30, dt: 1 / 30, time: 0, camera: new PerspectiveCamera(), ceremony } as unknown as FrameContext;
      rig.update(frame);
      frame.ceremony = null;
      for (let i = 0; i < 200; i++) rig.update(frame);
      rig.dispose();
      return sceneLook.exposure;
    };
    expect(still(23)).toBeCloseTo(still(null), 4);
  });
});
