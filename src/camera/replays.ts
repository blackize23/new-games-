import { SONG } from '../ceremony/score';
import { SPOT } from '../core/constants';
import { addPoint, createCloud, embrace, fovOf, lookAt, lookBeside, place, tangent, type Frame } from './lens';
import { clamp, ease, mix, wrap } from './motion';
import { FREE, glass, tallness, upright, type Shot, type ShotInput } from './rig';

/** Corner of the goal the kick went to: -1 or 1. */
const corner = (i: ShotInput): number => ((i.outcome?.at.x ?? i.ball.p.x) < 0 ? -1 : 1);

/** Everything that has to be seen together at the decisive moment. */
const cloud = createCloud(10);

/** The whole body of the keeper from what the simulation knows: gloves, chest, head and the feet at the other end. */
function addKeeper(i: ShotInput): void {
  const k = i.snap?.keeper;
  if (!k) { addPoint(cloud, 0, 1, 0, 1); return; }
  const dx = k.hands.x - k.chest.x, dy = k.hands.y - k.chest.y;
  const reach = Math.sqrt(dx * dx + dy * dy);
  // Standing his axis is upright; flying it points at the gloves.
  const flat = clamp((reach - 0.3) / 0.4, 0, 1);
  const ax = flat * (dx / Math.max(0.01, reach)), ay = mix(1, dy / Math.max(0.01, reach), flat);
  addPoint(cloud, k.hands.x, k.hands.y, k.hands.z, 0.3);
  addPoint(cloud, k.chest.x, k.chest.y, k.chest.z, 0.3);
  addPoint(cloud, k.chest.x + ax * 0.45, k.chest.y + ay * 0.45, k.chest.z, 0.22);
  addPoint(cloud, k.chest.x - ax * 1.1, Math.max(0.1, k.chest.y - ay * 1.1), k.chest.z, 0.32);
  // On the grass he may curl up or roll over: keep room for a man lying down, whatever he does.
  const down = clamp((0.95 - k.chest.y) / 0.4, 0, 1);
  if (down > 0) { addPoint(cloud, k.chest.x - 1.2 * down, 0.3, k.chest.z, 0.2); addPoint(cloud, k.chest.x + 1.2 * down, 0.3, k.chest.z, 0.2); }
}

/** Hands of the operator on a picture that `embrace` chose: it glides when something enters or leaves the cloud. */
function glide(f: Frame, i: ShotInput, seconds: number): void {
  const { rig } = i;
  const k = i.first ? 1 : 1 - Math.exp(-i.dt / seconds);
  rig.yaw += wrap(f.yaw - rig.yaw) * k;
  rig.pitch += (f.pitch - rig.pitch) * k;
  rig.tan += (tangent(f.fov) - rig.tan) * k;
  f.yaw = rig.yaw; f.pitch = rig.pitch; f.fov = fovOf(rig.tan);
}

/** Strike camera on the grass beside the ball, on the far side of the run-up. */
export const replayLow: Shot = (f, i) => {
  const { p } = i.ball;
  const gone = ease((SPOT.z - p.z) / SPOT.z);
  const tall = tallness(i.aspect);
  // It slides away from him as the ball leaves: his back would fill the picture that belongs to the flight.
  place(f, (mix(0.8, 0.3, tall) + mix(1.5, 1.1, tall) * gone) * i.foot, 0.3 + 0.25 * gone, 13 - 1.6 * gone);
  f.fov = mix(mix(44, 68, tall), mix(27, 46, tall), gone);
  // The ball starts on the side of the run-up, so the whole goal is behind it.
  lookBeside(f, p.x, Math.max(0.13, p.y), p.z, mix(mix(-0.3, -0.06, tall), 0, gone) * i.foot, mix(-0.5, -0.1, gone), i.aspect);
  glass(f, 0.4, 7, 0.9);
};

/**
 * The flight belongs to the ball and the keeper. From `IN_NET` metres behind the line on the net takes the ball: the
 * picture closes on it, with `BAG` metres of net around it, so that one sees the cords give.
 */
const IN_NET = -0.25, BAG = 0.62;

/**
 * Goals: behind the back net, a step inside the corner the ball flies to. The net brings the ball towards the lens and
 * lays it down in front of it, with every tube of the goal around it and none across. The keeper may be far to one side,
 * more than a picture held upright can hold: that one steps outside the corner, where he lies nearer to the line of
 * sight. Shots that miss the goal are seen from behind the other corner, or the ball would come through the lens.
 */
