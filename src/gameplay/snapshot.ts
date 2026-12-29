import type { BallState, KickSnapshot, KickOutcome, Vec3 } from '../core/contracts';
import { BALL, SPOT } from '../core/constants';
import { lerp, set2, set3 } from './math';
import { TUNING } from './tuning';

/** A ball resting on the penalty spot. */
export function createBallState(): BallState {
  return { pos: { x: SPOT.x, y: BALL.radius, z: SPOT.z }, vel: { x: 0, y: 0, z: 0 }, spin: { x: 0, y: 0, z: 0 }, rot: { x: 0, y: 0, z: 0, w: 1 }, inNet: false, held: false };
}

/** A snapshot of a penalty that has not started. */
export function createSnapshot(ball: BallState = createBallState()): KickSnapshot {
  const S = TUNING.keeper.stance;
  return {
    time: 0, phase: 'ready',
    kicker: { phase: 'idle', t: 0, run01: 0, tell: { ...TUNING.tell.neutral }, style: null, foot: 'R' },
    keeper: {
      phase: 'set', t: 0, x: 0, vx: 0, target: null, extend: 0,
      hands: { x: 0, y: S.handY, z: S.handZ }, chest: { x: 0, y: S.chestY, z: S.chestZ }, touch: null, holding: false,
    },
    ball,
    meter: { active: false, value: 0, sweetMin: TUNING.meter.sweet[0], sweetMax: TUNING.meter.sweet[1], released: false },
    aim: { ...TUNING.tell.neutral },
    outcome: null,
  };
}

/** Storage with permanent target/outcome slots, so copying never allocates. */
export interface SnapshotFrame { snap: KickSnapshot; target: { x: number; y: number }; outcome: KickOutcome }

/** Allocate one reusable frame. */
export function createFrame(): SnapshotFrame {
  return {
    snap: createSnapshot(), target: { x: 0, y: 0 },
    outcome: { kind: 'goal', scored: true, at: { x: 0, y: 0 }, topCorner: false, hitPost: false, touch: null, style: 'placed', timing: 'good', speedKmh: 0 },
  };
}

const mix3 = (o: Vec3, a: Vec3, b: Vec3, t: number): void => { o.x = lerp(a.x, b.x, t); o.y = lerp(a.y, b.y, t); o.z = lerp(a.z, b.z, t); };

const copyOutcome = (src: KickOutcome, dst: KickOutcome): void => {
  dst.kind = src.kind; dst.scored = src.scored; set2(dst.at, src.at); dst.topCorner = src.topCorner; dst.hitPost = src.hitPost;
  dst.touch = src.touch; dst.style = src.style; dst.timing = src.timing; dst.speedKmh = src.speedKmh;
};

/** Deep copy without allocations. */
export function copySnapshot(src: KickSnapshot, dst: SnapshotFrame): void { lerpSnapshot(src, src, 0, dst); }

/** Interpolates two consecutive snapshots into `dst`. Discrete fields come from the nearest one. */
export function lerpSnapshot(a: KickSnapshot, b: KickSnapshot, t: number, dst: SnapshotFrame): void {
  const o = dst.snap;
  const n = t < 0.5 ? a : b;
  o.time = lerp(a.time, b.time, t);
  o.phase = n.phase;

  const ka = a.kicker, kb = b.kicker, kn = n.kicker, ko = o.kicker;
  ko.phase = kn.phase;
  ko.t = ka.phase === kb.phase ? lerp(ka.t, kb.t, t) : kn.t;
  ko.run01 = lerp(ka.run01, kb.run01, t);
  ko.tell.x = lerp(ka.tell.x, kb.tell.x, t);
  ko.tell.y = lerp(ka.tell.y, kb.tell.y, t);
  ko.style = kn.style;
  ko.foot = kn.foot;

  const ga = a.keeper, gb = b.keeper, gn = n.keeper, go = o.keeper;
  go.phase = gn.phase;
  go.t = ga.phase === gb.phase ? lerp(ga.t, gb.t, t) : gn.t;
  go.x = lerp(ga.x, gb.x, t);
  go.vx = lerp(ga.vx, gb.vx, t);
  if (gn.target) { set2(dst.target, gn.target); go.target = dst.target; } else go.target = null;
  go.extend = lerp(ga.extend, gb.extend, t);
  mix3(go.hands, ga.hands, gb.hands, t);
  mix3(go.chest, ga.chest, gb.chest, t);
  go.touch = gn.touch;
  go.holding = gn.holding;

  const ba = a.ball, bb = b.ball, bn = n.ball, bo = o.ball;
  mix3(bo.pos, ba.pos, bb.pos, t);
  // Velocity flips at contacts: never blend it across one.
  set3(bo.vel, bn.vel);
  set3(bo.spin, bn.spin);
  const s = ba.rot.x * bb.rot.x + ba.rot.y * bb.rot.y + ba.rot.z * bb.rot.z + ba.rot.w * bb.rot.w < 0 ? -1 : 1;
  const x = lerp(ba.rot.x, bb.rot.x * s, t), y = lerp(ba.rot.y, bb.rot.y * s, t), z = lerp(ba.rot.z, bb.rot.z * s, t), w = lerp(ba.rot.w, bb.rot.w * s, t);
  const l = Math.hypot(x, y, z, w) || 1;
  bo.rot.x = x / l; bo.rot.y = y / l; bo.rot.z = z / l; bo.rot.w = w / l;
  bo.inNet = bn.inNet;
  bo.held = bn.held;

  const mn = n.meter, mo = o.meter;
  mo.active = mn.active; mo.released = mn.released; mo.sweetMin = mn.sweetMin; mo.sweetMax = mn.sweetMax;
  mo.value = lerp(a.meter.value, b.meter.value, t);
  o.aim.x = lerp(a.aim.x, b.aim.x, t);
  o.aim.y = lerp(a.aim.y, b.aim.y, t);
  if (n.outcome) {
    copyOutcome(n.outcome, dst.outcome);
    o.outcome = dst.outcome;
  } else o.outcome = null;
}
