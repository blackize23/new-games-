/**
 * Audio lab: the real simulation of a match drives the real audio engine in real time, without a picture, and the output
 * of the engine is recorded. `window.lab.record(...)` returns 16-bit stereo PCM and the time of every event.
 */
import { createAudio } from '../../src/audio';
import { browserHost } from '../../src/audio/host';
import type { GameEvents, MatchSetup, Settings, Side } from '../../src/core/contracts';
import { EventBus } from '../../src/core/EventBus';
import { defaultSettings } from '../../src/core/settings';
import type { FrameContext } from '../../src/engine/viewContracts';
import { MatchFlow } from '../../src/gameplay/MatchFlow';
import { TEAMS } from '../../src/tournaments/teams';

/** What to play. */
interface Plan {
  /** Seconds of sound. */
  seconds: number;
  /** `menu`, or a match entered at kick `from`. */
  scene: 'menu' | 'match';
  from?: number;
  stakes?: number;
  seed?: number;
  /** Side the listener plays; the simulation itself is always AI against AI. */
  human?: Side;
  settings?: Partial<Settings>;
}
interface Take { rate: number; pcm: string; log: { t: number; event: string; note: string }[] }

const TAP = `registerProcessor('tap', class extends AudioWorkletProcessor {
  process([input]) { if (input[0]) this.port.postMessage([input[0].slice(), (input[1] ?? input[0]).slice()]); return true; } });`;
/** Behind the kicker, looking at the goal. */
const VIEW = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -2.2, -21, 1];
const LOGGED: (keyof GameEvents)[] = ['match:stage', 'match:kickSetup', 'kick:runStart', 'kick:strike', 'kick:outcome', 'ball:post', 'ball:net', 'keeper:touch', 'world:whistle', 'match:end'];

async function record(plan: Plan): Promise<Take> {
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' })));
  const tap = new AudioWorkletNode(ctx, 'tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
  const blocks: [Float32Array, Float32Array][] = [];
  let recording = false;
  tap.port.onmessage = (e: MessageEvent<[Float32Array, Float32Array]>) => { if (recording) blocks.push(e.data); };
  const out = ctx.createGain();
  out.connect(tap).connect(ctx.destination);
  Object.defineProperty(ctx, 'destination', { value: out });

  const bus = new EventBus();
  const settings = { ...defaultSettings('en'), ...plan.settings };
  const audio = createAudio(bus, () => settings, { ...browserHost(), context: () => ctx });
  await audio.unlock();
  const frame = { dt: 1 / 60, realDt: 1 / 60, time: 0, snapshot: null, pressure: 0, camera: { matrixWorldInverse: { elements: VIEW } } } as unknown as FrameContext;
  const log: Take['log'] = [];
  let flow: MatchFlow | null = null;
  if (plan.scene === 'match') {
    // The simulation speaks on its own bus. While it hurries to the kick we want, only the state reaches the engine.
    const inner = new EventBus();
    let live = false;
    let t0 = 0;
    const STATE = new Set<keyof GameEvents>(['match:start', 'match:kickSetup', 'match:score']);
    const forward = <K extends keyof GameEvents>(k: K): void => { inner.on(k, (p) => { if (live || STATE.has(k)) bus.emit(k, k === 'match:start' && plan.human ? { ...p, humans: [plan.human] } : p); }); };
    for (const k of ['match:start', 'match:stage', 'match:kickSetup', 'match:score', 'match:suddenDeath', 'match:end', 'pressure:change', 'kick:runStart', 'kick:footstep', 'kick:feint', 'kick:strike', 'kick:outcome',
      'keeper:dive', 'keeper:touch', 'keeper:land', 'ball:post', 'ball:bounce', 'ball:net', 'world:whistle'] as const) forward(k);
    for (const k of LOGGED) inner.on(k, (p) => {
      const e = p as { stage?: string; kind?: string; shooter?: string; matchPoint?: string | null; pressure?: number };
      if (live) log.push({ t: ctx.currentTime - t0, event: k, note: [e.stage, e.kind, e.shooter, e.matchPoint, e.pressure?.toFixed(2)].filter(Boolean).join(' ') });
    });
    const setup: MatchSetup = {
      mode: 'tournament', home: TEAMS[0]!, away: TEAMS[5]!, humans: [], difficulty: 'pro', stadium: 'caldera', firstShooter: 'home', seed: plan.seed ?? 5, stakes: plan.stakes ?? 0.2,
    };
    flow = new MatchFlow({ setup, bus: inner, replays: () => true });
    const from = plan.from ?? 0;
    for (let i = 0; i < 60 * 600 && from > 0 && (flow.kick.index < from || flow.stage !== 'walkup') && !flow.finished; i++) flow.update(1 / 60);
    live = true;
    t0 = ctx.currentTime;
    if (from > 0) bus.emit('match:stage', { stage: flow.stage, duration: 1 });
  }
  recording = true;
  audio.setScene(plan.scene);
  const start = ctx.currentTime;
  let last = start;
  await new Promise<void>((done) => {
    const timer = setInterval(() => {
      const now = ctx.currentTime;
      const dt = Math.min(0.1, now - last);
      last = now;
      flow?.update(dt);
      audio.update({ ...frame, dt, snapshot: flow?.view ?? null, pressure: flow?.pressure ?? 0 });
      if (now - start > plan.seconds) { clearInterval(timer); done(); }
    }, 12);
  });
  recording = false;
  audio.dispose();
  const n = blocks.reduce((s, b) => s + b[0].length, 0);
  const pcm = new Int16Array(n * 2);
  let i = 0;
  for (const [l, r] of blocks) for (let k = 0; k < l.length; k++) { pcm[i++] = Math.round(l[k]! * 32767); pcm[i++] = Math.round(r[k]! * 32767); }
  let text = '';
  const bytes = new Uint8Array(pcm.buffer);
  for (let k = 0; k < bytes.length; k += 32768) text += String.fromCharCode(...bytes.subarray(k, k + 32768));
  return { rate: ctx.sampleRate, pcm: btoa(text), log };
}

declare global { interface Window { lab?: { record: typeof record } } }
window.lab = { record };
