/**
 * The mind of the stands: turns match events and pressure into moods for three groups (home, neutral, away). It knows
 * nothing about drawing: the shaders read its arrays.
 */
import type { KickOutcome, KickSetup, KickSnapshot, MatchSetup, MatchStage, ScreenId, Side } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import { beat, SONG, span } from '../ceremony/score';
import { TUNING } from '../gameplay/tuning';
import { ACT_STRIDE, ACTS, writeMood, type MoodName } from './moods';

/** Pressure of a kick that nobody will remember. */
const LIGHT = 0.15;

/** Groups of supporters. */
export const HOME = 0, NEUTRAL = 1, AWAY = 2;
type Group = typeof HOME | typeof NEUTRAL | typeof AWAY;
const GROUPS: readonly Group[] = [HOME, NEUTRAL, AWAY];

/** Numbers of a mood in the act table. */
export const MOOD_SIZE = ACTS * ACT_STRIDE;

/** How news travels: seconds per metre from the goal and spread of reaction times, s. */
interface Spread { perMetre: number; spread: number }
const AT_ONCE: Spread = { perMetre: 0.002, spread: 0.3 };
/** Joy: whoever stands behind the goal is in the air before the net stops moving, and the wave runs outwards from there. */
const RIPPLE: Spread = { perMetre: 1 / 160, spread: 0.08 };
const SINKING: Spread = { perMetre: 1 / 130, spread: 0.45 };
const DRIFT: Spread = { perMetre: 0, spread: 1.7 };

/** Seconds to go from one gesture to the next: usually, and when a goal throws the arms up. */
export const TURN = { usual: 0.34, burst: 0.13 } as const;
/** Height of the leaps after a goal without weight, m. */
export const LIGHT_LEAP = 0.42;
/** The first seconds of joy, from a kick without weight to the one that decides: height of the leaps, m, how long they go on, s, and share of the people that leave the ground. */
const BURST = { height: [LIGHT_LEAP, 0.66], time: [1.5, 4.2], share: [0.6, 0.92] } as const;
/** How much of the time that a freeze or slow motion takes from the picture the news and the leaps do not lose. */
const HURRY = 0.6;
/** Longest frame that counts for it, s: a longer one is somebody settling the scene. */
const FRAME = 0.1;
/** Numbers per group in `burst`. */
const BURST_SIZE = 4;

const lerp = (r: readonly [number, number], k: number): number => r[0] + (r[1] - r[0]) * k;

/** Stakes from which the teams are welcomed with a card mosaic, whatever is played for. */
const TIFO_STAKES = 0.85;

/** Seconds of each part of the moods that follow each other. */
const TIMES = { erupt: 2.6, roar: 2.2, groan: 3, training: 2.5 } as const;
/** Program of the home end while nobody plays. */
const REHEARSAL: readonly { mood: MoodName; time: number; energy: number }[] = [
  { mood: 'chant', time: 13, energy: 0.6 }, { mood: 'spur', time: 7, energy: 0.6 }, { mood: 'anthem', time: 12, energy: 0.6 }, { mood: 'party', time: 9, energy: 0.35 },
];
/** Mexican wave: laps of the ground per second, half-width in radians and rest between two of them, s. */
const WAVE = { speed: (Math.PI * 2) / 13, width: 0.3, every: 24, first: 5 } as const;

