import type { Difficulty, KeeperBrain, KeeperCommands, KeeperObservation, KeeperSkill, Vec2 } from '../core/contracts';
import { BALL, GOAL } from '../core/constants';
import { clamp, clamp01, damp, lerp } from '../gameplay/math';
import { Rng } from '../gameplay/rng';
import { baseFlightTime } from '../gameplay/shotSolver';
import { nervousness, scaled } from '../gameplay/skills';
import { TUNING } from '../gameplay/tuning';
import { KEEPER_PROFILES, type KeeperProfile } from './difficulty';
import { zoneOf, type Habits, type ShooterHistory } from './memory';

/** Construction options. */
export interface KeeperBrainOptions {
  skill: KeeperSkill;
  difficulty: Difficulty;
  seed: number;
  /** 0..1 from THE PRESSURE SYSTEM: a nervous keeper reads worse and moves later. Default 0. */
  pressure?: number;
  /** Usual flight time of this kicker relative to an average one: public knowledge, like the stars of a club. Default 1. */
  pace?: number;
  /** Memory of the human shooter; omit against AI kickers. */
  history?: ShooterHistory;
}

const NO_HABITS: Habits = { weight: 0, left: 0, center: 0, right: 0, switches: 0, panenka: 0, feints: 0, height: 0, width: 0, steady: 0 };
/** Flight time of a clean, hard shot: the reference for the "now" of a dive. */
const FAST = TUNING.shot.flight.perfect;
/** Typical |x| of a kick to a side, used as the centre of the side zones. */
const SIDE_X = 2.7;
/** Width of the likelihood used to interpret the body language, metres. */
const TELL_WIDTH = 1.35;
/** Seconds a kick across the body usually loses. */
const TURN_WAIT = 0.12;
/** Stride rate, relative to a normal run, that reveals the release. */
const RUSHED = 1.12;

/**
 * Rival goalkeeper. It only ever sees a KeeperObservation: the lagged body language before the strike and the ball after
 * it. It either commits on what the body says (blended with habits it remembers) or waits and reacts to the ball.
 */
export class AIKeeperBrain implements KeeperBrain {
  private readonly p: KeeperProfile;
  private readonly readError: Vec2;
  private readonly ballError: Vec2;
  private readonly spotError: Vec2;
  private readonly commits: boolean;
  private readonly hunch: boolean;
  private readonly bites: boolean;
  private readonly biteDelay: number;
  private readonly commitAt: number;
  private readonly reaction: number;
  private readonly choice: number;
  private readonly swaySeed: number;
  private readonly target: Vec2 = { x: 0, y: 0 };
  private readonly habits: Habits | null;
  /** 0..1 confidence in the habits. */
  private readonly trust: number;
  /** Where the keeper waits, metres from the centre: towards the corner that is repeated too much. */
  private readonly stand: number;
  /** Expected probability that the first aim is a lie. */
  private readonly switchRate: number;
  /** Side shown by the body half-way through the run. */
  private shownSide: -1 | 0 | 1 = 0;
  private paceDelay = 0;
  private lastTellX = 0;
  private turning = 0;
  private lastRun = 0;
  private rate: number = 1 / TUNING.run.time;
  private stutterTime = 0;
  private strikeTime = 0;
  private waitForBall = false;

