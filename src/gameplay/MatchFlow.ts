import type {
  CharacterLook, Difficulty, KeeperBrain, KeeperCommands, KickSetup, KickSnapshot, MatchProgress, MatchResult, MatchSetup, MatchStage, MatchStats, ScoreState,
  ShooterBrain, ShooterCommands, Side, TeamDef,
} from '../core/contracts';
import { CeremonyClock } from '../ceremony/CeremonyClock';
import { SIM_DT } from '../core/constants';
import type { EventBus } from '../core/EventBus';
import { AIKeeperBrain } from '../ai/KeeperBrain';
import type { ShooterHistory } from '../ai/memory';
import { AIShooterBrain } from '../ai/ShooterBrain';
import { WATER } from '../physics/grounds';
import { KickSim, type LandingHint } from './KickSim';
import { clamp01, damp, lerp, smoothstep } from './math';
import { computePressure, isCupFinal } from './pressure';
import { Replay } from './Replay';
import { mixSeed } from './rng';
import { scaled } from './skills';
import { other, Shootout } from './Shootout';
import { copySnapshot, createFrame, lerpSnapshot } from './snapshot';
import { TUNING } from './tuning';

/** Who the local human is during the current kick. */
export type HumanRole = 'shooter' | 'keeper' | 'both' | 'none';

/** What the world layer needs from anything that runs kicks (match or training). */
export interface KickFlow {
  /** Advance by scaled seconds. */
  update(dt: number): void;
  readonly stage: MatchStage;
  readonly stageTime: number;
  /** What must be drawn: the live kick (interpolated between fixed steps) or the replay. */
  readonly view: KickSnapshot;
  readonly shooterCommands: ShooterCommands;
  readonly keeperCommands: KeeperCommands;
  readonly humanRole: HumanRole;
  readonly pressure: number;
  /** Landing marker for a human keeper, null when the ball is not in flight. */
  readonly landing: LandingHint | null;
  /** Suggested time scale ("focus"): below 1 from the plant foot to mid-flight when a human keeps goal. */
  readonly focusScale: number;
  /** A run was cut short by a pause and stands still until its shooter holds again. */
  readonly waiting: boolean;
  /** The hand of the player is gone (pause, lost focus, a finger taken by the system). A run under way stops where it is. */
  interrupt(): void;
  /** The shooter holds again: the run goes on from where it stood. */
  carryOn(): void;
  skip(): void;
  dispose(): void;
}

/** Time scale of the keeper's focus. `t` is measured from the strike and is negative while the plant foot is down. */
export function focusAt(t: number, difficulty: Difficulty): number {
  const A = TUNING.assist;
  const deep = A.focusScale[difficulty];
  if (t < 0) return lerp(1, deep, smoothstep(-TUNING.strike.lead, A.focusIn - TUNING.strike.lead, t));
  return lerp(deep, 1, smoothstep(A.focusHold, A.focusHold + 0.16, t));
}

/** Seconds of a kick relative to boot meeting ball, for the focus: -Infinity before the plant foot lands. */
export function focusClock(sim: KickSim): number {
  return sim.sinceStrike >= 0 ? sim.sinceStrike : sim.snapshot.phase === 'strike' ? sim.snapshot.kicker.t - TUNING.strike.lead : -Infinity;
}

/** Gives the fixed-step simulation a smooth picture at any refresh rate and time scale. */
export class SmoothView {
  private readonly prev = createFrame();
  private readonly out = createFrame();
  /** Remember the state before the last fixed step. */
  before(live: KickSnapshot): void { copySnapshot(live, this.prev); }
  /** Blend towards the live state. `alpha` is the unspent share of a step. */
  blend(live: KickSnapshot, alpha: number): KickSnapshot { lerpSnapshot(this.prev.snap, live, clamp01(alpha), this.out); return this.out.snap; }
  /** Jump to the live state (new kick). */
  cut(live: KickSnapshot): KickSnapshot { copySnapshot(live, this.prev); copySnapshot(live, this.out); return this.out.snap; }
}

/** Command facades that survive kick changes and close outside the interactive stages. */
export class CommandGate implements ShooterCommands, KeeperCommands {
  /** Target of the commands, null when closed. */
  sim: KickSim | null = null;
  aim(target: { x: number; y: number }): void { this.sim?.aim(target); }
  startRun(): void { this.sim?.startRun(); }
  feint(): void { this.sim?.feint(); }
  release(opts?: { panenka?: boolean }): void { this.sim?.release(opts); }
  shuffle(axis: number): void { this.sim?.shuffle(axis); }
  dive(target: { x: number; y: number }): void { this.sim?.dive(target); }
}