/** What the end of the champions does from a second of their song on. `leap` is how high they jump as it begins, 0..1. */
interface Verse { at: number; mood: MoodName; energy: number; leap: number; flashes: number; phones: number; tifo: number }
const verse = (at: number, mood: MoodName, energy: number, leap: number, flashes: number, phones = 0, tifo = 0): Verse => ({ at, mood, energy, leap, flashes, phones, tifo });
/** The whole song in the stands. Flashes above 1 are for the moments that everybody wants to keep. */
const SONGBOOK: readonly Verse[] = [
  verse(0, 'erupt', 1, 1, 1), verse(SONG.second, 'party', 1, 0, 0.8), verse(SONG.push, 'party', 1, 0, 0.8), verse(SONG.lead, 'erupt', 1, 0.7, 1.4),
  verse(SONG.answer, 'roar', 1, 0.5, 15), verse(span('walk').at, 'anthem', 0.8, 0, 1, 0.35), verse(SONG.fill, 'vigil', 0.9, 0, 4, 1),
  verse(SONG.drop, 'erupt', 1, 1, 10, 0, 1), verse(beat(8), 'party', 1, 0, 4, 0, 1), verse(beat(14), 'party', 1, 0, 4),
  verse(SONG.turn, 'erupt', 1, 1, 8), verse(beat(25), 'party', 1, 0, 4), verse(SONG.anthem, 'erupt', 1, 0.8, 5), verse(beat(40), 'party', 1, 0, 1.2),
  verse(SONG.last, 'anthem', 1, 0, 0.8, 0.25), verse(SONG.finale, 'erupt', 1, 1, 6), verse(SONG.close, 'party', 0.8, 0, 1), verse(SONG.end + 4, 'anthem', 0.8, 0, 0.5, 0.25),
];
/** A verse that began longer ago than this is not news: whoever arrives now finds them at it, s. */
const LATE = 0.5;

interface Follow { at: number; mood: MoodName; energy: number }

/** Smooth levels that the props follow. */
export interface Levels {
  /** How high the flags fly, per group. */
  readonly flags: Float32Array;
  /** Open mouths, per group. */
  readonly voice: Float32Array;
  /** Faces, per group: -1 grief, 1 joy. */
  readonly joy: Float32Array;
  /** Part of the heads that follow the ball; the others look at a neighbour or away. */
  heed: number;
  /** Phone torches, camera flashes and card mosaic, 0..1. */
  phones: number;
  flashes: number;
  tifo: number;
  /** Mexican wave: angle around the pitch, half-width, strength. */
  readonly wave: Float32Array;
}

const FLAG_LEVEL: Readonly<Record<MoodName, number>> = {
  idle: 0.35, chant: 0.85, anthem: 1, jeer: 0.45, spur: 0.7, hush: 0.08, vigil: 0.1, rise: 0.05, erupt: 1, party: 1, roar: 0.9, applause: 0.5, groan: 0.04, broken: 0,
};
const VOICE_LEVEL: Readonly<Record<MoodName, number>> = {
  idle: 0.1, chant: 0.8, anthem: 0.75, jeer: 0.9, spur: 0.5, hush: 0, vigil: 0.05, rise: 0.25, erupt: 1, party: 0.85, roar: 1, applause: 0.35, groan: 0.55, broken: 0,
};

const JOY_LEVEL: Readonly<Record<MoodName, number>> = {
  idle: 0.35, chant: 0.7, anthem: 0.5, jeer: -0.5, spur: 0.5, hush: -0.08, vigil: -0.45, rise: -0.1, erupt: 1, party: 1, roar: 0.9, applause: 0.7, groan: -1, broken: -1,
};

/** State machine of the public. */
export class CrowdDirector {
  /** Acts of every group: the current mood and the one it comes from. */
  readonly acts = new Float32Array(GROUPS.length * 2 * MOOD_SIZE);
  /** Per group: start of the current mood, seconds per metre, spread, energy. */
  readonly news = new Float32Array(GROUPS.length * 4);
  /** Per group: height of the leaps, how long they last, share that leaps, stillness 0..1. */
  readonly burst = new Float32Array(GROUPS.length * BURST_SIZE);
  readonly levels: Levels = { flags: new Float32Array(3), voice: new Float32Array(3), joy: new Float32Array(3), heed: 0.45, phones: 0, flashes: 0, tifo: 0, wave: new Float32Array(3) };
  /** Group that lights smoke, -1 for none, and when it did. */
  smokeBy = -1;
  smokeAt = -1e3;

