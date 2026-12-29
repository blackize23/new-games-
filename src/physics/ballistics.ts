import type { Vec2, Vec3 } from '../core/contracts';
import { BALL, SIM_DT } from '../core/constants';
import { BallBody } from './BallBody';

/**
 * What a shot should do. Spins are in rad/s: 0 = clean strike, ±30 = visible bend, ±60 = banana (≈ 1.8 m of
 * lateral bow on a 0.7 s flight).
 */
export interface BallisticRequest {
  from: Vec3;
  /** Desired position of the ball CENTRE when it crosses z = 0. */
  target: Vec2;
  /** Desired seconds from launch to z = 0. */
  flightTime: number;
  /** rad/s; > 0 bends the ball towards +X (it leaves to the −X side of the target and curls back). */
  sideSpin: number;
  /** rad/s; > 0 makes the ball dip, < 0 (backspin) makes it float. */
  topSpin: number;
}
/** Launch state that satisfies a BallisticRequest. `spin` is rad/s in world axes, ready for `BallSim.launch`. */
export interface BallisticResult { velocity: Vec3; spin: Vec3; flightTime: number }

const R = BALL.radius;
/** Targets with the centre below this height are played along the grass instead of lobbed onto the line. */
const SKIM_HEIGHT = 0.42;
/** A ball that should arrive on the grass leaves the boot with this climb: one low skip, then it runs. */
const SKIM_HOP = 0.7;
/** Forward roll given to grass shots, as a share of pure rolling. */
const SKIM_ROLL = 0.55;
const MAX_FLIGHT = 4;
const TOLERANCE = 0.0005;

const probe = new BallBody({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });
/** Result slots of the last `fly` call. */
const cross = { x: 0, y: 0, time: 0 };

/**
 * Flies the probe to z = 0 in the same steps as BallSim, with grass contacts only. False when it never arrives.
 * Without `grass` the flight goes on below the pitch, which keeps the lob solver smooth.
 */
function fly(grass: boolean): boolean {
  if (grass) probe.wake(); else probe.grounded = false;
  let time = 0;
  while (time < MAX_FLIGHT) {
    let left = SIM_DT;
    for (let i = 0; i < 6 && left > 1e-9; i++) {
      probe.predict(left);
      const ground = grass ? probe.groundFraction() : 2;
      const f = Math.min(1, ground);
      const dz = probe.pos.z - probe.nextPos.z;
      const toLine = dz > 0 ? probe.pos.z / dz : 2;
      if (toLine <= f) {
        cross.x = probe.pos.x + (probe.nextPos.x - probe.pos.x) * toLine;
        cross.y = probe.pos.y + (probe.nextPos.y - probe.pos.y) * toLine;
        cross.time = time + SIM_DT - left + left * toLine;
        return true;
      }
      probe.commit(f);
      left *= 1 - f;
      if (ground <= 1) probe.hitGround();
    }
    time += SIM_DT;
    if (probe.grounded && probe.vel.z > -0.01) return false;
  }
  return false;
}

/** Scratch of the solver: current launch velocity and spin. */
const guess = { vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 };

function shoot(from: Vec3, grass: boolean): boolean {
  probe.pos.x = from.x; probe.pos.y = from.y; probe.pos.z = from.z;
  probe.vel.x = guess.vx; probe.vel.y = guess.vy; probe.vel.z = guess.vz;
  probe.spin.x = guess.wx; probe.spin.y = guess.wy; probe.spin.z = guess.wz;
  return fly(grass);
}

/**
 * Skims: corrects vx and vz for the climb rate already in `guess` until the ball arrives at target.x on time.
 * Returns the remaining lateral miss in metres.
 */
function refineSkim(req: BallisticRequest, passes: number): number {
  let miss = Infinity;
  for (let i = 0; i < passes; i++) {
    if (!shoot(req.from, true)) {
      guess.vz *= 1.25;
      continue;
    }
    const ex = req.target.x - cross.x;
    const et = cross.time / req.flightTime;
    miss = Math.abs(ex);
    if (miss < TOLERANCE && Math.abs(et - 1) < 0.002) break;
    guess.vx += ex / cross.time;
    guess.vz *= 1 + (et - 1) * 0.9;
  }
  return miss;
}

