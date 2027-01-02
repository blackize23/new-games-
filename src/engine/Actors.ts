import { Group, Quaternion, Vector3, SkinnedMesh, type Object3D } from 'three';
import { ballInGlove, KeeperAnimator, KickerAnimator, ReactionDirector, type AnimReaction, type PoseExtras } from '../animations';
import type {
  CharacterLook, ClipName, FaceExpression, KickSetup, KickSnapshot, MatchSetup, MatchStage, QualitySettings, Side, Vec3,
} from '../core/contracts';
import type { CeremonyPoint } from '../ceremony/marks';
import { isCupFinal } from '../gameplay/pressure';
import { other } from '../gameplay/Shootout';
import { createSnapshot } from '../gameplay/snapshot';
import { BALL, SPOT } from '../core/constants';
import type { BallGrip } from './BallView';
import { CAST_SIZE, CeremonyCast, type CupState } from './CeremonyCast';
import type { CharacterActor, CharacterFactory, FrameContext, GameSystem } from './viewContracts';

/** Where the menu hero stands: between the spot and the camera, looking away from the goal. His studs are in the turf: the lens lies on the grass. */
export const HERO_SPOT: Readonly<Vec3> = { x: -0.9, y: -0.022, z: 13.4 };
/** Where the cup of the menus stands. */
export const TROPHY_SPOT: Readonly<Vec3> = { x: 0, y: 0, z: 7.5 };

/**
 * Goalkeepers are drawn this many times their own size, asked for by the user: eleven metres away, the man to beat looked small in his goal. Only the
 * picture grows. What he reaches is decided by the simulation, and his gloves go to the ball whatever the length of his arms.
 */
export const KEEPER_STATURE = 1.15;

/** The gloves own the ball once the performance has faded in by one part in this many. */
const HAND_OVER = 8;

const ORIGIN = new Vector3();

