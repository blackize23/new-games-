import type { Vec3 } from '../core/contracts';
import { BALL } from '../core/constants';
import { PHYSICS } from './tuning';

const R = BALL.radius;
const { gravity: G, air: AIR, ground: GROUND, inertia: I } = PHYSICS;
/** Share of the slip removed by an impulse that makes the ball roll without slipping. */
const STICK = 1 / (1 + 1 / I);

/**
 * Flight and ground dynamics shared by the live simulation, the shot solver and the predictions, so that what the
 * solver promises is what the ball does. `predict` computes a straight chord over a time slice; the caller finds the
 * first obstacle on it, `commit`s that fraction and applies the contact.
 */
export class BallBody {
  /** Rolling or sliding on the grass: gravity is balanced and y stays at the radius. */
  grounded = false;
  /** End of the predicted slice. */
  readonly nextPos: Vec3 = { x: 0, y: 0, z: 0 };
  readonly nextVel: Vec3 = { x: 0, y: 0, z: 0 };
  readonly nextSpin: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(readonly pos: Vec3, readonly vel: Vec3, readonly spin: Vec3) {}

  /** Recomputes `grounded` after somebody else moved or kicked the ball. */
  wake(): void {
    if (this.pos.y < R) this.pos.y = R;
    this.grounded = this.pos.y <= R + 1e-6 && this.vel.y <= 1e-6;
    if (this.grounded) this.vel.y = 0;
  }

  /** Free motion over `h` seconds: exact for gravity, midpoint for drag and Magnus. */
  predict(h: number): void {
    const { pos: p, vel: v, spin: w, nextPos: q, nextVel: u, nextSpin: n } = this;
    if (this.grounded) {
      this.predictOnGround(h);
      return;
    }
    const half = h * 0.5;
    let k = AIR.drag * Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
    const mx = v.x + half * (AIR.magnus * (w.y * v.z - w.z * v.y) - k * v.x);
    const my = v.y + half * (AIR.magnus * (w.z * v.x - w.x * v.z) - k * v.y - G);
    const mz = v.z + half * (AIR.magnus * (w.x * v.y - w.y * v.x) - k * v.z);
    k = AIR.drag * Math.sqrt(mx * mx + my * my + mz * mz);
    u.x = v.x + h * (AIR.magnus * (w.y * mz - w.z * my) - k * mx);
    u.y = v.y + h * (AIR.magnus * (w.z * mx - w.x * mz) - k * my - G);
    u.z = v.z + h * (AIR.magnus * (w.x * my - w.y * mx) - k * mz);
    q.x = p.x + half * (v.x + u.x);
    q.y = p.y + half * (v.y + u.y);
    q.z = p.z + half * (v.z + u.z);
    const decay = Math.exp(-AIR.spinDecay * h);
    n.x = w.x * decay;
    n.y = w.y * decay;
    n.z = w.z * decay;
  }

  private predictOnGround(h: number): void {
    const { pos: p, vel: v, spin: w, nextPos: q, nextVel: u, nextSpin: n } = this;
    const load = G - AIR.magnus * (w.z * v.x - w.x * v.z);
    if (load < 0) {
      this.grounded = false;
      this.predict(h);
      return;
    }
    const speed = Math.sqrt(v.x * v.x + v.z * v.z);
    const k = AIR.drag * speed;
    let vx = v.x + h * (AIR.magnus * w.y * v.z - k * v.x);
    let vz = v.z + h * (-AIR.magnus * w.y * v.x - k * v.z);
    // Slip of the contact point: friction pulls it to zero and feeds the spin.
    n.x = w.x;
    n.z = w.z;
    const sx = vx + R * w.z;
    const sz = vz - R * w.x;
    const slip = Math.sqrt(sx * sx + sz * sz);
    if (slip > 1e-9) {
      const j = Math.min(GROUND.friction * load * h, slip * STICK) / slip;
      vx -= j * sx;
      vz -= j * sz;
      n.z -= (j * sx) / (I * R);
      n.x += (j * sz) / (I * R);
    }
    const now = Math.sqrt(vx * vx + vz * vz);
    const loss = h * (GROUND.roll + GROUND.rollDrag * now);
    const keep = now > loss ? 1 - loss / now : 0;
    n.x *= keep;
    n.z *= keep;
    n.y = w.y * Math.exp(-GROUND.twistDecay * h);
    u.x = vx * keep;
    u.y = 0;
    u.z = vz * keep;
    q.x = p.x + h * 0.5 * (v.x + u.x);
    q.y = R;
    q.z = p.z + h * 0.5 * (v.z + u.z);
  }

  /** Fraction of the predicted slice at which the ball meets the grass, or 2 when it does not. */
  groundFraction(): number {
    if (this.grounded || this.nextPos.y >= R) return 2;
    const drop = this.pos.y - this.nextPos.y;
    if (drop <= 0) return 0;
    return Math.min(1, Math.max(0, (this.pos.y - R) / drop));
  }

  /** Moves to fraction `f` of the predicted slice. */
  commit(f: number): void {
    const { pos: p, vel: v, nextPos: q, nextVel: u, spin: w, nextSpin: n } = this;
    p.x += (q.x - p.x) * f;
    p.y += (q.y - p.y) * f;
    p.z += (q.z - p.z) * f;
    v.x += (u.x - v.x) * f;
    v.y += (u.y - v.y) * f;
    v.z += (u.z - v.z) * f;
    w.x += (n.x - w.x) * f;
    w.y += (n.y - w.y) * f;
    w.z += (n.z - w.z) * f;
  }

  /** Resolves a grass contact at the current position. Returns the vertical impact speed. */
  hitGround(restitution: number = GROUND.restitution): number {
    const impact = Math.max(0, -this.vel.y);
    this.pos.y = R;
    if (impact < GROUND.restSpeed) {
      this.vel.y = 0;
      this.grounded = true;
      return impact;
    }
    this.bounce(0, 1, 0, restitution, GROUND.friction, 0, 0, 0);
    return impact;
  }

  /**
   * Impulse against a surface with unit normal n moving at s: restitution along the normal, Coulomb friction with spin
   * exchange across it. Never adds energy when the surface is still. Returns the approach speed.
   */
  bounce(
    nx: number, ny: number, nz: number, restitution: number, friction: number, sx: number, sy: number, sz: number,
  ): number {
    const { vel: v, spin: w } = this;
    // Velocity of the contact point relative to the surface: v + w × (−R n) − s.
    const rx = v.x - R * (w.y * nz - w.z * ny) - sx;
    const ry = v.y - R * (w.z * nx - w.x * nz) - sy;
    const rz = v.z - R * (w.x * ny - w.y * nx) - sz;
    const rn = rx * nx + ry * ny + rz * nz;
    if (rn >= 0) return 0;
    const jn = -(1 + restitution) * rn;
    const tx = rx - rn * nx;
    const ty = ry - rn * ny;
    const tz = rz - rn * nz;
    const slip = Math.sqrt(tx * tx + ty * ty + tz * tz);
    const j = slip > 1e-9 ? Math.min(friction * jn, slip * STICK) / slip : 0;
    const jx = -j * tx;
    const jy = -j * ty;
    const jz = -j * tz;
    v.x += jn * nx + jx;
    v.y += jn * ny + jy;
    v.z += jn * nz + jz;
    const k = -1 / (I * R);
    w.x += k * (ny * jz - nz * jy);
    w.y += k * (nz * jx - nx * jz);
    w.z += k * (nx * jy - ny * jx);
    return -rn;
  }
}
