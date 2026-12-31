import type { Difficulty, KeeperBrain, KeeperCommands, KickSnapshot, MatchStage, ShooterBrain, ShooterCommands, TeamDef } from '../core/contracts';
import { GOAL, SIM_DT } from '../core/constants';
import type { EventBus } from '../core/EventBus';
import { AIKeeperBrain } from '../ai/KeeperBrain';
import { AIShooterBrain } from '../ai/ShooterBrain';
import { lessonOf, type Lesson } from './lesson';
import { KickSim, type LandingHint } from './KickSim';
import { CommandGate, focusAt, focusClock, SmoothView, type HumanRole, type KickFlow } from './MatchFlow';
import { clamp, clamp01, lerp } from './math';
import { mixSeed, Rng } from './rng';
import { TUNING } from './tuning';

/** A target hanging in the goal mouth, updated in place. */
export interface TrainingTarget {
  id: number; x: number; y: number; radius: number; points: number;
  /** 0..1 pop-in/out scale. */
  life: number;
  /** True from the hit until it is replaced. */
  hit: boolean;
}

/** Practice kind and difficulty. */
export interface TrainingOptions {
  /** 'shoot' practises penalties, 'save' practises goalkeeping. */
  mode: 'shoot' | 'save';
  /** Put a keeper in goal while shooting. */
  keeper: boolean;
  difficulty: Difficulty;
  seed: number;
  team: TeamDef;
  bus: EventBus;
}

interface MovingTarget extends TrainingTarget { cx: number; amp: number; speed: number; phase: number }

/** Endless practice: moving targets with score and combo, or an endless line of kickers to stop. */
export class Training implements KickFlow {
  score = 0;
  combo = 0;
  bestCombo = 0;
  kicks = 0;
  /** Goals when shooting, saves when keeping. */
  successes = 0;
  /** Points awarded by the last kick, 0 for a failure. */
  lastPoints = 0;
  /** Why the last kick against the player ended as it did. Null when he shoots. */
  lesson: Lesson | null = null;
  private readonly live: MovingTarget[] = [];
  private readonly rng: Rng;
  private readonly smooth = new SmoothView();
  private readonly shooterGate = new CommandGate();
  private readonly keeperGate = new CommandGate();
  private mode: 'shoot' | 'save';
  private withKeeper: boolean;
  private sim: KickSim;
  private shooterBrain: ShooterBrain | null = null;
  private keeperBrain: KeeperBrain | null = null;
  private current: MatchStage = 'walkup';
  private clock = 0;
  private duration = 0;
  private acc = 0;
  private time = 0;
  private nextId = 0;
  private started = false;
  private disposed = false;
  private frozen = false;
  private shown: KickSnapshot;

  constructor(private readonly o: TrainingOptions) {
    this.mode = o.mode;
    this.withKeeper = o.keeper;
    this.rng = new Rng(mixSeed(o.seed, 77));
    this.sim = this.createSim();
    this.shown = this.smooth.cut(this.sim.snapshot);
    if (this.mode === 'shoot') this.fillTargets();
  }

  /** Live targets ('shoot' mode only). */
  get targets(): readonly TrainingTarget[] { return this.live; }
  get stage(): MatchStage { return this.current; }
  get stageTime(): number { return this.clock; }
  get view(): KickSnapshot { return this.shown; }
  get shooterCommands(): ShooterCommands { return this.shooterGate; }
  get keeperCommands(): KeeperCommands { return this.keeperGate; }
  get humanRole(): HumanRole { return this.mode === 'shoot' ? 'shooter' : 'keeper'; }
  /** Training is calm by definition. */
  get pressure(): number { return 0; }
  get landing(): LandingHint | null { return this.current === 'live' && this.mode === 'save' ? this.sim.landing : null; }
  get focusScale(): number { return this.current === 'live' && this.mode === 'save' && !this.sim.done ? focusAt(focusClock(this.sim), this.o.difficulty) : 1; }
  /** Whether a goalkeeper must be drawn. */
  get keeperVisible(): boolean { return this.mode === 'save' || this.withKeeper; }

