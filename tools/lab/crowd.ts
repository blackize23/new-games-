/**
 * Crowd lab: the real stadium, light and post pipeline with a free camera and scripted match events, without playing.
 * `/tools/lab/crowd.html?stadium=caldera&quality=high&home=volcan&away=…`. Driven by `crowd-capture.mjs` through `window.crowdLab`.
 */
import { PerspectiveCamera, Scene } from 'three';
import type { KickOutcome, MatchSetup, MatchStage, QualityTier, Side, StadiumId } from '../../src/core/contracts';
import { EventBus } from '../../src/core/EventBus';
import { Arena } from '../../src/engine/Arena';
import { QUALITY } from '../../src/engine/quality';
import { Renderer } from '../../src/engine/Renderer';
import type { FrameContext } from '../../src/engine/viewContracts';
import { createSnapshot } from '../../src/gameplay/snapshot';
import { createPostPipeline } from '../../src/shaders/post';
import { TEAMS } from '../../src/tournaments';

/** Cameras: position, target, fov. */
const CAMERAS: Readonly<Record<string, readonly number[]>> = {
  kicker: [0.5, 1.75, 17.5, 0, 1.7, 0, 40], front: [11, 3.9, -4.4, 11.4, 3.5, -10.6, 44], rows: [-14, 5.4, 1, -11, 4.4, -14, 34], faces: [8.4, 4, -7.4, 9.4, 3.5, -12, 38],
  /** Where the match is watched from while the rival shoots. */
  rival: [1, 3.3, -5, 0, 5, 60, 26],
  west: [-14, 5, 40, -42, 5, 26, 40], far: [0, 6, 60, 0, 8, 120, 40], keeper: [0, 2.6, -4.4, 0, 1.2, 12, 48], bowl: [26, 15, 62, -8, 3, 0, 52], switch: [-26, 4, 6, -40, 4, -2, 40],
};

/** What the capture script calls. */
interface CrowdLab {
  /** Advance the clock in small steps without drawing. */
  run(seconds: number): void;
  stage(stage: MatchStage, pressure: number, matchPoint?: boolean): void;
  outcome(kind: KickOutcome['kind']): void;
  shooter(side: Side): void;
  /** Draw a camera of the list or `x,y,z,tx,ty,tz,fov`. */
  shot(camera: string, width: number, height: number): string;
}
declare global { interface Window { crowdLab?: CrowdLab } }

const q = new URLSearchParams(location.search);
const tier = (q.get('quality') ?? 'high') as QualityTier, stadium = (q.get('stadium') ?? 'caldera') as StadiumId;
const canvas = document.createElement('canvas');
canvas.style.cssText = 'width:960px;height:540px';
document.body.append(canvas);
const renderer = new Renderer({ canvas, keepBuffer: true, onContextLost: () => undefined, onContextRestored: () => undefined }, QUALITY[tier]);
const bus = new EventBus();
const scene = new Scene();
const camera = new PerspectiveCamera(40, 16 / 9, 0.05, 260);
const arena = new Arena(stadium, QUALITY[tier], bus);
arena.install(scene, renderer.gl);
const club = (id: string | null, other: number) => TEAMS.find((t) => t.id === id) ?? TEAMS[other]!;
const home = club(q.get('home'), 0), away = club(q.get('away'), 5);
arena.setTeams(home, away);
const post = createPostPipeline(renderer.gl, QUALITY[tier]);
const snapshot = createSnapshot();
const frame: FrameContext = { dt: 0, realDt: 0, time: 0, snapshot, camera, pressure: 0.3 };
const setup: MatchSetup = { mode: 'tournament', home, away, humans: ['home'], difficulty: 'pro', stadium, firstShooter: 'home', seed: 1, stakes: Number(q.get('stakes') ?? 0.5) };
let side: Side = 'home';

const run = (seconds: number): void => {
  for (let left = seconds; left > 1e-6; left -= 1 / 30) {
    frame.dt = frame.realDt = Math.min(left, 1 / 30);
    frame.time += frame.dt;
    arena.update(frame);
  }
};
window.crowdLab = {
  run,
  shooter: (s) => { side = s; },
  stage: (stage, pressure, matchPoint = false) => {
    frame.pressure = pressure;
    if (stage === 'intro') bus.emit('match:start', setup);
    bus.emit('match:kickSetup', { index: 0, shooter: side, round: 1, matchPoint: matchPoint ? 'both' : null, pressure });
    bus.emit('match:stage', { stage, duration: 3 });
  },
  outcome: (kind) => bus.emit('kick:outcome', {
    kind, scored: kind === 'goal', at: { x: 0, y: 1 }, topCorner: false, hitPost: kind === 'post', touch: null, style: 'placed', timing: 'good', speedKmh: 90,
  }),
  shot: (name, width, height) => {
    const c = CAMERAS[name] ?? name.split(',').map(Number);
    canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
    if (renderer.resize(width, height)) post.setSize(renderer.width, renderer.height, renderer.sceneWidth, renderer.sceneHeight);
    camera.position.set(c[0]!, c[1]!, c[2]!);
    camera.lookAt(c[3]!, c[4]!, c[5]!);
    camera.fov = c[6]!;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    frame.dt = 0; frame.realDt = 0;
    arena.update(frame);
    renderer.beginFrame();
    post.render(scene, camera, 1 / 60);
    const { calls, triangles } = renderer.gl.info.render;
    return `${calls} draws ${triangles} tris`;
  },
};