  private readonly mood: MoodName[] = ['idle', 'idle', 'idle'];
  private readonly next: (Follow | null)[] = [null, null, null];
  private readonly undo: (() => void)[];
  private time = 0;
  private stage: MatchStage | null = null;
  private setup: MatchSetup | null = null;
  private kick: KickSetup | null = null;
  private outcome: KickOutcome | null = null;
  private replayed = false;
  private tifo = 0;
  private phones = 0;
  private flashes = 0;
  private program = 0;
  private nextWave: number = WAVE.first;
  private waveStart = -1;
  /** Verse of the champions' song that the stands are at, -1 outside of their ceremony. */
  private verse = -1;

  constructor(bus: EventBus) {
    this.undo = [
      bus.on('match:start', (s) => { this.setup = s; this.outcome = null; }),
      bus.on('match:kickSetup', (k) => { this.kick = k; this.outcome = null; }),
      bus.on('match:stage', (e) => this.enter(e.stage)),
      bus.on('kick:runStart', () => { if (!this.setup) this.hold(); }),
      bus.on('kick:outcome', (o) => this.hear(o)),
      bus.on('app:screen', (e) => this.follow(e.screen, e.from ?? 'title')),
    ];
    for (const g of GROUPS) { writeMood('idle', 0.5, this.acts, g * 2 * MOOD_SIZE); writeMood('idle', 0.5, this.acts, (g * 2 + 1) * MOOD_SIZE); }
    this.news.fill(0);
    for (const g of GROUPS) this.news[g * 4] = -1e3;
    this.rehearse();
  }

  /** Current mood of a group. */
  moodOf(group: Group): MoodName { return this.mood[group]!; }

  /** Advance to `time`, the clock that also drives the shaders. `realDt` is the length of the frame without freezes and slow motion, `song` the second of the champions' song. */
  update(dt: number, time: number, pressure: number, snapshot: KickSnapshot | null, realDt: number = dt, song: number | null = null): void {
    // A new match or a lab may set the clock back.
    if (time < this.time) this.rewind(time - this.time);
    this.time = time;
    if (song !== null && this.stage === 'trophy') this.sing(song); else this.verse = -1;
    for (const g of GROUPS) {
      const f = this.next[g];
      if (f && time >= f.at) { this.next[g] = null; this.set(g, f.mood, f.energy, DRIFT); }
    }
    if (this.stage === null && !this.setup && time >= this.programEnd) this.rehearse();
    if (this.stage === 'replay' && this.outcome && !this.replayed && snapshot?.outcome) { this.replayed = true; this.react(this.outcome); }
    this.moveWave(time);
    const lost = Math.min(FRAME, Math.max(0, realDt - dt)) * HURRY;
    const l = this.levels, { burst } = this, soft = 1 - Math.exp(-dt / 0.5), calm = 1 - Math.exp(-dt / 0.45);
    const silence = this.silence;
    for (const g of GROUPS) {
      const m = this.mood[g]!, b = g * BURST_SIZE, wild = burst[b]! > 0;
      if (wild) this.news[g * 4]! -= lost;
      burst[b + 3]! += wild ? -burst[b + 3]! : (silence - burst[b + 3]!) * calm;
      const quick = 1 - Math.exp(-(wild ? dt + lost : dt) / (wild ? 0.07 : 0.18));
      l.flags[g]! += (FLAG_LEVEL[m] - l.flags[g]!) * (wild ? quick : 1 - Math.exp(-dt / 0.3));
      l.joy[g]! += (JOY_LEVEL[m] - l.joy[g]!) * quick;
      l.voice[g]! += (VOICE_LEVEL[m] - l.voice[g]!) * quick;
    }
    const tense = this.stage === 'ready' || this.stage === 'walkup' ? Math.max(0, (pressure - 0.45) / 0.45) : 0;
    l.heed += (this.heed - l.heed) * calm;
    l.phones += (Math.max(this.phones, Math.min(1, tense)) - l.phones) * soft;
    l.flashes += (this.flashes - l.flashes) * (1 - Math.exp(-dt / 0.18));
    l.tifo += (this.tifo - l.tifo) * (1 - Math.exp(-dt / 0.32));
    if (l.tifo < 0.004 && this.tifo === 0) l.tifo = 0;
  }

