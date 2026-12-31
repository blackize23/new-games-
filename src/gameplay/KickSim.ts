import type {
  Difficulty, Foot, GoalPart, KeeperCommands, KeeperObservation, KeeperSkill, KickOutcome, KickOutcomeKind, KickSnapshot,
  ShooterCommands, ShooterSkill, ShotIntent, ShotSolution, TouchKind, Vec2, Vec3,
} from '../core/contracts';
import type { DiveRecord } from './lesson';
import { BALL, GOAL, SPOT } from '../core/constants';
import type { EventBus } from '../core/EventBus';
import { BallSim, type BodyHit, type BodyResponse, type MovingCapsule } from '../physics/BallSim';
import type { Water } from '../physics/grounds';
import { KeeperModel, type KeeperTouch } from './keeperModel';
import { clamp, clamp01, damp, invLerp, lerp, len3, set2, set3 } from './math';
import { mixSeed, Rng } from './rng';
import { nervousness, scaled, swayAmplitude, sweetScale } from './skills';
import { classifyStyle, classifyTiming, solveShot, sweetWindow } from './shotSolver';
import { createSnapshot } from './snapshot';
import { TUNING } from './tuning';

/** Everything one penalty needs to know before it starts. */
export interface KickSimOptions {
  foot: Foot;
  shooter: ShooterSkill;
  keeper: KeeperSkill;
  seed: number;
  bus?: EventBus;
  humanShooter: boolean;
  humanKeeper: boolean;
  difficulty: Difficulty;
  /** 0..1 from THE PRESSURE SYSTEM. It narrows the visible sweet zone; never the reticle of a person, latency, dispersion or bodies. */
  pressure: number;
  /** False for an empty goal (training). Default true. */
  keeperActive?: boolean;
  /** Water behind the goal of this ground, if it has any. */
  water?: Water;
}
/** Approximate landing zone shown to a human keeper during the flight. The real crossing point is always inside the circle. */
export interface LandingHint { at: Vec2; radius: number }

/** Share of the keeper's body the AI uses per difficulty; a human always uses all of it. */
const REACH_USE: Record<Difficulty, number> = { rookie: 0.32, pro: 0.8, legend: 1 };
/** Samples of the aim kept for the lagged body language (one per step of 1/120 s). */
const LAG_SAMPLES = 64;
const NOBODY: readonly MovingCapsule[] = [];

/**
 * Simulates one penalty at a fixed step: run-up, meter, strike, flight, save and outcome. Controllers talk to it through
 * ShooterCommands and KeeperCommands only; views read `snapshot`, one object updated in place.
 */
export class KickSim implements ShooterCommands, KeeperCommands {
  /** Reused object, updated in place. */
  readonly snapshot: KickSnapshot;
  private readonly ballSim: BallSim;
  private readonly body: KeeperModel;
  private readonly observation: KeeperObservation;
  private readonly hint: LandingHint = { at: { x: 0, y: 0 }, radius: 0 };
  private readonly hintBias: Vec2;
  private readonly tellRng: Rng;
  private readonly shotRng: Rng;
  private readonly noise: Vec2 = { x: 0, y: 0 };
  private readonly noiseAmp: number;
  /** Width of the sweet zone of this kicker at this moment, relative to the standard one. */
  private readonly sweet: number;
  /** Reticle as commanded; a rival shows it with the sway of the nerves. */
  private readonly steady: Vec2 = { x: 0, y: 1 };
  private readonly sway: number;
  private readonly swayPhase: readonly [number, number, number];
  /** Radius factor of the landing marker: how well this keeper reads, minus nerves. */
  private readonly vague: number;
  private readonly initialAim: Vec2 = { x: 0, y: 1 };
  private readonly lagX = new Float64Array(LAG_SAMPLES);
  private readonly lagY = new Float64Array(LAG_SAMPLES);
  private lagHead = 0;
  private readonly crossing: Vec2 = { x: 0, y: 0 };
  private readonly postAt: Vec2 = { x: 0, y: 0 };
  private readonly touch: KeeperTouch = { kind: 'parry', pos: { x: 0, y: 0, z: 0 }, speed: 0 };
  private readonly grip: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly prev: Vec3 = { x: 0, y: 0, z: 0 };
  private shot: ShotSolution | null = null;
  private committed: ShotIntent | null = null;
  private strikeTime = -1;
  private rate = 1;
  private stutterLeft = 0;
  /** The run was taken back: he is stepping back to his mark. */
  private retreating = false;
  /** Somebody is already holding for the next run while he walks back. */
  private queued = false;
  /** The dive that was asked for. */
  private dived: { target: Vec2; askedAt: number; needs: number } | null = null;
  /** A dive that waits for the first foot of the run. */
  private early: Vec2 | null = null;
  private feinted = false;
  private panenka = false;
  private charge = 0;
  /** Meter line after a feint: value and run01 it restarts from. */
  private meterFrom = 0;
  private meterRun: number = TUNING.meter.startAt;
  private recoilTo = 0;
  private stepIndex = 0;
  private hitPost = false;
  private crossed = false;
  private touched = false;
  private speedKmh = 0;
  private momentTime = -1;

