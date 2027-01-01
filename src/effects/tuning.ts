import { BRAND } from '../core/constants';
import type { TouchKind } from '../core/contracts';

/** Colours of the matter that flies around. sRGB. The soil is the one of the penalty spot in the three grounds. */
export const TINT = {
  soil: ['#6b5538', '#7c6442', '#4f3e27'],
  grass: ['#3f8f45', '#2f7a3a', '#5c9a48'],
  dust: ['#94805c', '#7d6a49'], water: '#cfe2f0', scar: '#3d2a17', skid: '#33421c',
} as const;

/** Lengths in metres, times in seconds, speeds in m/s. Pairs run from the softest to the hardest contact. */
export const STRIKE = {
  scar: { halfWidth: 0.085, halfLength: [0.13, 0.25] },
  /** Down again within a metre and a half and gone before the shooter stands. */
  clods: { count: [6, 8], speed: [0.7, 2.6], lift: [0.9, 1.9], size: [0.014, 0.029], life: 0.6 },
  blades: { count: [4, 7], speed: [0.6, 2.4], lift: [0.9, 2], size: [0.035, 0.06], life: 0.6 },
  dust: { count: [3, 6], radius: [0.06, 0.26], life: [0.4, 0.65], /** A puff is at its thickest at 0.89 of this: under 35 % opaque. */ alpha: 0.38 },
  ring: { from: 0.18, to: [0.3, 0.5], life: 0.19 },
  /** Light of the blow: around the ball and on the grass under it. Nothing of it gets further than half a metre. */
  glow: { to: [0.36, 0.5], life: 0.18, light: 1.5 },
} as const;

/**
 * How each part of the keeper answers: ring and flash radius, strokes of light and drops of water. Everything starts at the centre of the
 * ball. A save is told from twenty metres: what the hands do has to be seen from there, and a parry louder than a catch.
 */
export const TOUCH: Readonly<Record<TouchKind, { ring: number; glow: number; sparks: number; drops: number }>> = {
  catch: { ring: 0.5, glow: 0.44, sparks: 6, drops: 4 },
  parry: { ring: 0.72, glow: 0.58, sparks: 16, drops: 8 },
  fingertip: { ring: 0.56, glow: 0.44, sparks: 10, drops: 5 },
  body: { ring: 0.5, glow: 0.3, sparks: 6, drops: 3 },
  feet: { ring: 0.5, glow: 0.3, sparks: 6, drops: 0 },
};
/** How long the answer lasts, and how fast its strokes leave. */
export const TOUCH_TIME = { ring: 0.36, glow: 0.24, sparks: [0.2, 0.4], speed: [2.4, 6] } as const;

export const POST = {
  ring: { from: 0.14, to: [0.34, 0.55], life: 0.3 }, glow: { to: [0.35, 0.5], life: 0.18 },
  sparks: [10, 22], flakes: [4, 9], /** Dew shaken off the bar near the blow. */ dew: 9, runner: { halfWidth: 0.16, length: 2.4, life: 0.42, light: 1.3 },
} as const;

/** The ball is over the line. Everything is born at its centre; the frame answers. */
export const GOAL_HIT = {
  /** Routine goal, top corner, kick that wins the match. */
  ring: [0.38, 0.52, 0.6], glow: [0.34, 0.5, 0.5], light: [1.1, 1.7, 1.9], life: [0.18, 0.26, 0.32], sparks: [0, 16, 26], speed: [2.4, 6.5],
  /** Light running along the woodwork from the point nearest to the ball. */
  frame: { halfWidth: 0.18, length: [1.6, 3.4, 7.2], life: [0.36, 0.6, 0.85], light: [0.8, 1.7, 1.8] },
} as const;

export const NET = {
  /** Slower contacts only swing the cloth. */
  minSpeed: 4, fullSpeed: 26,
  /** The cords the ball hits let go of the dew: a few fine threads that fall, nothing that flies. */
  dew: [4, 12], reach: [0.16, 0.5], light: 0.4,
} as const;

export const LAND = {
  dust: [4, 8], alpha: 0.38, blades: [6, 14], clods: [2, 5], dew: 7, skid: { halfWidth: 0.24, halfLength: [0.45, 0.95] },
} as const;

/** The scorer slides on his knees. */
export const SLIDE = { blades: 26, dew: 26, dust: 5 } as const;

export const TRAIL = {
  /** Seconds of flight that stay visible per kind of shot. */
  seconds: { placed: 0.16, power: 0.25, curl: 0.36, panenka: 0.55 },
  /** Half width in metres where it leaves the ball: never wider than the ball. */
  width: { placed: 0.075, power: 0.11 },
  powerFrom: 0.55, powerFull: 0.92, curlFrom: 12, curlFull: 46,
  alpha: 0.8,
  /** Metres behind the ball where the ribbon appears and where it is whole. */
  clear: [0.18, 0.95],
  /** Metres from the lens where it is gone and where it is whole. */
  lens: [0.9, 3.0],
  /** Seconds to dissolve once the ball is caught. */
  fade: 0.06, jump: 2.2, /** Metres under which the ribbon is not drawn. */ shortest: 0.05, calmGain: 0.55,
  colors: { plain: '#f2f6fa', perfect: BRAND.lime },
} as const;

/** Paper, streamers and shells of each celebration. Shares are parts of the particle budget of the tier. */
export const PARTY = {
  /** Length of a piece of paper, metres. */
  paper: [0.095, 0.155],
  /** A tidy routine goal: a handful of strokes thrown by the end behind the goal. */
  handful: 0.05,
  cannons: { share: [0.16, 0.5], speed: [10, 16], delay: 0.3, airborne: 2.6 },
  /** Metres from the lens where it falls: most of it behind the hero, none on the glass. */
  rain: { perSecond: 0.22, prefill: 0.62, depth: [4.5, 18] },
  streamers: [8, 26],
  shells: { times: [0.15, 0.75, 1.05, 1.9, 2.35, 3.1, 3.3, 3.5, 4.6, 5.4, 6.2, 6.4], share: 0.2, /** In front of the stands: roofs hide whatever opens behind them. */ distance: [17, 23], life: [0.9, 1.4] },
} as const;

/** Share of the pieces kept when the player asked for calm. */
export const CALM = 0.35;