  /** How still the stands are: the heavier the kick, the deeper the silence. */
  private get silence(): number {
    if (this.stage === 'ready') return 0.35 + 0.65 * this.weight;
    return this.stage === 'live' && !this.outcome ? 0.5 + 0.5 * this.weight : 0;
  }

  /** Attention that the stage asks for. A third of the heads always has something else to look at while nothing happens. */
  private get heed(): number {
    if (this.stage === 'live' || this.stage === 'reaction' || this.stage === 'replay') return 1;
    return this.stage === 'ready' ? 0.62 + 0.3 * this.weight : 0.45;
  }

  /**
   * The ceremony of the champions belongs to the end behind the goal, which is in every picture of it. When the visitors have won, the
   * shirts of both sides are to be exchanged: a final has no home.
   */
  get guestsCrowned(): boolean { return this.verse >= 0 && this.winner === AWAY; }

  /** Stop listening. */
  dispose(): void { for (const u of this.undo) u(); }

  private programEnd = 0;

  /** Nobody plays: the home end sings its repertoire. */
  private rehearse(): void {
    const p = REHEARSAL[this.program++ % REHEARSAL.length]!;
    this.setup = null; this.kick = null; this.stage = null; this.outcome = null;
    this.next.fill(null);
    this.programEnd = this.time + p.time;
    this.set(HOME, p.mood, p.energy, DRIFT);
    this.set(NEUTRAL, 'idle', 0.5, DRIFT);
    this.set(AWAY, this.program % 2 === 0 ? 'chant' : 'idle', 0.4, DRIFT);
    this.tifo = 0; this.phones = 0.25; this.flashes = 0.35;
  }

  /** Training or a match about to start. */
  private clear(): void {
    this.setup = null; this.stage = null; this.outcome = null; this.kick = null;
    this.programEnd = Infinity;
    this.next.fill(null);
    this.phones = 0; this.flashes = 0.1; this.tifo = 0;
    this.set(HOME, 'spur', 0.3, DRIFT);
    this.set(NEUTRAL, 'idle', 0.4, DRIFT);
    this.set(AWAY, 'idle', 0.4, DRIFT);
  }

  /** The settings may open over a match that is only paused: whoever is in the middle of one stays in it. */
  private follow(screen: ScreenId, from: ScreenId): void {
    const live = LIVE_SCREENS.has(screen);
    if (this.stage !== null && (screen === 'settings' || (from === 'settings' && live))) return;
    if (!live) this.rehearse(); else if (!LIVE_SCREENS.has(from)) this.clear();
  }

  /**
   * A crowd born in the middle of a match is told how the kick ended before it has heard of any stage: old news, so it
   * takes the mood that is left of it without the burst.
   */
  private hear(o: KickOutcome): void {
    this.outcome = o;
    if (this.stage === null) this.settle(); else this.react(o);
  }

  private get shooter(): Group { return this.groupOf(this.kick?.shooter ?? 'home'); }
  private get pressure(): number { return this.kick?.pressure ?? 0.1; }
  /** 0 for a kick without consequences, 1 from the pressure at which the whole game treats a kick as decisive. */
  private get weight(): number { return Math.min(1, Math.max(0, (this.pressure - LIGHT) / (TUNING.pressure.decisive - LIGHT))); }
  private groupOf(side: Side): Group { return side === 'home' ? HOME : AWAY; }

