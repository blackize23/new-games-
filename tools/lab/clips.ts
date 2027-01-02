/**
 * Animation lab: plays scripted penalties through the real KickSim, the animators and the shipped character.
 *   npx vite --config tools/lab/clips.vite.config.mjs   →  http://localhost:5183/tools/lab/clips.html?play=power
 * `?play=NAME` loops a scenario in real time (`&cam=side|kicker|keeper|goal`), `window.lab.sheet(NAME)` draws a contact sheet and
 * `window.lab.measure(NAME)` reports how far the visible gloves and boot are from the simulation.
 */
import * as THREE from 'three';
import { KeeperAnimator, KickerAnimator, ReactionDirector, type PoseExtras } from '../../src/animations';
import { loadCharacterFactory } from '../../src/characters';
import { GOAL, SIM_DT } from '../../src/core/constants';
import type { CharacterLook, Foot, KickSnapshot, KitSpec, QualitySettings, ShotStyle, Vec2 } from '../../src/core/contracts';
import type { CharacterActor } from '../../src/engine/viewContracts';
import { KickSim } from '../../src/gameplay/KickSim';
import { TUNING } from '../../src/gameplay/tuning';

type CamName = 'front' | 'side' | 'kicker' | 'keeper' | 'goal' | 'close';
/** One scripted penalty. `dive` is given to the keeper `diveAt` seconds after the strike. */
interface Scenario {
  foot?: Foot; aim: Vec2; release?: number; panenka?: boolean; feint?: number; dive?: Vec2; diveAt?: number; shuffle?: number; seed?: number;
  importance?: number; walkup?: boolean;
  /** Contact sheet: cameras, first and last instant in seconds from the strike, number of frames. */
  shots: readonly (readonly [CamName, number, number, number])[];
}
interface Frame { t: number; snap: KickSnapshot; reaction: number; walk: number }

const KICKER_KIT: KitSpec = { pattern: 'sash', primary: '#c8202f', secondary: '#f6f1e6', accent: '#ffb21e', shorts: '#16181d', socks: '#c8202f', number: '#f6f1e6' };
const KEEPER_KIT: KitSpec = { pattern: 'gradient', primary: '#22b8a6', secondary: '#0d3d46', accent: '#ffe14a', shorts: '#0d3d46', socks: '#22b8a6', number: '#0d2a30' };
const base = { hairColor: '#4a2a17', facialHair: 'none', face: 0, build: 'athletic', height: 1, accessories: [] } as const;
const look = (foot: Foot): CharacterLook => ({ ...base, accessories: [], name: 'Varela', number: 10, role: 'kicker', foot, skin: 2, hair: 'quiff', kit: KICKER_KIT, boots: '#f4f6f8', gloves: '#f2542d' });
const KEEPER: CharacterLook = { ...base, accessories: [], name: 'Okoro', number: 1, role: 'keeper', foot: 'R', skin: 4, hair: 'buzz', face: 2, kit: KEEPER_KIT, boots: '#f4f6f8', gloves: '#beff00' };
const QUALITY: QualitySettings = {
  tier: 'high', pixelRatioMax: 1, outputRatioMax: 1, minScale: 1, shadowMapSize: 2048, msaa: 4, bloom: false, dof: false, temporal: false, occlusion: 0, reflections: 0, motionBlur: 0, environmentSize: 64, grassBlades: 0,
  netDetail: 1, particles: 0,
};

