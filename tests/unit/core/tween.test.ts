import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { after, back, clean, clock, cubic, elastic, linear, place, quart, stop, Timeline } from '../../../src/core/tween';

/** An element as far as the engine looks: inline styles, and what the style sheet says of its transform. */
const element = (sheet = 'none'): HTMLElement => ({ style: {}, isConnected: true, sheet }) as unknown as HTMLElement;
/** The numbers of the inline transform, in the order the engine writes them. */
const numbers = (el: HTMLElement): number[] => (el.style.transform.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

beforeEach(() => {
  clock.take();
  vi.stubGlobal('getComputedStyle', (el: { sheet: string }) => ({ transform: el.sheet, opacity: '1', filter: 'none' }));
});
afterEach(() => { clock.step(100); vi.unstubAllGlobals(); });

describe('eases', () => {
  it('start at 0 and arrive at 1', () => {
    for (const ease of [linear, cubic.in, cubic.out, cubic.inOut, quart.in, quart.out, quart.inOut, back(1.5), elastic(1.1, 0.45), elastic(1.4, 0.22)]) {
      expect(ease(0)).toBeCloseTo(0, 6);
      expect(ease(1)).toBeCloseTo(1, 6);
    }
  });

  it('go past the end when they are made to', () => {
    const top = (ease: (t: number) => number): number => Math.max(...Array.from({ length: 101 }, (_, i) => ease(i / 100)));
    expect(top(back(1.5))).toBeGreaterThan(1.05);
    expect(top(elastic(1.1, 0.45))).toBeGreaterThan(1.05);
    expect(top(quart.out)).toBeLessThanOrEqual(1);
  });
});

describe('a movement', () => {
  it('shows its first look at once, waits for its delay and leaves the element clean', () => {
    const el = element();
    new Timeline({ delay: 0.5 }).fromTo(el, { x: -80, opacity: 0 }, { x: 0, opacity: 1 }, { duration: 1, ease: linear, clear: ['transform', 'opacity'] });
    expect(numbers(el)[2]).toBe(-80);
    clock.step(0.5);
    expect(numbers(el)[2]).toBe(-80);
    clock.step(0.5);
    expect(numbers(el)[2]).toBeCloseTo(-40);
    expect(Number(el.style.opacity)).toBeCloseTo(0.5);
    clock.step(0.6);
    expect(el.style.transform).toBe('');
    expect(el.style.opacity).toBe('');
  });

  it('keeps the lean that the style sheet gives', () => {
    const el = element('matrix(1, 0, -0.2, 1, 0, 0)');
    place(el, { scaleX: 0.5 });
    expect(el.style.transform).toContain('matrix(1, 0, -0.2, 1, 0, 0) scale(0.5, 1)');
  });

  it('goes on from where the last one left the element', () => {
    const el = element();
    place(el, { xPercent: 0 });
    new Timeline().to(el, { xPercent: 100 }, { duration: 1, ease: linear });
    clock.step(0.25);
    expect(numbers(el)[0]).toBeCloseTo(25);
  });

  it('blends texts number by number', () => {
    const el = element();
    new Timeline().fromTo(el, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 -5% 0 0)' }, { duration: 1, ease: linear });
    clock.step(0.5);
    expect(el.style.clipPath).toBe('inset(0 47.5% 0 0)');
  });

  it('leaves the target alone until its turn when told to wait', () => {
    const el = element();
    new Timeline().fromTo(el, { scale: 0.9 }, { scale: 1 }, { duration: 1, wait: true }, 1);
    clock.step(0.9);
    expect(el.style.transform).toBeUndefined();
    clock.step(0.1);
    expect(numbers(el).slice(-2)).toEqual([0.9, 0.9]);
  });
});

describe('a timeline', () => {
  it('gives each target its turn and ends after the last one', () => {
    const els = [element(), element(), element()];
    const done = vi.fn();
    new Timeline({ done }).fromTo(els, { x: 0 }, { x: 10 }, { duration: 1, stagger: 0.5, ease: linear });
    clock.step(1);
    expect(els.map((el) => numbers(el)[2])).toEqual([10, 5, 0]);
    expect(done).not.toHaveBeenCalled();
    clock.step(1);
    expect(done).toHaveBeenCalledOnce();
  });

  it('is delayed by a frozen page, not cut short, when its step is bounded', () => {
    const el = element();
    new Timeline({ most: 0.1 }).fromTo(el, { x: 0 }, { x: 10 }, { duration: 1, ease: linear });
    clock.step(0.4);
    expect(numbers(el)[2]).toBeCloseTo(1, 6);
  });

  it('runs its cues once, in time', () => {
    const cue = vi.fn();
    new Timeline().call(cue, 0.3).call(() => {}, 1);
    clock.step(0.2);
    expect(cue).not.toHaveBeenCalled();
    clock.step(0.2);
    clock.step(0.2);
    expect(cue).toHaveBeenCalledOnce();
  });

  it('ends without a word when everything it moves is stopped, and goes on when only a part is', () => {
    const [a, b] = [element(), element()];
    const done = vi.fn();
    new Timeline({ done }).to([a, b], { x: 10 }, { duration: 1, ease: linear });
    stop(a);
    clock.step(0.5);
    expect(a.style.transform).toBeUndefined();
    expect(numbers(b)[2]).toBeCloseTo(5);
    stop(b);
    clock.step(1);
    expect(done).not.toHaveBeenCalled();
  });

  it('does not run again after it is killed from one of its own cues', () => {
    const later = vi.fn();
    const tl: Timeline = new Timeline({ done: later }).call(() => tl.kill(), 0.1).call(later, 0.2);
    clock.step(1);
    expect(later).not.toHaveBeenCalled();
  });
});

describe('the clock', () => {
  it('waits before running something', () => {
    const run = vi.fn();
    after(0.16, run);
    clock.step(0.1);
    expect(run).not.toHaveBeenCalled();
    clock.step(0.1);
    expect(run).toHaveBeenCalledOnce();
  });

  it('forgets an element that has been cleaned', () => {
    const el = element();
    place(el, { x: 30 });
    clean(el, ['transform']);
    new Timeline().to(el, { y: 5 }, { duration: 0 });
    clock.step(0.1);
    expect(numbers(el)[2]).toBe(0);
  });
});
