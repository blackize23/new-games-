import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import type { KickOutcome, KickOutcomeKind, Side } from '../../../src/core/contracts';
import { stock } from '../../../src/audio/stock';
import { CUE_NAMES, findAttack, isSong, TRACK_NAMES, trackInfo, variants } from '../../../src/audio/library';
import { createLayerGains, createMixState, CUE_SPECS, faderGain, focusHz, heartbeat, layerGains, OPEN_HZ, placeAt, weight, type MixState } from '../../../src/audio/mix';
import { makeUpCompensation, safetyCurve } from '../../../src/audio/mixer';
import { react } from '../../../src/audio/reactions';
import { strikeCue } from '../../../src/audio/director';
import { FakeBuffer } from './fakes';

const ready = (patch: Partial<MixState>): MixState => ({ ...createMixState(), scene: 'match', stage: 'ready', ...patch });
const gains = (s: MixState): ReturnType<typeof createLayerGains> => layerGains(s, createLayerGains());
const outcome = (kind: KickOutcomeKind, patch: Partial<KickOutcome> = {}): KickOutcome => ({
  kind, scored: kind === 'goal', at: { x: 0, y: 1 }, topCorner: false, hitPost: kind === 'post', touch: kind === 'save' ? 'parry' : null, style: 'placed', timing: 'good', speedKmh: 90, ...patch,
});
const kick = (kind: KickOutcomeKind, shooter: Side, pressure = 0.5, training = false): ReturnType<typeof react> => react({ outcome: outcome(kind), shooter, weight: pressure, training });

describe('manifest', () => {
  it('gives every cue a place on the desk and at least one recording', () => {
    for (const c of CUE_NAMES) { expect(CUE_SPECS[c], c).toBeDefined(); expect(variants(c), c).toBeGreaterThan(0); }
    expect(Object.keys(CUE_SPECS).sort()).toEqual([...CUE_NAMES].sort());
  });

  it('repeats the sounds heard most in at least three versions', () => {
    for (const c of ['strike_soft', 'strike_placed', 'strike_power', 'strike_chip', 'net', 'parry', 'catch', 'bounce', 'step', 'goal', 'groan', 'save'] as const) expect(variants(c), c).toBeGreaterThanOrEqual(3);
  });

  it('keeps every layer of the match on the bar grid of 2.4 s', () => {
    for (const n of TRACK_NAMES.filter((t) => t.startsWith('bed_') || (t.startsWith('crowd_') && t !== 'crowd_base'))) {
      const bars = trackInfo(n).length / 2.4;
      expect(Math.abs(bars - Math.round(bars)), n).toBeLessThan(1e-6);
    }
  });

  it('loops on whole samples at 44.1 and 48 kHz', () => {
    for (const n of TRACK_NAMES) for (const rate of [44100, 48000]) {
      const samples = trackInfo(n).length * rate;
      if (trackInfo(n).loop) expect(Math.abs(samples - Math.round(samples)), n).toBeLessThan(1e-3);
    }
  });
});

describe('layers', () => {
  it('replaces conversation and song with tension and score as pressure grows, on the way to the spot', () => {
    const calm = gains(ready({ stage: 'walkup', pressure: 0.1 }));
    const final = gains(ready({ stage: 'walkup', pressure: 0.95 }));
    expect(final.crowd_base).toBeLessThan(calm.crowd_base);
    for (const n of ['crowd_tension', 'bed_pulse', 'bed_drums', 'bed_riser'] as const) expect(final[n], n).toBeGreaterThan(calm[n]);
    expect(calm.bed_drums).toBe(0);
    expect(calm.bed_riser).toBe(0);
  });

  it('moves without steps: a small change of pressure is a small change of gain', () => {
    let before = gains(ready({ pressure: 0 }));
    for (let p = 0.02; p <= 1; p += 0.02) {
      const now = gains(ready({ pressure: p }));
      for (const n of TRACK_NAMES) expect(Math.abs(now[n] - before[n]), `${n} at ${p}`).toBeLessThan(0.12);
      before = now;
    }
  });

  it('jeers the visitors and sings for the home side', () => {
    const away = gains(ready({ shooter: 'away', stage: 'walkup', pressure: 0.6 }));
    const home = gains(ready({ shooter: 'home', stage: 'walkup', pressure: 0.3 }));
    expect(away.crowd_jeer).toBeGreaterThan(0.5);
    expect(away.crowd_home).toBe(0);
    expect(home.crowd_jeer).toBe(0);
    expect(home.crowd_home).toBeGreaterThan(0.5);
  });

  it('plays one piece of music per scene', () => {
    const only = (s: Partial<MixState>, name: string): void => {
      const g = gains({ ...createMixState(), ...s });
      expect(TRACK_NAMES.filter((n) => n.startsWith('music_') && g[n] > 0)).toEqual([name]);
    };
    only({ scene: 'menu' }, 'music_menu');
    only({ scene: 'results', won: true }, 'music_victory');
    only({ scene: 'results', won: false }, 'music_defeat');
    only({ scene: 'results', champion: true }, 'music_champion');
    only({ scene: 'match', stage: 'trophy', champion: true, song: 30 }, 'music_champion');
    expect(TRACK_NAMES.every((n) => gains(createMixState())[n] === 0)).toBe(true);
  });

  it('leaves the winners to their own fans', () => {
    expect(gains(ready({ stage: 'final', winner: 'home' })).crowd_victory).toBeGreaterThan(1);
    const lost = gains(ready({ stage: 'final', winner: 'away' }));
    expect(lost.crowd_victory).toBe(0);
    expect(lost.crowd_away).toBeGreaterThan(0.5);
  });
});

