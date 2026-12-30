import type { ShotIntent, ShotSolution, ShotStyle, TimingQuality, Vec2, Vec3 } from '../core/contracts';
import { BALL, GOAL } from '../core/constants';
import { solveBallistic } from '../physics/ballistics';
import { clamp, invLerp, lerp, smoothstep } from './math';
import type { Rng } from './rng';
import { scaled } from './skills';
import { TUNING } from './tuning';

/** Sweet zone of the meter: `scale` comes from the player and the moment (see sweetScale); a feint shrinks it around its centre. */
export function sweetWindow(feinted: boolean, scale = 1): { min: number; max: number } {
  const [lo, hi] = TUNING.meter.sweet;
  const mid = (lo + hi) / 2;
  const half = ((hi - lo) / 2) * scale * (feinted ? TUNING.meter.feintSweetScale : 1);
  return { min: mid - half, max: mid + half };
}

/** Quality of a release. */
export function classifyTiming(charge: number, feinted: boolean, scale = 1): TimingQuality {
  const w = sweetWindow(feinted, scale);
  if (charge < TUNING.meter.soft) return 'soft';
  if (charge < w.min) return 'good';
  return charge <= w.max ? 'perfect' : 'overhit';
}

/** Seconds to the corner for a meter value, before the power attribute. */
export function baseFlightTime(charge: number, feinted: boolean, scale = 1): number {
  const F = TUNING.shot.flight;
  const w = sweetWindow(feinted, scale);
  switch (classifyTiming(charge, feinted, scale)) {
    case 'soft': return lerp(F.soft[0], F.soft[1], invLerp(0.15, TUNING.meter.soft, charge));
    case 'good': return lerp(F.good[0], F.good[1], invLerp(TUNING.meter.soft, w.min, charge));
    case 'perfect': return F.perfect;
    case 'overhit': return lerp(F.overhit[0], F.overhit[1], invLerp(w.max, TUNING.meter.max, charge));
  }
}

/** Name of the shot from what the shooter did. */
export function classifyStyle(aim: Vec2, timing: TimingQuality, panenka: boolean): ShotStyle {
  if (panenka) return 'panenka';
  if (aim.y >= TUNING.shot.highAbove) return 'high';
  if (aim.y <= TUNING.shot.lowBelow) return 'low';
  return timing === 'perfect' || timing === 'overhit' ? 'power' : 'placed';
}

/** Flight time factor of the height: a ball driven along the turf is quicker than one lifted to the top corner. */
function heightPace(y: number): number {
  const P = TUNING.shot.pace;
  return lerp(P.low, 1, smoothstep(P.lowTo[0], P.lowTo[1], y)) * lerp(1, P.high, smoothstep(P.highFrom[0], P.highFrom[1], y));
}

/** Metres of late aim change beyond what a body absorbs for free. */
const lateSwitch = (i: ShotIntent): number =>
  Math.max(0, Math.hypot(i.finalAim.x - i.initialAim.x, i.finalAim.y - i.initialAim.y) - TUNING.shot.switchFree);

/** One-sigma lateral/vertical error in metres and mean rise, without the panenka. Exposed for tests and AI planning. */
export function dispersion(intent: ShotIntent, scale = 1): { sigma: number; rise: number } {
  const S = TUNING.shot.sigma;
  const timing = classifyTiming(intent.charge, intent.feinted, scale);
  const w = sweetWindow(intent.feinted, scale);
  const shoulder = TUNING.meter.perfectHalfWidth;
  let sigma: number = S.perfect;
  let rise = 0;
  if (timing === 'soft') sigma = S.soft;
  else if (timing === 'good') sigma = lerp(S.good, S.shoulder, smoothstep(w.min - shoulder * 1.6, w.min, intent.charge));
  else if (timing === 'overhit') {
    sigma = lerp(S.shoulder, S.overhit, smoothstep(w.max, w.max + shoulder * 2, intent.charge));
    const over = invLerp(w.max, TUNING.meter.max, intent.charge);
    rise = lerp(TUNING.shot.overRise[0], TUNING.shot.overRise[1], over) * smoothstep(w.max, w.max + shoulder, intent.charge);
  }
  if (timing !== 'perfect') sigma += TUNING.shot.switchSigma * lateSwitch(intent) * scaled(intent.skill.curve, TUNING.skill.curve.turn);
  return { sigma: sigma * scaled(intent.skill.accuracy, TUNING.skill.accuracy.sigma), rise };
}

/**
 * Turns what the shooter did into a launch. Deterministic for a given generator state; consumes the same number of
 * draws whatever the intent, so two kicks with one seed share their luck. `scale` is the width of the sweet zone the
 * player saw.
 */
export function solveShot(intent: ShotIntent, from: Vec3, rng: Rng, scale = 1): ShotSolution {
  const T = TUNING.shot;
  const S = TUNING.skill;
  const gx = rng.gauss();
  const gy = rng.gauss();
  const lift = rng.range(0.4, 1.6);
  const { charge, feinted, panenka, finalAim, initialAim, skill } = intent;
  const timing = classifyTiming(charge, feinted, scale);
  const style = classifyStyle(finalAim, timing, panenka);
  const target: Vec2 = { x: finalAim.x, y: finalAim.y };
  let flight: number;
  let sideSpin = 0;
  let topSpin: number;
  let power01: number;

  if (panenka) {
    const P = T.panenka;
    target.x = clamp(finalAim.x * P.xScale, -P.xMax, P.xMax) + gx * P.sigmaX;
    target.y = P.y[timing] + gy * P.sigmaY[timing];
    flight = T.flight.panenka;
    topSpin = T.topSpin.panenka;
    power01 = 0.15;
  } else {
    const { sigma, rise } = dispersion(intent, scale);
    let ex = gx * sigma;
    let ey = gy * sigma * (1 + T.highSigma * smoothstep(1.2, GOAL.height, finalAim.y));
    if (timing === 'perfect') {
      const e = Math.hypot(ex, ey);
      const k = e > T.perfectMaxError ? T.perfectMaxError / e : 1;
      ex *= k;
      ey *= k;
    }
    target.x += ex;
    target.y += ey + rise * lift;
    const curl = T.curlSpin * scaled(skill.curve, S.curve.spin) * clamp((finalAim.x - initialAim.x) / T.curlSwitch, -1, 1);
    const natural = (intent.foot === 'R' ? -1 : 1) * T.naturalCurl * scaled(skill.curve, S.curve.natural) * (timing === 'soft' || timing === 'good' ? 1 : 0.35);
    sideSpin = curl + natural;
    topSpin = style === 'high' ? T.topSpin.high : style === 'low' ? T.topSpin.low : timing === 'perfect' || timing === 'overhit' ? T.topSpin.power : 0;
    const distance = Math.hypot(target.x - from.x, target.y - from.y, from.z);
    flight = baseFlightTime(charge, feinted, scale) * (distance / T.refDistance) * scaled(skill.power, S.power.flight) * heightPace(finalAim.y)
      * (1 + Math.min(T.switchSlowMax, T.switchSlow * lateSwitch(intent)) * scaled(skill.curve, S.curve.turn));
    power01 = clamp(invLerp(1.06, 0.5, flight), 0.12, 1);
  }
  target.x = clamp(target.x, -GOAL.halfWidth - 2.4, GOAL.halfWidth + 2.4);
  target.y = clamp(target.y, BALL.radius, GOAL.height + 2.6);

  const r = solveBallistic({ from, target, flightTime: flight, sideSpin, topSpin });
  return { velocity: r.velocity, spin: r.spin, target, timing, style, power01, flightTime: r.flightTime };
}