  constructor(private o: KickSimOptions) {
    this.ballSim = new BallSim({
      onPost: (part, pos, speed) => this.onPost(part, pos, speed),
      onBounce: (pos, speed) => this.o.bus?.emit('ball:bounce', { pos: { ...pos }, speed }),
      onSplash: (pos, speed) => this.o.bus?.emit('ball:splash', { pos: { ...pos }, speed }),
      onNet: (pos, vel) => this.o.bus?.emit('ball:net', { pos: { ...pos }, vel: { ...vel } }),
      onBody: (hit) => this.onBody(hit),
    }, o.water);
    this.ballSim.reset();
    this.snapshot = createSnapshot(this.ballSim.state);
    this.snapshot.kicker.foot = o.foot;
    this.body = new KeeperModel(this.snapshot.keeper, o.keeper, new Rng(mixSeed(o.seed, 3)), {
      adjustBonus: o.humanKeeper ? TUNING.assist.humanAdjust : 0,
      reachUse: o.humanKeeper ? 1 : REACH_USE[o.difficulty],
      ...(o.humanKeeper ? { patience: TUNING.assist.patience, read: TUNING.assist.read } : {}),
    });
    this.tellRng = new Rng(mixSeed(o.seed, 1));
    this.shotRng = new Rng(mixSeed(o.seed, 2));
    const hintRng = new Rng(mixSeed(o.seed, 4));
    const a = hintRng.range(0, Math.PI * 2);
    this.hintBias = { x: Math.cos(a), y: Math.sin(a) };
    this.sweet = sweetScale(o.shooter, o.pressure);
    this.showSweet(false);
    // The controls of a person stay exact whatever the pressure: the reticle is where the finger is. Only a rival trembles.
    this.sway = o.humanShooter ? 0 : swayAmplitude(o.shooter.composure, o.pressure);
    this.swayPhase = [hintRng.range(0, 6), hintRng.range(0, 6), hintRng.range(0, 6)];
    set2(this.steady, this.snapshot.aim);
    this.vague = scaled(o.keeper.reading, TUNING.skill.reading.marker) * (1 + TUNING.nerves.marker * clamp01(o.pressure) * nervousness(o.keeper.composure));
    this.noiseAmp = lerp(TUNING.tell.noise[0], TUNING.tell.noise[1], clamp01(o.shooter.composure / 100));
    this.observation = {
      time: 0, phase: 'ready', run01: 0, stuttering: false, tell: { ...TUNING.tell.neutral },
      ballPos: { ...this.ballSim.state.pos }, ballVel: { x: 0, y: 0, z: 0 }, sinceStrike: -1, self: { x: 0, phase: 'set' },
    };
  }

