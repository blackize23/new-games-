/**
 * Contracts between the engine and every three.js-facing department.
 * OWNER: main agent. Each department exports the named factory from its index.ts.
 */
import type * as THREE from 'three';
import type { CeremonyScene } from '../ceremony/score';
import type {
  CharacterLook, CharacterPose, ClipMarkers, ClipName, KickSnapshot, KickSetup, MatchSetup,
  QualitySettings, ScoreState, Side, Vec3,
} from '../core/contracts';

/** Per-frame data handed to every system. `dt` already includes slow motion. */
export interface FrameContext {
  dt: number;
  realDt: number;
  /** Presentation clock in seconds (scaled). */
  time: number;
  snapshot: KickSnapshot | null;
  camera: THREE.PerspectiveCamera;
  /** THE PRESSURE SYSTEM output, 0..1, already smoothed. */
  pressure: number;
  /** Second of the champions' song (src/ceremony/score.ts) from the replay of the deciding kick of a won final on; null or absent the rest of the time. */
  ceremony?: number | null;
}

export interface GameSystem {
  update(frame: FrameContext): void;
  dispose(): void;
}

/** src/characters/index.ts → `loadCharacterFactory(baseUrl): Promise<CharacterLibrary>` */
export interface CharacterFactory {
  create(look: CharacterLook, quality: QualitySettings): CharacterActor;
  readonly markers: Record<ClipName, ClipMarkers>;
  dispose(): void;
}
/** What loading the footballers gives: the factory, and the way to the detailed model. */
export interface CharacterLibrary extends CharacterFactory {
  /** Brings the detailed model, which only the high tier draws. Settles also when it cannot be had; `refined` is true from then on. */
  refine(): Promise<void>;
  readonly refined: boolean;
}
export interface CharacterActor {
  readonly object: THREE.Object3D;
  /** Applies a stateless pose (clips + IK + face). Safe to call with any time order. */
  applyPose(pose: CharacterPose, time: number): void;
  setLook(look: CharacterLook): void;
  /** Detailed model for whoever is the centre of the picture, if the tier allows it. Actors start with the light one. */
  setFine(fine: boolean): void;
  /** World positions of tracked points after the last applyPose. */
  getPoint(name: 'head' | 'handMid' | 'handL' | 'handR' | 'footL' | 'footR' | 'chest', out: THREE.Vector3): THREE.Vector3;
  setVisible(v: boolean): void;
  dispose(): void;
}

/** One spectator seat produced by the stadium and consumed by the crowd. */
export interface SeatLayout {
  /** xyz + yaw per seat. */
  data: Float32Array;
  /** 0 = home end, 1 = away end, 2 = neutral, per seat. */
  sector: Uint8Array;
  count: number;
}

export interface ScoreboardData {
  setup: MatchSetup | null;
  score: ScoreState | null;
  kick: KickSetup | null;
  /** Transient headline such as GOAL / GOL. */
  headline: string | null;
  /** Club whose colour the headline wears. Default: the one that kicks. */
  headlineSide?: Side | null;
  /** Language of the words on the screens. Default `es`. */
  lang?: 'es' | 'en';
}

/** src/stadium/index.ts → `createStadium(id, quality, bus): StadiumView` */
export interface StadiumView extends GameSystem {
  readonly object: THREE.Object3D;
  readonly seats: SeatLayout;
  /** Lamp positions (world) used by the light rig for beams and flares. */
  readonly floodlights: THREE.Vector3[];
  setScoreboard(data: ScoreboardData): void;
  /** 0..1 power-on progress of floodlights and LED boards (menu intro). `dark` puts out the house lights too. */
  setPower(level: number, dark?: boolean): void;
}

/** src/stadium/net.ts → `createNetView(quality): NetView`. Cloth solver lives in src/physics/NetSim.ts */
export interface NetView extends GameSystem {
  readonly object: THREE.Object3D;
  /** Reset cloth to rest (before a new kick or a replay). */
  reset(): void;
}

/** src/crowd/index.ts → `createCrowd(seats, quality, bus): CrowdView` */
export interface CrowdView extends GameSystem {
  readonly object: THREE.Object3D;
  setTeams(home: { primary: string; secondary: string }, away: { primary: string; secondary: string }): void;
}