  constructor(o: KeeperBrainOptions) {
    const rng = new Rng(o.seed);
    const p = (this.p = KEEPER_PROFILES[o.difficulty]);
    // Attributes move a profile around the average player: a five-star keeper reads and reacts visibly better.
    const S = TUNING.skill;
    const head = clamp01(o.pressure ?? 0) * nervousness(o.skill.composure);
    const reading = scaled(o.skill.reading, S.reading.error) * (1 + p.nerves * head);
    const reflex = scaled(o.skill.reflexes, S.reflexes.reaction);
    this.readError = { x: rng.gauss(p.tellNoise * reading), y: rng.gauss(p.tellNoise * reading * 0.4) };
    this.ballError = { x: rng.gauss(p.ballError), y: rng.gauss(p.ballError * 0.7) };
    this.spotError = { x: rng.gauss(p.aimError * reading), y: rng.gauss(p.aimError * reading * 0.8) };
    this.habits = o.history && p.memory > 0 ? o.history.habits() : null;
    this.trust = this.habits ? p.memory * clamp01(this.habits.weight / 5) : 0;
    const known = this.habits ?? NO_HABITS;
    // Even a fair mix of sides leaves some imbalance: only a clear favourite moves the keeper.
    const favour = known.right - known.left;
    this.stand = Math.sign(favour) * p.lean * this.trust * clamp01((Math.abs(favour) - 0.35) / 0.5);
    this.commits = rng.chance(p.commit);
    this.switchRate = clamp(lerp(p.doubt, known.switches, this.trust), 0.08, 0.88);
    this.hunch = rng.chance(p.hunch * scaled(o.skill.reading, S.reading.hunch));
    this.bites = rng.chance(p.bite * scaled(o.skill.composure, S.composure.bite) * (1 + 0.5 * head) * (1 - 0.85 * this.trust * known.feints));
    this.biteDelay = rng.range(0.14, 0.3);
    // Against a cannon the keeper has to leave earlier, and sees less.
    this.commitAt = p.commitAt + rng.gauss(p.commitSigma) + FAST * ((o.pace ?? 1) - 1) * p.scout;
    this.reaction = Math.max(0.16, (p.reaction + rng.gauss(p.reactionSigma)) * reflex + p.freeze * head);
    this.choice = rng.next();
    this.swaySeed = rng.range(0, 10);
  }

  /** Called every simulation step. */
  update(dt: number, obs: KeeperObservation, cmd: KeeperCommands): void {
    if (obs.self.phase !== 'set') return;
    this.sway(obs, cmd);
    if (obs.phase === 'ready' || obs.phase === 'settled') return;
    this.turning += ((obs.tell.x - this.lastTellX) / dt - this.turning) * damp(dt, 0.05);
    this.lastTellX = obs.tell.x;
    if (obs.stuttering) {
      this.stutterTime += dt;
      if (this.bites && this.stutterTime >= this.biteDelay) this.commit(obs, cmd);
      return;
    }
    if (obs.sinceStrike >= 0) {
      if (this.commits && !this.waitForBall && obs.sinceStrike >= this.commitAt + this.paceDelay + this.turnDelay(obs)) { this.commit(obs, cmd); if (!this.waitForBall) return; }
      if (obs.sinceStrike >= this.reaction) this.react(obs, cmd);
      return;
    }
    if (obs.phase === 'runup') {
      const v = (obs.run01 - this.lastRun) / dt;
      if (v > 0) this.rate = v;
      if (this.paceDelay === 0 && v * TUNING.run.time > RUSHED) this.readPace(obs.run01);
      if (this.lastRun < 0.52 && obs.run01 >= 0.52) this.shownSide = zoneOf(obs.tell.x + this.readError.x);
      this.lastRun = obs.run01;
    } else this.strikeTime += dt;
    const eta = obs.phase === 'runup' ? (1 - obs.run01) / this.rate + TUNING.strike.lead : TUNING.strike.lead - this.strikeTime;
    if (this.commits && !this.waitForBall && -eta >= this.commitAt + this.paceDelay + this.turnDelay(obs)) this.commit(obs, cmd);
  }

  /** Small weight shifts before the kick: life for the viewer, little information for the shooter. */
  private sway(obs: KeeperObservation, cmd: KeeperCommands): void {
    const calm = obs.phase === 'ready' ? 1 : clamp01(1 - obs.run01 * 1.6);
    const want = this.stand + 0.2 * calm * Math.sin(obs.time * 1.7 + this.swaySeed) * Math.sin(obs.time * 0.6 + this.swaySeed * 2);
    cmd.shuffle(clamp((want - obs.self.x) * 5, -0.6, 0.6));
  }

  /** The stride quickened at `run01`: the kicker has already released. The earlier, the slower the ball will be. */
  private readPace(run01: number): void {
    const M = TUNING.meter;
    const charge = clamp((run01 - M.startAt) / (1 - M.startAt), 0, 1) * M.max;
    this.paceDelay = Math.max(1e-4, (baseFlightTime(charge, false) - FAST) * this.p.pace);
  }

