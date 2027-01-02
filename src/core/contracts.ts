/**
 * 11 METERS — shared contracts between departments.
 *
 * OWNER: main agent (integration). Departments may import from here but must not
 * edit it; request a change instead. Everything here is engine-agnostic (no
 * three.js import) so the simulation stays unit-testable in Node.
 *
 * WORLD SPACE: metres, Y up. Goal line is z = 0, goal centre is the origin.
 * Penalty spot is (0, 0, 11). The pitch extends towards +Z, the net towards -Z.
 * The kicker shoots towards -Z, so +X is screen-right for the kicker's camera
 * and the keeper's own LEFT hand side.
 */

import type { CeremonyScene } from '../ceremony/score';

export interface Vec2 { x: number; y: number }
export interface Vec3 { x: number; y: number; z: number }
export interface Quat { x: number; y: number; z: number; w: number }

export type Side = 'home' | 'away';
export type Foot = 'L' | 'R';
export type Difficulty = 'rookie' | 'pro' | 'legend';

// ───────────────────────────── Shot & kick simulation ─────────────────────────────

/** Named flavours of a shot, derived from what the shooter did (never picked in a menu). */
export type ShotStyle = 'placed' | 'power' | 'low' | 'high' | 'panenka';
/** Quality of the second interaction (release timing). */
export type TimingQuality = 'soft' | 'good' | 'perfect' | 'overhit';

/** What a shooter (human or AI) committed to. Aim is on the goal plane in metres. */
export interface ShotIntent {
  /** Aim when the run-up started: what the body language gives away. */
  initialAim: Vec2;
  /** Aim when the button was released: where the ball should really go. */
  finalAim: Vec2;
  /** Meter value at release, 0..1.15. See tuning.meter. */
  charge: number;
  feinted: boolean;
  panenka: boolean;
  foot: Foot;
  /** 0..100 shooter attributes. */
  skill: ShooterSkill;
}
export interface ShooterSkill { power: number; accuracy: number; curve: number; composure: number }
export interface KeeperSkill { reflexes: number; reach: number; reading: number; composure: number }

export interface ShotSolution {
  velocity: Vec3;
  /** Angular velocity in rad/s, world axes. Drives Magnus force and visual spin. */
  spin: Vec3;
  /** Where the ball crosses the goal plane when nothing touches it. */
  target: Vec2;
  timing: TimingQuality;
  style: ShotStyle;
  /** 0..1, for effects/audio/camera intensity. */
  power01: number;
  /** Seconds to reach the goal plane. */
  flightTime: number;
}

export type KickPhase = 'ready' | 'runup' | 'strike' | 'flight' | 'settled';
export type KickOutcomeKind = 'goal' | 'save' | 'post' | 'wide' | 'over';
export type TouchKind = 'catch' | 'parry' | 'fingertip' | 'body' | 'feet';
export type GoalPart = 'postL' | 'postR' | 'bar';

export interface KickOutcome {
  kind: KickOutcomeKind;
  /** Convenience flag: kind === 'goal'. */
  scored: boolean;
  /** Goal-plane crossing point (or closest point) in metres. */
  at: Vec2;
  /** True for shots into the top corners ("escuadra"). */
  topCorner: boolean;
  /** Woodwork hit at any moment of the kick. */
  hitPost: boolean;
  touch: TouchKind | null;
  style: ShotStyle;
  timing: TimingQuality;
  /** km/h at strike, for the HUD speed gun. */
  speedKmh: number;
}

export type KickerPhase = 'idle' | 'runup' | 'stutter' | 'strike' | 'follow';
export interface KickerState {
  phase: KickerPhase;
  /** Seconds since the phase began. */
  t: number;
  /** 0..1 progress along the run-up clip (frozen while stuttering). */
  run01: number;
  /** Visible body-language aim. Lags and is noisy; the keeper may read this. */
  tell: Vec2;
  style: ShotStyle | null;
  foot: Foot;
}

