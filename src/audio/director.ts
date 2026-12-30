import type { KickOutcome, MatchResult, MatchSetup, MatchStage, Settings, ShotSolution, Side, Vec3 } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import type { AudioEngine, FrameContext } from '../engine/viewContracts';
import type { AudioHost } from './host';
import { Layers } from './layers';
import { Library, trackInfo, type CueName, type TrackName } from './library';
import { AWAY_END, createLayerGains, createMixState, focusHz, heartbeat, layerGains, placeAt, ramp, type AudioScene, type Placement } from './mix';
import { Mixer } from './mixer';
import { react } from './reactions';
import { Shots, type ShotOptions } from './shots';

/** Seconds between two evaluations of the continuous mix. */
const TICK = 0.08;
/** How long an interface sound waits for its file after the first gesture. */
const PATIENCE = 0.6;
/** The logo sting is two bars at 125 BPM; the menu groove enters on the third. */
const STING_BARS = 3.84;
/** Replays sound like memory: slower, darker, quieter. */
const REPLAY = { rate: 0.62, gain: 0.5, dark: 3200 } as const;
/** Long pieces kept in memory per scene. The rest is decoded again when it is needed. */
const KEEP: Record<AudioScene, readonly TrackName[]> = {
  splash: ['music_menu'], menu: ['music_menu'], match: [], results: ['music_menu', 'music_victory', 'music_defeat', 'music_trophy'], trophy: ['music_trophy'],
};
const HEAVY: readonly TrackName[] = ['music_menu', 'music_victory', 'music_defeat', 'music_trophy'];
/** Order in which the match is brought in once the menu plays. */
const MATCH_FILES = ['game', 'stands', 'crowd_base', 'bed_pulse', 'crowd_home', 'crowd_tension', 'crowd_jeer', 'bed_drums', 'crowd_away', 'bed_riser', 'crowd_victory'] as const;

/** Everything that exists only while there is an audio context. */
interface Desk { ctx: AudioContext; mixer: Mixer; shots: Shots; layers: Layers }

/** Hears the bus and the scene, plays the game. It never throws into the game loop: without audio it does nothing. */
export class AudioDirector implements AudioEngine {
  private readonly library: Library;
  private readonly undo: (() => void)[];
  private desk: Desk | null = null;
  private broken = false;
  private readonly state = createMixState();
  private readonly gains = createLayerGains();
  private readonly place: Placement = { pan: 0, gain: 1 };
  private view: ArrayLike<number> | null = null;
  private setup: MatchSetup | null = null;
  private result: MatchResult | null = null;
  private shot: ShotSolution | null = null;
  private paused = false;
  /** Scene asked for behind the pause menu (settings opened from a match). */
  private waiting: AudioScene | null = null;
  private logoMissed = false;
  private quietUntil = 0;
  private nextTick = 0;
  private nextBeat = 0;
  private nextBreath = 0;
  private stageAt = 0;
  private readonly memory = { time: -1, flight: false, touch: false, net: false };

