/**
 * Tween engine of the interface: moves DOM elements along timelines, on the display clock or by hand from the capture tools.
 * A transform is written over the one the style sheet gives (the lean of a slab survives), and the engine sleeps when nothing moves.
 */

export type Ease = (t: number) => number;

const power = (n: number): { in: Ease; out: Ease; inOut: Ease } => ({
  in: (t) => t ** n,
  out: (t) => 1 - (1 - t) ** n,
  inOut: (t) => (t < 0.5 ? (2 * t) ** n / 2 : 1 - (2 * (1 - t)) ** n / 2),
});
export const linear: Ease = (t) => t;
export const quad = power(2);
export const cubic = power(3);
export const quart = power(4);
export const quint = power(5);
/** Goes past the end by `over` and comes back. */
export const back = (over: number): Ease => (t) => 1 + (t - 1) ** 2 * ((over + 1) * (t - 1) + over);
/** Rings around the end like a spring: `amplitude` from 1 up, `period` as a share of the duration. */
export const elastic = (amplitude: number, period: number): Ease => {
  const turn = (2 * Math.PI) / period;
  const shift = Math.asin(1 / amplitude) / turn;
  return (t) => (t >= 1 ? 1 : 1 + amplitude * 2 ** (-10 * t) * Math.sin((t - shift) * turn));
};

type Moves = Record<'x' | 'y' | 'xPercent' | 'yPercent' | 'scaleX' | 'scaleY', number>;
type Texts = Record<'transformOrigin' | 'clipPath' | 'filter' | 'backgroundPosition', string>;
/** What an element can be moved through. Texts are blended number by number, so both ends need the same shape. */
export interface Look extends Partial<Moves>, Partial<Texts> { scale?: number; opacity?: number }
export interface Motion {
  /** Seconds. */
  duration: number;
  ease?: Ease;
  /** Seconds between one target and the next. */
  stagger?: number;
  /** Inline styles to drop from each target when it arrives. */
  clear?: readonly ('transform' | 'transformOrigin' | 'opacity' | 'clipPath')[];
  /** Leave the target alone until its turn, instead of putting it at the start at once. */
  wait?: boolean;
}
type Styled = HTMLElement | SVGElement;
export type Targets = Element | Iterable<Element> | null | undefined;

const list = (t: Targets): Styled[] => (!t ? [] : Symbol.iterator in t ? [...t] : [t]) as Styled[];
const REST: Moves = { x: 0, y: 0, xPercent: 0, yPercent: 0, scaleX: 1, scaleY: 1 };
const NUMBER = /-?\d+(\.\d+)?/g;
/** Where the engine has put each element, over the transform of its style sheet (unknown until it is in the page). */
const poses = new WeakMap<Element, Moves & { sheet?: string }>();

/** One scale for both axes is only a shorthand. */
const spread = ({ scale, ...look }: Look): Look => (scale === undefined ? look : { scaleX: scale, scaleY: scale, ...look });

/** The values an element has now, for the keys of `look`. */
function current(el: Styled, look: Look): Look {
  const now: Record<string, number | string> = {};
  for (const key of Object.keys(look)) {
    if (key in REST) now[key] = (poses.get(el) ?? REST)[key as keyof Moves];
    else {
      const value = el.style[key as 'opacity' | keyof Texts] || getComputedStyle(el)[key as 'opacity' | keyof Texts];
      now[key] = key === 'opacity' ? Number(value === '' ? 1 : value) : value;
    }
  }
  return now;
}

function blend(a: number | string, b: number | string, t: number): number | string {
  if (typeof b === 'number') return Number(a) + (b - Number(a)) * t;
  const from = String(a).match(NUMBER) ?? [];
  let i = 0;
  return b.replace(NUMBER, (n) => { const start = Number(from[i++] ?? n); return String(start + (Number(n) - start) * t); });
}

/** Put an element at `t` between two looks. */
function put(el: Styled, from: Look, to: Look, t: number): void {
  let moved = false;
  for (const [key, end] of Object.entries(to) as [string, number | string][]) {
    const value = blend((from as Record<string, number | string>)[key] ?? end, end, t);
    if (key in REST) {
      let pose = poses.get(el);
      if (!pose) poses.set(el, (pose = { ...REST }));
      pose[key as keyof Moves] = value as number;
      moved = true;
    } else el.style[key as 'opacity' | keyof Texts] = String(value);
  }
  const p = moved ? poses.get(el) : undefined;
  if (!p) return;
  if (p.sheet === undefined && el.isConnected) {
    el.style.transform = '';
    const sheet = getComputedStyle(el).transform;
    p.sheet = sheet === 'none' ? '' : sheet;
  }
  el.style.transform = `translate(${p.xPercent}%, ${p.yPercent}%) translate(${p.x}px, ${p.y}px) ${p.sheet ?? ''} scale(${p.scaleX}, ${p.scaleY})`;
}

/** Drop inline styles, and with the transform what the engine remembers of it. */
export function clean(targets: Targets, styles: NonNullable<Motion['clear']>): void {
  for (const el of list(targets)) {
    for (const s of styles) el.style[s] = '';
    if (styles.includes('transform')) poses.delete(el);
  }
}

