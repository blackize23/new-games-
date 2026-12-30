import type { KickSetup, MatchStage, Side, Vec3 } from '../core/contracts';
import { TRACK_NAMES, type CueName, type TrackName } from './library';

/** The five faders of the game. `loops` are the layers of the stands: they duck, the eruptions on `crowd` do not. */
export type BusName = 'music' | 'crowd' | 'loops' | 'sfx' | 'ui';

/** How a cue is played. */
export interface CueSpec {
  bus: BusName;
  /** Decibels over the recorded level. */
  db: number;
  /** Most copies at once; the oldest one makes room. */
  voices: number;
  /** Random pitch, ± share of the playback rate. */
  vary: number;
  /** Shortest time between two of them, seconds. */
  gap: number;
}

const cue = (bus: BusName, db: number, voices = 2, vary = 0, gap = 0): CueSpec => ({ bus, db, voices, vary, gap });

/** Mixing desk: every short sound of the game. */
export const CUE_SPECS: Record<CueName, CueSpec> = {
  ui_hover: cue('ui', 0, 3, 0.01, 0.035), ui_click: cue('ui', 1, 3, 0.02, 0.03), ui_confirm: cue('ui', 0, 2), ui_back: cue('ui', 1, 2),
  ui_deny: cue('ui', -3, 1, 0, 0.12), ui_whoosh: cue('ui', -4, 2, 0.06, 0.1), sting_studio: cue('music', 0, 1), sting_logo: cue('music', 1, 1),
  strike_soft: cue('sfx', -1, 2, 0.03), strike_placed: cue('sfx', -1, 2, 0.03), strike_power: cue('sfx', -0.5, 2, 0.03), strike_chip: cue('sfx', -1, 2, 0.03),
  perfect: cue('sfx', -7, 1), net: cue('sfx', -1, 2, 0.05, 0.12), post: cue('sfx', -1, 2, 0.015, 0.05), bar: cue('sfx', -1, 2, 0.015, 0.05),
  catch: cue('sfx', -1, 2, 0.04, 0.05), parry: cue('sfx', -1, 2, 0.05, 0.05), tip: cue('sfx', 0, 2, 0.05, 0.05), bounce: cue('sfx', -5, 3, 0.06, 0.05),
  step: cue('sfx', -4, 4, 0.08), land: cue('sfx', -4, 2, 0.05, 0.1), skid: cue('sfx', -7, 1, 0.05, 0.3), whistle_short: cue('sfx', -11, 1, 0.01, 0.2), whistle_long: cue('sfx', -9, 1),
  heart: cue('sfx', -5, 2, 0.02), breath: cue('sfx', -9, 1, 0.05), exhale: cue('sfx', -8, 1, 0.05), slam: cue('sfx', -7, 1), verdict: cue('sfx', -5, 1), replay: cue('sfx', -9, 1),
  sting_goal: cue('music', -1, 1), sting_miss: cue('music', -1, 1),
  goal: cue('crowd', 1.5, 2, 0.04), groan: cue('crowd', -1.5, 2, 0.04), ooh: cue('crowd', -3, 2, 0.05, 0.4), save: cue('crowd', 0.5, 2, 0.04),
  swell: cue('crowd', -9, 1, 0.05), gasp: cue('crowd', -12, 1, 0.04, 1), applause: cue('crowd', -5, 2, 0.04),
};

/** Decibels to gain. */
export const gainOf = (db: number): number => 10 ** (db / 20);
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
/** Smooth 0..1 ramp between two values. */
export const ramp = (from: number, to: number, x: number): number => { const k = clamp01((x - from) / (to - from)); return k * k * (3 - 2 * k); };

/** Loudness of a settings slider: half way sounds like half way. */
export const faderGain = (v: number): number => clamp01(v) ** 1.6;
/** Gain of each bus with its slider at the top. With the factory settings music sits 5 dB under its mastered level. */
export const BUS_TRIM: Record<BusName, number> = { music: 1.6, crowd: 1.2, loops: 1.2, sfx: 1.1, ui: 0.9 };

/** Where the game is, as far as sound is concerned. */
export type AudioScene = 'splash' | 'menu' | 'match' | 'results' | 'trophy';

