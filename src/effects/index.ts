import { Color, Group, Vector3, Vector4 } from 'three';
import type { GoalPart, KeeperState, KickOutcome, MatchSetup, MatchStage, QualitySettings, Settings, ShotStyle, Side, TimingQuality, TouchKind, Vec3 } from '../core/contracts';
import { BALL } from '../core/constants';
import type { EventBus } from '../core/EventBus';
import type { EffectsView, FrameContext } from '../engine/viewContracts';
import { Dice } from './ballistics';
import { calm } from './calm';
import { festive, planParty, type Party } from './celebration';
import { Contacts, GOAL_CLASS, type GoalClass, type Studio } from './contacts';
import type { Guard } from './pool';
import { SolidField } from './solids';
import { SpriteField } from './sprites';
import { Streamers } from './streamers';
import { BallTrail } from './trail';
import { CALM, NET, PARTY } from './tuning';

export { createFeedback, type FeedbackDeps } from './feedback';

type CueKind = 'strike' | 'step' | 'dive' | 'land' | 'touch' | 'post' | 'net' | 'goal' | 'bounce' | 'splash' | 'slide';
/** One contact of the kick, remembered so the replay can throw the same turf at the same instant. */
interface Cue {
  kind: CueKind;
  /** Simulation time, NaN until the frame that shows it. */
  time: number;
  pos: Vec3;
  dir: Vec3;
  force: number;
  timing: TimingQuality; style: ShotStyle; touch: TouchKind; part: GoalPart; worth: GoalClass;
}
const createCue = (): Cue => ({ kind: 'step', time: NaN, pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: -1 }, force: 0, timing: 'good', style: 'placed', touch: 'parry', part: 'bar', worth: GOAL_CLASS.routine });

/** Contacts remembered per kick. Steps, strike, touches, net and bounces of one penalty stay well below. */
const CUES = 36;
/** Slots for marks on the grass. */
const MARKS = 8;
/** Slowest the dust may move while a hit-stop freezes the world: a held breath, not a hang. */
const CREEP = 0.05;
/** A camera that moves this far in one frame has cut to another shot, metres. */
const CUT = 2.5;
/** Radius that nothing may cover around the face of the keeper, metres. */
const FACE = 0.19;
/** Seconds in which the ball may bounce between two gloves and still be one save. */
const ONE_TOUCH = 0.25;
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * Every effect in the world: four draw calls at most, no work on the CPU between contacts. Contacts arrive from the bus,
 * are shown in the same frame and are played again, identical, when the replay passes over them.
 */
