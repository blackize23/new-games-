import type { KickOutcome, MatchResult, MatchSetup, MatchStage, Settings, ShotSolution, Side, Vec3 } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import type { AudioEngine, FrameContext } from '../engine/viewContracts';
import { SONG } from '../ceremony/score';
import { isCupFinal } from '../gameplay/pressure';
import { TUNING } from '../gameplay/tuning';
import { ChampionSong } from './champion';
import { CRIES } from './crowning';
import type { AudioHost } from './host';
import { Layers } from './layers';
import { ANTHEM, CHAMPION, Library, trackInfo, type CueName, type FileName } from './library';
import { anthem, AWAY_END, createLayerGains, createMixState, focusHz, heartbeat, layerGains, placeAt, ramp, thudDelay, weight, type AudioScene, type Placement } from './mix';
import { Mixer } from './mixer';
import { react } from './reactions';
import { RunUp } from './runup';
import { Shots, type ShotOptions } from './shots';
import { StandIns } from './standin';
import { MATCH_FILES, MENU_SONG, stock } from './stock';

/** Seconds between two evaluations of the continuous mix. */
const TICK = 0.08;
/** How long an interface sound waits for its file after the first gesture. */
const PATIENCE = 0.6;
/** The logo sting is two bars at the tempo of the menu song, in its key; the song enters on the third. */
const STING_BARS = (8 * 60) / 133.5;
/** The swell of a run-up reaches its top this many seconds into the recording: that has to be the moment in which the boot meets the ball. */
const SWELL_TOP = 2.6;
/** Boards and the front row behind the goal: a ball that turns round beyond the first is out, and beyond the second in the seats. */
const BOARDS = -6.5;
const SEATS = -9;
/** Strength of the last footstep, the one that plants the foot beside the ball. */
const PLANT = 0.999;
/** Where the keeper pushes off. */
const GOAL_LINE: Vec3 = { x: 0, y: 0, z: 0.3 };
/** Seconds without a tick of the audio clock before it is taken for dead. */
const STALLED = 1.2;
/** Replays sound like memory: slower, darker, quieter. */
const REPLAY = { rate: 0.62, gain: 0.5, dark: 3200 } as const;
/** Seconds in which the stands let go when the run stops. */
const FALL = 0.8;
/** Seconds of the recorded slide on the knees. */
const SLIDE = 1.2;
/** Seconds after which a file that did not arrive is asked for again. */
const AGAIN = 16;
/** Seconds a file stays in memory after the last situation that needed it. */
const LINGER = 4;
/** Cries of the ceremony get their place on the audio clock this many seconds before they fall. */
const SOON = 0.25;

/** What the stands shout when it is won, and what escapes them before they see that it is. */
const JOY = ['goal', 'wow', 'applause'] as const, SORROW = ['groan', 'sigh', 'ooh'] as const;

/** Everything that exists only while there is an audio context. */
interface Desk { ctx: AudioContext; mixer: Mixer; shots: Shots; layers: Layers; champion: ChampionSong; spares: StandIns }

/** Hears the bus and the scene, plays the game. It never throws into the game loop: without audio it does nothing. */
export class AudioDirector implements AudioEngine {
  private readonly library: Library;
  private readonly undo: (() => void)[];
  private desk: Desk | null = null;
  private broken = false;
  private readonly state = createMixState();
  private readonly gains = createLayerGains();
  private readonly place: Placement = { pan: 0, gain: 1 };
  /** Matrices of the camera of the last picture. */
  private readonly ear = { view: [] as ArrayLike<number>, lens: [] as ArrayLike<number> };
  private readonly run = new RunUp();
  private setup: MatchSetup | null = null;
  private result: MatchResult | null = null;
  private shot: ShotSolution | null = null;
  /** Height the keeper dives to: low bodies touch the turf later than the simulation says. */
  private diveY = 1;
  private paused = false;
  /** Scene asked for behind the pause menu (settings opened from a match). */
  private waiting: AudioScene | null = null;
  private logoMissed = false;
  private quietUntil = 0;
  private nextTick = 0;
  private nextBeat = 0;
  private nextBreath = 0;
  private stageAt = 0;
  /** What the present situation needs in memory, and since when. */
  private shelf: ReadonlySet<FileName> = new Set();
  private shelfAt = 0;
  /** Last reading of the audio clock, and for how long it has not moved. */
  private clock = 0;
  private stalled = 0;
  /** Speed of the ball towards the stand in the last picture. */
  private flew = 0;
  private topCorner = false;
  /** Next cry of the ceremony, an index in `CRIES`. */
  private cry = 0;
  /** The stands still have to lose their breath before the lift. */
  private hush = false;
  /** The foot is beside the ball: nobody rises any more. */
  private planted = false;
  private readonly memory = { time: -1, flight: false, touch: false, net: false };

