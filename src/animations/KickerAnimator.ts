import type { CharacterPose, ClipName, Foot, KickSnapshot, ShotStyle, Vec3 } from '../core/contracts';
import { SPOT } from '../core/constants';
import { TUNING } from '../gameplay/tuning';
import { ease, lively, marker, mix, overlayReaction, PoseBuilder, sat, toWorld, type MarkerTable, type PoseExtras } from './pose';
import { sampleTrack } from './tracks';

/** `k_idle`, `k_place_ball` and `k_walkback` exist for right-footers only; turning them round the ball by this angle serves left-footers. */
export const LEFT_FOOT_TURN = 2 * Math.atan2(TUNING.run.from.x, TUNING.run.from.z - SPOT.z);
/** Heading of the run-up in clip space (right-footed). */
const RUN_HEADING = -LEFT_FOOT_TURN / 2;
const FADE_IDLE = 0.12;
const FADE_STUTTER = 0.08;
const KICK_YAW = Math.PI;
/** Farthest the chest turns after a ball that flies into a corner, radians. */
const URGE = 0.42;

/**
 * How far a kicker opens towards his aim, relative to the angle of the shot: from behind the goal, on an upright phone, he is fifty
 * pixels tall and this is all there is to read. It grows by `more` in the last strides, and no body turns past `most` radians.
 */
const OPEN = { hips: 0.95, chest: 1.85, more: 0.4, most: { hips: 0.42, chest: 0.72 } } as const;
/** Goes with `x` and never passes `most`, without a corner where it stops. */
const reined = (x: number, most: number): number => most * Math.tanh(x / most);

/** Strike clip for a shot style. */
export function strikeClip(style: ShotStyle | null, foot: Foot): ClipName {
  const kind = style === 'panenka' ? 'chip' : style === 'power' || style === 'high' ? 'power' : 'placed';
  return `k_strike_${kind}_${foot}`;
}

/** Turns the simulated kicker into a pose. Pure function of (snapshot, extras): any time order, any replay. */
export class KickerAnimator {
  private readonly b = new PoseBuilder();
  private readonly tmp: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly runTime: number;

  constructor(private readonly markers: MarkerTable) {
    this.runTime = marker(markers, 'k_run_R', 'duration');
  }

  /** Pose for this instant. The returned object is reused by the next call. */
  pose(snapshot: KickSnapshot, extras: PoseExtras): CharacterPose {
    const b = this.b;
    const k = snapshot.kicker;
    b.reset();
    if (k.phase === 'idle') this.idle(k.foot, extras.time, 1);
    else if (k.phase === 'strike' || k.phase === 'follow') this.strike(k.style, k.foot, this.strikeTime(snapshot));
    else this.run(k.foot, k.run01, k.phase === 'stutter' ? k.t : -1, extras.time);
    const w = overlayReaction(b, extras.reaction);
    b.finish();
    this.attention(snapshot, 1 - w);
    this.bodyLanguage(snapshot, 1 - w);
    if (extras.reaction && w > 0.5) b.face(extras.reaction.face ?? 'neutral', (extras.reaction.faceWeight ?? 1) * ease(0.5, 1, w));
    b.pose.nerves = sat(extras.nerves) * (k.phase === 'idle' ? 1 : 0.35);
    return b.pose;
  }

  /** Seconds inside the strike clip. */
  strikeTime(snapshot: KickSnapshot): number {
    const k = snapshot.kicker;
    return k.phase === 'follow' ? TUNING.strike.lead + k.t : Math.min(k.t, TUNING.strike.lead);
  }

  private idle(foot: Foot, time: number, weight: number): void {
    this.b.layer('k_idle', time % marker(this.markers, 'k_idle', 'duration'), weight, SPOT.x, SPOT.z, KICK_YAW + (foot === 'L' ? LEFT_FOOT_TURN : 0));
  }

  private run(foot: Foot, run01: number, stutter: number, time: number): void {
    const b = this.b;
    const clip: ClipName = `k_run_${foot}`;
    const t = sat(run01) * this.runTime;
    const start = ease(0, FADE_IDLE, t);
    const hop = stutter < 0 ? 0 : ease(0, FADE_STUTTER, stutter) * (1 - ease(TUNING.run.stutterTime - FADE_STUTTER, TUNING.run.stutterTime, stutter));
    this.idle(foot, time, 1 - start);
    b.layer(clip, t, start * (1 - hop), SPOT.x, SPOT.z, KICK_YAW);
    if (hop <= 0) return;
    // The hop is authored in place: stand it on the frozen root of the run, facing along the approach.
    const root = toWorld(sampleTrack('root', clip, t, this.tmp), SPOT.x, SPOT.z, KICK_YAW, this.tmp);
    b.layer(this.stutterClip(clip, t), stutter, hop, root.x, root.z, KICK_YAW + (foot === 'L' ? -RUN_HEADING : RUN_HEADING));
  }

