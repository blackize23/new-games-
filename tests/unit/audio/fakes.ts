import type { AudioHost } from '../../../src/audio/host';
import type { Settings } from '../../../src/core/contracts';
import { defaultSettings } from '../../../src/core/settings';

/** AudioParam that jumps to its target and remembers every request. */
export class FakeParam {
  value = 0;
  readonly calls: { target: number; at: number; tau: number }[] = [];
  setTargetAtTime(target: number, at: number, tau: number): void { this.calls.push({ target, at, tau }); this.value = target; }
  /** Points of the ramps, in order. */
  readonly ramps: { value: number; at: number }[] = [];
  setValueAtTime(value: number, at: number): void { this.ramps.push({ value, at }); }
  linearRampToValueAtTime(value: number, at: number): void { this.ramps.push({ value, at }); }
  cancelScheduledValues(): void { this.calls.length = 0; }
}

/** One node type for everything: records its connections and playback. */
export class FakeNode {
  readonly gain = new FakeParam();
  readonly pan = new FakeParam();
  readonly frequency = new FakeParam();
  readonly Q = new FakeParam();
  readonly playbackRate = new FakeParam();
  readonly threshold = new FakeParam();
  readonly knee = new FakeParam();
  readonly ratio = new FakeParam();
  readonly attack = new FakeParam();
  readonly release = new FakeParam();
  readonly to: FakeNode[] = [];
  buffer: FakeBuffer | null = null;
  curve: Float32Array | null = null;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  type = '';
  started: { at: number; offset: number; length: number } | null = null;
  stopped = false;
  onended: (() => void) | null = null;
  constructor(readonly kind: string) {}
  connect(n: FakeNode): FakeNode { this.to.push(n); return n; }
  disconnect(): void { this.to.length = 0; }
  start(at = 0, offset = 0, length = 0): void { this.started = { at, offset, length }; }
  stop(): void { this.stopped = true; }
}

/** Decoded file: silence, except where a test writes samples. */
export class FakeBuffer {
  readonly sampleRate = 1000;
  constructor(readonly file: string, readonly data = new Float32Array(1)) {}
  get duration(): number { return this.data.length / this.sampleRate; }
  copyToChannel(samples: Float32Array): void { this.data.set(samples); }
  getChannelData(): Float32Array { return this.data; }
}

/** AudioContext with a clock moved by hand. */
export class FakeContext {
  currentTime = 0;
  sampleRate = 48000;
  /** Seconds from the engine to the ear. */
  outputLatency = 0;
  state: 'suspended' | 'running' | 'closed' = 'suspended';
  readonly destination = new FakeNode('destination');
  readonly nodes: FakeNode[] = [];
  private make(kind: string): FakeNode { const n = new FakeNode(kind); this.nodes.push(n); return n; }
  createGain(): FakeNode { const n = this.make('gain'); n.gain.value = 1; return n; }
  createBiquadFilter(): FakeNode { return this.make('filter'); }
  createDynamicsCompressor(): FakeNode { return this.make('compressor'); }
  createWaveShaper(): FakeNode { return this.make('shaper'); }
  createStereoPanner(): FakeNode { return this.make('panner'); }
  createBufferSource(): FakeNode { return this.make('source'); }
  createBuffer(_channels = 1, length = 1): FakeBuffer { return new FakeBuffer(length > 1 ? 'stand-in' : 'silence', new Float32Array(length)); }
  async decodeAudioData(data: ArrayBuffer): Promise<FakeBuffer> {
    if (data.byteLength === 0) throw new Error('unreadable');
    return new FakeBuffer(new TextDecoder().decode(data));
  }
  async resume(): Promise<void> { this.state = 'running'; }
  async suspend(): Promise<void> { this.state = 'suspended'; }
  async close(): Promise<void> { this.state = 'closed'; }
  /** Sources playing a file, newest last. */
  playing(file: string): FakeNode[] { return this.nodes.filter((n) => n.kind === 'source' && n.started !== null && !n.stopped && (n.buffer?.file.startsWith(file) ?? false)); }
}

/** A browser under control. */
export class FakeHost implements AudioHost {
  readonly ctx = new FakeContext();
  /** What happens to downloads and to the context. */
  mode: 'ok' | 'missing' | 'broken' | 'no-audio' = 'ok';
  isHidden = false;
  listeners = 0;
  readonly requested: string[] = [];
  private visibility: (() => void) | null = null;
  context(): AudioContext | null { return this.mode === 'no-audio' ? null : (this.ctx as unknown as AudioContext); }
  async fetch(file: string): Promise<ArrayBuffer> {
    this.requested.push(file);
    if (this.mode === 'missing') throw new Error('HTTP 404');
    return this.mode === 'broken' ? new ArrayBuffer(0) : (new TextEncoder().encode(file).buffer as ArrayBuffer);
  }
  readonly rates = new Map<string, number>();
  async decode(_ctx: AudioContext, data: ArrayBuffer, rate: number): Promise<AudioBuffer> {
    const buffer = await this.ctx.decodeAudioData(data);
    this.rates.set(buffer.file.split('.')[0]!, rate);
    return buffer as unknown as AudioBuffer;
  }
  hidden(): boolean { return this.isHidden; }
  onVisibility(cb: () => void): () => void { this.listeners++; this.visibility = cb; return () => { this.listeners--; }; }
  onGesture(): () => void { this.listeners++; return () => { this.listeners--; }; }
  random(): number { return 0.5; }
  /** Hide or show the page. */
  hide(on: boolean): void { this.isHidden = on; this.visibility?.(); }
}

/** Factory settings of the game. */
export const settings = (): Settings => defaultSettings('en');