/** Construction options of a match. */
export interface MatchFlowOptions {
  setup: MatchSetup;
  bus: EventBus;
  /** Live setting: show replays. */
  replays: () => boolean;
  /** Memory of the human shooter, shared across matches. */
  history?: ShooterHistory;
  /** The person has never finished a match: the first kick against him waits longer. */
  newcomer?: boolean;
  /** Second of the champions' song that is being heard, null when it does not sound. */
  songTime?: () => number | null;
}

/** A number that belongs to one player of one club. */
const whoIs = (club: string, look: CharacterLook | null): number => {
  let id = look?.number ?? 0;
  for (let i = 0; i < club.length; i++) id = mixSeed(id, club.charCodeAt(i));
  return id;
};

/** Stream of `mixSeed` for a match that goes on another day. */
const RESUME_STREAM = 977;
/** Longest catch-up in one update: a slow frame never turns into a spiral. */
const MAX_FRAME = 0.1;

/** Drives a complete shootout: stages, pressure, brains, score and replays. */
export class MatchFlow implements KickFlow {
  /** Setup of the current kick, replaced for each kick. */
  kick: KickSetup;
  private readonly rules: Shootout;
  private readonly replay = new Replay();
  private readonly smooth = new SmoothView();
  private readonly party: CeremonyClock;
  private readonly shooterGate = new CommandGate();
  private readonly keeperGate = new CommandGate();
  /** One character per settled kick, `1` goal and `0` miss. */
  private kicks = '';
  /** How many times this match has been resumed, and the luck that it plays with. */
  private readonly resumed: number = 0;
  private readonly seed: number;
  private readonly stats: MatchStats = {
    perfect: { home: 0, away: 0 }, saves: { home: 0, away: 0 }, topCorners: { home: 0, away: 0 }, bestSpeedKmh: { home: 0, away: 0 },
  };
  private sim: KickSim;
  private shooterBrain: ShooterBrain | null = null;
  private keeperBrain: KeeperBrain | null = null;
  private current: MatchStage = 'intro';
  private clock = 0;
  private duration = 0;
  private acc = 0;
  private started = false;
  private over = false;
  private disposed = false;
  private frozen = false;
  /** A kick that was finished behind the back of everybody and still has to be told. */
  private untold: { wasSudden: boolean } | null = null;
  /** The person has already been in goal in this match. */
  private kept = false;
  private tension = 0;
  private lastTension = -1;
  private keyMoment = 0;
  private shown: KickSnapshot;

  constructor(private readonly o: MatchFlowOptions) {
    const { resume, seed, firstShooter } = o.setup;
    this.rules = new Shootout(firstShooter);
    this.party = new CeremonyClock(o.bus);
    if (resume) {
      for (const k of resume.kicks) this.rules.register(k === '1');
      this.kicks = resume.kicks;
      this.stats = structuredClone(resume.stats);
      this.resumed = resume.resumed + 1;
    }
    this.seed = this.resumed ? mixSeed(mixSeed(seed, RESUME_STREAM), this.resumed) : seed;
    this.kick = this.nextSetup();
    this.sim = this.createSim();
    this.shown = this.smooth.cut(this.sim.snapshot);
    this.tension = this.kick.pressure * 0.6;
  }

  get stage(): MatchStage { return this.current; }
  /** Seconds since the stage began. */
  get stageTime(): number { return this.clock; }
  /** Length of the stage in seconds, 0 when it waits for something. */
  get stageDuration(): number { return this.duration; }
  get score(): ScoreState { return this.rules.score; }
  /** Smoothed output of THE PRESSURE SYSTEM, 0..1. */
  get pressure(): number { return this.tension; }
  get view(): KickSnapshot { return this.shown; }
  get shooterCommands(): ShooterCommands { return this.shooterGate; }
  get keeperCommands(): KeeperCommands { return this.keeperGate; }
  /** The ceremony is over too: time to leave the match. */
  get finished(): boolean { return this.over; }
  /** The shootout has a winner. True from the deciding kick on, while the ceremony still plays. */
  get decided(): boolean { return this.rules.finished; }
  /** Second of the champions' song, from the replay of the kick that won the cup on; null otherwise. */
  get ceremony(): number | null { return this.party.time; }
  get landing(): LandingHint | null { return this.current === 'live' && this.humanRole === 'keeper' ? this.sim.landing : null; }
  get focusScale(): number { return this.current === 'live' && this.humanRole === 'keeper' && !this.sim.done ? focusAt(focusClock(this.sim), this.o.setup.difficulty) : 1; }