  /** Add or remove the keeper; takes effect with a fresh kick. */
  setKeeper(on: boolean): void { this.withKeeper = on; this.restart(); }
  /** Swap between shooting and keeping; resets the combo. */
  setMode(mode: 'shoot' | 'save'): void { this.mode = mode; this.combo = 0; this.live.length = 0; if (mode === 'shoot') this.fillTargets(); this.restart(); }

  get waiting(): boolean { return this.frozen; }

  interrupt(): void {
    this.sim.forget();
    if (this.current !== 'live' || this.mode !== 'shoot' || !this.sim.running) return;
    this.frozen = true;
    this.openGates();
  }

  carryOn(): void { this.frozen = false; this.openGates(); }

  /** Advance by scaled seconds. */
  update(dt: number): void {
    if (this.disposed || this.frozen) return;
    if (!this.started) { this.started = true; this.enter('walkup', TUNING.training.walkup); }
    const d = Math.min(dt, 0.1);
    this.clock += d;
    this.time += d;
    this.moveTargets(d);
    this.stepSim(d);
    if (this.current === 'live' && this.sim.done) this.settle();
    else if (this.duration > 0 && this.clock >= this.duration) this.advance();
  }

  /** Go straight to the next kick once the outcome is known. */
  skip(): void { if (this.duration > 0 && (this.current !== 'reaction' || this.clock > 0.25)) this.advance(); }

  /** Stop everything; further calls are ignored. */
  dispose(): void { this.disposed = true; this.shooterGate.sim = null; this.keeperGate.sim = null; }

  private enter(stage: MatchStage, duration: number): void {
    this.current = stage;
    this.clock = 0;
    this.duration = duration;
    this.openGates();
    this.o.bus.emit('match:stage', { stage, duration });
  }

  /** The player commands the kick only while it is being taken and is not standing still. */
  private openGates(): void {
    const open = (this.current === 'ready' || this.current === 'live') && !this.frozen;
    this.shooterGate.sim = open && this.mode === 'shoot' ? this.sim : null;
    this.keeperGate.sim = open && this.mode === 'save' ? this.sim : null;
  }

  private advance(): void {
    const T = TUNING.training;
    if (this.current === 'reaction') this.enter('between', T.between);
    else if (this.current === 'between') this.restart();
    else if (this.current === 'walkup') this.enter('ready', 0);
  }

  private restart(): void {
    this.frozen = false;
    this.sim = this.createSim();
    this.acc = 0;
    this.shown = this.smooth.cut(this.sim.snapshot);
    if (this.mode === 'shoot') this.fillTargets();
    this.enter('walkup', TUNING.training.walkup);
  }

  private stepSim(dt: number): void {
    const sim = this.sim;
    this.acc += dt;
    while (this.acc >= SIM_DT) {
      this.acc -= SIM_DT;
      if (this.acc < SIM_DT) this.smooth.before(sim.snapshot);
      if (this.current === 'ready' || this.current === 'live') {
        this.shooterBrain?.update(SIM_DT, sim.snapshot, sim);
        this.keeperBrain?.update(SIM_DT, sim.observeKeeper(), sim);
        if (this.current === 'ready' && sim.snapshot.phase !== 'ready') this.enter('live', 0);
        else if (this.current === 'live' && sim.snapshot.phase === 'ready') this.enter('ready', 0);
      }
      sim.step(SIM_DT);
    }
    this.shown = this.smooth.blend(sim.snapshot, this.acc / SIM_DT);
  }

