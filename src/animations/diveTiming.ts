import type { Vec2 } from '../core/contracts';
import { TUNING } from '../gameplay/tuning';
import { ease, mix, sat } from './pose';

const K = TUNING.keeper;
const G = 9.81;

/** The parts of a dive that the snapshot does not store but that follow from its target. */
export interface DivePlan {
  /** -1 | 1: which side the body goes to. */
  side: 1 | -1;
  /** 0 = central save on the spot, 1 = full side dive. */
  lateral: number;
  /** Share of a leg save, for low balls next to the body. */
  kick: number;
  /** Seconds from take-off to full extension. */
  extend: number;
  /** Seconds from take-off to touchdown. */
  land: number;
}

/**
 * Same closed-form flight as `KeeperModel.takeOff`, so the clip reaches `land` in the exact frame the simulated body
 * touches the turf. `tests/unit/animations/keeper.test.ts` compares both and fails if they drift apart.
 */
export function planDive(target: Vec2, footX: number, out: DivePlan): DivePlan {
  const dx = target.x - footX;
  const reach = Math.abs(dx);
  out.side = dx < 0 ? -1 : 1;
  out.lateral = ease(K.central[0], K.central[1], reach);
  out.kick = target.y < 0.6 ? ease(0.25, 0.6, reach) * (1 - out.lateral) : 0;
  const far = Math.abs(reach - Math.min(K.loadShift, reach * 0.5));
  const T = TUNING.dive.extendTime * mix(K.nearExtend, 1, sat(far / K.fullWidth));
  const h = target.y;
  const from = K.stance.chestY - 0.12;
  const central = h > 1.5 ? Math.max(1, h - 0.74) : mix(0.6, 1, sat(h / 1.2));
  const chest = mix(central, 0.24 + 0.6 * h, out.lateral);
  const vy = Math.min((chest - from) / T + 0.5 * G * T, K.launchUpMax);
  const top = from + vy * T - 0.5 * G * T * T;
  const floor = mix(Math.min(0.92, top), 0.28, out.lateral);
  const fall = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * (from - floor)))) / G;
  out.extend = T;
  out.land = Math.max(T, fall);
  return out;
}
