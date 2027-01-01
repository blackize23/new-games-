import type { KickSetup, MatchStage, Side, Vec3 } from '../core/contracts';
import { roar } from './crowning';
import { ANTHEM, CHAMPION, TRACK_NAMES, type CueName, type TrackName } from './library';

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
  ui_deny: cue('ui', -3, 1, 0, 0.12), ui_whoosh: cue('ui', -4, 2, 0.06, 0.1), sting_studio: cue('music', 0, 1), sting_logo: cue('music', -1, 1),
  strike_soft: cue('sfx', -1, 2, 0.03), strike_placed: cue('sfx', -1, 2, 0.03), strike_power: cue('sfx', -0.5, 2, 0.03), strike_chip: cue('sfx', -1, 2, 0.03),
  perfect: cue('sfx', -7, 1), net: cue('sfx', -1, 2, 0.05, 0.12), net_corner: cue('sfx', 2, 2, 0.04, 0.12), post: cue('sfx', -1, 2, 0.015, 0.05), bar: cue('sfx', -1, 2, 0.015, 0.05),
  catch: cue('sfx', -1, 2, 0.04, 0.05), parry: cue('sfx', -1, 2, 0.05, 0.05), tip: cue('sfx', 0, 2, 0.05, 0.05), bounce: cue('sfx', -5, 3, 0.06, 0.05),
  step: cue('sfx', -4, 4, 0.08), land: cue('sfx', -4, 2, 0.05, 0.1), skid: cue('sfx', -7, 1, 0.05, 0.3), slide: cue('sfx', -3, 1, 0.04, 0.5),
  whiff: cue('sfx', -4, 1, 0.05, 0.3), board: cue('sfx', -2, 2, 0.05, 0.2), seats: cue('sfx', -5, 1, 0.05, 0.4), whistle_short: cue('sfx', -11, 1, 0.01, 0.2), whistle_long: cue('sfx', -9, 1),
  heart: cue('sfx', -5, 2, 0.02), breath: cue('sfx', -9, 1, 0.05), exhale: cue('sfx', -8, 1, 0.05), slam: cue('sfx', -7, 1), verdict: cue('sfx', -5, 1), replay: cue('sfx', -9, 1),
  sting_goal: cue('music', -1, 1), sting_miss: cue('music', -1, 1),
  goal: cue('crowd', 2.2, 2, 0.04), groan: cue('crowd', -1.5, 2, 0.04), ooh: cue('crowd', -3, 2, 0.05, 0.4), save: cue('crowd', 0.5, 2, 0.04),
  swell: cue('crowd', -9, 1, 0.05), gasp: cue('crowd', -12, 1, 0.04, 1), applause: cue('crowd', -5, 2, 0.04),
  sigh: cue('crowd', -3, 1, 0.04), relief: cue('crowd', -1, 2, 0.03), wow: cue('crowd', -2, 1, 0.03),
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
export type AudioScene = 'splash' | 'menu' | 'match' | 'results';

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
  /** The final of the cup, with a person in it. */
  cup: boolean;
  /** A quick match of one person against the machine: winning it has music of its own. */
  quick: boolean;
  /** Mood of the results screen for the player: a victory unless the only human lost. */
  won: boolean;
  /** The defeat cue has ended and the menu groove may come back. */
  mourned: boolean;
  /** The person has won the cup: from the kick that decides it until the results are left. */
  champion: boolean;
  /** Second of the song of the champions, null while it does not play. */
  song: number | null;
}

/** A fresh state in the splash screen. */
export function createMixState(): MixState {
  return { scene: 'splash', stage: null, pressure: 0, matchPoint: null, shooter: 'home', training: false, struck: false, winner: null, decided: false, emptied: false, cup: false, quick: false, won: true, mourned: false, champion: false, song: null };
}

/** Gain of every long piece, 0..1.5. */
export type LayerGains = Record<TrackName, number>;
/** All layers silent. */
export function createLayerGains(): LayerGains { return Object.fromEntries(TRACK_NAMES.map((n) => [n, 0])) as LayerGains; }

/** Gain of the anthem: over stands that are roaring, and then with the results to itself. */
const ANTHEM_GAIN = { celebration: 1.9, results: 1.3 };