export type KeeperPhase = 'set' | 'load' | 'dive' | 'land' | 'down';
export interface KeeperState {
  phase: KeeperPhase;
  /** Seconds since the phase began. */
  t: number;
  /** Lateral position of the feet on the goal line, metres. */
  x: number;
  /** Lateral velocity while shuffling, m/s. */
  vx: number;
  /** Dive target on the goal plane, null while set. */
  target: Vec2 | null;
  /** 0..1 extension of the dive. 1 = fully stretched. */
  extend: number;
  /** Simulated midpoint between the gloves. The visible hands must follow it. */
  hands: Vec3;
  /** Simulated chest centre. */
  chest: Vec3;
  touch: TouchKind | null;
  /** True once the ball is held. */
  holding: boolean;
}

export interface BallState {
  pos: Vec3;
  vel: Vec3;
  spin: Vec3;
  rot: Quat;
  inNet: boolean;
  held: boolean;
}

export interface MeterState {
  active: boolean;
  value: number;
  sweetMin: number;
  sweetMax: number;
  released: boolean;
}

/** Complete state of a penalty at one instant. Views are pure functions of this. */
export interface KickSnapshot {
  time: number;
  phase: KickPhase;
  kicker: KickerState;
  keeper: KeeperState;
  ball: BallState;
  meter: MeterState;
  /** The shooter's live reticle. NEVER forward this to a KeeperBrain. */
  aim: Vec2;
  outcome: KickOutcome | null;
}

/** Commands a shooter controller may issue. */
export interface ShooterCommands {
  aim(target: Vec2): void;
  startRun(): void;
  feint(): void;
  release(opts?: { panenka?: boolean }): void;
}
/** Commands a keeper controller may issue. */
export interface KeeperCommands {
  /** -1..1 shuffle along the line. */
  shuffle(axis: number): void;
  dive(target: Vec2): void;
}

/**
 * The ONLY information a keeper (AI) receives. By construction it has no access to
 * the final aim before the ball is struck.
 */
export interface KeeperObservation {
  time: number;
  phase: KickPhase;
  run01: number;
  stuttering: boolean;
  /** Body-language estimate: lagged and noisy. */
  tell: Vec2;
  /** Ball as seen; velocity is zero before the strike. */
  ballPos: Vec3;
  ballVel: Vec3;
  /** Seconds since the strike, or -1. */
  sinceStrike: number;
  self: { x: number; phase: KeeperPhase };
}

export interface ShooterBrain { update(dt: number, snap: KickSnapshot, cmd: ShooterCommands): void }
export interface KeeperBrain { update(dt: number, obs: KeeperObservation, cmd: KeeperCommands): void }

// ───────────────────────────── Match ─────────────────────────────

export type GameMode = 'quick' | 'tournament' | 'versus' | 'training';
export type KickMark = 'goal' | 'miss' | null;

export interface ScoreState {
  home: number;
  away: number;
  /** One entry per kick taken, plus nulls for pending kicks up to the visible length. */
  marks: Record<Side, KickMark[]>;
  suddenDeath: boolean;
  winner: Side | null;
}

export interface KickSetup {
  /** 0-based kick number of the match. */
  index: number;
  /** Who is shooting. */
  shooter: Side;
  /** 1-based round (pair of kicks). */
  round: number;
  /** Scoring (or missing) this kick decides the match. */
  matchPoint: 'score-wins' | 'miss-loses' | 'both' | null;
  pressure: number;
}

/** What the player's captain brings to a match besides his looks, earned in the career. Presentation only: no rule reads it. */
export interface CaptainStyle {
  /** Clip performed when the captain scores. */
  celebration: ClipName;
  /** Ball skin as `panel,print,accent` colours (`#rrggbb` each); empty for the standard ball. */
  ball: string;
  /** Key of an earned title; empty for none. */
  title: string;
}

