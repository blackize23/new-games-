import { describe, expect, it } from 'vitest';
import { Object3D, PerspectiveCamera } from 'three';
import type { ClipName, KickSetup, KickSnapshot, MatchSetup, Vec3 } from '../../../src/core/contracts';
import { Actors } from '../../../src/engine/Actors';
import { QUALITY } from '../../../src/engine/quality';
import type { CharacterActor, CharacterFactory, FrameContext } from '../../../src/engine/viewContracts';
import { getTeam } from '../../../src/tournaments';
import { MARKERS, playKick } from '../animations/helpers';

const factory: CharacterFactory = {
  markers: MARKERS as CharacterFactory['markers'],
  create: () => ({ object: new Object3D(), applyPose: () => undefined, setVisible: () => undefined, setFine: () => undefined, setLook: () => undefined, getPoint: (_: string, out: Vec3) => out, dispose: () => undefined }) as unknown as CharacterActor,
  dispose: () => undefined,
};

/** Plays a goal of the captain, its replay and the final scene; returns every slide that was told. */
function slides(celebration: ClipName): { pos: Vec3; seconds: number }[] {
  const actors = new Actors(factory, QUALITY.low), told: { pos: Vec3; seconds: number }[] = [];
  actors.onSlide = (pos, seconds) => { told.push({ pos, seconds }); };
  const setup = {
    mode: 'quick', home: getTeam('caldera'), away: getTeam('kites'), humans: ['home'], difficulty: 'pro', stadium: 'caldera', firstShooter: 'home', seed: 1, stakes: 0.2,
    captain: { celebration, ball: null, title: null },
  } as unknown as MatchSetup;
  actors.setMatch(setup);
  actors.setKick({ index: 0, round: 1, shooter: 'home' } as KickSetup);
  let end: KickSnapshot | null = null;
  playKick({ aim: { x: 2.6, y: 1.2 }, diveTo: { x: -3, y: 1 } }, (s) => { end = s; });
  actors.react(structuredClone(end!), 0.4, true, 3);
  const camera = new PerspectiveCamera();
  let time = 0;
  for (const [stage, seconds] of [['reaction', 2.2], ['replay', 3], ['final', 4]] as const) {
    if (stage === 'final') actors.resumeReaction(0.5);
    for (let t = 0; t < seconds; t += 1 / 60) {
      time += 1 / 60;
      actors.setState({ stage, stageTime: t, stageDuration: seconds, snapshot: end!, keeperVisible: true });
      actors.update({ dt: 1 / 60, realDt: 1 / 60, time, snapshot: end, pressure: 0.5, camera } as unknown as FrameContext);
    }
  }
  return told;
}

describe('knee slide', () => {
  it('is told once, from where the knees touch the turf, through reaction, replay and final', () => {
    const told = slides('celebrate_kneeslide');
    expect(told).toHaveLength(1);
    const [{ pos, seconds }] = told as [{ pos: Vec3; seconds: number }];
    expect(pos.y).toBe(0);
    expect(pos.z).toBeLessThan(11);
    expect(Math.abs(pos.x)).toBeLessThan(4);
    expect(seconds).toBeCloseTo(Number(MARKERS.celebrate_kneeslide.slideEnd) - Number(MARKERS.celebrate_kneeslide.slideStart), 2);
  });

  it('is not told for any other celebration', () => { expect(slides('celebrate_fistpump')).toEqual([]); });
});
