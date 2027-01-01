import { Group, Quaternion, Vector3, SkinnedMesh, type Object3D } from 'three';
import { ballInGlove, KeeperAnimator, KickerAnimator, ReactionDirector, type AnimReaction, type PoseExtras } from '../animations';
import type {
  CharacterLook, ClipName, FaceExpression, KickSetup, KickSnapshot, MatchSetup, MatchStage, QualitySettings, Side, Vec3,
} from '../core/contracts';
import { other } from '../gameplay/Shootout';
import { createSnapshot } from '../gameplay/snapshot';
import { SPOT } from '../core/constants';
import type { BallGrip } from './BallView';
import type { CharacterActor, CharacterFactory, FrameContext, GameSystem } from './viewContracts';

/** Where the menu hero stands: between the spot and the camera, looking away from the goal. */
export const HERO_SPOT: Readonly<Vec3> = { x: -0.9, y: 0, z: 13.4 };
/** Where the captain lifts the trophy. */
export const TROPHY_SPOT: Readonly<Vec3> = { x: 0, y: 0, z: 7.5 };

/** The gloves own the ball once the performance has faded in by one part in this many. */
const HAND_OVER = 8;

/** An actor plus the look it is wearing, so nobody is dressed twice in the same clothes. */
interface Slot { actor: CharacterActor; look: CharacterLook; hands: { L: Object3D | undefined; R: Object3D | undefined } }

/** Everything the cast needs to know about the running kick. */
export interface CastState {
  stage: MatchStage;
  stageTime: number;
  stageDuration: number;
  snapshot: KickSnapshot;
  keeperVisible: boolean;
}

/**
 * Casts and moves the footballers. Two kickers and two keepers are kept dressed (one per side) so changing ends never
 * waits for a shirt; a fifth actor plays the hero of the menus and the captain with the trophy.
 */
export class Actors implements GameSystem {
  readonly object = new Group();
  private readonly slots = new Map<string, Slot>();
  /** The same slots as a list: walking a map allocates. */
  private readonly everybody: Slot[] = [];
  private readonly kickerAnimator: KickerAnimator;
  private readonly keeperAnimator: KeeperAnimator;
  private readonly reactions: ReactionDirector;
  private readonly extras: PoseExtras = { nerves: 0, time: 0, reaction: null };
  private readonly menuSnapshot: KickSnapshot = createSnapshot();
  private readonly points = { kicker: new Vector3(0, 1.2, 14), keeper: new Vector3(0, 1.1, 0), hand: new Vector3() };
  private setup: MatchSetup | null = null;
  private shooter: Side = 'home';
  private state: CastState | null = null;
  private reactionTime = -1;
  private hero: CharacterLook | null = null;
  private heroClip: ClipName = 'portrait_idle';
  private heroFace: FaceExpression = 'focus';
  private heroYaw = 0;
  private heroTime = 0;
  private readonly heroLook: Vec3 = { x: 0, y: 1.6, z: 18 };
  private trophyTime = -1;
  /** The ball in the gloves of a keeper who has caught it, once the kick is over. */
  private readonly grip: BallGrip = { position: new Vector3(), turn: new Quaternion(), weight: 0 };
  private carrying = false;
  /** Turn of the hand when it took the ball, inverted. */
  private readonly taken = new Quaternion();
  private readonly glove = { a: new Vector3(), b: new Vector3() };

  private readonly knees: Vec3 = { x: 0, y: 0, z: 0 };
  /** The knees of the scorer have just reached the turf: where, and how many seconds he slides. */
  onSlide: ((pos: Vec3, seconds: number) => void) | null = null;

  /** The shooters, apart from the rest: some pictures draw them larger than life. */
  private readonly takers = new Group();

  constructor(private readonly factory: CharacterFactory, private readonly quality: QualitySettings) {
    this.kickerAnimator = new KickerAnimator(factory.markers);
    this.keeperAnimator = new KeeperAnimator(factory.markers);
    this.reactions = new ReactionDirector(factory.markers);
    this.object.name = 'actors';
    this.object.add(this.takers);
  }

  // ── Casting ──

  /** Dress everybody for a match, or clear the pitch with null. */
  setMatch(setup: MatchSetup | null): void {
    this.setup = setup;
    this.state = null;
    this.reactionTime = -1;
    this.trophyTime = -1;
    if (!setup) return;
    this.shooter = setup.firstShooter;
    for (const side of ['home', 'away'] as const) {
      this.dress(`keeper-${side}`, setup[side].players.keeper);
      this.dress(`kicker-${side}`, setup[side].players.kickers[0]!);
    }
  }

  /** Bring on the two players of this kick. */
  setKick(kick: KickSetup): void {
    if (!this.setup) return;
    this.shooter = kick.shooter;
    this.reactionTime = -1;
    this.dress(`kicker-${kick.shooter}`, this.kickerOf(kick.shooter, kick.round));
  }