/** Flights through the air: Newton iterations on (vx, vy, vz) with a measured Jacobian. */
function refineLob(req: BallisticRequest): void {
  const T = req.flightTime;
  for (let i = 0; i < 12; i++) {
    if (!shoot(req.from, false)) {
      guess.vz *= 1.3;
      continue;
    }
    const x = cross.x, y = cross.y, t = cross.time;
    const ex = req.target.x - x, ey = req.target.y - y, et = T - t;
    if (Math.abs(ex) + Math.abs(ey) < TOLERANCE && Math.abs(et) < 0.001) return;
    const step = 0.05;
    guess.vx += step;
    shoot(req.from, false);
    const ax = (cross.x - x) / step, ay = (cross.y - y) / step, at = (cross.time - t) / step;
    guess.vx -= step;
    guess.vy += step;
    shoot(req.from, false);
    const bx = (cross.x - x) / step, by = (cross.y - y) / step, bt = (cross.time - t) / step;
    guess.vy -= step;
    guess.vz -= step;
    shoot(req.from, false);
    const cx = (cross.x - x) / -step, cy = (cross.y - y) / -step, ct = (cross.time - t) / -step;
    guess.vz += step;
    const det = ax * (by * ct - cy * bt) - bx * (ay * ct - cy * at) + cx * (ay * bt - by * at);
    if (Math.abs(det) < 1e-9) return;
    guess.vx += (ex * (by * ct - cy * bt) - bx * (ey * ct - cy * et) + cx * (ey * bt - by * et)) / det;
    guess.vy += (ax * (ey * ct - cy * et) - ex * (ay * ct - cy * at) + cx * (ay * et - ey * at)) / det;
    guess.vz += (ax * (by * et - ey * bt) - bx * (ay * et - ey * at) + ex * (ay * bt - by * at)) / det;
  }
}

/** Straight-line first guess for vx and vz. */
function seed(req: BallisticRequest): void {
  guess.vx = (req.target.x - req.from.x) / req.flightTime;
  guess.vz = -req.from.z / req.flightTime;
}

/** Height over the target after re-aiming vx and vz for a given climb rate. */
function skimError(req: BallisticRequest, climb: number): number {
  guess.vy = climb;
  refineSkim(req, 4);
  return cross.y - req.target.y;
}

/** Low shots: finds the flattest launch whose skips over the grass bring the ball to the target height. */
function solveSkim(req: BallisticRequest): boolean {
  seed(req);
  if (req.target.y <= R + 0.02) {
    // Runs along the grass; the hop shrinks on slow or late shots until the ball is down again at the line.
    for (let hop = SKIM_HOP; hop > 0.05; hop *= 0.7) {
      guess.vy = hop;
      if (refineSkim(req, 12) < 0.004 && Math.abs(cross.y - req.target.y) < 0.012) return true;
    }
    guess.vy = 0;
    return refineSkim(req, 12) < 0.01;
  }
  const step = 0.16;
  let low = SKIM_HOP;
  let eLow = skimError(req, low);
  for (let high = low + step; high < 4.2; high += step) {
    const eHigh = skimError(req, high);
    if (eLow * eHigh <= 0) {
      let a = low;
      let b = high;
      for (let i = 0; i < 22; i++) {
        const mid = (a + b) / 2;
        const e = skimError(req, mid);
        if (e * eLow > 0) a = mid; else b = mid;
      }
      guess.vy = (a + b) / 2;
      const miss = refineSkim(req, 8);
      // A sign change can also be a skip that jumps past the target; keep looking for a true root then.
      if (miss < 0.005 && Math.abs(cross.y - req.target.y) < 0.008) return true;
    }
    low = high;
    eLow = eHigh;
  }
  return false;
}

/**
 * Launch velocity so the ball CENTRE crosses z = 0 at `target` after ~flightTime, including drag, Magnus and grass,
 * by shooting on the integrator BallSim uses (≤ 2 cm). Low targets skim or roll along the grass and still arrive on time.
 */
export function solveBallistic(req: BallisticRequest): BallisticResult {
  const { from, target } = req;
  const dist = Math.hypot(target.x - from.x, from.z) || 1;
  const fx = (target.x - from.x) / dist;
  const fz = -from.z / dist;
  const low = target.y < SKIM_HEIGHT && from.y < SKIM_HEIGHT;
  const roll = (SKIM_ROLL * dist) / (Math.max(0.05, req.flightTime) * R);
  const top = low ? Math.max(req.topSpin, roll) : req.topSpin;
  // Topspin turns around the horizontal axis up × forward; sidespin around the vertical one.
  guess.wx = top * fz;
  guess.wy = -req.sideSpin;
  guess.wz = -top * fx;
  if (!low || !solveSkim(req)) {
    guess.wx = req.topSpin * fz;
    guess.wz = -req.topSpin * fx;
    seed(req);
    guess.vy = (target.y - from.y) / req.flightTime + 4.905 * req.flightTime;
    refineLob(req);
  }
  shoot(from, true);
  return {
    velocity: { x: guess.vx, y: guess.vy, z: guess.vz },
    spin: { x: guess.wx, y: guess.wy, z: guess.wz },
    flightTime: cross.time,
  };
}

/**
 * Predicted crossing of z = 0 from any state, following drag, curl and bounces (AI, HUD landing marker). Null when the
 * ball is already past the line or never gets there. Woodwork and characters are ignored.
 */
export function predictCrossing(pos: Vec3, vel: Vec3, spin: Vec3): { at: Vec2; time: number } | null {
  if (pos.z <= 0 || vel.z >= 0) return null;
  probe.pos.x = pos.x; probe.pos.y = pos.y; probe.pos.z = pos.z;
  probe.vel.x = vel.x; probe.vel.y = vel.y; probe.vel.z = vel.z;
  probe.spin.x = spin.x; probe.spin.y = spin.y; probe.spin.z = spin.z;
  return fly(true) ? { at: { x: cross.x, y: cross.y }, time: cross.time } : null;
}
