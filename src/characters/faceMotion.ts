/**
 * What the face of a footballer does on its own: blinks, breathing lips, small brow raises and a trace of his temper, laid over the
 * expression of the clip. Pure numbers from the time and the seed of the actor: no randomness, no allocations, no three.js.
 */
import type { CharacterPose, ClipName } from '../core/contracts';
import { EXPRESSIONS, type ExpressionKey } from './assets';

const FACE = {
  /** Breaths of a calm and of a nervous player, radians per second. */
  breathe: 1.55, breatheFast: 3.25,
  /** Seconds. A blink starts somewhere in the middle of every slot, so two are never closer than 2.6 s nor further than 4.8 s. */
  blinkEvery: 3.7, blinkLength: 0.14, swallowEvery: 5.3, swallowLength: 0.55,
  /** Seconds between two raises of the brows, how long one lasts and how high it goes. */
  browEvery: 6.7, browLength: 1.15, browRaise: 0.5,
  /** Strength of the trace of smile or of frown a temper leaves, and its slow swing in radians per second. */
  temper: 0.42, temperSwing: 0.43,
  /** How far the lips part with the lungs full: at rest and out of breath. */
  breathCalm: 0.22, breathSpent: 0.95,
  /** Seconds to get out of breath, and to get it back. */
  tire: 1.1, recover: 6,
  /** Time constant of the cross-fade between two expressions, seconds: nineteen parts of twenty are over after three of them. */
  fade: 0.065,
  /** A longer step of the clock is a cut: the face starts afresh. */
  cut: 0.5,
  /** Ceiling for the sum of all weights but the blink. */
  cap: 1.15,
} as const;

/** How much of itself a player shows at rest, by head preset: 1 smiles easily, -1 frowns easily. */
const TEMPER: readonly number[] = [0.3, 0.7, 0.5, 0.9, -0.5, 0.95, 0.4, -0.8];

/** Share of the way down the lids that an expression has already taken: a blink on top of it only needs the rest. */
const LIDS: Readonly<Record<ExpressionKey, number>> = { focus: 0.17, effort: 0.45, joy: 0.22, shock: 0.85, sad: 0.17, angry: 0.17, smile: 0.2, frustrated: 0.28, brows: 0, breath: 0, blink: 0 };
/** Room an expression leaves for the layers on top of it. */
const ROOM: Readonly<Record<ExpressionKey, number>> = { focus: 0.75, effort: 0, joy: 0, shock: 0, sad: 0.35, angry: 0, smile: 0.6, frustrated: 0.3, brows: 1, breath: 1, blink: 1 };
const LID = Float64Array.from(EXPRESSIONS, (e) => LIDS[e]), FILL = Float64Array.from(EXPRESSIONS, (e) => 1 - ROOM[e]);

/** Clips that leave a player out of breath. */
const TIRING: ReadonlySet<ClipName> = new Set<ClipName>([
  'k_run_R', 'k_run_L', 'k_strike_power_R', 'k_strike_power_L', 'gk_dive_high_L', 'gk_dive_high_R', 'gk_dive_mid_L', 'gk_dive_mid_R', 'gk_dive_low_L', 'gk_dive_low_R',
  'gk_jump_center', 'gk_block_center', 'gk_celebrate', 'celebrate_kneeslide', 'celebrate_fistpump', 'celebrate_plane', 'party_run', 'party_run_up', 'party_jump', 'party_burst',
]);

const at = (e: ExpressionKey): number => EXPRESSIONS.indexOf(e);
const FOCUS = at('focus'), SAD = at('sad'), SMILE = at('smile'), FRUSTRATED = at('frustrated'), BROWS = at('brows'), BREATH = at('breath'), BLINK = at('blink');

/** Deterministic hash → 0..1. */
export function hash(n: number): number { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }

/** 0..1 of a one-off event that happens once per slot of `every` seconds and lasts `length`; `seed` desynchronises actors. */
function eventAt(time: number, seed: number, every: number, length: number): number {
  const k = Math.floor(time / every);
  return (time - (k + 0.35 + 0.3 * hash(k + seed * 17)) * every) / length;
}

/** How far the lids are closed. Nerves never change it: the eyes are what the camera shows in the moments that matter. */
export function blinkAt(time: number, seed: number): number {
  const t = eventAt(time, seed, FACE.blinkEvery, FACE.blinkLength);
  // Quick to close, shut for an instant, slower to open.
  return t <= 0 || t >= 1 ? 0 : t < 0.34 ? t / 0.34 : t < 0.42 ? 1 : (1 - t) / 0.58;
}

/** Strength of a swallow, 0..1..0. */
export function swallowAt(time: number, seed: number): number {
  const t = eventAt(time, seed + 5, FACE.swallowEvery, FACE.swallowLength);
  return t <= 0 || t >= 1 ? 0 : Math.sin(t * Math.PI) ** 2;
}

/** Air in the lungs, -1 empty to 1 full: chest, shoulders and lips follow the same one. */
export function breathAt(time: number, seed: number, nerves: number): number {
  // Two steady rhythms blended: a rate that followed the nerves would make the phase jump whenever they change.
  const calm = Math.sin(time * FACE.breathe + seed);
  return calm + (Math.sin(time * FACE.breatheFast + seed) - calm) * nerves;
}