const flight = [['goal', -0.05, 1.7, 12], ['kicker', 0, 0.9, 6]] as const;
/** Scenarios: every kind of kick, every kind of save, both feet, both sides. */
const SCENARIOS: Record<string, Scenario> = {
  power: { aim: { x: 2.9, y: 1.9 }, release: 0.98, dive: { x: 2.6, y: 1.7 }, diveAt: 0.05, shots: [['side', -0.3, 0.9, 12], ['close', -0.12, 0.3, 6]] },
  placed: { aim: { x: -2.8, y: 0.5 }, dive: { x: -2.7, y: 0.5 }, diveAt: 0.02, shots: [['side', -0.3, 0.9, 12], ['close', -0.12, 0.3, 6]] },
  panenka: { aim: { x: 0, y: 1.6 }, panenka: true, dive: { x: 2.8, y: 1 }, diveAt: 0, shots: [['side', -0.3, 0.9, 12], ['kicker', 0.1, 4.2, 12]] },
  left: { foot: 'L', aim: { x: 2.7, y: 0.6 }, dive: { x: 2.6, y: 0.6 }, diveAt: 0.05, shots: [['side', -1.3, 0.6, 12], ['kicker', -0.3, 0.6, 6]] },
  runup: { aim: { x: 2, y: 1 }, shots: [['side', -1.4, 0.0, 12], ['kicker', -1.4, 0, 6]] },
  stutter: { aim: { x: 2, y: 1 }, feint: 0.52, shots: [['side', -1.35, 0.1, 18]] },
  walkup: { aim: { x: 2, y: 1 }, walkup: true, shots: [['side', -3.4, -1.3, 12]] },
  highL: { aim: { x: 2.9, y: 2 }, dive: { x: 2.9, y: 2 }, diveAt: 0.02, shots: flight },
  midR: { aim: { x: -2.9, y: 1.1 }, dive: { x: -2.8, y: 1.1 }, diveAt: 0.02, shots: flight },
  lowL: { aim: { x: 2.8, y: 0.3 }, dive: { x: 2.8, y: 0.3 }, diveAt: 0.02, shots: flight },
  shortR: { aim: { x: -1.5, y: 1.1 }, dive: { x: -1.5, y: 1 }, diveAt: 0.05, shots: flight },
  central: { aim: { x: 0.1, y: 1.1 }, dive: { x: 0.1, y: 1.1 }, diveAt: 0.05, shots: flight },
  jump: { aim: { x: 0.2, y: 2.2 }, dive: { x: 0.2, y: 2.3 }, diveAt: 0.05, shots: flight },
  shuffle: { aim: { x: -2.8, y: 1.1 }, shuffle: 1, dive: { x: 2.4, y: 1.4 }, diveAt: 0.02, shots: [['goal', -1.7, 0.5, 18]] },
  goalBig: { aim: { x: -2.9, y: 1.8 }, dive: { x: 2.8, y: 1 }, diveAt: 0, importance: 0.9, shots: [['kicker', 1.4, 4.8, 12], ['keeper', 1.2, 4.8, 12]] },
  goalPlane: { aim: { x: 2.9, y: 1.8 }, dive: { x: -2.8, y: 1 }, diveAt: 0, importance: 0.9, seed: 5, shots: [['front', 0.7, 5.2, 18]] },
  goalSmall: { aim: { x: -2.9, y: 0.4 }, dive: { x: 2.8, y: 0.4 }, diveAt: 0, importance: 0.2, seed: 3, shots: [['kicker', 1.2, 4.2, 12]] },
  missBig: { aim: { x: 2.7, y: 1 }, dive: { x: 2.6, y: 1 }, diveAt: 0.02, importance: 0.9, shots: [['kicker', 1.2, 4.4, 12], ['keeper', 1.2, 4.6, 12]] },
  missSmall: { aim: { x: 2.7, y: 1 }, dive: { x: 2.6, y: 1 }, diveAt: 0.02, importance: 0.2, seed: 4, shots: [['kicker', 1.2, 4.4, 12]] },
};

/** Simulate a scenario at the real step and keep a deep copy of every snapshot at 60 fps. */
function simulate(s: Scenario): { frames: Frame[]; strike: number; outcome: Frame | null; style: ShotStyle | null } {
  const sim = new KickSim({
    foot: s.foot ?? 'R', shooter: { power: 78, accuracy: 95, curve: 60, composure: 85 }, keeper: { reflexes: 90, reach: 88, reading: 60, composure: 70 },
    seed: s.seed ?? 7, humanShooter: false, humanKeeper: false, difficulty: 'legend', pressure: 0.4,
  });
  const frames: Frame[] = [];
  const lead = s.walkup ? TUNING.flow.walkup : 0;
  for (let t = 0; t < lead; t += 1 / 60) frames.push({ t, snap: structuredClone(sim.snapshot), reaction: -1, walk: t });
  let strike = -1, outcome: Frame | null = null, dived = false;
  sim.aim(s.aim);
  for (let i = 0; i * SIM_DT < 6.5; i++) {
    const t = i * SIM_DT;
    if (t > 0.6) sim.startRun();
    sim.shuffle(s.shuffle && t > 0.2 && t < 1.2 ? s.shuffle * (t < 0.7 ? 1 : -1) : 0);
    const k = sim.snapshot.kicker;
    if (s.feint !== undefined && k.phase === 'runup' && k.run01 >= s.feint) sim.feint();
    if (k.phase === 'runup' && k.run01 >= (s.release ?? 0.78)) sim.release({ panenka: s.panenka ?? false });
    if (strike < 0 && sim.sinceStrike >= 0) strike = t + lead;
    if (s.dive && !dived && sim.sinceStrike >= (s.diveAt ?? 0)) { sim.dive(s.dive); dived = true; }
    sim.step(SIM_DT);
    if (i % 2) continue;
    const frame: Frame = { t: t + lead, snap: structuredClone(sim.snapshot), reaction: outcome ? t + lead - outcome.t : -1, walk: -1 };
    if (!outcome && sim.snapshot.phase === 'settled') { outcome = frame; frame.reaction = 0; }
    frames.push(frame);
  }
  return { frames, strike, outcome, style: sim.snapshot.kicker.style };
}

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#141d2b');
const key = new THREE.DirectionalLight('#fff6e8', 3.2);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = key.shadow.camera.bottom = -4; key.shadow.camera.right = key.shadow.camera.top = 4; key.shadow.camera.far = 24;
key.shadow.bias = -0.0006; key.shadow.normalBias = 0.012;
scene.add(key, key.target, new THREE.HemisphereLight('#c9dcff', '#2c5a3a', 1.7));
const turf = new THREE.Mesh(new THREE.PlaneGeometry(60, 60, 1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#226238', roughness: 1 }));
turf.receiveShadow = true;
const lines = new THREE.GridHelper(40, 40, '#d8ffe2', '#2e7547');
lines.position.y = 0.002;
const white = new THREE.MeshStandardMaterial({ color: '#f2f4f6', roughness: 0.5 });
const post = (x: number): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(GOAL.postRadius, GOAL.postRadius, GOAL.height, 12), white);
  m.position.set(x * (GOAL.halfWidth + GOAL.postRadius), GOAL.height / 2, 0);
  return m;
};
const bar = new THREE.Mesh(new THREE.CylinderGeometry(GOAL.postRadius, GOAL.postRadius, GOAL.width + 0.24, 12).rotateZ(Math.PI / 2), white);
bar.position.y = GOAL.height + GOAL.postRadius;
const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 4), white);
ball.castShadow = true;
scene.add(turf, lines, post(-1), post(1), bar, ball);
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 80);