  /** Dress the shooter of the following kick while nobody is looking at him. */
  prepareNext(kick: KickSetup): void {
    if (!this.setup) return;
    const index = kick.index + 1;
    const side = other(kick.shooter);
    this.dress(`kicker-${side}`, this.kickerOf(side, Math.floor(index / 2) + 1));
  }

  /** The kick is over: choose who celebrates and who suffers. */
  react(snapshot: KickSnapshot, importance: number, decisive: boolean, seed: number): void {
    const keeperSize = this.slots.get(`keeper-${other(this.shooter)}`)?.look.height;
    this.reactions.begin(snapshot, { importance, decisive, seed, celebration: this.favourite(), keeperSize, hostile: this.shooter === 'away' });
    this.reactionTime = 0;
  }

  /** Celebration chosen by the player, when it is the captain who has just taken the kick. */
  private favourite(): ClipName | null {
    const { setup, shooter } = this;
    if (!setup?.captain || setup.humans.length !== 1 || setup.humans[0] !== shooter) return null;
    return this.slots.get(`kicker-${shooter}`)?.look === setup[shooter].players.kickers[0] ? setup.captain.celebration : null;
  }

  /** Jump the performance to a given moment (coming back from a replay). */
  resumeReaction(at: number): void { if (this.reactionTime >= 0) this.reactionTime = Math.max(this.reactionTime, at); }

  /** Start the trophy ceremony with the winning captain. */
  celebrateTrophy(captain: CharacterLook): void { this.dress('hero', captain); this.trophyTime = 0; }

  // ── Menu hero ──

  /** Dress the menu hero; null hides him. */
  setHero(look: CharacterLook | null, clip: ClipName = 'portrait_idle', face: FaceExpression = 'focus'): void {
    if (clip !== this.heroClip) this.heroTime = 0;
    this.hero = look;
    this.heroClip = clip;
    this.heroFace = face;
    if (look) this.dress('hero', look);
  }

  /** Rotate the hero by a drag, radians. */
  turnHero(delta: number): void { this.heroYaw += delta; }

  // ── Per frame ──

  /** Hand over the state of the kick; null in menus. */
  setState(state: CastState | null): void { this.state = state; }

  update(frame: FrameContext): void {
    for (const s of this.everybody) s.actor.setVisible(false);
    // Hands, feet and looks are solved in the real world.
    this.enlarge(1);
    this.takers.updateWorldMatrix(false, false);
    const e = this.extras;
    e.time = frame.time;
    const held = this.carrying;
    this.carrying = false;
    if (this.trophyTime >= 0) this.playTrophy(frame);
    else if (this.state) this.playKick(this.state, frame, held);
    else if (this.hero) this.playHero(frame);
  }

  /** Chest height point of whoever matters: used by the camera. */
  subject(who: 'kicker' | 'keeper'): Vec3 { return who === 'kicker' ? this.points.kicker : this.points.keeper; }

  /** Where the visible gloves carry the ball, or null while the simulation says it all: in play and in replays. */
  get ballGrip(): BallGrip | null { return this.carrying ? this.grip : null; }

  /** Midpoint of the captain's hands and whether the trophy is in them. */
  trophyGrip(out: Vector3): boolean {
    out.copy(this.points.hand);
    return this.trophyTime >= Number(this.factory.markers.trophy_lift?.lift ?? 0) * 0.35;
  }

  dispose(): void {
    for (const { actor } of this.everybody) {
      actor.object.removeFromParent();
      // The renderer gives every skeleton a bone texture, which nobody else frees. Disposing it twice is harmless.
      actor.object.traverse((o) => { if (o instanceof SkinnedMesh) o.skeleton.dispose(); });
      actor.dispose();
    }
    this.slots.clear();
    this.everybody.length = 0;
  }

  /** Draw the shooters `k` times their size, grown from the spot so that the boot still meets the ball. After `update`, which poses them as they are. */
  enlarge(k: number): void {
    this.takers.scale.setScalar(k);
    this.takers.position.set(SPOT.x * (1 - k), 0, SPOT.z * (1 - k));
  }

