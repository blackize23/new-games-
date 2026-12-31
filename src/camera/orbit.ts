import { FRAME, NET_SHAPE, netDepthAt } from '../physics/goalGeometry';
import { clamp, wrap } from './motion';
import type { ShotInput } from './rig';
import { NET_GIVE, SOLIDS } from './volumes';

/**
 * Where to stand around a performer. This runs six times per frame while somebody celebrates, so numbers travel through
 * one typed array: passing or returning them would put each of them on the heap.
 */
const N = new Float64Array(8);
const ANGLE = 0, RADIUS = 1, HEIGHT = 2, BEST = 3, COST = 4, SHIFT = 5;

/** Furthest a performer may stand off centre to leave a post outside, NDC. */
export const MAX_SHIFT = 0.46;
/** Moments that count: now, and where he will be in half a second and in one second. Nobody finds a post when it is too late. */
const MOMENTS = 3;
/** Points checked on the line of sight, and width of the goal around which it counts as blocked. */
const SIGHT = 12, WIDE = NET_SHAPE.halfWidth + 0.18, HIGH = NET_SHAPE.height + 0.18;
/** Posts and stanchions: three pairs, one behind the other. */
const WOOD = 6;

const tau = Math.PI * 2;

/** How much the camera angle `N[ANGLE]` spoils the picture, written to `N[COST]`. */
function spoil(i: ShotInput): void {
  const { p, v } = i.lead;
  const angle = N[ANGLE]!, radius = N[RADIUS]!, y = N[HEIGHT]!;
  const sin = Math.sin(angle) * radius, cos = Math.cos(angle) * radius;
  let off = angle - N[BEST]!;
  off -= tau * Math.round(off / tau);
  const { reach } = i.rig;
  const limit = Math.atan(reach) - Math.atan(MAX_SHIFT * reach) + 0.06;
  const other = i.facing === 0 || !i.snap ? null : i.snap.keeper.chest;
  const ball = i.snap ? i.snap.ball.pos : null;
  const loose = ball !== null && (ball.x - p.x) * (ball.x - p.x) + (ball.z - p.z) * (ball.z - p.z) > 0.81;
  let total = 0;
  for (let m = 0; m < MOMENTS; m++) {
    const sx = p.x + v.x * m * 0.5, sz = p.z + v.z * m * 0.5;
    const x = sx + sin, z = sz + cos;
    let cost = off * off;
    // Things that stand around the goal.
    let deep = 0;
    for (let n = 0; n < SOLIDS.length; n++) {
      const s = SOLIDS[n]!;
      const d = Math.min(x - s[0], s[1] - x, s[2] - y, z - s[3], s[4] - z) + 0.6;
      if (d > deep) deep = d;
    }
    cost += 3 * Math.min(1, deep);
    // In front of the goal line there is always a clear view; behind it only outside the posts.
    deep = Math.min(NET_SHAPE.halfWidth + 0.06 - Math.abs(x), HIGH - 0.12 - y, z + netDepthAt(y) + NET_GIVE, 0.06 - z) + 0.9;
    if (deep > 0) cost += 6 * Math.min(1, deep);
    // Beside the goal and level with its line, the near post stands between the lens and whoever celebrates in front of it.
    if (sz > 0.3 && z < 1.8) cost += 2.2 * Math.min(1, (1.8 - z) / 1.5);
    // The line of sight must not run through the goal; the last steps to the body do not count.
    const length = Math.sqrt(radius * radius + (1 - y) * (1 - y));
    const end = Math.max(0, 1 - (sz < 1.2 && i.facing !== Math.PI ? 1.1 : 0.4) / Math.max(0.01, length));
    let hits = 0;
    for (let n = 0; n <= SIGHT; n++) {
      const k = (n / SIGHT) * end;
      const h = y + (1 - y) * k, along = z - cos * k;
      if (Math.abs(x - sin * k) < WIDE && h < HIGH && along < 0.18 && along + netDepthAt(h) + NET_GIVE > -0.12) hits++;
    }
    cost += (7 * hits) / (SIGHT + 1);
    // Woodwork between lens and performer that no composition can leave outside the picture.
    const to = Math.atan2(sx - x, sz - z);
    for (let n = 0; n < WOOD; n++) {
      const px = (n & 1 ? FRAME.x : -FRAME.x) - x, pz = -1.1 * (n >> 1) - z;
      if (px * px + pz * pz > (radius + 0.2) * (radius + 0.2)) continue;
      let a = to - Math.atan2(px, pz);
      a = Math.abs(a - tau * Math.round(a / tau));
      if (a < limit) cost += 4.5 * (1.15 - a / limit);
    }
    // The other player and the ball in front of the lens.
    for (let n = 0; n < 2; n++) {
      const who = n === 0 ? other : loose ? ball : null;
      if (!who) continue;
      const k = Math.min(1, Math.max(0, ((x - who.x) * sin + (z - who.z) * cos) / Math.max(1e-6, sin * sin + cos * cos)));
      const dx = who.x - x + sin * k, dz = who.z - z + cos * k;
      const near = Math.sqrt(dx * dx + dz * dz) / (n === 0 ? 1.1 : 0.9);
      if (near < 1) cost += (n === 0 ? 2.5 : 3) * (1 - near);
    }
    total += cost;
  }
  N[COST] = 0.7 * total;
}