  private settle(): void {
    const T = TUNING.training;
    const out = this.sim.snapshot.outcome!;
    this.kicks++;
    const dive = this.mode === 'save' ? this.sim.diveRecord : null;
    this.lesson = dive && lessonOf(dive);
    let points = 0;
    if (this.mode === 'save') {
      if (out.kind === 'save') points = out.touch === 'catch' || out.touch === 'fingertip' ? T.bestSavePoints : T.savePoints;
    } else if (out.scored) {
      points = T.goalPoints;
      for (const t of this.live) {
        if (t.hit || Math.hypot(out.at.x - t.x, out.at.y - t.y) > t.radius + 0.05) continue;
        t.hit = true;
        points += t.points;
        break;
      }
    }
    // Without targets on goal a plain goal keeps the combo alive but does not raise it.
    const strong = this.mode === 'save' ? points > 0 : points > T.goalPoints;
    if (points === 0) this.combo = 0;
    else if (strong) this.combo++;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    if (points > 0) this.successes++;
    this.lastPoints = Math.round(points * Math.min(T.comboMax, 1 + T.comboStep * Math.max(0, this.combo - 1)));
    this.score += this.lastPoints;
    this.enter('reaction', this.lesson ? T.lesson : T.reaction);
  }

  private createSim(): KickSim {
    const { team, difficulty, bus } = this.o;
    const seed = mixSeed(this.o.seed, 500 + this.kicks * 3);
    const shoot = this.mode === 'shoot';
    this.shooterBrain = shoot ? null : new AIShooterBrain({ skill: team.shooter, tendencies: team.tendencies, difficulty, pressure: 0.2, seed: mixSeed(seed, 11), notBefore: this.kicks === 0 ? TUNING.assist.firstRead.match : 0 });
    this.keeperBrain = shoot && this.withKeeper ? new AIKeeperBrain({ skill: team.keeper, difficulty, seed: mixSeed(seed, 12) }) : null;
    return new KickSim({
      foot: team.players.kickers[0]?.foot ?? 'R', shooter: team.shooter, keeper: team.keeper, seed, bus, humanShooter: shoot, humanKeeper: !shoot,
      difficulty, pressure: 0, keeperActive: this.keeperVisible,
    });
  }

  private fillTargets(): void {
    const T = TUNING.training;
    for (let i = this.live.length - 1; i >= 0; i--) if (this.live[i]!.hit) this.live.splice(i, 1);
    while (this.live.length < T.targets) this.live.push(this.createTarget(this.live.length));
  }

  private createTarget(slot: number): MovingTarget {
    const T = TUNING.training;
    const level = clamp01(this.successes / 20);
    const small = this.rng.next();
    const radius = lerp(T.radius[0], T.radius[1], clamp01(small * 0.7 + level * 0.3));
    const x = this.freeSpot(slot);
    const y = this.rng.range(radius + 0.05, GOAL.height - radius - 0.08);
    const corner = clamp01((Math.abs(x) / GOAL.halfWidth) * 0.6 + (y / GOAL.height) * 0.4);
    return {
      id: this.nextId++, x, y, radius, points: Math.round(lerp(T.points[0], T.points[1], (small + corner) / 2) / 10) * 10, life: 0, hit: false,
      cx: x, amp: this.rng.chance(0.25 + 0.6 * level) ? this.rng.range(0.3, 0.8) : 0, speed: T.speed * this.rng.range(0.8, 1.6), phase: this.rng.range(0, 6),
    };
  }

  /** A position well apart from the other targets. */
  private freeSpot(slot: number): number {
    const lim = GOAL.halfWidth - 0.75;
    let best = 0;
    let gap = -1;
    for (let i = 0; i < 6; i++) {
      const x = this.rng.range(-lim, lim);
      let d = 9;
      for (let j = 0; j < this.live.length; j++) if (j !== slot) d = Math.min(d, Math.abs(this.live[j]!.x - x));
      if (d > gap) { gap = d; best = x; }
    }
    return best;
  }

  private moveTargets(dt: number): void {
    // Targets freeze from the strike on: what was aimed at is what counts.
    const moving = this.sim.sinceStrike < 0;
    const lim = GOAL.halfWidth;
    for (const t of this.live) {
      const rate = dt / TUNING.training.lifeTime;
      t.life = clamp01(t.life + (t.hit ? -rate : rate));
      if (moving && t.amp > 0) t.x = clamp(t.cx + Math.sin(this.time * t.speed * 2 + t.phase) * t.amp * t.life, -lim + t.radius, lim - t.radius);
    }
  }
}
