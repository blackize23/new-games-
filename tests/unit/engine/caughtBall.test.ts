import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Quaternion, Vector3, type Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ballInGlove } from '../../../src/animations';
import { FootballerActor } from '../../../src/characters/actor';
import { CharacterAssets } from '../../../src/characters/assets';
import { BALL, SPOT } from '../../../src/core/constants';
import type { KickSetup, KickSnapshot, MatchSetup, MatchStage } from '../../../src/core/contracts';
import { Actors, KEEPER_STATURE } from '../../../src/engine/Actors';
import { BallView } from '../../../src/engine/BallView';
import { QUALITY } from '../../../src/engine/quality';
import type { CharacterFactory, FrameContext } from '../../../src/engine/viewContracts';
import { getTeam } from '../../../src/tournaments';
import { createSnapshot } from '../../../src/gameplay/snapshot';
import { MARKERS, playKick, type Script } from '../animations/helpers';

// The real skeleton, the real clips and the real arm IK; only the skin needs a browser.
vi.mock('../../../src/characters/look', async () => {
  const { Group } = await import('three');
  const nothing = (): undefined => undefined;
  return { CharacterBody: class { constructor() { return new Proxy({ group: new Group() }, { get: (t, k) => (k in t ? t[k as 'group'] : nothing) }); } } };
});

let factory: CharacterFactory;
const load = (name: string): Promise<GLTF> => {
  const f = readFileSync(new URL(`../../../public/models/${name}`, import.meta.url));
  return new GLTFLoader().parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.length) as ArrayBuffer, '');
};
beforeAll(async () => {
  const [body, clips] = await Promise.all([load('footballer.glb'), load('clips.glb')]);
  const markers = MARKERS as CharacterFactory['markers'];
  const assets = new CharacterAssets(body.scene, clips.animations, markers);
  factory = { markers, create: (look, quality) => new FootballerActor(assets, look, quality, () => undefined), dispose: () => undefined };
});

/** How far a glove may sit from the leather, and how far the ball may travel in one frame (metres), which is in proportion to the body that is drawn. */
const TOUCHING = 0.01, SMOOTH = 0.14 * KEEPER_STATURE;
const DT = 1 / 60;
const CATCHES: [string, Script][] = [
  ['low to his left', { aim: { x: 1.6, y: 0.3 }, diveTo: { x: 1.6, y: 0.3 }, releaseAt: 0.3 }],
  ['to his right', { aim: { x: -1.75, y: 0.6 }, diveTo: { x: -1.75, y: 0.6 }, releaseAt: 0.5 }],
  ['central', { aim: { x: 0, y: 1 }, diveTo: { x: 0, y: 1 }, releaseAt: 0.4 }],
  ['over his head', { aim: { x: 0.1, y: 1.9 }, diveTo: { x: 0.1, y: 1.9 }, releaseAt: 0.75 }],
];

const setup: MatchSetup = {
  mode: 'quick', home: getTeam('caldera'), away: getTeam('kites'), humans: ['home'], difficulty: 'pro', stadium: 'caldera', firstShooter: 'home', seed: 1, stakes: 0.2,
};

/** Plays the kick and everything that follows it, and visits every picture. */
function perform(script: Script, height: number, decisive: boolean, visit: (v: { stage: MatchStage; t: number; actors: Actors; ball: BallView; snapshot: KickSnapshot }) => void): void {
  const actors = new Actors(factory, QUALITY.low), ball = new BallView();
  const away = { ...setup.away, players: { ...setup.away.players, keeper: { ...setup.away.players.keeper, height } } };
  actors.setMatch({ ...setup, away });
  actors.setKick({ index: 0, round: 1, shooter: 'home' } as KickSetup);
  let time = 0, since = -1, caught = false;
  const draw = (stage: MatchStage, snapshot: KickSnapshot, t: number): void => {
    time += DT;
    const frame = { dt: DT, realDt: DT, time, snapshot, pressure: 0.5, camera: new PerspectiveCamera() } as unknown as FrameContext;
    actors.setState({ stage, stageTime: t, stageDuration: 4, snapshot, keeperVisible: true });
    actors.update(frame);
    ball.grip = actors.ballGrip;
    ball.update(frame);
    visit({ stage, t, actors, ball, snapshot });
  };
  let last: KickSnapshot | null = null, n = 0;
  playKick(script, (s) => {
    if (!s.outcome || n++ % 2) return;
    if (since < 0) { since = 0; caught = s.outcome.touch === 'catch'; actors.react(structuredClone(s), 0.6, decisive, 3); }
    if (since < 2.2) draw('reaction', s, since += DT);
    last = s;
  }, 6);
  expect(caught, 'the script must end in a catch').toBe(true);
  for (let t = 0; t < 0.5; t += DT) draw('replay', last!, t);
  for (let t = 0; t < (decisive ? 4 : 0.7); t += DT) draw(decisive ? 'final' : 'between', last!, t);
  actors.setKick({ index: 1, round: 1, shooter: 'away' } as KickSetup);
  draw('walkup', { ...last!, ball: { ...last!.ball, held: false, pos: { x: 0, y: BALL.radius, z: 11 } }, outcome: null }, 0);
}

