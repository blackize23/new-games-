import type { Vec3 } from '../core/contracts';
import { BALL, GOAL } from '../core/constants';
import { PHYSICS } from './tuning';

const NET = PHYSICS.net;

/** Centre lines of the woodwork: the inner faces sit at ±halfWidth and at `height`. */
export const FRAME = {
  x: GOAL.halfWidth + GOAL.postRadius,
  y: GOAL.height + GOAL.postRadius,
  radius: GOAL.postRadius,
} as const;

/**
 * Resting shape of the net and of the stanchions that carry it. The goal view must build its rear tubes along these
 * corners (mirrored in X): bar corner → `roofBack` → `groundBack`.
 */
export const NET_SHAPE = {
  halfWidth: FRAME.x,
  height: FRAME.y,
  /** Where the net is laced to the back of the posts and bar. */
  frontZ: -GOAL.postRadius * 0.8,
  roofBack: { y: FRAME.y, z: -GOAL.depthTop },
  groundBack: { y: 0, z: -GOAL.depthBottom },
  /** Radius of the rear tubes the view should build; the ball keeps clear of them. */
  tubeRadius: 0.035,
  /** Length of the sloping back panel from roof to ground. */
  slope: Math.hypot(FRAME.y, GOAL.depthBottom - GOAL.depthTop),
} as const;

/** One flat side of the resting net: outward normal and plane offset (n · p = d on the plane). */
export interface NetPanel { name: 'roof' | 'back' | 'left' | 'right'; nx: number; ny: number; nz: number; d: number }

const run = GOAL.depthBottom - GOAL.depthTop;
const backNy = run / NET_SHAPE.slope;
const backNz = -FRAME.y / NET_SHAPE.slope;

/** Roof, back and side planes of the resting net. */
export const NET_PANELS: readonly NetPanel[] = [
  { name: 'roof', nx: 0, ny: 1, nz: 0, d: FRAME.y },
  { name: 'back', nx: 0, ny: backNy, nz: backNz, d: -GOAL.depthBottom * backNz },
  { name: 'left', nx: -1, ny: 0, nz: 0, d: FRAME.x },
  { name: 'right', nx: 1, ny: 0, nz: 0, d: FRAME.x },
];

/** Horizontal depth (positive metres) of the net at height y. */
export function netDepthAt(y: number): number {
  return GOAL.depthTop + run * (1 - Math.min(1, Math.max(0, y / FRAME.y)));
}

/** Distance from the point of `panel` closest to `p` to the nearest edge laced to the frame or pegged to the grass. */
function edgeDistance(panel: NetPanel, p: Vec3): number {
  const side = FRAME.x - Math.abs(p.x);
  let e: number;
  if (panel.name === 'roof') {
    e = Math.min(side, -p.z);
  } else if (panel.name === 'back') {
    // Arc length down the slope; the crest between roof and back is a free rope, not an edge.
    e = Math.min(side, (p.y * FRAME.y + (p.z + GOAL.depthBottom) * run) / NET_SHAPE.slope);
  } else {
    e = Math.min(-p.z, p.y, FRAME.y - p.y, (p.z + netDepthAt(p.y)) * -backNz);
  }
  return Math.max(0, e);
}

/**
 * How deep the ball surface may sink into `panel` at `p`: the pocket shrinks towards the laced edges. `side` is 1 for a
 * ball inside the goal, -1 outside. Slightly negative next to the rear tubes, which the ball must not cut through.
 */
export function pocketDepth(panel: NetPanel, p: Vec3, side: 1 | -1): number {
  const e = edgeDistance(panel, p);
  // Only the back and roof of a ball already between the tubes can bulge right next to an edge.
  const open = side === 1 && Math.abs(panel.nx) === 0;
  const limit = open
    ? Math.min(NET.maxBulge, NET.edgeBulge + NET.edgeSlope * e)
    : Math.min(side === 1 ? NET.maxBulge : NET.maxBulgeOutside, NET.edgeSlope * e - NET_SHAPE.tubeRadius);
  if (panel.name === 'roof') return limit;
  // On the grass the ball cannot roll past the pegs; higher up the mesh lets it lean out over them.
  const beyond = NET.pegLean * (p.y - BALL.radius) - NET.pegMargin;
  const pegs = panel.name === 'back'
    ? side * (panel.ny * p.y + panel.nz * (NET_SHAPE.groundBack.z - side * beyond) - panel.d) + BALL.radius
    : beyond + BALL.radius;
  return Math.min(limit, pegs);
}

/** True for points between the posts and under the bar (ignores z). */
export function insideMouth(x: number, y: number): boolean {
  return Math.abs(x) < FRAME.x && y < FRAME.y;
}
