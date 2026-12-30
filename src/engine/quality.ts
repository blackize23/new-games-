import type { QualitySettings, QualityTier } from '../core/contracts';

/** Tiers from cheapest to most expensive. */
export const TIER_ORDER: readonly QualityTier[] = ['low', 'medium', 'high', 'ultra'];

/** The complete graphics budget of each tier. The only place where these numbers live. */
export const QUALITY: Readonly<Record<QualityTier, Readonly<QualitySettings>>> = {
  low: {
    tier: 'low', pixelRatioMax: 1, minScale: 0.6, shadowMapSize: 1024, msaa: 0, bloom: false, dof: false,
    grassBlades: 0, crowdCount: 1200, crowdNearDetail: false, netDetail: 1, particles: 150,
  },
  medium: {
    tier: 'medium', pixelRatioMax: 1.25, minScale: 0.62, shadowMapSize: 1536, msaa: 2, bloom: true, dof: false,
    grassBlades: 6000, crowdCount: 3500, crowdNearDetail: false, netDetail: 1, particles: 320,
  },
  high: {
    tier: 'high', pixelRatioMax: 1.5, minScale: 0.6, shadowMapSize: 2048, msaa: 4, bloom: true, dof: true,
    grassBlades: 18000, crowdCount: 6500, crowdNearDetail: true, netDetail: 2, particles: 640,
  },
  ultra: {
    tier: 'ultra', pixelRatioMax: 2, minScale: 0.6, shadowMapSize: 4096, msaa: 4, bloom: true, dof: true,
    grassBlades: 42000, crowdCount: 9000, crowdNearDetail: true, netDetail: 2, particles: 1000,
  },
};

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
}

/** True for CPU rasterisers: any FPS measured there says nothing about real hardware. */
export const isSoftwareGpu = (gpu: string): boolean => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu);

const shift = (tier: QualityTier, by: number): QualityTier =>
  TIER_ORDER[Math.min(TIER_ORDER.length - 1, Math.max(0, TIER_ORDER.indexOf(tier) + by))]!;

/** First guess from hardware hints. `refineTier` corrects it with a measurement. */
export function detectTier(d: DeviceInfo): QualityTier {
  const g = d.gpu.toLowerCase();
  if (isSoftwareGpu(g)) return 'low';
  if (d.mobile) {
    const strong = /apple (a1[5-9]|a[2-9]\d|m\d)|adreno.*\b(7[3-9]\d|8\d\d)|mali-g7(1[05]|2\d)|immortalis|xclipse/.test(g);
    // iOS hides the model: assume a middling phone and let the benchmark promote it.
    if (strong) return 'high';
    return d.cores >= 6 ? 'medium' : 'low';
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
  /** Frame budget in milliseconds. */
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
}

const DYNAMIC: DynamicResolutionOptions = { targetMs: 1000 / 60, overrun: 0.14, downAfter: 0.5, upAfter: 4, downStep: 0.88, upStep: 1.07, maxBackoff: 64 };

/** Seconds after which a frame is suspicious. */
const LONG_FRAME = 0.25;

/**
 * Chooses the render scale from frame intervals. Vsync hides spare time, so going up is a probe: if the next seconds
 * miss the budget again the step is undone and the following probe waits twice as long. That is the hysteresis that
 * stops the picture from pumping. Pure logic: no timers, no DOM.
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

  constructor(minScale: number, options: Partial<DynamicResolutionOptions> = {}) {
    this.o = { ...DYNAMIC, ...options };
    this.min = minScale;
    this.wait = this.o.upAfter;
  }

  /** Current scale, minScale..1. */
  get scale(): number { return this.value; }

  /** Change the lower bound (quality switch) and start over at full resolution. */
  reset(minScale: number): void {
    this.min = minScale;
    this.value = 1;
    this.average = 0; this.over = 0; this.under = 0;
    this.sinceUp = Infinity;
    this.afterLong = false;
    this.wait = this.o.upAfter;
  }

  /** Feed one real frame interval in seconds. Returns true when the scale changed. */
  sample(interval: number): boolean {
    if (interval <= 0) return false;
    // One very long frame is a tab switch, a loading hitch or a breakpoint. Several in a row are a machine in trouble.
    const long = interval > LONG_FRAME;
    const isolated = long && !this.afterLong;
    this.afterLong = long;
    if (isolated) return false;
    const dt = Math.min(interval, LONG_FRAME);
    const { targetMs, overrun, downAfter, downStep, upStep, maxBackoff, upAfter } = this.o;
    // One long frame is a hitch, not a trend: cap what it can weigh.
    const ms = Math.min(dt * 1000, targetMs * 2.5);
    this.average = this.average === 0 ? ms : this.average + (ms - this.average) * (ms / 250);
    this.sinceUp += dt;
    const slow = this.average > targetMs * (1 + overrun);
    this.over = slow ? this.over + dt : Math.max(0, this.over - dt * 2);
    this.under = slow ? 0 : this.under + dt;

    if (this.over >= downAfter && this.value > this.min) {
      // The last probe was too much: remember it by waiting longer before the next one.
      this.wait = this.sinceUp < 3 ? Math.min(maxBackoff, this.wait * 2) : upAfter;
      return this.move(Math.max(this.min, this.value * downStep));
    }
    if (this.under >= this.wait && this.value < 1) {
      this.sinceUp = 0;
      return this.move(Math.min(1, this.value * upStep));
    }
    return false;
  }

  private move(to: number): boolean {
    this.value = to > 0.985 ? 1 : to;
    this.over = 0;
    this.under = 0;
    this.average = 0;
    return true;
  }
}