/** An actor plus the look it is wearing, so nobody is dressed twice in the same clothes. `wrists`: where the hands hang from the arms at rest. */
interface Slot { actor: CharacterActor; look: CharacterLook; hands: { L: Object3D | undefined; R: Object3D | undefined }; wrists: { L: Vector3; R: Vector3 } }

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
 * waits for a shirt; a fifth actor plays the hero of the menus. In the final of a cup the whole team of the player is dressed
 * from the start, because it may have something to celebrate (`CeremonyCast`).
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
  /** Slots of the kickers of each side: one that changes his shirt, or a team in the final of a cup. And the one who is shooting. */
  private readonly squad: Record<Side, string[]> = { home: [], away: [] };
  private readonly taker: Record<Side, string> = { home: 'kicker-home', away: 'kicker-away' };
  /** Somebody of the cast whom the graphics card has not met yet, as an index of `everybody`. */
  private unmet = Infinity;
  private readonly cast: CeremonyCast;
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
    this.cast = new CeremonyCast(factory.markers);
    this.object.name = 'actors';
    this.object.add(this.takers);
  }

  // ── Casting ──

  /** Dress everybody for a match, or clear the pitch with null. */
  setMatch(setup: MatchSetup | null): void {
    this.setup = setup;
    this.state = null;
    this.reactionTime = -1;
    this.cast.dismiss();
    this.unmet = Infinity;
    if (!setup) return;
    this.shooter = setup.firstShooter;
    for (const side of ['home', 'away'] as const) {
      const { keeper, kickers } = setup[side].players, squad = this.squad[side];
      this.dress(`keeper-${side}`, { ...keeper, height: keeper.height * KEEPER_STATURE });
      // Behind the curtain, all of them at once: nobody is going to wait for a shirt on the way to the cup.
      const men = isCupFinal(setup) && setup.humans.includes(side) ? Math.min(kickers.length, CAST_SIZE[this.quality.tier] - 1) : 1;
      squad.length = 0;
      for (let i = 0; i < men; i++) { squad.push(`kicker-${side}${i || ''}`); this.dress(squad[i]!, kickers[i]!); }
      this.taker[side] = squad[0]!;
      for (const k of [`keeper-${side}`, squad[0]!]) this.slots.get(k)!.actor.setFine(true);
      if (men > 1) this.unmet = 0;
    }
  }

  /** Bring on the two players of this kick. */
  setKick(kick: KickSetup): void {
    if (!this.setup) return;
    this.shooter = kick.shooter;
    this.reactionTime = -1;
    this.bring(kick.shooter, kick.round);
  }

  /** Dress the shooter of the following kick while nobody is looking at him. */
  prepareNext(kick: KickSetup): void {
    if (!this.setup) return;
    const index = kick.index + 1;
    const side = other(kick.shooter);
    this.bring(side, Math.floor(index / 2) + 1);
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
    return this.slots.get(this.taker[shooter])?.look === setup[shooter].players.kickers[0] ? setup.captain.celebration : null;
  }

  /** Jump the performance to a given moment (coming back from a replay). */
  resumeReaction(at: number): void { if (this.reactionTime >= 0) this.reactionTime = Math.max(this.reactionTime, at); }

  // ── Menu hero ──

  /** Dress the menu hero; null hides him. */
  setHero(look: CharacterLook | null, clip: ClipName = 'portrait_idle', face: FaceExpression = 'focus'): void {
    if (clip !== this.heroClip) this.heroTime = 0;
    this.hero = look;
    this.heroClip = clip;
    this.heroFace = face;
    if (look) { this.dress('hero', look); this.slots.get('hero')!.actor.setFine(true); }
  }

  /** Rotate the hero by a drag, radians. */
  turnHero(delta: number): void { this.heroYaw += delta; }

  // ── Per frame ──

  /** Hand over the state of the kick; null in menus. */
  setState(state: CastState | null): void { this.state = state; }

  update(frame: FrameContext): void {
    for (const s of this.everybody) {
      s.actor.setVisible(false);
      // Clips turn the hands and never move them: what the last grip moved goes back by hand.
      s.hands.L?.position.copy(s.wrists.L);
      s.hands.R?.position.copy(s.wrists.R);
    }
    // Hands, feet and looks are solved in the real world.
    this.enlarge(1);
    this.takers.updateWorldMatrix(false, false);
    const e = this.extras;
    e.time = frame.time;
    const held = this.carrying;
    this.carrying = false;
    if (this.state?.stage === 'trophy' && typeof frame.ceremony === 'number') this.celebrate(this.state.snapshot, frame.ceremony);
    else if (this.state) this.playKick(this.state, frame, held);
    else if (this.hero) this.playHero(frame);
    this.introduce();
  }

  /** Chest height point of whoever matters: used by the camera. */
  subject(who: 'kicker' | 'keeper'): Vec3 { return who === 'kicker' ? this.points.kicker : this.points.keeper; }

  /** Where the visible gloves carry the ball, or null while the simulation says it all: in play and in replays. */
  get ballGrip(): BallGrip | null { return this.carrying ? this.grip : null; }

  /** Live point of the ceremony of the champions, always the same object. */
  ceremonyPoint(name: CeremonyPoint): Vec3 { return this.cast.point(name); }

  /** The cup of the ceremony. */
  get cup(): Readonly<CupState> { return this.cast.cup; }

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
    const kicker = this.slots.get(this.taker[this.shooter]);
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
    this.close(L, a, left * this.grip.weight);
    this.close(R, b, right * this.grip.weight);
    R.getWorldQuaternion(this.grip.turn);
    if (!held) this.taken.copy(this.grip.turn).invert();
    this.grip.turn.multiply(this.taken);
    this.carrying = true;
  }

  /**
   * The clips hold the ball with the hands of an average man. Those of a bigger one are further apart while the ball is the same: bring the glove whose
   * ball would lie at `mine` to the one they share. It is a few centimetres, inside the cuff.
   */
  private close(hand: Object3D, mine: Vector3, weight: number): void {
    const arm = hand.parent!, to = mine.subVectors(this.grip.position, mine).multiplyScalar(weight);
    to.x += hand.matrixWorld.elements[12]!; to.y += hand.matrixWorld.elements[13]!; to.z += hand.matrixWorld.elements[14]!;
    hand.position.copy(arm.worldToLocal(to));
    hand.updateWorldMatrix(false, true);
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

  /** The side of whoever decided the last kick has the pitch for itself. */
  private celebrate(snapshot: KickSnapshot, song: number): void {
    if (!this.cast.ready) this.crown(snapshot);
    this.cast.play(song);
    const { ball } = snapshot;
    if (!ball.held || !this.cast.ready) return;
    // The keeper who caught the last one has thrown it away: it lies where it fell.
    this.grip.position.set(ball.pos.x, BALL.radius, Math.max(ball.pos.z, 0.6));
    this.grip.turn.identity();
    this.grip.weight = 1;
    this.carrying = true;
  }

  /** Give everybody his part. They are all dressed since the match began. */
  private crown({ outcome }: KickSnapshot): void {
    const { setup, shooter } = this;
    if (!setup || !outcome) return;
    const side = outcome.scored ? shooter : other(shooter), keeper = `keeper-${side}`;
    const keys = [...this.squad[side], keeper], slots = keys.map((k) => this.slots.get(k)!);
    const captain = Math.max(0, slots.findIndex((s) => s.look === setup[side].players.kickers[0]));
    this.renumber(keys, slots[captain]!.look.number, [setup[side].players.keeper, ...setup[side].players.kickers]);
    const hero = keys.indexOf(outcome.scored ? this.taker[side] : keeper);
    // Ten men round a cup: detail only for the two that the cameras look for.
    slots.forEach((s, i) => s.actor.setFine(i === hero || i === captain));
    this.cast.assemble({
      men: slots.map((s) => s.actor), hero, captain, scored: outcome.scored,
      celebration: hero === captain && setup.captain && setup.humans.length === 1 ? setup.captain.celebration : null,
    });
  }

  /** A person gives his captain any number, also one that a team-mate has worn all match: side by side on the pitch, that one takes a free number. */
  private renumber(keys: readonly string[], captain: number, club: readonly CharacterLook[]): void {
    for (const key of keys) {
      const { look } = this.slots.get(key)!;
      if (look === club[1] || look.number !== captain) continue;
      let number = 2;
      while (club.some((c) => c.number === number)) number++;
      this.dress(key, { ...look, number });
    }
  }

  /** The first time that somebody is drawn his shirt travels to the graphics card. One man per frame does it far under the turf while the match begins. */
  private introduce(): void {
    if (this.unmet >= this.everybody.length) return;
    const { actor } = this.everybody[this.unmet++]!;
    if (actor.object.visible) return;
    actor.object.position.set(0, -60, 0);
    actor.setVisible(true);
  }

  private kickerOf(side: Side, round: number): CharacterLook {
    const list = this.setup![side].players.kickers;
    return list[(round - 1) % list.length]!;
  }

  /** The shooter of a round steps up. In a final he is already dressed, or takes the shirt of whoever shot longest ago, never the captain's. */
  private bring(side: Side, round: number): void {
    const look = this.kickerOf(side, round), squad = this.squad[side];
    let key = squad.find((k) => this.slots.get(k)?.look === look);
    if (!key) {
      key = squad[squad.length > 1 ? 1 : 0]!;
      this.dress(key, look);
    }
    // The captain stays first and the one who steps up goes last, so the second of the list is the one who shot longest ago.
    if (key !== squad[0]) { squad.splice(squad.indexOf(key), 1); squad.push(key); }
    // One detailed shooter per side: his team-mates are far away or out of sight.
    for (const k of squad) this.slots.get(k)!.actor.setFine(k === key);
    this.taker[side] = key;
  }

  private dress(key: string, look: CharacterLook): void {
    const slot = this.slots.get(key);
    if (!slot) {
      const actor = this.factory.create(look, this.quality);
      actor.setVisible(false);
      (key.startsWith('kicker') ? this.takers : this.object).add(actor.object);
      const hand = (side: 'L' | 'R'): Object3D | undefined => actor.object.getObjectByName(`hand_${side}`);
      const hands = { L: hand('L'), R: hand('R') };
      const fresh = { actor, look, hands, wrists: { L: new Vector3().copy(hands.L?.position ?? ORIGIN), R: new Vector3().copy(hands.R?.position ?? ORIGIN) } };
      this.slots.set(key, fresh);
      this.everybody.push(fresh);
    } else if (slot.look !== look) {
      slot.actor.setLook(look);
      slot.look = look;
    }
  }
}

