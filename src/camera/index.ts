/** Camera department: every picture of the game is framed here. */
import type { PerspectiveCamera } from 'three';
import type { KickOutcome, MatchStage, Settings, Side, Vec3 } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import type { CameraDirector, FrameContext, ShotName } from '../engine/viewContracts';
import { SONG } from '../ceremony/score';
import { isCeremony } from './ceremony';
import { copyLensFrame, createLensFrame, fovOf, NEAR, tangent } from './lens';
import { ease, Follow, mix, rattle, sway, wrap } from './motion';
import { createRig, type ShotInput } from './rig';
import { SHOTS, type CameraShot } from './shots';
import { goalDepth, groundDistance, keepClear, kickerBody, solidDepth } from './volumes';

export type { CameraShot } from './shots';

/**
 * Camera cuts of a replay. `at` is a share 0..1 of the replay's duration; the first cut must be at 0. The recording
 * already plays at about a third of the speed around its key moment: never add TimeDirector slow motion on top.
 */
export interface ReplayPlan { cuts: { at: number; shot: ShotName }[] }

/** The strike and its follow-through take the first third of a replay; the second angle is in place before the slow part. */
const SECOND_ANGLE = 0.33;

/** Choose the angles that explain an outcome best: first the strike, then the moment that decided it. */
export function suggestReplay(outcome: KickOutcome): ReplayPlan {
  const { kind, scored, hitPost, at } = outcome;
  let answer: ShotName = 'replayBehindNet';
  // His gloves were on it: his effort is the story. Beaten without a touch he may be anywhere, and that camera would miss the ball.
  if (kind === 'save' || (scored && outcome.touch !== null)) answer = 'replayKeeper';
  // The woodwork, or a shot along the grass that the net hides from behind.
  else if ((hitPost && !scored) || (scored && at.y < 0.45)) answer = 'replaySide';
  return { cuts: [{ at: 0, shot: 'replayLow' }, { at: SECOND_ANGLE, shot: answer }] };
}

/** Views from which the player acts. They linger on the outcome before anybody cuts to the celebration. */
const GAMEPLAY: ReadonlySet<CameraShot> = new Set<CameraShot>(['kickerView', 'keeperView', 'versusView', 'training']);
/** Shots that show somebody after the outcome. */
const REACTIONS: ReadonlySet<CameraShot> = new Set<CameraShot>(['goalReaction', 'saveReaction', 'missReaction']);

/** Seconds of play after the outcome at which the picture changes. */
export interface ReactionCuts {
  /** To the stand, and from it to whoever acts. Equal when there is no stand. */
  stand: number; act: number;
  /** While nobody looks at him, whoever acts begins again, unless this is `Infinity`: his first gesture is seen whole, and the lens knows by the cut where he runs. */
  again: number;
}
/**
 * The gameplay view stays first: the net bulges, the ball drops, then the cut. The kick that decides the match freezes and
 * runs in slow motion at first: its 0.18 s last 0.65 on the clock, and the look at the stand a whole second.
 */
const CUTS = {
  goal: { stand: 0.42, again: 0.45, act: 1.04 }, decidingGoal: { stand: 0.18, again: 0.22, act: 0.83 }, quietGoal: { stand: 0.62, again: 0.62, act: 0.62 },
  save: { stand: 0.5, again: 0.5, act: 0.5 }, decidingSave: { stand: 0.22, again: Infinity, act: 0.62 },
  miss: { stand: 0.55, again: 0.55, act: 0.55 }, decidingMiss: { stand: 0.18, again: 0.22, act: 0.78 },
} as const satisfies Record<string, ReactionCuts>;

/**
 * When to leave the goal. The home stand is behind it: it is seen exploding at the goals of its team, and at every kick
 * that decides the match, for joy or in silence. After the save that decides it the stand fills the second in which the
 * keeper lies on the ball with his face in the grass; he does not begin again, he gets up meanwhile.
 */
