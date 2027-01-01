import type { Settings } from '../core/contracts';
import { BUS_TRIM, faderGain, OPEN_HZ, type BusName } from './mix';

/** Threshold and ratio of the output compressor. */
const LIMIT = { threshold: -3.5, ratio: 16, attack: 0.002, release: 0.16 } as const;
/** Level where the safety curve starts to bend, and its ceiling (−1 dBFS). */
const KNEE = 0.72;
const CEILING = 0.89;
/** Muffled world behind the pause menu. */
const PAUSE = { hz: 480, gain: 0.32 } as const;
const BUSES: readonly BusName[] = ['music', 'crowd', 'loops', 'sfx', 'ui'];

/**
 * Compensation for the make-up gain every browser adds to `DynamicsCompressorNode`: (1 / gain at full scale) ^ 0.6.
 * With it, quiet material leaves the limiter at the level it came in.
 */
export function makeUpCompensation(threshold: number, ratio: number): number {
  const full = threshold - threshold / ratio;
  return 10 ** ((full * 0.6) / 20);
}

/** Transfer curve of the last stage: straight up to the knee, then bends and never passes the ceiling. */
export function safetyCurve(size = 4097): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(size);
  const room = CEILING - KNEE;
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1;
    const a = Math.abs(x);
    curve[i] = Math.sign(x) * (a < KNEE ? a : KNEE + room * Math.tanh((a - KNEE) / room));
  }
  return curve;
}

interface Bus { input: GainNode; duck: GainNode }

/** Buses, ducking, focus filter and limiter. music/loops → duck → focus ┐ crowd → focus ┤ sfx, ui ──► master → limiter → safety. */
export class Mixer {
  private readonly buses = {} as Record<BusName, Bus>;
  private readonly focus: BiquadFilterNode;
  private readonly world: GainNode;
  private readonly master: GainNode;
  private readonly chain: AudioNode[];
  private hz = OPEN_HZ;
  private paused = false;

  constructor(private readonly ctx: BaseAudioContext) {
    this.master = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = LIMIT.threshold;
    limiter.knee.value = 0;
    limiter.ratio.value = LIMIT.ratio;
    limiter.attack.value = LIMIT.attack;
    limiter.release.value = LIMIT.release;
    const trim = ctx.createGain();
    trim.gain.value = makeUpCompensation(LIMIT.threshold, LIMIT.ratio);
    const safety = ctx.createWaveShaper();
    safety.curve = safetyCurve();
    this.master.connect(limiter).connect(trim).connect(safety).connect(ctx.destination);
    this.world = ctx.createGain();
    this.focus = ctx.createBiquadFilter();
    this.focus.type = 'lowpass';
    this.focus.Q.value = 0.5;
    this.focus.frequency.value = OPEN_HZ;
    this.focus.connect(this.world).connect(this.master);
    for (const name of BUSES) {
      const bus: Bus = { input: ctx.createGain(), duck: ctx.createGain() };
      bus.input.connect(bus.duck).connect(name === 'sfx' || name === 'ui' ? this.master : this.focus);
      this.buses[name] = bus;
    }
    this.chain = [this.master, limiter, trim, safety, this.focus, this.world];
  }

  /** Entrance of a bus. */
  input(name: BusName): AudioNode { return this.buses[name].input; }

  /** Follow the sliders of the settings screen. */
  setVolumes(s: Readonly<Settings>, seconds = 0.03): void {
    const now = this.ctx.currentTime;
    const level: Record<BusName, number> = { music: s.music, crowd: s.crowd, loops: s.crowd, sfx: s.sfx, ui: s.sfx };
    for (const name of BUSES) this.buses[name].input.gain.setTargetAtTime(faderGain(level[name]) * BUS_TRIM[name], now, seconds);
    this.master.gain.setTargetAtTime(faderGain(s.master), now, seconds);
  }

  /** Make room: push a bus down to `depth`, stay for `hold` seconds, come back in about `release`. It begins `delay` seconds from now. */
  duck(name: BusName, depth: number, hold: number, release: number, attack = 0.02, delay = 0): void {
    const { gain } = this.buses[name].duck;
    const now = this.ctx.currentTime + delay;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(depth, now, attack / 3);
    gain.setTargetAtTime(1, now + attack + hold, release / 3);
  }

  /** Cut-off of the focus filter; closes in half a second like a held breath, opens at once with the outcome. */
  setFocus(hz: number): void {
    if (Math.abs(hz - this.hz) < this.hz * 0.02) return;
    const opening = hz > this.hz;
    this.hz = hz;
    if (!this.paused) this.focus.frequency.setTargetAtTime(hz, this.ctx.currentTime, opening ? 0.05 : 0.15);
  }

  /** The match goes behind the pause menu; the interface stays in front. */
  setPaused(on: boolean): void {
    if (on === this.paused) return;
    this.paused = on;
    const now = this.ctx.currentTime;
    this.world.gain.setTargetAtTime(on ? PAUSE.gain : 1, now, 0.08);
    this.focus.frequency.setTargetAtTime(on ? PAUSE.hz : this.hz, now, 0.06);
  }

  dispose(): void {
    for (const name of BUSES) { this.buses[name].input.disconnect(); this.buses[name].duck.disconnect(); }
    for (const node of this.chain) node.disconnect();
  }
}
