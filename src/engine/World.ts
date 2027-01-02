import { PerspectiveCamera, Scene, WebGLRenderTarget } from 'three';
import { createCameraDirector } from '../camera';
import { createEffects } from '../effects';
import { createFeedback } from '../effects/feedback';
import { PLINTH } from '../ceremony/marks';
import { SPOT } from '../core/constants';
import type {
  CharacterLook, ClipName, FaceExpression, MatchSetup, QualitySettings, QualityTier, Settings, StadiumId, TeamDef, Vec2,
} from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import { TimeDirector } from '../core/TimeDirector';
import { MatchFlow, type HumanRole, type KickFlow } from '../gameplay/MatchFlow';
import { createSnapshot } from '../gameplay/snapshot';
import { Training } from '../gameplay/Training';
import { TUNING } from '../gameplay/tuning';
import { HumanControllers, InputManager } from '../input';
import { LIT_FROM } from '../lighting/ceremony';
import { disposeSurfaces } from '../shaders/surface';
import { createPostPipeline } from '../shaders/post';
import { prepareCrowd } from '../crowd';
import { cancelStadium, prepareStadium, releaseStadiums } from '../stadium';
import { Actors, TROPHY_SPOT, type CastState } from './Actors';
import { Arena } from './Arena';
import { BallView } from './BallView';
import { GoalProjection } from './GoalProjection';
import { MatchMemory, ViewBus } from './MatchMemory';
import { LandingMarker } from './markers/LandingMarker';
import { Reticle, type ReticleInput } from './markers/Reticle';
import { TargetViews } from './markers/TargetViews';
import { DynamicResolution } from './quality';
import type { Renderer } from './Renderer';
import { ScriptedKick, type KickScript } from './ScriptedKick';
import { Staging, type MenuShot } from './Staging';
import { TrophyView } from './TrophyView';
import type { HeroFocus } from '../core/AppApi';
import type { AudioEngine, CameraDirector, CharacterFactory, EffectsView, FrameContext, GameSystem, PostPipeline } from './viewContracts';

/** Construction options. */
export interface WorldOptions {
  renderer: Renderer;
  /** Element that receives pointer input. */
  surface: HTMLElement;
  bus: EventBus;
  audio: AudioEngine;
  getSettings(): Settings;
  quality: QualitySettings;
  stadium: StadiumId;
  /** Manual clock: dynamic resolution would make captures depend on the machine. */
  manual: boolean;
}

/** Counters of the last rendered frame. The object is reused. */
export interface WorldStats {
  drawCalls: number; triangles: number; textures: number; geometries: number; programs: number;
  /** Mean CPU milliseconds per frame: everything, and input + simulation only. */
  frameMs: number; simMs: number;
  /** Size of the finished picture, and of the scene under it: dynamic resolution moves the second. */
  renderScale: number; width: number; height: number; sceneWidth: number; sceneHeight: number;
}

/** Weight of one frame in the CPU averages. */
const STAT_BLEND = 0.08;
/** Just over the head of a kicker on his mark: height and metres behind the spot. */
const CROWN = { y: 1.95, back: 3.4 } as const;
/** What the giant screen shouts over the score. */
type Shout = 'goal' | 'won' | 'champions';
const SHOUTS: Record<Settings['lang'], Record<Shout, string>> = {
  es: { goal: 'GOL', won: 'VICTORIA', champions: 'CAMPEONES' },
  en: { goal: 'GOAL', won: 'VICTORY', champions: 'CHAMPIONS' },
};
/** Pictures that a new ground, or new colours in its stands, get before the ground is photographed. */
const SETTLING = 3;
/** Share of the time between two pictures that the shutter stays open: half a turn, as in the cinema. */
const SHUTTER = 0.5;
/** The same at normal speed, and while a kick is being played: whoever plays must read the ball and the goalkeeper. */
const QUICK_SHUTTER = 0.28, LIVE_SHUTTER = 0.07;
/** Seconds after which any change of light has finished. */
const SETTLED = 10;

