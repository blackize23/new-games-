import { BRAND } from '../core/constants';
import type { TouchKind } from '../core/contracts';

/** Colours of the matter that flies around. sRGB. */
export const TINT = {
  soil: ['#7a5230', '#94683c', '#5a3a1c'],
  grass: ['#4fc95c', '#37a548', '#a2dd5c'],
  chalk: '#f1f5ef', turfDust: '#b9bd9a', latex: '#eef3f6', water: '#dff0ff', scar: '#3d2a17', skid: '#33421c',
} as const;

/** Lengths in metres, times in seconds, speeds in m/s. Pairs run from the softest to the hardest contact. */
export const STRIKE = {
  scar: { halfWidth: 0.085, halfLength: [0.13, 0.25] },
  clods: { count: [6, 20], speed: [1.4, 5.4], lift: [1.3, 4.1], size: [0.024, 0.068] },
  blades: { count: [12, 40], speed: [1.0, 4.6], lift: [1.2, 3.9], size: [0.08, 0.15] },
  dust: { count: [5, 11], radius: [0.1, 0.5], life: [0.45, 0.9], alpha: 0.7 },
  ring: { from: 0.2, to: [0.36, 0.72], life: 0.19 },
  star: { to: [0.42, 0.95], life: 0.11 },
  /** Lines of air pulled along by a hard shot; `from` is the power where they appear. */
  streaks: { from: 0.45, count: 12, spread: 0.55, life: 0.22 },
} as const;

/** How each part of the keeper answers: ring radius, flash radius, dust, water drops. */
export const TOUCH: Readonly<Record<TouchKind, { ring: number; star: number; dust: number; drops: number }>> = {
  catch: { ring: 0.44, star: 0.34, dust: 7, drops: 4 },
  parry: { ring: 0.72, star: 0.6, dust: 8, drops: 12 },
  fingertip: { ring: 0.5, star: 0.36, dust: 2, drops: 8 },
  body: { ring: 0.36, star: 0, dust: 5, drops: 3 },
  feet: { ring: 0.36, star: 0, dust: 5, drops: 0 },
};

export const POST = {
  ring: { from: 0.1, to: [0.45, 1.0], life: 0.34 }, star: { to: [0.4, 0.85], life: 0.13 },
  sparks: [16, 34], flakes: [8, 18], /** Dew shaken off the whole bar. */ rain: 26, runner: { halfWidth: 0.16, length: 1.9, life: 0.38 },
} as const;

export const NET = {
  /** Slower contacts only swing the cloth. */
  minSpeed: 4, fullSpeed: 26,
  drops: [16, 72], /** Drops leave from a ring: the ball and its pocket in the mesh stay clean. */ ring: [0.34, 1.3],
  size: [0.018, 0.044], mist: 6,
} as const;

export const CORNER = {
  shards: 24, speed: [2, 6.4], size: [0.13, 0.32], life: [0.8, 1.4],
  runner: { halfWidth: 0.2, post: 2.35, bar: 3.6, life: 0.62 }, star: { to: 1.0, life: 0.2 }, /** The flash sits this far outside the frame, metres: the ball is just inside it. */ outside: 0.22,
} as const;

export const LAND = {
  dust: [8, 17], blades: [10, 30], clods: [3, 9], drops: 9, skid: { halfWidth: 0.24, halfLength: [0.45, 0.95] },
} as const;

export const TRAIL = {
  /** Seconds of flight that stay visible per kind of shot. */
  seconds: { placed: 0.2, power: 0.3, curl: 0.42, panenka: 1.15 },
  /** Half width in metres. */
  width: { placed: 0.085, power: 0.15, curl: 0.17, panenka: 0.1 },
  powerFrom: 0.55, powerFull: 0.92, curlFrom: 12, curlFull: 46,
  /** Winding of the curl strands, rad/m. */
  twist: 1.9,
  /** Distance between the dashes of a panenka, metres. */
  dash: 0.46,
  /** Seconds to dissolve once the ball is caught. */
  fade: 0.07, jump: 2.2, /** Metres under which the ribbon is not drawn. */ shortest: 0.05, calmGain: 0.55,
  colors: { core: BRAND.white, edge: '#dcebff', perfect: BRAND.lime, overhit: BRAND.danger },
} as const;

/** Paper, streamers and shells of each celebration. Shares are parts of the particle budget of the tier. */
export const PARTY = {
  /** A tidy routine goal: a handful of strokes thrown by the end behind the goal. */
  handful: 0.05,
  cannons: { share: [0.16, 0.5], speed: [10, 16], delay: 0.3, airborne: 2.6 },
  rain: { perSecond: 0.19, prefill: 0.5 },
  streamers: [8, 26],
  shells: { times: [0.15, 0.75, 1.05, 1.9, 2.35, 3.1, 3.3, 3.5, 4.6, 5.4, 6.2, 6.4], share: 0.2, /** In front of the stands: roofs hide whatever opens behind them. */ distance: [17, 23], life: [0.9, 1.4] },
} as const;

/** Share of the pieces kept when the player asked for calm. */
export const CALM = 0.35;
