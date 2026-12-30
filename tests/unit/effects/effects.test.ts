import { Mesh, PerspectiveCamera, type InstancedBufferGeometry, type InterleavedBufferAttribute } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import type { KickOutcome, QualityTier } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import { createEffects } from '../../../src/effects';
import { calm } from '../../../src/effects/calm';
import { planParty, type Occasion } from '../../../src/effects/celebration';
import { QUALITY } from '../../../src/engine/quality';
import type { EffectsView, FrameContext } from '../../../src/engine/viewContracts';
import { createSnapshot } from '../../../src/gameplay/snapshot';

const MAX_DRAWS = 6, MAX_TRIANGLES = 25_000, DT = 1 / 60;
const outcome = (patch: Partial<KickOutcome> = {}): KickOutcome => ({ kind: 'goal', scored: true, at: { x: 3.4, y: 2.1 }, topCorner: false, hitPost: false, touch: null, style: 'power', timing: 'good', speedKmh: 90, ...patch });
const meshes = (fx: EffectsView): Mesh[] => { const all: Mesh[] = []; fx.object.traverse((o) => { if (o instanceof Mesh) all.push(o); }); return all; };
const drawn = (fx: EffectsView): { draws: number; triangles: number } => {
  let draws = 0, triangles = 0;
  for (const m of meshes(fx)) {
    const g = m.geometry as InstancedBufferGeometry;
    if (g.instanceCount === 0) continue;
    draws++;
    triangles += (g.index!.count / 3) * g.instanceCount;
  }
  return { draws, triangles };
};
const buffer = (fx: EffectsView, name: string): Float32Array => {
  const m = meshes(fx).find((x) => x.name === name)!;
  return ((m.geometry.getAttribute('aFrom') as InterleavedBufferAttribute).data.array as Float32Array);
};

/** The view with a bus, a camera behind the kicker and a hand-driven clock. */
function stage(tier: QualityTier = 'medium') {
  const bus = new EventBus();
  const fx = createEffects(bus, QUALITY[tier]);
  const camera = new PerspectiveCamera(40, 16 / 9, 0.1, 200);
  camera.position.set(0, 2, 17);
  camera.updateMatrixWorld();
  const snapshot = createSnapshot();
  const frame: FrameContext = { dt: DT, realDt: DT, time: 0, snapshot, camera, pressure: 0.5 };
  const step = (n = 1, dt = DT): void => { for (let i = 0; i < n; i++) { frame.dt = dt; frame.time += dt; snapshot.time += dt; fx.update(frame); } };
  const strike = (style: 'power' | 'panenka' = 'power'): void => bus.emit('kick:strike', {
    pos: { x: 0, y: 0.13, z: 11 },
    solution: { velocity: { x: 6, y: 4, z: -20 }, spin: { x: 0, y: 20, z: 0 }, target: { x: 3, y: 1.8 }, timing: 'perfect', style, power01: 0.9, flightTime: 0.55 },
  });
  return { bus, fx, snapshot, frame, step, strike };
}