export function reactionCuts(shot: ShotName, decided: boolean, home: boolean): ReactionCuts {
  if (shot === 'goalReaction') return decided ? CUTS.decidingGoal : home ? CUTS.goal : CUTS.quietGoal;
  if (shot === 'missReaction') return decided ? CUTS.decidingMiss : CUTS.miss;
  return decided ? CUTS.decidingSave : CUTS.save;
}

/** Longest camera move worth showing, metres. Beyond it, or through an obstacle, a blend becomes a cut. */
const LONGEST_MOVE = 9;
/**
 * The numbers of the cup lie over the ceremony from its last picture on, or from the moment somebody leaves it: on the left half of a
 * wide picture and on the lower half of one held upright. Whatever is being shown moves into the other half, in `over` seconds:
 * a share of the width or of the height. Held upright half of the height is all that is left, so the lens opens by `open`.
 */
const ASIDE = { over: 0.9, right: 0.235, up: 0.255, open: 1.5 };
/** Seconds in which the speed left over from an interrupted move dies. */
const COAST = 0.18;
/** Slowest celebration run, m/s: below it the body moves without turning. */
const RUNNING = 2.6;
/** Impact shake at full trauma, as a share of the picture height. */
const SHAKE = 0.055;
/** Hand-held sway, as a share of the picture height. */
const HAND = 0.011;
/** A punch in degrees is meant for this field of view and scales with longer lenses. */
const PUNCH_FOV = 40;

interface ShotOptions { blend?: number; duration?: number; subject?: Vec3; side?: 1 | -1 }

/**
 * Runs one shot at a time, moves or cuts between them and adds the operator's hands. Nothing here allocates per frame.
 */
class Director implements CameraDirector {
  current: ShotName = 'menuOrbit';
  dof: { amount: number; distance: number; range: number } | null = null;
  private readonly lens = { amount: 0, distance: 10, range: 10 };
  private readonly frame = createLensFrame();
  private readonly from = createLensFrame();
  /** Speeds per second of the running camera, and those it had when the current blend began. */
  private readonly speed = createLensFrame();
  private readonly carry = createLensFrame();
  private readonly last = createLensFrame();
  private readonly i: ShotInput = {
    t: 0, dt: 0, song: null, duration: 3, aspect: 16 / 9, first: true, jump: false, snap: null, lead: new Follow(7), ball: new Follow(13, 60), facing: Math.PI,
    rig: createRig(), side: 1, foot: 1, pressure: 0, stage: null, venue: 'caldera', outcome: null, rival: false, round: 1, linger: 0, reveal: true, calm: false,
  };
  private active: CameraShot = 'menuOrbit';
  private pending: { name: CameraShot; options: ShotOptions } | null = null;
  private reaction: { name: CameraShot; options: ShotOptions } | null = null;
  /** Seconds since the outcome while a reaction waits for its cut, and what is known about the kick by then. */
  private since = 0;
  private decided = false;
  private home = true;
  private subject: Vec3 = { x: 0, y: 1.2, z: 11 };
  private readonly stride = { x: 0, z: 0 };
  /** The performance that began again behind the lens is being followed. */
  private met = false;
  private blend = 0;
  private blendTime = 0;
  private drawn = false;
  /** This frame does not follow from the previous one. */
  private cut = true;
  /** The picture changed shape since the last frame. */
  private reshaped = false;
  private trauma = 0;
  private punched = 0;
  private punchAge = 9;
  private clock = 0;
  /** One of the pictures of the ceremony is running; the match has been left for its results; how far the picture has made room for them, 0..1. */
  private crowning = false;
  private left = false;
  private aside = 0;
  private humans: readonly Side[] = [];
  private readonly scratch: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly undo: (() => void)[];

  /** Forced perspective of the running picture. */
  get stature(): number { return this.frame.stature; }

