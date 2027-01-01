import type { BallState, CharacterPose, ClipName, KeeperState, KickSnapshot, Vec3 } from '../core/contracts';
import { TUNING } from '../gameplay/tuning';
import { planDive, type DivePlan } from './diveTiming';
import { ease, marker, mix, overlayReaction, PoseBuilder, sat, type AnimReaction, type MarkerTable, type PoseExtras } from './pose';
import { sampleTrack } from './tracks';

const K = TUNING.keeper;
/** Fastest playback between full stretch and touchdown. */
const FALL_RATE = 1.7;
/** Heights of the canonical glove targets, see clip-spec.md. */
const HIGH = 2.1, MID = 1.15, LOW = 0.22;
/** Clip per height of the dive, lowest first. */
const DIVES = { L: ['gk_dive_low_L', 'gk_dive_mid_L', 'gk_dive_high_L'], R: ['gk_dive_low_R', 'gk_dive_mid_R', 'gk_dive_high_R'] } as const satisfies Record<'L' | 'R', readonly ClipName[]>;
/** Farthest the body may leave the simulated chest to let the gloves arrive, metres. */
const STRETCH = 0.2;
/**
 * A head this big hides an arm of natural length: in the air both grow by this share, and shrink back as he lands.
 * `length` is shoulder to wrist in metres.
 */
const ARM = { stretch: 0.22, length: 0.521 } as const;
/** Palms of a flying keeper stay behind the ball he has caught: centre of the ball to the point between them, metres. */
const BEHIND = 0.14;
/** When the clip gives way to the exact place of the gloves. */
const AIM = {
  /** Gap between ball and gloves across the goal: he goes for it below the first, it is out of his hands beyond the second. Metres. */
  near: [0.7, 1.5] as const,
  /** Seconds before the ball arrives: gloves in place at the first, still those of the clip at the second. */
  soon: [0.08, 0.3] as const,
  /** The same for a ball that has been touched or has gone by, in metres of distance. */
  gone: [0.25, 0.9] as const,
};

/** Weight of the low, mid and high dive for a target height. */
function share(dive: number, y: number): number {
  const high = ease(MID + 0.15, HIGH - 0.2, y);
  const low = 1 - ease(LOW + 0.1, MID - 0.15, y);
  return dive === 0 ? low : dive === 2 ? high : 1 - high - low;
}

/** His gloves have met this ball. */
const gloved = (k: KeeperState): boolean => k.touch === 'catch' || k.touch === 'parry' || k.touch === 'fingertip';

/** 1 while the ball is one he can go for, 0 when it passes far from his gloves. */
function near(k: KeeperState, ball: BallState): number {
  return gloved(k) ? 1 : 1 - ease(AIM.near[0], AIM.near[1], Math.hypot(ball.pos.x - k.hands.x, ball.pos.y - k.hands.y));
}

/** 1 around the moment the ball meets the gloves. */
function soon(k: KeeperState, ball: BallState): number {
  const gap = ball.pos.z - k.hands.z;
  if (gloved(k)) return 1 - ease(AIM.gone[0], AIM.gone[1], Math.hypot(ball.pos.x - k.hands.x, ball.pos.y - k.hands.y, gap));
  if (gap > 0 && ball.vel.z < -2) return 1 - ease(AIM.soon[0], AIM.soon[1], gap / -ball.vel.z);
  return 1 - ease(AIM.gone[0], AIM.gone[1], Math.abs(gap));
}

const from: Vec3 = { x: 0, y: 0, z: 0 }, to: Vec3 = { x: 0, y: 0, z: 0 };

/** How far (world x) the visible body ends beyond the simulated chest once a side dive has skidded to a stop. */
export function turfSlide(markers: MarkerTable, k: KeeperState): number {
  if (!k.target || k.holding) return 0;
  let x = 0;
  const side = k.target.x >= k.x ? 'L' : 'R';
  for (let i = 0; i < 3; i++) {
    const clip = DIVES[side][i]!;
    sampleTrack('chest', clip, marker(markers, clip, 'land'), from);
    sampleTrack('chest', clip, marker(markers, clip, 'duration'), to);
    x += (to.x - from.x) * share(i, k.target.y);
  }
  return x;
}