  /** True once the outcome is known. Keep stepping afterwards: ball, net and keeper continue to move. */
  get done(): boolean { return this.snapshot.outcome !== null; }
  /** Null until the ball is struck. Presentation and tests only: never hand it to a brain. */
  get solution(): ShotSolution | null { return this.snapshot.phase === 'flight' || this.snapshot.phase === 'settled' ? this.shot : null; }
  /** What the shooter committed to, revealed at the strike (memory and stats). */
  get intent(): ShotIntent | null { return this.solution ? this.committed : null; }
  /** Seconds since boot met ball, or -1. */
  get sinceStrike(): number { return this.strikeTime < 0 ? -1 : this.snapshot.time - this.strikeTime; }
  /** Simulation time of boot-ball contact, or -1. */
  get struckAt(): number { return this.strikeTime; }
  /** Simulation time of the moment worth a replay: first touch or woodwork, otherwise the line. -1 before it happens. */
  get momentAt(): number { return this.momentTime; }
  /** The run is on and lives from somebody holding: it ends in a release. */
  get running(): boolean { return this.snapshot.phase === 'runup' && !this.snapshot.meter.released && !this.retreating; }
  /** Pressure this kick is taken under (for controllers and views). */
  get pressure(): number { return this.o.pressure; }

  /** Landing marker for a human keeper: a little off the ball, and a circle that tightens during the flight and always holds it. */
  get landing(): LandingHint | null {
    const t = this.sinceStrike;
    const A = TUNING.assist;
    if (!this.shot || t < A.landingDelay || this.touched || this.crossed || this.done || this.hitPost) return null;
    const k = invLerp(A.landingDelay, A.landingTime, t);
    const closed = 1 - (1 - k) * (1 - k);
    this.hint.radius = lerp(A.landingRadius[0] * this.vague, A.landingRadius[1], closed);
    const off = Math.min(lerp(A.landingOffset[0], A.landingOffset[1], closed) * this.vague, this.hint.radius * 0.95);
    this.hint.at.x = this.shot.target.x + this.hintBias.x * off;
    this.hint.at.y = Math.max(0.05, this.shot.target.y + this.hintBias.y * off);
    return this.hint;
  }

  // ── Shooter commands ──

  /** Move the reticle. Locked after the release. */
  aim(target: Vec2): void {
    if (this.snapshot.meter.released) return;
    const A = TUNING.aim;
    this.steady.x = clamp(target.x, -GOAL.halfWidth - A.marginX, GOAL.halfWidth + A.marginX);
    this.steady.y = clamp(target.y, BALL.radius, GOAL.height + A.marginY);
    this.showAim();
  }

  /** The reticle on screen: the commanded one plus the sway. A nervous hand never spoils a safe aim: near the frame it only sways inwards. */
  private showAim(): void {
    const aim = this.snapshot.aim;
    set2(aim, this.steady);
    if (this.sway === 0) return;
    const N = TUNING.nerves;
    const t = this.snapshot.time * Math.PI * 2;
    const [a, b, c] = this.swayPhase;
    const [slow, fast] = N.swayRate;
    const safeX = Math.max(GOAL.halfWidth - N.swayInset, Math.abs(this.steady.x));
    const safeY = Math.max(GOAL.height - N.swayInset, this.steady.y);
    aim.x = clamp(aim.x + this.sway * (0.7 * Math.sin(t * slow + a) + 0.3 * Math.sin(t * fast + b)), -safeX, safeX);
    aim.y = clamp(aim.y + this.sway * N.swayY * (0.6 * Math.sin(t * slow * 1.3 + c) + 0.4 * Math.sin(t * fast * 0.8 + a)), Math.min(BALL.radius, this.steady.y), safeY);
  }

  private showSweet(feinted: boolean): void {
    const w = sweetWindow(feinted, this.sweet);
    this.snapshot.meter.sweetMin = w.min;
    this.snapshot.meter.sweetMax = w.max;
  }

