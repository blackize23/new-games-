import type { Vec3 } from '../core/contracts';

/** Result of the last successful `sweepCapsule`. Reused: read it before sweeping again. */
export interface SweepHit {
  /** 0..1 fraction of the slice. */
  t: number;
  /** Unit normal from the capsule axis towards the ball. */
  nx: number; ny: number; nz: number;
  /** Position along the capsule segment, 0 = a … 1 = b. */
  s: number;
  /** Clearance at the contact; negative when the ball started inside. */
  gap: number;
}

const TOLERANCE = 1e-4;
/** Grazing paths converge slowly; after this many advances the ball is a hair away and counts as touching. */
const MAX_ADVANCES = 64;

/**
 * Continuous collision of a point moving p0 → p1 with a segment moving (a0,b0) → (a1,b1), at distance `reach`
 * (sphere radius + capsule radius). Conservative advancement: it can never step over the surface, whatever the speeds.
 * Contacts that are already separating are not reported.
 */
export function sweepCapsule(
  p0: Vec3, p1: Vec3, a0: Vec3, b0: Vec3, a1: Vec3, b1: Vec3, reach: number, out: SweepHit,
): boolean {
  const dpx = p1.x - p0.x, dpy = p1.y - p0.y, dpz = p1.z - p0.z;
  const dax = a1.x - a0.x, day = a1.y - a0.y, daz = a1.z - a0.z;
  const dbx = b1.x - b0.x, dby = b1.y - b0.y, dbz = b1.z - b0.z;
  const ra = Math.sqrt((dpx - dax) ** 2 + (dpy - day) ** 2 + (dpz - daz) ** 2);
  const rb = Math.sqrt((dpx - dbx) ** 2 + (dpy - dby) ** 2 + (dpz - dbz) ** 2);
  const speed = Math.max(ra, rb);
  let t = 0;
  for (let i = 0; ; i++) {
    const ax = a0.x + dax * t, ay = a0.y + day * t, az = a0.z + daz * t;
    const ex = b0.x + dbx * t - ax, ey = b0.y + dby * t - ay, ez = b0.z + dbz * t - az;
    const px = p0.x + dpx * t - ax, py = p0.y + dpy * t - ay, pz = p0.z + dpz * t - az;
    const len2 = ex * ex + ey * ey + ez * ez;
    const s = len2 > 1e-12 ? Math.min(1, Math.max(0, (px * ex + py * ey + pz * ez) / len2)) : 0;
    let nx = px - ex * s, ny = py - ey * s, nz = pz - ez * s;
    const dist = Math.sqrt(nx * nx + ny * ny + nz * nz);
    const gap = dist - reach;
    if (gap <= TOLERANCE || i === MAX_ADVANCES) {
      if (dist > 1e-9) {
        nx /= dist; ny /= dist; nz /= dist;
      } else {
        // Dead on the axis: push back the way the ball came.
        const d = Math.sqrt(dpx * dpx + dpy * dpy + dpz * dpz) || 1;
        nx = -dpx / d; ny = -dpy / d; nz = -dpz / d;
        if (nx === 0 && ny === 0 && nz === 0) ny = 1;
      }
      const vx = dpx - dax - (dbx - dax) * s;
      const vy = dpy - day - (dby - day) * s;
      const vz = dpz - daz - (dbz - daz) * s;
      if (vx * nx + vy * ny + vz * nz >= 0) return false;
      out.t = t; out.nx = nx; out.ny = ny; out.nz = nz; out.s = s; out.gap = gap;
      return true;
    }
    if (gap > speed * (1 - t)) return false;
    t += gap / speed;
    if (t > 1) return false;
  }
}
