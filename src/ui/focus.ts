/** One cursor for keyboard, gamepad, mouse and touch. Focusable elements carry `data-f`. */

/** Axis-aligned box in CSS pixels. */
export interface Box { left: number; top: number; right: number; bottom: number }

const cx = (b: Box): number => (b.left + b.right) / 2;
const cy = (b: Box): number => (b.top + b.bottom) / 2;
/** How much sideways distance costs compared with distance along the pressed direction. */
const SIDE_COST = 2.4;

/**
 * Best target when moving from a box in a direction, or -1. Boxes that share the row or column of the origin win over
 * diagonal ones; when nothing lies ahead the search wraps to the opposite end of the same row or column.
 */
export function pickNext(from: Box, dx: number, dy: number, boxes: readonly Box[]): number {
  const horizontal = dx !== 0;
  const dir = horizontal ? Math.sign(dx) : Math.sign(dy);
  if (dir === 0) return -1;
  const size = horizontal ? from.right - from.left : from.bottom - from.top;
  let best = -1;
  let bestCost = Infinity;
  let far = -1;
  let farCost = Infinity;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i]!;
    const ahead = (horizontal ? cx(b) - cx(from) : cy(b) - cy(from)) * dir;
    const gap = horizontal ? Math.max(0, b.top - from.bottom, from.top - b.bottom) : Math.max(0, b.left - from.right, from.left - b.right);
    const drift = horizontal ? Math.abs(cy(b) - cy(from)) : Math.abs(cx(b) - cx(from));
    if (ahead > Math.min(4, size * 0.25)) {
      const cost = ahead + gap * SIDE_COST * 2 + drift * (gap > 0 ? SIDE_COST : 0.35);
      if (cost < bestCost) { bestCost = cost; best = i; }
    } else if (gap === 0 && ahead < 0) {
      const cost = ahead + drift * 0.35;
      if (cost < farCost) { farCost = cost; far = i; }
    }
  }
  return best >= 0 ? best : far;
}

/** Hooks of the focus manager. */
export interface FocusOptions {
  /** The cursor moved because the player moved it. */
  onMove(): void;
  /** Used to decide whether a press animation runs. */
  onPress(el: HTMLElement): void;
}

/** Keeps exactly one focused element inside the active scope (a screen, the pause overlay or a dialog). */
export class FocusManager {
  /** Element under the cursor. */
  current: HTMLElement | null = null;
  private scopes: HTMLElement[] = [];
  private readonly steps = new WeakMap<HTMLElement, (dx: number, dy: number) => boolean>();
  private readonly undo: (() => void)[] = [];

  constructor(root: HTMLElement, private readonly o: FocusOptions) {
    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void, capture = false): void => {
      root.addEventListener(type, fn, capture);
      this.undo.push(() => root.removeEventListener(type, fn, capture));
    };
    on('pointerover', (e) => { if (e.pointerType === 'mouse') this.hover(e.target); });
    on('pointerdown', (e) => { const el = this.owner(e.target); if (el) { this.set(el, { quiet: true }); this.o.onPress(el); } });
    on('focusin', (e) => { const el = this.owner(e.target); if (el && el !== this.current) this.set(el, { quiet: true }); });
    // Enter and Space already arrive as `confirm` from the input manager: a native click on top would fire twice.
    const mute = (e: KeyboardEvent): void => { if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') && !(e.target instanceof HTMLInputElement)) e.preventDefault(); };
    on('keydown', mute, true);
    on('keyup', mute, true);
  }

  /** Active container, or null when no menu is open. */
  get scope(): HTMLElement | null { return this.scopes.at(-1) ?? null; }

  /** Replace every scope with one container and focus its `data-default` element (or `prefer`, a `data-f` value). */
  open(el: HTMLElement | null, prefer?: string): void {
    this.scopes = el ? [el] : [];
    this.enter(prefer);
  }

  /** Put a dialog on top. */
  push(el: HTMLElement): HTMLElement | null { const before = this.current; this.scopes.push(el); this.enter(); return before; }

  /** Close the top dialog and give the cursor back. */
  pop(to: HTMLElement | null): void { this.scopes.pop(); this.current = null; if (to?.isConnected) this.set(to, { quiet: true }); else this.enter(); }

  /** Let an element use directions itself (steppers, sliders). Return true to consume the step. */
  steer(el: HTMLElement, fn: (dx: number, dy: number) => boolean): void { this.steps.set(el, fn); }

  /** Move the cursor to an element. Its `focused` event says in `detail.hover` whether a mouse was only passing over it: showing is fine then, choosing is not. */
  set(el: HTMLElement, { quiet = false, hover = false } = {}): void {
    if (el === this.current) return;
    this.current?.classList.remove('is-focus');
    this.current = el;
    el.classList.add('is-focus');
    if (document.activeElement !== el && !(document.activeElement instanceof HTMLInputElement && el.contains(document.activeElement))) el.focus({ preventScroll: true });
    if (el.closest('.scroll')) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    el.dispatchEvent(new CustomEvent('focused', { bubbles: true, detail: { hover } }));
    if (!quiet) this.o.onMove();
  }

  /** Step from the menu input. */
  nav(dx: number, dy: number): void {
    const from = this.current;
    if (!from?.isConnected) { this.enter(); return; }
    if (this.steps.get(from)?.(dx, dy)) return;
    const list = this.targets().filter((el) => el !== from);
    const next = pickNext(from.getBoundingClientRect(), dx, dy, list.map((el) => el.getBoundingClientRect()));
    if (next >= 0) this.set(list[next]!);
  }

  /** Activate the focused element. */
  confirm(): void {
    const el = this.current;
    if (!el?.isConnected || !this.scope?.contains(el)) return;
    this.o.onPress(el);
    el.click();
  }

  dispose(): void { for (const u of this.undo) u(); this.scopes = []; this.current = null; }

  private targets(): HTMLElement[] {
    return [...(this.scope?.querySelectorAll<HTMLElement>('[data-f]') ?? [])].filter((el) => el.offsetParent !== null && !el.hasAttribute('disabled'));
  }

  private owner(target: EventTarget | null): HTMLElement | null {
    const el = target instanceof Element ? target.closest<HTMLElement>('[data-f]') : null;
    return el && this.scope?.contains(el) && !el.hasAttribute('disabled') ? el : null;
  }

  private hover(target: EventTarget | null): void { const el = this.owner(target); if (el) this.set(el, { hover: true }); }

  private enter(prefer?: string): void {
    this.current?.classList.remove('is-focus');
    this.current = null;
    const all = this.targets();
    const first = (prefer ? all.find((el) => el.dataset.f === prefer) : undefined) ?? all.find((el) => el.hasAttribute('data-default')) ?? all[0];
    if (first) this.set(first, { quiet: true });
  }
}
