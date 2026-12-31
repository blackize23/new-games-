import { Vector3 } from 'three';
import type { KickOutcome, Settings, TouchKind, Vec3 } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import type { CameraDirector, FrameContext, GameSystem, PostParams, TimeDirectorApi } from '../engine/viewContracts';
import { calm } from './calm';

/** What feedback may touch. The World creates one instance per session. */
export interface FeedbackDeps {
  bus: EventBus;
  time: TimeDirectorApi;
  camera: Pick<CameraDirector, 'shake' | 'punch'>;
  /** Live grading parameters. Feedback owns radialBlur and focus; the World and the light rig own the rest. */
  post: PostParams;
  getSettings(): Settings;
}

/** How one contact is felt. Pairs run from the softest to the hardest contact. */
export interface Feel {
  /** Milliseconds of frozen time. */
  stop: readonly [number, number];
  /** Camera trauma, 0..1. */
  shake: readonly [number, number];
  /** Kick of the lens in degrees. */
  punch: readonly [number, number];
  /** Radial smear around the ball. */
  blur: readonly [number, number];
  /** Slow motion after the freeze: scale and seconds held; scale 1 means none. */
  slow: { scale: number; hold: number; out: number };
}

const NO_SLOW = { scale: 1, hold: 0, out: 0 } as const;

/** The feel of the whole game in one table. No contact lays colour over the picture: light belongs to the ball (see contacts.ts). */
export const FEEL = {
  strike: { stop: [40, 62], shake: [0.14, 0.42], punch: [0.6, 1.5], blur: [0.004, 0.024], slow: NO_SLOW },
  /** Added to the strike when the timing is perfect. */
  perfect: { stop: [66, 70], shake: [0.2, 0.46], punch: [2, 2.6], blur: [0.016, 0.03], slow: NO_SLOW },
  /** A chip is a caress: the shot is all in the silence. */
  panenka: { stop: [28, 28], shake: [0.04, 0.04], punch: [0.4, 0.4], blur: [0, 0], slow: { scale: 0.7, hold: 0.45, out: 0.35 } },
  post: { stop: [70, 90], shake: [0.35, 0.7], punch: [0.6, 1.6], blur: [0, 0.02], slow: { scale: 0.42, hold: 0.14, out: 0.3 } },
  save: { stop: [70, 90], shake: [0.22, 0.42], punch: [0.8, 1.8], blur: [0, 0.018], slow: { scale: 0.35, hold: 0.22, out: 0.35 } },
  /** Tips of the fingers: hardly a blow, but time stretches to see whether it was enough. */
  fingertip: { stop: [45, 60], shake: [0.1, 0.2], punch: [0.4, 0.8], blur: [0, 0.015], slow: { scale: 0.3, hold: 0.3, out: 0.35 } },
  goal: { stop: [20, 40], shake: [0.18, 0.32], punch: [0.6, 1.5], blur: [0, 0.006], slow: NO_SLOW },
  topCorner: { stop: [60, 75], shake: [0.28, 0.42], punch: [1.6, 2.6], blur: [0, 0.008], slow: { scale: 0.4, hold: 0.3, out: 0.4 } },
  /** The kick that wins or loses the match. */
  decisive: { stop: [70, 80], shake: [0.3, 0.42], punch: [1.6, 2.4], blur: [0, 0.01], slow: { scale: 0.28, hold: 0.8, out: 0.7 } },
} as const satisfies Record<string, Feel>;

const SAVES: Readonly<Record<TouchKind, Feel>> = { catch: FEEL.save, parry: FEEL.save, body: FEEL.save, feet: FEEL.save, fingertip: FEEL.fingertip };
/** Ball speed, m/s, that counts as the hardest contact. */
const FULL_SPEED = 28;
/** Decay of the smear in real seconds. */
const BLUR_TAU = 0.075;

const lerp = (r: readonly [number, number], k: number): number => r[0] + (r[1] - r[0]) * k;
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Turns contacts into hit-stop, slow motion, shake, lens kicks and a smear around the contact. */
class FeedbackDirector implements GameSystem {
  private readonly undo: (() => void)[];
  private blur = 0;
  private readonly focus: Vec3 = { x: 0, y: 1, z: 0 };
  private readonly eye = new Vector3();
  private winning = false;
  private losing = false;
  /** Gloves often meet the ball several times in a row: only the first contact of a kick stops time. */
  private touched = false;

  constructor(private readonly d: FeedbackDeps) {
    const { bus } = d;
    this.undo = [
      bus.on('match:kickSetup', (k) => { this.winning = k.matchPoint === 'score-wins' || k.matchPoint === 'both'; this.losing = k.matchPoint === 'miss-loses' || k.matchPoint === 'both'; }),
      bus.on('kick:runStart', () => { this.touched = false; }),
      bus.on('kick:strike', (e) => {
        const { timing, style, power01 } = e.solution;
        this.touched = false;
        this.hit(style === 'panenka' ? FEEL.panenka : timing === 'perfect' ? FEEL.perfect : FEEL.strike, power01, e.pos);
      }),
      bus.on('ball:post', (e) => this.hit(FEEL.post, e.speed / FULL_SPEED, e.pos)),
      bus.on('keeper:touch', (e) => {
        if (this.touched) return;
        this.touched = true;
        this.hit(SAVES[e.kind], e.speed / FULL_SPEED, e.pos);
      }),
      bus.on('kick:outcome', (o) => this.settle(o)),
    ];
  }

  update(frame: FrameContext): void {
    calm.on = this.d.getSettings().reducedMotion;
    const { post } = this.d;
    this.blur *= Math.exp(-frame.realDt / BLUR_TAU);
    if (this.blur < 1e-3) this.blur = 0;
    post.radialBlur = this.blur;
    if (this.blur === 0) return;
    // The smear leaves the contact itself sharp: its centre follows the point that was hit.
    const p = this.eye.set(this.focus.x, this.focus.y, this.focus.z).project(frame.camera);
    if (p.z < 1) { post.focusX = clamp01(p.x * 0.5 + 0.5); post.focusY = clamp01(p.y * 0.5 + 0.5); }
  }

  dispose(): void { for (const u of this.undo) u(); }

  private settle(o: KickOutcome): void {
    this.focus.x = o.at.x; this.focus.y = o.at.y; this.focus.z = 0;
    const decided = o.scored ? this.winning : this.losing;
    const strength = clamp01(o.speedKmh / 100);
    if (decided) this.hit(FEEL.decisive, strength, this.focus);
    else if (o.topCorner) this.hit(FEEL.topCorner, strength, this.focus);
    else if (o.scored) this.hit(FEEL.goal, strength, this.focus);
  }

  private hit(feel: Feel, strength: number, at: Vec3): void {
    const { time, camera } = this.d;
    const k = clamp01(strength);
    const gentle = this.d.getSettings().reducedMotion;
    this.focus.x = at.x; this.focus.y = at.y; this.focus.z = at.z;
    const stop = lerp(feel.stop, k);
    if (stop > 0) time.hitStop(stop);
    if (feel.slow.scale < 1) time.slowmo(feel.slow.scale, feel.slow.hold, 0.05, feel.slow.out);
    camera.shake(lerp(feel.shake, k));
    if (gentle) return;
    const punch = lerp(feel.punch, k);
    if (punch > 0) camera.punch(punch);
    this.blur = Math.max(this.blur, lerp(feel.blur, k));
  }
}

/** Create the feedback director. */
export function createFeedback(deps: FeedbackDeps): GameSystem { return new FeedbackDirector(deps); }