  get humanRole(): HumanRole {
    const h = this.o.setup.humans;
    const shoots = h.includes(this.kick.shooter);
    const keeps = h.includes(other(this.kick.shooter));
    return shoots && keeps ? 'both' : shoots ? 'shooter' : keeps ? 'keeper' : 'none';
  }

  /** The player taking the current kick: the squad rotates. */
  get kicker(): CharacterLook | null {
    const list = this.team(this.kick.shooter).players.kickers;
    return list[(this.kick.round - 1) % Math.max(1, list.length)] ?? null;
  }

  get waiting(): boolean { return this.frozen; }

  interrupt(): void {
    this.sim.forget();
    if (this.current !== 'live' || !this.sim.running || !this.o.setup.humans.includes(this.kick.shooter)) return;
    this.frozen = true;
    this.openGates();
  }

  carryOn(): void { this.frozen = false; this.openGates(); }

  /** Advance the match by scaled seconds. */
  update(dt: number): void {
    if (this.disposed || this.frozen) return;
    // The champions go on celebrating behind the results.
    if (this.over) { if (this.party.time !== null) this.party.advance(Math.min(dt, MAX_FRAME), this.o.songTime?.() ?? null); return; }
    if (!this.started) this.begin();
    if (this.untold) this.tell(this.untold.wasSudden);
    const d = this.party.advance(Math.min(dt, MAX_FRAME), this.o.songTime?.() ?? null);
    this.clock += d;
    this.updatePressure(d);
    if (this.current === 'replay') this.shown = this.replay.advance(d);
    else this.stepSim(Math.min(d, MAX_FRAME));
    if (this.current === 'trophy') { if (this.party.over) this.finish(); return; }
    if (this.current === 'live' && this.sim.done) this.settle();
    else if (this.duration > 0 && this.clock >= this.duration) this.advance();
  }

  /** Skip the current presentation stage. Interactive stages ignore it. */
  skip(): void {
    if (!this.started || this.over || this.duration <= 0) return;
    const guarded = this.current === 'reaction' || this.current === 'final' || this.current === 'trophy';
    if (guarded && this.clock < TUNING.flow.skipGuard) return;
    // Nobody throws his only cup away with a tap that was meant for the kick: the ceremony is left by asking twice.
    if (this.current === 'trophy') { if (this.party.ask()) this.finish(); }
    else if (this.champions) { if (this.current === 'reaction') this.advance(); else this.crown(true); }
    else if (this.current === 'reaction') this.afterReplay();
    else this.advance();
  }

  /** Leave the ceremony of the champions at once. */
  leave(): void { if (this.current === 'trophy' && !this.over) this.finish(); }

  /** What is settled so far: enough to go on another day. */
  get progress(): MatchProgress { return { kicks: this.kicks, stats: structuredClone(this.stats), resumed: this.resumed }; }

  /** This kick has gone too far to be taken again: whoever leaves now leaves with its result. */
  get counts(): boolean { return this.current === 'live' && !this.untold && !this.decided && this.sim.beyondRecall; }

  /**
   * The player leaves. A kick that counts is played to its end, unseen and unheard, with both men doing what they were doing: walking
   * out is not a way to take it again nor to refuse it. If he comes back after all, he finds it done.
   */
  conclude(): void {
    if (!this.counts) return;
    this.sim.mute();
    if (this.sim.running) this.sim.release();
    while (!this.sim.done) {
      this.shooterBrain?.update(SIM_DT, this.sim.snapshot, this.sim);
      this.keeperBrain?.update(SIM_DT, this.sim.observeKeeper(), this.sim);
      this.sim.step(SIM_DT);
    }
    const wasSudden = this.score.suddenDeath;
    this.frozen = false;
    this.count();
    this.untold = { wasSudden };
  }

  /** Final score and statistics. */
  result(): MatchResult { return { setup: this.o.setup, score: this.rules.score, stats: this.stats }; }

  /** Stop everything; further calls are ignored. */
  dispose(): void {
    this.disposed = true;
    this.shooterGate.sim = null;
    this.keeperGate.sim = null;
  }