/** Everything the continuous mix depends on. */
export interface MixState {
  scene: AudioScene;
  /** Stage of the current kick, null outside one. */
  stage: MatchStage | null;
  /** 0..1 output of the pressure system. */
  pressure: number;
  matchPoint: KickSetup['matchPoint'];
  shooter: Side;
  training: boolean;
  /** The boot has met the ball in this kick. */
  struck: boolean;
  /** Who won, once it is decided. */
  winner: Side | null;
  /** The last kick has fallen: from here on nobody waits for anything. */
  decided: boolean;
  /** The visitors have just scored: the ground has nothing to say until the next kick. */
  emptied: boolean;
  /** A tournament final: whoever wins lifts something. */
  cup: boolean;
  /** Mood of the results screen for the player: a victory unless the only human lost. */
  won: boolean;
  /** The defeat cue has ended and the menu groove may come back. */
  mourned: boolean;
  /** The trophy was lifted before these results. */
  champion: boolean;
}

/** A fresh state in the splash screen. */
export function createMixState(): MixState {
  return { scene: 'splash', stage: null, pressure: 0, matchPoint: null, shooter: 'home', training: false, struck: false, winner: null, decided: false, emptied: false, cup: false, won: true, mourned: false, champion: false };
}

/** Gain of every long piece, 0..1.5. */
export type LayerGains = Record<TrackName, number>;
/** All layers silent. */
export function createLayerGains(): LayerGains { return Object.fromEntries(TRACK_NAMES.map((n) => [n, 0])) as LayerGains; }

/** The stretch where nobody breathes: from the whistle to the contact. */
const holding = (s: MixState): boolean => s.stage === 'ready' || (s.stage === 'live' && !s.struck);

/** Target gain of every layer for a situation. Pure; writes into `out`. */
export function layerGains(s: MixState, out: LayerGains): LayerGains {
  for (const n of TRACK_NAMES) out[n] = 0;
  const p = clamp01(s.pressure);
  switch (s.scene) {
    case 'splash': return out;
    case 'menu':
      out.music_menu = 1;
      return out;
    case 'trophy':
      out.music_trophy = 1;
      out.crowd_victory = 0.75;
      return out;
    case 'results':
      if (s.champion) out.music_trophy = 0.8;
      else if (s.won) out.music_victory = 0.9;
      else { out.music_defeat = 1; out.music_menu = s.mourned ? 0.6 : 0; }
      out.crowd_base = 0.35;
      out.crowd_victory = s.won ? 0.3 : 0;
      return out;
    case 'match': break;
  }
  if (s.stage === 'trophy') {
    out.music_trophy = 1;
    out.crowd_victory = 0.75;
    return out;
  }
  if (s.training) {
    // An open practice: a handful of people and a light pulse.
    out.crowd_base = 0.28;
    out.bed_pulse = 0.45;
    return out;
  }
  if (s.stage === 'final') {
    out.crowd_base = s.winner === 'home' ? 0.6 : 0.15;
    out.crowd_victory = s.winner === 'home' ? 1.2 : 0;
    out.crowd_away = s.winner === 'away' ? 0.75 : 0;
    return out;
  }
  const hold = holding(s);
  if (s.decided || s.emptied) {
    // It is over, or the visitors have scored. Joy fills everything; sorrow leaves an empty ground where only the far corner sings.
    const joy = !s.emptied;
    out.crowd_victory = joy ? 1.1 : 0;
    out.crowd_base = joy ? 0.5 : 0.1;
    out.crowd_away = joy ? 0 : 0.3;
    out.bed_pulse = s.decided || s.stage !== 'between' ? 0 : 0.2;
    return out;
  }
  /** The kick that can end it all, from the walk to the spot until the boot lands. */
  const verdict = s.matchPoint !== null && (hold || s.stage === 'walkup');
  const calm = s.stage === 'reaction' || s.stage === 'replay' || s.stage === 'between';
  const show = s.stage === 'intro' || s.stage === 'walkup' || s.stage === 'between';
  const home = s.shooter === 'home';
  // The stands: conversation gives way to tension; songs stop when it is time to look.
  out.crowd_base = (0.75 - 0.3 * p) * (hold ? 1 - 0.45 * p : 1) * (verdict && hold ? 0.35 : 1);
  out.crowd_tension = ramp(0.18, 0.85, p) * (hold ? (verdict ? 0.4 : 0.95) : calm ? 0.4 : 0.7);
  out.crowd_home = home || s.stage === 'intro' ? (show ? 0.95 : hold ? (verdict ? 0 : 0.5 * (1 - ramp(0.3, 0.65, p))) : 0.25) : 0;
  out.crowd_away = !home && show ? 0.42 : 0;
  out.crowd_jeer = !home && (hold || s.stage === 'walkup') ? (0.4 + 0.75 * p) * (verdict && hold ? 0.25 : 1) : 0;
  // For the last kick the score stops: a held tone, the heart, and nothing to count with.
  if (verdict) { out.bed_void = hold ? 1 : 0.6; return out; }
  if (s.matchPoint !== null && s.stage === 'live') return out;
  // The score: a pulse from the first kick, drums once it matters, the endless climb when it may be the last.
  // It stays under the stands: the eruption needs somewhere to go.
  const music = calm ? 0.35 : s.stage === 'live' && s.struck ? 0.45 : 0.72;
  out.bed_pulse = (0.5 + 0.5 * ramp(0.1, 0.5, p)) * music;
  out.bed_drums = ramp(0.32, 0.72, p) * music * (s.stage === 'ready' ? 1 - 0.2 * ramp(0.55, 0.85, p) : 1);
  out.bed_riser = ramp(0.55, 0.95, p) * music * (hold ? 1.15 : 0.7);
  return out;
}

