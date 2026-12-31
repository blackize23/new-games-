import { PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { KickOutcome, KickSetup, ShotSolution } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import { defaultSettings } from '../../../src/core/settings';
import { createFeedback, FEEL } from '../../../src/effects/feedback';
import type { FrameContext, PostParams } from '../../../src/engine/viewContracts';

function rig(reducedMotion = false) {
  const bus = new EventBus();
  const time = { scale: 1, slowmo: vi.fn(), hitStop: vi.fn(), reset: vi.fn() };
  const camera = { shake: vi.fn(), punch: vi.fn() };
  const post = { radialBlur: 0, chroma: 0, flash: 0, flashColor: '', focusX: 0.5, focusY: 0.5 } as PostParams;
  const settings = defaultSettings('es', reducedMotion);
  const system = createFeedback({ bus, time, camera, post, getSettings: () => settings });
  const lens = new PerspectiveCamera(40, 16 / 9, 0.1, 100);
  lens.position.set(0, 2, 17);
  lens.updateMatrixWorld();
  const frame: FrameContext = { dt: 0, realDt: 1 / 60, time: 0, snapshot: null, camera: lens, pressure: 0 };
  const strike = (patch: Partial<ShotSolution> = {}): void => bus.emit('kick:strike', {
    pos: { x: 0, y: 0.13, z: 11 },
    solution: { velocity: { x: 0, y: 3, z: -22 }, spin: { x: 0, y: 0, z: 0 }, target: { x: 0, y: 1 }, timing: 'good', style: 'power', power01: 0.8, flightTime: 0.6, ...patch },
  });
  return { bus, time, camera, post, system, frame, strike };
}
const goal: KickOutcome = { kind: 'goal', scored: true, at: { x: 2, y: 1 }, topCorner: false, hitPost: false, touch: null, style: 'power', timing: 'good', speedKmh: 95 };
const setup = (matchPoint: KickSetup['matchPoint']): KickSetup => ({ index: 8, shooter: 'home', round: 5, matchPoint, pressure: 0.8 });

describe('feedback', () => {
  it('keeps the hit-stop of the design: 40 to 70 ms on a strike, 90 ms at most on woodwork and saves', () => {
    for (const f of [FEEL.strike, FEEL.perfect]) { expect(f.stop[0]).toBeGreaterThanOrEqual(40); expect(f.stop[1]).toBeLessThanOrEqual(70); }
    expect(FEEL.post.stop[1]).toBe(90);
    expect(FEEL.save.stop[1]).toBe(90);
    const r = rig();
    r.strike();
    expect(r.time.hitStop.mock.calls[0]![0]).toBeGreaterThan(40);
    expect(r.time.hitStop.mock.calls[0]![0]).toBeLessThan(70);
  });

  it('feels a perfect strike more than a good one, and hardly a panenka', () => {
    const good = rig(), perfect = rig(), chip = rig();
    good.strike();
    perfect.strike({ timing: 'perfect' });
    chip.strike({ style: 'panenka', timing: 'perfect' });
    expect(perfect.camera.punch.mock.calls[0]![0]).toBeGreaterThan(good.camera.punch.mock.calls[0]![0]);
    expect(chip.camera.shake.mock.calls[0]![0]).toBeLessThan(good.camera.shake.mock.calls[0]![0]);
  });

  it('puts the centre of the smear on the contact and lets go of it', () => {
    const r = rig();
    r.strike({ timing: 'perfect' });
    r.system.update(r.frame);
    expect(r.post.radialBlur).toBeGreaterThan(0);
    expect(r.post.focusX).toBeCloseTo(0.5, 2);
    expect(r.post.focusY).toBeLessThan(0.5);
    for (let i = 0; i < 60; i++) r.system.update(r.frame);
    expect(r.post.radialBlur).toBe(0);
    expect(r.post.flash).toBe(0);
  });

  it('never lays colour over the picture: light belongs to the ball', () => {
    const r = rig();
    r.bus.emit('match:kickSetup', setup('score-wins'));
    r.strike({ timing: 'perfect' });
    r.bus.emit('ball:post', { part: 'bar', pos: { x: 0, y: 2.4, z: 0 }, speed: 28 });
    r.bus.emit('kick:outcome', { ...goal, topCorner: true });
    r.system.update(r.frame);
    expect(r.post.flash).toBe(0);
    expect(r.post.chroma).toBe(0);
  });

  it('stops time only for the first glove of a kick', () => {
    const r = rig();
    for (let i = 0; i < 4; i++) r.bus.emit('keeper:touch', { kind: 'parry', pos: { x: 1, y: 1, z: 0.3 }, speed: 20 });
    expect(r.time.hitStop).toHaveBeenCalledTimes(1);
  });

  it('stretches the kick that decides the match, scored or missed', () => {
    const won = rig(), lost = rig(), plain = rig();
    won.bus.emit('match:kickSetup', setup('score-wins'));
    won.bus.emit('kick:outcome', goal);
    lost.bus.emit('match:kickSetup', setup('miss-loses'));
    lost.bus.emit('kick:outcome', { ...goal, kind: 'wide', scored: false });
    plain.bus.emit('match:kickSetup', setup(null));
    plain.bus.emit('kick:outcome', goal);
    expect(won.time.slowmo).toHaveBeenCalledWith(FEEL.decisive.slow.scale, FEEL.decisive.slow.hold, expect.any(Number), expect.any(Number));
    expect(lost.time.slowmo).toHaveBeenCalled();
    expect(plain.time.slowmo).not.toHaveBeenCalled();
  });

  it('shows no flash, smear or lens kick with reduced motion', () => {
    const r = rig(true);
    r.strike({ timing: 'perfect' });
    r.bus.emit('kick:outcome', { ...goal, topCorner: true });
    r.system.update(r.frame);
    expect(r.post.flash).toBe(0);
    expect(r.post.radialBlur).toBe(0);
    expect(r.camera.punch).not.toHaveBeenCalled();
    expect(r.time.hitStop).toHaveBeenCalled();
  });
});