  constructor(private readonly camera: PerspectiveCamera, bus: EventBus, private readonly getSettings: () => Settings) {
    camera.rotation.order = 'YXZ';
    this.undo = [
      bus.on('match:start', (setup) => { this.decided = false; this.left = false; this.humans = setup.humans; this.i.venue = setup.stadium; }),
      bus.on('match:kickSetup', (kick) => { this.i.rival = this.humans.length === 1 && this.humans[0] !== kick.shooter; this.i.round = kick.round; this.home = kick.shooter === 'home'; this.decided = false; this.i.outcome = null; this.reaction = null; this.stride.x = 0; this.stride.z = 0; }),
      bus.on('match:decided', () => { this.decided = true; }),
      bus.on('match:end', () => { this.left = true; }),
      bus.on('kick:outcome', (o) => { this.i.outcome = o; }),
      bus.on('match:stage', (e) => this.enter(e.stage)),
      bus.on('app:screen', (e) => { if (e.screen !== 'match' && e.screen !== 'training' && e.screen !== 'settings') { this.i.stage = null; this.pending = null; } }),
    ];
  }

  shot(name: CameraShot, options: ShotOptions = {}): void {
    this.current = name as ShotName;
    const reacting = REACTIONS.has(name);
    if (reacting) this.reaction = { name, options };
    this.pending = null;
    this.since = 0;
    this.met = false;
    this.i.linger = 0;
    // The kick is not over for the eyes: stay on the ball for a moment, then cut to whoever celebrates.
    if (reacting && this.i.stage === 'reaction' && GAMEPLAY.has(this.active)) {
      this.pending = { name, options };
      if (options.subject) this.watch(options.subject);
      return;
    }
    this.begin(name, options);
  }

  shake(trauma: number): void { this.trauma = Math.min(1, this.trauma + trauma); }
  punch(deg: number): void { this.punched = deg; this.punchAge = 0; }
  setAspect(aspect: number): void {
    if (aspect === this.i.aspect) return;
    this.i.aspect = aspect;
    this.reshaped = true;
  }

  update(context: FrameContext): void {
    const { i } = this;
    const settings = this.getSettings();
    const { dt, realDt } = context;
    i.calm = settings.reducedMotion;
    i.dt = dt;
    i.snap = context.snapshot;
    i.pressure = context.pressure;
    i.song = context.ceremony ?? null;
    if (i.snap) { i.foot = i.snap.kicker.foot === 'L' ? -1 : 1; i.ball.update(i.snap.ball.pos, dt); }
    i.lead.update(this.subject, dt);
    if (i.first && i.stage === 'final' && i.lead.speed === 0) { i.lead.v.x = this.stride.x; i.lead.v.z = this.stride.z; }
    this.turn();
    if (this.pending) {
      this.since += dt;
      i.linger += dt;
      const { name, options } = this.pending, cuts = reactionCuts(name as ShotName, this.decided, this.home);
      if (this.since >= cuts.act) {
        this.pending = null;
        i.linger = 0;
        this.begin(name, { ...options, blend: 0 });
      } else if (this.since >= cuts.stand) {
        if (this.active !== 'stand') this.begin('stand', { duration: cuts.act - cuts.stand });
        // Back on his mark, facing the goal: the way there was no run. Three frames later than he is, to be sure that he is there.
        if (!this.met && this.since >= cuts.again + 0.05) { this.met = true; i.lead.reset(); i.facing = Math.PI; }
      }
    }
    i.t += dt;
    SHOTS[this.active](this.frame, i);
    i.first = false;
    // A picture of another shape, or a cut inside the shot, does not continue the previous one: nothing to blend, no speed to keep.
    if (this.reshaped || i.jump) { this.blend = 0; this.cut = true; this.reshaped = false; i.jump = false; }
    this.move(realDt);
    // What stands before the near plane is not drawn: there is nothing to keep clear of.
    // Nor are the two of the last kick where it left them, once the champions celebrate.
    if (this.frame.near <= NEAR) keepClear(this.frame.pos, this.crowning ? null : i.snap, this.scratch);
    this.measure(realDt);
    this.operate(realDt, settings);
    this.drawn = true;
  }

  dispose(): void { for (const u of this.undo) u(); this.i.snap = null; this.pending = null; }