describe('focus and heart', () => {
  it('closes the world only around a decisive kick and opens with the outcome', () => {
    expect(focusHz(ready({ pressure: 0.3 }))).toBe(OPEN_HZ);
    expect(focusHz(ready({ pressure: 0.9, matchPoint: 'score-wins' }))).toBeLessThan(900);
    expect(focusHz(ready({ pressure: 0.9, matchPoint: 'score-wins', stage: 'live', struck: true }))).toBeLessThan(900);
    expect(focusHz(ready({ pressure: 0.9, matchPoint: 'score-wins', stage: 'walkup' }))).toBeGreaterThan(3000);
    expect(focusHz(ready({ pressure: 0.9, matchPoint: 'score-wins', stage: 'reaction' }))).toBe(OPEN_HZ);
  });

  it('beats faster and louder under pressure, never in training or once the ball flies', () => {
    const a = heartbeat(ready({ pressure: 0.6 }));
    const b = heartbeat(ready({ pressure: 0.95 }));
    expect(b.bpm).toBeGreaterThan(a.bpm);
    expect(b.gain).toBeGreaterThan(a.gain);
    expect(heartbeat(ready({ pressure: 0.2 })).gain).toBe(0);
    expect(heartbeat(ready({ pressure: 0.95, training: true })).gain).toBe(0);
    expect(heartbeat(ready({ pressure: 0.95, stage: 'live', struck: true })).gain).toBe(0);
  });
});

describe('stands', () => {
  it('roar at home goals and at away misses, and groan at the opposite', () => {
    expect(kick('goal', 'home')[0]!.cue).toBe('goal');
    expect(kick('goal', 'away')[0]!.cue).toBe('groan');
    expect(kick('save', 'away')[0]!.cue).toBe('save');
    // A miss of the visitors is a gift, not a goal: with closed eyes the two must not be the same.
    for (const k of ['wide', 'over', 'post'] as const) expect(kick(k, 'away')[0]!.cue, k).toBe('relief');
    for (const k of ['save', 'over', 'post'] as const) expect(kick(k, 'home').filter((r) => !r.away).some((r) => r.cue === 'groan'), k).toBe(true);
    expect(kick('wide', 'home')[0]!.cue).toBe('sigh');
  });

  it('give every ending of a home kick an answer of its own', () => {
    const say = (kind: KickOutcomeKind, patch: Partial<KickOutcome> = {}): string => react({ outcome: outcome(kind, patch), shooter: 'home', weight: 0.2, training: false })
      .filter((r) => !r.away).map((r) => `${r.cue}@${r.delay}<${r.until ?? ''}`).join(' ');
    const all = [say('goal'), say('goal', { topCorner: true }), say('goal', { hitPost: true }), say('save'), say('save', { touch: 'catch' }), say('post'), say('wide'), say('over')];
    expect(new Set(all).size).toBe(all.length);
  });

  it('keeps the away end quieter than the home end and always on the other side of the feeling', () => {
    for (const shooter of ['home', 'away'] as const) for (const kind of ['goal', 'save', 'wide', 'post'] as const) {
      const all = kick(kind, shooter);
      const loudest = Math.max(...all.filter((r) => !r.away).map((r) => r.gain));
      const away = all.filter((r) => r.away);
      expect(away).toHaveLength(1);
      expect(away[0]!.gain).toBeLessThan(loudest * 0.45);
      const glad = (kind === 'goal') === (shooter === 'away');
      expect(away[0]!.cue === 'groan').toBe(!glad);
    }
  });

  it('get louder with pressure and are only a few people in training', () => {
    expect(kick('goal', 'home', 1)[0]!.gain).toBeGreaterThan(kick('goal', 'home', 0)[0]!.gain);
    expect(kick('goal', 'home', 1, true)).toHaveLength(1);
    expect(kick('goal', 'home', 1, true)[0]!.gain).toBeLessThan(0.5);
  });
});