  private playKick(s: CastState, frame: FrameContext, held: boolean): void {
    const kicker = this.slots.get(`kicker-${this.shooter}`);
    const keeper = this.slots.get(`keeper-${other(this.shooter)}`);
    const acting = s.stage === 'reaction' || s.stage === 'between' || s.stage === 'final';
    // A new kick has begun: what followed the last one is over.
    if (!acting && s.stage !== 'replay') this.reactionTime = -1;
    if (acting && this.reactionTime >= 0) {
      const before = this.reactionTime;
      this.reactionTime += frame.dt;
      const seconds = this.reactions.slide(before, this.reactionTime, this.knees);
      if (seconds > 0) this.onSlide?.({ ...this.knees }, seconds);
    }
    const e = this.extras;
    if (kicker) {
      e.nerves = Math.max(0, frame.pressure * 1.25 - 0.2);
      e.reaction = null;
      if (s.stage === 'walkup' && s.stageDuration > 0) e.reaction = this.reactions.walkup(s.stageTime, s.stageDuration, s.snapshot.kicker.foot);
      else if (acting && this.reactionTime >= 0) e.reaction = this.reactions.kicker(this.reactionTime);
      kicker.actor.applyPose(this.kickerAnimator.pose(s.snapshot, e), frame.time);
      kicker.actor.setVisible(true);
      kicker.actor.getPoint('chest', this.points.kicker);
    }
    if (keeper && s.keeperVisible) {
      e.nerves = frame.pressure * 0.6;
      e.reaction = acting && this.reactionTime >= 0 ? this.reactions.keeper(this.reactionTime) : null;
      keeper.actor.applyPose(this.keeperAnimator.pose(s.snapshot, e), frame.time);
      keeper.actor.setVisible(true);
      keeper.actor.getPoint('chest', this.points.keeper);
      if (e.reaction?.ball && s.snapshot.ball.held) this.carry(keeper, e.reaction, held);
    }
  }

  /** The ball goes where the gloves really are, whatever the size of the keeper and whatever blend his arms are in. */
  private carry(keeper: Slot, r: AnimReaction, held: boolean): void {
    const { L, R } = keeper.hands;
    if (!L || !R) return;
    const { a, b } = this.glove, left = r.gripL ?? 1, right = r.gripR ?? 1;
    L.updateWorldMatrix(true, false);
    R.updateWorldMatrix(true, false);
    ballInGlove(L.matrixWorld.elements, 'L', a);
    ballInGlove(R.matrixWorld.elements, 'R', b);
    this.grip.position.copy(b).lerp(a, left / Math.max(left + right, 1e-3));
    // The gloves have closed around the simulated ball before he moves: they are within 3 cm of it, so the hand-over is quick.
    this.grip.weight = Math.min(1, (r.blend ?? 1) * HAND_OVER);
    R.getWorldQuaternion(this.grip.turn);
    if (!held) this.taken.copy(this.grip.turn).invert();
    this.grip.turn.multiply(this.taken);
    this.carrying = true;
  }

  private playHero(frame: FrameContext): void {
    const slot = this.slots.get('hero');
    if (!slot) return;
    this.heroTime += frame.dt;
    const reaction = this.reactions.portrait(this.heroTime, HERO_SPOT, this.heroYaw, this.heroFace);
    if (this.heroClip !== 'portrait_idle') {
      const m = this.factory.markers[this.heroClip];
      reaction.clip = this.heroClip;
      reaction.t = this.heroTime % (m?.duration ?? 1);
      reaction.face = 'joy';
    }
    this.extras.nerves = 0;
    this.extras.reaction = reaction;
    const pose = this.kickerAnimator.pose(this.menuSnapshot, this.extras);
    // Eyes on the camera: a menu hero looks at the player.
    const cam = frame.camera.position;
    this.heroLook.x = cam.x; this.heroLook.y = cam.y + 0.25; this.heroLook.z = cam.z;
    pose.lookAt = this.heroLook;
    pose.lookWeight = 0.55;
    slot.actor.applyPose(pose, frame.time);
    slot.actor.setVisible(true);
  }

  private playTrophy(frame: FrameContext): void {
    const slot = this.slots.get('hero');
    if (!slot) return;
    this.trophyTime += frame.dt;
    this.extras.nerves = 0;
    this.extras.reaction = this.reactions.trophy(this.trophyTime, TROPHY_SPOT, 0);
    slot.actor.applyPose(this.kickerAnimator.pose(this.menuSnapshot, this.extras), frame.time);
    slot.actor.setVisible(true);
    slot.actor.getPoint('handMid', this.points.hand);
  }

  private kickerOf(side: Side, round: number): CharacterLook {
    const list = this.setup![side].players.kickers;
    return list[(round - 1) % list.length]!;
  }

  private dress(key: string, look: CharacterLook): void {
    const slot = this.slots.get(key);
    if (!slot) {
      const actor = this.factory.create(look, this.quality);
      actor.setVisible(false);
      (key.startsWith('kicker') ? this.takers : this.object).add(actor.object);
      const hand = (side: 'L' | 'R'): Object3D | undefined => actor.object.getObjectByName(`hand_${side}`);
      const fresh = { actor, look, hands: { L: hand('L'), R: hand('R') } };
      this.slots.set(key, fresh);
      this.everybody.push(fresh);
    } else if (slot.look !== look) {
      slot.actor.setLook(look);
      slot.look = look;
    }
  }
}