/**
 * The 3D world: one scene, one camera and every view. Order of a frame:
 * input → controllers → time → flow → actors → ball → arena (stadium, net, crowd, light) → staging → camera → markers →
 * effects → feedback → post. Nothing in this path allocates.
 */
export class World {
  readonly camera = new PerspectiveCamera(40, 16 / 9, 0.08, 260);
  readonly time = new TimeDirector();
  readonly input: InputManager;
  readonly controllers: HumanControllers;
  readonly projection: GoalProjection;
  /** Reticle and ball in NDC after the last frame. */
  readonly screen = { reticle: { x: 0, y: 0 } as Vec2, ball: { x: 0, y: 0 } as Vec2 };
  private readonly scene = new Scene();
  private readonly ball = new BallView();
  private ownBall = '';
  /** Club on the pitch while training, to dress it again after a quality change. */
  private trainees: TeamDef | null = null;
  private readonly trophy = new TrophyView();
  private readonly reticle = new Reticle();
  private readonly landing = new LandingMarker();
  private readonly targets = new TargetViews(TUNING.training.targets);
  private readonly director: CameraDirector;
  private readonly staging: Staging;
  private readonly post: PostPipeline;
  private readonly feedback: GameSystem;
  private readonly resolution: DynamicResolution;
  private readonly frameData: FrameContext;
  private readonly undo: (() => void)[];
  private readonly reticleInput: ReticleInput = { at: { x: 0, y: 1 }, visible: false, size: 0.5, mirrored: false, keeper: false, panenka: false, meter: null };
  private readonly cast: CastState;
  private readonly counters: WorldStats = { drawCalls: 0, triangles: 0, textures: 0, geometries: 0, programs: 0, frameMs: 0, simMs: 0, renderScale: 1, width: 0, height: 0, sceneWidth: 0, sceneHeight: 0 };
  private arena: Arena;
  private effects: EffectsView;
  private readonly memory: MatchMemory;
  /** What the replaceable views listen to: each new one is told where the match is. */
  private arenaEar: ViewBus;
  private effectsEar: ViewBus;
  private actors: Actors | null = null;
  private factory: CharacterFactory | null = null;
  private quality: QualitySettings;
  private flow: KickFlow | null = null;
  private setup: MatchSetup | null = null;
  /** Lamps on their way up (menu intro). */
  private waking: { at: number; seconds: number } | null = null;
  private script: ScriptedKick | null = null;
  private teams: [TeamDef, TeamDef] | null = null;
  private clock = 0;
  /** Ground asked for last: a slower request for another one gives way to it. Null once the world is gone. */
  private ground: StadiumId | null;
  private stopped = false;
  /** Pictures until the ground takes a new one of itself, 0 = it has one. */
  private unseen = SETTLING;
  /** A flow is bound but its screen is not up yet: it must not start behind the curtain. */
  private held = false;
  /** What the giant screen is shouting. */
  private shout: Shout | null = null;
  private lang: Settings['lang'];
  private hero: { look: CharacterLook | null; clip: ClipName; face: FaceExpression; side: -1 | 0 | 1; focus: HeroFocus } = { look: null, clip: 'portrait_idle', face: 'smile', side: 1, focus: 'body' };
  private menuShot: MenuShot = 'orbit';