export interface MatchSetup {
  mode: GameMode;
  home: TeamDef;
  away: TeamDef;
  /** Which sides are controlled by a human. */
  humans: Side[];
  difficulty: Difficulty;
  stadium: StadiumId;
  firstShooter: Side;
  seed: number;
  /** 0..1 importance baked in by competition round (final = 1). */
  stakes: number;
  roundLabel?: string;
  /** Style of the captain of the only human side. Absent in versus and in matches between AIs. */
  captain?: CaptainStyle;
  /** The match was left half way: what has been played stays played, and the rest is another throw of the dice. */
  resume?: MatchProgress;
}

/** What is settled of a match under way. */
export interface MatchProgress {
  /** One character per kick in order: `1` goal, `0` miss. */
  kicks: string;
  stats: MatchStats;
  /** How many times it had been resumed when this was written. */
  resumed: number;
}

/** Presentation stages around a kick, driven by the MatchFlow. */
export type MatchStage =
  | 'intro' | 'walkup' | 'ready' | 'live' | 'reaction' | 'replay' | 'between' | 'final' | 'trophy';

export interface MatchResult { setup: MatchSetup; score: ScoreState; stats: MatchStats }
export interface MatchStats {
  perfect: Record<Side, number>;
  saves: Record<Side, number>;
  topCorners: Record<Side, number>;
  bestSpeedKmh: Record<Side, number>;
}

// ───────────────────────────── Teams & looks ─────────────────────────────

export type KitPattern =
  | 'solid' | 'stripes' | 'hoops' | 'sash' | 'halves' | 'chevron' | 'pinstripe' | 'gradient' | 'bolt' | 'checker';
export interface KitSpec {
  pattern: KitPattern;
  primary: string; secondary: string; accent: string;
  shorts: string; socks: string; number: string;
}
export type HairId =
  | 'bald' | 'buzz' | 'fade' | 'crop' | 'quiff' | 'curly' | 'afro' | 'mohawk' | 'bun' | 'long' | 'braids' | 'spiky';
export type FacialHairId = 'none' | 'stubble' | 'goatee' | 'beard' | 'moustache';
export type AccessoryId = 'headband' | 'wristbands' | 'captain' | 'longsleeves' | 'nosestrip';
export type FaceExpression = 'neutral' | 'focus' | 'effort' | 'joy' | 'shock' | 'sad' | 'angry' | 'smile' | 'frustrated';

export interface CharacterLook {
  name: string;
  number: number;
  role: 'kicker' | 'keeper';
  foot: Foot;
  /** 0..7, light to dark. */
  skin: number;
  hair: HairId;
  hairColor: string;
  facialHair: FacialHairId;
  /** 0..7 head-shape preset (morph mix). */
  face: number;
  build: 'lean' | 'athletic' | 'power';
  /** Uniform scale around 1 (0.95..1.05). */
  height: number;
  kit: KitSpec;
  boots: string;
  gloves: string;
  accessories: AccessoryId[];
}

export interface TeamDef {
  id: string;
  name: string;
  /** 3 letters. */
  short: string;
  city: string;
  /** One-line personality, ES/EN. */
  motto: { es: string; en: string };
  colors: { primary: string; secondary: string; accent: string };
  kit: KitSpec;
  keeperKit: KitSpec;
  /** 1..5 display stars and the underlying attributes. */
  stars: number;
  shooter: ShooterSkill;
  keeper: KeeperSkill;
  /** AI habits: preferred zones/weights, panenka/feint frequencies 0..1. */
  tendencies: { left: number; center: number; right: number; high: number; panenka: number; feint: number; boldness: number };
  players: { kickers: CharacterLook[]; keeper: CharacterLook };
}

export type StadiumId = 'caldera' | 'harbor' | 'rooftop';

// ───────────────────────────── Presentation ─────────────────────────────