/** The best angle of the whole circle, to `N[ANGLE]`, and what it costs, to `N[COST]`. */
function scan(i: ShotInput): void {
  let least = Infinity, angle = N[BEST]!;
  for (let n = 0; n < 48; n++) {
    N[ANGLE] = N[BEST]! + ((n % 2 ? 1 : -1) * Math.ceil(n / 2) * Math.PI) / 24;
    spoil(i);
    if (N[COST]! < least - 1e-6) { least = N[COST]!; angle = N[ANGLE]!; }
  }
  N[ANGLE] = angle;
  N[COST] = least;
}

/** A performer slower than this has arrived; faster than `AWAY` he is on his way again, m/s. */
const ARRIVED = 0.5, AWAY = 2;
/** How much better another side has to be to cut to it. */
const WORTH = 1.2;

/** Keep the camera on the side that shows the face, sliding around the goal, the ball and the other player. */
export function orbit(i: ShotInput, radius: number, height: number, lead: number): void {
  const { rig } = i;
  N[RADIUS] = radius; N[HEIGHT] = height; N[BEST] = i.facing + lead;
  if (i.first) {
    rig.reach = 0.38 * Math.max(0.75, i.aspect);
    rig.tight = 0;
    rig.mark = -1;
    scan(i);
    rig.angle = N[ANGLE]!;
    rig.speed = 0;
    return;
  }
  // Sliding only finds what is near. Where he stops, look once all around: he may have ended with a post before him that
  // no step to the side can avoid, and a cut to his other side is what an editor would do.
  if (i.lead.speed > AWAY) rig.mark = -1;
  else if (i.lead.speed < ARRIVED && rig.mark < 0) {
    rig.mark = i.t;
    N[ANGLE] = rig.angle;
    spoil(i);
    const here = N[COST]!;
    scan(i);
    if (N[COST]! < here - WORTH) { rig.angle = N[ANGLE]!; rig.speed = 0; i.jump = true; }
  }
  const e = 0.09;
  N[ANGLE] = rig.angle + e;
  spoil(i);
  const above = N[COST]!;
  N[ANGLE] = rig.angle - e;
  spoil(i);
  const want = clamp(((N[COST]! - above) / (2 * e)) * 1.4, -1.5, 1.5);
  rig.speed += (want - rig.speed) * (1 - Math.exp(-i.dt / 0.22));
  rig.angle += rig.speed * i.dt;
}

/**
 * Where the performer has to stand in the picture, NDC, so that every post in front of him falls outside, now and in a
 * moment. Values beyond `MAX_SHIFT` tell how much is missing; between two posts the middle is best.
 */
export function shiftFor(i: ShotInput, x: number, z: number, reach: number): number {
  const { p, v } = i.lead;
  const edge = Math.atan(reach) + 0.08;
  const far = Math.sqrt((p.x - x) * (p.x - x) + (p.z - z) * (p.z - z)) + 0.2;
  const to = Math.atan2(p.x - x, p.z - z);
  N[SHIFT] = 0;
  for (let m = 0; m < 2; m++) {
    const ex = x + v.x * m * 0.7, ez = z + v.z * m * 0.7;
    let left = 9, right = -9;
    for (let n = 0; n < WOOD; n++) {
      const px = (n & 1 ? FRAME.x : -FRAME.x) - ex, pz = -1.1 * (n >> 1) - ez;
      if (px * px + pz * pz > far * far) continue;
      const off = wrap(to - Math.atan2(px, pz));
      if (Math.abs(off) > 1.35) continue;
      // Room for the thickness of the post and the hands of the operator.
      const room = Math.tan(Math.abs(off) - edge) / reach;
      if (off < 0) left = Math.min(left, room); else right = Math.max(right, -room);
    }
    const shift = left < right ? 0 : clamp(0, right, left);
    if (Math.abs(shift) > Math.abs(N[SHIFT]!)) N[SHIFT] = shift;
  }
  return N[SHIFT]!;
}