/** The same for the song of the champions, which is recorded 1.4 dB louder. */
const CHAMPION_GAIN = { celebration: 1.8, results: 1.35 };

/** The player has won a quick match: from the kick that decides it until he walks out of the results. */
export const anthem = (s: Pick<MixState, 'quick' | 'decided' | 'won'>): boolean => s.quick && s.decided && s.won;

/** The stretch where nobody breathes: from the whistle to the contact. */
const holding = (s: MixState): boolean => s.stage === 'ready' || (s.stage === 'live' && !s.struck);

/**
 * What the kick weighs for the ear, 0..1: nothing in the first ones, half of it under pressure, and all of it when the kick can end the
 * shootout. The heavier the kick, the deeper the silence before it and the bigger the answer.
 */
export function weight(s: Pick<MixState, 'pressure' | 'matchPoint'>): number {
  const p = clamp01(s.pressure);
  return s.matchPoint === null ? 0.7 * ramp(0.05, 1, p) : 0.9 + 0.1 * p;
}

/** Decibels that the stands and the score lose from the whistle to the strike: for a kick without weight, and for the one that decides. */
const HUSH = { light: 3, heavy: 21 } as const;

/** Target gain of every layer for a situation. Pure; writes into `out`. */
export function layerGains(s: MixState, out: LayerGains): LayerGains {
  for (const n of TRACK_NAMES) out[n] = 0;
  const p = clamp01(s.pressure);
  if (s.champion) {
    const results = s.scene === 'results';
    out[CHAMPION] = results ? CHAMPION_GAIN.results : CHAMPION_GAIN.celebration;
    // The ground belongs to the champions, whoever it belonged to before. When the song is over, only people are left.
    out.crowd_victory = results ? (s.song === null ? 0.35 : 0.6) : roar(s.song);
    out.crowd_base = 0.5;
    return out;
  }
  const own = anthem(s);
  if (own) out[ANTHEM] = s.scene === 'results' ? ANTHEM_GAIN.results : ANTHEM_GAIN.celebration;
  switch (s.scene) {
    case 'splash': return out;
    case 'menu':
      out.music_menu = 1;
      return out;
    case 'results':
      if (own) { out.crowd_base = 0.5; out.crowd_victory = 0.6; return out; }
      else if (s.won) out.music_victory = 0.9;
      else { out.music_defeat = 1; out.music_menu = s.mourned ? 0.6 : 0; }
      out.crowd_base = 0.35;
      out.crowd_victory = s.won ? 0.3 : 0;
      return out;
    case 'match': break;
  }
  if (s.training) {
    // An open practice: a handful of people and a light pulse.
    out.crowd_base = 0.28;
    out.bed_pulse = 0.45;
    out.air_wind = 0.3;
    return out;
  }
  if (s.stage === 'final') {
    out.crowd_base = s.winner === 'home' ? 0.6 : 0.15;
    out.crowd_victory = s.winner === 'home' ? (own ? 1.4 : 1.2) : 0;
    out.crowd_away = s.winner === 'away' ? 0.75 : 0;
    out.air_wind = s.winner === 'away' ? 0.6 : 0;
    return out;
  }
  const hold = holding(s);
  if (s.decided || s.emptied) {
    // It is over, or the visitors have scored. Joy fills everything; sorrow leaves an empty ground where only the far corner sings.
    const joy = !s.emptied;
    out.crowd_victory = joy ? (own ? 1.3 : 1.1) : 0;
    out.crowd_base = joy ? 0.5 : 0.1;
    out.crowd_away = joy ? 0 : 0.3;
    out.bed_pulse = s.decided || s.stage !== 'between' ? 0 : 0.2;
    out.air_wind = joy ? 0 : 0.6;
    return out;
  }
  const last = s.matchPoint !== null;
  const calm = s.stage === 'reaction' || s.stage === 'replay' || s.stage === 'between';
  const show = s.stage === 'intro' || s.stage === 'walkup' || s.stage === 'between';
  const home = s.shooter === 'home';
  const w = weight(s);
  /** Everything people do loses this much while they look at the boot. */
  const hush = hold ? gainOf(-(HUSH.light + (HUSH.heavy - HUSH.light) * w)) : 1;
  // The stands: conversation gives way to tension; songs stop when it is time to look.
  out.crowd_base = (0.75 - (last ? 0.1 : 0.3) * p) * hush;
  out.crowd_tension = ramp(0.18, 0.85, p) * (calm ? 0.4 : last ? 1 : 0.7) * hush;
  out.crowd_home = home || s.stage === 'intro' ? (show ? 0.95 : hold ? 0.5 * (1 - ramp(0.3, 0.65, p)) : 0.25) * hush : 0;
  out.crowd_away = !home && show ? 0.42 : 0;
  out.crowd_jeer = !home && (hold || s.stage === 'walkup') ? (0.4 + 0.75 * p) * hush : 0;
  // The air was always there; it is heard when the people leave it room.
  out.air_wind = hold || (last && s.stage === 'live') ? 0.3 + 0.15 * w : 0.25;
  // For the last kick the score stops: air, a flag, the grass, and nothing to count with.
  if (last && (hold || s.stage === 'walkup' || s.stage === 'live')) return out;
  // The score: a pulse from the first kick, drums once it matters, the endless climb when it may be the last. It leaves with the people
  // when the whistle goes, and it stays under them: the eruption needs somewhere to go.
  const music = (calm ? 0.35 : s.stage === 'live' && s.struck ? 0.45 : 0.72) * hush;
  out.bed_pulse = (0.5 + 0.5 * ramp(0.1, 0.5, p)) * music;
  out.bed_drums = ramp(0.32, 0.72, p) * music;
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
  const near = s.stage === 'walkup' ? 0.2 : s.stage === 'ready' || s.stage === 'live' ? 1 : 0;
  if (s.scene !== 'match' || s.training || near === 0) return OPEN_HZ;
  const p = clamp01(s.pressure);
  const depth = s.matchPoint ? 0.45 + 0.55 * ramp(0.35, 0.9, p) : 0.5 * ramp(0.6, 1, p);
  return OPEN_HZ * (620 / OPEN_HZ) ** (depth * near);
}

