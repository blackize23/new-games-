import type { Vector4 } from 'three';
import { STRIKES } from './presets';

/** Share of the power-on a tower needs from strike to full output, and mean delay of its lamps after the first one. */
const WARM_UP = 0.25, SPREAD = 0.06;

/**
 * Output 0..1 of a tower during the power-on. Metal halide lamps stutter while the arc settles and then swell to full
 * brightness; the curve follows the lenses drawn by the stadium, so light and lamps strike together.
 */
export function towerOutput(tower: number, power: number, time: number): number {
  const at = (power * 1.25 - STRIKES[tower % STRIKES.length]! - SPREAD) / WARM_UP;
  if (at <= 0) return 0;
  if (at >= 1) return 1;
  const noise = Math.sin(Math.floor(time * 24) * 12.9898 + tower * 78.233) * 43758.5453;
  const stutter = noise - Math.floor(noise) > 0.35 ? 1 : 0.25;
  const steady = Math.min(1, Math.max(0, (at - 0.35) / 0.45));
  return at * (stutter + (1 - stutter) * steady);
}

/** Output of the four towers of a ground. */
export function setTowers(out: Vector4, power: number, time: number): void {
  out.x = towerOutput(0, power, time);
  out.y = towerOutput(1, power, time);
  out.z = towerOutput(2, power, time);
  out.w = towerOutput(3, power, time);
}
