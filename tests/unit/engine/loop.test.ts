import { describe, expect, it, vi } from 'vitest';
import { Loop, MAX_FRAME_DT, type LoopHost } from '../../../src/engine/Loop';

class FakeHost implements LoopHost {
  cb: ((ms: number) => void) | null = null;
  isHidden = false;
  private watch: (() => void) | null = null;
  request(cb: (ms: number) => void): number { this.cb = cb; return 1; }
  cancel(): void { this.cb = null; }
  hidden(): boolean { return this.isHidden; }
  onVisibility(cb: () => void): () => void { this.watch = cb; return () => { this.watch = null; }; }
  tick(ms: number): void { this.cb?.(ms); }
  setHidden(v: boolean): void { this.isHidden = v; this.watch?.(); }
}

describe('Loop', () => {
  it('clamps long frames and reports the raw interval', () => {
    const host = new FakeHost();
    const frame = vi.fn();
    const loop = new Loop({ frame, manual: false, host });
    loop.start();
    host.tick(1000);
    host.tick(1016);
    host.tick(3016);
    expect(frame.mock.calls[1]![0]).toBeCloseTo(0.016, 9);
    expect(frame.mock.calls[2]).toEqual([MAX_FRAME_DT, 2, true]);
  });

  it('sleeps while the tab is hidden and does not jump when it comes back', () => {
    const host = new FakeHost();
    const frame = vi.fn();
    const visibility = vi.fn();
    const loop = new Loop({ frame, visibility, manual: false, host });
    loop.start();
    host.tick(0);
    host.setHidden(true);
    expect(host.cb).toBeNull();
    host.setHidden(false);
    host.tick(60_000);
    expect(frame.mock.lastCall![0]).toBeCloseTo(1 / 60, 9);
    expect(visibility.mock.calls).toEqual([[true], [false]]);
  });

  it('only moves by hand with the manual clock and draws the last step', () => {
    const host = new FakeHost();
    const frame = vi.fn();
    const loop = new Loop({ frame, manual: true, host });
    loop.start();
    expect(host.cb).toBeNull();
    loop.advance(0.5, 60);
    expect(frame).toHaveBeenCalledTimes(30);
    expect(frame.mock.calls.reduce((a, c) => a + (c[0] as number), 0)).toBeCloseTo(0.5, 9);
    expect(frame.mock.calls.filter((c) => c[2]).length).toBe(1);
    expect(frame.mock.lastCall![2]).toBe(true);
    frame.mockClear();
    loop.advance(0);
    expect(frame.mock.calls).toEqual([[0, 0, true]]);
  });

  it('stops for good on dispose', () => {
    const host = new FakeHost();
    const loop = new Loop({ frame: vi.fn(), manual: false, host });
    loop.start();
    loop.dispose();
    expect(host.cb).toBeNull();
    host.setHidden(false);
    expect(host.cb).toBeNull();
  });
});