describe('desk', () => {
  it('maps sliders monotonically from silence to full', () => {
    expect(faderGain(0)).toBe(0);
    expect(faderGain(1)).toBe(1);
    expect(faderGain(0.5)).toBeGreaterThan(0.25);
    expect(faderGain(2)).toBe(1);
  });

  it('undoes the make-up gain of the browser compressor', () => {
    // Full-scale reduction of −7 dB at 16:1 is 6.56 dB; browsers give back 60 % of it.
    expect(20 * Math.log10(makeUpCompensation(-7, 16))).toBeCloseTo(-3.94, 2);
  });

  it('never lets the last stage pass −1 dBFS and does not touch normal levels', () => {
    const curve = safetyCurve(2001);
    expect(Math.max(...curve)).toBeLessThanOrEqual(0.8913);
    expect(curve[1000]).toBe(0);
    expect(curve[1500]).toBeCloseTo(0.5, 5);
    for (let i = 1; i < curve.length; i++) expect(curve[i]!).toBeGreaterThanOrEqual(curve[i - 1]!);
  });

  it('stands where the picture seems to be taken from: a long lens brings the goal to the ear', () => {
    const through = (fov: number, distance: number, aspect = 16 / 9): { gain: number; pan: number } => {
      const camera = new PerspectiveCamera(fov, aspect);
      camera.position.set(0, 1.5, distance);
      camera.updateMatrixWorld();
      return placeAt({ view: camera.matrixWorldInverse.elements, lens: camera.projectionMatrix.elements }, { x: 3.66, y: 1.5, z: 0 }, { gain: 0, pan: 0 });
    };
    expect(through(45, 5).gain).toBeCloseTo(1, 1);
    expect(through(45, 20).gain).toBeLessThan(0.7);
    expect(through(14, 20).gain).toBeGreaterThan(0.95);
    // What is at the right edge of the picture is on the right; the pole of the far goal hardly leaves the middle.
    expect(through(14, 20).pan).toBeGreaterThan(0.5);
    expect(through(45, 60).pan).toBeLessThan(0.1);
  });

  it('mirrors left and right from behind the net and never leaves one ear empty', () => {
    const camera = new PerspectiveCamera(40, 16 / 9);
    camera.position.set(0, 2, -8);
    camera.lookAt(0, 1, 0);
    camera.updateMatrixWorld();
    const ear = { view: camera.matrixWorldInverse.elements, lens: camera.projectionMatrix.elements };
    expect(placeAt(ear, { x: 3.66, y: 1, z: 0 }, { gain: 0, pan: 0 }).pan).toBeLessThan(-0.3);
    for (const x of [-500, 500]) for (const z of [-40, 0, 40]) expect(Math.abs(placeAt(ear, { x, y: 0, z }, { gain: 0, pan: 0 }).pan)).toBeLessThanOrEqual(0.8);
  });

  it('chooses the strike by what the boot did', () => {
    expect(strikeCue({ style: 'panenka', power01: 0.2, timing: 'perfect' })).toBe('strike_chip');
    expect(strikeCue({ style: 'power', power01: 0.9, timing: 'good' })).toBe('strike_power');
    expect(strikeCue({ style: 'placed', power01: 0.3, timing: 'soft' })).toBe('strike_soft');
    expect(strikeCue({ style: 'low', power01: 0.6, timing: 'good' })).toBe('strike_placed');
  });
});

describe('attack finder', () => {
  it('skips the padding a decoder leaves before the first sample', () => {
    const data = new Float32Array(1000);
    data[237] = 0.9;
    data[210] = 0.004;
    expect(findAttack(new FakeBuffer('x', data) as unknown as AudioBuffer, 0.2, 0.3)).toBeCloseTo(0.237, 5);
  });

  it('falls back to the manifest when there is nothing to hear', () => {
    expect(findAttack(new FakeBuffer('x', new Float32Array(1000)) as unknown as AudioBuffer, 0.2, 0.3)).toBe(0.2);
  });
});

