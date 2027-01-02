import type { QualitySettings, QualityTier } from '../core/contracts';

/** Tiers from cheapest to most expensive. */
export const TIER_ORDER: readonly QualityTier[] = ['low', 'medium', 'high', 'ultra'];

/**
 * The complete graphics budget of each tier. The only place where these numbers live. Where the picture is rebuilt over time two
 * samples per pixel replace four: sixteen jittered frames make up for them, and the memory of the GPU carries half the weight. The low
 * tier has no time pass, so its four samples are all that stands between the player and a staircase on every edge.
 */
export const QUALITY: Readonly<Record<QualityTier, Readonly<QualitySettings>>> = {
  low: {
    tier: 'low', pixelRatioMax: 1, outputRatioMax: 1, scenePixels: 750_000, outputPixels: 750_000, minScale: 0.75, shadowMapSize: 1024, msaa: 4, bloom: false, dof: false,
    temporal: false, occlusion: 0, reflections: 0, motionBlur: 0, environmentSize: 64,
    grassBlades: 0, netDetail: 1, particles: 150,
  },
  medium: {
    tier: 'medium', pixelRatioMax: 1.25, outputRatioMax: 1.5, scenePixels: 950_000, outputPixels: 1_500_000, minScale: 0.72, shadowMapSize: 1536, msaa: 0, bloom: true, dof: false,
    temporal: true, occlusion: 8, reflections: 0, motionBlur: 6, environmentSize: 128,
    grassBlades: 6000, netDetail: 1, particles: 320,
  },
  high: {
    tier: 'high', pixelRatioMax: 1.5, outputRatioMax: 2, scenePixels: 1_800_000, outputPixels: 3_600_000, minScale: 0.65, shadowMapSize: 2048, msaa: 2, bloom: true, dof: true,
    temporal: true, occlusion: 12, reflections: 12, motionBlur: 8, environmentSize: 128,
    grassBlades: 18000, netDetail: 2, particles: 640,
  },
  ultra: {
    tier: 'ultra', pixelRatioMax: 2, outputRatioMax: 2.5, scenePixels: 2_600_000, outputPixels: 4_000_000, minScale: 0.6, shadowMapSize: 4096, msaa: 4, bloom: true, dof: true,
    temporal: true, occlusion: 18, reflections: 18, motionBlur: 12, environmentSize: 256,
    grassBlades: 42000, netDetail: 2, particles: 1000,
  },
};

/** Pixels per CSS pixel of the scene and of the finished picture on a screen of `cssPixels` with `dots` physical pixels per CSS pixel. */
export function pixelRatios(q: QualitySettings, dots: number, cssPixels: number): { scene: number; output: number } {
  const fit = (ratio: number, pixels: number): number => Math.min(dots, Math.max(ratio, Math.sqrt(pixels / Math.max(1, cssPixels))));
  return { scene: fit(q.pixelRatioMax, q.scenePixels), output: fit(q.outputRatioMax, q.outputPixels) };
}

/** What the browser tells us about the machine. */
export interface DeviceInfo {
  /** Unmasked GPU string, '' when hidden. */
  gpu: string;
  cores: number;
  /** navigator.deviceMemory in GB, 0 when unknown (Safari, Firefox). */
  memory: number;
  devicePixelRatio: number;
  mobile: boolean;
  /** CSS pixels of the canvas. */
  pixels: number;
  /** Sides of the whole screen in CSS pixels, in any order. */
  screen: readonly [number, number];
}

/** True for CPU rasterisers: any FPS measured there says nothing about real hardware. */
export const isSoftwareGpu = (gpu: string): boolean => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu);

/**
 * Safari tells every iPhone apart from nothing: the chip is always 'Apple GPU'. Its screen does: with three dots per point and these points, short
 * side by long side, it has an A16 or a later chip (14 Pro and 14 Pro Max, every 15, 16, 17 and the Air).
 */
const STRONG_IPHONES: ReadonlySet<string> = new Set(['393x852', '430x932', '402x874', '440x956', '420x912']);
const strongIphone = (d: DeviceInfo): boolean =>
  /apple/i.test(d.gpu) && d.devicePixelRatio === 3 && STRONG_IPHONES.has(`${Math.min(...d.screen)}x${Math.max(...d.screen)}`);