  constructor(bus: EventBus, private readonly settings: () => Readonly<Settings>, private readonly host: AudioHost) {
    this.library = new Library({
      fetch: (file) => host.fetch(file),
      decode: (data) => (this.desk ? this.desk.ctx.decodeAudioData(data) : Promise.reject(new Error('no audio context'))),
      now: () => this.desk?.ctx.currentTime ?? 0,
    }, host.random);
    this.undo = [
      host.onVisibility(() => this.sync()),
      // iOS interrupts the context for calls and other apps: any later touch brings it back.
      host.onGesture(() => { if (this.desk && this.desk.ctx.state !== 'running') this.sync(); }),
      bus.on('app:ready', () => { this.library.prefetch('ui'); this.library.prefetch('music_menu'); }),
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
    this.desk = { ctx, mixer, shots: new Shots(ctx, mixer, this.library, this.host.random), layers: new Layers(ctx, mixer, this.library) };
    // iOS only believes a gesture that starts a source.
    const silence = ctx.createBufferSource();
    silence.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    silence.connect(ctx.destination);
    silence.start();
    this.sync();
    if (this.logoMissed && this.state.scene === 'splash') {
      this.logoMissed = false;
      this.quietUntil = ctx.currentTime + 0.4;
      this.logo();
    }
    await Promise.all([this.library.load('ui'), this.library.load('music_menu')]);
    this.nextTick = 0;
    for (const file of MATCH_FILES) await this.library.load(file);
  }

  setScene(scene: AudioScene): void {
    if (this.paused && !this.host.hidden()) { this.waiting = scene; return; }
    this.waiting = null;
    const s = this.state;
    if (scene === s.scene) return;
    // The match may have started while its shaders were still compiling: then its stage is already known.
    if (scene === 'match' && !this.setup) { s.stage = null; s.struck = false; s.winner = null; s.champion = false; s.training = true; }
    if (scene === 'results') { s.champion = s.stage === 'trophy'; s.won = this.playerWon(); s.mourned = false; }
    if (scene === 'menu' || scene === 'results') { this.setup = null; s.stage = null; s.pressure = 0; s.matchPoint = null; this.desk?.shots.stop('swell'); }
    s.scene = scene;
    this.stageAt = this.desk?.ctx.currentTime ?? 0;
    if (scene === 'results') void this.library.load('music_menu');
    this.nextTick = 0;
  }

  setPressure(value: number): void { this.state.pressure = value; }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.desk?.mixer.setPaused(paused && this.state.scene === 'match');
    if (paused) this.desk?.shots.stop('swell', 0.2);
    if (!paused && this.waiting) this.setScene(this.waiting);
    this.nextTick = 0;
    this.sync();
  }

  update(frame: FrameContext): void {
    this.view = frame.camera.matrixWorldInverse.elements;
    this.state.pressure = frame.pressure;
    const desk = this.desk;
    if (!desk || desk.ctx.state !== 'running') return;
    if (this.state.stage === 'replay' && frame.snapshot) this.remember(frame.snapshot);
    const now = desk.ctx.currentTime;
    if (now < this.nextTick) return;
    this.nextTick = now + TICK;
    const s = this.state;
    if (s.scene === 'results' && !s.won && now - this.stageAt > trackInfo('music_defeat').length - 1.2) s.mourned = true;
    desk.layers.apply(layerGains(s, this.gains));
    desk.mixer.setFocus(focusHz(s));
    if (!this.paused) this.body(now);
    if (now - this.stageAt > 4 && s.stage !== 'final' && s.stage !== 'trophy') for (const name of HEAVY) if (!KEEP[s.scene].includes(name) && this.gains[name] === 0 && !desk.layers.playing(name)) this.library.release(name);
  }

