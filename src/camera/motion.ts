import type { Vec3 } from '../core/contracts';

/** Faster than anybody runs: the target was teleported by a cut, not moved. Metres per second. */
const TELEPORT = 16;
/** Longest integration step of the springs, seconds. */
const STEP = 1 / 90;

/** Quintic ease with zero speed and acceleration at both ends. */
export const ease = (t: number): number => { const k = t < 0 ? 0 : t > 1 ? 1 : t; return k * k * k * (k * (k * 6 - 15) + 10); };
/** Linear mix. */
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Limit to a range. */
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
/** Angle wrapped to -PI..PI. */
export const wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

/**
 * Operator's hands on a moving target: a critically damped spring that also matches the target's speed, so a running
 * player is followed without trailing behind, and steps of the animation do not reach the picture.
 */
export class Follow {
  readonly p: Vec3 = { x: 0, y: 1.2, z: 0 };
  readonly v: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly last: Vec3 = { x: 0, y: 0, z: 0 };
  private fresh = true;

  /** `stiffness` in 1/s: higher follows tighter. Faster than `limit` m/s is a jump. */
  constructor(private readonly stiffness = 7, private readonly limit = TELEPORT) {}

  /** Forget the past: the next update starts exactly on the target. */
  reset(): void { this.fresh = true; }

  /** Horizontal speed, m/s. */
  get speed(): number { return Math.sqrt(this.v.x * this.v.x + this.v.z * this.v.z); }

  update(target: Vec3, dt: number): void {
    const { p, v, last } = this;
    const mx = target.x - last.x, my = target.y - last.y, mz = target.z - last.z;
    const moved = Math.sqrt(mx * mx + my * my + mz * mz);
    if (this.fresh || moved > Math.max(0.5, this.limit * dt)) {
      this.fresh = false;
      p.x = target.x; p.y = target.y; p.z = target.z;
      v.x = 0; v.y = 0; v.z = 0;
    } else if (dt > 0) {
      const n = Math.max(1, Math.ceil(dt / STEP));
      const h = dt / n;
      const vx = (target.x - last.x) / dt, vy = (target.y - last.y) / dt, vz = (target.z - last.z) / dt;
      const w = this.stiffness, w2 = w * w;
      for (let i = 1; i <= n; i++) {
        const back = dt - h * i;
        v.x += (w2 * (target.x - vx * back - p.x) + 2 * w * (vx - v.x)) * h;
        v.y += (w2 * (target.y - vy * back - p.y) + 2 * w * (vy - v.y)) * h;
        v.z += (w2 * (target.z - vz * back - p.z) + 2 * w * (vz - v.z)) * h;
        p.x += v.x * h; p.y += v.y * h; p.z += v.z * h;
      }
    }
    last.x = target.x; last.y = target.y; last.z = target.z;
  }
}

/** Smooth repeatable noise in -1..1: three slow waves that never line up. `seed` picks another take. */
export function sway(t: number, seed: number): number {
  return 0.55 * Math.sin(t * 1.37 + seed * 1.7) + 0.3 * Math.sin(t * 3.11 + seed * 4.1) + 0.15 * Math.sin(t * 6.73 + seed * 2.3);
}

/** Fast repeatable noise in -1..1 for impacts. */
export function rattle(t: number, seed: number): number {
  return 0.6 * Math.sin(t * 71 + seed * 2.1) + 0.4 * Math.sin(t * 113 + seed * 5.3);
}