  constructor(private readonly o: WorldOptions) {
    const { renderer, bus, quality } = o;
    this.quality = quality;
    this.projection = new GoalProjection(this.camera);
    this.input = new InputManager({ element: o.surface, projectToGoalPlane: this.projection.toGoal });
    this.input.enabled = false;
    this.controllers = new HumanControllers(this.input, { aimAssist: () => o.getSettings().aimAssist, mirrored: () => this.projection.mirrored });
    this.resolution = new DynamicResolution(quality.minScale);
    this.post = createPostPipeline(renderer.gl, quality);
    this.director = createCameraDirector(this.camera, bus, o.getSettings);
    this.feedback = createFeedback({ bus, time: this.time, camera: this.director, post: this.post.params, getSettings: o.getSettings });
    this.lang = o.getSettings().lang;
    this.memory = new MatchMemory(bus);
    this.effectsEar = new ViewBus(bus);
    this.effects = createEffects(this.effectsEar, quality, o.getSettings);
    this.arenaEar = new ViewBus(bus);
    this.ground = o.stadium;
    this.arena = new Arena(o.stadium, quality, this.arenaEar);
    this.arena.install(this.scene, renderer.gl);
    this.scene.add(this.ball.object, this.trophy.object, this.targets.object, this.landing.object, this.reticle.object, this.effects.object);
    this.staging = new Staging({
      bus, camera: this.director, lights: () => this.arena.lights, effects: () => this.effects, actors: () => this.actors, resetNet: () => this.arena.net.reset(),
    });
    this.frameData = { dt: 0, realDt: 0, time: 0, snapshot: null, camera: this.camera, pressure: 0 };
    this.cast = { stage: 'intro', stageTime: 0, stageDuration: 0, snapshot: createSnapshot(), keeperVisible: true };
    this.undo = [
      bus.on('match:kickSetup', (k) => { this.actors?.setKick(k); this.refreshScoreboard(null); }),
      // The score follows the outcome in the same step: it must not wipe the word off.
      bus.on('match:score', () => this.refreshScoreboard(this.shout)),
      bus.on('kick:outcome', (e) => { if (e.scored) this.refreshScoreboard('goal'); }),
      bus.on('settings:change', (s) => { if (s.lang !== this.lang) { this.lang = s.lang; this.refreshScoreboard(this.shout); } }),
      bus.on('match:stage', (e) => {
        if (!(this.flow instanceof MatchFlow)) return;
        if (e.stage === 'final') this.refreshScoreboard('won');
        else if (e.stage === 'trophy') this.refreshScoreboard('champions');
        else if (e.stage === 'between') {
          this.actors?.prepareNext(this.flow.kick);
          this.refreshScoreboard(null);
        }
      }),
    ];
    this.showMenu('orbit', 0);
  }

  // ── Content ──

  /** The footballers are loaded: put them on the pitch. */
  setCharacters(factory: CharacterFactory): void {
    this.factory = factory;
    this.buildActors();
  }

  get stadium(): StadiumId { return this.arena.id; }
  /** Graphics tier in use. */
  get tier(): QualityTier { return this.quality.tier; }

  /** Swap the venue. Returns when its shaders are compiled, so the first picture does not stutter. */
  async setStadium(id: StadiumId): Promise<void> {
    this.ground = id;
    if (id === this.arena.id) { cancelStadium(); return; }
    // In slices, with the old ground still on screen. Another tier on the way throws the work away, not the wish.
    while (this.ground === id && this.arena.id !== id) {
      if (!(await this.prepare(id)) || this.ground !== id || this.arena.id === id) continue;
      this.buildArena(id);
      await this.warmUp();
    }
  }

  private prepare(id: StadiumId): Promise<boolean> {
    const { quality } = this;
    return prepareStadium(id, quality, (seats) => prepareCrowd(seats, quality));
  }

  /** Apply another graphics tier: every quality-dependent view is rebuilt. */
  setQuality(q: QualitySettings): void {
    this.quality = q;
    this.resolution.reset(q.minScale);
    this.o.renderer.setRenderScale(1);
    this.o.renderer.setQuality(q);
    this.post.setQuality(q);
    this.effects.object.removeFromParent();
    this.effects.dispose();
    this.effectsEar = new ViewBus(this.o.bus);
    this.effects = createEffects(this.effectsEar, q, this.o.getSettings);
    this.scene.add(this.effects.object);
    this.memory.tell(this.effectsEar);
    this.buildArena(this.arena.id);
    if (this.factory) this.buildActors();
    this.staging.restage();
    // A new ground wakes up in the light of the menus and a paused world would leave it there: let it arrive now.
    this.arena.update({ ...this.frameData, dt: 0, realDt: SETTLED });
    this.fitPost();
  }

