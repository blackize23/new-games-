import { describe, expect, it } from 'vitest';
import { detectTier, DynamicResolution, isSoftwareGpu, QUALITY, refineTier, TIER_ORDER, type DeviceInfo } from '../../../src/engine/quality';

const device = (over: Partial<DeviceInfo>): DeviceInfo => ({ gpu: '', cores: 8, memory: 8, devicePixelRatio: 2, mobile: false, pixels: 1_300_000, ...over });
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
      for (const k of ['pixelRatioMax', 'shadowMapSize', 'msaa', 'grassBlades', 'crowdCount', 'netDetail', 'particles'] as const) expect(b[k]).toBeGreaterThanOrEqual(a[k]);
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
    ['recent Android', { gpu: 'Adreno (TM) 740', mobile: true }, 'high'],
    ['old Android', { gpu: 'Mali-T830', mobile: true, cores: 4, memory: 2 }, 'low'],
    ['CI container', { gpu: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))', cores: 64 }, 'low'],
  ] as const)('detects %s', (_name, over, tier) => { expect(detectTier(device(over))).toBe(tier); });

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