  /** `k_stutter_R` starts on the right foot: pick the twin whose support foot matches the frozen stride. */
  private stutterClip(run: ClipName, t: number): ClipName {
    const m = this.markers[run];
    let n = 0;
    for (let i = 1; typeof m[`step${i}`] === 'number'; i++) if (t >= (m[`step${i}`] as number) - 0.03) n = i;
    // Odd steps land on the foot opposite to the kicking one.
    const onKickFoot = n % 2 === 0;
    const right = run.endsWith('_R');
    return onKickFoot === right ? 'k_stutter_R' : 'k_stutter_L';
  }

  private strike(style: ShotStyle | null, foot: Foot, t: number): void {
    const clip = strikeClip(style, foot);
    this.b.layer(clip, lively(t, marker(this.markers, clip, 'duration')), 1, SPOT.x, SPOT.z, KICK_YAW);
    // The boot follows the authored path through the ball whatever the height of the player.
    const contact = marker(this.markers, clip, 'contact');
    const w = ease(contact - 0.1, contact - 0.03, t) * (1 - ease(contact + 0.02, contact + 0.1, t));
    if (w > 0) this.b.foot(toWorld(sampleTrack('foot', clip, t, this.tmp), SPOT.x, SPOT.z, KICK_YAW, this.tmp), w);
  }

  /** Eyes: the keeper and the corner while standing, the ball in the last strides, then the flight of the shot. */
  private attention(s: KickSnapshot, free: number): void {
    const k = s.kicker;
    const done = k.phase === 'strike' || k.phase === 'follow';
    const onBall = done ? 1 : k.phase === 'idle' ? 0 : ease(0.3, 0.62, k.run01);
    const glance = mix(s.keeper.chest.x, k.tell.x, k.phase === 'idle' ? 0.25 : 0.55);
    const chase = k.phase === 'follow' ? ease(0.03, 0.3, k.t) : 0;
    const w = done ? mix(0.55, 0.85, chase) : mix(0.75, 0.6, onBall);
    this.b.lookAt(mix(glance, s.ball.pos.x, onBall), mix(1.35, s.ball.pos.y, onBall), mix(0, s.ball.pos.z, onBall), w * free);
  }

  /** Hips and chest open towards the `tell`: this is what an attentive goalkeeper reads. */
  private bodyLanguage(s: KickSnapshot, free: number): void {
    const k = s.kicker;
    const after = k.phase === 'follow' ? 1 - ease(0.05, 0.4, k.t) : 1;
    const amount = (k.phase === 'idle' ? 0.35 : ease(-0.35, 0.5, k.run01) * (1 + OPEN.more * ease(0.45, 0.95, k.run01))) * after * free;
    const angle = -Math.atan2(k.tell.x, SPOT.z);
    // While the shot is alive he goes with it: chest and hips turn after the ball as if that could still steer it.
    const { pos } = s.ball;
    const urge = k.phase === 'follow' ? URGE * ease(0.12, 0.45, k.t) * free : 0;
    const wish = urge > 0 ? sat(Math.abs(pos.x) / 3) * -Math.sign(pos.x) * urge : 0;
    this.b.pose.hipYaw = reined(angle * OPEN.hips * amount, OPEN.most.hips) + wish * 0.4;
    this.b.pose.chestYaw = reined(angle * OPEN.chest * amount, OPEN.most.chest) + wish;
    if (k.phase === 'strike' || k.phase === 'follow') {
      const t = this.strikeTime(s);
      const effort = ease(0.06, 0.16, t) * (1 - ease(0.45, 0.8, t));
      if (t < 0.06) this.b.face('focus', 0.8 * (1 - ease(0, 0.06, t)) * free);
      else this.b.face('effort', effort * free);
    } else this.b.face('focus', (k.phase === 'idle' ? 0.55 : mix(0.55, 0.8, sat(k.run01 * 3))) * free);
  }
}