  private begin(): void {
    this.started = true;
    this.o.bus.emit('match:start', this.o.setup);
    this.announceKick();
    this.enter('intro', TUNING.flow.intro);
  }

  private enter(stage: MatchStage, duration: number): void {
    const before = this.current;
    this.current = stage;
    this.clock = 0;
    this.duration = duration;
    if (!this.openGates()) this.sim.shuffle(0);
    this.o.bus.emit('match:stage', { stage, duration });
    // A run that was taken back needs no second whistle.
    if (stage === 'ready' && before !== 'live') this.o.bus.emit('world:whistle', { long: false });
    if (stage === 'final') this.o.bus.emit('world:whistle', { long: true });
  }

  /** People command the kick only while it is being taken and is not standing still. */
  private openGates(): boolean {
    const open = (this.current === 'ready' || this.current === 'live') && !this.frozen;
    const role = this.humanRole;
    this.shooterGate.sim = open && (role === 'shooter' || role === 'both') ? this.sim : null;
    this.keeperGate.sim = open && (role === 'keeper' || role === 'both') ? this.sim : null;
    return open;
  }

  /** The current timed stage is over: go to the next one. */
  private advance(): void {
    const F = TUNING.flow;
    switch (this.current) {
      case 'intro': this.enter('walkup', F.walkup); break;
      case 'walkup': this.enter('ready', 0); break;
      case 'reaction':
        if (this.champions) this.relive();
        else if (this.deservesReplay()) this.enter('replay', this.replay.play(this.keyMoment, this.sim.snapshot.outcome!.kind === 'save' ? TUNING.replay.afterSave : TUNING.replay.after));
        else this.afterReplay();
        break;
      case 'replay': if (this.champions) this.crown(false); else this.afterReplay(); break;
      case 'between':
        this.newKick();
        this.enter('walkup', F.walkup);
        break;
      case 'final': this.finish(); break;
      case 'trophy':
      case 'ready':
      case 'live': break;
    }
  }

  /** The kick that won the cup once more, slowly, whatever the settings say of replays: its key moment falls on the first hit of the song. */
  private relive(): void {
    const R = TUNING.replay.champion;
    const duration = this.replay.play(this.keyMoment, this.sim.snapshot.outcome!.kind === 'save' ? R.afterSave : R.after, R.max);
    this.party.start(this.replay.untilKey);
    this.enter('replay', duration);
  }

  /** The ceremony of the champions. */
  private crown(skipped: boolean): void {
    this.party.raise(skipped);
    this.enter('trophy', this.party.left);
    this.party.open();
  }

  private afterReplay(): void {
    if (this.rules.finished) this.enter('final', TUNING.flow.final);
    else this.enter('between', TUNING.flow.between);
  }

  private finish(): void {
    this.over = true;
    this.o.bus.emit('match:end', this.result());
  }