  private enter(stage: MatchStage): void {
    const before = this.i.stage;
    // A replay moves the scene elsewhere and back: remember how fast the performer was going.
    if (before === 'reaction') { this.stride.x = this.i.lead.v.x; this.stride.z = this.i.lead.v.z; }
    this.i.stage = stage;
    // Whoever skips the reaction is not made to see the rest of it.
    if (stage === 'between') this.pending = null;
    // The replay is over and the scene is back where it was: so is the camera.
    if (stage === 'between' && before === 'replay' && this.reaction) { this.begin(this.reaction.name, { ...this.reaction.options, blend: 0 }); this.current = this.active as ShotName; }
  }

  private begin(name: CameraShot, o: ShotOptions): void {
    const { i } = this;
    const same = name === this.active && GAMEPLAY.has(name);
    this.blend = o.blend ?? 0;
    this.blendTime = 0;
    if (o.subject) this.watch(o.subject);
    if (REACTIONS.has(name) && this.active !== name) i.facing = name === 'saveReaction' ? 0 : i.facing;
    // Coming from the splash (or from nothing) the menu opens on the ball; between menus it goes straight to its orbit.
    i.reveal = name === 'menuOrbit' && (this.blend === 0 || this.active === 'stadiumIntro' || this.active === 'splash');
    if (i.reveal) this.blend = 0;
    this.active = name;
    this.crowning = isCeremony(name);
    i.t = 0;
    // The walk-up only shows a face when it is told for how long.
    i.duration = o.duration ?? (name === 'walkup' ? 0 : 3);
    i.side = o.side ?? 1;
    i.first = true;
    if (!same) i.ball.reset();
    copyLensFrame(this.frame, this.from);
    copyLensFrame(this.speed, this.carry);
    this.cut = true;
    if (!this.drawn || i.calm) this.blend = 0;
  }

  private watch(subject: Vec3): void {
    if (subject === this.subject) return;
    this.subject = subject;
    this.i.lead.reset();
    // Shooters start facing the goal, keepers facing the pitch.
    this.i.facing = this.pending?.name === 'saveReaction' ? 0 : Math.PI;
  }

  /** A running player faces where he runs; hops and stumbles are slower than that. */
  private turn(): void {
    const { i } = this;
    const name = this.pending?.name ?? this.active;
    if (name === 'saveReaction') i.facing = 0;
    else if (name !== 'goalReaction') { if (name === 'missReaction' || name === 'walkup') i.facing = Math.PI; }
    else if (i.lead.speed > RUNNING) i.facing += wrap(Math.atan2(i.lead.v.x, i.lead.v.z) - i.facing) * (1 - Math.exp(-i.dt / 0.18));
  }

  /** Ease from the previous picture to the running shot, keeping the speed the camera had. */
  private move(dt: number): void {
    const { frame: to, from, carry } = this;
    if (this.blend > 0 && this.blendTime === 0 && !this.passable()) this.blend = 0;
    if (this.blend > 0) this.cut = false;
    this.blendTime += dt;
    if (this.blendTime >= this.blend) { this.blend = 0; return; }
    const k = ease(this.blendTime / this.blend);
    const coast = COAST * (1 - Math.exp(-this.blendTime / COAST));
    const p = to.pos, q = from.pos, v = carry.pos;
    p.x = mix(q.x + v.x * coast, p.x, k); p.y = mix(q.y + v.y * coast, p.y, k); p.z = mix(q.z + v.z * coast, p.z, k);
    to.yaw -= wrap(to.yaw - from.yaw - carry.yaw * coast) * (1 - k);
    to.pitch = mix(from.pitch + carry.pitch * coast, to.pitch, k);
    to.fov = mix(from.fov + carry.fov * coast, to.fov, k);
    to.focus = mix(from.focus, to.focus, k); to.blur = mix(from.blur, to.blur, k); to.range = mix(from.range, to.range, k);
    to.hand = mix(from.hand, to.hand, k); to.stature = mix(from.stature, to.stature, k);
  }