export const replayBehindNet: Shot = (f, i) => {
  const { p } = i.ball;
  const s = corner(i);
  const at = i.outcome?.at;
  if (at && !i.outcome!.scored) {
    const wideOf = clamp(at.x, -3.4, 3.4);
    place(f, wideOf * 0.4 - s * 0.75, clamp(0.75 + 0.35 * at.y, 0.8, 1.7), -4.75);
    // The miss that wins a cup: once the ball has gone there is a man on the grass who has just won it.
    const man = i.snap && i.song !== null ? ease((i.song - SONG.hit - 0.25) / 0.75) : 0;
    f.fov = mix(upright(i) ? 76 : 57, upright(i) ? 56 : 40, man);
    const k = mix(upright(i) ? 0.06 : 0.22, 1, man), z = Math.max(-2, p.z);
    lookAt(f, mix(p.x, i.snap?.keeper.chest.x ?? p.x, k), mix(mix(Math.max(0.6, p.y), 1.1, 0.35), 0.8, man), mix(z, i.snap?.keeper.chest.z ?? z, man));
    glass(f, 0.3, 9, 0.7);
    return;
  }
  const x = Math.min(3.3, Math.abs(at?.x ?? 2.6));
  place(f, s * 4, 1.9, -5.8 + (i.calm ? 0 : 0.12 * i.t));
  if (i.first) i.rig.mark = -1;
  if (i.rig.mark < 0 && p.z < IN_NET) i.rig.mark = i.t;
  const inside = i.rig.mark >= 0;
  cloud.count = 0;
  if (inside) addPoint(cloud, p.x, p.y, p.z, BAG);
  else {
    addKeeper(i);
    // Where the net will catch the ball, and the ball itself once it is in.
    addPoint(cloud, x * s, (at?.y ?? 1) * 0.9, -1.2, 0.3);
    if (p.z < 0.7) addPoint(cloud, p.x, p.y, p.z, 0.32);
  }
  embrace(f, cloud, upright(i) ? FREE.replayTall : FREE.replay, i.aspect, 24, 90);
  // The turn to the net starts softly; by the time the ball drops the hands are as quick as before.
  glide(f, i, inside ? mix(0.2, 0.08, clamp((i.t - i.rig.mark) / 0.45, 0, 1)) : 0.09);
  glass(f, 0.25, 9, 0.6);
};

/** Tracking camera on the side the ball goes to. */
export const replaySide: Shot = (f, i) => {
  const { p } = i.ball;
  const z = clamp(p.z, -1.6, 11);
  place(f, corner(i) * 8.2, 1.45, 4.3 + Math.max(-0.5, z) * 0.4);
  f.fov = upright(i) ? 60 : 34;
  lookAt(f, p.x * (upright(i) ? 0.85 : 0.55), mix(1.05, Math.max(0.5, p.y), 0.4), z * 0.86);
  glass(f, 0.25, 12, 0.6);
};

/** How far a ball that was pushed away is followed (less held upright, where the keeper fills the width), and how far out it counts as being at the goal, metres. */
const AWAY = 2.2, NEAR_GOAL = 1.6;

/** On the grass in front of the keeper: his whole flight, and the ball from his gloves on. */
export const replayKeeper: Shot = (f, i) => {
  const { p } = i.ball;
  const s = corner(i);
  const at = clamp(i.outcome?.at.x ?? 0, -3.4, 3.4);
  const tall = tallness(i.aspect);
  // A ball that he keeps ends behind his head for whoever looks from the middle: from the side of the post it is in front.
  const aside = i.outcome?.touch === 'catch' ? 0.9 : -mix(1.95, 1.7, tall);
  place(f, at + s * aside, 0.62, mix(3.6, 4.5, tall) - (i.calm ? 0 : 0.12 * i.t));
  cloud.count = 0;
  addKeeper(i);
  const hands = i.snap?.keeper.hands;
  // Once the ball is at his gloves it stays in the picture. Pushed away it is followed for `AWAY` metres and then its side is
  // kept open: closing in on the keeper alone would tell of a fall, not of a save.
  if (i.first) i.rig.mark = -1;
  if (hands) {
    const dx = p.x - hands.x, dy = p.y - hands.y, dz = Math.min(p.z, NEAR_GOAL) - hands.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (i.rig.mark < 0 && p.z < NEAR_GOAL && (d < 1.3 || (i.outcome?.scored && p.z < 0.6))) i.rig.mark = i.t;
    // Through his gloves it matters where it ends.
    const k = i.outcome?.scored ? 1 : Math.min(1, AWAY / (1 + 1.4 * tall) / Math.max(1e-3, d));
    if (i.rig.mark >= 0) addPoint(cloud, hands.x + dx * k, hands.y + dy * k, hands.z + dz * k, 0.2);
  }
  embrace(f, cloud, upright(i) ? FREE.replayTall : FREE.replay, i.aspect, 24, 72);
  glide(f, i, 0.06);
  glass(f, 0.25, 10, 0.8);
};

/** In line with the ball from behind, wide of the follow-through of the shooter. */
export const ballFollow: Shot = (f, i) => {
  const { p } = i.ball;
  place(f, p.x * 0.8 + 2.3 * i.foot * ease(p.z / 9), Math.max(0.45, p.y * 0.6 + 0.4), Math.max(1.6, p.z + 3.3));
  f.fov = upright(i) ? 62 : 44;
  lookBeside(f, p.x, p.y, p.z, 0, -0.12, i.aspect);
  glass(f, 0.2, 9, 0.6);
};

