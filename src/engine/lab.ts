/**
 * Asset lab: any part of the game, any clip, any camera, without playing.
 * `/lab.html?view=stadium|goal|character|crowd|ball|trophy&clip=k_idle&t=0.4&cam=x,y,z,tx,ty,tz&fov=40&team=caldera&role=kicker|keeper
 *   &player=0&stadium=caldera&quality=high&play=1&skin=F4C430,2B1D06,FFF4C8`. Add `ui=0` to hide the caption. `window.__LAB.draw()` redraws on demand.
 */
import type { Vector3 } from 'three';
import { PerspectiveCamera, Scene } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { KeeperAnimator, KickerAnimator, type PoseExtras } from '../animations';
import { loadCharacterFactory } from '../characters';
import type { CharacterLook, ClipName, QualityTier, StadiumId } from '../core/contracts';
import { EventBus } from '../core/EventBus';
import { createSnapshot } from '../gameplay/snapshot';
import { createPostPipeline } from '../shaders/post';
import { getTeam, TEAMS } from '../tournaments';
import { Arena } from './Arena';
import { BallView } from './BallView';
import { QUALITY } from './quality';
import { Renderer } from './Renderer';
import { TrophyView } from './TrophyView';
import type { CharacterActor, FrameContext } from './viewContracts';

type View = 'stadium' | 'goal' | 'character' | 'crowd' | 'ball' | 'trophy';
/** Default camera of each view: position and target. */
const CAMERAS: Record<View, readonly number[]> = {
  stadium: [18, 9, 26, 0, 1, 2], goal: [4.2, 1.7, 6.5, 0, 1, -0.6], character: [1.1, 1.5, 17.4, 0, 1, 13], crowd: [2, 3.2, -4.5, 0, 3.4, -11],
  ball: [0.35, 0.42, 11.75, 0, 0.13, 11], trophy: [0.9, 1.7, 9.4, 0, 1.3, 7.5],
};

declare global { interface Window { __LAB?: { ready: Promise<void>; draw(dt?: number): void } } }

async function main(): Promise<void> {
  const q = new URLSearchParams(location.search);
  const view = (q.get('view') ?? 'character') as View;
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const tier = (q.get('quality') ?? 'high') as QualityTier;
  const quality = QUALITY[tier];
  const renderer = new Renderer({ canvas, keepBuffer: true, onContextLost: () => undefined, onContextRestored: () => undefined }, quality);
  const bus = new EventBus();
  const scene = new Scene();
  const camera = new PerspectiveCamera(Number(q.get('fov') ?? 36), 1, 0.05, 260);
  const cam = q.get('cam')?.split(',').map(Number) ?? CAMERAS[view];
  const at = (i: number): number => cam[i] ?? 0;
  camera.position.set(at(0), at(1), at(2));
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(at(3), at(4), at(5));

  const arena = new Arena((q.get('stadium') ?? 'caldera') as StadiumId, quality, bus);
  arena.install(scene, renderer.gl);
  const team = getTeam(q.get('team') ?? TEAMS[0]!.id);
  arena.setTeams(team, TEAMS[(TEAMS.indexOf(team) + 1) % TEAMS.length]!);
  const post = createPostPipeline(renderer.gl, quality);
  const ball = new BallView();
  ball.setSkin(q.get('skin')?.split(',').map((c) => `#${c}`).join(',') ?? '');
  const trophy = new TrophyView();
  if (view === 'trophy') trophy.display({ x: 0, z: 7.5 });
  scene.add(ball.object, trophy.object);

  const clip = (q.get('clip') ?? 'portrait_idle') as ClipName;
  const extras: PoseExtras = { nerves: Number(q.get('nerves') ?? 0), time: 0, reaction: null };
  const snapshot = createSnapshot();
  let actor: CharacterActor | null = null;
  let pose: ((time: number) => void) | null = null;
  if (view === 'character') {
    const factory = await loadCharacterFactory(import.meta.env.BASE_URL, true);
    const keeper = q.get('role') === 'keeper';
    const look: CharacterLook = keeper ? team.players.keeper : team.players.kickers[Number(q.get('player') ?? 0)] ?? team.players.kickers[0]!;
    actor = factory.create(look, quality);
    actor.setFine(true);
    scene.add(actor.object);
    const animator = keeper ? new KeeperAnimator(factory.markers) : new KickerAnimator(factory.markers);
    const origin = { x: 0, y: 0, z: 13 };
    const { duration, loop } = factory.markers[clip];
    pose = (time) => {
      extras.time = time;
      extras.reaction = { clip, t: loop ? time % duration : Math.min(time, duration), origin, yaw: Number(q.get('yaw') ?? 0), blend: 1 };
      actor!.applyPose(animator.pose(snapshot, extras), time);
    };
  }

  const frame: FrameContext = { dt: 0, realDt: 0, time: Number(q.get('t') ?? 0), snapshot, camera, pressure: Number(q.get('pressure') ?? 0) };
  const info = document.getElementById('info')!;
  const draw = (dt = 0): void => {
    if (renderer.resize(canvas.clientWidth, canvas.clientHeight)) post.setSize(renderer.width, renderer.height, renderer.sceneWidth, renderer.sceneHeight);
    camera.aspect = renderer.aspect;
    camera.updateProjectionMatrix();
    controls.update();
    frame.dt = dt; frame.realDt = dt; frame.time += dt;
    pose?.(frame.time);
    arena.update(frame);
    ball.update(frame);
    trophy.update(dt);
    camera.updateMatrixWorld();
    renderer.beginFrame();
    post.render(scene, camera, dt);
    if (q.get('ui') === '0') return;
    const { render } = renderer.gl.info;
    const p = camera.position, g = controls.target;
    info.textContent = `${view} ${view === 'character' ? `${clip} t=${frame.time.toFixed(2)}` : arena.id}  ${render.calls} draws  ${(render.triangles / 1000).toFixed(0)}k tris\n`
      + `cam=${[p, g].flatMap((v: Vector3) => [v.x, v.y, v.z]).map((v) => v.toFixed(2)).join(',')}`;
  };
  // Let the light rig reach its mood before the first picture.
  frame.realDt = 3;
  arena.lights.update(frame);
  draw();
  window.__LAB = { ready: Promise.resolve(), draw };
  let last = performance.now();
  const play = q.get('play') === '1';
  renderer.gl.setAnimationLoop((now: number) => { draw(play ? Math.min(0.1, (now - last) / 1000) : 0); last = now; });
}

main().catch((e: unknown) => { console.error(e); document.getElementById('info')!.textContent = String(e); });
