/**
 * Stadium lab: the venues from the real cameras under a temporary floodlit rig.
 *   npx vite --port 5184   →  /tools/lab/stadium.html?stadium=caldera&shot=kicker&crowd=1&players=1&rig=lab|engine
 * `window.lab.shot(name, w, h)` renders one named camera, `window.lab.info()` reports budgets.
 */
import '@fontsource/kanit/800-italic.css';
import '@fontsource/kanit/900-italic.css';
import '@fontsource/kanit/800.css';
import '@fontsource/kanit/900.css';
import '@fontsource/barlow-condensed/700.css';
import * as THREE from 'three';
import { EventBus } from '../../src/core/EventBus';
import type { QualityTier, StadiumId } from '../../src/core/contracts';
import { createCrowd } from '../../src/crowd';
import { BallView } from '../../src/engine/BallView';
import { QUALITY } from '../../src/engine/quality';
import type { FrameContext } from '../../src/engine/viewContracts';
import { createSnapshot } from '../../src/gameplay/snapshot';
import { createLightRig } from '../../src/lighting';
import { createPostPipeline } from '../../src/shaders/post';
import { createNetView, createStadium } from '../../src/stadium';
import { TEAMS } from '../../src/tournaments';

type Shot = { p: THREE.Vector3Tuple; t: THREE.Vector3Tuple; fov: number; w?: number; h?: number };
const SHOTS: Record<string, Shot> = {
  kicker: { p: [0, 1.7, 16.5], t: [0, 1.2, 0], fov: 45 },
  game: { p: [-0.85, 2.25, 21], t: [0, -0.1, 0], fov: 19.5 },
  keeper: { p: [0, 2.6, -5.5], t: [0, 1, 11], fov: 50 },
  wide: { p: [18, 9, 26], t: [0, 1, 2], fov: 46 },
  low: { p: [0.6, 0.25, 12.2], t: [0, 0.9, 0], fov: 46 },
  orbit: { p: [3.2, 0.55, 15.7], t: [-0.4, 1.25, 4], fov: 40 },
  orbit2: { p: [-1.9, 0.55, 15.9], t: [-0.4, 1.25, 4], fov: 40 },
  splash: { p: [0, 7, 34], t: [0, 5, 0], fov: 45 },
  intro: { p: [20, 11, 36], t: [0, 2, 2], fov: 46 },
  behind: { p: [1.2, 1.5, -4.3], t: [1.9, 1.05, 6], fov: 58 },
  side: { p: [7.6, 1.7, 5.5], t: [0, 1.05, 5], fov: 44 },
  goal: { p: [4.2, 1.7, 5.5], t: [1.6, 1.2, -0.6], fov: 36 },
  post: { p: [2.4, 0.7, 1.9], t: [3.7, 0.7, -0.4], fov: 34 },
  corner: { p: [2.6, 1.9, 1.6], t: [3.7, 2.3, -0.3], fov: 34 },
  spot: { p: [0.5, 0.6, 12.4], t: [0, 0.05, 11], fov: 36 },
  boards: { p: [6, 1.4, -1], t: [9, 0.8, -7.5], fov: 40 },
  stand: { p: [6, 4, -2], t: [10, 5.5, -16], fov: 50 },
  tunnel: { p: [-20, 2.2, 46], t: [-39, 2, 52.5], fov: 40 },
  east: { p: [-12, 5, 40], t: [39, 6, 52], fov: 46 },
  west: { p: [14, 5, 30], t: [-39, 6, 48], fov: 46 },
  far: { p: [0, 5, 60], t: [0, 9, 114], fov: 50 },
  top: { p: [0.01, 90, 40], t: [0, 0, 40], fov: 60 },
  air: { p: [70, 60, 110], t: [0, 0, 30], fov: 50 },
  phone: { p: [-0.85, 2.25, 21], t: [0, -0.1, 0], fov: 48, w: 390, h: 844 },
  phoneKeeper: { p: [0, 3.9, -9.4], t: [0, 0.75, 9], fov: 89, w: 390, h: 844 },
};

declare global { interface Window { lab: { ready: Promise<void>; shots: string[]; shot(n: string, w?: number, h?: number, time?: number): void; info(): unknown; net(on: boolean): void; strike(x: number, y: number, z: number, seconds: number): void; bus: EventBus } } }