/** Turns the simulated goalkeeper into a pose. Pure function of (snapshot, extras). */
export class KeeperAnimator {
  private readonly b = new PoseBuilder();
  private readonly plan: DivePlan = { side: 1, lateral: 0, kick: 0, extend: 0.3, land: 0.6 };
  private readonly chest: Vec3 = { x: 0, y: 0, z: 0 };
  /** Chest to gloves in the blended clips. */
  private readonly arms: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly tmp: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly grip: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(private readonly markers: MarkerTable) {}

  /** Pose for this instant. The returned object is reused by the next call. */
  pose(snapshot: KickSnapshot, extras: PoseExtras): CharacterPose {
    const b = this.b;
    const k = snapshot.keeper;
    b.reset();
    let lift = 0;
    if (k.phase === 'set' || !k.target) this.stance(k, extras.time, 1, k.x);
    else lift = this.dive(k, extras.time, snapshot.ball);
    const w = overlayReaction(b, extras.reaction);
    b.finish();
    b.pose.position.y = lift * (1 - w);
    this.gloves(snapshot, 1 - w);
    if (extras.reaction?.ball && w > 0) this.carry(extras.reaction, w);
    this.attention(snapshot, 1 - w);
    if (extras.reaction && w > 0.5) b.face(extras.reaction.face ?? 'neutral', (extras.reaction.faceWeight ?? 1) * ease(0.5, 1, w));
    else this.expression(k, 1 - 2 * w);
    b.pose.nerves = sat(extras.nerves) * (k.phase === 'set' ? 1 : 0.2);
    return b.pose;
  }

  /** Seconds since the crouch began, from the phase clock. */
  diveTime(k: KeeperState): number {
    const D = TUNING.dive;
    if (k.phase === 'set' || !k.target) return 0;
    planDive(k.target, k.x, this.plan);
    if (k.phase === 'load') return Math.min(k.t, D.load);
    if (k.phase === 'dive') return D.load + Math.min(k.t, this.plan.land);
    return D.load + this.plan.land + (k.phase === 'land' ? Math.min(k.t, D.landTime) : D.landTime + k.t);
  }

  /** Bouncing stance; the side-step loop is driven by distance, so boots stay glued while shuffling. */
  private stance(k: KeeperState, time: number, weight: number, x: number): void {
    // The simulation stops dead at the end of the allowed range: let the side-step die out before that.
    const wall = ease(K.shuffleRange - 0.3, K.shuffleRange, k.vx >= 0 ? k.x : -k.x);
    const walk = ease(0.05, 1.3, Math.abs(k.vx)) * (1 - wall);
    const clip: ClipName = k.vx >= 0 ? 'gk_shuffle_L' : 'gk_shuffle_R';
    const turns = (k.vx >= 0 ? k.x : -k.x) / marker(this.markers, clip, 'stride');
    this.b.layer('gk_idle', time % marker(this.markers, 'gk_idle', 'duration'), weight * (1 - walk), x, 0, 0);
    this.b.layer(clip, (turns - Math.floor(turns)) * marker(this.markers, clip, 'duration'), weight * walk, x, 0, 0);
  }

