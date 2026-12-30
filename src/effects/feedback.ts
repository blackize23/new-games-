import { Vector3 } from 'three';
import { BRAND } from '../core/constants';
import type { KickOutcome, Settings, TouchKind, Vec3 } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import type { CameraDirector, FrameContext, GameSystem, PostParams, TimeDirectorApi } from '../engine/viewContracts';
import { calm } from './calm';

/** What feedback may touch. The World creates one instance per session. */
export interface FeedbackDeps {
  bus: EventBus;
  time: TimeDirectorApi;
  camera: Pick<CameraDirector, 'shake' | 'punch'>;
  /** Live grading parameters. Feedback owns radialBlur, focus, chroma and flash; the World and the light rig own the rest. */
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
  /** Radial smear around the ball and colour fringe. */
  blur: readonly [number, number];
  /** Share of white (or lime) laid over the picture for an instant. */
  flash: number;
  /** Slow motion after the freeze: scale and seconds held; scale 1 means none. */
  slow: { scale: number; hold: number; out: number };
}

const NO_SLOW = { scale: 1, hold: 0, out: 0 } as const;

/** The feel of the whole game in one table. */
export const FEEL = {
  strike: { stop: [40, 62], shake: [0.14, 0.42], punch: [0.6, 1.5], blur: [0.006, 0.035], flash: 0, slow: NO_SLOW },
  /** Added to the strike when the timing is perfect. */
  perfect: { stop: [66, 70], shake: [0.2, 0.46], punch: [2, 2.6], blur: [0.02, 0.045], flash: 0.04, slow: NO_SLOW },
  /** A chip is a caress: the shot is all in the silence. */
  panenka: { stop: [28, 28], shake: [0.04, 0.04], punch: [0.4, 0.4], blur: [0, 0], flash: 0, slow: { scale: 0.7, hold: 0.45, out: 0.35 } },
  post: { stop: [70, 90], shake: [0.35, 0.7], punch: [0.6, 1.6], blur: [0, 0.02], flash: 0, slow: { scale: 0.42, hold: 0.14, out: 0.3 } },
  save: { stop: [70, 90], shake: [0.22, 0.42], punch: [0.8, 1.8], blur: [0, 0.018], flash: 0, slow: { scale: 0.35, hold: 0.22, out: 0.35 } },
  /** Tips of the fingers: hardly a blow, but time stretches to see whether it was enough. */
  fingertip: { stop: [45, 60], shake: [0.1, 0.2], punch: [0.4, 0.8], blur: [0, 0.015], flash: 0, slow: { scale: 0.3, hold: 0.3, out: 0.35 } },
  goal: { stop: [0, 0], shake: [0.12, 0.26], punch: [0, 0.8], blur: [0, 0], flash: 0, slow: NO_SLOW },
  topCorner: { stop: [55, 70], shake: [0.24, 0.36], punch: [1.4, 2.2], blur: [0, 0.008], flash: 0.03, slow: { scale: 0.4, hold: 0.3, out: 0.4 } },
  /** The kick that wins or loses the match. */
  decisive: { stop: [70, 80], shake: [0.3, 0.42], punch: [1.6, 2.4], blur: [0, 0.01], flash: 0.05, slow: { scale: 0.28, hold: 0.8, out: 0.7 } },
} as const satisfies Record<string, Feel>;

const SAVES: Readonly<Record<TouchKind, Feel>> = { catch: FEEL.save, parry: FEEL.save, body: FEEL.save, feet: FEEL.save, fingertip: FEEL.fingertip };
/** Ball speed, m/s, that counts as the hardest contact. */
const FULL_SPEED = 28;
/** Decay of smear and flash in real seconds. */
const BLUR_TAU = 0.075, FLASH_TAU = 0.09;

const lerp = (r: readonly [number, number], k: number): number => r[0] + (r[1] - r[0]) * k;
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Turns contacts into hit-stop, slow motion, shake, lens kicks and grading accents. */
class FeedbackDirector implements GameSystem {
  private readonly undo: (() => void)[];
  private blur = 0;
  private flash = 0;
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
        this.hit(style === 'panenka' ? FEEL.panenka : timing === 'perfect' ? FEEL.perfect : FEEL.strike, power01, e.pos, timing === 'perfect' ? BRAND.lime : BRAND.white);
      }),
      bus.on('ball:post', (e) => this.hit(FEEL.post, e.speed / FULL_SPEED, e.pos, BRAND.white)),
      bus.on('keeper:touch', (e) => {
        if (this.touched) return;
        this.touched = true;
        this.hit(SAVES[e.kind], e.speed / FULL_SPEED, e.pos, BRAND.white);
      }),
      bus.on('kick:outcome', (o) => this.settle(o)),
    ];
  }

  update(frame: FrameContext): void {
    calm.on = this.d.getSettings().reducedMotion;
    const { post } = this.d;
    this.blur *= Math.exp(-frame.realDt / BLUR_TAU);
    this.flash *= Math.exp(-frame.realDt / FLASH_TAU);
    if (this.blur < 1e-3) this.blur = 0;
    if (this.flash < 1e-3) this.flash = 0;
    post.radialBlur = this.blur;
    post.chroma = this.blur * 0.035;
    post.flash = this.flash;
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
    if (decided) this.hit(FEEL.decisive, strength, this.focus, BRAND.white);
    else if (o.topCorner) this.hit(FEEL.topCorner, strength, this.focus, BRAND.lime);
    else if (o.scored) this.hit(FEEL.goal, strength, this.focus, BRAND.white);
  }

  private hit(feel: Feel, strength: number, at: Vec3, color: string): void {
    const { time, camera, post } = this.d;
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
    if (feel.flash > this.flash) { this.flash = feel.flash; post.flashColor = color; }
  }
}

/** Create the feedback director. */
export function createFeedback(deps: FeedbackDeps): GameSystem { return new FeedbackDirector(deps); }