  /** The GPU forgot everything: rebuild what lives only there (environment map, render targets). */
  restoreContext(): void {
    this.arena.lights.apply(this.scene, this.o.renderer.gl);
    this.post.setQuality(this.quality);
    this.fitPost();
    this.unseen = SETTLING;
  }

  /** Compile every visible material without blocking. */
  async warmUp(): Promise<void> {
    const gl = this.o.renderer.gl;
    // Programs differ between the canvas and the linear HDR target the scene is drawn into.
    const probe = new WebGLRenderTarget(1, 1);
    gl.setRenderTarget(probe);
    const ready = gl.compileAsync(this.scene, this.camera);
    gl.setRenderTarget(null);
    probe.dispose();
    await ready;
    // Under the curtain there is time for all of it at once.
    if (!this.waking) { while (!this.photograph()); this.unseen = 0; }
  }

  /** The light of the ground on its materials: an HDR picture of itself, taken when its lamps are on. True when it is ready. */
  private photograph(): boolean { return this.arena.lights.capture?.(this.scene, this.o.renderer.gl, this.arena.object) ?? true; }

  // ── Modes ──

  /**
   * Put a match or a training session on the pitch; null goes back to the menus. Everybody is dressed and in place, but
   * the flow stands still until `play()`:
   *
   * ```ts
   * world.bindFlow(match, setup);
   * await world.warmUp();   // frames go by here
   * bus.emit('app:screen', { screen: 'match', from });
   * world.play();           // only now `match:start`: everybody who shows it is listening
   * ```
   */
  bindFlow(flow: KickFlow | null, setup: MatchSetup | null): void {
    this.memory.forget();
    this.held = flow !== null;
    this.flow = flow;
    this.setup = setup;
    this.script = null;
    this.time.reset();
    this.trophy.hide();
    this.effects.reset();
    this.arena.net.reset();
    this.controllers.bind(flow);
    this.staging.bind(flow, setup);
    if (setup) {
      this.teams = [setup.home, setup.away];
      this.arena.setTeams(setup.home, setup.away);
      this.unseen = SETTLING;
    }
    this.trainees = null;
    this.actors?.setMatch(setup);
    this.actors?.setState(null);
    this.refreshScoreboard(null);
    this.dressBall();
  }

  /** The screen of the flow is up: let it run, from its first second or from where the settings interrupted it. */
  play(): void { this.held = false; }

  /** Ball of the player's captain: `panel,print,accent` colours, empty for the standard one. A match brings its own in the setup. */
  setBall(skin: string): void { this.ownBall = skin; this.dressBall(); }

  private dressBall(): void { this.ball.setSkin(this.setup ? this.setup.captain?.ball ?? '' : this.ownBall); }

  /** Dress both ends for training: the club practises against its own keeper. */
  setTrainingTeam(team: TeamDef): void {
    this.trainees = team;
    this.actors?.setMatch({ mode: 'training', home: team, away: team, humans: ['home'], difficulty: 'pro', stadium: this.arena.id, firstShooter: 'home', seed: 1, stakes: 0 });
  }

  /** Menu background. */
  showMenu(shot: MenuShot, blend = 0.9): void {
    this.menuShot = shot;
    this.trophy.hide();
    if (shot === 'trophy') this.trophy.display({ x: TROPHY_SPOT.x, z: TROPHY_SPOT.z });
    this.actors?.setHero(shot === 'hero' ? this.hero.look : null, this.hero.clip, this.hero.face);
    this.staging.menu(shot, this.hero.side, blend, this.hero.focus);
  }

