import type { ClipName, FaceExpression, Foot, KickSnapshot, Vec3 } from '../core/contracts';
import { SPOT } from '../core/constants';
import { TUNING } from '../gameplay/tuning';
import { KickerAnimator, LEFT_FOOT_TURN, strikeClip } from './KickerAnimator';
import { restingX, touchdown } from './diveTiming';
import { turfSlide } from './KeeperAnimator';
import { ease, marker, mix, sat, toWorld, type AnimReaction, type MarkerTable } from './pose';
import { sampleTrack } from './tracks';

/** What the scene knows about the kick that just ended. */
export interface ReactionBrief {
  /** 0..1: how much this kick matters (pressure, stakes). Big moments get big celebrations. */
  importance: number;
  /** The kick decided the match in favour of the shooter / the keeper. */
  decisive?: boolean;
  /** Same seed, same performance. */
  seed: number;
  /** Celebration chosen by the player; replaces the cast one when the kick is scored. */
  celebration?: ClipName | null;
}

/** One clip inside a performance. */
interface Beat {
  clip: ClipName;
  /** Performance time at which the clip starts, and the clip time it starts from. */
  at: number;
  from: number;
  rate: number;
  origin: Vec3;
  yaw: number;
  face: FaceExpression;
  /** Seconds of cross-fade from the previous beat (or from the kick itself). */
  fade: number;
}

interface Performance { beats: Beat[]; out: Required<AnimReaction>; prev: NonNullable<AnimReaction['prev']> }

/** A finished clip keeps breathing: its last moments play back and forth, this deep and this slowly (seconds). */
const HOLD_DEPTH = 0.4, HOLD_PERIOD = 1.7;

/** Seconds a fallen keeper stays down after touchdown, so impact, bounce and skid play out before he scrambles up. */
const DOWN_TIME = { saved: 0.36, beaten: 0.62 } as const;

const vec = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });

