import type { KickSnapshot } from '../core/contracts';
import { clamp, invLerp, lerp } from './math';
import { copySnapshot, createFrame, lerpSnapshot, type SnapshotFrame } from './snapshot';
import { TUNING } from './tuning';

/** Ring recorder of simulation snapshots with interpolated playback. Allocation-free after construction. */
export class Replay {
  private readonly frames: SnapshotFrame[] = [];
  private readonly out = createFrame();
  private head = 0;
  private count = 0;
  private nextAt = -Infinity;
  private from = 0;
  private to = 0;
  private key = 0;
  private cursor = 0;

  constructor(private readonly hz: number = TUNING.replay.hz, seconds: number = TUNING.replay.seconds) {
    for (let i = 0; i < Math.ceil(hz * seconds) + 2; i++) this.frames.push(createFrame());
  }

  /** Forget everything (new kick). */
  clear(): void { this.head = 0; this.count = 0; this.nextAt = -Infinity; }

  /** Offer the live snapshot; stored at the recorder's own rate. */
  record(snap: KickSnapshot): void {
    if (snap.time + 1e-9 < this.nextAt) return;
    this.nextAt = Math.max(this.nextAt + 1 / this.hz, snap.time + 0.5 / this.hz);
    copySnapshot(snap, this.frames[this.head]!);
    this.head = (this.head + 1) % this.frames.length;
    this.count = Math.min(this.count + 1, this.frames.length);
  }

  /** Oldest recorded time. */
  get start(): number { return this.count ? this.at(0).time : 0; }
  /** Newest recorded time. */
  get end(): number { return this.count ? this.at(this.count - 1).time : 0; }

  /** Interpolated snapshot at a simulation time. The returned object is reused. */
  sample(time: number): KickSnapshot {
    if (this.count === 0) return this.out.snap;
    let lo = 0;
    let hi = this.count - 1;
    const t = clamp(time, this.at(lo).time, this.at(hi).time);
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.at(mid).time <= t) lo = mid; else hi = mid;
    }
    const a = this.at(lo);
    const b = this.at(hi);
    lerpSnapshot(a, b, b.time > a.time ? (t - a.time) / (b.time - a.time) : 0, this.out);
    return this.out.snap;
  }

  /** Prepare playback around a key moment, until `after` simulated seconds past it. Returns its duration in presentation seconds. */
  play(keyTime: number, after: number = TUNING.replay.after, maxDuration: number = TUNING.flow.replayMax): number {
    const R = TUNING.replay;
    this.key = keyTime;
    this.to = Math.min(keyTime + after, this.end);
    this.from = Math.max(keyTime - R.before, this.start);
    let duration = this.duration();
    while (duration > maxDuration && this.from < keyTime - 0.1) { this.from += 0.02; duration = this.duration(); }
    this.cursor = this.from;
    return Math.min(duration, maxDuration);
  }

  /** Presentation seconds from the cursor to the key moment. */
  get untilKey(): number { return this.span(this.cursor, this.key); }

  /** Advance playback and return the snapshot to draw. */
  advance(dt: number): KickSnapshot {
    this.cursor = Math.min(this.to, this.cursor + dt * this.speedAt(this.cursor));
    return this.sample(this.cursor);
  }

  /** Simulation time being shown. */
  get time(): number { return this.cursor; }

  private speedAt(t: number): number {
    const R = TUNING.replay;
    const k = invLerp(R.slowRadius, R.slowRadius + 0.2, Math.abs(t - this.key));
    return lerp(R.speed[1], R.speed[0], k);
  }

  private duration(): number { return this.span(this.from, this.to); }

  /** Presentation seconds between two simulation times. */
  private span(from: number, to: number): number {
    let d = 0;
    for (let t = from; t < to; t += 0.01) d += 0.01 / this.speedAt(t);
    return d;
  }

  private at(i: number): KickSnapshot {
    const n = this.frames.length;
    return this.frames[(this.head - this.count + i + n * 2) % n]!.snap;
  }
}
