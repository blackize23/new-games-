import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import type { KickOutcome, KickSnapshot, Settings, Vec3 } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import type { CameraDirector, FrameContext, ShotName } from '../engine/viewContracts';

/** Camera cuts of a replay. `at` is a share 0..1 of the replay's duration; the first cut must be at 0. */
export interface ReplayPlan { cuts: { at: number; shot: ShotName }[] }

/** Choose the angles that explain an outcome best. */
export function suggestReplay(outcome: KickOutcome): ReplayPlan {
  if (outcome.kind === 'save') return { cuts: [{ at: 0, shot: 'replayKeeper' }, { at: 0.45, shot: 'replaySide' }] };
  if (outcome.hitPost) return { cuts: [{ at: 0, shot: 'replayLow' }, { at: 0.5, shot: 'replayBehindNet' }] };
  return { cuts: [{ at: 0, shot: 'replayLow' }, { at: 0.42, shot: 'replayBehindNet' }] };
}

interface Frame { pos: Vector3; target: Vector3; fov: number }
interface ShotInput { t: number; duration: number; aspect: number; snap: KickSnapshot | null; subject: Vec3; side: number; pressure: number }
type Shot = (f: Frame, i: ShotInput) => void;

/** Vertical fov that shows `width` metres at `distance`, never narrower than `min`. */
const fit = (width: number, distance: number, aspect: number, min: number): number =>
  Math.max(min, MathUtils.radToDeg(2 * Math.atan(width / 2 / distance / aspect)));
const set = (f: Frame, px: number, py: number, pz: number, tx: number, ty: number, tz: number, fov: number): void => { f.pos.set(px, py, pz); f.target.set(tx, ty, tz); f.fov = fov; };
const ballX = (i: ShotInput): number => i.snap?.ball.pos.x ?? 0;
const ballY = (i: ShotInput): number => i.snap?.ball.pos.y ?? 0.13;
const ballZ = (i: ShotInput): number => i.snap?.ball.pos.z ?? 11;

const kickerView: Shot = (f, i) => {
  const foot = i.snap?.kicker.foot === 'L' ? -1 : 1;
  const run = i.snap?.kicker.run01 ?? 0;
  const z = 21 - 0.8 * i.pressure - 0.7 * run;
  set(f, -0.85 * foot, 2.25, z, 0, -0.1, 0, fit(i.aspect < 1 ? 8.7 : 12.6, z, i.aspect, 19.5));
};
const keeperView: Shot = (f, i) => {
  const tall = MathUtils.clamp((1.5 - i.aspect) / 0.9, 0, 1);
  const z = MathUtils.lerp(-5.6, -9.4, tall);
  set(f, 0, MathUtils.lerp(2.7, 3.9, tall), z, 0, 0.75, 9, fit(8.6, -z, i.aspect, 44));
};
const around = (radius: number, height: number, speed: number, look: number, fov: number): Shot => (f, i) => {
  const a = 0.5 * i.side + i.t * speed;
  // From the goal side: that is where a scorer runs to.
  set(f, i.subject.x + Math.sin(a) * radius, height, i.subject.z - Math.cos(a) * radius, i.subject.x, look, i.subject.z, i.aspect < 1 ? fov * 1.5 : fov);
};

const SHOTS: Record<ShotName, Shot> = {
  menuOrbit: (f, i) => { const a = Math.sin(i.t * 0.08) * 0.5; set(f, Math.sin(a) * 5.4 + 0.6, 0.55, 11 + Math.cos(a) * 5.4, -0.4, 1.25, 4, i.aspect < 1 ? 62 : 40); },
  splash: (f) => set(f, 0, 7, 34, 0, 5, 0, 45),
  stadiumIntro: (f, i) => { const k = MathUtils.smootherstep(i.t / Math.max(0.1, i.duration), 0, 1); set(f, 20 - 14 * k, 11 - 6 * k, 36 - 8 * k, 0, 2, 2, i.aspect < 1 ? 66 : 46); },
  faceoff: around(2.3, 1.55, 0.05, 1.5, 34),
  walkup: (f, i) => set(f, i.subject.x - 1.7 * i.side, 1.15, i.subject.z + 2.6 - i.t * 0.25, i.subject.x * 0.5, 1.25, 4, i.aspect < 1 ? 58 : 38),
  kickerView,
  keeperView,
  versusView: kickerView,
  ballFollow: (f, i) => set(f, ballX(i) * 0.8, ballY(i) + 0.7, ballZ(i) + 3.2, ballX(i), ballY(i), ballZ(i) - 2, 50),
  goalReaction: (f, i) => around(4.2, 1.1, 0.12, 1.05, 40)(f, i),
  saveReaction: (f, i) => set(f, i.subject.x * 0.5 + 1.2 * i.side, 1.0, 4.4 - i.t * 0.2, i.subject.x, 0.8, i.subject.z, i.aspect < 1 ? 58 : 40),
  missReaction: (f, i) => set(f, i.subject.x - 1.1, 1.5, i.subject.z - 3.2 - i.t * 0.45, i.subject.x, 1.2, i.subject.z, i.aspect < 1 ? 56 : 40),
  replayBehindNet: (f, i) => set(f, ballX(i) * 0.45, 1.5, -4.3, ballX(i) * 0.7, 1.05, Math.max(0, ballZ(i)) * 0.6, 58),
  replaySide: (f, i) => set(f, 7.6, 1.7, 4.6 + ballZ(i) * 0.15, ballX(i) * 0.6, 1.05, ballZ(i) * 0.85, i.aspect < 1 ? 66 : 44),
  replayLow: (f, i) => set(f, ballX(i) * 0.5 + 0.7, 0.32, ballZ(i) * 0.75 + 4.6, ballX(i), Math.max(0.5, ballY(i)), ballZ(i) - 2.5, 46),
  replayKeeper: (f, i) => set(f, -1.6, 1.3, 5.6, (i.snap?.keeper.chest.x ?? 0) * 0.8, 1.1, 0, i.aspect < 1 ? 66 : 46),
  portrait: (f, i) => {
    const wide = i.aspect >= 1;
    // The subject stands on the side given by `side`; the opposite half stays free for panels.
    set(f, i.subject.x, 1.25, i.subject.z + (wide ? 5.2 : 6.2), i.subject.x - (wide ? 0.95 * i.side : 0), wide ? 1.0 : 0.35, i.subject.z, wide ? 27 : 30);
  },
  trophy: (f, i) => { const a = Math.sin(i.t * 0.22) * 0.55; set(f, i.subject.x + Math.sin(a) * 4, 1.2 + 0.05 * i.t, i.subject.z + Math.cos(a) * 4, i.subject.x, 1.35, i.subject.z, i.aspect < 1 ? 52 : 36); },
  training: kickerView,
};