  private enter(stage: MatchStage): void {
    this.stage = stage;
    this.verse = -1;
    const us = this.shooter, them = us === HOME ? AWAY : HOME, p = this.pressure;
    const decisive = p >= TUNING.pressure.decisive;
    this.flashes = stage === 'live' || stage === 'intro' || stage === 'trophy' ? 1 : stage === 'reaction' || stage === 'final' ? 0.8 : 0.15;
    this.phones = stage === 'trophy' ? 0.7 : 0;
    switch (stage) {
      case 'intro':
        this.tifo = (this.setup?.stakes ?? 0) >= TIFO_STAKES ? 1 : 0;
        this.set(HOME, 'anthem', 0.8, DRIFT);
        this.set(AWAY, 'anthem', 0.8, DRIFT);
        this.set(NEUTRAL, 'applause', 0.5, DRIFT);
        break;
      case 'walkup':
        // One mosaic more when a kick can end it all.
        this.tifo = decisive && (this.kick?.matchPoint ?? null) !== null && us === HOME ? 1 : 0;
        this.set(us, decisive ? 'anthem' : 'spur', 0.4 + 0.5 * p, DRIFT);
        this.set(them, 'jeer', 0.4 + 0.5 * p, DRIFT);
        this.set(NEUTRAL, decisive ? 'hush' : 'idle', 0.5, DRIFT);
        break;
      case 'ready':
        this.tifo = 0;
        this.set(us, decisive ? 'vigil' : 'hush', 0.3 + 0.7 * p, DRIFT);
        this.set(them, decisive ? 'vigil' : p > 0.3 ? 'hush' : 'jeer', 0.3 + 0.4 * p, DRIFT);
        this.set(NEUTRAL, p > 0.35 ? 'hush' : 'idle', 0.4, DRIFT);
        break;
      case 'live': this.hold(); break;
      case 'reaction': break;
      case 'replay':
        // The screen goes back in time and the stands with it.
        this.replayed = false;
        this.next.fill(null);
        for (const g of GROUPS) this.set(g, 'rise', 0.6, AT_ONCE);
        break;
      case 'between': this.settle(); break;
      case 'final':
      case 'trophy': this.finish(); break;
    }
  }

  /** Everybody holds their breath. */
  private hold(): void {
    this.next.fill(null);
    for (const g of GROUPS) this.set(g, 'rise', 0.4 + 0.6 * this.pressure, AT_ONCE);
  }

  private react(o: KickOutcome): void {
    const us = this.shooter, them = us === HOME ? AWAY : HOME;
    const training = !this.setup;
    const e = training ? 0.35 : 0.5 + 0.5 * this.pressure, w = training ? 0 : this.weight;
    if (o.scored) {
      this.set(us, 'erupt', e, RIPPLE);
      this.leap(us, w, 1);
      this.then(us, TIMES.erupt + e + 2.4 * w, 'party', e + 0.3 * w);
      this.set(them, 'groan', e, SINKING);
      this.then(them, TIMES.groan, 'broken', 0.3);
      // Whoever came only to watch jumps too when it ends here.
      this.set(NEUTRAL, us === HOME ? (w >= 1 ? 'erupt' : 'roar') : 'applause', e, RIPPLE);
      if (us === HOME) this.leap(NEUTRAL, w, 0.7);
      this.then(NEUTRAL, TIMES.roar + e + 2 * w, 'applause', 0.5);
      if (!training && e > 0.55) { this.smokeBy = us; this.smokeAt = this.time; }
    } else {
      const stopped = o.kind === 'save';
      this.set(us, 'groan', e, SINKING);
      this.then(us, TIMES.groan, stopped ? 'idle' : 'spur', 0.4);
      this.set(them, stopped ? 'roar' : 'erupt', stopped ? e : e * 0.8, RIPPLE);
      this.leap(them, w, 0.7);
      this.then(them, TIMES.roar + e, 'chant', e);
      this.set(NEUTRAL, stopped ? 'applause' : 'groan', e, SINKING);
      this.then(NEUTRAL, TIMES.roar + 1, 'idle', 0.5);
    }
    if (training) for (const g of GROUPS) this.then(g, TIMES.training, g === HOME ? 'spur' : 'idle', 0.3);
  }

  /** Between two kicks: whoever has a reason sings. */
  private settle(): void {
    const us = this.shooter, them = us === HOME ? AWAY : HOME, scored = this.outcome?.scored ?? false;
    const p = this.pressure;
    this.set(scored ? us : them, 'chant', 0.45 + 0.5 * p, DRIFT);
    this.set(scored ? them : us, scored ? 'broken' : p > 0.5 ? 'hush' : 'idle', 0.4, DRIFT);
    this.set(NEUTRAL, 'applause', 0.35, DRIFT);
  }

  private get winner(): Group {
    const us = this.shooter, scored = this.outcome?.scored ?? true;
    return scored ? us : us === HOME ? AWAY : HOME;
  }

