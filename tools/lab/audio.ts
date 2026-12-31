/**
 * Audio lab: the real simulation of a match drives the real audio engine without a picture, and the output of the engine is
 * rendered offline, sample by sample: no clock, no drop-outs, the same take every time. `window.lab.record(...)` returns 16-bit
 * stereo PCM and the time of every event.
 */
import { PerspectiveCamera } from 'three';
import clips from '../../public/models/clips.json';
import { ReactionDirector } from '../../src/animations';
import { createAudio } from '../../src/audio';
import { browserHost } from '../../src/audio/host';
import type { GameEvents, KickOutcome, KickOutcomeKind, KickSetup, MatchSetup, Settings, Side, TouchKind } from '../../src/core/contracts';
import { EventBus } from '../../src/core/EventBus';
import { defaultSettings } from '../../src/core/settings';
import type { FrameContext } from '../../src/engine/viewContracts';
import { MatchFlow } from '../../src/gameplay/MatchFlow';
import { TEAMS } from '../../src/tournaments/teams';

/** A kick to look for. What is not given does not matter. */
interface Wanted {
  shooter?: Side;
  kind?: KickOutcomeKind;
  top?: boolean;
  post?: boolean;
  touch?: TouchKind;
  /** The kick settles the shootout (true), or cannot settle it (false). */
  last?: boolean;
  winner?: Side;
}
/** What to play. */
interface Plan {
  /** Seconds of sound. */
  seconds: number;
  scene: 'menu' | 'match';
  /** Match entered at this kick, or at the first kick of the first match (from `seed` on) that answers `want`. */
  from?: number;
  want?: Wanted;
  stakes?: number;
  seed?: number;
  /** Side the listener plays; the simulation itself is always AI against AI. */
  human?: Side;
  settings?: Partial<Settings>;
  /** Seconds before the take that are played but not recorded: a match waits at the walk to the spot, the layers have to arrive. */
  lead?: number;
  /** Seconds of the take at the walk to the spot before the match goes on: the ground at rest. */
  rest?: number;
  /** Seconds that the kicker waits after the whistle, as a player does; the simulation shoots at once. */
  wait?: number;
  /** Interface events of a menu take: seconds of the take and name (`ui:logo`, `ui:click` …). */
  touches?: [number, 'ui:logo' | 'ui:studio' | 'ui:hover' | 'ui:click' | 'ui:confirm' | 'ui:back'][];
  /** Stand where the goalkeeper of the picture stands. */
  keeper?: boolean;
  /** Files that never arrive. */
  offline?: string[];
}
interface Take { rate: number; pcm: string; log: { t: number; event: string; note: string }[] }

const RATE = 44100;
/** Audio blocks of 128 samples between two frames: 57 frames per second. */
const FRAME = 6 * 128;
/** Lenses of the shooter and of the goalkeeper, as `src/camera/shots.ts` places them on a 16:9 picture. */
const LENS = { kicker: { at: [1.05, 1.5, 20.5], to: [0, 1.6, 0], fov: 24.6 }, keeper: { at: [-3, 3.35, -20], to: [0, 1.2, 0], fov: 14 } } as const;
const STATE = new Set<keyof GameEvents>(['match:start', 'match:kickSetup', 'match:score']);
const TOLD = ['match:start', 'match:stage', 'match:kickSetup', 'match:score', 'match:suddenDeath', 'match:decided', 'match:end', 'pressure:change', 'kick:runStart', 'kick:footstep', 'kick:feint', 'kick:strike',
  'kick:outcome', 'keeper:dive', 'keeper:touch', 'keeper:land', 'ball:post', 'ball:bounce', 'ball:net', 'world:whistle'] as const;

const setupOf = (seed: number, stakes: number): MatchSetup => ({
  mode: 'tournament', home: TEAMS[0]!, away: TEAMS[5]!, humans: [], difficulty: 'pro', stadium: 'caldera', firstShooter: 'home', seed, stakes,
});

/** Does this kick answer the wish? */
function answers(w: Wanted, kick: KickSetup, o: KickOutcome): boolean {
  return (w.shooter ?? kick.shooter) === kick.shooter && (w.kind ?? o.kind) === o.kind && (w.top ?? o.topCorner) === o.topCorner && (w.post ?? o.hitPost) === o.hitPost && (w.touch ?? o.touch) === o.touch;
}

