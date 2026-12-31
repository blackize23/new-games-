import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { placeAt } from '../../../src/audio/mix';
import { createCameraDirector } from '../../../src/camera';
import type { Vec3 } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import { defaultSettings } from '../../../src/core/settings';
import type { FrameContext, ShotName } from '../../../src/engine/viewContracts';
import { createSnapshot } from '../../../src/gameplay/snapshot';

const SPOT: Vec3 = { x: 0, y: 0.11, z: 11 };
const GLOVES: Vec3 = { x: 2.4, y: 1.2, z: 0.2 };
const POST: Vec3 = { x: 3.66, y: 1.2, z: 0 };

/** Decibels lost, and side, of a place on the pitch in the real view of a player. */
function heard(shot: ShotName, aspect: number, pos: Vec3): { db: number; pan: number } {
  const camera = new PerspectiveCamera(40, aspect);
  const settings = { ...defaultSettings('en'), cameraShake: 0 };
  const bus = new EventBus();
  const director = createCameraDirector(camera, bus, () => settings);
  director.setAspect(aspect);
  const frame: FrameContext = { dt: 1 / 60, realDt: 1 / 60, time: 0, snapshot: createSnapshot(), camera, pressure: 0 };
  bus.emit('match:stage', { stage: 'ready', duration: 0 });
  director.shot(shot);
  for (let i = 0; i < 120; i++) director.update(frame);
  camera.updateMatrixWorld();
  const p = placeAt({ view: camera.matrixWorldInverse.elements, lens: camera.projectionMatrix.elements }, pos, { gain: 0, pan: 0 });
  return { db: 20 * Math.log10(p.gain), pan: p.pan };
}

describe('the ear in the real views', () => {
  it.each([['desktop', 16 / 9], ['phone held wide', 844 / 390], ['phone held tall', 390 / 844]] as const)('keeps the ball, the gloves and the wood near on a %s', (_name, aspect) => {
    const row = (['kickerView', 'keeperView'] as const).flatMap((v) => [heard(v, aspect, SPOT), heard(v, aspect, GLOVES), heard(v, aspect, POST)]);
    // In front of the goal the strike is at the feet; behind it, the gloves and the posts are.
    expect(row[0]!.db).toBeGreaterThan(-1.5);
    expect(row[3]!.db).toBeGreaterThan(-2.5);
    expect(row[4]!.db).toBeGreaterThan(-1.5);
    expect(row[5]!.db).toBeGreaterThan(-1.5);
    // The same post is on opposite sides for the two of them, and clearly to one side.
    expect(row[2]!.pan).toBeGreaterThan(0.2);
    expect(row[5]!.pan).toBeLessThan(-0.4);
  });
});