const factory = await loadCharacterFactory('/', true);
const kicker = new KickerAnimator(factory.markers);
const keeper = new KeeperAnimator(factory.markers);
const reactions = new ReactionDirector(factory.markers);
const actors: Record<string, CharacterActor> = { R: factory.create(look('R'), QUALITY), L: factory.create(look('L'), QUALITY), keeper: factory.create(KEEPER, QUALITY) };
for (const a of Object.values(actors)) a.setFine(true);
for (const a of Object.values(actors)) scene.add(a.object);
const chest = { kicker: new THREE.Vector3(), keeper: new THREE.Vector3() };
const extras: PoseExtras = { nerves: 0, time: 0, reaction: null };

/** Pose both actors and the ball for one recorded frame. */
function stage(f: Frame): void {
  const foot = f.snap.kicker.foot;
  actors.R!.setVisible(foot === 'R'); actors.L!.setVisible(foot === 'L');
  extras.time = f.t;
  extras.reaction = f.walk >= 0 ? reactions.walkup(f.walk, TUNING.flow.walkup, foot) : f.reaction >= 0 ? reactions.kicker(f.reaction) : null;
  const shooter = actors[foot]!;
  shooter.applyPose(kicker.pose(f.snap, extras), f.t);
  shooter.getPoint('chest', chest.kicker);
  extras.reaction = f.reaction >= 0 ? reactions.keeper(f.reaction) : null;
  actors.keeper!.applyPose(keeper.pose(f.snap, extras), f.t);
  actors.keeper!.getPoint('chest', chest.keeper);
  ball.position.set(f.snap.ball.pos.x, f.snap.ball.pos.y, f.snap.ball.pos.z);
}

/** Put the camera on the subject. */
function aim(name: CamName, aspect: number): void {
  const k = chest.kicker, g = chest.keeper;
  const [px, py, pz, tx, ty, tz, fov] = ({
    front: [k.x + 2.2, 1.3, k.z - 5, k.x, 0.95, k.z, 27], side: [k.x + 5.2, 1.3, k.z, k.x, 0.95, k.z, 27], kicker: [k.x * 0.4 + 0.9, 1.75, k.z + 5.2, k.x * 0.7, 0.95, k.z, 27], keeper: [g.x * 0.8 + 0.5, 1.5, 6, g.x, 0.8, 0, 27],
    goal: [g.x * 0.45 + 0.4, 1.5, 6.6, g.x * 0.62, 1.12, 0, 29], close: [2.6, 0.7, 10.7, 0.1, 0.45, 11.05, 27],
  } satisfies Record<CamName, number[]>)[name] as [number, number, number, number, number, number, number];
  camera.fov = fov; camera.aspect = aspect; camera.updateProjectionMatrix();
  camera.position.set(px, py, pz); camera.lookAt(tx, ty, tz);
  key.target.position.set(tx, 0.8, tz); key.position.set(tx + (px - tx) * 0.5 - 3, 7, tz + (pz - tz) * 0.5 + 3.5);
}