  /** Lay the blended dive; returns the vertical offset that puts the visible chest on the simulated one. */
  private dive(k: KeeperState, time: number, ball: BallState): number {
    const b = this.b, p = this.plan, D = TUNING.dive;
    const t = this.diveTime(k);
    const y = k.target!.y;
    const side = p.side > 0 ? 'L' : 'R';
    const into = ease(0, D.load * 0.85, t);
    // Halfway poses between a block and a dive look like neither, so the switch is narrow.
    const flat = ease(0.25, 0.7, p.lateral);
    // After a central save the keeper stands back up as a wall; a side dive stays down.
    const up = (1 - flat) * ease(0.1, 0.55, t - D.load - p.land);
    this.stance(k, time, 1 - into, k.x);
    this.chest.x = this.chest.y = this.arms.x = this.arms.y = this.arms.z = 0;
    const first = b.pose.layers.length;
    const act = into * (1 - up);
    for (let i = 0; i < 3; i++) this.act(DIVES[side][i]!, k.x, t, act * flat * share(i, y), k.holding);
    const centre = act * (1 - flat);
    const jump = ease(1.3, 1.75, y);
    this.act('gk_jump_center', k.x, t, centre * jump, true);
    this.act(`gk_feet_${side}`, k.x, t, centre * (1 - jump) * p.kick, true);
    this.act('gk_block_center', k.x, t, centre * (1 - jump) * (1 - p.kick), true);
    // Shift the action clips so the visible chest meets `keeper.chest`.
    const norm = act > 0 ? 1 / act : 0;
    const top = D.load + p.extend;
    const air = ease(D.load + 0.04, top - 0.02, t) * (1 - ease(top + 0.03, Math.max(top + 0.2, D.load + p.land), t)) * act;
    // The whole body flies a little further, higher or shorter than the simulated one, so that the gloves arrive with the arms of the clip.
    const a = this.arms;
    const stretch = ARM.stretch * act * flat * ease(D.load, D.load + p.extend * 0.7, t) * (1 - ease(D.load + p.land - 0.08, D.load + p.land + 0.12, t));
    b.pose.armStretch = stretch;
    const reach = norm * (1 + (stretch * ARM.length) / Math.max(0.1, Math.hypot(a.x, a.y, a.z) * norm));
    const dx = k.hands.x - k.chest.x - a.x * reach, dy = k.hands.y - k.chest.y - a.y * reach;
    const off = Math.hypot(dx, dy);
    const pull = (Math.min(STRETCH, off) * air * near(k, ball)) / Math.max(off, 1e-3);
    b.shiftFrom(first, (k.chest.x - k.x - this.chest.x * norm) * ease(0, D.load + 0.04, t) + dx * pull);
    if (up > 0) this.stance(k, time, into * up, k.chest.x);
    return Math.min(0.4, Math.max(-0.3, k.chest.y - this.chest.y * norm)) * air + dy * pull;
  }

  /**
   * Add one dive clip, time-warped so launch / extend / land meet the simulated phases. The visible chest rides on the
   * simulated one until touchdown; from there an `anchored` body stays with it, a free one skids on across the turf.
   */
  private act(clip: ClipName, x: number, t: number, weight: number, anchored: boolean): void {
    if (weight <= 1e-4) return;
    const m = this.markers, D = TUNING.dive, p = this.plan;
    const launch = marker(m, clip, 'launch'), extend = marker(m, clip, 'extend'), land = marker(m, clip, 'land');
    const a = D.load, e = a + p.extend, l = a + p.land;
    let at: number;
    if (t < a) at = (t / a) * launch;
    else if (t < e) at = mix(launch, extend, (t - a) / p.extend);
    else {
      // Low dives touch down almost at once; the body still needs a moment to fall, so playback is never frantic.
      const due = t < l ? mix(extend, land, (t - e) / (l - e)) : land + (t - l);
      at = Math.min(due, extend + (t - e) * FALL_RATE);
    }
    // The simulated body stays up after a central block, so the clip stops before its knees drop.
    if (clip === 'gk_block_center') at = Math.min(at, marker(m, clip, 'hold'));
    const end = marker(m, clip, 'duration');
    // Lying down he goes on gasping: the last breath of the clip repeats.
    const breath = m[clip].breath;
    if (at > end) at = typeof breath === 'number' ? end - breath + ((at - end) % breath) : end;
    this.b.layer(clip, at, weight, x, 0, 0);
    sampleTrack('chest', clip, anchored ? at : Math.min(at, land), this.tmp);
    this.chest.x += this.tmp.x * weight;
    this.chest.y += this.tmp.y * weight;
    sampleTrack('chest', clip, at, this.tmp);
    this.arms.x -= this.tmp.x * weight;
    this.arms.y -= this.tmp.y * weight;
    this.arms.z -= this.tmp.z * weight;
    sampleTrack('hands', clip, at, this.tmp);
    this.arms.x += this.tmp.x * weight;
    this.arms.y += this.tmp.y * weight;
    this.arms.z += this.tmp.z * weight;
  }

