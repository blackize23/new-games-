import type {
  AppApi, CaptainProfile, CareerView, HudState, LastResult, MenuScene, MenuWorldApi, Progression, ScreenParams, TournamentApi, TournamentRun,
} from './AppApi';
import type { CharacterLook, Difficulty, MatchResult, MatchSetup, QualityTier, ScreenId, Settings, Side, StadiumId, TeamDef, Vec2, Vec3 } from './contracts';
import type { EventBus } from './EventBus';
import { ShooterHistory } from '../ai/memory';
import type { Assets, LoadProgress } from '../engine/Assets';
import type { MenuShot } from '../engine/Staging';
import type { AudioEngine } from '../engine/viewContracts';
import type { World } from '../engine/World';
import { MatchFlow } from '../gameplay/MatchFlow';
import { mixSeed } from '../gameplay/rng';
import { Training } from '../gameplay/Training';
import {
  createProgression, isNewerCareer, createTournament, crestSvg, getTeam, resolveKits, restoreTournament, TEAMS,
} from '../tournaments';
import { defaultCaptain, openOnly, readCaptain, splitCaptain } from './captain';
import { backTarget, canGo } from './navigation';
import type { SaveStore, SlotSpec } from './SaveStore';
import { defaultSettings, mergeSettings, settingsSlot } from './settings';

/** Default background of each menu screen. */
const BACKDROP: Partial<Record<ScreenId, MenuScene>> = {
  splash: 'stadium', title: 'orbit', teamselect: 'hero', customize: 'hero', results: 'hero', tournament: 'stadium', settings: 'orbit', credits: 'orbit',
};
/** Seconds of the camera move between menu backgrounds. */
const MENU_BLEND = 0.9;
/** Seconds the floodlights take to come up behind the first menu. */
const LIGHT_UP = 2.8;
/** Screens over a ball in play. */
const isPlay = (screen: ScreenId): boolean => screen === 'match' || screen === 'training';

interface CareerSave { career: unknown; lastTeam: string }

/** Construction options. */
export interface AppOptions {
  bus: EventBus;
  world: World;
  audio: AudioEngine;
  assets: Assets;
  save: SaveStore;
  /** Canvas in CSS pixels, for screen-space HUD anchors. */
  viewport(): { width: number; height: number };
  /** Source of new match seeds; fixed by `?seed=`. */
  nextSeed(): number;
  /** Browser language and motion preference. */
  lang: string;
  reducedMotion: boolean;
}

/**
 * State machine of the application and the implementation of `AppApi`. It owns navigation, the running match, persistence
 * and the career; it never touches the DOM or three.js.
 */
export class App implements AppApi {
  readonly bus: EventBus;
  screen: ScreenId = 'splash';
  params: ScreenParams = {};
  match: MatchFlow | null = null;
  training: Training | null = null;
  matchSetup: MatchSetup | null = null;
  lastResult: LastResult | null = null;
  paused = false;
  tier: QualityTier = 'low';
  readonly teams = TEAMS;
  readonly hud: HudState = {
    stage: null, stageTime: 0, role: 'none', charge: 0, sweetMin: 0.84, sweetMax: 0.96, charging: false, panenkaArmed: false, pressure: 0,
    reticle: { x: 0, y: 0 }, ball: { x: 0, y: 0 },
  };
  readonly menu: MenuWorldApi;
  readonly tournament: TournamentApi;
  readonly input: AppApi['input'];
  private readonly o: AppOptions;
  private readonly history = new ShooterHistory();
  /** Replaced, never changed: a listener may leave during its own call, and walking a list allocates nothing. */
  private frames: readonly ((dt: number) => void)[] = [];
  private readonly undo: (() => void)[];
  private readonly slots: { settings: SlotSpec<Settings>; captain: SlotSpec<CaptainProfile>; run: SlotSpec<unknown>; career: SlotSpec<CareerSave> };
  private config: Settings;
  private captainData: CaptainProfile;
  private run: TournamentRun | null;
  private progress: Progression;
  private favourite: string;
  private cameFrom: ScreenId | null = null;
  /** The cup that the running match belongs to. It stops being `run` when another tab plays on or the player starts another. */
  private cup: TournamentRun | null = null;
  /** Guards against a slow start being overtaken by a newer one, or by a move to another screen. */
  private ticket = 0;
  /** The result of the running match is already in the save. */
  private recorded = false;
  /** Best score of this training that is already in the save. */
  private storedScore = 0;
  /** The browser has taken the picture away (WebGL context lost). */
  private lost = false;