/** Record a scenario and cast its reactions. */
function prepare(name: string): ReturnType<typeof simulate> {
  const s = SCENARIOS[name]!;
  const run = simulate(s);
  if (run.outcome) reactions.begin(run.outcome.snap, { importance: s.importance ?? 0.5, seed: s.seed ?? 7 });
  return run;
}

/** Draw the contact sheet of a scenario; returns the outcome and its time. */
function sheet(name: string): string {
  const s = SCENARIOS[name]!;
  const run = prepare(name);
  const cols = 6;
  const cells = s.shots.flatMap(([cam, a, b, n]) => Array.from({ length: n }, (_, i) => ({ cam, t: run.strike + a + ((b - a) * i) / (n - 1) })));
  const wide = s.shots[0]![0] === 'goal';
  const w = wide ? 340 : 270, h = wide ? 210 : 300, rows = Math.ceil(cells.length / cols);
  renderer.setPixelRatio(1); renderer.setSize(cols * w, rows * h); renderer.setScissorTest(true);
  cells.forEach((c, i) => {
    stage(run.frames.reduce((p, q) => (Math.abs(q.t - c.t) < Math.abs(p.t - c.t) ? q : p)));
    aim(c.cam, w / h);
    const x = (i % cols) * w, y = (rows - 1 - Math.floor(i / cols)) * h;
    renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h);
    renderer.render(scene, camera);
  });
  return `${run.style ?? '-'} ${run.outcome?.snap.outcome?.kind ?? 'none'}/${run.outcome?.snap.outcome?.touch ?? '-'} settled at ${((run.outcome?.t ?? 0) - run.strike).toFixed(2)} s`;
}

/** Visible errors in centimetres: gloves against the simulated grip, boot against the ball, largest hand and chest step per frame. */
function measure(name: string): Record<string, number> {
  const run = prepare(name);
  const p = new THREE.Vector3(), last = new Map<string, THREE.Vector3>();
  const out: Record<string, number> = { gloves: 0, glovesAtTouch: -1, footLow: 9, handStep: 0, chestStep: 0, footStep: 0 };
  const steps = [['keeper', 'handMid', 'handStep'], ['keeper', 'chest', 'chestStep'], ['kicker', 'chest', 'chestStep'], ['kicker', 'footL', 'footStep'], ['kicker', 'footR', 'footStep']] as const;
  for (const f of run.frames) {
    stage(f);
    const k = f.snap.keeper;
    if (k.phase === 'dive') {
      const e = actors.keeper!.getPoint('handMid', p).distanceTo(new THREE.Vector3(k.hands.x, k.hands.y, k.hands.z)) * 100;
      if (k.extend > 0.95) { if (e > out.gloves!) { out.gloves = e; out.glovesAt = f.t - run.strike; } }
      if (k.touch && out.glovesAtTouch! < 0) out.glovesAtTouch = e;
    }
    for (const [who, point, slot] of steps) {
      (who === 'keeper' ? actors.keeper! : actors[f.snap.kicker.foot]!).getPoint(point, p);
      const id = who + point, before = last.get(id);
      if (before) { const d = before.distanceTo(p) * 100; if (d > out[slot]!) { out[slot] = d; out[`${slot}At`] = f.t - run.strike; } }
      last.set(id, p.clone());
    }
    for (const point of ['footL', 'footR'] as const) out.footLow = Math.min(out.footLow!, actors[f.snap.kicker.foot]!.getPoint(point, p).y * 100);
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Number(v.toFixed(2))]));
}

/** Loop a scenario in real time. */
function play(name: string, cam: CamName): void {
  const run = prepare(name);
  const end = run.frames[run.frames.length - 1]!.t;
  renderer.setScissorTest(false);
  renderer.setAnimationLoop((ms) => {
    renderer.setSize(innerWidth, innerHeight); renderer.setViewport(0, 0, innerWidth, innerHeight);
    stage(run.frames[Math.min(run.frames.length - 1, Math.floor(((ms / 1000) % end) * 60))]!);
    aim(cam, innerWidth / innerHeight);
    renderer.render(scene, camera);
  });
}

declare global { interface Window { clipLab: { sheet: typeof sheet; measure: typeof measure; names: string[] } } }
window.clipLab = { sheet, measure, names: Object.keys(SCENARIOS) };
const query = new URLSearchParams(location.search);
if (query.has('play')) play(query.get('play')!, (query.get('cam') ?? 'side') as CamName);