  constructor(bus: EventBus, private readonly settings: () => Readonly<Settings>, private readonly host: AudioHost) {
    this.library = new Library({
      fetch: (file) => host.fetch(file),
      decode: (data, rate) => (this.desk ? host.decode(this.desk.ctx, data, rate) : Promise.reject(new Error('no audio context'))),
      now: () => this.desk?.ctx.currentTime ?? 0,
      standIn: (cue) => this.desk?.spares.get(cue) ?? null,
    }, host.random);
    // The whistle and the ball travel with the first models: they are what a slow line may not leave out.
    void this.library.prefetch('core');
    void this.library.prefetch('ball');
    this.undo = [
      host.onVisibility(() => this.sync()),
      // iOS interrupts the context for calls and other apps: any later touch brings it back.
      host.onGesture(() => { if (this.desk && this.desk.ctx.state !== 'running') { this.wake(this.desk.ctx); this.sync(); } }),
      // One after another, so that on a slow line they are not held up by the music.
      bus.on('app:ready', () => { void this.library.prefetch('ball').then(() => this.library.prefetch('stings')).then(() => this.library.prefetch(MENU_SONG)); }),
      bus.on('settings:change', (s) => this.desk?.mixer.setVolumes(s)),
      ...this.listenInterface(bus),
      ...this.listenMatch(bus),
      ...this.listenBall(bus),
    ];
  }

  // ── AudioEngine ──

  async unlock(): Promise<void> {
    if (this.desk || this.broken) { this.sync(); return; }
    const ctx = this.host.context();
    if (!ctx) { this.broken = true; return; }
    const mixer = new Mixer(ctx);
    mixer.setVolumes(this.settings(), 0.001);
    this.desk = { ctx, mixer, shots: new Shots(ctx, mixer, this.library, this.host.random), layers: new Layers(ctx, mixer, this.library), champion: new ChampionSong(ctx, mixer, this.library), spares: new StandIns(ctx) };
    // A call, a headset, or another app taking the speaker: ask for the sound back as soon as the system lets go of it.
    ctx.onstatechange = () => { if (!this.host.hidden()) this.sync(); };
    this.wake(ctx);
    this.sync();
    if (this.logoMissed && this.state.scene === 'splash') {
      this.logoMissed = false;
      this.quietUntil = ctx.currentTime + 0.4;
      this.logo();
    }
    await this.restock();
  }

  setScene(scene: AudioScene): void {
    if (this.paused && !this.host.hidden()) { this.waiting = scene; return; }
    this.waiting = null;
    const s = this.state;
    if (scene === s.scene) return;
    if (scene === 'results') { s.champion = s.champion && (this.desk?.champion.begun ?? false); s.won = this.playerWon(); s.mourned = false; }
    if (scene !== 'splash') { this.setup = null; s.stage = null; s.struck = false; s.pressure = 0; s.matchPoint = null; this.run.reset(); this.desk?.shots.stop('swell'); }
    s.scene = scene;
    this.stageAt = this.desk?.ctx.currentTime ?? 0;
    if (scene !== 'results') { s.winner = null; s.decided = false; s.emptied = false; s.cup = false; s.quick = false; this.uncrown(); }
    this.nextTick = 0;
    void this.restock();
  }

  get songTime(): number | null {
    const desk = this.desk;
    return desk && desk.ctx.state === 'running' ? desk.champion.heard : null;
  }

