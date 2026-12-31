import type { CueName } from './library';

/** A struck thing: partials that ring, and noise between two frequencies. */
interface Recipe {
  seconds: number;
  /** Hz, gain, decay in seconds. */
  tones: readonly (readonly [hz: number, gain: number, decay: number])[];
  /** Gain, decay in seconds, lowest and highest Hz. */
  noise: readonly (readonly [gain: number, decay: number, low: number, high: number])[];
  /** Held at full strength for so long before it decays: whistles. */
  held?: number;
}

const strike = (hz: number, decay: number, slap: number): Recipe => ({ seconds: 0.26, tones: [[hz, 1, decay], [hz * 2.3, 0.45, decay * 0.5]], noise: [[slap, 0.006, 900, 7000], [0.4, 0.03, 150, 900]] });
const whistle = (held: number): Recipe => ({ seconds: held + 0.12, tones: [[2790, 0.5, 0.03], [2872, 0.5, 0.03], [5660, 0.12, 0.02]], noise: [[0.16, 0.03, 2400, 6000]], held });

/** The sounds a kick cannot do without. */
const RECIPES: Partial<Record<CueName, Recipe>> = {
  strike_soft: strike(98, 0.05, 0.35), strike_placed: strike(104, 0.05, 0.6), strike_power: strike(92, 0.06, 0.95), strike_chip: strike(118, 0.035, 0.45),
  net: { seconds: 0.5, tones: [[120, 0.35, 0.04]], noise: [[1, 0.09, 2600, 9000], [0.5, 0.05, 500, 1800]] },
  net_corner: { seconds: 0.6, tones: [[1480, 0.22, 0.12], [411, 0.3, 0.09]], noise: [[1, 0.07, 3200, 11000]] },
  post: { seconds: 1.1, tones: [[412, 0.8, 0.3], [1096, 0.6, 0.22], [2105, 0.35, 0.12], [3380, 0.2, 0.07]], noise: [[0.8, 0.005, 1500, 9000]] },
  bar: { seconds: 1.1, tones: [[286, 0.9, 0.32], [762, 0.6, 0.22], [1480, 0.35, 0.13], [2410, 0.2, 0.07]], noise: [[0.8, 0.005, 1200, 8000]] },
  catch: { seconds: 0.22, tones: [[84, 1, 0.035]], noise: [[0.8, 0.025, 200, 1500]] },
  parry: { seconds: 0.26, tones: [[145, 0.8, 0.03]], noise: [[1, 0.012, 700, 6500], [0.5, 0.04, 250, 1500]] },
  tip: { seconds: 0.18, tones: [[230, 0.4, 0.018]], noise: [[0.9, 0.012, 1100, 6500]] },
  step: { seconds: 0.16, tones: [[88, 0.5, 0.02]], noise: [[0.6, 0.03, 900, 6000]] },
  bounce: { seconds: 0.2, tones: [[112, 1, 0.035]], noise: [[0.35, 0.015, 500, 4500]] },
  land: { seconds: 0.35, tones: [[62, 1, 0.06]], noise: [[0.5, 0.06, 150, 2500]] },
  whistle_short: whistle(0.24), whistle_long: whistle(0.9),
};

/** Peak of every stand-in: about the level of the recordings. */
const PEAK = 0.5;

/** Every cue that has a stand-in. */
export const STAND_INS = Object.keys(RECIPES) as CueName[];

/** Samples of a recipe. Always the same ones. */
export function cook({ seconds, tones, noise, held = 0 }: Recipe, rate: number): Float32Array<ArrayBuffer> {
  const n = Math.ceil(seconds * rate);
  const out = new Float32Array(n);
  const fall = (t: number, decay: number): number => Math.exp(-Math.max(0, t - held) / decay);
  for (const [hz, gain, decay] of tones) {
    const w = (2 * Math.PI * hz) / rate;
    for (let i = 0; i < n; i++) out[i]! += gain * Math.sin(w * i) * fall(i / rate, decay);
  }
  let seed = 11;
  for (const [gain, decay, low, high] of noise) {
    const a = 1 - Math.exp((-2 * Math.PI * low) / rate), b = 1 - Math.exp((-2 * Math.PI * Math.min(high, rate / 2)) / rate);
    let slow = 0, fast = 0;
    for (let i = 0; i < n; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const white = seed / 2147483648;
      slow += a * (white - slow);
      fast += b * (white - slow - fast);
      out[i]! += 2 * gain * fast * fall(i / rate, decay);
    }
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  // Half a millisecond in and three out: no click at either end.
  for (let i = 0; i < n; i++) out[i] = (out[i]! / peak) * PEAK * Math.min(1, i / (rate * 0.0005), (n - 1 - i) / (rate * 0.003));
  return out;
}

/** Simple versions of the sounds of a kick, made on the spot for the seconds in which a slow line has not brought the recordings. */
export class StandIns {
  private readonly made = new Map<CueName, AudioBuffer>();
  constructor(private readonly ctx: BaseAudioContext) {}

  /** The stand-in of a cue, or null when the cue can be missed. */
  get(cue: CueName): AudioBuffer | null {
    const recipe = RECIPES[cue];
    if (!recipe) return null;
    let buffer = this.made.get(cue);
    if (!buffer) {
      const samples = cook(recipe, this.ctx.sampleRate);
      buffer = this.ctx.createBuffer(1, samples.length, this.ctx.sampleRate);
      buffer.copyToChannel(samples, 0);
      this.made.set(cue, buffer);
    }
    return buffer;
  }

  /** Make them all before the first kick: about a frame of work that must not fall on the strike. */
  prepare(): void { for (const cue of STAND_INS) this.get(cue); }

  /** The recordings are here. */
  clear(): void { this.made.clear(); }
}
