import type { Vec2 } from '../../core/contracts';

/** What decides where the timing word goes. Pixels, y down. */
export interface TagRoom {
  /** Centre of the dial. */
  dial: Readonly<Vec2>;
  /** Height of the crossbar on screen. */
  bar: number;
  /** Pixels per metre at the goal. */
  metre: number;
  tag: { w: number; h: number };
  /** Width of the screen. */
  width: number;
  /** Bottom edge of the score bug. */
  top: number;
}

/** Radius of the dial with its band and pulse, in metres, and the least it measures on small screens. */
const DIAL_METRES = 0.95;
const DIAL_PIXELS = 58;
const GAP = 8;

/**
 * Top left corner of the timing word: over the crossbar and over the dial, where the eyes are and nobody runs.
 * With no height left between the score and the dial, it goes beside the dial, on the side with more room.
 */
export function tagSpot({ dial, bar, metre, tag, width, top }: TagRoom): Vec2 {
  const r = Math.max(DIAL_PIXELS, metre * DIAL_METRES);
  const inside = (x: number): number => Math.min(width - tag.w - GAP * 2, Math.max(GAP * 2, x));
  const y = Math.min(dial.y - r, bar) - GAP - tag.h;
  if (y >= top + GAP) return { x: inside(dial.x - tag.w / 2), y };
  const left = dial.x > width / 2;
  return { x: inside(left ? dial.x - r - GAP - tag.w : dial.x + r + GAP), y: Math.max(top + GAP, Math.min(bar - GAP - tag.h, dial.y - tag.h / 2)) };
}
