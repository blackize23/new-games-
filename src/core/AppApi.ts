/**
 * The whole surface the UI department builds against. Nothing in `src/ui` needs to import from the engine.
 *
 * LIFECYCLE
 *  1. `createUi(root, app)` (src/ui/index.ts) is called once, before anything is loaded, with screen `splash`.
 *  2. `app.loading` moves to 1; `app:ready` is emitted on the bus. The splash screen then calls `goto('title')`
 *     (from a user gesture whenever possible, so sound can start).
 *  3. Every screen change emits `app:screen`. The UI renders the screen named there; it never decides by itself.
 *  4. While a kick is live, pointer input must reach the canvas: the HUD is `pointer-events: none` except its buttons.
 *
 * PER-FRAME DATA: poll `app.hud` and `app.match` inside an `app.onFrame` callback. Those objects are reused every frame:
 * read them, never keep or mutate them.
 *
 * INPUT: `app.input.on('nav' | 'confirm' | 'back')` fires only while a menu (or the pause overlay) has the focus. During play
 * `pause` fires instead and the app already handles it. `ui:*` bus events are for sound: emit them on hover, click, etc.
 */
import type {
  CaptainStyle, CharacterLook, ClipName, Difficulty, GameMode, KickSetup, MatchProgress, MatchResult, MatchSetup, MatchStage, QualityTier, ScoreState, ScreenId, Settings, Side, StadiumId, TeamDef, Vec2, Vec3,
} from './contracts';
import type { EventBus } from './EventBus';
import type { MatchFlow } from '../gameplay/MatchFlow';
import type { Training } from '../gameplay/Training';
import type { InputDevice, InputEvents } from '../input/InputManager';
import type { LoadProgress } from '../engine/Assets';

// ───────────────────────────── Navigation ─────────────────────────────

/** Optional payload of each screen. */
export interface ScreenParams {
  /** `teamselect`: which mode is being set up. Default 'quick'. */
  mode?: GameMode;
  /** `training`: practice kind. Default 'shoot'. */
  training?: 'shoot' | 'save';
}

/** Payload of the results screen, also available as `app.lastResult`. */
export interface LastResult {
  result: MatchResult;
  /** Side of the human in single-player modes, null in versus or when only the AI played. */
  human: Side | null;
  /** Won by the human side (false when `human` is null). */
  won: boolean;
  /** Set when the match belonged to a tournament: what happens next. */
  tournament: 'advanced' | 'eliminated' | 'champion' | null;
  /** Things unlocked by this match. */
  unlocked: Unlockable[];
}

// ───────────────────────────── Tournament & progression ─────────────────────────────

/** One tie of the bracket. `null` teams are not known yet. */
export interface BracketTie {
  /** 0 = last 16, 1 = quarter-finals, 2 = semi-finals, 3 = final. */
  round: 0 | 1 | 2 | 3;
  /** Position from the top inside the round. The winner goes to slot floor(slot / 2) of the next round. */
  slot: number;
  home: string | null;
  away: string | null;
  /** Goals, null until played. */
  score: [number, number] | null;
  winner: string | null;
  /** The human's club plays (or may play) this tie. */
  human: boolean;
}

/** Everything the tournament hub draws. */
export interface TournamentView {
  /** Club of the human. */
  teamId: string;
  difficulty: Difficulty;
  round: 0 | 1 | 2 | 3;
  ties: readonly BracketTie[];
  /** The human's next tie, null when the run is over. */
  next: BracketTie | null;
  /** Goals of the home and away clubs in the next tie when it was left half way, or null. */
  resume: readonly [number, number] | null;
  status: 'playing' | 'eliminated' | 'champion';
}

/** A tournament in progress (implemented by `src/tournaments`). */
export interface TournamentRun {
  readonly view: TournamentView;
  /** Setup of the human's next match, from where it was left, or null when the run is over. */
  nextMatch(): MatchSetup | null;
  /** The human's match is under way: remember what is settled, so that leaving it is not a way to play it again. */
  keep(progress: MatchProgress): void;
  /** Record the human's result, simulate the other ties of the round and advance. */
  report(result: MatchResult): void;
  /** Plain JSON for the save slot. */
  serialize(): unknown;
}