  /**
   * This kick is being taken and will count. A rival who runs is showing something already; a person can take his run back until his
   * first foot lands.
   */
  get beyondRecall(): boolean { return this.snapshot.phase !== 'ready' && (!this.o.humanShooter || this.stepIndex > 0 || this.snapshot.meter.released); }

  /** From here on nobody hears about this kick. */
  mute(): void { this.o = { ...this.o, bus: undefined }; }

  /** Forget a run that waits for the mark: nobody is holding any more. */
  forget(): void { this.queued = false; }

  /**
   * Begin the run-up: the current reticle becomes the first aim the body gives away. A run that was taken back is gone, so while
   * he walks back the new one waits for the mark and starts from zero, if nobody lets go before.
   */
  startRun(): void {
    const s = this.snapshot;
    if (this.retreating) { this.queued = true; return; }
    if (s.phase !== 'ready') return;
    s.phase = 'runup';
    s.kicker.phase = 'runup';
    s.kicker.t = 0;
    s.meter.active = true;
    set2(this.initialAim, s.aim);
    this.lagX.fill(s.aim.x);
    this.lagY.fill(s.aim.y);
    this.o.bus?.emit('kick:runStart', { foot: this.o.foot });
  }

  /** Stutter once during the run: frozen legs, smaller sweet zone, maybe a keeper on the floor. */
  feint(): void {
    const s = this.snapshot;
    const [lo, hi] = TUNING.run.stutterWindow;
    if (s.kicker.phase !== 'runup' || this.feinted || s.meter.released || s.kicker.run01 < lo || s.kicker.run01 > hi) return;
    this.feinted = true;
    this.stutterLeft = TUNING.run.stutterTime;
    s.kicker.phase = 'stutter';
    s.kicker.t = 0;
    this.meterFrom = s.meter.value;
    this.recoilTo = Math.max(0, s.meter.value - TUNING.meter.feintRecoil);
    this.showSweet(true);
    this.o.bus?.emit('kick:feint', {});
  }

  /**
   * Commit the shot with the meter as it is on screen right now. Before the first foot lands (0.2 s, the length of a long
   * tap) nobody can mean a shot: the run is taken back and the kick is still to be taken.
   */
  release(opts?: { panenka?: boolean }): void {
    const s = this.snapshot;
    this.queued = false;
    if (!this.running) return;
    if (this.stepIndex === 0) { this.retreating = true; return; }
    s.meter.released = true;
    this.charge = s.meter.value;
    this.panenka = opts?.panenka === true;
    const timing = classifyTiming(this.charge, this.feinted, this.sweet);
    this.o.bus?.emit('kick:release', { timing, charge: this.charge });
    const intent: ShotIntent = {
      initialAim: { ...this.initialAim }, finalAim: { ...s.aim }, charge: this.charge, feinted: this.feinted, panenka: this.panenka,
      foot: this.o.foot, skill: this.o.shooter,
    };
    this.committed = intent;
    this.shot = solveShot(intent, { x: SPOT.x, y: BALL.radius, z: SPOT.z }, this.shotRng, this.sweet);
  }

  // ── Keeper commands ──

  /** Side-step along the line. */
  shuffle(axis: number): void { if (this.o.keeperActive !== false) this.body.shuffle(axis); }

  /**
   * Dive once. Ignored before the run-up starts, so an eager tap is not a lost kick. A person may still take the run back until
   * his first foot lands: a dive before that waits for it, so that a tap of the shooter never empties the goal.
   */
  dive(target: Vec2): void {
    if (this.snapshot.phase === 'ready' || this.done || this.o.keeperActive === false) return;
    if (this.o.humanShooter && this.stepIndex === 0) { this.early ??= { x: target.x, y: target.y }; return; }
    if (!this.body.dive(target)) return;
    this.dived = { target: { ...this.snapshot.keeper.target! }, askedAt: this.snapshot.time, needs: this.body.stretch };
    this.o.bus?.emit('keeper:dive', { target: { ...this.dived.target } });
  }