describe('the kick that can end it all', () => {
  const last = (over: Partial<MixState> = {}): MixState => ready({ pressure: 0.9, matchPoint: 'score-wins', ...over });

  /** Everything that people make, as one number. */
  const noise = (g: ReturnType<typeof gains>): number => TRACK_NAMES.filter((n) => n !== 'air_wind').reduce((sum, n) => sum + g[n], 0);

  it('is waited for in a silence that nothing else has: no score, no songs, the wind and the heart', () => {
    const g = gains(last());
    expect(g.air_wind).toBeGreaterThan(gains(ready({ stage: 'walkup' })).air_wind);
    for (const n of ['bed_pulse', 'bed_drums', 'bed_riser'] as const) expect(g[n], n).toBe(0);
    expect(noise(g)).toBeLessThan(0.1 * noise(gains(last({ stage: 'walkup' }))));
    expect(heartbeat(last({ pressure: 0.3 })).gain).toBeGreaterThan(0.1);
  });

  it('weighs more than any other, and the silence deepens with the weight', () => {
    expect(weight({ pressure: 0.6, matchPoint: 'score-wins' })).toBeGreaterThan(weight({ pressure: 1, matchPoint: null }));
    let before = Infinity;
    for (let p = 0; p <= 1; p += 0.1) {
      const share = noise(gains(ready({ pressure: p }))) / noise(gains(ready({ stage: 'walkup', pressure: p })));
      expect(share).toBeLessThanOrEqual(before + 1e-9);
      before = share;
    }
    expect(before).toBeLessThan(0.25);
  });

  it('is answered louder than an ordinary goal', () => {
    expect(20 * Math.log10(kick('goal', 'home', 1)[0]!.gain / kick('goal', 'home', 0)[0]!.gain)).toBeGreaterThan(4);
  });

  it('leaves nothing but the ball once it is struck', () => {
    const g = gains(last({ stage: 'live', struck: true }));
    for (const n of TRACK_NAMES.filter((t) => t.startsWith('bed_'))) expect(g[n], n).toBe(0);
  });
});

describe('after a goal of the visitors', () => {
  it('the ground is empty until the next kick', () => {
    const g = gains(ready({ stage: 'reaction', shooter: 'away', emptied: true, struck: true }));
    expect(g.crowd_base).toBeLessThanOrEqual(0.1);
    for (const n of ['crowd_home', 'crowd_tension', 'crowd_jeer', 'crowd_victory', 'bed_pulse', 'bed_drums'] as const) expect(g[n], n).toBe(0);
    expect(g.crowd_away).toBeGreaterThan(0);
  });

  it('nobody finishes the groan and the cheer comes from very far', () => {
    const [groan, cheer] = kick('goal', 'away');
    expect(groan!.until).toBeLessThan(1);
    expect(cheer!.away).toBe(true);
    expect(cheer!.gain).toBeLessThan(0.2);
  });

  it('a lost shootout stays empty, a won one does not stop', () => {
    const over = { stage: 'reaction', decided: true, struck: true } as const;
    expect(gains(ready({ ...over, winner: 'away', emptied: true })).crowd_victory).toBe(0);
    expect(gains(ready({ ...over, winner: 'home' })).crowd_victory).toBeGreaterThan(1);
  });
});

describe('memory plan', () => {
  it('always starts with the file that holds the whistle, and never mixes the menu with the match', () => {
    for (const s of [createMixState(), ready({}), ready({ training: true }), ready({ decided: true, stage: 'final' }), { ...createMixState(), scene: 'results' as const }, { ...createMixState(), scene: 'menu' as const }]) {
      const files = stock(s);
      expect(files[0]).toBe('core');
      expect(new Set(files).size).toBe(files.length);
      expect(files.includes('music_menu-0') && files.includes('ball')).toBe(false);
    }
  });

  it('has every layer that a situation asks for', () => {
    for (const stage of ['intro', 'walkup', 'ready', 'live', 'reaction', 'replay', 'between', 'final'] as const) for (const decided of [false, true]) for (const shooter of ['home', 'away'] as const) for (const pressure of [0, 0.5, 1]) {
      if (decided !== (stage === 'final') && stage !== 'reaction' && stage !== 'replay') continue;
      const s = ready({ stage, decided, shooter, pressure, matchPoint: pressure === 1 ? 'miss-loses' : null, winner: decided ? shooter : null, emptied: decided && shooter === 'away' });
      const files = stock(s);
      for (const n of TRACK_NAMES) if (gains(s)[n] > 0) expect(files, `${stage} ${n}`).toContain(isSong(n) ? `${n}-0` : n);
    }
  });
});
