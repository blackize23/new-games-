import type { ClipName, FaceExpression, Foot, KeeperState, KickSnapshot, Vec3 } from '../core/contracts';
import { SPOT } from '../core/constants';
import { TUNING } from '../gameplay/tuning';
import { KickerAnimator, LEFT_FOOT_TURN, strikeClip } from './KickerAnimator';
import { restingX, touchdown } from './diveTiming';
import { turfSlide } from './KeeperAnimator';
import { faceAt } from './faces';
import { ease, lively, marker, mix, sat, toWorld, type AnimReaction, type MarkerTable } from './pose';
import { sampleBall, sampleTrack } from './tracks';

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
  /** The stand behind the goal supports the other club: only there does a scorer ask for silence without being told to. */
  hostile?: boolean;
  /** Height of the keeper as a multiple of the skeleton's (`CharacterLook.height`): his ball travels as far as his arms do. */
  keeperSize?: number;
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
  /** Clip time at which this timeline ends, when it is not the first one of its clip. */
  until?: number;
  /** The ball travels in the gloves. */
  ball?: boolean;
}

interface Performance { beats: Beat[]; out: Required<AnimReaction>; prev: NonNullable<AnimReaction['prev']>; ball: Vec3 }

/** Seconds from the outcome until the shooter starts to react, and until the reaction has taken over his body. */
const REACT = { delay: 0.04, fade: 0.24 } as const;

/** Seconds a fallen keeper stays down after touchdown, so impact, bounce and skid play out before he scrambles up. */
const DOWN_TIME = { saved: 0.36, beaten: 0.62 } as const;