  constructor(o: AppOptions) {
    this.o = o;
    this.bus = o.bus;
    this.slots = {
      settings: settingsSlot(() => defaultSettings(o.lang, o.reducedMotion)),
      captain: { name: 'customization', version: 1, fallback: defaultCaptain, parse: readCaptain },
      run: { name: 'tournament', version: 1, fallback: () => null, parse: (data) => (restoreTournament(data) ? data : null) },
      career: {
        name: 'progress', version: 1, fallback: () => ({ career: null, lastTeam: TEAMS[0]!.id }),
        parse: (data) => (typeof data === 'object' && data !== null && typeof (data as CareerSave).lastTeam === 'string' && !isNewerCareer((data as CareerSave).career) ? (data as CareerSave) : null),
      },
    };
    this.config = o.save.read(this.slots.settings);
    this.run = restoreTournament(o.save.read(this.slots.run));
    const career = o.save.read(this.slots.career);
    this.progress = createProgression(career.career);
    // A stored captain may wear things that a damaged or older career no longer opens.
    this.captainData = { ...defaultCaptain(), ...openOnly(o.save.read(this.slots.captain), this.progress.view) };
    o.world.setBall(this.captainData.ball);
    this.favourite = getTeam(career.lastTeam).id;
    this.menu = this.createMenuApi();
    this.tournament = this.createTournamentApi();
    const { input, controllers } = o.world;
    this.input = {
      on: (type, handler) => input.on(type, handler),
      get device() { return input.lastDevice; },
      padDive: (u, v) => controllers.padDive(u, v),
      padShuffle: (axis) => controllers.padShuffle(axis),
    };
    this.undo = [
      this.bus.on('match:start', () => this.keepTie()),
      this.bus.on('match:score', () => this.keepTie()),
      // The result counts from the deciding kick on; the ceremony that follows can be left at any moment.
      this.bus.on('match:decided', (r) => this.record(r)),
      this.bus.on('match:end', (r) => { this.record(r); this.leaveMatch(); }),
      input.on('pause', () => this.pause()),
    ];
  }

  // ── Loading ──

  get loading(): Readonly<LoadProgress> { return this.o.assets.state; }
  onLoading(cb: (p: Readonly<LoadProgress>) => void): () => void { return this.o.assets.onProgress(cb); }

  /** Everything critical is loaded: announce it and dress the menus. */
  ready(): void {
    const mine = getTeam(this.favourite);
    this.o.world.setTeams(mine, this.rivalOf(mine, 1));
    this.applyBackdrop(this.screen, 0);
    this.bus.emit('app:ready', {});
  }

  // ── Navigation ──

  async goto(screen: ScreenId, params: ScreenParams = {}): Promise<boolean> {
    if (!canGo(this.screen, screen)) { console.warn(`[app] ${this.screen} → ${screen} is not a valid move`); return false; }
    // Entering play through the front door: use the calls that create it.
    if (screen === 'match' && !this.match) { await this.startMatch(); return true; }
    if (screen === 'training' && !this.training) { await this.startTraining(params.training); return true; }
    // Only play itself and its settings keep a ball on the pitch, and the champions their party behind the results.
    if (!isPlay(screen) && screen !== 'settings' && !(screen === 'results' && this.match?.finished && this.match.ceremony !== null)) this.dropFlow();
    this.show(screen, params);
    return true;
  }

  back(): Promise<boolean> {
    if (isPlay(this.screen)) { if (this.paused) this.resume(); else this.pause(); return Promise.resolve(true); }
    return this.goto(backTarget(this.screen, this.cameFrom));
  }

  // ── Settings ──

  get settings(): Readonly<Settings> { return this.config; }

  setSettings(patch: Partial<Settings>): void {
    this.config = mergeSettings(this.config, { ...this.config, ...patch });
    this.o.save.write(this.slots.settings, this.config);
    this.bus.emit('settings:change', this.config);
  }

  resetData(): void {
    for (const slot of ['settings', 'customization', 'tournament', 'progress'] as const) this.o.save.remove(slot);
    this.config = this.slots.settings.fallback();
    this.captainData = defaultCaptain();
    this.o.world.setBall(this.captainData.ball);
    this.run = null;
    this.progress = createProgression(null);
    this.favourite = TEAMS[0]!.id;
    this.bus.emit('settings:change', this.config);
  }

  // ── Matches ──