/** Placeholder director (agent 11 replaces this folder): named shots, eased blends, trauma shake and fov punch. */
class BasicDirector implements CameraDirector {
  current: ShotName = 'menuOrbit';
  private readonly now: Frame = { pos: new Vector3(0, 2, 20), target: new Vector3(), fov: 40 };
  private readonly from: Frame = { pos: new Vector3(), target: new Vector3(), fov: 40 };
  private readonly input: ShotInput = { t: 0, duration: 3, aspect: 16 / 9, snap: null, subject: { x: 0, y: 0, z: 11 }, side: 1, pressure: 0 };
  private blend = 0;
  private trauma = 0;
  private kick = 0;
  private clock = 0;

  constructor(private readonly camera: PerspectiveCamera, private readonly getSettings: () => Settings) {}

  shot(name: ShotName, opts: { blend?: number; duration?: number; subject?: Vec3; side?: 1 | -1 } = {}): void {
    this.current = name;
    this.copy(this.now, this.from);
    this.blend = opts.blend ?? 0;
    this.input.t = 0;
    this.input.duration = opts.duration ?? 3;
    this.input.side = opts.side ?? 1;
    // Kept by reference: the World moves it every frame, so the shot follows the player.
    if (opts.subject) this.input.subject = opts.subject;
  }

  shake(trauma: number): void { this.trauma = Math.min(1, this.trauma + trauma); }
  punch(deg: number): void { this.kick = deg; }
  setAspect(aspect: number): void { this.input.aspect = aspect; }

  update(frame: FrameContext): void {
    const i = this.input;
    i.t += frame.realDt;
    i.snap = frame.snapshot;
    i.pressure = frame.pressure;
    this.clock += frame.realDt;
    const f = this.now;
    SHOTS[this.current](f, i);
    if (this.blend > 0 && i.t < this.blend) {
      const k = MathUtils.smootherstep(i.t / this.blend, 0, 1);
      f.pos.lerpVectors(this.from.pos, f.pos, k);
      f.target.lerpVectors(this.from.target, f.target, k);
      f.fov = MathUtils.lerp(this.from.fov, f.fov, k);
    }
    const s = this.getSettings();
    const amount = this.trauma * this.trauma * s.cameraShake * (s.reducedMotion ? 0.3 : 1);
    this.trauma = Math.max(0, this.trauma - frame.realDt * 1.8);
    this.kick *= Math.exp(-frame.realDt / 0.12);
    const cam = this.camera;
    cam.position.copy(f.pos);
    cam.position.x += Math.sin(this.clock * 61) * 0.09 * amount;
    cam.position.y += Math.sin(this.clock * 73 + 1) * 0.07 * amount;
    cam.lookAt(f.target);
    cam.rotateZ(Math.sin(this.clock * 47) * 0.012 * amount);
    cam.fov = f.fov - this.kick;
    cam.aspect = i.aspect;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  dispose(): void { this.input.snap = null; }

  private copy(a: Frame, b: Frame): void { b.pos.copy(a.pos); b.target.copy(a.target); b.fov = a.fov; }
}

/** Create the camera director. */
export function createCameraDirector(camera: PerspectiveCamera, _bus: EventBus, getSettings: () => Settings): CameraDirector {
  return new BasicDirector(camera, getSettings);
}
