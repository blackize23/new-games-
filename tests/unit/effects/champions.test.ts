import { Color, Mesh, PerspectiveCamera, type InstancedBufferGeometry } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { ENTRY, SONG } from '../../../src/ceremony/score';
import type { KickOutcome, MatchSetup, QualityTier, Side } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import { createEffects } from '../../../src/effects';
import { calm } from '../../../src/effects/calm';
import { festive } from '../../../src/effects/celebration';
import type { Paper } from '../../../src/effects/paper';
import { along, FALLEN, RAIN, SHAPE, SHELL_LIFE, SHELLS, skyLight, VOLLEYS } from '../../../src/effects/programme';
import type { Shells } from '../../../src/effects/shells';
import { QUALITY } from '../../../src/engine/quality';
import type { EffectsView, FrameContext } from '../../../src/engine/viewContracts';
import { createSnapshot } from '../../../src/gameplay/snapshot';

const HOME = { primary: '#ff2200', secondary: '#ffffff' }, AWAY = { primary: '#1463e0', secondary: '#f4c430' };
const OWN = ['ceremony-paper', 'ceremony-rolls', 'ceremony-shells'];

/** The view in a final that `shooter` ends. */
function final(tier: QualityTier = 'high', shooter: Side = 'home', scored = true) {
  const bus = new EventBus(), fx = createEffects(bus, QUALITY[tier]), camera = new PerspectiveCamera(40, 16 / 9, 0.1, 200);
  camera.position.set(0, 2, 17);
  camera.updateMatrixWorld();
  bus.emit('match:start', { home: { colors: HOME }, away: { colors: AWAY }, humans: [scored ? shooter : shooter === 'home' ? 'away' : 'home'] } as unknown as MatchSetup);
  bus.emit('match:kickSetup', { index: 0, shooter, round: 5, matchPoint: 'both', pressure: 1 });
  bus.emit('kick:outcome', { kind: scored ? 'goal' : 'save', scored, at: { x: 1, y: 1 }, topCorner: false, hitPost: false, touch: null, style: 'power', timing: 'good', speedKmh: 90 } satisfies KickOutcome);
  bus.emit('match:stage', { stage: 'trophy', duration: 40 });
  const frame: FrameContext = { dt: 1 / 60, realDt: 1 / 60, time: 0, snapshot: createSnapshot(), camera, pressure: 0, ceremony: null };
  const at = (t: number | null): void => { frame.ceremony = t; frame.time += frame.dt; fx.update(frame); };
  return { bus, fx, at };
}
const mine = (fx: EffectsView): Mesh[] => { const all: Mesh[] = []; fx.object.traverse((o) => { if (o instanceof Mesh && OWN.includes(o.name)) all.push(o); }); return all; };
const seen = (fx: EffectsView, name: string): boolean => { const m = mine(fx).find((x) => x.name === name)!; return m.visible && (m.geometry as InstancedBufferGeometry).instanceCount > 0; };
const anything = (fx: EffectsView): boolean => OWN.some((name) => seen(fx, name));

describe('the programme of the ceremony', () => {
  it('opens no shell before the drop and ends with one on the last chord', () => {
    expect(Math.min(...SHELLS.map((s) => s.at))).toBe(SONG.drop);
    expect(SHELLS.at(-1)!.at).toBe(SONG.close);
    for (let i = 1; i < SHELLS.length; i++) expect(SHELLS[i]!.at).toBeGreaterThanOrEqual(SHELLS[i - 1]!.at);
    for (const t of [0, ENTRY, SONG.lead, SONG.void, SONG.drop - 0.01]) expect(skyLight(t)).toBe(0);
  });

  it('gives every great moment its wall of fire, and the calm none', () => {
    for (const at of [SONG.drop, SONG.turn, SONG.anthem, SONG.finale]) expect(SHELLS.filter((s) => s.at === at && s.shape !== SHAPE.fountain).length, String(at)).toBeGreaterThanOrEqual(7);
    expect(SHELLS.some((s) => s.at > SONG.last && s.at < SONG.finale)).toBe(false);
  });

  it('never lights the sky more than three times in a second', () => {
    const instants = [...new Set(SHELLS.map((s) => s.at))];
    for (const from of instants) expect(instants.filter((t) => t >= from && t < from + 1).length, String(from)).toBeLessThanOrEqual(3);
    for (let t = SONG.drop; t < SONG.end; t += 1 / 60) { const l = skyLight(t); expect(l).toBeGreaterThanOrEqual(0); expect(l).toBeLessThan(1); }
  });

  it('throws paper on the entry, the lead, the drop and the great returns, never more than two volleys at once', () => {
    expect(VOLLEYS.map((v) => v.at)).toEqual([ENTRY, SONG.lead, SONG.drop, SONG.turn, SONG.anthem, SONG.last, SONG.finale]);
    for (let i = 2; i < VOLLEYS.length; i++) expect(VOLLEYS[i]!.at - VOLLEYS[i - 2]!.at).toBeGreaterThan(7);
    expect(VOLLEYS.filter((v) => v.gold > 0).every((v) => v.at >= SONG.drop)).toBe(true);
  });

  it('leaves a few pieces falling for as long as somebody looks', () => {
    expect(along(RAIN, 11)).toBe(0);
    expect(along(RAIN, 30.9)).toBeGreaterThan(0.9);
    for (const t of [70, 500, 1e5]) { expect(along(RAIN, t)).toBeGreaterThan(0); expect(along(RAIN, t)).toBeLessThan(0.15); }
    expect(along(FALLEN, 1e5)).toBe(1);
  });
});

