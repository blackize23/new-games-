import type { TimeDirectorApi } from '../engine/viewContracts';

/** Longest total freeze that overlapping hit-stops may add up to, seconds. */
const MAX_FREEZE = 0.14;

const ease = (t: number): number => { const k = t < 0 ? 0 : t > 1 ? 1 : t; return k * k * (3 - 2 * k); };

/**
 * Turns real seconds into presentation seconds: slow motion with eased edges plus hit-stop. The envelope runs on real
 * time and is frozen while a hit-stop lasts, so both can overlap. Deterministic and allocation-free.
 */
export class TimeDirector implements TimeDirectorApi {
  private freeze = 0;
  private clock = 0;
  private from = 1;
  private to = 1;
  private inTime = 0;
  private hold = 0;
  private outTime = 0;
  private active = false;

  /** Current time scale: 0 while frozen, 1 in normal play. */
  get scale(): number { return this.freeze > 0 ? 0 : this.envelope(this.clock); }

  /** Ease to `scale` in `inTime`, hold, then ease back to 1 in `outTime` (real seconds). A new call takes over smoothly. */
  slowmo(scale: number, hold: number, inTime = 0.08, outTime = 0.35): void {
    this.from = this.envelope(this.clock);
    this.to = Math.max(0.02, scale);
    this.inTime = Math.max(0, inTime);
    this.hold = Math.max(0, hold);
    this.outTime = Math.max(0, outTime);
    this.clock = 0;
    this.active = true;
  }

  /** Freeze for a few real milliseconds. Overlapping requests keep the longest one. */
  hitStop(ms: number): void { this.freeze = Math.min(MAX_FREEZE, Math.max(this.freeze, ms / 1000)); }

  /** Back to normal time at once. */
  reset(): void { this.freeze = 0; this.active = false; this.clock = 0; }

  /** Consume `realDt` seconds and return how much presentation time passed. */
  update(realDt: number): number {
    const frozen = Math.min(this.freeze, realDt);
    this.freeze -= frozen;
    // Rounding leftovers must not hold the picture for one more frame.
    if (this.freeze < 1e-6) this.freeze = 0;
    const dt = realDt - frozen;
    if (!this.active) return dt;
    // The middle of the step is the exact mean of a linear ramp and close enough for the eased one.
    const scaled = dt * this.envelope(this.clock + dt / 2);
    this.clock += dt;
    if (this.clock >= this.inTime + this.hold + this.outTime) { this.active = false; this.clock = 0; }
    return scaled;
  }

  private envelope(t: number): number {
    if (!this.active) return 1;
    if (t < this.inTime) return this.from + (this.to - this.from) * ease(t / this.inTime);
    const t1 = t - this.inTime;
    if (t1 < this.hold) return this.to;
    if (this.outTime === 0) return 1;
    return this.to + (1 - this.to) * ease((t1 - this.hold) / this.outTime);
  }
}