  /** Hips that turned away from the side they promised strike with less pace: the dive can wait a little. */
  private turnDelay(obs: KeeperObservation): number {
    const side = zoneOf(obs.tell.x + this.readError.x);
    return this.shownSide !== 0 && side === -this.shownSide ? TURN_WAIT * this.p.pace : 0;
  }

  /** Dive on body language and habits. Choosing the centre means staying up and waiting for the ball. */
  private commit(obs: KeeperObservation, cmd: KeeperCommands): void {
    const h = this.habits;
    const trust = this.trust;
    const seenX = clamp(obs.tell.x + this.turning * this.p.trend + this.readError.x, -3.6, 3.6);
    const seenY = obs.tell.y + this.readError.y;
    const like = (c: number): number => Math.exp(-((seenX - c) ** 2) / (2 * TELL_WIDTH * TELL_WIDTH));
    // What the body showed early is a promise that this kicker keeps or breaks with a known frequency.
    const promise = (side: -1 | 1): number => (this.shownSide === 0 ? 0.5 : side === this.shownSide ? 1 - this.switchRate : this.switchRate);
    const body = this.hunch ? 0 : 1;
    const known = trust * 0.85;
    let pl = lerp(0.44, h ? h.left : 0, known) * promise(-1) * 2 * lerp(1, like(-SIDE_X) + 0.02, body);
    let pc = lerp(0.12, h ? h.center : 0, known) * lerp(1, like(0) + 0.02, body);
    let pr = lerp(0.44, h ? h.right : 0, known) * promise(1) * 2 * lerp(1, like(SIDE_X) + 0.02, body);
    // Sharpen: a keeper acts on the best guess most of the time but is never a machine.
    if (!this.hunch) { pl *= pl; pc *= pc; pr *= pr; }
    const pick = this.choice * (pl + pc + pr);
    const side = pick < pl ? -1 : pick < pl + pc ? 0 : 1;
    if (side === 0 && !obs.stuttering) { this.waitForBall = true; return; }
    const width = lerp(clamp(Math.abs(seenX), 2, 3.35), h && trust > 0.3 ? clamp(h.width, 2, 3.35) : 2.8, this.hunch ? 0.8 : 0.22);
    const shelf = h ? trust * h.steady : 0;
    const height = lerp(seenY, h && trust > 0.3 ? h.height : 1, this.hunch ? 0.8 : 0.1 + 0.35 * shelf);
    this.go(cmd, (side || (this.choice < 0.5 ? -1 : 1)) * width + this.spotError.x, height + this.spotError.y);
  }

  /** Dive on the ball that is actually coming. Spin is invisible to the eye, so curl still deceives. */
  private react(obs: KeeperObservation, cmd: KeeperCommands): void {
    const v = obs.ballVel;
    if (v.z > -1) return;
    const eta = (obs.ballPos.z - 0.25) / -v.z;
    if (eta <= 0) return;
    // The longer the ball is watched the smaller the error.
    const err = clamp(eta / 0.5, 0.25, 1);
    const x = obs.ballPos.x + v.x * eta + this.ballError.x * err;
    const y = Math.max(BALL.radius, obs.ballPos.y + v.y * eta - 4.905 * eta * eta) + this.ballError.y * err;
    if (Math.abs(x) > GOAL.halfWidth + 0.7 || y > GOAL.height + 0.9) return;
    const far = clamp01(Math.abs(x - obs.self.x) / TUNING.keeper.fullWidth);
    const need = TUNING.dive.load + TUNING.dive.extendTime * lerp(TUNING.keeper.nearExtend, 1, far);
    if (eta > need + 0.07) return;
    this.go(cmd, x, y);
  }

  private go(cmd: KeeperCommands, x: number, y: number): void {
    this.target.x = clamp(x, -GOAL.halfWidth + 0.15, GOAL.halfWidth - 0.15);
    this.target.y = clamp(y, 0.2, GOAL.height - 0.1);
    cmd.dive(this.target);
  }
}
