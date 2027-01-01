import type { Clip, CueName, Library } from './library';
import { CUE_SPECS, gainOf } from './mix';
import type { Mixer } from './mixer';

/** Most short sounds at once; beyond that the oldest one ends. */
export const MAX_VOICES = 26;
/** Fade that hides a stolen or stopped voice, seconds. */
const STEAL = 0.02;
/** Time constants of a shot that enters half way, and of one that is let go. */
const RISE = 0.07;
const DIE = 0.3;

/** Options of one shot. */
export interface ShotOptions {
  /** Linear gain over the level of the desk. */
  gain?: number;
  /** −1 left … 1 right. */
  pan?: number;
  rate?: number;
  /** Seconds from now. */
  delay?: number;
  /** Low-pass in Hz: distance, or memory. */
  dark?: number;
  /** Enter the recording this many seconds in, with a short rise instead of its own attack. */
  from?: number;
  /** Let it die away after so many seconds. */
  until?: number;
  /** How fast it dies then: a time constant in seconds. */
  die?: number;
}

interface Voice { cue: CueName; source: AudioBufferSourceNode; amp: GainNode; nodes: AudioNode[]; ended: boolean }

/** Plays short sounds with variation and limits. Nodes live as long as the sound. */
export class Shots {
  private readonly voices: Voice[] = [];
  private readonly times = new Map<CueName, number>();
  private readonly clip: Clip = { buffer: null, start: 0, length: 0 };

  constructor(private readonly ctx: BaseAudioContext, private readonly mixer: Mixer, private readonly library: Library, private readonly random: () => number) {}

  /** Sounds in the air. */
  get active(): number { return this.voices.length; }

  /** Play a cue. Returns false when it is too soon, or its file is not here. */
  play(cue: CueName, o: ShotOptions = {}): boolean {
    const spec = CUE_SPECS[cue];
    const at = this.ctx.currentTime + (o.delay ?? 0);
    if (at - (this.times.get(cue) ?? -Infinity) < spec.gap) return false;
    const clip = this.library.pick(cue, this.clip);
    if (!clip) return false;
    this.times.set(cue, at);
    this.makeRoom(cue, spec.voices);
    const source = this.ctx.createBufferSource();
    source.buffer = clip.buffer;
    // The scratch object must not keep a whole sprite in memory after the match.
    clip.buffer = null;
    source.playbackRate.value = (o.rate ?? 1) * (1 + (this.random() * 2 - 1) * spec.vary);
    const amp = this.ctx.createGain();
    const level = gainOf(spec.db + (this.random() * 2 - 1) * (spec.vary ? 0.8 : 0)) * (o.gain ?? 1);
    const from = Math.min(o.from ?? 0, clip.length);
    amp.gain.value = from > 0 ? 0 : level;
    if (from > 0) amp.gain.setTargetAtTime(level, at, RISE);
    if (o.until !== undefined) amp.gain.setTargetAtTime(0, at + o.until, o.die ?? DIE);
    const nodes: AudioNode[] = [source, amp];
    let tail: AudioNode = source.connect(amp);
    if (o.dark) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = o.dark;
      tail = tail.connect(filter);
      nodes.push(filter);
    }
    // Old Safari has no stereo panner: the sound stays in the middle.
    if (o.pan && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = o.pan;
      tail = tail.connect(panner);
      nodes.push(panner);
    }
    tail.connect(this.mixer.input(spec.bus));
    const voice: Voice = { cue, source, amp, nodes, ended: false };
    source.onended = () => this.forget(voice);
    source.start(at, clip.start + from, clip.length - from);
    this.voices.push(voice);
    return true;
  }

  /** Fade a cue out wherever it is playing. */
  stop(cue: CueName, fade = 0.08): void {
    for (const v of this.voices) if (v.cue === cue) this.end(v, fade);
  }

  dispose(): void { for (const v of [...this.voices]) { v.source.onended = null; v.source.stop(); this.forget(v); } }

  private makeRoom(cue: CueName, limit: number): void {
    let same = 0;
    for (let i = this.voices.length - 1; i >= 0; i--) {
      const v = this.voices[i]!;
      if (v.cue === cue && !v.ended && ++same >= limit) this.end(v, STEAL);
    }
    if (this.voices.length >= MAX_VOICES) this.end(this.voices.find((v) => !v.ended) ?? this.voices[0]!, STEAL);
  }

  private end(v: Voice, fade: number): void {
    if (v.ended) return;
    v.ended = true;
    const now = this.ctx.currentTime;
    v.amp.gain.setTargetAtTime(0, now, fade / 4);
    v.source.stop(now + fade * 1.5);
  }

  private forget(v: Voice): void {
    const i = this.voices.indexOf(v);
    if (i >= 0) this.voices.splice(i, 1);
    for (const n of v.nodes) n.disconnect();
  }
}
