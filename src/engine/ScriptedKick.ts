import type { KickFlow } from '../gameplay/MatchFlow';
import { TUNING } from '../gameplay/tuning';

/** Script of one penalty for captures and tests. Only the roles played by a human can be scripted. */
export interface KickScript {
  /** First aim, goal metres: what the body gives away. */
  aim: [number, number];
  /** Aim at the release. Default: `aim`. */
  final?: [number, number];
  /** Meter value of the release. Default 0.9 (perfect). */
  charge?: number;
  feint?: boolean;
  panenka?: boolean;
  /** Dive target and its moment in seconds relative to the strike (negative = before the ball is hit). */
  keeperDive?: { x: number; y: number; at: number };
}

/** Plays a KickScript through the same commands a player uses. */
export class ScriptedKick {
  private started = false;
  private feinted = false;
  private released = false;
  private dived = false;
  private strikeAt = -1;

  constructor(private readonly s: KickScript) {}

  /** True once every command has been sent. */
  get done(): boolean { return this.released && (this.dived || !this.s.keeperDive); }

  /** Call once per frame before the flow is updated. */
  update(flow: KickFlow): void {
    if (flow.stage !== 'ready' && flow.stage !== 'live') { flow.skip(); return; }
    const { aim, keeperDive } = this.s;
    const final = this.s.final ?? aim;
    const v = flow.view;
    const shoot = flow.shooterCommands;
    if (!this.started) {
      this.started = true;
      shoot.aim({ x: aim[0], y: aim[1] });
      shoot.startRun();
    } else if (!this.released) {
      if (this.s.feint && !this.feinted && v.kicker.run01 >= 0.35) { this.feinted = true; shoot.feint(); }
      if (v.meter.value > 0.45) shoot.aim({ x: final[0], y: final[1] });
      if (v.meter.value >= (this.s.charge ?? 0.9)) { this.released = true; shoot.release({ panenka: this.s.panenka ?? false }); }
    }
    // When the kicker is an AI the release belongs to it; the script only dives.
    if (v.phase === 'flight' || v.phase === 'strike') this.released = true;
    if (!keeperDive || this.dived) return;
    if (v.phase === 'flight' && this.strikeAt < 0) this.strikeAt = v.time;
    const since = this.strikeAt >= 0 ? v.time - this.strikeAt
      : v.phase === 'strike' ? v.kicker.t - TUNING.strike.lead
        : v.phase === 'runup' ? -TUNING.strike.lead - (1 - v.kicker.run01) * TUNING.run.time : -Infinity;
    if (since >= keeperDive.at) { this.dived = true; flow.keeperCommands.dive({ x: keeperDive.x, y: keeperDive.y }); }
  }
}