/** Deterministic 0..1 hash of a seed and a salt. */
const roll = (seed: number, salt: number): number => {
  const v = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * Casts the acting after a kick: who celebrates, how big, who sinks to the turf. `begin` once per outcome, then read
 * `kicker(t)` / `keeper(t)` every frame with the seconds elapsed since that moment. Also covers the walk to the spot,
 * the trophy and the menu portrait. Stateless between calls to `begin`, so it can be scrubbed in replays.
 */
export class ReactionDirector {
  private readonly shooter: Performance = performance();
  private readonly goalie: Performance = performance();
  private readonly stage: Performance = performance();
  private readonly tmp: Vec3 = vec();
  private readonly kickClock: KickerAnimator;

  constructor(private readonly markers: MarkerTable) { this.kickClock = new KickerAnimator(markers); }

  /** Choose both performances from the final snapshot of the kick. */
  begin(s: KickSnapshot, brief: ReactionBrief): void {
    const o = s.outcome;
    this.shooter.beats.length = 0;
    this.goalie.beats.length = 0;
    if (!o) return;
    this.castShooter(s, o.scored, brief);
    this.castKeeper(s, o.scored, o.kind === 'save', brief);
  }

  /** Shooter reaction `t` seconds after `begin`. */
  kicker(t: number): AnimReaction | null { return this.play(this.shooter, t); }

  /** Goalkeeper reaction `t` seconds after `begin`. */
  keeper(t: number): AnimReaction | null { return this.play(this.goalie, t); }

  /** Before the kick: set the ball down (when there is time) and back away to the mark. Ends exactly in `k_idle`. */
  walkup(t: number, duration: number, foot: Foot): AnimReaction | null {
    const beats = this.stage.beats;
    beats.length = 0;
    const back = marker(this.markers, 'k_walkback', 'duration');
    const place = marker(this.markers, 'k_place_ball', 'duration');
    const yaw = Math.PI + (foot === 'L' ? LEFT_FOOT_TURN : 0);
    const spot = vec(SPOT.x, 0, SPOT.z);
    const walk = Math.min(duration, back / 1.15);
    const rate = Math.min(1.25, back / walk);
    const calm = { origin: spot, yaw, face: 'focus' as const };
    if (duration - walk > 0.8) beats.push({ clip: 'k_place_ball', at: 0, from: Math.max(0, place - (duration - walk)), rate: 1, fade: 0, ...calm });
    beats.push({ clip: 'k_walkback', at: duration - walk, from: Math.max(0, back - walk * rate), rate, fade: beats.length ? 0.12 : 0, ...calm });
    const r = this.play(this.stage, t);
    if (r) r.blend = 1 - ease(duration - 0.2, duration, t);
    return r;
  }

  /** Captain lifting the trophy. The cup belongs at `handMid` of the actor from the `lift` marker on. */
  trophy(t: number, origin: Vec3, yaw: number): AnimReaction { return this.solo('trophy_lift', t, origin, yaw, 'joy'); }

  /** Hero pose for menus and portraits. */
  portrait(time: number, origin: Vec3, yaw: number, face: FaceExpression = 'focus'): AnimReaction {
    return this.solo('portrait_idle', time % marker(this.markers, 'portrait_idle', 'duration'), origin, yaw, face);
  }

  private solo(clip: ClipName, t: number, origin: Vec3, yaw: number, face: FaceExpression): AnimReaction {
    const beats = this.stage.beats;
    beats.length = 0;
    beats.push({ clip, at: 0, from: t, rate: 0, origin, yaw, face, fade: 0 });
    return this.play(this.stage, 0)!;
  }

  private castShooter(s: KickSnapshot, scored: boolean, brief: ReactionBrief): void {
    const foot = s.kicker.foot;
    // Where the follow-through leaves the shooter.
    const at = this.kickClock.strikeTime(s) + 0.3;
    const clip = strikeClip(s.kicker.style, foot);
    const origin = toWorld(sampleTrack('root', clip, at, this.tmp), SPOT.x, SPOT.z, Math.PI, vec());
    const pick = roll(brief.seed, 1);
    const turn = (roll(brief.seed, 2) < 0.5 ? -1 : 1) * mix(0.25, 0.6, roll(brief.seed, 3));
    let act: ClipName;
    let yaw = Math.PI;
    let face: FaceExpression = 'joy';
    if (scored) {
      const heat = brief.importance + (brief.decisive ? 0.6 : 0);
      if (heat > 0.62) act = pick < 0.6 ? 'celebrate_kneeslide' : 'celebrate_plane';
      else if (s.kicker.style === 'panenka') act = 'celebrate_shush';
      else if (heat > 0.35) act = pick < 0.4 ? 'celebrate_plane' : pick < 0.75 ? 'celebrate_fistpump' : 'celebrate_shush';
      else act = pick < 0.7 ? 'celebrate_fistpump' : 'celebrate_shush';
      if (brief.celebration) act = brief.celebration;
      if (act === 'celebrate_shush') face = 'angry';
      yaw += act === 'celebrate_fistpump' ? turn * 0.6 : turn;
    } else {
      const heat = brief.importance + (brief.decisive ? 0.5 : 0);
      act = heat > 0.7 ? 'react_kneel' : pick < 0.55 ? 'react_headhands' : 'react_kickground';
      face = act === 'react_kickground' ? 'angry' : 'sad';
      yaw += turn * 0.25;
    }
    const delay = scored ? 0.12 : 0.2;
    this.shooter.beats.push({ clip: act, at: delay, from: 0, rate: 1, origin, yaw, face, fade: 0.3 });
    if (act === 'celebrate_plane') this.landPlane(delay, origin, yaw);
  }

  /** The plane run ends in full stride: plant the feet where it stops, facing the way it was running, and pump the fist. */
  private landPlane(delay: number, origin: Vec3, yaw: number): void {
    const end = marker(this.markers, 'celebrate_plane', 'duration');
    const { x, z } = sampleTrack('root', 'celebrate_plane', end - 0.1, this.tmp);
    const stop = sampleTrack('root', 'celebrate_plane', end, this.tmp);
    const heading = yaw + Math.atan2(stop.x - x, stop.z - z);
    const at = toWorld(stop, origin.x, origin.z, yaw, vec());
    this.shooter.beats.push({ clip: 'celebrate_fistpump', at: delay + end - 0.3, from: 0, rate: 1, origin: at, yaw: heading, face: 'joy', fade: 0.3 });
  }

  private castKeeper(s: KickSnapshot, scored: boolean, saved: boolean, brief: ReactionBrief): void {
    const k = s.keeper;
    const beats = this.goalie.beats;
    // A caught ball stays in the gloves: `KeeperAnimator` keeps hugging it, no arm-waving clip may take it away.
    if (k.holding || k.touch === 'catch') return;
    const down = k.target !== null && Math.abs(k.target.x - k.x) > TUNING.keeper.central[1] * 0.75;
    let at = saved ? 0.35 : 0.55;
    let origin = vec(k.chest.x, 0, 0);
    if (down) {
      at = Math.max(at, touchdown(k) + (saved ? DOWN_TIME.saved : DOWN_TIME.beaten));
      const side = k.target!.x >= k.x ? 'L' : 'R';
      const clip: ClipName = `gk_getup_${side}`;
      const end = marker(this.markers, clip, 'duration');
      const rate = saved ? 1.3 : 0.85;
      // The clip starts lying where the dive ends: hang it from the simulated chest at rest.
      sampleTrack('chest', clip, 0, this.tmp);
      const x = restingX(k) + turfSlide(this.markers, k) - this.tmp.x;
      beats.push({ clip, at, from: 0, rate, origin: vec(x, 0, 0), yaw: 0, face: saved ? 'effort' : 'sad', fade: 0.22 });
      const stop = scored ? marker(this.markers, clip, 'kneel') : end;
      sampleTrack('root', clip, stop, this.tmp);
      origin = vec(x + this.tmp.x, 0, 0);
      at += stop / rate - (scored ? 0.12 : 0);
    }
    const heat = brief.importance + (brief.decisive ? 0.5 : 0);
    if (scored) beats.push({ clip: 'gk_frustrated', at, from: down ? 0.12 : 0, rate: heat > 0.6 ? 1 : 0.9, origin, yaw: 0, face: 'sad', fade: 0.24 });
    else if (saved || heat > 0.45) beats.push({ clip: 'gk_celebrate', at, from: 0, rate: 1, origin, yaw: 0, face: 'joy', fade: down ? 0.08 : 0.2 });
  }

  /** Evaluate a performance at time `t`; null before its first beat. */
  private play(p: Performance, t: number): AnimReaction | null {
    let i = -1;
    while (i + 1 < p.beats.length && t >= p.beats[i + 1]!.at) i++;
    const beat = p.beats[i];
    if (!beat) return null;
    const last = p.beats[i - 1];
    const enter = beat.fade > 0 ? ease(0, beat.fade, t - beat.at) : 1;
    const o = p.out;
    o.clip = beat.clip;
    o.t = this.clipTime(beat, t);
    o.origin = beat.origin;
    o.yaw = beat.yaw;
    o.face = beat.face;
    o.faceWeight = last && last.face !== beat.face ? enter : 1;
    o.blend = last ? 1 : enter;
    o.mixIn = last ? sat(enter) : 1;
    o.prev = null;
    if (last && enter < 1) {
      p.prev.clip = last.clip;
      p.prev.t = this.clipTime(last, t);
      p.prev.origin = last.origin;
      p.prev.yaw = last.yaw;
      o.prev = p.prev;
    }
    return o;
  }

  private clipTime(b: Beat, t: number): number {
    const end = marker(this.markers, b.clip, 'duration');
    const at = b.from + (t - b.at) * b.rate;
    return at <= end ? at : end - (HOLD_DEPTH / 2) * (1 - Math.cos(((at - end) / HOLD_PERIOD) * Math.PI * 2));
  }
}

function performance(): Performance {
  const prev = { clip: 'k_idle' as ClipName, t: 0, origin: vec(), yaw: 0 };
  return { beats: [], prev, out: { clip: 'k_idle', t: 0, origin: vec(), yaw: 0, blend: 1, prev: null, mixIn: 1, face: 'neutral', faceWeight: 1 } };
}
