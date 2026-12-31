import { Mesh, PerspectiveCamera, type InstancedBufferGeometry, type InterleavedBufferAttribute } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { BALL } from '../../../src/core/constants';
import type { KickOutcome, QualityTier } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import { defaultSettings } from '../../../src/core/settings';
import { createEffects } from '../../../src/effects';
import { calm } from '../../../src/effects/calm';
import { planParty, type Occasion } from '../../../src/effects/celebration';
import { PIECE } from '../../../src/effects/solids';
import { SPRITE } from '../../../src/effects/sprites';
import { LAND, STRIKE, TRAIL } from '../../../src/effects/tuning';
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

interface Instance { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; size: number; kind: number; land: number; drag: number }
/** What has been written into a field, slot by slot. */
const instances = (fx: EffectsView, name: string): Instance[] => {
  const d = buffer(fx, name), all: Instance[] = [];
  for (let i = 0; i < d.length; i += 20) {
    if (d[i + 7]! <= 0) continue;
    // Pieces keep their kind in the second place of the third vector and their landing time in the fourth; sprites their kind in the third.
    all.push({ x: d[i]!, y: d[i + 1]!, z: d[i + 2]!, vx: d[i + 4]!, vy: d[i + 5]!, vz: d[i + 6]!, life: d[i + 7]!, size: d[i + 8]!, kind: name === 'effects-solids' ? d[i + 9]! : d[i + 10]!, land: d[i + 11]!, drag: d[i + 16]! });
  }
  return all;
};
const sprites = (fx: EffectsView, kind: number): Instance[] => instances(fx, 'effects-sprites').filter((s) => s.kind === kind);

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

  it('lights a top corner at the centre of the ball as it crosses the line, not at the post', () => {
    const s = stage();
    s.step();
    s.bus.emit('kick:outcome', outcome({ topCorner: true }));
    s.step();
    for (const light of [...sprites(s.fx, SPRITE.glow), ...sprites(s.fx, SPRITE.ring)]) {
      expect(light.x).toBeCloseTo(3.4, 5);
      expect(light.y).toBeCloseTo(2.1, 5);
      expect(light.z).toBeCloseTo(-BALL.radius, 5);
    }
    expect(sprites(s.fx, SPRITE.glow)).toHaveLength(1);
    expect(sprites(s.fx, SPRITE.runner).length).toBeGreaterThan(1);
  });

  it('puts the ring of a save on the centre of the ball, not on the glove, and only once', () => {
    const s = stage();
    const { ball } = s.snapshot;
    Object.assign(ball.pos, { x: 2, y: 1, z: 0.9 });
    Object.assign(ball.vel, { x: 0, y: 0, z: -20 });
    s.step();
    for (let i = 0; i < 3; i++) s.bus.emit('keeper:touch', { kind: 'parry', pos: { x: 2, y: 1, z: 0.5 }, speed: 20 });
    s.step();
    const rings = sprites(s.fx, SPRITE.ring);
    expect(rings).toHaveLength(1);
    expect(rings[0]!.z).toBeCloseTo(0.5 + BALL.radius, 4);
  });

  it('keeps the soil of a strike small, near and short', () => {
    const s = stage('ultra');
    s.step();
    s.strike();
    s.step();
    const all = instances(s.fx, 'effects-solids'), clods = all.filter((p) => p.kind === PIECE.clod);
    expect(clods.length).toBeGreaterThanOrEqual(6);
    expect(clods.length).toBeLessThanOrEqual(8);
    for (const p of all) {
      const flight = (1 - Math.exp(-p.drag * p.land)) / p.drag;
      expect(Math.hypot(p.vx, p.vz) * flight).toBeLessThan(1.5);
      expect(p.land).toBeLessThan(p.life);
      expect(p.life).toBeLessThan(0.601);
    }
    for (const p of clods) expect(p.size).toBeLessThan(0.03);
  });

  it('never draws light, dust or a trail bigger than the rules of the picture', () => {
    expect(TRAIL.width.power).toBeLessThanOrEqual(BALL.radius);
    expect(TRAIL.lens[1]).toBeGreaterThanOrEqual(3);
    expect(STRIKE.glow.to[1]).toBeLessThanOrEqual(0.5);
    // The shader takes a puff to 0.89 of its value at most.
    expect(STRIKE.dust.alpha * 0.89).toBeLessThanOrEqual(0.35);
    expect(LAND.alpha * 0.89).toBeLessThanOrEqual(0.35);
  });

  it('follows the live settings: calm leaves out every flash', () => {
    const settings = defaultSettings('es', false);
    const bus = new EventBus(), fx = createEffects(bus, QUALITY.medium, () => settings), s = stage();
    const goal = (): number => {
      bus.emit('kick:outcome', outcome({ topCorner: true }));
      fx.update(s.frame);
      const n = sprites(fx, SPRITE.glow).length + sprites(fx, SPRITE.runner).length;
      fx.reset();
      return n;
    };
    fx.update(s.frame);
    expect(goal()).toBeGreaterThan(0);
    settings.reducedMotion = true;
    fx.update(s.frame);
    expect(goal()).toBe(0);
  });

  it('lets the ribbon of the strike die at the post', () => {
    const s = stage();
    s.step();
    s.strike();
    const trail = (): number => { let n = 0; s.fx.object.traverse((o) => { if (o.name === 'effects-trail') n = ((o as Mesh).geometry as InstancedBufferGeometry).instanceCount; }); return n; };
    for (let i = 0; i < 12; i++) { s.snapshot.time += 1 / 60; s.snapshot.ball.pos.z -= 0.4; s.step(); }
    expect(trail()).toBe(1);
    s.bus.emit('ball:post', { part: 'postR', pos: { x: 3.6, y: 1, z: 0 }, speed: 24 });
    for (let i = 0; i < 24; i++) { s.snapshot.time += 1 / 60; s.snapshot.ball.pos.z += 0.3; s.step(); }
    expect(trail()).toBe(0);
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