  /** The dive against the ball, once the kick is over: what a goalkeeper can learn from it. */
  get diveRecord(): DiveRecord | null {
    const shot = this.solution, out = this.snapshot.outcome;
    if (!shot || !out) return null;
    const { target = null, askedAt = 0, needs = 0 } = this.dived ?? {};
    return { target, askedAt, needs, ball: { ...shot.target }, arrives: this.strikeTime + shot.flightTime, saved: out.kind === 'save' };
  }

  /** What an AI keeper is allowed to know. Reused object. */
  observeKeeper(): KeeperObservation {
    const s = this.snapshot;
    const obs = this.observation;
    obs.time = s.time;
    obs.phase = s.phase;
    obs.run01 = s.kicker.run01;
    obs.stuttering = s.kicker.phase === 'stutter';
    set2(obs.tell, s.kicker.tell);
    set3(obs.ballPos, s.ball.pos);
    set3(obs.ballVel, s.ball.vel);
    obs.sinceStrike = this.sinceStrike;
    obs.self.x = s.keeper.x;
    obs.self.phase = s.keeper.phase;
    return obs;
  }

  /** Advance the simulation by one fixed step (SIM_DT). */
  step(dt: number): void {
    const s = this.snapshot;
    s.time += dt;
    s.kicker.t += dt;
    if (this.sway > 0 && !s.meter.released) this.showAim();
    if (s.phase === 'runup') this.stepRun(dt);
    else if (s.phase === 'strike') this.stepStrike();
    if (s.phase !== 'ready') this.stepTell(dt);
    const keeper = s.keeper.phase;
    this.body.step(dt, this.strikeTime >= 0 ? s.ball : null);
    if (keeper === 'dive' && s.keeper.phase === 'land') {
      this.o.bus?.emit('keeper:land', { pos: { x: s.keeper.chest.x, y: 0, z: s.keeper.chest.z }, strength: clamp01(0.35 + 0.65 * s.keeper.extend * Math.min(1, Math.abs(s.keeper.chest.x - s.keeper.x) / 1.6)) });
    }
    if (this.strikeTime < 0) return;
    set3(this.prev, s.ball.pos);
    if (s.keeper.holding) { this.body.gripPoint(this.grip); this.ballSim.hold(this.grip); }
    this.ballSim.step(dt, this.o.keeperActive === false ? NOBODY : this.body.capsules);
    if (this.done) this.keepOut();
    else this.judge();
  }

  private stepRun(dt: number): void {
    const s = this.snapshot;
    const k = s.kicker;
    const R = TUNING.run;
    if (this.retreating) { this.stepBack(dt); return; }
    if (k.phase === 'stutter') {
      this.stutterLeft -= dt;
      const p = clamp01(1 - this.stutterLeft / R.stutterTime);
      if (!s.meter.released) s.meter.value = lerp(this.meterFrom, this.recoilTo, Math.min(1, p * 1.25));
      if (this.stutterLeft > 0) return;
      k.phase = 'runup';
      k.t = 0;
      this.meterFrom = this.recoilTo;
      this.meterRun = k.run01;
      return;
    }
    if (s.meter.released) {
      const left = (1 - k.run01) * R.time;
      const want = clamp(left / R.rushTarget, R.rushScale, R.rushMax);
      this.rate += (Math.max(want, this.rate) - this.rate) * damp(dt, R.rushEase);
    }
    k.run01 = Math.min(1, k.run01 + (dt * this.rate) / R.time);
    while (this.stepIndex < R.steps.length && k.run01 >= R.steps[this.stepIndex]! - 1e-9) this.footstep();
    if (!s.meter.released) s.meter.value = lerp(this.meterFrom, TUNING.meter.max, invLerp(this.meterRun, 1, k.run01));
    if (k.run01 < 1) return;
    if (!s.meter.released) this.release();
    s.phase = 'strike';
    k.phase = 'strike';
    k.t = 0;
    k.style = classifyStyle(s.aim, this.shot!.timing, this.panenka);
    s.meter.active = false;
  }