/** src/lighting/index.ts → `createLightRig(stadium, quality): LightRig` */
export interface LightRig extends GameSystem {
  readonly object: THREE.Object3D;
  /** Environment map + fog + background for the active stadium. */
  apply(scene: THREE.Scene, renderer: THREE.WebGLRenderer): void;
  /** `cut`: the picture changes in this frame, and the light with it. `side`: +1 for a right-footed kicker, whose face is filmed from his left. */
  setMood(mood: 'menu' | 'match' | 'decisive' | 'face' | 'goal' | 'trophy', cut?: boolean, side?: 1 | -1): void;
  setPower(level: number): void;
  /**
   * The ground takes an HDR picture of itself in all directions, and from then on that picture is the light and the reflections of every
   * material. `only` = what belongs to the ground; the rest of the scene is not in it. Every call does a seventh of the work and the last one returns
   * true. Start again when the colours of the stands change.
   */
  capture?(scene: THREE.Scene, renderer: THREE.WebGLRenderer, only: THREE.Object3D): boolean;
}

/** Screen-space look, animated by camera/effects/pressure. */
export interface PostParams {
  exposure: number;
  saturation: number;
  contrast: number;
  vignette: number;
  bloom: number;
  /** Radial blur strength, centred at `focus`. */
  radialBlur: number;
  focusX: number; focusY: number;
  dofAmount: number; dofDistance: number; dofRange: number;
  grain: number;
  /** Extra tint towards cold/dark used by the pressure system. */
  tension: number;
  /** Share of the time between two pictures that the shutter stays open, 0 = no motion blur. */
  shutter: number;
}
/** src/shaders/post/index.ts → `createPostPipeline(renderer, quality): PostPipeline` */
export interface PostPipeline {
  readonly params: PostParams;
  /** Size of the finished picture and, when it is another one, of the scene it is made from. */
  setSize(width: number, height: number, sceneWidth?: number, sceneHeight?: number): void;
  setQuality(q: QualitySettings): void;
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, dt: number): void;
  dispose(): void;
}

export type ShotName =
  | 'menuOrbit' | 'splash' | 'stadiumIntro' | 'faceoff' | 'walkup'
  | 'kickerView' | 'keeperView' | 'versusView'
  | 'ballFollow' | 'goalReaction' | 'saveReaction' | 'missReaction'
  | 'replayBehindNet' | 'replaySide' | 'replayLow' | 'replayKeeper'
  | 'portrait' | 'poster' | 'portraitHead' | 'portraitFeet' | 'trophy' | 'training'
  /** One for each picture of the ceremony of the champions; the first one is the replay. */
  | `ceremony:${Exclude<CeremonyScene, 'impact'>}`;

/** src/camera/index.ts → `createCameraDirector(camera, bus, getSettings): CameraDirector` */
export interface CameraDirector extends GameSystem {
  /** Cut or blend to a named shot. `blend` in seconds, 0 = hard cut. `subject` is a live object: read it every frame. */
  shot(name: ShotName, opts?: { blend?: number; duration?: number; subject?: Vec3; side?: 1 | -1 }): void;
  /** Trauma-based shake 0..1 (scaled by settings). */
  shake(trauma: number): void;
  /** Momentary FOV punch in degrees. */
  punch(deg: number): void;
  setAspect(aspect: number): void;
  readonly current: ShotName;
  /** Depth of field wanted by the current shot, null when everything must be sharp. */
  readonly dof?: { amount: number; distance: number; range: number } | null;
  /** Forced perspective of this picture: how much larger than life the shooter and the ball on the spot are drawn. */
  readonly stature?: number;
}

/** src/effects/index.ts → `createEffects(bus, quality, getSettings): EffectsView` */
export interface EffectsView extends GameSystem {
  readonly object: THREE.Object3D;
  confetti(primary: string, secondary: string, amount: number): void;
  reset(): void;
}

/** src/audio/index.ts → `createAudio(bus, getSettings): AudioEngine` */
export interface AudioEngine extends GameSystem {
  /** Must be called from a user gesture. */
  unlock(): Promise<void>;
  setScene(scene: 'splash' | 'menu' | 'match' | 'results'): void;
  setPressure(value: number): void;
  setPaused(paused: boolean): void;
  /** Second of the champions' song that is being heard, null while it does not sound. The ceremony follows it. */
  readonly songTime?: number | null;
}

/** Global time control (slow motion / hit-stop). Implemented by src/core/TimeDirector.ts */
export interface TimeDirectorApi {
  readonly scale: number;
  /** Ease to `scale` in `inTime`, hold, then ease back to 1 in `outTime` (real seconds). */
  slowmo(scale: number, hold: number, inTime?: number, outTime?: number): void;
  /** Freeze for a few real milliseconds. */
  hitStop(ms: number): void;
  reset(): void;
}