/** Something the player can earn. */
export interface Unlockable {
  id: string;
  kind: 'boots' | 'gloves' | 'hair' | 'celebration' | 'ball' | 'stadium' | 'title';
  /** Colour, clip name, stadium id… depends on `kind`. */
  value: string;
  name: { es: string; en: string };
  goal: { es: string; en: string };
  /** 0..1 progress towards the goal; 1 = unlocked. */
  progress: number;
}

/** Career numbers for the results, customization and title screens. */
export interface CareerView {
  matches: number; wins: number; goals: number; saves: number; perfects: number; topCorners: number;
  titles: number; streak: number; bestStreak: number; bestSpeedKmh: number; bestTraining: number;
  unlockables: readonly Unlockable[];
}

/** Career bookkeeping (implemented by `src/tournaments`). */
export interface Progression {
  readonly view: CareerView;
  /** Record a finished match of the human; returns what it unlocked. `cup` is the level chosen for a cup this match has just won. */
  recordMatch(result: MatchResult, human: Side, cup: Difficulty | null): Unlockable[];
  recordTraining(score: number): Unlockable[];
  serialize(): unknown;
}

/** The player's own captain. The kit always comes from the club being played. */
export type CaptainLook = Omit<CharacterLook, 'kit' | 'role'> & { celebration: ClipName };
/** Everything the player keeps about the captain: looks, celebration, ball and title. */
export type CaptainProfile = CaptainLook & CaptainStyle;

/** Tournament operations for the UI. */
export interface TournamentApi {
  /** Current run, or null. Survives reloads. */
  readonly view: TournamentView | null;
  /** Begin a new run (replaces the current one) and go to the `tournament` screen. */
  start(teamId: string, difficulty: Difficulty): Promise<void>;
  /** Play the next tie. */
  playNext(): Promise<void>;
  /** Delete the current run. */
  abandon(): void;
}

// ───────────────────────────── 3D scene behind the menus ─────────────────────────────

/** Part of the hero the camera looks at. */
export type HeroFocus = 'body' | 'head' | 'feet' | 'poster';

/** What the 3D world shows while no match is on. The app picks a default per screen; the UI may override it afterwards. */
export type MenuScene =
  /** Slow promotional move around the ball on the spot. Default of title, settings, credits. */
  | 'orbit'
  /** The hero character, framed to leave room for panels. Default of teamselect, customize, results. */
  | 'hero'
  /** Wide view of the stadium. Default of tournament. */
  | 'stadium'
  /** The trophy on its plinth, with the hero beside it. */
  | 'trophy';

/** Hooks into the live 3D world for menus. */
export interface MenuWorldApi {
  scene(kind: MenuScene): void;
  /** Dress the hero. Null hides him. */
  hero(look: CharacterLook | null, clip?: ClipName): void;
  /** Where the hero stands on screen: -1 left third, 0 centre, 1 right third. */
  heroSide(side: -1 | 0 | 1): void;
  /** What the camera looks at on the hero. Leaving the screen goes back to the whole body. */
  heroFocus(part: HeroFocus): void;
  /** Spin the hero by a drag, radians. */
  turnHero(delta: number): void;
  /** Show a ball skin (`panel,print,accent`, empty = standard), also a locked one. Leaving the screen brings the captain's own back. */
  ball(skin: string): void;
  /** Swap the stadium. Resolves when it is built and visible. */
  stadium(id: StadiumId): Promise<void>;
  /** Project a world point to CSS pixels of the canvas. Returns false when it is behind the camera. */
  project(point: Vec3, out: Vec2): boolean;
  /** Over the head of a kicker who waits to run, as the picture draws him, in CSS pixels. Returns false when it is behind the camera. */
  overKicker(out: Vec2): boolean;
}

// ───────────────────────────── HUD ─────────────────────────────

/** Live values for the HUD, updated in place once per frame. Meter ring, reticle and landing marker are drawn in 3D by the engine. */
export interface HudState {
  /** Null outside a match or training. */
  stage: MatchStage | null;
  stageTime: number;
  role: 'shooter' | 'keeper' | 'both' | 'none';
  /** Run-up charge 0..1.15 and its sweet zone. */
  charge: number;
  sweetMin: number;
  sweetMax: number;
  charging: boolean;
  /** Releasing now would chip a panenka. */
  panenkaArmed: boolean;
  /** THE PRESSURE SYSTEM, 0..1. */
  pressure: number;
  /** Aim reticle of the active human in CSS pixels of the canvas. */
  reticle: Vec2;
  /** Ball in CSS pixels, for anchored labels. */
  ball: Vec2;
}

