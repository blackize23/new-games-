import type { KeeperBrain, KeeperCommands, KickSnapshot, ShooterBrain, ShooterCommands, Vec2 } from '../../../src/core/contracts';
import type { LandingHint } from '../../../src/gameplay/KickSim';
import { Rng } from '../../../src/gameplay/rng';

/** Parameters of the modelled competent player with the ball. */
export const HUMAN_SHOOTER = { switchRate: 0.3, timingSigma: 0.045, timingBias: 0.004, aimSigma: 0.14, panenka: 0.03, feint: 0.08 } as const;
/** Parameters of the modelled competent player in goal. */
export const HUMAN_KEEPER = { reaction: 0.25, reactionSigma: 0.035, commit: 0.5, commitSigma: 0.06, readX: 0.6, readY: 0.4, clickSigma: 0.2 } as const;

/** Meter units per second during a plain run: converts timing error in seconds to meter error. */
const METER_RATE = 1.04;

/** A competent human kicker: usually hunts the sweet zone and a corner, changes side in 30 % of the kicks. */
export class ModelShooter implements ShooterBrain {
  private readonly first: Vec2;
  private readonly final: Vec2;
  private readonly charge: number;
  private readonly switchAt: number;
  private readonly panenka: boolean;
  private readonly feintAt: number;

  constructor(seed: number) {
    const r = new Rng(seed);
    const zone = r.next();
    const side = zone < 0.42 ? -1 : zone < 0.56 ? 0 : 1;
    const x = side === 0 ? r.range(-0.7, 0.7) : side * r.range(2.3, 3.3);
    const h = r.next();
    const y = h < 0.45 ? r.range(0.25, 0.9) : h < 0.7 ? r.range(0.9, 1.6) : r.range(1.6, 2.15);
    this.final = { x: x + r.gauss(HUMAN_SHOOTER.aimSigma), y: Math.max(0.15, y + r.gauss(HUMAN_SHOOTER.aimSigma)) };
    const turn = r.chance(HUMAN_SHOOTER.switchRate);
    const other = side === 0 ? (r.chance(0.5) ? 1 : -1) : -side;
    const fake = { x: other * r.range(1.8, 3), y: r.range(0.5, 1.5) };
    this.first = turn ? fake : { x: this.final.x + r.gauss(0.3), y: this.final.y + r.gauss(0.2) };
    this.switchAt = r.range(0.45, 0.68);
    this.charge = 0.9 + (r.gauss(HUMAN_SHOOTER.timingSigma) + HUMAN_SHOOTER.timingBias) * METER_RATE;
    this.panenka = r.chance(HUMAN_SHOOTER.panenka);
    this.feintAt = r.chance(HUMAN_SHOOTER.feint) ? r.range(0.35, 0.65) : 2;
  }

  update(_dt: number, s: KickSnapshot, c: ShooterCommands): void {
    if (s.phase === 'ready') { c.aim(this.first); if (s.time > 0.3) c.startRun(); return; }
    if (s.phase !== 'runup' || s.meter.released) return;
    c.aim(s.kicker.run01 >= this.switchAt ? this.final : this.first);
    if (s.kicker.run01 >= this.feintAt) c.feint();
    if (s.kicker.phase === 'runup' && s.meter.value >= this.charge) c.release({ panenka: this.panenka });
  }
}

/** A competent human keeper: half of the time trusts the body language, otherwise reacts to the marker in 250 ms. */
export class ModelKeeper implements KeeperBrain {
  private readonly commits: boolean;
  private readonly commitAt: number;
  private readonly reaction: number;
  private readonly read: Vec2;
  private readonly click: Vec2;

  constructor(seed: number, private readonly landing: () => LandingHint | null) {
    const r = new Rng(seed);
    this.commits = r.chance(HUMAN_KEEPER.commit);
    this.commitAt = r.gauss(HUMAN_KEEPER.commitSigma);
    this.reaction = HUMAN_KEEPER.reaction + r.gauss(HUMAN_KEEPER.reactionSigma);
    this.read = { x: r.gauss(HUMAN_KEEPER.readX), y: r.gauss(HUMAN_KEEPER.readY) };
    this.click = { x: r.gauss(HUMAN_KEEPER.clickSigma), y: r.gauss(HUMAN_KEEPER.clickSigma) };
  }

  private strike = 0;

  update(dt: number, o: Parameters<KeeperBrain['update']>[1], c: KeeperCommands): void {
    if (o.self.phase !== 'set') return;
    if (o.phase === 'strike') this.strike += dt;
    const t = o.sinceStrike >= 0 ? o.sinceStrike : o.phase === 'strike' ? this.strike - 0.2 : -1;
    const x = o.tell.x + this.read.x;
    if (this.commits && t >= this.commitAt && Math.abs(x) > 1) {
      c.dive({ x: Math.sign(x) * Math.max(2.3, Math.min(3.1, Math.abs(x))), y: Math.max(0.3, Math.min(2.1, o.tell.y + this.read.y)) });
      return;
    }
    if (o.sinceStrike < this.reaction) return;
    const hint = this.landing();
    if (hint) c.dive({ x: hint.at.x + this.click.x, y: hint.at.y + this.click.y });
  }
}
