import { describe, expect, it } from 'vitest';
import { CUE_NAMES } from '../../../src/audio/library';
import { STAND_INS, StandIns } from '../../../src/audio/standin';
import { FakeContext, type FakeBuffer } from './fakes';

describe('stand-ins', () => {
  const make = (rate: number): StandIns => new StandIns(Object.assign(new FakeContext(), { sampleRate: rate }) as unknown as BaseAudioContext);

  it('cover every contact of the ball, the steps and the whistle', () => {
    for (const cue of ['strike_soft', 'strike_placed', 'strike_power', 'strike_chip', 'net', 'net_corner', 'post', 'bar', 'catch', 'parry', 'tip', 'step', 'bounce', 'land', 'whistle_short', 'whistle_long'] as const) expect(STAND_INS).toContain(cue);
    for (const cue of STAND_INS) expect(CUE_NAMES).toContain(cue);
    expect(make(44100).get('goal')).toBeNull();
  });

  it.each([32000, 44100, 48000])('start at once, end without a click and never clip at %i Hz', (rate) => {
    const spares = make(rate);
    for (const cue of STAND_INS) {
      const { data } = spares.get(cue) as unknown as FakeBuffer;
      const peak = Math.max(...data.map(Math.abs));
      expect(data.every(Number.isFinite), cue).toBe(true);
      expect(peak, cue).toBeGreaterThan(0.3);
      expect(peak, cue).toBeLessThanOrEqual(0.5);
      expect(Math.abs(data.at(-1)!), cue).toBeLessThan(0.002);
      const attack = data.findIndex((v) => Math.abs(v) > peak * 0.3) / rate;
      expect(attack, cue).toBeLessThan(0.012);
    }
  });

  it('are made once and forgotten when the recordings arrive', () => {
    const spares = make(44100);
    const first = spares.get('post');
    expect(spares.get('post')).toBe(first);
    spares.clear();
    expect(spares.get('post')).not.toBe(first);
  });
});