  /** Dress the menu hero. */
  setHero(look: CharacterLook | null, clip: ClipName = 'portrait_idle', face: FaceExpression = 'smile'): void {
    this.hero.look = look;
    this.hero.clip = clip;
    this.hero.face = face;
    if (this.menuShot === 'hero') this.actors?.setHero(look, clip, face);
  }

  setHeroSide(side: -1 | 0 | 1): void {
    if (side === this.hero.side) return;
    this.hero.side = side;
    if (!this.flow && this.menuShot === 'hero') this.staging.menu('hero', side, 0.5, this.hero.focus);
  }

  /** Look closer at one part of the hero. */
  setHeroFocus(focus: HeroFocus): void {
    if (focus === this.hero.focus) return;
    this.hero.focus = focus;
    if (!this.flow && this.menuShot === 'hero') this.staging.menu('hero', this.hero.side, 0.6, focus);
  }

  turnHero(delta: number): void { this.actors?.turnHero(delta); }

  /** Freeze the world. The picture stays; nothing moves. Whoever held the run is not holding it afterwards. */
  setPaused(on: boolean): void {
    this.stopped = on;
    if (on) this.controllers.interrupt();
  }

  /** Colour the stands for a menu preview. */
  setTeams(home: TeamDef, away: TeamDef): void { this.teams = [home, away]; this.arena.setTeams(home, away); this.unseen = SETTLING; }

  /** Play a scripted kick through the player's own commands. */
  playScript(script: KickScript): void { this.script = new ScriptedKick(script); }

  /** Lamp and LED power, 0..1 (menu intro). */
  setPower(level: number): void { this.arena.stadium.setPower(level); this.arena.lights.setPower(level); }

  /** The ground wakes up: every lamp goes from dark to full in `seconds`. A match never waits for it. */
  lightUp(seconds: number): void {
    this.waking = seconds > 0 ? { at: 0, seconds } : null;
    this.setPower(seconds > 0 ? 0 : 1);
  }

  private wake(dt: number): void {
    const w = this.waking;
    if (!w) return;
    w.at = this.flow ? w.seconds : w.at + dt;
    this.setPower(Math.min(1, w.at / w.seconds));
    if (w.at >= w.seconds) this.waking = null;
  }

  // ── Frame ──

  /** Advance everything by real seconds and optionally draw. */
  frame(realDt: number, render: boolean): void {
    const t0 = performance.now();
    this.input.update(realDt);
    const flow = this.flow;
    const f = this.frameData;
    const step = this.stopped ? 0 : realDt;
    let dt = 0;
    if (!this.stopped) {
      this.controllers.update(realDt);
      dt = this.time.update(realDt);
      if (flow) {
        if (this.script) { this.script.update(flow); if (this.script.done) this.script = null; }
        dt *= flow.focusScale;
        if (!this.held) flow.update(dt);
      }
    }
    this.clock += dt;
    f.dt = dt;
    f.realDt = step;
    f.time = this.clock;
    f.snapshot = flow ? flow.view : null;
    f.pressure = flow ? flow.pressure : 0;
    f.ceremony = flow instanceof MatchFlow ? flow.ceremony : null;
    this.wake(step);
    const t1 = performance.now();
    this.updateViews(f, flow);
    if (render) this.draw(step);
    const s = this.counters;
    s.simMs += (t1 - t0 - s.simMs) * STAT_BLEND;
    s.frameMs += (performance.now() - t0 - s.frameMs) * STAT_BLEND;
  }

  /** Feed the display interval to the dynamic resolution controller. */
  measure(rawDt: number): void {
    if (this.o.manual || this.stopped || !this.o.getSettings().dynamicResolution) return;
    if (this.resolution.sample(rawDt) && this.o.renderer.setRenderScale(this.resolution.scale)) this.fitPost();
  }