// ───────────────────────────── The app ─────────────────────────────

/** Everything a screen may read or do. */
export interface AppApi {
  readonly bus: EventBus;

  // Loading
  /** Critical assets: `value` 0..1, `done` when play is possible. */
  readonly loading: Readonly<LoadProgress>;
  onLoading(cb: (p: Readonly<LoadProgress>) => void): () => void;

  // Navigation
  readonly screen: ScreenId;
  readonly params: Readonly<ScreenParams>;
  /** Change screen. Ignored (resolves false) when the state machine does not allow the move from the current screen. */
  goto(screen: ScreenId, params?: ScreenParams): Promise<boolean>;
  /** Up one level: settings opened from a paused match returns to that match; everything else to its parent screen. */
  back(): Promise<boolean>;

  // Settings (persisted at once; `settings:change` is emitted)
  readonly settings: Readonly<Settings>;
  /** Graphics tier in use: what 'auto' has come to. */
  readonly tier: QualityTier;
  setSettings(patch: Partial<Settings>): void;
  /** Erase settings, captain, tournament and career. */
  resetData(): void;

  // Matches
  /** Current match, or null. Useful: `score`, `kick`, `stage`, `kicker`, `stageDuration`. */
  readonly match: MatchFlow | null;
  readonly matchSetup: Readonly<MatchSetup> | null;
  readonly training: Training | null;
  readonly lastResult: LastResult | null;
  /** Start a match; missing fields get sensible values (last club used, a different rival, current settings). */
  startMatch(partial?: Partial<MatchSetup>): Promise<void>;
  /** Same clubs and difficulty (or another one), new seed, the other side starts. The one-tap loop of the game. */
  rematch(difficulty?: Difficulty): Promise<void>;
  startTraining(mode?: 'shoot' | 'save', keeper?: boolean): Promise<void>;
  readonly paused: boolean;
  /** Freeze the match and give the menus the input focus. */
  pause(): void;
  resume(): void;
  /** Abandon the match or training and go to its parent screen. */
  quit(): Promise<void>;
  /** Leaving now would close the kick that is being taken in a cup tie: say so before offering the door. */
  readonly leavingCounts: boolean;
  /** Skip the current presentation stage (a tap on the canvas already does it). */
  skip(): void;

  // Clubs and career
  readonly teams: readonly TeamDef[];
  team(id: string): TeamDef;
  /** Inline SVG markup of a club crest. */
  crest(teamId: string, size: number): string;
  readonly career: CareerView;
  /** The player's captain. `ball` and `title` are the `value` of an unlocked `ball` / `title` item of `career.unlockables`, or empty. */
  readonly captain: Readonly<CaptainProfile>;
  /**
   * Change and store parts of the captain. Things the career has not opened are ignored; returns false when that happened.
   * Example: `if (!app.setCaptain({ ball: item.value })) showLock(item)`.
   */
  setCaptain(patch: Partial<CaptainProfile>): boolean;
  /** The captain wearing a club's kit: feed it to `menu.hero`. */
  captainLook(teamId: string): CharacterLook;
  /** Club chosen last time. */
  readonly lastTeam: string;
  readonly tournament: TournamentApi;

  // 3D world
  readonly menu: MenuWorldApi;

  // Per frame
  readonly hud: Readonly<HudState>;
  /** Called once per rendered frame with real seconds. Use it instead of requestAnimationFrame: captures step it by hand. */
  onFrame(cb: (dt: number) => void): () => void;

  // Input
  readonly input: {
    on<K extends keyof InputEvents>(type: K, handler: (e: InputEvents[K]) => void): () => void;
    readonly device: InputDevice;
    /** Versus on touch: dive pad of the second player. u, v in -1..1 in that player's own screen axes. */
    padDive(u: number, v: number): void;
    padShuffle(axis: number): void;
  };

  /** Start audio. Must be called inside a user gesture; harmless afterwards. The app also calls it on the first pointer or key press. */
  unlockAudio(): Promise<void>;
}

/** What `createUi(root, app)` returns. */
export interface UiRoot { dispose(): void }

/** Re-exported so screens need a single import for match data. */
export type { KickSetup, ScoreState };
