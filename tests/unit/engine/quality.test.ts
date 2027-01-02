import { describe, expect, it } from 'vitest';
import { detectTier, DynamicResolution, isSoftwareGpu, pixelRatios, QUALITY, refineTier, TIER_ORDER, type DeviceInfo } from '../../../src/engine/quality';

const device = (over: Partial<DeviceInfo>): DeviceInfo => ({ gpu: '', cores: 8, memory: 8, devicePixelRatio: 2, mobile: false, pixels: 1_300_000, screen: [1440, 900], ...over });
/** Feed `seconds` of frames of `ms` milliseconds. Returns how often the scale changed. */
const feed = (d: DynamicResolution, ms: number, seconds: number): number => {
  let changes = 0;
  for (let t = 0; t < seconds; t += ms / 1000) if (d.sample(ms / 1000)) changes++;
  return changes;
};

describe('quality tiers', () => {
  it('grow monotonically', () => {
    for (let i = 1; i < TIER_ORDER.length; i++) {
      const a = QUALITY[TIER_ORDER[i - 1]!], b = QUALITY[TIER_ORDER[i]!];
      for (const k of ['pixelRatioMax', 'outputRatioMax', 'scenePixels', 'outputPixels', 'shadowMapSize', 'occlusion', 'reflections', 'motionBlur', 'environmentSize', 'grassBlades', 'netDetail', 'particles'] as const) expect(b[k]).toBeGreaterThanOrEqual(a[k]);
    }
  });

  it('only draw a smaller scene than the picture where time can rebuild it, and only then look at the depth', () => {
    for (const tier of TIER_ORDER) {
      const q = QUALITY[tier];
      expect(q.outputRatioMax).toBeGreaterThanOrEqual(q.pixelRatioMax);
      if (!q.temporal) expect([q.outputRatioMax - q.pixelRatioMax, q.occlusion, q.reflections, q.motionBlur]).toEqual([0, 0, 0, 0]);
      else expect(q.occlusion).toBeGreaterThan(0);
    }
  });

  it.each([
    ['M1 Air 8 GB', { gpu: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)' }, 'high'],
    ['Safari hiding the chip', { gpu: 'Apple GPU', memory: 0 }, 'high'],
    ['M3 Max', { gpu: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max, Unspecified Version)' }, 'ultra'],
    ['gaming PC', { gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)' }, 'ultra'],
    ['office laptop', { gpu: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)' }, 'medium'],
    ['office laptop on a 4K screen', { gpu: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)', pixels: 8_000_000 }, 'low'],
    ['iPhone', { gpu: 'Apple GPU', mobile: true, cores: 6 }, 'medium'],
    ['iPhone whose Safari admits to four cores', { gpu: 'Apple GPU', mobile: true, cores: 4, memory: 0 }, 'medium'],
    ['iPhone 15 Pro Max', { gpu: 'Apple GPU', mobile: true, cores: 4, memory: 0, devicePixelRatio: 3, screen: [430, 932] }, 'high'],
    ['iPhone 15 Pro Max lying down', { gpu: 'Apple GPU', mobile: true, cores: 4, memory: 0, devicePixelRatio: 3, screen: [932, 430] }, 'high'],
    ['iPhone 12', { gpu: 'Apple GPU', mobile: true, cores: 4, memory: 0, devicePixelRatio: 3, screen: [390, 844] }, 'medium'],
    ['old Android with the same screen', { gpu: 'Mali-T830', mobile: true, cores: 4, devicePixelRatio: 3, screen: [430, 932] }, 'low'],
    ['recent Android', { gpu: 'Adreno (TM) 740', mobile: true }, 'high'],
    ['old Android', { gpu: 'Mali-T830', mobile: true, cores: 4, memory: 2 }, 'low'],
    ['CI container', { gpu: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))', cores: 64 }, 'low'],
  ] as const)('detects %s', (_name, over, tier) => { expect(detectTier(device(over))).toBe(tier); });

  it('never draw the scene of a phone under a pixel per point, however slow it is', () => {
    for (const [width, height, dots] of [[360, 740, 3], [390, 844, 3], [430, 932, 3], [412, 915, 2.6]] as const) for (const tier of TIER_ORDER) {
      const q = QUALITY[tier], { scene, output } = pixelRatios(q, dots, width * height);
      expect(scene * q.minScale).toBeGreaterThan(1);
      expect(output).toBeGreaterThanOrEqual(scene);
      expect(output).toBeLessThanOrEqual(dots);
    }
  });

  it('cost a laptop what they did: its window has already spent the pixels', () => {
    for (const tier of TIER_ORDER) {
      const q = QUALITY[tier], { scene, output } = pixelRatios(q, 2, 1920 * 1000);
      expect([scene, output]).toEqual([q.pixelRatioMax, Math.min(2, q.outputRatioMax)]);
    }
    expect(pixelRatios(QUALITY.ultra, 1, 1_300_000)).toEqual({ scene: 1, output: 1 });
  });

  it('recognises CPU rasterisers', () => {
    expect(isSoftwareGpu('llvmpipe (LLVM 15)')).toBe(true);
    expect(isSoftwareGpu('Apple M1')).toBe(false);
  });

  it('corrects the guess with a measurement, within the available tiers', () => {
    expect(refineTier('high', 50)).toBe('low');
    expect(refineTier('high', 20)).toBe('medium');
    expect(refineTier('high', 8)).toBe('high');
    expect(refineTier('medium', 3)).toBe('high');
    expect(refineTier('high', 3)).toBe('high');
    expect(refineTier('low', 90)).toBe('low');
    expect(refineTier('ultra', 2)).toBe('ultra');
    expect(refineTier('high', Number.NaN)).toBe('high');
  });
});

describe('DynamicResolution', () => {
  it('stays at full resolution while the budget is met', () => {
    const d = new DynamicResolution(0.6);
    expect(feed(d, 16.7, 30)).toBe(0);
    expect(d.scale).toBe(1);
  });

  it('goes down step by step under load and respects the floor', () => {
    const d = new DynamicResolution(0.6);
    feed(d, 24, 1.5);
    expect(d.scale).toBeLessThan(1);
    feed(d, 24, 30);
    expect(d.scale).toBe(0.6);
  });

  it('ignores isolated hitches, tab switches and garbage', () => {
    const d = new DynamicResolution(0.6);
    for (let i = 0; i < 20; i++) { feed(d, 16.7, 1); d.sample(0.09); d.sample(4); d.sample(0); d.sample(-1); }
    expect(d.scale).toBe(1);
  });

  it('helps machines so slow that every frame looks like a hitch', () => {
    const d = new DynamicResolution(0.6);
    feed(d, 420, 20);
    expect(d.scale).toBe(0.6);
  });

  it('recovers when the load disappears', () => {
    const d = new DynamicResolution(0.6);
    feed(d, 30, 10);
    expect(d.scale).toBe(0.6);
    feed(d, 12, 90);
    expect(d.scale).toBe(1);
  });

  it('does not pump on a machine that only sustains a middle resolution', () => {
    const d = new DynamicResolution(0.5);
    // Cost proportional to the pixels: full resolution takes 24 ms, the budget is met below ~0.83. Vsync hides spare time.
    let changes = 0;
    let lateChanges = 0;
    for (let t = 0; t < 300;) {
      const ms = Math.max(16.7, 24 * d.scale * d.scale);
      if (d.sample(ms / 1000)) { changes++; if (t > 150) lateChanges++; }
      t += ms / 1000;
    }
    expect(changes).toBeLessThan(24);
    expect(lateChanges).toBeLessThanOrEqual(8);
    expect(d.scale).toBeGreaterThan(0.65);
    expect(d.scale).toBeLessThan(0.95);
  });

  it('starts over after a quality change', () => {
    const d = new DynamicResolution(0.6);
    feed(d, 40, 10);
    d.reset(0.7);
    expect(d.scale).toBe(1);
    feed(d, 40, 30);
    expect(d.scale).toBe(0.7);
  });
});

/** A machine and its display: the work of a frame grows with the pixels, and the picture waits for the next refresh. */
const machine = (hz: number, fixed: number, perPixels: number) => (scale: number): number => {
  const work = fixed + perPixels * scale * scale;
  return Math.max(1, Math.ceil(work / (1000 / hz) - 1e-6)) * (1000 / hz);
};
/** Play `seconds` on a machine. Returns the time-weighted mean scale and the changes of scale. */
const play = (d: DynamicResolution, frame: (scale: number, t: number) => number, seconds: number): { mean: number; changes: number } => {
  let sum = 0, changes = 0, t = 0;
  while (t < seconds) {
    const dt = frame(d.scale, t) / 1000;
    sum += d.scale * dt;
    t += dt;
    if (d.sample(dt)) changes++;
  }
  return { mean: sum / t, changes };
};

describe('DynamicResolution and the display', () => {
  it.each([48, 50, 59, 60, 75, 90, 120, 144])('never touches the picture on an idle machine at %i Hz', (hz) => {
    const d = new DynamicResolution(0.6);
    expect(feed(d, 1000 / hz, 120)).toBe(0);
    expect(d.scale).toBe(1);
    expect(d.budgetMs).toBeCloseTo(1000 / hz, 1);
  });

  it.each([30, 40, 45])('proves within seconds that %i Hz is the display and goes back to full resolution for good', (hz) => {
    const d = new DynamicResolution(0.6);
    feed(d, 1000 / hz, 6);
    expect(d.scale).toBe(1);
    expect(d.budgetMs).toBeCloseTo(1000 / hz, 1);
    expect(feed(d, 1000 / hz, 300)).toBe(0);
  });

  it.each([[50, 20], [60, 17], [144, 7]])('reads %i Hz from clocks rounded to the millisecond', (hz, base) => {
    const d = new DynamicResolution(0.6);
    let clock = 0, told = 0, changes = 0;
    for (let i = 0; i < 60 * hz; i++) { clock += 1000 / hz; const now = Math.round(clock); if (d.sample((now - told) / 1000)) changes++; told = now; }
    expect(changes).toBe(0);
    expect(Math.abs(d.budgetMs - 1000 / hz)).toBeLessThan(0.3);
    expect(base).toBe(Math.ceil(1000 / hz));
  });

  it('tells a 60 Hz display that misses every second frame from one of 30 Hz', () => {
    const d = new DynamicResolution(0.6);
    // 26 ms of work at full size: a steady 30 fps, exactly like a capped display, until the picture gets smaller.
    play(d, machine(60, 4, 22), 20);
    expect(d.scale).toBeLessThan(0.8);
    expect(machine(60, 4, 22)(d.scale)).toBeCloseTo(1000 / 60, 3);
    expect(d.budgetMs).toBeCloseTo(1000 / 60, 1);
  });

  it.each([30, 48, 50, 60, 120, 144])('still helps a machine that is really too slow for %i Hz', (hz) => {
    const d = new DynamicResolution(0.6);
    const interval = 1000 / hz;
    // One easy second shows the display; then the scene needs a third more than there is.
    const frame = machine(hz, interval * 0.1, interval * 1.2);
    play(d, (scale, t) => (t < 4 ? interval : frame(scale)), 34);
    expect(d.scale).toBeLessThan(1);
    expect(frame(d.scale)).toBeCloseTo(interval, 3);
  });

  it('undoes a descent that brings nothing, and does not try again and again', () => {
    const d = new DynamicResolution(0.6);
    // The processor is the brake: 22 ms per frame whatever the size of the picture (variable refresh).
    play(d, () => 22, 60);
    expect(d.scale).toBe(1);
    const later = play(d, () => 22, 600);
    expect(later.changes).toBe(0);
    // On a fixed 60 Hz display the same brake shows as a mix of one and two refreshes.
    const mixed = new DynamicResolution(0.6);
    let i = 0;
    const brake = (): number => (i++ % 3 === 0 ? 1000 / 30 : 1000 / 60);
    play(mixed, brake, 60);
    expect(mixed.scale).toBe(1);
    expect(play(mixed, brake, 600).changes).toBe(0);
  });

  it('believes in the display again when the brake is gone', () => {
    const d = new DynamicResolution(0.6);
    feed(d, 1000 / 30, 20);
    feed(d, 1000 / 60, 5);
    expect(d.budgetMs).toBeCloseTo(1000 / 60, 1);
    play(d, machine(60, 4, 22), 20);
    expect(d.scale).toBeLessThan(0.8);
  });

  it('gives up little sharpness for frames beyond 60', () => {
    const d = new DynamicResolution(0.6);
    // Too heavy for 144 Hz at any size, comfortable for 72.
    let i = 0;
    play(d, (scale) => (i++ % 2 === 0 ? 1000 / 72 : Math.max(1000 / 144, (1000 / 72) * scale)), 30);
    expect(d.scale).toBeGreaterThanOrEqual(0.8);
  });
});
