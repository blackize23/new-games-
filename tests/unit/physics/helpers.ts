import type { Vec3 } from '../../../src/core/contracts';
import { BALL, SIM_DT } from '../../../src/core/constants';
import { BallSim } from '../../../src/physics/BallSim';
import type { BallListeners, MovingCapsule } from '../../../src/physics/BallSim';
import { PHYSICS } from '../../../src/physics/tuning';

export const R = BALL.radius;
export const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export const STILL = v3(0, 0, 0);
export const length = (v: Vec3): number => Math.hypot(v.x, v.y, v.z);

/** A ball already moving from `pos`. */
export function flying(pos: Vec3, vel: Vec3, listeners?: BallListeners, spin: Vec3 = STILL): BallSim {
  const sim = new BallSim(listeners);
  sim.reset(pos);
  sim.launch(vel, spin);
  return sim;
}

/** Runs `seconds` of simulation, calling `each` after every fixed step. */
export function run(
  sim: BallSim, seconds: number, each?: (t: number) => void, bodies: readonly MovingCapsule[] = [], dt = SIM_DT,
): void {
  const steps = Math.round(seconds / dt);
  for (let i = 1; i <= steps; i++) {
    sim.step(dt, bodies);
    each?.(i * dt);
  }
}

/** Mechanical energy per kilogram: linear, rotational and potential. */
export function energy(sim: BallSim): number {
  const { pos, vel, spin } = sim.state;
  return 0.5 * length(vel) ** 2 + 0.5 * PHYSICS.inertia * R * R * length(spin) ** 2 + PHYSICS.gravity * (pos.y - R);
}

/** A capsule that does not move. */
export function still(a: Vec3, b: Vec3, radius: number, tag = 'wall'): MovingCapsule {
  return { a, b, prevA: { ...a }, prevB: { ...b }, radius, tag };
}

/** Distance between a point and a segment. */
export function segmentDistance(p: Vec3, a: Vec3, b: Vec3): number {
  const e = v3(b.x - a.x, b.y - a.y, b.z - a.z);
  const l2 = e.x ** 2 + e.y ** 2 + e.z ** 2;
  const s = l2 > 0 ? Math.min(1, Math.max(0, ((p.x - a.x) * e.x + (p.y - a.y) * e.y + (p.z - a.z) * e.z) / l2)) : 0;
  return Math.hypot(p.x - a.x - e.x * s, p.y - a.y - e.y * s, p.z - a.z - e.z * s);
}