/** Play matches in silence until one has the kick that is wanted. */
function find(w: Wanted, seed: number, stakes: number): { seed: number; from: number } {
  for (let s = seed; s < seed + 400; s++) {
    const bus = new EventBus();
    const flow = new MatchFlow({ setup: setupOf(s, stakes), bus, replays: () => false });
    const hits: number[] = [];
    let kick = flow.kick;
    bus.on('match:kickSetup', (k) => { kick = k; });
    bus.on('kick:outcome', (o) => { if (kick.index > 0 && answers(w, kick, o) && (w.last !== false || kick.matchPoint === null)) hits.push(kick.index); });
    bus.on('match:decided', (r) => { if (w.last) { const h = hits.pop(); hits.length = 0; if (h === kick.index && (w.winner ?? r.score.winner) === r.score.winner) hits.push(h); } });
    for (let i = 0; i < 60 * 900 && !flow.finished && (w.last || hits.length === 0); i++) flow.update(1 / 60);
    if (hits.length > 0) return { seed: s, from: hits[0]! };
  }
  throw new Error(`no such kick in 400 matches: ${JSON.stringify(w)}`);
}

/** Small repeatable luck: the same plan always gives the same take. */
function luck(seed: number): () => number {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** An offline context that the engine takes for a live one: running, and nobody can stop it. */
function studio(seconds: number): OfflineAudioContext {
  const ctx = new OfflineAudioContext(2, Math.ceil((seconds * RATE) / FRAME) * FRAME, RATE);
  const nothing = { value: () => Promise.resolve() };
  // `suspend` and `resume` of the prototype keep working: the lab uses them to stop the tape at every frame.
  Object.defineProperties(ctx, { state: { value: 'running' }, resume: nothing, suspend: nothing, close: nothing });
  return ctx;
}

async function record(plan: Plan): Promise<Take> {
  const lead = plan.lead ?? (plan.scene === 'match' ? 3 : 0);
  const ctx = studio(lead + plan.seconds);
  const bus = new EventBus();
  const settings = { ...defaultSettings('en'), ...plan.settings };
  let busy = 0;
  const count = <T>(job: Promise<T>): Promise<T> => { busy++; return job.finally(() => { busy--; }); };
  const real = browserHost();
  const audio = createAudio(bus, () => settings, {
    ...real, context: () => ctx as unknown as AudioContext, random: luck(plan.seed ?? 1),
    fetch: (file) => count(plan.offline?.some((f) => file.startsWith(f)) ? Promise.reject(new Error('offline')) : real.fetch(file)),
    decode: (c, data, rate) => count(real.decode(c, data, rate)),
  });
  void audio.unlock();
  const look = LENS[plan.keeper ? 'keeper' : 'kicker'];
  const camera = new PerspectiveCamera(look.fov, 16 / 9, 0.1, 400);
  camera.position.fromArray(look.at);
  camera.lookAt(...look.to);
  camera.updateMatrixWorld();
  const frame: FrameContext = { dt: 0, realDt: 0, time: 0, snapshot: null, camera, pressure: 0 };
  const log: Take['log'] = [];
  const now = (): number => ctx.currentTime - lead;
  let flow: MatchFlow | null = null;
  let heldUntil = 0;
  let decisive = false;
  let outcome: KickOutcome | null = null;
  let reaction = -1;
  const acting = new ReactionDirector(clips as unknown as ConstructorParameters<typeof ReactionDirector>[0]);
  const knees = { x: 0, y: 0, z: 0 };
  // The logo falls on the first screen, which has no music; the menu opens behind it.
  const logo = plan.touches?.[0]?.[1] === 'ui:logo';
  audio.setScene(logo ? 'splash' : plan.scene);
  if (plan.scene === 'match') {
    bus.emit('app:screen', { screen: 'match', from: 'title' });
    const stakes = plan.stakes ?? 0.2;
    const { seed, from } = plan.want ? find(plan.want, plan.seed ?? 1, stakes) : { seed: plan.seed ?? 5, from: plan.from ?? 0 };
    // The simulation speaks on its own bus. While it hurries to the kick we want, only the state reaches the engine.
    const inner = new EventBus();
    let live = false;
    const note = (event: string, p: object): void => {
      const e = p as Partial<KickSetup & KickOutcome & { stage: string; duration: number }>;
      if (live) log.push({ t: now(), event, note: [e.stage, e.kind, e.topCorner && 'top', e.hitPost && 'post', e.touch, e.shooter, e.matchPoint, e.pressure?.toFixed(2)].filter(Boolean).join(' ') });
    };
    const forward = <K extends keyof GameEvents>(k: K): void => { inner.on(k, (p) => { if (!live && !STATE.has(k)) return; note(k, p); bus.emit(k, k === 'match:start' && plan.human ? { ...p, humans: [plan.human] } : p); }); };
    for (const k of TOLD) forward(k);
    inner.on('match:stage', (e) => { if (live && e.stage === 'ready' && heldUntil === 0) heldUntil = ctx.currentTime + (plan.wait ?? 0); });
    inner.on('match:decided', () => { decisive = true; });
    inner.on('kick:outcome', (o) => { outcome = o; });
    flow = new MatchFlow({ setup: setupOf(seed, stakes), bus: inner, replays: () => true });
    for (let i = 0; i < 60 * 600 && from > 0 && (flow.kick.index < from || flow.stage !== 'walkup') && !flow.finished; i++) flow.update(1 / 60);
    live = true;
    if (from > 0) bus.emit('match:stage', { stage: flow.stage, duration: 1 });
    bus.on('kicker:slide', (e) => note('kicker:slide', e));
  }
  // Everything the scene wants is decoded before the tape runs.
  for (let calm = 0; calm < 5; calm = busy === 0 ? calm + 1 : 0) await new Promise((r) => { setTimeout(r, 60); });
  const touches = [...(plan.touches ?? [])];
  const step = (dt: number): void => {
    while (touches[0] && now() >= touches[0][0]) { const [, name] = touches.shift()!; log.push({ t: now(), event: name, note: '' }); bus.emit(name, {}); if (name === 'ui:logo') audio.setScene(plan.scene); }
    frame.dt = frame.realDt = dt;
    frame.time += dt;
    if (flow && ctx.currentTime >= lead + (plan.rest ?? 0) && ctx.currentTime >= heldUntil) {
      const before = flow.stage;
      flow.update(dt);
      frame.snapshot = flow.view;
      frame.pressure = flow.pressure;
      if (flow.stage === 'reaction' && before !== 'reaction') { acting.begin({ ...flow.view, outcome }, { importance: flow.pressure, decisive, seed: 3, celebration: decisive ? 'celebrate_kneeslide' : null }); reaction = 0; }
      if (flow.stage === 'reaction' && reaction >= 0) {
        const seconds = acting.slide(reaction, reaction + dt, knees);
        reaction += dt;
        if (seconds > 0) bus.emit('kicker:slide', { pos: { ...knees }, duration: seconds });
      }
    }
    audio.update(frame);
  };
  const { suspend, resume } = OfflineAudioContext.prototype;
  const frames = ctx.length / FRAME;
  const stop = (i: number): void => {
    void suspend.call(ctx, (i * FRAME) / RATE).then(async () => {
      step(FRAME / RATE);
      // Sounds that wait for a file, or for each other, get their turn. The tape is faster than any clock: it stands still for downloads.
      do await new Promise((r) => { if (busy > 0) setTimeout(r, 4); else void Promise.resolve().then(r); }); while (busy > 0);
      if (i + 1 < frames) stop(i + 1);
      void (resume as () => Promise<void>).call(ctx);
    });
  };
  stop(0);
  const tape = await ctx.startRendering();
  const skip = Math.round(lead * RATE);
  const pcm = new Int16Array((tape.length - skip) * 2);
  const l = tape.getChannelData(0), r = tape.getChannelData(1);
  for (let i = skip, k = 0; i < tape.length; i++) { pcm[k++] = Math.round(l[i]! * 32767); pcm[k++] = Math.round(r[i]! * 32767); }
  let text = '';
  const bytes = new Uint8Array(pcm.buffer);
  for (let k = 0; k < bytes.length; k += 32768) text += String.fromCharCode(...bytes.subarray(k, k + 32768));
  return { rate: RATE, pcm: btoa(text), log };
}

declare global { interface Window { lab?: { record: typeof record } } }
window.lab = { record };