  /** Canvas size changed (CSS pixels). */
  resize(width: number, height: number): void {
    this.o.renderer.resize(width, height);
    this.director.setAspect(this.o.renderer.aspect);
    this.camera.aspect = this.o.renderer.aspect;
    this.camera.updateProjectionMatrix();
    this.fitPost();
  }

  get stats(): Readonly<WorldStats> {
    const { info } = this.o.renderer.gl;
    const s = this.counters;
    s.textures = info.memory.textures;
    s.geometries = info.memory.geometries;
    s.programs = info.programs?.length ?? 0;
    s.renderScale = this.o.renderer.renderScale;
    s.sceneWidth = this.o.renderer.sceneWidth;
    s.sceneHeight = this.o.renderer.sceneHeight;
    s.width = this.o.renderer.width;
    s.height = this.o.renderer.height;
    return s;
  }

  dispose(): void {
    this.ground = null;
    for (const u of this.undo) u();
    this.memory.dispose();
    this.staging.dispose();
    this.controllers.dispose();
    this.input.dispose();
    this.actors?.dispose();
    this.factory?.dispose();
    this.feedback.dispose();
    this.effects.dispose();
    this.arena.dispose();
    releaseStadiums();
    this.director.dispose();
    this.post.dispose();
    disposeSurfaces();
    for (const x of [this.ball, this.trophy, this.reticle, this.landing, this.targets]) x.dispose();
    this.scene.clear();
  }

  private updateViews(f: FrameContext, flow: KickFlow | null): void {
    const actors = this.actors;
    if (actors) {
      if (flow) {
        const c = this.cast;
        c.stage = flow.stage;
        c.stageTime = flow.stageTime;
        c.stageDuration = flow instanceof MatchFlow ? flow.stageDuration : 0;
        c.snapshot = flow.view;
        c.keeperVisible = !(flow instanceof Training) || flow.keeperVisible;
        actors.setState(c);
      } else actors.setState(null);
      actors.update(f);
      if (flow?.stage === 'trophy') this.liftTrophy(actors);
    }
    this.trophy.update(f.dt);
    this.ball.grip = this.actors?.ballGrip ?? null;
    this.ball.update(f);
    this.arena.update(f);
    this.staging.update();
    this.director.update(f);
    const stature = this.director.stature ?? 1;
    this.actors?.enlarge(stature);
    this.ball.enlarge(stature);
    this.updateMarkers(f, flow);
    this.effects.update(f);
    this.feedback.update(f);
    this.o.audio.update(f);
    const p = this.post.params;
    // Whoever has won the cup holds no breath: the cold grade of the pressure lets go with the first hit of the song.
    p.tension = f.pressure * f.pressure * (1 - Math.min(1, Math.max(0, ((f.ceremony ?? -1) - LIT_FROM) / 0.5)));
    p.shutter = this.o.getSettings().reducedMotion ? 0 : flow?.stage === 'live' ? LIVE_SHUTTER : f.dt < f.realDt * 0.99 ? SHUTTER : QUICK_SHUTTER;
    const dof = this.director.dof;
    if (dof && this.quality.dof) { p.dofAmount = dof.amount; p.dofDistance = dof.distance; p.dofRange = dof.range; } else p.dofAmount = 0;
  }

  /** Over the head of a kicker who waits to run, as this picture draws him, NDC. Returns false when it is behind the camera. */
  overKicker(out: Vec2): boolean {
    const k = this.director.stature ?? 1;
    return this.projection.toScreen({ x: 0, y: CROWN.y * k, z: SPOT.z + CROWN.back * k }, out);
  }