  /** Gloves go exactly where the simulation has them whenever they matter. */
  private gloves(s: KickSnapshot, free: number): void {
    const k = s.keeper, b = s.ball.pos;
    const p = this.plan, D = TUNING.dive;
    let w: number, flight = 0;
    if (k.phase === 'set' || !k.target) {
      const lean = k.vx * 0.04;
      const away = Math.hypot(k.hands.x - k.x - lean * 1.6, k.hands.y - K.stance.handY, k.hands.z - K.stance.handZ);
      w = ease(0.03, 0.22, away);
    } else {
      const t = this.diveTime(k) - D.load;
      const rest = mix(0.25, 0, p.lateral);
      w = ease(0.02, p.extend * 0.6, t) * mix(1, rest, ease(p.land - 0.02, p.land + D.landTime, t));
      // A dive is drawn by its clip; only a ball that is arriving has a say in where the gloves are.
      flight = ease(0.25, 0.7, p.lateral);
      w *= mix(1, near(k, s.ball) * soon(k, s.ball), flight);
    }
    // The simulated hug keeps the ball in front of the gloves: from the touchdown on they close around it.
    const close = !k.holding || k.phase === 'dive' ? 0 : k.phase === 'land' ? ease(0, D.landTime, k.t) : 1;
    const { x, y } = k.hands;
    const z = k.holding ? mix(k.hands.z, Math.min(k.hands.z, b.z - BEHIND), flight) : k.hands.z;
    this.grip.x = mix(x, b.x, close); this.grip.y = mix(y, b.y, close); this.grip.z = mix(z, b.z, close);
    this.b.hands(this.grip, (k.holding ? 1 : w) * free, mix(1, close, flight));
  }

  /** A performer with the ball: his gloves travel with it from where the simulation held it. */
  private carry(r: AnimReaction, w: number): void {
    const to = r.ball!, g = this.grip;
    g.x = mix(g.x, to.x, w); g.y = mix(g.y, to.y, w); g.z = mix(g.z, to.z, w);
    this.b.hands(g, Math.max(this.b.pose.handsWeight, r.hug ?? 0), mix(this.b.pose.handsGrip, 1, w));
  }

  private attention(s: KickSnapshot, free: number): void {
    const k = s.keeper;
    const lying = k.phase === 'down' ? ease(0, 0.4, k.t) : 0;
    this.b.lookAt(s.ball.pos.x, s.ball.pos.y, s.ball.pos.z, (k.holding ? 0.45 : mix(0.9, 0.35, lying)) * free);
  }

  private expression(k: KeeperState, free: number): void {
    if (k.holding && k.phase === 'down') this.b.face('joy', ease(0.25, 0.7, k.t) * free);
    else if (k.phase === 'set') this.b.face('focus', 0.7 * free);
    else if (k.phase === 'load') this.b.face('focus', 0.7 * (1 - ease(0, TUNING.dive.load, k.t)) * free);
    else if (k.phase === 'dive') this.b.face('effort', ease(0, 0.12, k.t) * free);
    else this.b.face('effort', (k.phase === 'land' ? 1 : 1 - ease(0, k.holding ? 0.25 : 0.5, k.t)) * free);
  }
}