  /** Remember how fast the planned camera moves: the next blend starts at that speed. */
  private measure(dt: number): void {
    const { frame: to, last, speed } = this;
    if (dt <= 0) return;
    const h = this.cut ? 0 : 1 / dt;
    speed.pos.x = (to.pos.x - last.pos.x) * h; speed.pos.y = (to.pos.y - last.pos.y) * h; speed.pos.z = (to.pos.z - last.pos.z) * h;
    speed.yaw = wrap(to.yaw - last.yaw) * h; speed.pitch = (to.pitch - last.pitch) * h; speed.fov = (to.fov - last.fov) * h;
    copyLensFrame(to, last);
    this.cut = false;
  }

  /** A move is worth showing when it is short, looks the same way and goes through nothing. */
  private passable(): boolean {
    const a = this.from, b = this.frame, { snap } = this.i;
    const dx = b.pos.x - a.pos.x, dy = b.pos.y - a.pos.y, dz = b.pos.z - a.pos.z;
    if (dx * dx + dy * dy + dz * dz > LONGEST_MOVE * LONGEST_MOVE || Math.abs(wrap(b.yaw - a.yaw)) > 1.6) return false;
    for (let n = 1; n < 12; n++) {
      const k = n / 12;
      const x = a.pos.x + dx * k, y = a.pos.y + dy * k, z = a.pos.z + dz * k;
      if (goalDepth(x, y, z) > 0 || solidDepth(x, y, z) > 0) return false;
    }
    if (!snap) return true;
    const near = (who: Vec3): boolean => groundDistance(who, a.pos.x, a.pos.z, b.pos.x, b.pos.z) < 0.9;
    return !near(snap.keeper.chest) && !near(kickerBody(snap, this.scratch));
  }

  /** Slide whatever the ceremony shows out from under the numbers. The lens does not turn: its projection moves. */
  private makeRoom(dt: number, calm: boolean): void {
    const { camera, i } = this;
    const on = this.crowning && (this.left || (i.song !== null && i.song >= SONG.last));
    this.aside = !on ? 0 : calm ? 1 : Math.min(1, this.aside + dt / ASIDE.over);
    if (this.aside === 0) { camera.view = null; return; }
    const k = ease(this.aside), tall = i.aspect < 1;
    if (tall) camera.fov = fovOf(tangent(camera.fov) * mix(1, ASIDE.open, k));
    camera.setViewOffset(i.aspect, 1, tall ? 0 : -ASIDE.right * i.aspect * k, tall ? ASIDE.up * k : 0, i.aspect, 1);
  }

  /** Hands, impacts and lens: everything that is not planned. */
  private operate(dt: number, settings: Settings): void {
    const { camera, frame: f, lens } = this;
    this.clock += dt;
    const alive = settings.reducedMotion ? 0 : 1;
    const t = tangent(f.fov);
    const hand = f.hand * HAND * t * alive;
    const hit = this.trauma * this.trauma * SHAKE * t * settings.cameraShake * alive;
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const c = this.clock;
    // The lens tightens in a few hundredths and lets go slowly.
    this.punchAge += dt;
    const kick = this.punched * (f.fov / PUNCH_FOV) * alive * (Math.exp(-this.punchAge / 0.16) - Math.exp(-this.punchAge / 0.018));
    camera.position.set(f.pos.x, f.pos.y, f.pos.z);
    camera.rotation.set(
      f.pitch + hand * sway(c, 3) + hit * rattle(c, 1),
      f.yaw + hand * sway(c * 0.83, 11) + hit * rattle(c, 6),
      f.roll + hand * 0.6 * sway(c * 0.7, 19) + hit * 0.8 * rattle(c * 0.8, 9),
    );
    camera.fov = f.fov - kick;
    camera.aspect = this.i.aspect;
    camera.near = f.near;
    this.makeRoom(dt, alive === 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    lens.amount = f.blur;
    lens.distance = f.focus;
    lens.range = f.range;
    this.dof = f.blur > 0.02 ? lens : null;
  }
}

/** Create the camera director. */
export function createCameraDirector(camera: PerspectiveCamera, bus: EventBus, getSettings: () => Settings): CameraDirector {
  return new Director(camera, bus, getSettings);
}
