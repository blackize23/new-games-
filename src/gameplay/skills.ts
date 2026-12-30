import type { ShooterSkill } from '../core/contracts';
import { clamp01, lerp, smoothstep } from './math';
import { TUNING } from './tuning';

/** Factor of an attribute on a base number: 1 for an average player, `gain` more per 100 points (see TUNING.skill). */
export const scaled = (value: number, gain: number): number => Math.max(0.05, 1 + (gain * (value - TUNING.skill.mid)) / 100);

/** 0..1.35 share of the pressure that gets into the head of a player with this composure. */
export const nervousness = (composure: number): number => lerp(TUNING.nerves.calm[0], TUNING.nerves.calm[1], clamp01(composure / 100));

/** Width of the sweet zone relative to the standard one: accuracy opens it, pressure on a nervous kicker narrows it. */
export function sweetScale(skill: ShooterSkill, pressure: number): number {
  const N = TUNING.nerves;
  const calm = scaled(skill.accuracy, TUNING.skill.accuracy.sweet);
  return Math.max(N.sweetFloor, calm * (1 - N.sweet * clamp01(pressure) * nervousness(skill.composure)));
}

/** Amplitude in metres of the reticle sway of a rival kicker. A human reticle never sways. */
export function swayAmplitude(composure: number, pressure: number): number {
  const N = TUNING.nerves;
  return N.sway * nervousness(composure) * smoothstep(N.swayFrom, 1, clamp01(pressure));
}