  async startMatch(partial: Partial<MatchSetup> = {}): Promise<void> {
    const ticket = ++this.ticket;
    const setup = this.completeSetup(partial);
    this.dropFlow();
    // The music of the results leaves when the rematch is asked for, not when the ground is ready.
    if (this.screen === 'results') this.o.audio.setScene('match');
    await this.o.world.setStadium(setup.stadium);
    if (ticket !== this.ticket) return;
    this.matchSetup = setup;
    this.cup = setup.mode === 'tournament' ? this.run : null;
    this.recorded = false;
    this.match = new MatchFlow({ setup, bus: this.bus, replays: () => this.config.replays, history: this.history, newcomer: this.progress.view.matches === 0, songTime: () => this.o.audio.songTime ?? null });
    this.o.world.bindFlow(this.match, setup);
    await this.o.world.warmUp();
    if (ticket !== this.ticket) return;
    this.setPaused(this.lost);
    this.show('match', { mode: setup.mode });
  }

  rematch(difficulty?: Difficulty): Promise<void> {
    const last = this.matchSetup;
    if (!last) return this.startMatch();
    if (last.mode === 'tournament') return this.tournament.playNext();
    return this.startMatch({ ...last, difficulty: difficulty ?? last.difficulty, seed: this.o.nextSeed(), firstShooter: last.firstShooter === 'home' ? 'away' : 'home' });
  }

  async startTraining(mode: 'shoot' | 'save' = 'shoot', keeper = false): Promise<void> {
    const ticket = ++this.ticket;
    this.dropFlow();
    const base = getTeam(this.favourite);
    const team = this.withCaptain(base);
    this.storedScore = 0;
    this.training = new Training({ mode, keeper, difficulty: 'pro', seed: this.o.nextSeed(), team, bus: this.bus });
    this.o.world.bindFlow(this.training, null);
    this.o.world.setTrainingTeam(team);
    await this.o.world.warmUp();
    if (ticket !== this.ticket) return;
    this.setPaused(this.lost);
    this.show('training', { mode: 'training', training: mode });
  }

  pause(): void {
    if (!isPlay(this.screen) || this.paused) return;
    this.setPaused(true);
  }

  /** Nothing runs while the player cannot see it. */
  resume(): void { if (this.paused && !this.lost) this.setPaused(false); }

  /** The WebGL context was lost or came back. Play stops with it and goes on when the player asks for it. */
  setPictureLost(lost: boolean): void {
    this.lost = lost;
    if (lost) this.pause();
  }

  /** A cup goes back to its bracket. What the match has already decided stays decided. */
  async quit(): Promise<void> {
    const mode = this.matchSetup?.mode;
    const home: ScreenId = this.screen === 'match' && mode === 'tournament' ? 'tournament' : 'title';
    this.dropFlow();
    this.show(home, {});
  }

  /** The page may be about to disappear: save what only lives in memory. */
  keep(): void {
    const { match } = this;
    match?.conclude();
    if (match?.decided) this.record(match.result()); else this.keepTie();
    const score = this.training?.score ?? 0;
    if (score <= this.storedScore) return;
    this.storedScore = score;
    this.sync();
    this.progress.recordTraining(score);
    this.saveCareer();
  }

  /** Leaving now would close the kick that is being taken in a cup tie. The pause says so before it offers the door. */
  get leavingCounts(): boolean { return this.match !== null && this.cup !== null && this.cup === this.run && !this.recorded && this.match.counts; }

  skip(): void { if (!this.paused) (this.match ?? this.training)?.skip(); }

  // ── Clubs and career ──

  team(id: string): TeamDef { return getTeam(id); }
  crest(teamId: string, size: number): string { return crestSvg(getTeam(teamId), { size }); }
  get career(): CareerView { return this.progress.view; }
  get captain(): Readonly<CaptainProfile> { return this.captainData; }
  get lastTeam(): string { return this.favourite; }

  setCaptain(patch: Partial<CaptainProfile>): boolean {
    const open = openOnly(patch, this.career);
    const next = readCaptain({ ...this.captainData, ...open });
    if (!next) return false;
    this.captainData = next;
    this.o.save.write(this.slots.captain, next);
    this.o.world.setBall(next.ball);
    return Object.keys(open).length === Object.keys(patch).length;
  }

  captainLook(teamId: string): CharacterLook {
    return { ...splitCaptain(this.captainData).look, role: 'kicker', kit: getTeam(teamId).kit };
  }

  // ── Frame ──

  onFrame(cb: (dt: number) => void): () => void {
    this.frames = [...this.frames, cb];
    return () => { this.frames = this.frames.filter((f) => f !== cb); };
  }

