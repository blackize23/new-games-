import type { Color } from 'three';
import type { KickOutcome } from '../core/contracts';

/** What the end of a kick deserves. */
export interface Party {
  /** 0..1 strength of the paper cannons; 0 leaves only a handful of paper from the stands. */
  cannons: number;
  /** Seconds of paper rain. */
  rain: number;
  /** 0..1 amount of streamers. */
  streamers: number;
}

const hsl = { h: 0, s: 0, l: 0 };
/** Club colour as printed on party paper: dark shirts would fall like ash, so black turns white and navy turns blue. */
export function festive(color: Color): Color {
  color.getHSL(hsl);
  if (hsl.l < 0.32 && hsl.s < 0.35) return color.setRGB(1, 1, 1);
  return color.setHSL(hsl.h, hsl.s, Math.max(0.46, hsl.l));
}

/** Club colour as light: as bright as it can be, and a dark shirt is white. */
export function luminous(color: Color): Color {
  festive(color);
  return color.multiplyScalar(1 / Math.max(color.r, color.g, color.b, 0.05));
}

/** Facts a celebration is judged by. */
export interface Occasion {
  stage: 'reaction' | 'final' | 'trophy';
  outcome: KickOutcome | null;
  /** 0..1 as asked by the staging: half of it is pressure. */
  amount: number;
  /** The kick decided the match. */
  decisive: boolean;
  /** The player's own side has something to celebrate (or nobody is a rival). */
  ours: boolean;
}

/**
 * Escalation: a routine goal gets a handful of paper, cannons are earned with pressure and a brilliant shot, rain and
 * streamers belong to won matches. Writes into `out`.
 */
export function planParty(o: Occasion, out: Party): Party {
  if (o.stage !== 'reaction') {
    out.cannons = 1;
    out.rain = o.stage === 'trophy' ? 7 : o.ours ? 3.2 : 1.6;
    out.streamers = o.stage === 'trophy' ? 1 : o.ours ? 0.6 : 0.25;
    return out;
  }
  const shot = o.outcome;
  const pressure = Math.min(1, Math.max(0, o.amount * 2 - 1));
  let merit = 0.42 * pressure + (o.decisive ? 0.6 : 0);
  if (shot) merit += (shot.topCorner ? 0.34 : 0) + (shot.timing === 'perfect' ? 0.16 : 0) + (shot.style === 'panenka' ? 0.24 : 0) + (shot.hitPost ? 0.1 : 0);
  if (!o.ours) merit *= 0.5;
  out.cannons = merit < 0.3 ? 0 : Math.min(1, (merit - 0.12) / 0.88);
  out.rain = 0;
  out.streamers = o.decisive && o.ours ? 0.4 : 0;
  return out;
}