/** Put elements at a look at once. */
export function place(targets: Targets, look: Look): void { const to = spread(look); for (const el of list(targets)) put(el, to, to, 1); }

interface Part { el: Element | null; at: number; duration: number; ease: Ease; draw: (t: number) => void; arrive?: () => void; over?: boolean }

const live = new Set<Timeline>();

/** Movements and cues laid along one clock. Every method adds at `at` seconds, or after everything added so far. */
export class Timeline {
  private time: number;
  private end = 0;
  private parts: Part[] = [];

  /** `most`: longest step it takes at once, seconds. A page that freezes while loading then delays the movement instead of eating it. */
  constructor({ delay = 0, done, most = Infinity }: { delay?: number; done?: () => void; most?: number } = {}) {
    this.time = -delay;
    this.done = done;
    this.most = most;
    live.add(this);
    wake();
  }
  private readonly done: (() => void) | undefined;
  private readonly most: number;

  /** Move from where the target is when its turn comes. */
  to(targets: Targets, look: Look, motion: Motion, at = this.end): this { return this.move(targets, null, look, motion, at); }

  /** Move between two known looks. The first is shown at once unless `wait` is set. */
  fromTo(targets: Targets, from: Look, look: Look, motion: Motion, at = this.end): this { return this.move(targets, from, look, motion, at); }

  /** Put the target at a look when the time comes. */
  set(targets: Targets, look: Look, at = this.end): this { return this.move(targets, null, look, { duration: 0 }, at); }

  /** Run something when the time comes. */
  call(run: () => void, at = this.end): this { return this.add({ el: null, at, duration: 0, ease: linear, draw: run }); }

  /** Hand the progress, already eased, to `draw` on every step. */
  run(draw: (t: number) => void, { duration, ease = linear }: Pick<Motion, 'duration' | 'ease'>, at = this.end): this { return this.add({ el: null, at, duration, ease, draw }); }

  kill(): void { live.delete(this); }

  /** Forget the movements of some elements. A timeline left with nothing to move ends without a word. */
  drop(els: readonly Element[]): void {
    const kept = this.parts.filter((p) => !p.el || !els.includes(p.el));
    if (kept.length === this.parts.length) return;
    this.parts = kept;
    if (!kept.some((p) => p.el && !p.over)) this.kill();
  }

  /** Move the clock on. */
  step(dt: number): void {
    this.time += Math.min(dt, this.most);
    for (const part of this.parts) {
      if (part.over || this.time < part.at) continue;
      const t = part.duration > 0 ? Math.min(1, (this.time - part.at) / part.duration) : 1;
      part.over = t === 1;
      part.draw(t === 1 ? 1 : part.ease(t));
      if (part.over) part.arrive?.();
      if (!live.has(this)) return;
    }
    if (this.time < this.end) return;
    this.kill();
    this.done?.();
  }

  private move(targets: Targets, from: Look | null, look: Look, { duration, ease = quad.out, stagger = 0, clear, wait }: Motion, at: number): this {
    const to = spread(look);
    list(targets).forEach((el, i) => {
      let start: Look | null = null;
      const open = (): Look => {
        start = { ...current(el, to), ...(from && spread(from)) };
        if (from) put(el, start, start, 1);
        return start;
      };
      if (from && !wait) open();
      this.add({ el, at: at + i * stagger, duration, ease, draw: (t) => put(el, start ?? open(), to, t), ...(clear && { arrive: () => clean(el, clear) }) });
    });
    return this;
  }

  private add(part: Part): this {
    this.parts.push(part);
    this.end = Math.max(this.end, part.at + part.duration);
    return this;
  }
}

/** Stop everything that moves these elements, where they are. */
export function stop(targets: Targets): void { const els = list(targets); for (const t of [...live]) t.drop(els); }

/** Run something in a while, on the clock of the interface. */
export function after(seconds: number, run: () => void): Timeline { return new Timeline({ delay: seconds, done: run }); }

/** A longer gap than this between two frames, seconds, is a stall: the movement goes on from where it was, one frame later. */
const STALL = 0.5;
const FRAME = 1 / 30;
let frame = 0;
let last = 0;
let byHand = false;

function step(dt: number): void { for (const t of [...live]) if (live.has(t)) t.step(dt); }

function tick(now: number): void {
  const dt = (now - last) / 1000;
  last = now;
  try { step(dt > STALL ? FRAME : Math.max(0, dt)); } finally { frame = live.size > 0 && !byHand ? requestAnimationFrame(tick) : 0; }
}

function wake(): void {
  if (frame !== 0 || byHand || typeof requestAnimationFrame !== 'function') return;
  last = performance.now();
  frame = requestAnimationFrame(tick);
}

/** The clock of the interface, for the capture tools: once taken it only moves with `step`. */
export const clock = {
  take(): void { byHand = true; if (frame !== 0) cancelAnimationFrame(frame); frame = 0; },
  step,
};