describe('the effects of the ceremony', () => {
  beforeEach(() => { calm.on = false; });

  it('show nothing before their time', () => {
    const s = final();
    for (const t of [null, -2, 0, 2.5, ENTRY - 0.02]) { s.at(t); expect(anything(s.fx), String(t)).toBe(false); }
    s.at(ENTRY + 0.1);
    expect(seen(s.fx, 'ceremony-paper')).toBe(true);
    for (const t of [SONG.lead, SONG.void, SONG.drop - 0.02]) { s.at(t); expect(seen(s.fx, 'ceremony-shells')).toBe(false); expect(seen(s.fx, 'ceremony-rolls')).toBe(false); }
    s.at(SONG.drop + 0.02);
    for (const name of OWN) expect(seen(s.fx, name), name).toBe(true);
  });

  it('give the same picture to whoever arrives late', () => {
    const early = final(), late = final();
    for (let t = 20; t < 31; t += 0.1) early.at(t);
    early.at(31); late.at(31);
    for (const name of OWN) expect(seen(late.fx, name), name).toBe(seen(early.fx, name));
    const uniforms = (fx: EffectsView): string => JSON.stringify((mine(fx).find((m) => m.name === 'ceremony-shells')!.material as unknown as { uniforms: { uShell: { value: { x: number; w: number }[] } } }).uniforms.uShell.value.filter((v) => v.w <= 31 && v.w > 31 - SHELL_LIFE).map((v) => [v.x, v.w]));
    expect(uniforms(late.fx)).toBe(uniforms(early.fx));
  });

  it.each([6, 15, 22.2, 23, 31, 45, 53, 400])('leave nothing behind when it ends at second %d', (t) => {
    for (const end of ['null', 'reset'] as const) {
      const s = final();
      s.at(t);
      expect(anything(s.fx)).toBe(true);
      if (end === 'null') s.at(null); else s.fx.reset();
      expect(anything(s.fx)).toBe(false);
    }
  });

  it('stay out of every other victory', () => {
    const s = final();
    for (let i = 0; i < 120; i++) s.at(null);
    expect(anything(s.fx)).toBe(false);
  });

  it.each([['home', true, HOME], ['away', true, AWAY], ['home', false, AWAY], ['away', false, HOME]] as const)('wear the colours of the winners (%s shoots, goal: %s)', (shooter, scored, club) => {
    const s = final('high', shooter, scored);
    s.at(SONG.drop + 1);
    const fx = s.fx as unknown as { champions: { paper: Paper; shells: Shells } };
    expect(fx.champions.paper.inks[0].getHex()).toBe(festive(new Color(club.primary)).getHex());
    const light = fx.champions.shells.inks[0];
    expect(Math.max(light.r, light.g, light.b)).toBeCloseTo(1, 5);
  });

  it.each([['low', 9_000], ['medium', 16_000], ['high', 28_000], ['ultra', 42_000]] as const)('cost three draw calls and a bounded number of triangles on %s', (tier, most) => {
    const s = final(tier);
    s.at(SONG.drop + 0.5);
    const triangles = mine(s.fx).reduce((n, m) => { const g = m.geometry as InstancedBufferGeometry; return n + (g.index!.count / 3) * g.instanceCount; }, 0);
    expect(mine(s.fx)).toHaveLength(3);
    expect(triangles).toBeLessThanOrEqual(most);
  });

  it('throw much less for whoever wants calm', () => {
    const s = final(), fall = (): number => (s.fx as unknown as { champions: { paper: Paper } }).champions.paper.fall.x;
    s.at(31);
    const full = fall();
    calm.on = true;
    s.at(31.02);
    expect(fall()).toBeLessThan(full * 0.5);
  });
});