  private updateMarkers(f: FrameContext, flow: KickFlow | null): void {
    const r = this.reticleInput;
    const live = flow !== null && (flow.stage === 'ready' || flow.stage === 'live');
    const role: HumanRole = flow?.humanRole ?? 'none';
    r.visible = live && role !== 'none' && !(role === 'keeper' && flow!.view.keeper.phase !== 'set');
    if (flow && r.visible) {
      const keeper = role === 'keeper';
      const aim = keeper ? this.controllers.reticle : flow.view.aim;
      r.at.x = aim.x; r.at.y = aim.y;
      r.keeper = keeper;
      r.meter = keeper ? null : flow.view.meter;
      r.panenka = !keeper && this.controllers.panenkaArmed;
      r.mirrored = this.projection.mirrored;
      // Two players in front of one screen: the aim is a secret from the run-up on.
      r.shared = role === 'both';
      r.size = Math.min(0.92, Math.max(0.5, this.projection.halfExtent() * 0.215)) * (keeper ? 0.8 : 1);
    }
    this.reticle.update(f.realDt, r);
    this.landing.update(f.realDt, flow?.landing ?? null);
    this.targets.update(f.time, flow instanceof Training ? flow.targets : null);
    this.projection.toScreen(this.reticle.object.position, this.screen.reticle);
    this.projection.toScreen(this.ball.position, this.screen.ball);
  }

  /** The cup of the ceremony: on its plinth, in the hands of the captain, or not there yet. */
  private liftTrophy({ cup }: Actors): void {
    if (cup.where === 'hands') this.trophy.hold(cup.position, cup.turn, cup.taken, cup.still ? PLINTH : undefined);
    else if (cup.where === 'plinth') this.trophy.display(cup.position, cup.still);
    else this.trophy.hide();
  }

  private draw(dt: number): void {
    const { gl } = this.o.renderer;
    if (gl.getContext().isContextLost()) return;
    if (this.unseen > 0 && !this.waking && (--this.unseen > 0 || !this.photograph())) this.unseen = Math.max(this.unseen, 1);
    this.o.renderer.beginFrame();
    this.post.render(this.scene, this.camera, dt);
    this.counters.drawCalls = gl.info.render.calls;
    this.counters.triangles = gl.info.render.triangles;
  }

  private fitPost(): void { const { width, height, sceneWidth, sceneHeight } = this.o.renderer; this.post.setSize(width, height, sceneWidth, sceneHeight); }

  private buildArena(id: StadiumId): void {
    const ear = new ViewBus(this.o.bus);
    // An error while it is built leaves the old ground standing.
    const next = new Arena(id, this.quality, ear);
    this.arena.dispose();
    this.arenaEar = ear;
    this.arena = next;
    this.unseen = SETTLING;
    this.arena.install(this.scene, this.o.renderer.gl);
    if (this.teams) this.arena.setTeams(this.teams[0], this.teams[1]);
    this.refreshScoreboard(this.shout);
    this.memory.tell(this.arenaEar);
    if (!this.flow) this.staging.menu(this.menuShot, this.hero.side, 0, this.hero.focus);
  }

  private buildActors(): void {
    this.actors?.object.removeFromParent();
    this.actors?.dispose();
    this.actors = new Actors(this.factory!, this.quality);
    this.actors.onSlide = (pos, duration) => { this.o.bus.emit('kicker:slide', { pos, duration }); };
    this.scene.add(this.actors.object);
    if (this.setup) this.actors.setMatch(this.setup);
    else if (this.trainees) this.setTrainingTeam(this.trainees);
    if (this.flow instanceof MatchFlow) this.actors.setKick(this.flow.kick);
    if (!this.flow && this.menuShot === 'hero') this.actors.setHero(this.hero.look, this.hero.clip, this.hero.face);
  }

  private refreshScoreboard(shout: Shout | null): void {
    this.shout = shout;
    const { lang } = this;
    const match = this.flow instanceof MatchFlow ? this.flow : null;
    const score = match?.score ?? null, kick = match?.kick ?? null;
    this.arena.stadium.setScoreboard({
      setup: this.setup, score, kick, lang,
      headline: shout && SHOUTS[lang][shout],
      headlineSide: shout === 'goal' ? kick?.shooter ?? null : score?.winner ?? null,
    });
  }
}