  /** Called by the loop after the world has advanced. */
  frame(dt: number): void {
    const flow = this.match ?? this.training;
    const h = this.hud;
    h.stage = flow ? flow.stage : null;
    h.stageTime = flow ? flow.stageTime : 0;
    h.role = flow ? flow.humanRole : 'none';
    h.pressure = flow ? flow.pressure : 0;
    if (flow) {
      const m = flow.view.meter;
      h.charge = m.value; h.sweetMin = m.sweetMin; h.sweetMax = m.sweetMax; h.charging = m.active;
      h.panenkaArmed = this.o.world.controllers.panenkaArmed;
      this.toPixels(this.o.world.screen.reticle, h.reticle);
      this.toPixels(this.o.world.screen.ball, h.ball);
    }
    for (const cb of this.frames) cb(dt);
  }

  unlockAudio(): Promise<void> { return this.o.audio.unlock(); }

  dispose(): void {
    this.dropFlow();
    for (const u of this.undo) u();
    this.frames = [];
  }

  // ── Internals ──

  /** Enter a screen: input focus, 3D background, sound scene, event. */
  private show(screen: ScreenId, params: ScreenParams): void {
    this.ticket++;
    const from = this.screen;
    this.cameFrom = from;
    this.screen = screen;
    this.params = params;
    const playing = isPlay(screen);
    this.o.world.input.enabled = playing && !this.paused;
    if (!playing && !(this.match ?? this.training)) this.applyBackdrop(screen, isPlay(from) ? 0 : MENU_BLEND);
    this.o.audio.setScene(playing ? 'match' : screen === 'splash' ? 'splash' : screen === 'results' ? 'results' : 'menu');
    // A ball tried on in a menu does not leave that menu.
    this.o.world.setBall(this.captainData.ball);
    this.o.world.setHeroFocus('body');
    if (from === 'splash') this.o.world.lightUp(this.config.reducedMotion || playing ? 0 : LIGHT_UP);
    this.bus.emit('app:screen', { screen, from });
    // From here on whoever presents the match is awake to hear it start.
    if (playing) this.o.world.play();
  }

  private applyBackdrop(screen: ScreenId, blend: number): void {
    const scene = BACKDROP[screen];
    if (!scene) return;
    const { world } = this.o;
    if (scene === 'hero') world.setHero(this.heroFor(screen), 'portrait_idle', screen === 'results' ? 'joy' : 'focus');
    world.showMenu(scene as MenuShot, blend);
  }

  /** The captain in the club's colours; after a match, the captain of the winners. */
  private heroFor(screen: ScreenId): CharacterLook {
    const last = this.lastResult?.result;
    if (screen === 'results' && last?.score.winner) return last.setup[last.score.winner].players.kickers[0]!;
    return this.captainLook(this.favourite);
  }

  private setPaused(on: boolean): void {
    this.paused = on;
    this.o.world.setPaused(on);
    this.o.world.input.enabled = !on && isPlay(this.screen);
    this.o.audio.setPaused(on);
  }

  private dropFlow(): void {
    if (!this.match && !this.training) return;
    this.keep();
    this.match?.dispose();
    this.training?.dispose();
    this.match = null;
    this.training = null;
    if (this.paused) this.setPaused(false);
    this.o.world.bindFlow(null, null);
  }

  /** A cup tie is saved kick by kick, from the moment it starts: leaving it is not a way to play it again. */
  private keepTie(): void {
    const { match } = this;
    if (!match || !this.cup || this.recorded || match.decided) return;
    this.sync();
    if (this.cup !== this.run) return;
    this.run.keep(match.progress);
    this.saveRun();
  }

  /** Another tab of this game may have played on: what it saved is newer than what this one remembers, and this one never writes over it. */
  private sync(): void {
    const { save } = this.o;
    if (save.newer('progress')) this.readCareer();
    if (save.newer('tournament')) this.run = restoreTournament(save.read(this.slots.run));
  }

  private readCareer(): void {
    const { career, lastTeam } = this.o.save.read(this.slots.career);
    this.progress = createProgression(career);
    this.favourite = getTeam(lastTeam).id;
  }

  /** Save what a match changes in the cup and in the career. Once per match, whoever announces its result first. */
  private record(result: MatchResult): void {
    if (this.recorded) return;
    this.recorded = true;
    const { setup } = result;
    const human: Side | null = setup.humans.length === 1 ? setup.humans[0]! : null;
    const won = human !== null && result.score.winner === human;
    let stage: LastResult['tournament'] = null;
    this.sync();
    // A tie that another tab has already played on belongs to that one, career included.
    const stale = this.cup !== null && this.cup !== this.run;
    if (this.cup && this.run && !stale) {
      this.run.report(result);
      stage = this.run.view.status === 'champion' ? 'champion' : this.run.view.status === 'eliminated' ? 'eliminated' : 'advanced';
      this.saveRun();
    }
    const unlocked = human && !stale ? this.progress.recordMatch(result, human, stage === 'champion' ? this.run!.view.difficulty : null) : [];
    if (human && !stale) this.saveCareer();
    this.lastResult = { result, human, won, tournament: stage, unlocked };
  }