  /** The first stride in reverse, back to the mark: no cut in the picture, and nothing of it left on the meter or the body. */
  private stepBack(dt: number): void {
    const s = this.snapshot;
    const k = s.kicker;
    k.run01 = Math.max(0, k.run01 - dt / TUNING.run.time);
    s.meter.value = Math.max(0, lerp(0, TUNING.meter.max, invLerp(this.meterRun, 1, k.run01)));
    if (k.run01 > 0) return;
    this.retreating = false;
    this.early = null;
    s.phase = 'ready';
    k.phase = 'idle';
    k.t = 0;
    s.meter.active = false;
    if (!this.queued) return;
    this.queued = false;
    this.startRun();
  }

  private stepStrike(): void {
    const s = this.snapshot;
    if (s.kicker.t < TUNING.strike.lead - 1e-9 || !this.shot) return;
    s.phase = 'flight';
    s.kicker.phase = 'follow';
    s.kicker.t = 0;
    this.strikeTime = s.time;
    this.speedKmh = len3(this.shot.velocity) * 3.6;
    this.ballSim.launch(this.shot.velocity, this.shot.spin);
    this.o.bus?.emit('kick:strike', { solution: this.shot, pos: { ...s.ball.pos } });
  }

  private footstep(): void {
    const R = TUNING.run;
    const i = this.stepIndex++;
    if (i === 0 && this.early) this.dive(this.early);
    const mirror = this.o.foot === 'R' ? 1 : -1;
    const at = R.steps[i]!;
    // Strides accelerate: progress along the path follows the square-ish curve of the clip.
    const p = Math.pow(at, 1.25);
    // Counted back from the plant foot (last step), so feet alternate correctly for any number of strides.
    const lane = (R.steps.length - 1 - i) % 2 === 1 ? 0.09 : -0.09;
    this.o.bus?.emit('kick:footstep', {
      pos: { x: (lerp(R.from.x, R.plant.x, p) + (i === R.steps.length - 1 ? 0 : lane)) * mirror, y: 0, z: lerp(R.from.z, R.plant.z, p) },
      strength: lerp(0.35, 1, at),
    });
  }

  /** Body language: the aim of a moment ago, smoothed, plus slow noise that good actors make bigger. */
  private stepTell(dt: number): void {
    const s = this.snapshot;
    const T = TUNING.tell;
    this.lagX[this.lagHead] = s.aim.x;
    this.lagY[this.lagHead] = s.aim.y;
    const back = Math.min(LAG_SAMPLES - 1, Math.round((T.delay * scaled(this.o.shooter.curve, TUNING.skill.curve.disguise)) / dt));
    const i = (this.lagHead - back + LAG_SAMPLES) % LAG_SAMPLES;
    this.lagHead = (this.lagHead + 1) % LAG_SAMPLES;
    const a = damp(dt, T.noiseTau);
    const kick = Math.sqrt(a * (2 - a)) * this.noiseAmp;
    this.noise.x += -this.noise.x * a + this.tellRng.gauss() * kick;
    this.noise.y += -this.noise.y * a + this.tellRng.gauss() * kick * 0.45;
    const f = damp(dt, T.tau);
    if (this.retreating) { s.kicker.tell.x += (T.neutral.x - s.kicker.tell.x) * f; s.kicker.tell.y += (T.neutral.y - s.kicker.tell.y) * f; return; }
    s.kicker.tell.x += (clamp(this.lagX[i]! + this.noise.x, -4.4, 4.4) - s.kicker.tell.x) * f;
    s.kicker.tell.y += (clamp(this.lagY[i]! + this.noise.y, 0, 3) - s.kicker.tell.y) * f;
  }

  private onPost(part: GoalPart, pos: Vec3, speed: number): void {
    this.hitPost = true;
    if (this.momentTime < 0) this.momentTime = this.snapshot.time;
    this.postAt.x = pos.x;
    this.postAt.y = pos.y;
    this.o.bus?.emit('ball:post', { part, pos: { ...pos }, speed });
  }

