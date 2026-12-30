import type { KickSnapshot, Vec3 } from '../core/contracts';
import { NET_SHAPE, netDepthAt } from '../physics/goalGeometry';

/** Lowest point of the lens above the grass, metres. */
export const FLOOR = 0.16;
/** The net gives this much under a hard shot, metres. */
const NET_GIVE = 0.75;

/** Axis-aligned box that no lens may enter: x0, x1, top, z0, z1, all standing on the grass. */
export type Solid = readonly [x0: number, x1: number, top: number, z0: number, z1: number];

/**
 * Things around the goal in every venue, measured on the built stadiums (boxes around the occupied half-metre cells):
 * LED boards and everything behind them, tripod cameras, photographers, ball cones, the camera crane and the side boards.
 */
export const SOLIDS: readonly Solid[] = [
  [-37, 37, 1.6, -9.1, -7],
  // Fence of the rooftop cage and the first rows of the stands.
  [-37, 37, 9, -40, -8],
  [-12, -5.4, 2.1, -7.1, -5],
  [5.4, 13.1, 2.1, -7.1, -5],
  [-22.1, -15.4, 2.4, -7.1, -4],
  [15, 19.6, 1.6, -7.1, -5],
  [-16.1, -10.4, 4.1, -5, -0.6],
  [-60, -36.8, 30, -40, 130],
  [36.8, 60, 30, -40, 130],
];

/** How deep a point is inside the solids, metres; 0 when it is free. */
export function solidDepth(x: number, y: number, z: number, margin = 0.15): number {
  let deepest = 0;
  for (let i = 0; i < SOLIDS.length; i++) {
    const s = SOLIDS[i]!;
    const d = Math.min(x - s[0], s[1] - x, s[2] - y, z - s[3], s[4] - z) + margin;
    if (d > deepest) deepest = d;
  }
  return deepest;
}

/** How deep a point is inside the goal (woodwork, net and the room between them), metres; 0 when it is free. */
export function goalDepth(x: number, y: number, z: number, margin = 0.2): number {
  const side = NET_SHAPE.halfWidth + 0.06 - Math.abs(x);
  const roof = NET_SHAPE.height + 0.06 - y;
  const back = z + netDepthAt(y) + NET_GIVE;
  return Math.max(0, Math.min(side, roof, back, 0.06 - z) + margin);
}

/** Share 0..1 of the line of sight from `a` to `b` that runs through the goal. The last `skip` metres do not count. */
export function goalInSight(ax: number, ay: number, az: number, b: Vec3, skip: number): number {
  const N = 12;
  const length = Math.hypot(b.x - ax, b.y - ay, b.z - az);
  const end = Math.max(0, 1 - skip / Math.max(0.01, length));
  let hits = 0;
  for (let i = 0; i <= N; i++) {
    const k = (i / N) * end;
    if (goalDepth(ax + (b.x - ax) * k, ay + (b.y - ay) * k, az + (b.z - az) * k, 0.12) > 0) hits++;
  }
  return hits / (N + 1);
}

/** Distance on the ground from a point to the segment `a`–`b`. */
export function groundDistance(p: Vec3, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax, dz = bz - az;
  const k = Math.min(1, Math.max(0, ((p.x - ax) * dx + (p.z - az) * dz) / Math.max(1e-6, dx * dx + dz * dz)));
  return Math.hypot(p.x - ax - dx * k, p.z - az - dz * k);
}

/** Where the shooter's body is: on his mark, along the run-up, then where the follow-through leaves him. */
export function kickerBody(s: KickSnapshot, out: Vec3): Vec3 {
  const foot = s.kicker.foot === 'L' ? -1 : 1;
  const struck = s.phase === 'flight' || s.phase === 'settled' || s.kicker.phase === 'follow';
  const k = struck ? 1 : Math.min(1, s.kicker.run01);
  out.x = foot * (-1.55 + 1.2 * k);
  out.y = 1.25;
  out.z = struck ? 10.3 : 14.1 - 2.6 * k;
  return out;
}

/**
 * Last line of defence: move a lens out of the turf, the goal, the solids and the players by the shortest way. A well
 * planned shot never needs it.
 */
export function keepClear(p: Vec3, snap: KickSnapshot | null, scratch: Vec3): void {
  if (p.y < FLOOR) p.y = FLOOR;
  if (goalDepth(p.x, p.y, p.z) > 0) {
    const front = 0.27 - p.z;
    const side = NET_SHAPE.halfWidth + 0.27 - Math.abs(p.x);
    const back = p.z + netDepthAt(p.y) + NET_GIVE + 0.21;
    if (front <= side && front <= back) p.z += front;
    else if (side <= back) p.x += side * (p.x < 0 ? -1 : 1);
    else p.z -= back;
  }
  for (let i = 0; i < SOLIDS.length; i++) {
    const s = SOLIDS[i]!;
    const over = s[2] + 0.16 - p.y, front = s[4] + 0.16 - p.z;
    if (over <= 0 || front <= 0 || p.z < s[3] || p.x < s[0] - 0.16 || p.x > s[1] + 0.16) continue;
    if (over < front) p.y += over; else p.z += front;
  }
  if (!snap) return;
  awayFrom(p, snap.keeper.chest, 0.7, 2.1);
  awayFrom(p, kickerBody(snap, scratch), 0.7, 2.1);
  awayFrom(p, snap.ball.pos, 0.4, snap.ball.pos.y + 0.4);
}

function awayFrom(p: Vec3, who: Vec3, radius: number, top: number): void {
  if (p.y > top) return;
  const dx = p.x - who.x, dz = p.z - who.z;
  const d = Math.hypot(dx, dz);
  if (d >= radius) return;
  const k = d > 1e-3 ? radius / d : 0;
  p.x = who.x + (k ? dx * k : 0);
  p.z = who.z + (k ? dz * k : radius);
}