const shift = (tier: QualityTier, by: number): QualityTier =>
  TIER_ORDER[Math.min(TIER_ORDER.length - 1, Math.max(0, TIER_ORDER.indexOf(tier) + by))]!;

/** First guess from hardware hints. `refineTier` corrects it with a measurement. */
export function detectTier(d: DeviceInfo): QualityTier {
  const g = d.gpu.toLowerCase();
  if (isSoftwareGpu(g)) return 'low';
  if (d.mobile) {
    const strong = /apple (a1[5-9]|a[2-9]\d|m\d)|adreno.*\b(7[3-9]\d|8\d\d)|mali-g7(1[05]|2\d)|immortalis|xclipse/.test(g);
    if (strong || strongIphone(d)) return 'high';
    // iOS hides the model, and reports fewer cores than there are: assume a middling phone and let the benchmark correct it.
    return d.cores >= 6 || g.includes('apple') ? 'medium' : 'low';
  }
  if (/apple m\d+ (pro|max|ultra)|rtx|radeon rx (6[6-9]|7|9)|radeon pro w|arc.*b\d/.test(g)) return 'ultra';
  // Base Apple silicon, including the 8 GB M1 Air, is the reference machine of `high`.
  if (/apple/.test(g)) return 'high';
  if (/gtx (9[78]|1[06-9])|radeon rx|radeon pro|quadro|arc/.test(g)) return 'high';
  if (/intel.*(iris|xe)|radeon.*(graphics|vega)|adreno/.test(g)) return 'medium';
  if (/intel|hd graphics|uhd/.test(g)) return d.pixels > 2_200_000 ? 'low' : 'medium';
  return d.cores >= 8 && (d.memory === 0 || d.memory >= 8) ? 'medium' : 'low';
}

/** Correct the guess with the measured cost of real frames (milliseconds, GPU included). */
export function refineTier(tier: QualityTier, frameMs: number): QualityTier {
  if (!Number.isFinite(frameMs) || frameMs <= 0) return tier;
  if (frameMs > 34) return shift(tier, -2);
  if (frameMs > 15) return shift(tier, -1);
  if (frameMs < 4.5 && tier !== 'high') return shift(tier, 1);
  return tier;
}

/** Thresholds of the dynamic resolution controller. */
export interface DynamicResolutionOptions {
  /** Frame budget in milliseconds until the refresh interval of the display is known. */
  targetMs: number;
  /** Relative overrun tolerated before reacting. */
  overrun: number;
  /** Seconds over budget before a step down, and within budget before a step up. */
  downAfter: number;
  upAfter: number;
  /** Multipliers applied to the scale. */
  downStep: number;
  upStep: number;
  /** Longest wait between failed step-ups, seconds. */
  maxBackoff: number;
  /** Lowest scale worth paying for frames beyond `targetMs`: a fast display never costs more sharpness than this. */
  sharp: number;
  /** Seconds at the bottom without any gain before an irregular load is taken for something the pixels do not cause. */
  doubt: number;
}

const DYNAMIC: DynamicResolutionOptions = {
  targetMs: 1000 / 60, overrun: 0.14, downAfter: 0.5, upAfter: 4, downStep: 0.88, upStep: 1.07, maxBackoff: 64, sharp: 0.8, doubt: 40,
};

/** Seconds after which a frame is suspicious. */
const LONG_FRAME = 0.25;
/** Frames in the memory of the controller: under a second on any display. */
const WINDOW = 36;
/** Refresh rates in use. */
const RATES = [30, 40, 45, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 180, 240] as const;
/** Up to here a steady rhythm may also be a faster display that misses every second or third frame. */
const DOUBTFUL_HZ = 45;
/** Relative distance to a rate that still counts as that rate. */
const RATE_MARGIN = 0.025;
/** Share of equal frames that makes a rhythm, and that proves that the display can do it now and then. */
const STEADY = 0.85, SOMETIMES = 0.3;
/** A descent that leaves more than this part of the frame time was useless. */
const USELESS = 0.93;