/** Open filter: nothing is taken away. */
export const OPEN_HZ = 20000;

/**
 * Focus: the world goes behind glass while the decisive kick is prepared (a little already on the way to the spot) and in the air, and comes back with the outcome.
 * Returns the cut-off of the low-pass on crowd and music.
 */
export function focusHz(s: MixState): number {
  const near = s.stage === 'walkup' ? 0.4 : s.stage === 'ready' || s.stage === 'live' ? 1 : 0;
  if (s.scene !== 'match' || s.training || near === 0) return OPEN_HZ;
  const p = clamp01(s.pressure);
  const depth = s.matchPoint ? 0.45 + 0.55 * ramp(0.35, 0.9, p) : 0.5 * ramp(0.6, 1, p);
  return OPEN_HZ * (620 / OPEN_HZ) ** (depth * near);
}

/** Heartbeat for a situation: beats per minute and gain, 0 when the heart is not heard. */
export function heartbeat(s: MixState): { bpm: number; gain: number } {
  const near = s.scene === 'match' && !s.training && (holding(s) || s.stage === 'walkup');
  const p = clamp01(s.pressure);
  return { bpm: 58 + 84 * p, gain: near ? Math.max(ramp(0.42, 0.9, p), s.matchPoint ? 0.95 : 0) * (s.stage === 'walkup' ? 0.6 : 1) : 0 };
}

/** View matrix of the camera, column-major, as three.js keeps it. */
export type ViewMatrix = ArrayLike<number>;
/** Placement of a sound for the listener. */
export interface Placement { pan: number; gain: number }

/** Listener distance up to which nothing is lost, metres. */
const NEAR = 9;

/** Pan and distance loss of a world position seen from the camera. */
export function placeAt(view: ViewMatrix, pos: Vec3, out: Placement): Placement {
  const x = view[0]! * pos.x + view[4]! * pos.y + view[8]! * pos.z + view[12]!;
  const y = view[1]! * pos.x + view[5]! * pos.y + view[9]! * pos.z + view[13]!;
  const z = view[2]! * pos.x + view[6]! * pos.y + view[10]! * pos.z + view[14]!;
  const d = Math.hypot(x, y, z);
  // A lens shows a few metres of goal: exaggerate the angle, but never leave one ear empty.
  out.pan = Math.max(-0.8, Math.min(0.8, (x / Math.max(3, d)) * 1.8));
  out.gain = 1 / (1 + 0.022 * Math.max(0, d - NEAR));
  return out;
}

/**
 * Seconds between `keeper:land`, which follows the simulated chest, and the body on screen touching the turf. High and middle dives
 * arrive together; a low one falls at the pace of its clip (0.04 s behind) and a leg save folds slower still (0.08 s).
 */
export function thudDelay(targetY: number, strength: number): number {
  if (targetY >= 0.3) return 0;
  return strength > 0.65 ? 0.04 : 0.08;
}

/** The visitors sit in the far corner. */
export const AWAY_END: Vec3 = { x: 28, y: 9, z: 78 };