  private onBody(hit: BodyHit): BodyResponse {
    const r = this.body.respond(hit, this.snapshot.ball.pos, this.touch);
    if (r.type === 'ignore') return r;
    const keeper = this.snapshot.keeper;
    if (!this.done) {
      if (!this.touched || rank(this.touch.kind) > rank(keeper.touch)) keeper.touch = this.touch.kind;
      this.touched = true;
      if (this.momentTime < 0) this.momentTime = this.snapshot.time;
    }
    this.o.bus?.emit('keeper:touch', { kind: this.touch.kind, pos: { ...this.touch.pos }, speed: this.touch.speed });
    return r;
  }

  /** Outcome rules. Only the momentum of the original kick counts; a goal needs the whole ball over the line. */
  private judge(): void {
    const s = this.snapshot;
    const p = s.ball.pos;
    const v = s.ball.vel;
    const O = TUNING.outcome;
    if (s.keeper.holding) { this.finish('save', this.touch.pos.x, this.touch.pos.y); return; }
    const line = -BALL.radius;
    if (!this.crossed && this.prev.z > line && p.z <= line) {
      const k = (this.prev.z - line) / Math.max(1e-6, this.prev.z - p.z);
      this.crossing.x = lerp(this.prev.x, p.x, k);
      this.crossing.y = lerp(this.prev.y, p.y, k);
      this.crossed = true;
      const inside = Math.abs(this.crossing.x) < GOAL.halfWidth && this.crossing.y < GOAL.height;
      if (inside) this.finish('goal', this.crossing.x, this.crossing.y);
      else this.finish(this.missKind(this.crossing), this.crossing.x, this.crossing.y);
      return;
    }
    const over = this.sinceStrike >= O.maxFlight || this.ballSim.settled;
    const leaving = (this.touched || this.hitPost) && v.z > 0.3 && p.z > O.clearZ;
    const aside = (this.touched || this.hitPost) && Math.abs(p.x) > GOAL.halfWidth + 0.5;
    if (over || leaving || aside) this.finish(this.missKind(p), p.x, p.y);
  }

  private missKind(at: Vec2): KickOutcomeKind {
    if (this.touched) return 'save';
    if (this.hitPost) return 'post';
    return at.y >= GOAL.height && Math.abs(at.x) < GOAL.halfWidth + 1.2 ? 'over' : 'wide';
  }

  private finish(kind: KickOutcomeKind, x: number, y: number): void {
    const s = this.snapshot;
    const C = TUNING.outcome.topCorner;
    const scored = kind === 'goal';
    const at = kind === 'post' ? { ...this.postAt } : kind === 'save' && this.touched ? { x: this.touch.pos.x, y: this.touch.pos.y } : { x, y };
    const outcome: KickOutcome = {
      kind, scored, at,
      topCorner: scored && Math.abs(at.x) > GOAL.halfWidth - C.x && at.y > GOAL.height - C.y,
      hitPost: this.hitPost, touch: this.touched ? s.keeper.touch : null,
      style: this.shot!.style, timing: this.shot!.timing, speedKmh: Math.round(this.speedKmh),
    };
    if (this.momentTime < 0) this.momentTime = s.time;
    s.outcome = outcome;
    s.phase = 'settled';
    this.o.bus?.emit('kick:outcome', outcome);
  }

  /** A kick that is over cannot become a goal: a dead ball drifting back is stopped at the line. */
  private keepOut(): void {
    const s = this.snapshot;
    if (s.outcome!.scored || s.ball.held || s.ball.vel.z >= 0) return;
    const p = s.ball.pos;
    if (p.z > 0 && p.z < 0.3 && Math.abs(p.x) < GOAL.halfWidth && p.y < GOAL.height) s.ball.vel.z *= -0.35;
  }
}

const RANK: Record<TouchKind, number> = { fingertip: 1, feet: 2, body: 2, parry: 3, catch: 4 };
const rank = (k: TouchKind | null): number => (k ? RANK[k] : 0);