/** A caught ball is hugged for this long, lying or standing, before he does anything with it. */
const HUG_TIME = { lying: 0.42, standing: 0.3 } as const;
/** Seconds of the clip of the ball shown to the stand that only bend his knees. */
const UPRIGHT = 0.3;
/** The clip needs this long after its fade to hold the ball without help. */
const SETTLE = 0.15;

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
  private size = 1;

  constructor(private readonly markers: MarkerTable) { this.kickClock = new KickerAnimator(markers); }

  /** Choose both performances from the final snapshot of the kick. */
  begin(s: KickSnapshot, brief: ReactionBrief): void {
    const o = s.outcome;
    this.shooter.beats.length = 0;
    this.goalie.beats.length = 0;
    this.size = brief.keeperSize ?? 1;
    if (!o) return;
    this.castShooter(s, o.scored, brief);
    this.castKeeper(s, o.scored, o.kind === 'save', brief);
  }

  /** Shooter reaction `t` seconds after `begin`. */
  kicker(t: number): AnimReaction | null { return this.play(this.shooter, t); }

  /** Goalkeeper reaction `t` seconds after `begin`. */
  keeper(t: number): AnimReaction | null { return this.play(this.goalie, t); }

  /**
   * Seconds the shooter is going to slide when his knees reach the turf between two performance times (`after` excluded), and
   * where on the ground; 0 when they do not.
   */
  slide(after: number, until: number, out: Vec3): number {
    const beat = this.shooter.beats[0];
    if (beat?.clip !== 'celebrate_kneeslide') return 0;
    const start = marker(this.markers, beat.clip, 'slideStart');
    const at = beat.at + (start - beat.from) / beat.rate;
    if (after >= at || until < at) return 0;
    toWorld(sampleTrack('root', beat.clip, start, out), beat.origin.x, beat.origin.z, beat.yaw, out);
    out.y = 0;
    return (marker(this.markers, beat.clip, 'slideEnd') - start) / beat.rate;
  }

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
      const swagger: ClipName = brief.hostile ? 'celebrate_shush' : 'celebrate_plane';
      if (heat > 0.62) act = pick < 0.6 ? 'celebrate_kneeslide' : 'celebrate_plane';
      else if (s.kicker.style === 'panenka') act = swagger;
      else if (heat > 0.35) act = pick < 0.4 ? 'celebrate_plane' : pick < 0.75 ? 'celebrate_fistpump' : swagger;
      else act = pick < 0.7 ? 'celebrate_fistpump' : swagger;
      if (brief.celebration) act = brief.celebration;
      // The plane banks away from the goal by itself: turned the other way it would end against the post.
      yaw += act === 'celebrate_fistpump' ? turn * 0.6 : act === 'celebrate_plane' ? Math.abs(turn) * 0.5 : turn;
    } else {
      const heat = brief.importance + (brief.decisive ? 0.5 : 0);
      act = heat > 0.7 ? 'react_kneel' : pick < 0.55 ? 'react_headhands' : 'react_kickground';
      face = act === 'react_kickground' ? 'angry' : 'sad';
      yaw += turn * 0.25;
    }
    // He saw it before anybody else: the body answers with the roar, not after it.
    this.shooter.beats.push({ clip: act, at: REACT.delay, from: 0, rate: 1, origin, yaw, face, fade: REACT.fade });
    if (act === 'celebrate_plane') this.landPlane(REACT.delay, origin, yaw);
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
    // A caught ball stays in the gloves. The drawn snapshot may still trail the catch; the outcome never does.
    if (saved && (k.holding || s.outcome!.touch === 'catch')) { this.castCatch(k, brief.decisive === true); return; }
    const down = k.target !== null && Math.abs(k.target.x - k.x) > TUNING.keeper.central[1] * 0.75;
    let at = saved ? 0.35 : 0.55;
    let origin = vec(k.chest.x, 0, 0);
    if (down) {
      at = Math.max(at, touchdown(k) + (saved ? DOWN_TIME.saved : DOWN_TIME.beaten));
      const side = k.target!.x >= k.x ? 'L' : 'R';
      const clip: ClipName = `gk_getup_${side}`;
      const end = this.end(clip);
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

  /** With the ball: hugs it, gets up with it, and shows it to the stand, or lifts it to the sky when it has won the match. */
  private castCatch(k: KeeperState, won: boolean): void {
    const m = this.markers, beats = this.goalie.beats, ball = true;
    let at = Math.max(HUG_TIME.standing, touchdown(k) + HUG_TIME.standing);
    let origin = vec(k.chest.x, 0, 0);
    const lying = k.target !== null && Math.abs(k.target.x - k.x) > TUNING.keeper.central[1] * 0.75;
    if (lying) {
      const clip: ClipName = `gk_getup_${k.target!.x >= k.x ? 'L' : 'R'}`;
      const from = marker(m, clip, 'rise'), until = marker(m, clip, 'riseEnd'), rate = 1.4;
      sampleTrack('chest', clip, from, this.tmp);
      const x = restingX(k) - this.tmp.x;
      at = Math.max(at, touchdown(k) + HUG_TIME.lying);
      beats.push({ clip, at, from, until, rate, origin: vec(x, 0, 0), yaw: 0, face: 'effort', fade: 0.24, ball });
      sampleTrack('root', clip, until, this.tmp);
      origin = vec(x + this.tmp.x, 0, 0);
      at += (until - from) / rate - 0.1;
    }
    const act = won ? 'win' : 'show';
    // On his feet already, he goes straight to the gesture: bending his knees first would sink him again.
    const from = marker(m, 'gk_celebrate', act) + (lying && !won ? UPRIGHT : 0);
    beats.push({ clip: 'gk_celebrate', at, from, until: marker(m, 'gk_celebrate', `${act}End`), rate: 1, origin, yaw: 0, face: 'joy', fade: lying ? (won ? 0.1 : 0.2) : 0.26, ball });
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
    faceAt(beat.clip, o.t, beat.face, o);
    if (last && last.face !== beat.face) o.faceWeight *= enter;
    o.blend = last ? 1 : enter;
    o.mixIn = last ? sat(enter) : 1;
    o.prev = null;
    this.hold(p, beat, last, enter, t);
    if (last && enter < 1) {
      p.prev.clip = last.clip;
      p.prev.t = this.clipTime(last, t);
      p.prev.origin = last.origin;
      p.prev.yaw = last.yaw;
      o.prev = p.prev;
    }
    return o;
  }

  /** The ball of a performance: where it is, and which gloves are on it. */
  private hold(p: Performance, beat: Beat, last: Beat | undefined, enter: number, t: number): void {
    const o = p.out;
    o.ball = null;
    o.hug = o.gripL = o.gripR = 0;
    if (!beat.ball) return;
    o.ball = this.ballAt(beat, o.t, p.ball);
    if (last?.ball && enter < 1) {
      const from = this.ballAt(last, this.clipTime(last, t), this.tmp), to = p.ball;
      to.x = mix(from.x, to.x, enter); to.y = mix(from.y, to.y, enter); to.z = mix(from.z, to.z, enter);
    }
    o.hug = last ? 0 : 1 - ease(beat.fade, beat.fade + SETTLE, t - beat.at);
    o.gripR = 1;
    const { show, showEnd, showFree: free } = this.markers[beat.clip];
    const showing = typeof free === 'number' && beat.from >= Number(show) && beat.from < Number(showEnd);
    o.gripL = showing ? 1 - ease(free - 0.06, free, o.t) : 1;
  }

  private ballAt(b: Beat, at: number, out: Vec3): Vec3 {
    sampleBall(b.clip, at, out);
    out.x *= this.size; out.y *= this.size; out.z *= this.size;
    return toWorld(out, b.origin.x, b.origin.z, b.yaw, out);
  }

  /** Clip time at which the first timeline of a clip ends: some carry others behind it. */
  private end(clip: ClipName): number { return marker(this.markers, clip, 'done' in this.markers[clip] ? 'done' : 'duration'); }

  private clipTime(b: Beat, t: number): number {
    const end = b.until ?? this.end(b.clip);
    return lively(b.from + (t - b.at) * b.rate, end);
  }
}

function performance(): Performance {
  const prev = { clip: 'k_idle' as ClipName, t: 0, origin: vec(), yaw: 0 };
  const out = { clip: 'k_idle' as ClipName, t: 0, origin: vec(), yaw: 0, blend: 1, prev: null, mixIn: 1, face: 'neutral' as const, faceWeight: 1, ball: null, hug: 0, gripL: 0, gripR: 0 };
  return { beats: [], prev, ball: vec(), out };
}