describe('a caught ball', () => {
  it.each(CATCHES.flatMap(([name, script]) => [0.94, 1, 1.07].flatMap((height) => [false, true].map((decisive) => ({ name, height, decisive, script })))))(
    'stays in the gloves until the next kick: $name, height $height, wins the match: $decisive', ({ script, height, decisive }) => {
      const before = new Vector3(), hand = new Vector3();
      let stage = '', gripped = 0, highest = 0, carried = false;
      perform(script, height, decisive, (v) => {
        const at = v.ball.position, { pos } = v.snapshot.ball, where = `${v.stage} ${v.t.toFixed(2)}`;
        expect(at.y, where).toBeGreaterThan(BALL.radius - 0.02);
        if (carried && v.stage === stage) expect(at.distanceTo(before), where).toBeLessThan(SMOOTH);
        if (v.stage === 'replay' || v.stage === 'walkup') {
          expect(v.actors.ballGrip, where).toBeNull();
          expect(Math.hypot(at.x - pos.x, at.y - pos.y, at.z - pos.z), where).toBe(0);
        }
        const g = v.actors.ballGrip;
        if (g) {
          gripped++;
          highest = Math.max(highest, at.y);
          const keeper = v.actors.object.children.find((o) => o.visible && o.name.endsWith(setup.away.players.keeper.name))!;
          const [l, r] = (['L', 'R'] as const).map((s) => ballInGlove(keeper.getObjectByName(`hand_${s}`)!.matrixWorld.elements, s, hand.set(0, 0, 0)) && hand.distanceTo(at));
          expect(Math.min(l!, r!), `nearest glove, ${where}`).toBeLessThan(TOUCHING);
          if (decisive) expect(Math.max(l!, r!), `both gloves, ${where}`).toBeLessThan(TOUCHING);
        } else if (v.stage === 'final') expect.unreachable(`empty hands in the ${where}`);
        before.copy(at);
        carried = v.snapshot.ball.held;
        stage = v.stage;
      });
      expect(gripped).toBeGreaterThan(60);
      if (decisive) expect(highest).toBeGreaterThan(1.75 * height * KEEPER_STATURE);
    });
});

describe('BallView', () => {
  it('draws the ball and its shadow in the hands, and forgets them the moment they let go', () => {
    const ball = new BallView(), frame = { snapshot: null } as unknown as FrameContext;
    ball.grip = { position: new Vector3(1, 2, 3), turn: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 1), weight: 1 };
    ball.update(frame);
    const shadow = ball.object.children.find((o: Object3D) => o.name !== 'ball')!;
    expect(ball.position.toArray()).toEqual([1, 2, 3]);
    expect([shadow.position.x, shadow.position.z]).toEqual([1, 3]);
    ball.grip = null;
    ball.update(frame);
    expect(ball.position.toArray()).toEqual([0, BALL.radius, 11]);
    expect([shadow.position.x, shadow.position.z]).toEqual([0, 11]);
  });

  it('is drawn larger on the spot for the pictures that ask for it, and as it is where the goalkeeper plays it', () => {
    const view = new BallView(), at = (z: number, k: number): Object3D => {
      const snapshot = createSnapshot();
      Object.assign(snapshot.ball.pos, { x: 0.5, y: BALL.radius, z });
      view.update({ snapshot } as unknown as FrameContext);
      view.enlarge(k);
      return view.object.getObjectByName('ball')!;
    };
    const spot = at(SPOT.z, 1.5);
    expect(spot.scale.x).toBeCloseTo(1.5);
    expect(spot.position.y, 'rests on the grass').toBeCloseTo(BALL.radius * 1.5);
    for (const z of [0, -1.2]) {
      const ball = at(z, 1.5);
      expect(ball.scale.x).toBe(1);
      expect(ball.position.toArray()).toEqual([0.5, BALL.radius, z]);
    }
    expect(at(SPOT.z, 1).scale.x).toBe(1);
  });
});