  dispose(): void {
    for (const u of this.undo) u();
    const desk = this.desk;
    this.desk = null;
    this.broken = true;
    if (!desk) return;
    desk.shots.dispose();
    desk.layers.dispose();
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
      bus.on('ui:confirm', () => { if ((this.desk?.ctx.currentTime ?? 0) >= this.quietUntil) this.patiently('ui_confirm', {}); }),
      bus.on('ui:logo', () => { if (this.desk?.ctx.state === 'running') this.logo(); else this.logoMissed = true; }),
      bus.on('app:screen', (e) => { if (e.screen === 'credits') this.play('sting_studio'); }),
    ];
  }

  private listenMatch(bus: EventBus): (() => void)[] {
    const s = this.state;
    return [
      bus.on('match:start', (setup) => { this.setup = setup; this.result = null; s.training = false; s.winner = null; s.champion = false; }),
      bus.on('match:kickSetup', (k) => { s.shooter = k.shooter; s.matchPoint = k.matchPoint; }),
      bus.on('match:stage', (e) => this.enter(e.stage)),
      bus.on('match:score', (score) => { s.winner = score.winner; this.play('slam', { delay: 0.32 }); }),
      bus.on('match:suddenDeath', () => { this.crowd('ooh', { delay: 1.5, gain: 0.8 }); }),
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
      bus.on('kick:runStart', () => {
        // The stands rise with the run-up; the strike cuts them.
        if (!s.training) this.crowd('swell', { gain: 0.35 + 0.85 * s.pressure });
      }),
      bus.on('kick:footstep', (e) => this.at('step', e.pos, { gain: 0.45 + 0.6 * e.strength })),
      bus.on('kick:feint', () => { if (!s.training) this.crowd('ooh', { gain: 0.35 }); }),
      bus.on('kick:strike', (e) => this.strike(e.solution, e.pos)),
      bus.on('kick:outcome', (e) => this.outcome(e)),
      bus.on('keeper:dive', () => this.play('exhale', { gain: 0.35, rate: 1.5 })),
      bus.on('keeper:touch', (e) => {
        const hard = Math.min(1, e.speed / 26);
        this.at(e.kind === 'catch' ? 'catch' : e.kind === 'fingertip' ? 'tip' : 'parry', e.pos, { gain: 0.55 + 0.6 * hard, rate: e.kind === 'feet' ? 0.88 : 1 });
        this.duck(0.7, 0.45, 0.12, 0.4);
      }),
      bus.on('keeper:land', (e) => this.at('land', e.pos, { gain: 0.35 + 0.75 * e.strength })),
      bus.on('ball:post', (e) => {
        this.at(e.part === 'bar' ? 'bar' : 'post', e.pos, { gain: 0.35 + 0.75 * Math.min(1, e.speed / 24), rate: e.speed > 12 ? 1 : 0.97 });
        this.duck(0.4, 0.3, 0.3, 0.7);
        if (e.speed > 6) this.crowd('ooh', { gain: s.training ? 0.25 : 0.95, delay: 0.06 });
      }),
      bus.on('ball:bounce', (e) => { if (e.speed > 0.9) this.at('bounce', e.pos, { gain: Math.min(1.2, 0.18 + e.speed / 9) }); }),
      bus.on('ball:net', (e) => {
        const v = Math.hypot(e.vel.x, e.vel.y, e.vel.z);
        if (v > 1.5) this.at('net', e.pos, { gain: 0.3 + 0.8 * Math.min(1, v / 24), rate: 0.94 + 0.12 * Math.min(1, v / 28) });
      }),
    ];
  }

  // ── Moments ──

  private enter(stage: MatchStage): void {
    const s = this.state;
    // Training announces its stages without a match around it.
    if (!this.setup) s.training = true;
    s.stage = stage;
    if (stage === 'walkup' || stage === 'ready') s.struck = false;
    this.stageAt = this.desk?.ctx.currentTime ?? 0;
    this.nextTick = 0;
    if (s.training) return;
    switch (stage) {
      case 'intro': this.crowd('applause', { gain: 0.9 }); break;
      case 'ready':
        this.nextBreath = this.stageAt + 0.9;
        if (s.pressure > 0.3 && this.human(s.shooter)) this.play('exhale', { gain: 0.4 + 0.7 * s.pressure, delay: 0.35 });
        break;
      case 'replay':
        this.memory.time = -1;
        this.play('replay');
        break;
      case 'final':
        void this.library.load(this.playerWon() ? 'music_victory' : 'music_defeat');
        if (this.setup?.mode === 'tournament' && this.setup.stakes >= 1) void this.library.load('music_trophy');
        this.crowd(s.winner === 'home' ? 'goal' : 'groan', { gain: 1, delay: 0.5 });
        break;
      case 'trophy': this.crowd('goal', { gain: 1.1 }); break;
      default: break;
    }
  }

  private strike(solution: ShotSolution, pos: Vec3): void {
    this.shot = solution;
    this.state.struck = true;
    this.nextTick = 0;
    this.at(strikeCue(solution), pos, { gain: strikeGain(solution) });
    if (solution.timing === 'perfect') this.at('perfect', pos, { gain: 0.8 + 0.3 * solution.power01 });
    this.desk?.shots.stop('swell', 0.12);
    // Everybody holds their breath while the ball travels.
    this.duck(0.4, 0.3, Math.max(0.25, solution.flightTime), 0.6);
  }

  private outcome(o: KickOutcome): void {
    const s = this.state;
    for (const r of react({ outcome: o, shooter: s.shooter, pressure: s.pressure, training: s.training })) {
      // Woodwork already made them shout.
      if (r.cue === 'ooh' && o.hitPost) continue;
      this.crowd(r.cue, { gain: r.gain, delay: r.delay }, r.away);
    }
    if (s.training) return;
    const mine = this.human(s.shooter);
    const theirs = this.human(s.shooter === 'home' ? 'away' : 'home');
    // The score comments only the kicks that will be remembered.
    const big = s.matchPoint !== null || o.topCorner || o.style === 'panenka' || (o.kind === 'save' && o.touch === 'fingertip');
    if (big && (mine || theirs)) this.play((mine ? o.scored : !o.scored) || (mine && theirs) ? 'sting_goal' : 'sting_miss', { delay: 0.42 });
    this.duck(0.3, 0.6, o.scored ? 1.6 : 0.9, 1.4);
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
    if (beat.gain > 0.02) {
      if (now >= this.nextBeat) {
        this.play('heart', { gain: beat.gain, rate: 0.94 + 0.16 * this.state.pressure });
        this.nextBeat = Math.max(this.nextBeat, now - 0.1) + 60 / beat.bpm;
      }
    } else this.nextBeat = now + 0.25;
    const s = this.state;
    if (s.stage === 'ready' && !s.training && s.pressure > 0.55 && now >= this.nextBreath) {
      this.play('breath', { gain: ramp(0.5, 1, s.pressure), rate: 0.95 + 0.2 * s.pressure });
      this.nextBreath = now + 3.4 - 1.5 * s.pressure;
    }
  }

  private logo(): void {
    this.patiently('sting_logo', {});
    this.desk?.layers.hold('music_menu', this.desk.ctx.currentTime + STING_BARS);
  }

  // ── Playing ──

  private play(cue: CueName, o?: ShotOptions): boolean { return this.desk !== null && this.desk.ctx.state === 'running' && !this.host.hidden() && this.desk.shots.play(cue, o); }

  /** Play as soon as the file is here, unless the moment has passed. */
  private patiently(cue: CueName, o: ShotOptions): void {
    const desk = this.desk;
    if (!desk || this.play(cue, o)) return;
    const asked = desk.ctx.currentTime;
    void this.library.load(this.library.fileOf(cue)).then(() => { if (this.desk === desk && desk.ctx.currentTime - asked < PATIENCE) this.play(cue, o); });
  }

  /** A sound with a place in the world. */
  private at(cue: CueName, pos: Vec3, o: ShotOptions): void {
    if (!this.view) { this.play(cue, o); return; }
    placeAt(this.view, pos, this.place);
    this.play(cue, { ...o, pan: this.place.pan, gain: (o.gain ?? 1) * this.place.gain });
  }

  private crowd(cue: CueName, o: ShotOptions, away = false): void {
    if (!away) { this.play(cue, o); return; }
    this.play(cue, { ...o, dark: 2400, pan: this.view ? placeAt(this.view, AWAY_END, this.place).pan : 0 });
  }

  private duck(crowd: number, music: number, hold: number, release: number): void {
    this.desk?.mixer.duck('loops', crowd, hold, release);
    this.desk?.mixer.duck('music', music, hold, release);
  }

  // ── State ──

  private human(side: Side): boolean { return this.setup?.humans.includes(side) ?? false; }

  /** Alone, it is about the player; two humans, or none, always celebrate somebody. */
  private playerWon(): boolean {
    const setup = this.result?.setup ?? this.setup;
    const winner = this.result?.score.winner ?? this.state.winner;
    return setup?.humans.length !== 1 || winner === setup.humans[0];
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