/** Heartbeat for a situation: beats per minute and gain, 0 when the heart is not heard. It is felt under the silence, it never leads. */
export function heartbeat(s: MixState): { bpm: number; gain: number } {
  const near = s.scene === 'match' && !s.training && (holding(s) || s.stage === 'walkup');
  const p = clamp01(s.pressure);
  return { bpm: 58 + 64 * p, gain: near ? Math.max(0.18 * ramp(0.42, 0.9, p), s.matchPoint ? 0.16 : 0) * (s.stage === 'walkup' ? 0.5 : 1) : 0 };
}

/** The lens as three.js keeps it: view and projection matrices of the camera, column-major. */
export interface Ear { readonly view: ArrayLike<number>; readonly lens: ArrayLike<number> }
/** Placement of a sound for the listener. */
export interface Placement { pan: number; gain: number }

/** Zoom of a lens that sees like an eye does, 45° across the short side of the picture. */
const EYE = 1 / Math.tan(Math.PI / 8);
/** Metres up to which nothing is lost, and what every metre beyond takes. */
const NEAR = 5;
const LOSS = 0.03;
/** Pan at the edge of the picture. */
const EDGE = 0.75;

/**
 * Pan and distance loss of a world position. The ear stands where the picture seems to be taken from, not where the camera is: a long lens
 * 20 m behind the net shows the goalkeeper as close as an eye would see him from 6 m, and that is how near his gloves have to sound.
 */
export function placeAt({ view, lens }: Ear, pos: Vec3, out: Placement): Placement {
  const x = view[0]! * pos.x + view[4]! * pos.y + view[8]! * pos.z + view[12]!;
  const y = view[1]! * pos.x + view[5]! * pos.y + view[9]! * pos.z + view[13]!;
  const z = view[2]! * pos.x + view[6]! * pos.y + view[10]! * pos.z + view[14]!;
  const seen = Math.hypot(x, y, z) * (EYE / Math.max(lens[0]!, lens[5]!));
  // What is on the left of the picture is on the left; behind the camera only the side counts. One ear is never left empty.
  out.pan = Math.max(-0.8, Math.min(0.8, z < 0 ? ((x * lens[0]!) / -z) * EDGE : Math.sign(x) * EDGE));
  out.gain = 1 / (1 + LOSS * Math.max(0, seen - NEAR));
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