  /** The ceremony is over. The flow is still on the stack of its own update: go to the results on the next frame. */
  private leaveMatch(): void {
    const off = this.onFrame(() => { off(); if (this.match && this.screen === 'match') void this.goto('results'); });
  }

  private saveRun(): void { if (this.run) this.o.save.write(this.slots.run, this.run.serialize()); }

  private saveCareer(): void { this.o.save.write(this.slots.career, { career: this.progress.serialize(), lastTeam: this.favourite }); }

  private withCaptain(team: TeamDef): TeamDef {
    const captain: CharacterLook = { ...splitCaptain(this.captainData).look, foot: this.config.foot, role: 'kicker', kit: team.kit };
    return { ...team, players: { ...team.players, kickers: [captain, ...team.players.kickers.slice(1)] } };
  }

  private completeSetup(p: Partial<MatchSetup>): MatchSetup {
    const seed = p.seed ?? this.o.nextSeed();
    const humans = p.humans ?? ['home'];
    let home = p.home ?? getTeam(this.favourite);
    let away = p.away ?? this.rivalOf(home, seed);
    [home, away] = resolveKits(home, away);
    const mine = humans.length === 1 ? humans[0]! : null;
    // In versus both players get their club as it is; alone, the human leads with the captain.
    if (mine === 'home') { home = this.withCaptain(home); this.remember(home.id); } else if (mine === 'away') { away = this.withCaptain(away); this.remember(away.id); }
    return {
      mode: p.mode ?? 'quick', home, away, humans, difficulty: p.difficulty ?? 'pro', stadium: p.stadium ?? this.o.world.stadium,
      firstShooter: p.firstShooter ?? (seed % 2 === 0 ? 'home' : 'away'), seed, stakes: p.stakes ?? 0.2,
      ...(p.roundLabel === undefined ? {} : { roundLabel: p.roundLabel }),
      ...(p.resume === undefined ? {} : { resume: p.resume }),
      ...(mine ? { captain: splitCaptain(this.captainData).style } : {}),
    };
  }

  private rivalOf(team: TeamDef, seed: number): TeamDef {
    const others = TEAMS.filter((t) => t.id !== team.id);
    return others[mixSeed(seed, 5) % others.length]!;
  }

  private remember(id: string): void {
    this.sync();
    if (id !== this.favourite) { this.favourite = id; this.saveCareer(); }
  }

  private toPixels(ndc: Vec2, out: Vec2): void {
    const v = this.o.viewport();
    out.x = (ndc.x * 0.5 + 0.5) * v.width;
    out.y = (0.5 - ndc.y * 0.5) * v.height;
  }

  private createMenuApi(): MenuWorldApi {
    const { world } = this.o;
    const idle = (): boolean => !this.match && !this.training;
    return {
      scene: (kind) => { if (idle()) world.showMenu(kind as MenuShot, MENU_BLEND); },
      hero: (look, clip) => world.setHero(look, clip),
      heroSide: (side) => world.setHeroSide(side),
      heroFocus: (part) => { if (idle()) world.setHeroFocus(part); },
      turnHero: (delta) => world.turnHero(delta),
      ball: (skin) => { if (idle()) world.setBall(skin); },
      stadium: async (id: StadiumId) => { if (idle()) await world.setStadium(id); },
      project: (point: Vec3, out: Vec2) => { const seen = world.projection.toScreen(point, out); this.toPixels(out, out); return seen; },
      overKicker: (out: Vec2) => { const seen = world.overKicker(out); this.toPixels(out, out); return seen; },
    };
  }

  private createTournamentApi(): TournamentApi {
    const run = (): TournamentRun | null => this.run;
    return {
      get view() { return run()?.view ?? null; },
      start: async (teamId: string, difficulty: Difficulty) => {
        this.sync();
        this.run = createTournament({ teamId, difficulty, seed: this.o.nextSeed() });
        this.remember(getTeam(teamId).id);
        this.saveRun();
        await this.goto('tournament');
      },
      playNext: async () => {
        this.sync();
        const setup = this.run?.nextMatch();
        if (setup) await this.startMatch(setup);
        else await this.goto('tournament');
      },
      abandon: () => { this.dropFlow(); this.run = null; this.o.save.remove('tournament'); },
    };
  }
}
