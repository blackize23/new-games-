import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { overlayReaction, PoseBuilder, type MarkerTable } from '../../../src/animations/pose';
import { sampleTrack } from '../../../src/animations/tracks';
import { FootballerActor } from '../../../src/characters/actor';
import { CharacterAssets } from '../../../src/characters/assets';
import type { ClipName } from '../../../src/core/contracts';
import { QUALITY } from '../../../src/engine/quality';
import { getTeam } from '../../../src/tournaments';
import { MARKERS } from './helpers';

// The real skeleton and the real clips; only the skin needs a browser.
vi.mock('../../../src/characters/look', async () => {
  const { Group } = await import('three');
  const nothing = (): undefined => undefined;
  return { CharacterBody: class { constructor() { return new Proxy({ group: new Group() }, { get: (t, k) => (k in t ? t[k as 'group'] : nothing) }); } } };
});

let actor: FootballerActor;
const load = (name: string): Promise<GLTF> => {
  const f = readFileSync(new URL(`../../../public/models/${name}`, import.meta.url));
  return new GLTFLoader().parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.length) as ArrayBuffer, '');
};
beforeAll(async () => {
  const [body, clips] = await Promise.all([load('footballer.glb'), load('clips.glb')]);
  actor = new FootballerActor(new CharacterAssets(body.scene, clips.animations, MARKERS as MarkerTable), getTeam('caldera').players.kickers[0]!, QUALITY.low, () => undefined);
});

type Side = 'L' | 'R';
/** Slowest run the camera turns with, m/s. */
const RUNNING = 2.6;

/** Heading from which the match camera films a clip: ahead of a runner, in front of whoever stands. */
function front(clip: ClipName, t: number): number {
  const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
  sampleTrack('root', clip, t - 0.1, a);
  sampleTrack('root', clip, t, b);
  return Math.hypot(b.x - a.x, b.z - a.z) / 0.1 > RUNNING ? Math.atan2(b.x - a.x, b.z - a.z) : 0;
}

/** Hands as that camera sees them, metres to the side of the middle of the head and above it. */
function hands(clip: ClipName, t: number): Record<Side, { x: number; y: number }> {
  const b = new PoseBuilder(), at = new Vector3(), head = new Vector3();
  b.reset();
  overlayReaction(b, { clip, t, origin: { x: 0, y: 0, z: 0 }, yaw: 0, blend: 1 });
  b.finish();
  const yaw = front(clip, t), across = { x: Math.cos(yaw), z: -Math.sin(yaw) };
  actor.applyPose(b.pose, 0);
  actor.object.updateMatrixWorld(true);
  actor.object.getObjectByName('head')!.getWorldPosition(head);
  const of = (side: Side): { x: number; y: number } => {
    actor.object.getObjectByName(`fingers1_${side}`)!.getWorldPosition(at);
    return { x: (at.x - head.x) * across.x + (at.z - head.z) * across.z, y: at.y - head.y - 0.12 };
  };
  return { L: of('L'), R: of('R') };
}

/** Half width of the head with its hair, seen from the front. */
const HEAD = 0.17;
/** The moments that carry each celebration, in clip seconds; `finger` is the only hand that may cross the face. */
const POSES: [ClipName, number[], Side | null][] = [
  ['celebrate_fistpump', [0.55, 0.97, 1.14, 1.45, 2.12, 2.4, 3.12, 3.54], null],
  ['celebrate_shush', [0.5, 0.72, 1, 1.4, 1.9], 'R'],
  ['celebrate_shush', [2.7, 3, 3.62], null],
  ['gk_celebrate', [0.45, 0.84, 1.1, 1.26, 1.8, 2.4], null],
  ['gk_celebrate', [Number(MARKERS.gk_celebrate.show) + 0.95, Number(MARKERS.gk_celebrate.show) + 1.2, Number(MARKERS.gk_celebrate.show) + 1.45, Number(MARKERS.gk_celebrate.show) + 2.1], null],
  ['celebrate_plane', [0.6, 1, 1.5, 2, 2.6, 3.1], null],
  ['celebrate_kneeslide', [1.4, 1.7, 2, 2.4, 2.8, 3.2, 3.66], null],
];

describe('celebrations in black', () => {
  it.each(POSES)('%s reads at %o: a hand far out and none on the face', (clip, times, finger) => {
    for (const t of times) {
      const h = hands(clip, t), where = `${clip} at ${t}: ${JSON.stringify(h)}`;
      expect(Math.max(Math.hypot(h.L.x, h.L.y), Math.hypot(h.R.x, h.R.y)), where).toBeGreaterThan(0.42);
      for (const side of ['L', 'R'] as const) if (side !== finger) expect(Math.abs(h[side].x) > HEAD || h[side].y < -0.2 || h[side].y > 0.25, where).toBe(true);
    }
  });

  it('thrusts the ball at the lens before the leap, and his face shows over it', () => {
    for (const t of [0.4, 0.5, 0.58]) {
      const h = hands('gk_celebrate', Number(MARKERS.gk_celebrate.show) + t);
      // The ball between the gloves reaches 0.13 m over their palms, and the chin is 0.12 m under the middle of the head.
      for (const side of ['L', 'R'] as const) expect(h[side].y, `${side} at ${t}`).toBeLessThan(-0.25);
    }
  });

  it('never strikes a pose with two equal sides while he pumps his fist', () => {
    for (const t of [0.55, 0.97, 1.14, 1.45, 2.12, 2.4, 3.12, 3.54]) {
      const { L, R } = hands('celebrate_fistpump', t);
      expect(Math.hypot(L.x + R.x, L.y - R.y), `at ${t}`).toBeGreaterThan(0.22);
    }
  });
});