class Effects implements EffectsView {
  readonly object = new Group();
  private readonly guard: Guard = { ball: { value: new Vector4(0, 0, 1, 0) }, face: { value: new Vector4(0, 0, 1, 0) } };
  private readonly studio: Studio;
  private readonly contacts: Contacts;
  private readonly trail = new BallTrail(this.guard);
  private readonly cues = Array.from({ length: CUES }, createCue);
  private count = 0;
  /** Cues already shown (live) or passed (replay). */
  private shown = 0;
  /** Presentation clock and impact clock, seconds. */
  private readonly now = new Float64Array(2);
  private stage: MatchStage = 'intro';
  private replaying = false;
  private last = NaN;
  /** Side spin of the last strike, rad/s: the trail winds with it. */
  private curl = 0;
  private setup: MatchSetup | null = null;
  private shooter: Side = 'home';
  private outcome: KickOutcome | null = null;
  private winning = false;
  /** Ball in the last picture, position and velocity: where it was going before anything touched it. */
  private readonly before = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } };
  private touchedAt = -Infinity;
  // Celebration in progress.
  private readonly party: Party = { cannons: 0, rain: 0, streamers: 0 };
  private readonly colorA = new Color();
  private readonly colorB = new Color();
  private readonly shellA = new Color();
  private readonly shellB = new Color();
  private asked = -1;
  private fuse = -1;
  private raining = 0;
  /** Seconds left in which a cut of the camera takes the paper along. */
  private airborne = 0;
  private readonly eye = new Vector3();
  /** The camera has cut to another shot since the stage began. */
  private away = false;
  private drip = 0;
  private filled = true;
  private shells = -1;
  private shellClock = 0;
  private readonly scratch = new Vector3();
  /** Primary colour of the club that celebrates. */
  private winner = '';
  private readonly undo: (() => void)[];

  constructor(bus: EventBus, private readonly quality: QualitySettings, private readonly getSettings: (() => Settings) | undefined) {
    const n = quality.particles;
    this.studio = {
      solids: new SolidField(n, this.guard), sprites: new SpriteField(Math.round(n * 0.55) + 70, MARKS, this.guard), streamers: new Streamers(Math.round(8 + n / 40), this.guard),
      dice: new Dice(), density: 1, calm: false,
    };
    this.contacts = new Contacts(this.studio);
    this.object.name = 'effects';
    this.object.add(this.studio.solids.mesh, this.studio.streamers.mesh, this.trail.mesh, this.studio.sprites.mesh);
    this.undo = [
      bus.on('match:start', (s) => { this.setup = s; }),
      bus.on('match:kickSetup', (k) => {
        this.shooter = k.shooter;
        this.winning = k.matchPoint === 'score-wins' || k.matchPoint === 'both';
        this.outcome = null;
        this.touchedAt = -Infinity;
        this.forget();
      }),
      bus.on('match:stage', (e) => this.enter(e.stage)),
      bus.on('kick:footstep', (e) => { this.note('step', e.pos, null, e.strength); }),
      bus.on('kick:strike', (e) => {
        const c = this.note('strike', e.pos, e.solution.velocity, e.solution.power01);
        if (!c) return;
        c.timing = e.solution.timing;
        c.style = e.solution.style;
        this.curl = e.solution.spin.y;
      }),
      bus.on('keeper:dive', (e) => { this.note('dive', { x: e.target.x, y: e.target.y, z: 0 }, null, 1); }),
      bus.on('keeper:land', (e) => { this.note('land', e.pos, null, e.strength); }),
      bus.on('keeper:touch', (e) => {
        const again = this.last - this.touchedAt < ONE_TOUCH;
        this.touchedAt = this.last;
        const c = again ? null : this.note('touch', e.pos, null, e.speed / 26);
        if (!c) return;
        c.touch = e.kind;
        this.centre(c.pos);
      }),
      bus.on('ball:post', (e) => { const c = this.note('post', e.pos, null, e.speed / 26); if (c) c.part = e.part; }),
      bus.on('ball:bounce', (e) => { if (e.speed > 1.6) this.note('bounce', e.pos, null, e.speed / 9); }),
      bus.on('ball:splash', (e) => { this.note('splash', e.pos, null, clamp01(e.speed / 20)); }),
      bus.on('ball:net', (e) => {
        const speed = Math.hypot(e.vel.x, e.vel.y, e.vel.z);
        if (speed > NET.minSpeed) this.note('net', e.pos, e.vel, (speed - NET.minSpeed) / (NET.fullSpeed - NET.minSpeed));
      }),
      bus.on('kick:outcome', (o) => {
        this.outcome = o;
        // It is a goal when the whole ball is over the line: its centre is one radius behind it.
        const c = o.scored ? this.note('goal', { x: o.at.x, y: o.at.y, z: -BALL.radius }, null, o.speedKmh / 100) : null;
        if (!c) return;
        c.worth = this.winning ? GOAL_CLASS.decisive : o.topCorner ? GOAL_CLASS.corner : GOAL_CLASS.routine;
        c.timing = o.timing;
      }),
      bus.on('kicker:slide', (e) => { this.note('slide', e.pos, null, 1); }),
    ];
  }

  /**
   * A celebration in club colours. How big it is follows from the moment: the staging asks after every goal, and a routine
   * one only gets a handful of paper.
   */
  confetti(primary: string, secondary: string, amount: number): void {
    this.winner = primary;
    festive(this.colorA.set(primary));
    festive(this.colorB.set(secondary));
    this.asked = clamp01(amount);
  }

  /** Shells over the stands for a title. They open one after the other for as long as the ceremony lasts. */
  fireworks(primary: string, secondary: string): void {
    festive(this.shellA.set(primary));
    festive(this.shellB.set(secondary));
    this.shells = 0;
    this.shellClock = 0;
  }

  reset(): void {
    this.forget();
    this.asked = -1; this.fuse = -1; this.raining = 0; this.airborne = 0; this.shells = -1; this.outcome = null;
    this.wipe();
  }

  update(frame: FrameContext): void {
    const { solids, sprites, streamers } = this.studio;
    const snap = frame.snapshot;
    if (this.getSettings) calm.on = this.getSettings().reducedMotion;
    this.studio.calm = calm.on;
    this.studio.density = Math.min(1.3, 0.55 + this.quality.particles / 1400) * (calm.on ? CALM : 1);
    // A replay slows the recorded time, not the presentation clock: the dust must follow the ball.
    const passed = snap ? snap.time - this.last : 0;
    const step = this.replaying && passed > 0 ? Math.min(passed, frame.realDt) : frame.dt;
    const { now } = this;
    now[0]! += Math.max(step, frame.realDt * CREEP);
    now[1]! += frame.realDt;
    solids.tick(now);
    sprites.tick(now);
    streamers.tick(now);

    // The stage changes one picture before the recording: it has begun when time runs backwards.
    if (this.replaying && snap && passed < 0) this.startReplay(snap.time);
    for (let i = this.shown; i < this.count; i++) {
      const cue = this.cues[i]!;
      if (this.replaying) { if (!snap || cue.time > snap.time) break; } else cue.time = snap ? snap.time : 0;
      this.play(cue, i, snap?.keeper.x ?? 0);
      this.shown = i + 1;
    }
    if (snap) {
      const { ball } = snap;
      if (ball.inNet || ball.held || snap.keeper.touch !== null) this.trail.end();
      this.trail.update(snap.time, ball.pos, step);
      this.last = snap.time;
      const { pos, vel } = this.before;
      pos.x = ball.pos.x; pos.y = ball.pos.y; pos.z = ball.pos.z;
      vel.x = ball.vel.x; vel.y = ball.vel.y; vel.z = ball.vel.z;
      const p = this.scratch.set(ball.pos.x, ball.pos.y, ball.pos.z).applyMatrix4(frame.camera.matrixWorldInverse);
      // While the ball matters nothing may cover it; once the camera has gone to the players, nothing may cover them.
      const party = this.stage === 'final' || this.stage === 'trophy' || (this.stage === 'reaction' && this.away);
      this.guard.ball.value.set(p.x, p.y, p.z, party ? -1 : snap.phase !== 'ready' ? 1 : 0);
      this.keepFaceClear(snap.keeper, frame);
    } else { this.trail.clear(); this.last = NaN; this.guard.ball.value.w = 0; this.guard.face.value.w = 0; }
    this.celebrate(frame);
    solids.commit(now);
    sprites.commit(now);
    streamers.commit(now);
  }

  dispose(): void {
    for (const u of this.undo) u();
    this.studio.solids.dispose();
    this.studio.sprites.dispose();
    this.studio.streamers.dispose();
    this.trail.dispose();
  }

  // ── Contacts ──

  private enter(stage: MatchStage): void {
    const from = this.stage;
    this.stage = stage;
    this.away = false;
    if (stage === 'replay') { this.replaying = true; return; }
    if (from !== 'replay') return;
    // Back to the present: only what lies on the grass is still there.
    this.replaying = false;
    this.wipe();
    this.leaveMarks(Infinity);
    this.shown = this.count;
  }

  /** Turn a point on the glove into the centre of the ball that touches it, on the path the ball was flying. */
  private centre(at: Vec3): void {
    const { pos: p, vel: v } = this.before;
    const dx = p.x - at.x, dy = p.y - at.y, dz = p.z - at.z;
    const speed = v.x * v.x + v.y * v.y + v.z * v.z;
    if (speed < 1 || Number.isNaN(this.last)) return;
    const half = (dx * v.x + dy * v.y + dz * v.z) / speed, apart = (dx * dx + dy * dy + dz * dz - BALL.radius * BALL.radius) / speed;
    // First instant at one radius from the glove; a grazing ball takes its nearest one.
    const t = -half - Math.sqrt(Math.max(0, half * half - apart));
    const x = p.x + v.x * t, y = p.y + v.y * t, z = p.z + v.z * t;
    if (Math.hypot(x - at.x, y - at.y, z - at.z) > BALL.radius * 2) return;
    at.x = x; at.y = y; at.z = z;
  }

  /** Where his head is, from what the simulation knows: over the chest when he stands, towards the gloves when he flies. */
  private keepFaceClear(k: KeeperState, frame: FrameContext): void {
    const dx = k.hands.x - k.chest.x, dy = k.hands.y - k.chest.y, reach = Math.max(0.01, Math.sqrt(dx * dx + dy * dy));
    const flat = clamp01((reach - 0.3) / 0.4);
    const p = this.scratch.set(k.chest.x + (0.42 * flat * dx) / reach, k.chest.y + 0.42 * (1 - flat + (flat * dy) / reach), k.chest.z).applyMatrix4(frame.camera.matrixWorldInverse);
    this.guard.face.value.set(p.x, p.y, p.z, FACE);
  }

  /** Write a contact down. Null when the kick has more of them than anyone can see. */
  private note(kind: CueKind, pos: Vec3, dir: Vec3 | null, force: number): Cue | null {
    if (this.replaying || this.count >= CUES) return null;
    const c = this.cues[this.count++]!;
    c.kind = kind;
    c.time = NaN;
    c.pos.x = pos.x; c.pos.y = pos.y; c.pos.z = pos.z;
    if (dir) { c.dir.x = dir.x; c.dir.y = dir.y; c.dir.z = dir.z; }
    c.force = clamp01(force);
    return c;
  }

  private forget(): void { this.count = 0; this.shown = 0; this.touchedAt = -Infinity; }
  private wipe(): void { this.studio.solids.clear(); this.studio.sprites.clear(); this.studio.streamers.clear(); this.trail.clear(); }

  private startReplay(time: number): void {
    this.wipe();
    this.fuse = -1; this.raining = 0; this.airborne = 0;
    // The recording starts in the middle of the kick: earlier contacts have already left their marks.
    this.shown = 0;
    while (this.shown < this.count && this.cues[this.shown]!.time < time - 0.02) this.shown++;
    this.leaveMarks(time - 0.02);
    for (let i = 0; i < this.shown; i++) if (this.cues[i]!.kind === 'strike') this.lightTrail(this.cues[i]!);
  }

  private play(c: Cue, index: number, keeperX: number): void {
    const { contacts } = this;
    this.studio.dice.seed(index * 7919 + Math.round(c.pos.x * 1000) + Math.round(c.force * 991));
    switch (c.kind) {
      case 'strike': {
        const l = Math.hypot(c.dir.x, c.dir.y, c.dir.z) || 1;
        c.dir.x /= l; c.dir.y /= l; c.dir.z /= l;
        contacts.strike(c.pos, c.dir, c.force, c.timing === 'perfect', c.style === 'panenka');
        this.lightTrail(c);
        break;
      }
      case 'step': contacts.step(c.pos, c.force); break;
      case 'dive': contacts.pushOff(keeperX, c.pos.x >= keeperX ? 1 : -1); break;
      case 'land': contacts.land(c.pos, c.pos.x >= 0 ? 1 : -1, c.force); break;
      case 'touch': contacts.touch(c.pos, c.touch, c.force); break;
      // What comes back from the frame is no longer the strike: its ribbon stays behind.
      case 'post': contacts.post(c.pos, c.part, c.force); this.trail.end(); break;
      case 'net': contacts.net(c.pos, c.force); break;
      case 'goal': contacts.goal(c.pos, c.worth, c.timing === 'perfect'); break;
      case 'slide': contacts.slide(c.pos); break;
      case 'bounce': contacts.bounce(c.pos, c.force); break;
      case 'splash': contacts.splash(c.pos, c.force); this.trail.end(); break;
    }
  }

  private lightTrail(c: Cue): void { this.trail.start(c.style, c.timing, c.force, this.curl, calm.on); }

  /** Put back the scars of the contacts before `time` without their dust. */
  private leaveMarks(time: number): void {
    const { solids, sprites } = this.studio;
    for (let i = 0; i < this.count; i++) {
      const c = this.cues[i]!;
      if (c.time <= time && (c.kind === 'strike' || c.kind === 'land')) this.play(c, i, 0);
    }
    solids.clear();
    sprites.settle();
    this.trail.clear();
  }

  // ── Celebrations ──

  private celebrate(frame: FrameContext): void {
    const { party, contacts } = this;
    if (this.asked >= 0) {
      const humans = this.setup?.humans ?? [];
      const stage = this.stage === 'final' || this.stage === 'trophy' ? this.stage : 'reaction';
      const ours = humans.length !== 1 || (stage === 'reaction' ? humans[0] === this.shooter : this.colorsOf(humans[0]!));
      planParty({ stage, outcome: this.outcome, amount: this.asked, decisive: this.winning, ours }, party);
      this.asked = -1;
      this.studio.dice.seed(Math.round(this.now[0]! * 1000));
      this.fuse = stage === 'trophy' ? 0.05 : PARTY.cannons.delay;
      this.raining = calm.on ? party.rain * 0.6 : party.rain;
      this.filled = party.rain <= 0;
      this.drip = 0;
      if (party.cannons <= 0 && stage === 'reaction') { this.handful(); this.fuse = -1; }
    }
    if (this.fuse >= 0) {
      this.fuse -= frame.dt;
      if (this.fuse < 0) { this.fire(frame); this.airborne = Math.max(PARTY.cannons.airborne, party.rain); }
    }
    const cut = this.eye.distanceToSquared(frame.camera.position) > CUT * CUT;
    this.eye.copy(frame.camera.position);
    if (cut) this.away = true;
    if (this.airborne > 0) {
      this.airborne -= frame.dt;
      // A new shot opens inside the party, not next to it.
      if (cut) contacts.rain(frame.camera, Math.round(this.studio.solids.capacity * PARTY.cannons.share[1] * party.cannons * (calm.on ? 0.4 : 1)), true, this.colorA, this.colorB);
    }
    if (this.raining > 0 && this.fuse < 0) {
      this.raining -= frame.dt;
      const { capacity } = this.studio.solids;
      const k = calm.on ? 0.4 : 1;
      if (!this.filled) { this.filled = true; contacts.rain(frame.camera, Math.round(capacity * PARTY.rain.prefill * k), true, this.colorA, this.colorB); }
      this.drip += frame.dt * capacity * PARTY.rain.perSecond * k;
      if (this.drip >= 6) { contacts.rain(frame.camera, Math.floor(this.drip), false, this.colorA, this.colorB); this.drip -= Math.floor(this.drip); }
    }
    if (this.shells >= 0) this.openShells(frame);
  }

  private colorsOf(side: Side): boolean { return this.setup !== null && this.setup[side].colors.primary === this.winner; }

  /** A routine goal: some paper drops from the end behind the goal. */
  private handful(): void {
    const { contacts } = this;
    for (const side of [1, -1]) contacts.cannon(side * 4.6, 3.2, -4.2, -side * 0.25, 0.75, 0.45, PARTY.handful, 4.6, this.colorA, this.colorB);
  }

  /** Cannons at both edges of the picture, wherever the camera is, crossing like the strokes of the logo. */
  private fire(frame: FrameContext): void {
    const { camera } = frame;
    const { party, contacts, studio } = this;
    const e = camera.matrixWorld.elements;
    const l = Math.hypot(e[8]!, e[10]!) || 1, fx = -e[8]! / l, fz = -e[10]! / l;
    const half = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    const C = PARTY.cannons;
    const share = (C.share[0]! + (C.share[1]! - C.share[0]!) * party.cannons) / 2, speed = C.speed[0]! + (C.speed[1]! - C.speed[0]!) * party.cannons;
    const d = 8.5;
    for (const side of [1, -1]) {
      const out = side * (d * half + 0.5);
      const x = camera.position.x + fx * d - fz * out, z = camera.position.z + fz * d + fx * out;
      const dx = fz * side * 0.75 + fx * 0.1, dz = -fx * side * 0.75 + fz * 0.1;
      contacts.cannon(x, 0.4, z, dx, 1, dz, share, speed, this.colorA, this.colorB);
      const rolls = Math.round((studio.streamers.capacity * party.streamers * (calm.on ? 0.4 : 1)) / 2);
      for (let i = 0; i < rolls; i++) contacts.serpentine(x, 0.4, z, dx * 1.1, 1, dz * 1.1, speed * 0.9, i % 3 === 0 ? this.colorB : this.colorA);
    }
  }

  private openShells(frame: FrameContext): void {
    const S = PARTY.shells;
    this.shellClock += frame.dt;
    const next = S.times[this.shells];
    if (next === undefined) { this.shells = -1; return; }
    if (this.shellClock < next) return;
    const { dice } = this.studio;
    const { camera } = frame;
    const e = camera.matrixWorld.elements;
    const l = Math.hypot(e[8]!, e[10]!) || 1, fx = -e[8]! / l, fz = -e[10]! / l;
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const i = this.shells++;
    const d = S.distance[0]! + (S.distance[1]! - S.distance[0]!) * dice.next();
    const side = (i % 2 === 0 ? 1 : -1) * dice.range(0.3, 0.85) * d * half * camera.aspect;
    // High in the picture, whatever the pitch of the lens.
    const y = Math.max(6, camera.position.y + (-e[9]! / l) * d + d * half * dice.range(0.35, 0.8));
    this.contacts.shell(camera.position.x + fx * d - fz * side, y, camera.position.z + fz * d + fx * side, i % 3 === 2 ? this.shellB : this.shellA);
  }
}

/** Create the in-world effects. `getSettings` gives the live settings; without it they follow the reduced motion the feedback reads. */
export function createEffects(bus: EventBus, quality: QualitySettings, getSettings?: () => Settings): EffectsView { return new Effects(bus, quality, getSettings); }