const q = new URLSearchParams(location.search);
const id = (q.get('stadium') ?? 'caldera') as StadiumId;
const quality = QUALITY[(q.get('quality') ?? 'high') as QualityTier];
const gl = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
gl.shadowMap.enabled = true;
gl.shadowMap.type = THREE.PCFShadowMap;
gl.info.autoReset = false;
document.body.append(gl.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.08, 260);
const bus = new EventBus();
const t0 = performance.now();
const stadium = createStadium(id, quality, bus);
const net = createNetView(quality);
const built = performance.now() - t0;
scene.add(stadium.object, net.object);
const [home, away] = [TEAMS[0]!, TEAMS[4]!];
const setup = { mode: 'quick' as const, home, away, humans: ['home' as const], difficulty: 'pro' as const, stadium: id, firstShooter: 'home' as const, seed: 1, stakes: 0.4 };
bus.emit('match:start', setup);
stadium.setScoreboard({
  setup, score: { home: 2, away: 1, marks: { home: ['goal', 'miss', 'goal', null, null], away: ['miss', 'goal', null, null, null] }, suddenDeath: false, winner: null },
  kick: { index: 4, shooter: 'home', round: 3, matchPoint: null, pressure: 0.4 }, headline: q.get('headline'),
});

/** Temporary rig: warm-white key from the kicker's left, cold rim from behind the goal, low fills, floodlit environment. */
function labRig(): void {
  const key = new THREE.DirectionalLight('#fff6e8', 3);
  key.position.set(-14, 22, 20);
  key.target.position.set(0, 0, 5);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 12, bottom: -12, near: 4, far: 60 });
  const rimL = new THREE.DirectionalLight('#a9cdff', 1.5), rimR = new THREE.DirectionalLight('#8fb8ff', 0.9);
  rimL.position.set(16, 18, -20);
  rimR.position.set(-18, 20, -18);
  scene.add(key, key.target, rimL, rimR, new THREE.HemisphereLight('#8fabd0', '#173d22', 0.55));
  const sky = new THREE.Mesh(new THREE.SphereGeometry(240, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 d; void main() { float h = max(d.y, 0.0);
      vec3 c = mix(vec3(0.045, 0.028, 0.026), vec3(0.008, 0.014, 0.03), smoothstep(0.0, 0.42, h)); gl_FragColor = vec4(c, 1.0); }`,
  }));
  sky.renderOrder = -10;
  scene.add(sky);
  scene.fog = new THREE.FogExp2('#0d1118', 0.0055);
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 12), new THREE.MeshBasicMaterial({ color: '#0b121b', side: THREE.BackSide })));
  const floor = new THREE.Mesh(new THREE.BoxGeometry(90, 0.1, 90), new THREE.MeshBasicMaterial({ color: '#0e4a22' }));
  floor.position.y = -3;
  room.add(floor);
  for (const [x, z] of [[-24, -22], [24, -22], [-24, 26], [24, 26]] as const) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(20, 21, 23), side: THREE.DoubleSide }));
    lamp.position.set(x, 18, z);
    lamp.lookAt(0, 0, 0);
    room.add(lamp);
  }
  const pmrem = new THREE.PMREMGenerator(gl);
  scene.environment = pmrem.fromScene(room, 0.03).texture;
  scene.environmentIntensity = 0.45;
}
const engineRig = q.get('rig') === 'engine' ? createLightRig(stadium, quality) : null;
if (engineRig) { scene.add(engineRig.object); engineRig.apply(scene, gl); } else labRig();

if (q.get('crowd') !== '0') {
  const crowd = createCrowd(stadium.seats, quality, bus);
  crowd.setTeams(home.colors, away.colors);
  scene.add(crowd.object);
}
const post = createPostPipeline(gl, quality);
const ball = new BallView();
scene.add(ball.object);
/** Stand-in for the keeper: enough to judge whether the net hides him. */
if (q.get('players') !== '0') {
  const kit = new THREE.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.8 }), skin = new THREE.MeshStandardMaterial({ color: '#b9825a', roughness: 0.6 });
  const part = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, r = 0): void => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.z = r; o.castShadow = true; scene.add(o); };
  part(new THREE.CapsuleGeometry(0.21, 0.42, 4, 12), kit, 0, 1.16, 0.12);
  part(new THREE.SphereGeometry(0.15, 16, 12), skin, 0, 1.72, 0.16);
  for (const s of [-1, 1]) { part(new THREE.CapsuleGeometry(0.085, 0.62, 4, 8), kit, s * 0.18, 0.5, 0.1, s * 0.12); part(new THREE.CapsuleGeometry(0.07, 0.5, 4, 8), kit, s * 0.48, 1.18, 0.2, s * 0.9); }
}

const snapshot = createSnapshot();
const frame: FrameContext = { dt: 0, realDt: 0, time: Number(q.get('t') ?? 3), snapshot, camera, pressure: 0 };
let used: unknown = null;
const lab = {
  bus,
  shots: Object.keys(SHOTS),
  net(on: boolean): void { net.object.visible = on; },
  /** Fly the ball into the net at 24 m/s towards a point, then let the cloth move for `seconds`. */
  strike(x: number, y: number, z: number, seconds: number): void {
    const { pos, vel } = snapshot.ball;
    const from = { x: x * 0.8, y: y * 0.9, z: 2 };
    const d = { x: x - from.x, y: y - from.y, z: z - from.z };
    const travel = Math.hypot(d.x, d.y, d.z) / 24;
    const step = 1 / 120;
    for (let t = 0; t < travel + seconds; t += step) {
      const k = Math.min(1, t / travel);
      pos.x = from.x + d.x * k; pos.y = from.y + d.y * k; pos.z = from.z + d.z * k;
      vel.x = k < 1 ? d.x / travel : 0; vel.y = k < 1 ? d.y / travel : 0; vel.z = k < 1 ? d.z / travel : 0;
      net.update({ ...frame, dt: step, realDt: step });
    }
  },
  shot(name: string, w = 960, h = 540, time?: number): void {
    const s = SHOTS[name]!;
    const [cw, ch] = [s.w ?? w, s.h ?? h];
    gl.setPixelRatio(1);
    gl.setSize(cw, ch);
    post.setSize(cw, ch);
    camera.position.set(...s.p);
    camera.fov = s.fov;
    camera.aspect = cw / ch;
    camera.lookAt(...s.t);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (time !== undefined) frame.time = time;
    engineRig?.update({ ...frame, realDt: 3 });
    stadium.update(frame);
    net.update(frame);
    ball.update(frame);
    gl.info.reset();
    post.render(scene, camera, 0);
    used = { calls: gl.info.render.calls, triangles: gl.info.render.triangles };
  },
  power(level: number): void { stadium.setPower(level); },
  /** Let time pass for the boards without drawing. */
  tick(seconds: number): void { for (let t = 0; t < seconds; t += 1 / 60) stadium.update({ ...frame, dt: 1 / 60, realDt: 1 / 60 }); },
  /** Build, draw and dispose every ground; the GPU counters must come back to where they were. */
  recycle(): unknown {
    const count = (): number[] => [gl.info.memory.geometries, gl.info.memory.textures];
    const before = count(), steps: Record<string, number[]> = {};
    for (const other of ['caldera', 'harbor', 'rooftop', 'caldera'] as const) {
      const s = createStadium(other, quality, bus), n = createNetView(quality);
      s.setScoreboard({ setup: null, score: null, kick: null, headline: null });
      scene.add(s.object, n.object);
      gl.render(scene, camera);
      steps[other] = count();
      scene.remove(s.object, n.object);
      s.dispose();
      n.dispose();
    }
    return { before, steps, after: count() };
  },
  info: (): unknown => {
    const parts: Record<string, number> = {};
    stadium.object.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const g = o.geometry as THREE.BufferGeometry;
      const n = (g.index ? g.index.count : g.attributes.position!.count) / 3;
      parts[o.name] = Math.round(n * (g instanceof THREE.InstancedBufferGeometry ? g.instanceCount : 1));
    });
    return { last: used, seats: stadium.seats.count, built: Math.round(built), parts, total: Object.values(parts).reduce((a, b) => a + b, 0), draws: Object.keys(parts).length, textures: gl.info.memory.textures };
  },
  ready: document.fonts.ready.then(() => new Promise<void>((r) => setTimeout(r, 300))),
};
window.lab = lab;
if (q.get('shot')) void lab.ready.then(() => lab.shot(q.get('shot')!, innerWidth, innerHeight));