const isRate = (ms: number): boolean => RATES.some((hz) => Math.abs(1000 / ms / hz - 1) < RATE_MARGIN);

/**
 * Chooses the render scale from frame intervals. Three ideas:
 *
 * - The budget is the refresh interval of the display, learnt from the frames themselves: a 50 Hz screen is not a slow
 *   machine. A steady 30 looks the same on a capped display and on a 60 Hz one that misses every second frame, so there
 *   the only proof is to try.
 * - Going down has to pay: if the frames are as long at the bottom as they were at the top, the pixels are not the
 *   problem. The scale returns to where it was and that pace becomes the budget.
 * - Vsync hides spare time, so going up is a probe: if the next seconds miss the budget again the step is undone and the
 *   following probe waits twice as long. That is the hysteresis that stops the picture from pumping.
 *
 * Pure logic: no timers, no DOM, no allocations.
 *
 * ```ts
 * const resolution = new DynamicResolution(quality.minScale);
 * if (resolution.sample(secondsSinceLastFrame)) renderer.setRenderScale(resolution.scale);
 * ```
 */
export class DynamicResolution {
  private value = 1;
  private average = 0;
  private over = 0;
  private under = 0;
  private wait: number;
  private sinceUp = Infinity;
  private afterLong = false;
  private min: number;
  private readonly o: DynamicResolutionOptions;
  /** Budget in milliseconds, and whether the display itself has confirmed it. */
  private budget: number;
  private known = false;
  /** Seconds of evidence so far. */
  private age = 0;
  /** Last frames in milliseconds (ring) since the scale changed, and a copy to sort. */
  private readonly recent = new Float64Array(WINDOW);
  private readonly sorted = new Float64Array(WINDOW);
  private count = 0;
  private cursor = 0;
  private untilLearn = WINDOW;
  /** The frames at this scale keep a steady rhythm that some display has. */
  private rhythm = false;
  /** Descent in progress: scale and frame time where it began (0: none), and seconds at the bottom. */
  private from = 1;
  private before = 0;
  private stuck = 0;
  /** This machine keeps its pace whatever the resolution. */
  private resigned = false;

  constructor(minScale: number, options: Partial<DynamicResolutionOptions> = {}) {
    this.o = { ...DYNAMIC, ...options };
    this.min = minScale;
    this.wait = this.o.upAfter;
    this.budget = this.o.targetMs;
  }

  /** Current scale, minScale..1. */
  get scale(): number { return this.value; }
  /** Milliseconds a frame may take: the refresh interval once it is known. */
  get budgetMs(): number { return this.budget; }

  /** Change the lower bound (quality switch) and start over at full resolution. */
  reset(minScale: number): void {
    this.min = minScale;
    this.sinceUp = Infinity;
    this.afterLong = false;
    this.wait = this.o.upAfter;
    this.budget = this.o.targetMs;
    this.known = false; this.resigned = false;
    this.age = 0; this.before = 0;
    this.move(1);
  }