/** Animation clips baked in public/models/clips.glb. See docs/architecture/clip-spec.md. */
export type ClipName =
  | 'k_idle' | 'k_run_R' | 'k_run_L' | 'k_stutter_R' | 'k_stutter_L'
  | 'k_strike_power_R' | 'k_strike_power_L' | 'k_strike_placed_R' | 'k_strike_placed_L'
  | 'k_strike_chip_R' | 'k_strike_chip_L'
  | 'k_place_ball' | 'k_walkback'
  | 'gk_idle' | 'gk_shuffle_L' | 'gk_shuffle_R'
  | 'gk_dive_high_L' | 'gk_dive_high_R' | 'gk_dive_mid_L' | 'gk_dive_mid_R' | 'gk_dive_low_L' | 'gk_dive_low_R'
  | 'gk_jump_center' | 'gk_block_center' | 'gk_feet_L' | 'gk_feet_R'
  | 'gk_getup_L' | 'gk_getup_R' | 'gk_celebrate' | 'gk_frustrated'
  | 'celebrate_kneeslide' | 'celebrate_fistpump' | 'celebrate_plane' | 'celebrate_shush'
  | 'react_headhands' | 'react_kneel' | 'react_kickground'
  | 'trophy_lift' | 'portrait_idle'
  | 'party_run' | 'party_run_up' | 'party_walk' | 'party_jump' | 'party_fist_L' | 'party_fist_R' | 'party_clap' | 'party_burst' | 'party_rise'
  | 'party_sway' | 'party_sway_L' | 'party_sway_R'
  | 'hug_hero' | 'hug_mate' | 'hug_mate_L' | 'hug_mate_R' | 'huddle_hero' | 'huddle_mate' | 'huddle_mate_L' | 'huddle_mate_R'
  | 'cup_take' | 'cup_high' | 'cup_share' | 'cup_touch_L' | 'cup_touch_R';

export interface ClipMarkers { duration: number; loop: boolean; [marker: string]: number | boolean }

export interface PoseLayer { clip: ClipName; time: number; weight: number }

/** Stateless pose: the same input always gives the same picture (needed for replays). */
export interface CharacterPose {
  layers: PoseLayer[];
  /** World transform of the actor's origin (clip-space origin). */
  position: Vec3;
  yaw: number;
  /** Extra root displacement multiplier so dives reach the simulated target. */
  rootScale: Vec3;
  lookAt: Vec3 | null;
  lookWeight: number;
  /** World-space goal for the midpoint of the gloves. */
  hands: Vec3 | null;
  handsWeight: number;
  /** 1 = palms on the flanks of a ball centred at `hands`; 0 = arms and palms as the clip has them, only moved there. */
  handsGrip: number;
  /** Share by which both arms grow beyond their natural length, from the shoulder out: the cartoon stretch of a dive. */
  armStretch: number;
  /** Additive hip/chest twist in radians (body language). */
  hipYaw: number;
  chestYaw: number;
  /** World-space target for the kicking foot at contact. */
  footTarget: Vec3 | null;
  footWeight: number;
  face: FaceExpression;
  faceWeight: number;
  /** 0..1 visible nervousness (breathing amplitude, micro jitter). */
  nerves: number;
}

