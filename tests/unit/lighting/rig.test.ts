import { PerspectiveCamera, SpotLight, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import type { FrameContext } from '../../../src/engine/viewContracts';
import { QUALITY } from '../../../src/engine/quality';
import { NightRig } from '../../../src/lighting/LightRig';
import { PRESETS, type Mood } from '../../../src/lighting/presets';
import { bounceUniform } from '../../../src/shaders/bounce';
import { hushUniform } from '../../../src/shaders/hush';

const TOWERS = [new Vector3(-34, 22, -15), new Vector3(34, 22, -15), new Vector3(-34, 22, 110), new Vector3(34, 22, 110)];

/** A rig that has settled into a mood. */
function settled(mood: Mood, power = 1): NightRig {
  const rig = new NightRig(PRESETS.caldera, TOWERS, QUALITY.low);
  rig.setMood(mood);
  rig.setPower(power);
  const frame = { realDt: 1 / 30, dt: 1 / 30, time: 0, camera: new PerspectiveCamera() } as unknown as FrameContext;
  for (let i = 0; i < 150; i++) { frame.time += 1 / 30; rig.update(frame); }
  return rig;
}

/** Strength of the light that the pitch sends to the stands. */
const pitch = (mood: Mood, power = 1): number => { settled(mood, power).dispose(); return bounceUniform.value.r; };

describe('the light of the pitch on the stands', () => {
  afterEach(() => { hushUniform.value = 0; bounceUniform.value.setRGB(0, 0, 0); });

  it('survives the decisive kick, when the rest of the ground goes dark', () => {
    hushUniform.value = 1;
    const usual = pitch('match');
    expect(usual).toBeGreaterThan(0);
    expect(pitch('decisive')).toBeGreaterThan(usual * 0.7);
  });

  it('comes from the floodlights: without them there is none', () => { expect(pitch('match', 0)).toBe(0); });

  it('steps back when the ground makes its own light, and never adds to the roar', () => {
    hushUniform.value = 1;
    const silence = pitch('match');
    hushUniform.value = 0;
    const show = pitch('match');
    hushUniform.value = -1;
    expect(show).toBeLessThan(silence * 0.5);
    expect(pitch('match')).toBeCloseTo(show, 5);
  });
});

describe('the lamps of the rig', () => {
  it('closes the pool of light for the decisive kick and keeps it on the penalty spot', () => {
    const key = (mood: Mood): SpotLight => settled(mood).object.children.find((o) => o instanceof SpotLight && o.castShadow) as SpotLight;
    const usual = key('match'), last = key('decisive');
    expect(last.angle).toBeLessThan(usual.angle * 0.75);
    expect(last.intensity).toBeGreaterThan(usual.intensity);
    expect(last.target.position.z).toBeCloseTo(usual.target.position.z);
  });

  it('lights the face of a deciding kick from one side only, the far one of either foot, and at once when the picture cuts', () => {
    const towers = (side: 1 | -1): number[] => {
      const rig = settled('match');
      rig.setMood('face', true, side);
      rig.update({ realDt: 1e-4, dt: 1e-4, time: 5, camera: new PerspectiveCamera() } as unknown as FrameContext);
      return rig.object.children.filter((o): o is SpotLight => o instanceof SpotLight && !o.castShadow && o.position.z < 0).map((l) => l.intensity * Math.sign(l.position.x));
    };
    const right = towers(1), left = towers(-1);
    const [far, near] = [right.find((v) => v < 0)!, right.find((v) => v > 0)!];
    expect(-far).toBeGreaterThan(near * 5);
    expect(left.find((v) => v > 0)!).toBeGreaterThan(-left.find((v) => v < 0)! * 5);
  });
});
