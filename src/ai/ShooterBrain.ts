import type { Difficulty, KickSnapshot, ShooterBrain, ShooterCommands, ShooterSkill, TeamDef, Vec2 } from '../core/contracts';
import { BALL, GOAL } from '../core/constants';
import { clamp, damp, lerp } from '../gameplay/math';
import { Rng } from '../gameplay/rng';
import { nervousness, scaled } from '../gameplay/skills';
import { TUNING } from '../gameplay/tuning';
import { SHOOTER_PROFILES, type ShooterProfile } from './difficulty';
import { temperOf, TEMPERS, TENSE_WAIT } from './temper';

/** Time constant of a change of aim in the run, seconds. */
const TURN_TIME = 0.045;
/** Charge that goes by while the aim changes sides: a lie always ends in time for the shot that it hides. */
const TURN_ROOM = (4 * TURN_TIME * TUNING.meter.max) / TUNING.run.time;

/** Construction options. */
export interface ShooterBrainOptions {
  skill: ShooterSkill;
  tendencies: TeamDef['tendencies'];
  difficulty: Difficulty;
  /** 0..1 from THE PRESSURE SYSTEM: a rival under pressure times and aims worse. */
  pressure: number;
  seed: number;
  /** Identity of the player: his habit before the run belongs to him, not to the kick. Default: the seed. */
  who?: number;
  /** Shortest wait after the whistle, seconds: a person who meets the goal for the first time has something to read. Default 0. */
  notBefore?: number;
}

/**
 * Rival kicker. Plans a kick from the club's habits and then plays it through the same reticle, meter and buttons as a
 * human, with natural timing error that grows with pressure and shrinks with composure.
 */
export class AIShooterBrain implements ShooterBrain {
  private readonly p: ShooterProfile;
  private readonly wait: number;
  private readonly first: Vec2;
  private readonly final: Vec2;
  private readonly switchAt: number;
  private readonly feintAt: number;
  private readonly panenka: boolean;
  private readonly charge: number;
  private readonly noticesDive: boolean;
  private readonly cursor: Vec2 = { x: 0, y: 1 };
  private readonly wander: number;
  /** Seconds since the whistle: brains only live in the interactive stages. */
  private waited = 0;
  private diveSeen = 0;
  private changed = false;

  constructor(o: ShooterBrainOptions) {
    const rng = new Rng(o.seed);
    const p = (this.p = SHOOTER_PROFILES[o.difficulty]);
    const t = o.tendencies;
    const temper = TEMPERS[temperOf(t, o.who ?? o.seed)];
    this.wait = Math.max(o.notBefore ?? 0, rng.range(temper.wait[0], temper.wait[1]) * (1 + TENSE_WAIT * o.pressure));
    this.wander = rng.range(0, 10);

    const total = t.left + t.center + t.right || 1;
    const pick = rng.next() * total;
    const side = pick < t.left ? -1 : pick < t.left + t.center ? 0 : 1;
    // A chip is one way of going down the middle: the shares the player can read in the cup stay true.
    this.panenka = rng.chance(Math.min(1, t.panenka / Math.max(1e-6, t.center))) && side === 0;
    const bold = clamp(t.boldness + rng.gauss(0.18), 0, 1);
    const high = rng.chance(t.high);
    const maxX = GOAL.halfWidth - BALL.radius - p.margin;
    const maxY = GOAL.height - BALL.radius - p.margin * 0.75;
    const x = side === 0 ? rng.range(-0.7, 0.7) : side * lerp(1.9, maxX, 0.45 + 0.55 * bold);
    const y = side === 0 ? rng.range(1.1, maxY) : high ? rng.range(1.45, maxY) : rng.range(0.25, 1.15);
    const head = o.pressure * nervousness(o.skill.composure);
    const hand = scaled(o.skill.accuracy, TUNING.skill.accuracy.sigma);
    const shake = p.aimSigma * hand * (1 + p.shake * head);
    const ex = rng.gauss(shake);
    const ey = rng.gauss(shake * 0.6);
    this.final = { x: x + ex, y: Math.max(0.2, y + ey) };

    // Deception: show another side first, change in the last strides.
    const deceive = rng.chance(p.deceive * temper.lies);
    const fakeSide = side === 0 ? (rng.chance(0.5) ? 1 : -1) : -side;
    const fake = { x: fakeSide * rng.range(1.6, 2.9), y: rng.range(0.4, 1.6) };
    this.first = this.panenka || deceive ? fake : { x: this.final.x + rng.gauss(0.35), y: this.final.y + rng.gauss(0.2) };
    this.switchAt = rng.range(p.turnAt[0], p.turnAt[1]);
    const feint = rng.chance(t.feint);
    const feintAt = rng.range(0.35, 0.7);
    this.feintAt = feint ? feintAt : -1;

    const nerves = p.nerves * head;
    const error = rng.gauss(p.meterSigma + nerves) + p.meterBias + nerves * 0.35;
    const mood = rng.next();
    const [lo, hi] = TUNING.meter.sweet;
    const wish = this.panenka ? lerp(0.8, 0.9, mood) : mood < p.soft ? rng.range(0.34, 0.52) : mood < p.soft + p.safe ? rng.range(0.62, 0.78) : (lo + hi) / 2;
    this.charge = clamp(wish + error, 0.2, 1.2);
    this.noticesDive = rng.chance(p.punish);
  }

  /** Called every simulation step. */
  update(dt: number, snap: KickSnapshot, cmd: ShooterCommands): void {
    const k = snap.kicker;
    if (snap.phase === 'ready') {
      this.waited += dt;
      const c = Math.min(1, this.waited / this.wait);
      this.glide(dt, lerp(Math.sin(k.t * 1.3 + this.wander) * 2.2, this.first.x, c * c), lerp(1 + Math.sin(k.t * 0.9 + this.wander) * 0.5, this.first.y, c), 0.16, cmd);
      if (this.waited >= this.wait) cmd.startRun();
      return;
    }
    if (snap.phase !== 'runup' || snap.meter.released) return;
    this.watchKeeper(dt, snap);
    const turn = this.changed || k.run01 >= this.switchAt || snap.meter.value >= this.charge - TURN_ROOM;
    const aim = turn ? this.final : this.first;
    this.glide(dt, aim.x, aim.y, TURN_TIME, cmd);
    if (this.feintAt > 0 && k.run01 >= this.feintAt) cmd.feint();
    if (k.phase === 'runup' && snap.meter.value >= this.charge) cmd.release({ panenka: this.panenka && !this.changed });
  }

  /** A keeper who leaves early is punished: the kick goes where they are not, if there is time to see it. */
  private watchKeeper(dt: number, snap: KickSnapshot): void {
    if (!this.noticesDive || this.changed || !snap.keeper.target) return;
    this.diveSeen += dt;
    if (this.diveSeen < this.p.punishDelay || snap.kicker.run01 > 0.86) return;
    this.changed = true;
    const side = Math.sign(snap.keeper.target.x - snap.keeper.x) || 1;
    if (Math.sign(this.final.x) === side || Math.abs(this.final.x) < 0.9) this.final.x = -side * Math.max(1.9, Math.abs(this.final.x));
  }

  private glide(dt: number, x: number, y: number, tau: number, cmd: ShooterCommands): void {
    const f = damp(dt, tau);
    this.cursor.x += (x - this.cursor.x) * f;
    this.cursor.y += (y - this.cursor.y) * f;
    cmd.aim(this.cursor);
  }
}