/** Height of the brows in a raise that comes now and then: up quickly, held for a moment, slowly down. */
function browsAt(time: number, seed: number): number {
  const t = eventAt(time, seed + 9, FACE.browEvery, FACE.browLength);
  if (t <= 0 || t >= 1) return 0;
  const s = t < 0.22 ? t / 0.22 : t < 0.5 ? 1 : (1 - t) / 0.5;
  // Not every raise is as high as the last one.
  return s * s * (3 - 2 * s) * (0.55 + 0.45 * hash(Math.floor(time / FACE.browEvery) * 3.1 + seed));
}

/** The living face of one actor. `weights` follows the order of `EXPRESSIONS` and is always the same buffer. */
export class FaceMotion {
  readonly weights = new Float32Array(EXPRESSIONS.length);
  /** The expression of the clip as it fades, without the layers. */
  private readonly shown = new Float32Array(EXPRESSIONS.length);
  private readonly goal = new Float32Array(EXPRESSIONS.length);
  /** How much he smiles (positive) or frowns (negative) at rest, his clock at the last frame, and how spent he is. */
  private readonly state = new Float64Array([0, NaN, 0]);

  constructor(private readonly seed: number, face = 0) { this.wear(face); }

  /** Another head, another temper; the next frame starts from a clean face. */
  wear(face: number): void {
    const own = (TEMPER[Math.round(face)] ?? 0) + (hash(this.seed * 3.3 + 1) - 0.5) * 0.4;
    this.state[0] = Math.min(Math.max(own, -1), 1);
    this.state[1] = NaN;
  }

  /** Writes `weights` for this pose at this time. */
  update(pose: CharacterPose, time: number): void {
    const { weights: w, shown, goal, state, seed } = this, nerves = pose.nerves;
    const dt = time - state[1]!, fresh = !(dt >= 0 && dt < FACE.cut);
    state[1] = time;
    goal.fill(0);
    if (pose.face !== 'neutral') goal[EXPRESSIONS.indexOf(pose.face)] = Math.min(Math.max(pose.faceWeight, 0), 1);
    // Nerves show on a face that shows nothing else: a tight brow, worry that comes and goes, lips pressed in a swallow.
    if (pose.face === 'neutral' || pose.face === 'focus') {
      const worry = Math.max(Math.sin(time * 0.9 + seed * 3), 0);
      goal[FOCUS] = Math.max(goal[FOCUS]!, nerves * (0.35 + 0.4 * swallowAt(time, seed)) * (1 - 0.6 * worry));
      goal[SAD] = nerves * 0.45 * worry;
    }

    let tiring = 0;
    for (let i = 0; i < pose.layers.length; i++) if (TIRING.has(pose.layers[i]!.clip)) tiring += pose.layers[i]!.weight;
    tiring = Math.min(tiring, 1);
    state[2] = fresh ? tiring : state[2]! + (tiring - state[2]!) * (1 - Math.exp(-dt / (tiring > state[2]! ? FACE.tire : FACE.recover)));

    const step = fresh ? 1 : 1 - Math.exp(-dt / FACE.fade);
    let sum = 0, filled = 0, lids = 0;
    for (let i = 0; i < w.length; i++) {
      const s = shown[i]! + (goal[i]! - shown[i]!) * step;
      shown[i] = w[i] = s;
      sum += s; filled += s * FILL[i]!; lids += s * LID[i]!;
    }

    // Two expressions that cross, or worry on top of a tight brow, never add up to more than a face can take.
    if (sum > FACE.cap) { const k = FACE.cap / sum; for (let i = 0; i < w.length; i++) w[i]! *= k; sum = FACE.cap; }

    // The layers share what the expression leaves free.
    const room = Math.max(1 - filled, 0), quiet = room * (1 - 0.8 * nerves);
    const trace = state[0]! * FACE.temper * (0.6 + 0.4 * Math.sin(time * FACE.temperSwing + seed * 5)) * quiet;
    // Nobody frowns through a smile, and neither goes past its own full shape.
    const smile = Math.max(trace, 0) * (1 - w[SMILE]!), frown = Math.max(-trace, 0) * (1 - w[FRUSTRATED]!) * (1 - w[SMILE]!), brows = browsAt(time, seed) * FACE.browRaise * quiet;
    const spent = Math.max(state[2]!, nerves * 0.5);
    const breath = (0.5 + 0.5 * breathAt(time, seed, nerves)) * (FACE.breathCalm + (FACE.breathSpent - FACE.breathCalm) * spent) * room;
    const wanted = smile + frown + brows + breath, free = Math.max(FACE.cap - sum, 0), k = wanted > free ? free / wanted : 1;
    w[SMILE]! += smile * k; w[FRUSTRATED]! += frown * k; w[BROWS]! += brows * k; w[BREATH]! += breath * k;
    w[BLINK] = blinkAt(time, seed) * (1 - Math.min(lids + (smile * LIDS.smile + frown * LIDS.frustrated) * k, 0.85));
  }
}