export type QualityTier = 'low' | 'medium' | 'high' | 'ultra';
export interface QualitySettings {
  tier: QualityTier;
  /** Pixels per CSS pixel at which the scene is drawn. */
  pixelRatioMax: number;
  /** Pixels per CSS pixel of the finished picture: what the temporal pass rebuilds from the jittered scene. Same as `pixelRatioMax` without it. */
  outputRatioMax: number;
  /**
   * Pixels of the scene and of the finished picture that the tier can always pay for. A small screen goes beyond the two ratios until it spends
   * them: a phone has a quarter of the surface of a laptop and is held much closer to the eye.
   */
  scenePixels: number;
  outputPixels: number;
  /** Lower bound for dynamic resolution, relative to the full size of the scene. */
  minScale: number;
  shadowMapSize: number;
  msaa: number;
  bloom: boolean;
  dof: boolean;
  /** Temporal antialiasing and upsampling, with true motion vectors of everybody who moves. */
  temporal: boolean;
  /** Samples of the ambient occlusion and contact shadow pass, 0 = none. */
  occlusion: number;
  /** Steps of the reflections on the damp grass, 0 = none. */
  reflections: number;
  /** Samples of the motion blur, 0 = none. */
  motionBlur: number;
  /** Side of the faces of the picture that every ground takes of itself to light its materials, px. */
  environmentSize: number;
  grassBlades: number;
  netDetail: 1 | 2;
  particles: number;
}

export interface Settings {
  lang: 'es' | 'en';
  quality: QualityTier | 'auto';
  dynamicResolution: boolean;
  master: number; music: number; sfx: number; crowd: number;
  cameraShake: number;
  reducedMotion: boolean;
  replays: boolean;
  aimAssist: boolean;
  foot: Foot;
}

export type ScreenId =
  | 'splash' | 'title' | 'teamselect' | 'match' | 'results' | 'tournament' | 'training'
  | 'customize' | 'settings' | 'credits';

// ───────────────────────────── Events ─────────────────────────────

/** Every cross-department signal goes through the typed bus. */
export interface GameEvents {
  'app:ready': Record<string, never>;
  'app:screen': { screen: ScreenId; from: ScreenId | null };
  'settings:change': Settings;

  'ui:hover': Record<string, never>;
  'ui:click': Record<string, never>;
  'ui:confirm': Record<string, never>;
  'ui:back': Record<string, never>;
  'ui:deny': Record<string, never>;
  'ui:whoosh': { strength: number };
  'ui:logo': Record<string, never>;
  /** The first block of the studio's monogram lands. */
  'ui:studio': Record<string, never>;
  /** The studio's monogram has left the screen, or the player has skipped it. */
  'ui:studio-end': Record<string, never>;

  'match:start': MatchSetup;
  'match:stage': { stage: MatchStage; duration: number };
  /** A picture of the ceremony of the champions begins (src/ceremony/score.ts). `at` and `duration` are seconds of its song. */
  'ceremony:scene': { scene: CeremonyScene; at: number; duration: number };
  /** Somebody has asked to leave the ceremony: asking again leaves it. */
  'ceremony:leaving': Record<string, never>;
  'match:kickSetup': KickSetup;
  'match:score': ScoreState;
  'match:suddenDeath': Record<string, never>;
  /** The shootout has a winner. Everything that must survive an early exit is saved here; the ceremony comes after. */
  'match:decided': MatchResult;
  /** The ceremony is over: time to leave the match. */
  'match:end': MatchResult;
  'pressure:change': { value: number };

  'kick:runStart': { foot: Foot };
  'kick:footstep': { pos: Vec3; strength: number };
  'kick:feint': Record<string, never>;
  'kick:release': { timing: TimingQuality; charge: number };
  'kick:strike': { solution: ShotSolution; pos: Vec3 };
  'kick:outcome': KickOutcome;
  /** The scorer drops to his knees and slides for `duration` seconds from `pos`, on the turf. Once per celebration. */
  'kicker:slide': { pos: Vec3; duration: number };

  'keeper:dive': { target: Vec2 };
  'keeper:touch': { kind: TouchKind; pos: Vec3; speed: number };
  'keeper:land': { pos: Vec3; strength: number };

  'ball:post': { part: GoalPart; pos: Vec3; speed: number };
  'ball:bounce': { pos: Vec3; speed: number };
  /** The ball fell into the water behind the goal and is gone: `pos` is on the surface. */
  'ball:splash': { pos: Vec3; speed: number };
  'ball:net': { pos: Vec3; vel: Vec3 };

  'world:whistle': { long: boolean };
}