  /** Feed one real frame interval in seconds. Returns true when the scale changed. */
  sample(interval: number): boolean {
    if (interval <= 0) return false;
    // One very long frame is a tab switch, a loading hitch or a breakpoint. Several in a row are a machine in trouble.
    const long = interval > LONG_FRAME;
    const isolated = long && !this.afterLong;
    this.afterLong = long;
    if (isolated) return false;
    this.remember(interval * 1000);
    const dt = Math.min(interval, LONG_FRAME);
    const { targetMs, overrun, downAfter, downStep, upStep, maxBackoff, upAfter, sharp } = this.o;
    // One long frame is a hitch, not a trend: cap what it can weigh.
    const ms = Math.min(dt * 1000, this.budget * 2.5);
    this.average = this.average === 0 ? ms : this.average + (ms - this.average) * Math.min(1, ms / 250);
    this.sinceUp += dt;
    this.age += dt;
    const slow = this.average > this.budget * (1 + overrun);
    this.over = slow ? this.over + dt : Math.max(0, this.over - dt * 2);
    this.under = slow ? 0 : this.under + dt;

    const floor = this.average <= targetMs * (1 + overrun) ? Math.max(this.min, Math.min(1, sharp)) : this.min;
    // Before the first verdict on the rhythm a slow display would pass for a slow machine.
    const judged = this.known || this.age >= 1 || this.count >= WINDOW;
    if (judged && this.over >= downAfter && this.value > floor) {
      // The last probe was too much: remember it by waiting longer before the next one.
      this.wait = this.sinceUp < 3 ? Math.min(maxBackoff, this.wait * 2) : upAfter;
      if (this.before === 0) { this.before = this.pace(); this.from = this.value; }
      return this.move(Math.max(floor, this.value * downStep));
    }
    if (this.before > 0 && slow && this.value <= floor) {
      this.stuck += dt;
      if (this.count >= WINDOW && (this.rhythm || this.stuck >= this.o.doubt)) {
        const now = this.pace();
        if (now > this.before * USELESS) return this.resign(now);
      }
    }
    if (this.under >= upAfter) this.before = 0;
    if (this.under >= this.wait && this.value < 1) {
      this.sinceUp = 0;
      return this.move(Math.min(1, this.value * upStep));
    }
    return false;
  }

  /** The descent bought nothing: undo it and accept this pace. */
  private resign(pace: number): boolean {
    this.budget = pace;
    this.known = true; this.resigned = true;
    this.before = 0;
    return this.move(this.from);
  }

  private remember(ms: number): void {
    this.recent[this.cursor] = ms;
    this.cursor = (this.cursor + 1) % WINDOW;
    this.count = Math.min(WINDOW, this.count + 1);
    if (--this.untilLearn <= 0) { this.untilLearn = WINDOW; this.learn(); }
  }

  /** What the last frames say about the display: its interval is the shortest one that keeps coming back. */
  private learn(): void {
    const quick = this.sort()[Math.floor(WINDOW * 0.1)]!;
    let sum = 0, equal = 0;
    // Browsers round the clock to a millisecond: the mean of the equal ones is finer than any of them.
    for (const ms of this.recent) if (ms > quick * 0.75 && ms < quick * 1.3) { sum += ms; equal++; }
    const pace = sum / equal, share = equal / WINDOW;
    this.rhythm = share >= STEADY && isRate(pace);
    if (!isRate(pace)) return;
    if (pace < this.budget * (1 + RATE_MARGIN)) {
      if (share < (this.resigned ? STEADY : SOMETIMES)) return;
      this.accept(pace);
    } else if (!this.known && this.rhythm && 1000 / pace > DOUBTFUL_HZ * (1 + RATE_MARGIN)) {
      this.accept(pace);
    }
  }

  /** Measure from now on with this budget; what was counted against the old one is void. */
  private accept(budget: number): void {
    if (Math.abs(budget / this.budget - 1) > RATE_MARGIN) { this.over = 0; this.under = 0; }
    this.budget = budget;
    this.known = true;
  }

  /** Frame time without the longest frames, which are hitches. Weighted by time, like the running average it is compared with. */
  private pace(): number {
    const sorted = this.sort();
    const n = Math.max(1, Math.floor(this.count * 0.9));
    let sum = 0, weighted = 0;
    for (let i = 0; i < n; i++) { const ms = sorted[i]!; sum += ms; weighted += ms * ms; }
    return weighted / sum;
  }

  /** Order the frames since the last change of scale. */
  private sort(): Float64Array {
    const { sorted, recent, count } = this;
    for (let i = 0; i < count; i++) {
      const x = recent[i]!;
      let j = i;
      for (; j > 0 && sorted[j - 1]! > x; j--) sorted[j] = sorted[j - 1]!;
      sorted[j] = x;
    }
    return sorted;
  }

  private move(to: number): boolean {
    this.value = to > 0.985 ? 1 : to;
    this.over = 0; this.under = 0; this.average = 0; this.stuck = 0;
    this.count = 0; this.cursor = 0; this.untilLearn = WINDOW; this.rhythm = false;
    return true;
  }
}