  /** Follow the champions' song, from any second of it. */
  private sing(t: number): void {
    let i = 0;
    while (i + 1 < SONGBOOK.length && SONGBOOK[i + 1]!.at <= t) i++;
    if (i === this.verse) return;
    const first = this.verse < 0, v = SONGBOOK[i]!, fresh = t - v.at < LATE;
    this.verse = i;
    this.next.fill(null);
    this.set(HOME, v.mood, v.energy, fresh ? RIPPLE : DRIFT);
    this.set(NEUTRAL, v.mood === 'vigil' ? 'hush' : v.mood, v.energy * 0.8, fresh ? RIPPLE : DRIFT);
    if (first) this.set(AWAY, 'broken', 0.3, DRIFT);
    if (v.leap > 0 && fresh) { this.leap(HOME, v.leap, 1); this.leap(NEUTRAL, v.leap, 0.75); }
    this.flashes = v.flashes; this.phones = v.phones; this.tifo = v.tifo;
    if (v.leap === 1 && fresh) { this.smokeBy = HOME; this.smokeAt = this.time; }
  }

  private finish(): void {
    const won = this.winner;
    this.next.fill(null);
    this.set(won, 'party', 1, DRIFT);
    this.set(won === HOME ? AWAY : HOME, 'broken', 0.3, DRIFT);
    this.set(NEUTRAL, won === HOME ? 'party' : 'applause', 0.6, DRIFT);
    this.smokeBy = won; this.smokeAt = this.time;
    this.tifo = this.stage === 'trophy' && won === HOME ? 1 : 0;
  }

  /** Everybody into the air for the first seconds of the mood that has just begun. `part` tones it down. */
  private leap(g: Group, weight: number, part: number): void {
    const { burst } = this, b = g * BURST_SIZE;
    burst[b] = lerp(BURST.height, weight) * part; burst[b + 1] = lerp(BURST.time, weight) * part; burst[b + 2] = lerp(BURST.share, weight) * part;
  }

  private then(g: Group, after: number, mood: MoodName, energy: number): void { this.next[g] = { at: this.time + after, mood, energy }; }

  private set(g: Group, mood: MoodName, energy: number, by: Spread): void {
    const { acts, news } = this;
    const now = g * 2 * MOOD_SIZE;
    if (mood !== this.mood[g]) {
      acts.copyWithin(now + MOOD_SIZE, now, now + MOOD_SIZE);
      news[g * 4] = this.time; news[g * 4 + 1] = by.perMetre; news[g * 4 + 2] = by.spread;
    }
    news[g * 4 + 3] = energy;
    this.burst[g * BURST_SIZE] = 0;
    writeMood(mood, energy, acts, now);
    this.mood[g] = mood;
  }

  private moveWave(time: number): void {
    const w = this.levels.wave;
    const quiet = this.stage === null || this.stage === 'between' || this.stage === 'final' || this.stage === 'trophy';
    if (this.waveStart < 0 && quiet && time >= this.nextWave) this.waveStart = time;
    if (this.waveStart < 0) { w[2] = 0; return; }
    const lap = (time - this.waveStart) * WAVE.speed;
    if (lap > Math.PI * 2 || !quiet) { this.waveStart = -1; this.nextWave = time + WAVE.every; }
    // Starts at the home end, in the back of the ring (angle -PI).
    w[0] = lap - Math.PI; w[1] = WAVE.width;
    w[2] = Math.min(1, lap * 2, Math.max(0, (Math.PI * 2 - lap) * 2));
  }

  private rewind(by: number): void {
    for (const g of GROUPS) { this.news[g * 4]! += by; const f = this.next[g]; if (f) f.at += by; }
    this.programEnd += by; this.smokeAt += by; this.nextWave += by;
    if (this.waveStart >= 0) this.waveStart = Math.max(0, this.waveStart + by);
  }
}

/** Screens with a ball in play. */
const LIVE_SCREENS: ReadonlySet<ScreenId> = new Set<ScreenId>(['match', 'training', 'results']);