  setPressure(value: number): void { this.state.pressure = value; }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.desk?.mixer.setPaused(paused && this.state.scene === 'match');
    if (paused) { this.run.release(); this.desk?.shots.stop('swell', 0.2); if (this.state.scene === 'match') this.desk?.champion.hold(); }
    if (!paused && this.waiting) this.setScene(this.waiting);
    this.nextTick = 0;
    this.sync();
  }

  update(frame: FrameContext): void {
    this.ear.view = frame.camera.matrixWorldInverse.elements;
    this.ear.lens = frame.camera.projectionMatrix.elements;
    this.watch(frame.realDt);
    this.state.pressure = frame.pressure;
    const desk = this.desk;
    if (!desk || desk.ctx.state !== 'running') return;
    if (frame.snapshot) this.look(frame.snapshot, frame.realDt);
    const now = desk.ctx.currentTime;
    const s = this.state;
    if (s.champion && !this.paused) this.celebrate(desk, frame.ceremony ?? null);
    if (now < this.nextTick) return;
    this.nextTick = now + TICK;
    if (s.scene === 'results' && !s.won && now - this.stageAt > trackInfo('music_defeat').length - 1.2) s.mourned = true;
    layerGains(s, this.gains);
    // Behind the pause menu the wind drops with everything else.
    if (this.paused) this.gains.air_wind *= 0.3;
    desk.layers.apply(this.gains);
    if (s.champion) desk.champion.setLevel(this.gains[CHAMPION]);
    desk.mixer.setFocus(focusHz(s));
    if (!this.paused) this.body(now);
    if (now - this.shelfAt > LINGER) for (const name of this.library.loaded()) if (!this.shelf.has(name) && !desk.layers.playing(name) && !desk.champion.playing(name)) this.library.release(name);
    if (now - this.shelfAt > AGAIN) { this.shelfAt = now; for (const name of this.shelf) void this.library.load(name); }
  }

  dispose(): void {
    for (const u of this.undo) u();
    const desk = this.desk;
    this.desk = null;
    this.broken = true;
    if (!desk) return;
    desk.ctx.onstatechange = null;
    desk.shots.dispose();
    desk.layers.dispose();
    desk.champion.dispose();
    desk.mixer.dispose();
    void desk.ctx.close().catch(() => undefined);
  }

  // ── Listening ──

  private listenInterface(bus: EventBus): (() => void)[] {
    return [
      bus.on('ui:hover', () => this.play('ui_hover')),
      bus.on('ui:click', () => this.play('ui_click')),
      bus.on('ui:back', () => this.play('ui_back')),
      bus.on('ui:deny', () => this.play('ui_deny')),
      bus.on('ui:whoosh', (e) => this.play('ui_whoosh', { gain: 0.5 + 0.5 * e.strength })),
      // The first press of the game is answered by the logo itself.
      bus.on('ui:confirm', () => { if ((this.desk?.ctx.currentTime ?? 0) >= this.quietUntil) void this.patiently('ui_confirm', {}); }),
      bus.on('ui:logo', () => { if (this.desk?.ctx.state === 'running') this.logo(); else this.logoMissed = true; }),
      // Before the first gesture browsers keep the game silent: a late sting would only trip over the logo.
      bus.on('ui:studio', () => { if (this.desk?.ctx.state === 'running') void this.patiently('sting_studio', {}, 0.12); }),
      bus.on('app:screen', (e) => {
        if (e.screen === 'credits') void this.patiently('sting_studio', {}, 1.5);
        // Practice announces stages and kicks like a match, but never a `match:start`.
        if (e.screen === 'training' || e.screen === 'match') { this.state.training = e.screen === 'training'; void this.restock(); }
      }),
    ];
  }

  private listenMatch(bus: EventBus): (() => void)[] {
    const s = this.state;
    return [
      bus.on('match:start', (setup) => {
        this.setup = setup;
        this.result = null;
        s.training = false; s.winner = null; s.decided = false; s.emptied = false; this.uncrown();
        s.cup = isCupFinal(setup) && setup.humans.length > 0;
        s.quick = setup.mode === 'quick' && setup.humans.length === 1;
        void this.restock();
      }),
      bus.on('match:kickSetup', (k) => { s.shooter = k.shooter; s.matchPoint = k.matchPoint; s.emptied = false; this.run.reset(); if ((s.quick || s.cup) && k.matchPoint) void this.restock(); }),
      bus.on('match:stage', (e) => this.enter(e.stage)),
      bus.on('match:score', (score) => { s.winner = score.winner; this.play('slam', { delay: 0.32 }); }),
      bus.on('match:suddenDeath', () => { this.crowd('ooh', { delay: 1.5, gain: 0.8 }); }),
      bus.on('match:decided', (r) => { this.result = r; s.winner = r.score.winner; s.decided = true; s.won = this.playerWon(); s.champion = s.cup && s.winner !== null && this.human(s.winner); void this.restock(); this.verdict(); }),
      bus.on('match:end', (r) => { this.result = r; }),
      bus.on('pressure:change', (e) => this.setPressure(e.value)),
      bus.on('world:whistle', (e) => {
        this.play(e.long ? 'whistle_long' : 'whistle_short');
        this.duck(0.55, 0.5, 0.25, 0.5);
      }),
    ];
  }

  private listenBall(bus: EventBus): (() => void)[] {
    const s = this.state;
    return [
      bus.on('kick:footstep', (e) => {
        // The quieter the ground, the closer the grass.
        this.at('step', e.pos, { gain: (0.45 + 0.6 * e.strength) * (1 + 0.6 * weight(s)) });
        if (e.strength >= PLANT && !s.training) this.hold();
      }),
      bus.on('kick:feint', () => { if (!s.training) this.crowd('ooh', { gain: 0.35 * (1 - 0.75 * weight(s)) }); }),
      bus.on('kick:strike', (e) => this.strike(e.solution, e.pos)),
      bus.on('kick:outcome', (e) => this.outcome(e)),
      bus.on('keeper:dive', (e) => {
        this.diveY = e.target.y;
        this.play('exhale', { gain: 0.35, rate: 1.5 });
        this.at('step', GOAL_LINE, { gain: 1.1, rate: 0.8, delay: TUNING.dive.load });
      }),
      bus.on('keeper:touch', (e) => {
        const hard = Math.min(1, e.speed / 26);
        // Your own gloves are nearer than any others.
        const own = this.human(s.shooter === 'home' ? 'away' : 'home') ? 1.2 : 1;
        this.at(e.kind === 'catch' ? 'catch' : e.kind === 'fingertip' ? 'tip' : 'parry', e.pos, { gain: (0.65 + 0.6 * hard) * own, rate: e.kind === 'feet' ? 0.88 : 1 });
        this.duck(0.7, 0.45, 0.12, 0.4);
      }),
      bus.on('keeper:land', (e) => {
        const delay = thudDelay(this.diveY, e.strength);
        this.at('land', e.pos, { gain: 0.35 + 0.75 * e.strength, delay });
        // A side dive slides on; a keeper who saved on the spot has nothing to slide with.
        if (e.strength > 0.5) this.at('skid', e.pos, { gain: 0.3 + 0.8 * (e.strength - 0.5), delay: delay + 0.05 });
      }),
      bus.on('ball:post', (e) => {
        this.at(e.part === 'bar' ? 'bar' : 'post', e.pos, { gain: 0.45 + 0.95 * Math.min(1, e.speed / 24), rate: e.speed > 12 ? 1 : 0.97 });
        // The wood rings alone for an instant.
        this.duck(0.12, 0.1, 0.4, 0.8);
        if (e.speed > 6) this.crowd('ooh', { gain: s.training ? 0.2 : 1.25, delay: 0.14 });
      }),
      bus.on('ball:bounce', (e) => { if (e.speed > 0.9) this.at('bounce', e.pos, { gain: Math.min(1.2, 0.18 + e.speed / 9) }); }),
      // The hiss of wet grass, slowed down, is water a dozen metres away.
      bus.on('ball:splash', (e) => { this.at('skid', e.pos, { gain: Math.min(1.1, 0.5 + e.speed / 30), rate: 0.8 }); this.at('bounce', e.pos, { gain: 0.4, rate: 0.75 }); }),
      bus.on('ball:net', (e) => {
        const v = Math.hypot(e.vel.x, e.vel.y, e.vel.z);
        if (v > 1.5) this.at(this.topCorner && v > 8 ? 'net_corner' : 'net', e.pos, { gain: 0.3 + 0.8 * Math.min(1, v / 24), rate: 0.94 + 0.12 * Math.min(1, v / 28) });
      }),
      // On his knees over wet grass, for as long as the picture shows it.
      bus.on('kicker:slide', (e) => this.at('slide', e.pos, { rate: Math.min(1.3, Math.max(0.75, SLIDE / e.duration)) })),
    ];
  }

  // ── Moments ──

  private enter(stage: MatchStage): void {
    const s = this.state;
    const back = stage === 'ready' && s.stage === 'live';
    s.stage = stage;
    if (stage === 'walkup' || stage === 'ready') { s.struck = false; this.planted = false; this.topCorner = false; this.flew = 0; }
    this.stageAt = this.desk?.ctx.currentTime ?? 0;
    this.nextTick = 0;
    if (s.training) return;
    switch (stage) {
      case 'intro': void this.patiently('applause', { gain: 0.9 }, 1.5, 'ball'); break;
      case 'ready':
        // A run that was taken back: the stands sit down again, and nobody breathes out twice.
        if (back) { this.run.reset(); this.desk?.shots.stop('swell', FALL); this.desk?.shots.stop('gasp', FALL); break; }
        this.nextBreath = this.stageAt + 0.9;
        if (s.pressure > 0.3 && this.human(s.shooter)) this.play('exhale', { gain: 0.3 + 0.2 * s.pressure, delay: 0.35 });
        break;
      case 'replay':
        this.memory.time = -1;
        this.desk?.shots.stop('slide', 0.25);
        // The song of the champions begins with a breath: the ground steps back for it until the first hit.
        if (s.champion) for (const cue of JOY) this.desk?.shots.stop(cue, 0.9);
        this.play('replay');
        break;
      case 'final':
        if (s.winner === 'home') this.crowd('goal', { gain: 1, delay: 0.5 });
        break;
      case 'trophy': this.crowd('goal', { gain: 0.85 }); break;
      default: break;
    }
  }

  private strike(solution: ShotSolution, pos: Vec3): void {
    this.shot = solution;
    this.state.struck = true;
    this.nextTick = 0;
    this.at(strikeCue(solution), pos, { gain: strikeGain(solution) * (this.state.training ? 1 : 1 + 0.3 * weight(this.state)) });
    if (solution.timing === 'perfect') this.at('perfect', pos, { gain: 0.8 + 0.3 * solution.power01 });
    this.desk?.shots.stop('swell', 0.12);
    this.desk?.shots.stop('gasp', 0.1);
    const last = this.state.matchPoint !== null && !this.state.training;
    if (last) this.play('verdict', { gain: 0.55 });
    // Everybody holds their breath while the ball travels. The kick that can end it all flies in silence.
    this.duck(last ? 0.03 : 0.2, last ? 0 : 0.25, Math.max(0.25, solution.flightTime), 0.6);
  }

  private outcome(o: KickOutcome): void {
    const s = this.state;
    this.topCorner = o.scored && o.topCorner;
    // Nothing touched it: the air is heard.
    if (o.kind === 'wide' || o.kind === 'over') this.at('whiff', { x: o.at.x, y: o.at.y, z: 0 }, { gain: Math.min(1.1, 0.4 + o.speedKmh / 130) });
    for (const r of react({ outcome: o, shooter: s.shooter, weight: weight(s), training: s.training })) {
      // Woodwork already made them shout.
      if (r.cue === 'ooh' && o.hitPost) continue;
      this.crowd(r.cue, { gain: r.gain, delay: r.delay, ...(r.until === undefined ? {} : { until: r.until }) }, r.away);
    }
    if (s.training) return;
    const mine = this.human(s.shooter);
    const theirs = this.human(s.shooter === 'home' ? 'away' : 'home');
    // The score comments only the kicks that will be remembered.
    const big = s.matchPoint !== null || o.topCorner || o.style === 'panenka' || (o.kind === 'save' && o.touch === 'fingertip');
    if (big && (mine || theirs)) this.play((mine ? o.scored : !o.scored) || (mine && theirs) ? 'sting_goal' : 'sting_miss', { delay: 0.42 });
    s.emptied = o.scored && s.shooter === 'away';
    this.nextTick = 0;
    // A goal of the visitors takes the music with it as well.
    if (s.emptied) this.duck(0.1, 0, 2.4, 2);
    else this.duck(0.3, 0.6, o.scored ? 1.6 : 0.9, 1.4);
  }

  /** The boot is planted: the ground draws its breath and keeps it until the ball has decided. */
  private hold(): void {
    this.run.release();
    this.planted = true;
    this.desk?.shots.stop('swell', 0.25);
    // Under real weight they stopped breathing long ago.
    this.crowd('gasp', { gain: 0.75 * (1 - 0.7 * weight(this.state)) });
    this.desk?.mixer.duck('loops', 0.3, 0.4, 0.6, 0.22);
  }

  /** The last kick has fallen. Joy comes in waves that do not end; a defeat gets no sound at all. */
  private verdict(): void {
    const s = this.state;
    s.emptied = s.winner === 'away' && !s.champion;
    this.nextTick = 0;
    const own = anthem(s) || s.champion;
    // The anthem enters with the celebration, on a clear desk: nothing of the kick holds it down or plays over it.
    if (own) { this.desk?.mixer.duck('music', 1, 0, 0.06); this.desk?.shots.stop('sting_goal', 0.05); }
    // A cup won by the visitors: the ground forgets whose it was.
    if (s.champion) { this.desk?.mixer.duck('loops', 1, 0, 0.2); for (const cue of SORROW) this.desk?.shots.stop(cue, 0.2); this.crowd('wow', { gain: 1.1, delay: 0.3 }); }
    if (s.emptied) { this.duck(0.1, 0, 3, 2.5); return; }
    this.crowd('goal', { gain: own ? 1.15 : 1.05, delay: own ? 0.5 : 1.1 });
    this.crowd('applause', { gain: own ? 1.2 : 1.1, delay: 2.6 });
  }

  /** The song goes with the pictures of the ceremony, and the stands with the song. */
  private celebrate(desk: Desk, second: number | null): void {
    desk.champion.follow(second);
    const here = desk.champion.position;
    if ((here === null) !== (this.state.song === null)) this.nextTick = 0;
    this.state.song = here;
    if (here === null) return;
    for (let c = CRIES[this.cry]; c && c.at - here < SOON; c = CRIES[++this.cry]) {
      const delay = c.at - here;
      // Left behind by a jump.
      if (delay < 0) continue;
      this.crowd(c.cue, { ...c, delay });
      if (c.at === SONG.fill) this.hush = true;
    }
    if (this.hush && SONG.void - here < SOON) { this.hush = false; desk.mixer.duck('loops', 0.04, SONG.drop - SONG.void - 0.1, 0.12, 0.08, Math.max(0, SONG.void - here)); }
  }

  /** No champions any more: the song leaves, and the one of the menu comes in while it does. Both are in the same family of keys. */
  private uncrown(): void {
    this.state.champion = false;
    this.state.song = null;
    this.cry = 0;
    this.hush = false;
    const { desk } = this, room = desk?.champion.leave() ?? 0;
    if (desk && room > 0) desk.layers.hold('music_menu', desk.ctx.currentTime + room);
  }

  /** What only the picture tells: how far the run has come, where a lost ball ends, and the replay. */
  private look(snap: NonNullable<FrameContext['snapshot']>, dt: number): void {
    const s = this.state;
    if (s.stage === 'replay') { this.remember(snap); return; }
    if (s.stage === 'live' && !s.struck && !s.training && !this.paused && !this.planted) {
      const turn = this.run.follow(snap.kicker.run01, dt);
      // They rise with the run, from wherever it is, and dare less the more it weighs; the strike cuts them.
      if (turn === 'rise') this.crowd('swell', { gain: 0.7 * (1 - 0.9 * weight(s)), from: SWELL_TOP - (1 - snap.kicker.run01) * TUNING.run.time - TUNING.strike.lead });
      else if (turn === 'fall') this.desk?.shots.stop('swell', FALL);
    }
    if (!s.struck) return;
    // Boards and seats behind the goal have no event: the ball turns round there.
    const { pos, vel } = snap.ball;
    if (this.flew < -2.5 && vel.z > this.flew * 0.5 && pos.z < BOARDS) this.at(pos.z > SEATS ? 'board' : 'seats', pos, { gain: Math.min(1.15, 0.35 - this.flew / 22) });
    this.flew = vel.z;
  }

  /** The replay has no events: its sounds come from the recorded picture. */
  private remember(snap: NonNullable<FrameContext['snapshot']>): void {
    const m = this.memory;
    const flying = snap.phase === 'flight' || snap.phase === 'settled';
    // A new playback jumps back in time: what is already in the first picture makes no sound.
    if (m.time < 0 || snap.time < m.time || !flying) {
      m.flight = flying;
      m.touch = flying && snap.keeper.touch !== null;
      m.net = snap.ball.inNet;
      m.time = snap.time;
      return;
    }
    m.time = snap.time;
    if (!m.flight) { m.flight = true; if (this.shot && snap.phase === 'flight') this.at(strikeCue(this.shot), snap.ball.pos, REPLAY); }
    if (!m.touch && snap.keeper.touch) { m.touch = true; this.at(snap.keeper.touch === 'catch' ? 'catch' : 'parry', snap.ball.pos, REPLAY); }
    if (!m.net && snap.ball.inNet) { m.net = true; this.at('net', snap.ball.pos, REPLAY); }
  }

  /** Heart and lungs of the player. */
  private body(now: number): void {
    const beat = heartbeat(this.state);
    if (beat.gain > 0.01) {
      // Placed ahead on the audio clock: a heart that waits for the next evaluation of the mix limps.
      if (now + 2 * TICK >= this.nextBeat) {
        const at = Math.max(this.nextBeat, now);
        this.play('heart', { gain: beat.gain, rate: 0.94 + 0.16 * this.state.pressure, delay: at - now });
        this.nextBeat = at + 60 / beat.bpm;
      }
    } else this.nextBeat = now + 0.25;
    const s = this.state;
    if (s.stage === 'ready' && !s.training && s.pressure > 0.55 && now >= this.nextBreath) {
      this.play('breath', { gain: 0.35 * ramp(0.5, 1, s.pressure), rate: 0.95 + 0.12 * s.pressure });
      this.nextBreath = now + 3.4 - 1.5 * s.pressure;
    }
  }

  private logo(): void {
    const desk = this.desk;
    if (!desk) return;
    // The song waits for the sting, wherever it falls; without a sting it does not wait.
    desk.layers.hold('music_menu', desk.ctx.currentTime + PATIENCE + STING_BARS);
    void this.patiently('sting_logo', {}).then((played) => { desk.layers.hold('music_menu', played ? desk.ctx.currentTime + STING_BARS : 0); });
  }

  // ── Playing ──

  private play(cue: CueName, o?: ShotOptions): boolean { return this.desk !== null && this.desk.ctx.state === 'running' && !this.host.hidden() && this.desk.shots.play(cue, o); }

  /** Play as soon as the file is here, unless the moment has passed; tells whether it was played. It is asked for after a file that matters more. */
  private async patiently(cue: CueName, o: ShotOptions, patience = PATIENCE, after: FileName = 'core'): Promise<boolean> {
    const desk = this.desk;
    if (!desk) return false;
    if (this.play(cue, o)) return true;
    const asked = desk.ctx.currentTime;
    await this.library.load(after);
    await this.library.load(this.library.fileOf(cue));
    return this.desk === desk && desk.ctx.currentTime - asked < patience && this.play(cue, o);
  }

  /** A sound with a place in the world. */
  private at(cue: CueName, pos: Vec3, o: ShotOptions): void {
    if (this.ear.view.length === 0) { this.play(cue, o); return; }
    placeAt(this.ear, pos, this.place);
    this.play(cue, { ...o, pan: this.place.pan, gain: (o.gain ?? 1) * this.place.gain });
  }

  private crowd(cue: CueName, o: ShotOptions, away = false): void {
    if (!away) { this.play(cue, o); return; }
    this.play(cue, { ...o, dark: 2400, pan: this.ear.view.length > 0 ? placeAt(this.ear, AWAY_END, this.place).pan : 0 });
  }

  private duck(crowd: number, music: number, hold: number, release: number): void {
    this.desk?.mixer.duck('loops', crowd, hold, release);
    if (!anthem(this.state) && !this.state.champion) this.desk?.mixer.duck('music', music, hold, release);
  }

  // ── State ──

  private human(side: Side): boolean { return this.setup?.humans.includes(side) ?? false; }

  /** Alone, it is about the player; two humans, or none, always celebrate somebody. */
  private playerWon(): boolean {
    const setup = this.result?.setup ?? this.setup;
    const winner = this.result?.score.winner ?? this.state.winner;
    return setup?.humans.length !== 1 || winner === setup.humans[0];
  }

  /**
   * Bring in what the situation needs, one file after another so that the urgent ones are not queued behind the heavy ones; `update`
   * lets the rest go. With everything in place and nothing to play for yet, the match is downloaded, not decoded.
   */
  private async restock(): Promise<void> {
    if (!this.desk) return;
    const shelf = (this.shelf = new Set(stock(this.state)));
    const { spares } = this.desk;
    if (this.state.scene === 'match' && !this.library.has('ball')) spares.prepare();
    this.shelfAt = this.desk.ctx.currentTime;
    for (const name of shelf) {
      if (name === MENU_SONG) await this.library.prefetch('ball');
      await this.library.load(name);
      if (name === 'ball' && this.library.has(name)) spares.clear();
      if (this.shelf !== shelf) return;
    }
    this.nextTick = 0;
    for (const name of this.state.quick ? [...MATCH_FILES, ANTHEM] : this.state.cup ? [...MATCH_FILES, CHAMPION] : MATCH_FILES) { await this.library.prefetch(name); if (this.shelf !== shelf) return; }
  }

  /** iOS only believes a gesture that starts a source. */
  private wake(ctx: AudioContext): void {
    const silence = ctx.createBufferSource();
    silence.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    silence.connect(ctx.destination);
    silence.start();
  }

  /** After a lock or a call some phones say `running` while the clock stands still. Switching it off and on again starts it. */
  private watch(realDt: number): void {
    const ctx = this.desk?.ctx;
    if (!ctx || ctx.state !== 'running' || this.host.hidden() || ctx.currentTime !== this.clock) { this.clock = ctx?.currentTime ?? 0; this.stalled = 0; return; }
    this.stalled += realDt;
    if (this.stalled < STALLED) return;
    this.stalled = 0;
    ctx.suspend().then(() => ctx.resume()).catch(() => undefined);
  }

  /** The context runs exactly while the page is visible. */
  private sync(): void {
    const ctx = this.desk?.ctx;
    if (!ctx || ctx.state === 'closed') return;
    const job = this.host.hidden() ? (ctx.state === 'running' ? ctx.suspend() : null) : (ctx.state !== 'running' ? ctx.resume() : null);
    job?.catch(() => undefined);
  }
}

/** Recording family of a shot. */
export function strikeCue(s: Pick<ShotSolution, 'style' | 'power01' | 'timing'>): CueName {
  if (s.style === 'panenka') return 'strike_chip';
  if (s.style === 'power' || s.timing === 'overhit' || s.power01 > 0.72) return 'strike_power';
  return s.timing === 'soft' && s.power01 < 0.5 ? 'strike_soft' : 'strike_placed';
}

/** Harder shots are louder inside their family too. */
export const strikeGain = (s: Pick<ShotSolution, 'power01'>): number => 0.78 + 0.34 * Math.min(1, Math.max(0, s.power01));