describe('effects', () => {
  beforeEach(() => { calm.on = false; });

  it('draws nothing while nothing happens', () => {
    const s = stage();
    s.step(5);
    expect(drawn(s.fx).draws).toBe(0);
  });

  it('answers a strike in the same frame, also when a hit-stop freezes the world', () => {
    const s = stage();
    s.step();
    s.strike();
    s.step(1, 0);
    expect(drawn(s.fx).draws).toBeGreaterThanOrEqual(2);
  });

  it.each(['low', 'medium', 'high', 'ultra'] as const)('stays inside the budget at the peak on %s', (tier) => {
    const s = stage(tier);
    s.step();
    s.strike();
    s.step(20);
    s.bus.emit('keeper:touch', { kind: 'fingertip', pos: { x: 3, y: 2, z: 0.3 }, speed: 22 });
    s.bus.emit('ball:post', { part: 'postR', pos: { x: 3.6, y: 2, z: 0 }, speed: 22 });
    s.bus.emit('ball:net', { pos: { x: 3.3, y: 2, z: -1 }, vel: { x: 4, y: 0, z: -20 } });
    s.bus.emit('kick:outcome', outcome({ topCorner: true }));
    s.bus.emit('match:stage', { stage: 'trophy', duration: 7 });
    s.fx.fireworks('#ff2200', '#ffffff');
    s.fx.confetti('#ff2200', '#ffffff', 1);
    let peak = { draws: 0, triangles: 0 };
    for (let i = 0; i < 400; i++) { s.step(); const d = drawn(s.fx); peak = { draws: Math.max(peak.draws, d.draws), triangles: Math.max(peak.triangles, d.triangles) }; }
    expect(peak.draws).toBeGreaterThan(2);
    expect(peak.draws).toBeLessThanOrEqual(MAX_DRAWS);
    expect(peak.triangles).toBeLessThanOrEqual(MAX_TRIANGLES);
  });

  it('throws exactly the same turf in the replay, at the same instant', () => {
    const s = stage();
    s.step(30);
    s.strike();
    s.step(2);
    const struckAt = s.snapshot.time;
    const live = buffer(s.fx, 'effects-solids').slice();
    s.step(60);
    s.bus.emit('match:stage', { stage: 'replay', duration: 3 });
    s.step(); // the stage changes one frame before the recording is on screen
    s.snapshot.time = struckAt - 0.3;
    s.fx.update(s.frame);
    expect(buffer(s.fx, 'effects-solids').every((v) => v === 0)).toBe(true);
    s.step(20);
    const again = buffer(s.fx, 'effects-solids');
    // Everything but the birth time (fourth float of each instance) is identical.
    const differ = live.findIndex((v, i) => i % 20 !== 3 && v !== again[i]);
    expect(differ).toBe(-1);
    expect(live.some((v) => v !== 0)).toBe(true);
  });

  it('leaves the scar on the grass until the next kick', () => {
    const s = stage();
    s.step();
    s.strike();
    s.step(60 * 9);
    expect(drawn(s.fx).draws).toBe(1);
    s.fx.reset();
    s.step();
    expect(drawn(s.fx).draws).toBe(0);
  });

  it('throws far less when the player asked for calm', () => {
    const count = (on: boolean): number => {
      calm.on = on;
      const s = stage();
      s.step();
      s.strike();
      s.step();
      return drawn(s.fx).triangles;
    };
    const lively = count(false);
    expect(count(true)).toBeLessThan(lively * 0.65);
  });

  it('removes its listeners when it is disposed', () => {
    const s = stage();
    s.fx.dispose();
    s.strike();
    s.step();
    expect(drawn(s.fx).draws).toBe(0);
  });
});

describe('celebrations escalate', () => {
  const plan = (patch: Partial<Occasion>): { cannons: number; rain: number; streamers: number } =>
    planParty({ stage: 'reaction', outcome: outcome(), amount: 0.55, decisive: false, ours: true, ...patch }, { cannons: 0, rain: 0, streamers: 0 });

  it('gives a routine goal no cannons', () => { expect(plan({})).toEqual({ cannons: 0, rain: 0, streamers: 0 }); });

  it('grows with pressure, with the shot and with what it decides', () => {
    const corner = plan({ outcome: outcome({ topCorner: true }) }).cannons;
    const tense = plan({ amount: 1, outcome: outcome({ topCorner: true }) }).cannons;
    const winner = plan({ amount: 1, outcome: outcome({ topCorner: true }), decisive: true }).cannons;
    expect(corner).toBeGreaterThan(0);
    expect(tense).toBeGreaterThan(corner);
    expect(winner).toBeGreaterThan(tense);
  });

  it('keeps rain for won matches and the most for the cup', () => {
    expect(plan({ amount: 1, decisive: true }).rain).toBe(0);
    expect(plan({ stage: 'final' }).rain).toBeGreaterThan(0);
    expect(plan({ stage: 'trophy' }).rain).toBeGreaterThan(plan({ stage: 'final' }).rain);
  });

  it('does not throw a party for the rival', () => { expect(plan({ outcome: outcome({ topCorner: true }), ours: false }).cannons).toBe(0); });
});