  /** The person has won the final of the cup: by a goal, by a save or by a miss of the rival. */
  private get champions(): boolean {
    const { setup } = this.o;
    return isCupFinal(setup) && this.score.winner !== null && setup.humans.includes(this.score.winner);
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
        else if (this.current === 'live' && sim.snapshot.phase === 'ready') { this.replay.clear(); this.enter('ready', 0); }
      }
      sim.step(SIM_DT);
      if (this.current === 'live' || this.current === 'reaction') this.replay.record(sim.snapshot);
    }
    this.shown = this.smooth.blend(sim.snapshot, this.acc / SIM_DT);
  }

  /** The kick has an outcome: score it and show the reaction. */
  private settle(): void {
    const wasSudden = this.score.suddenDeath;
    this.count();
    this.tell(wasSudden);
  }

  /** Everybody hears what the kick has changed, and the reaction begins. */
  private tell(wasSudden: boolean): void {
    this.untold = null;
    this.keyMoment = this.sim.momentAt;
    this.o.bus.emit('match:score', this.score);
    if (this.score.suddenDeath && !wasSudden) this.o.bus.emit('match:suddenDeath', {});
    // Statistics are already final here: whoever saves the result does not have to sit through the ceremony.
    if (this.rules.finished) this.o.bus.emit('match:decided', this.result());
    this.enter('reaction', TUNING.flow.reaction);
  }

  /** What a finished kick adds to the match. */
  private count(): void {
    const out = this.sim.snapshot.outcome!;
    const side = this.kick.shooter;
    if (out.timing === 'perfect') this.stats.perfect[side]++;
    if (out.kind === 'save') this.stats.saves[other(side)]++;
    if (out.topCorner) this.stats.topCorners[side]++;
    this.stats.bestSpeedKmh[side] = Math.max(this.stats.bestSpeedKmh[side], out.speedKmh);
    const intent = this.sim.intent;
    // Rivals learn from the kicks against them. Between two friends there is no rival, and one of the two is somebody else.
    if (intent && this.o.history && this.o.setup.humans.length === 1 && this.o.setup.humans[0] === side) {
      this.o.history.add({ initial: { ...intent.initialAim }, final: { ...intent.finalAim }, style: out.style, feinted: intent.feinted, scored: out.scored });
    }
    this.rules.register(out.scored);
    this.kicks += out.scored ? '1' : '0';
  }

  private deservesReplay(): boolean {
    if (!this.o.replays()) return false;
    const out = this.sim.snapshot.outcome!;
    const keeper = this.sim.snapshot.keeper;
    const stretched = keeper.target !== null && Math.abs(keeper.target.x - keeper.x) > 1.7;
    const greatSave = out.kind === 'save' && (out.touch === 'fingertip' || (stretched && out.timing !== 'soft'));
    return this.rules.finished || out.topCorner || out.hitPost || greatSave;
  }

  private newKick(): void {
    this.kick = this.nextSetup();
    this.sim = this.createSim();
    this.acc = 0;
    this.shown = this.smooth.cut(this.sim.snapshot);
    this.replay.clear();
    this.announceKick();
  }

  private announceKick(): void { this.o.bus.emit('match:kickSetup', this.kick); }

  private nextSetup(): KickSetup {
    const r = this.rules;
    const streak = Math.max(Math.abs(r.streak('home')), Math.abs(r.streak('away')));
    const matchPoint = r.matchPoint();
    return {
      index: r.index, shooter: r.shooter, round: r.round, matchPoint,
      pressure: computePressure({
        stakes: this.o.setup.stakes, round: r.round, kicksEach: TUNING.flow.kicksEach, matchPoint, suddenDeath: r.score.suddenDeath,
        streak, difference: Math.abs(r.score.home - r.score.away),
      }),
    };
  }

  private team(side: Side): TeamDef { return this.o.setup[side]; }

  private createSim(): KickSim {
    const { setup, bus, history } = this.o;
    const side = this.kick.shooter;
    const shooter = this.team(side);
    const keeper = this.team(other(side));
    const humanShooter = setup.humans.includes(side);
    const humanKeeper = setup.humans.includes(other(side));
    const seed = mixSeed(this.seed, 101 + this.kick.index * 7);
    this.shooterBrain = humanShooter ? null : new AIShooterBrain({
      skill: shooter.shooter, tendencies: shooter.tendencies, difficulty: setup.difficulty, pressure: this.kick.pressure, seed: mixSeed(seed, 11),
      who: whoIs(shooter.id, this.kicker), notBefore: humanKeeper && !this.kept ? this.o.newcomer ? TUNING.assist.firstRead.newcomer : TUNING.assist.firstRead.match : 0,
    });
    this.kept ||= humanKeeper;
    this.keeperBrain = humanKeeper ? null : new AIKeeperBrain({
      skill: keeper.keeper, difficulty: setup.difficulty, seed: mixSeed(seed, 12), pressure: this.kick.pressure,
      pace: scaled(shooter.shooter.power, TUNING.skill.power.flight), history: humanShooter ? history : undefined,
    });
    return new KickSim({
      foot: this.kicker?.foot ?? 'R', shooter: shooter.shooter, keeper: keeper.keeper, seed, bus, humanShooter, humanKeeper,
      difficulty: setup.difficulty, pressure: this.kick.pressure, water: WATER[setup.stadium],
    });
  }

  private updatePressure(dt: number): void {
    // Tension builds while walking up and peaks waiting for the kick; it lets go after the outcome.
    const relief = this.current === 'reaction' || this.current === 'replay' || this.current === 'between' ? 0.55 : 1;
    this.tension += (this.kick.pressure * relief - this.tension) * damp(dt, TUNING.flow.pressureTau);
    if (Math.abs(this.tension - this.lastTension) < 0.01) return;
    this.lastTension = this.tension;
    this.o.bus.emit('pressure:change', { value: this.tension });
  }
}
