/**
 * Movement vocabulary of the interface. Fast in, elastic settle; numbers slam; nothing fades in politely.
 * Every helper leaves the element clean (no inline transforms) and becomes a short cut-in when motion is reduced.
 */
import { after, back, clean, cubic, elastic, linear, quart, stop, Timeline, type Targets } from '../../core/tween';

export { Wipe } from './wipe';
export { logoReveal, studioIdent } from './logo';
export { victory } from './victory';

/** Motion preferences, kept in sync with the settings by the shell. */
export const motion = { reduced: false };

const ALL = ['transform', 'transformOrigin', 'opacity', 'clipPath'] as const;

/** The reduced version of every entrance: a cut-in with no movement. */
function cutIn(targets: Targets, delay: number, duration = 0.1): void { new Timeline({ delay }).fromTo(targets, { opacity: 0 }, { opacity: 1 }, { duration, clear: ['opacity'] }); }

/** Slide a stack of elements in from one side, one after the other. */
export function stack(targets: Targets, { from = 'left', delay = 0, gap = 0.035, distance = 90 }: { from?: 'left' | 'right' | 'up' | 'down'; delay?: number; gap?: number; distance?: number } = {}): void {
  stop(targets);
  if (motion.reduced) { cutIn(targets, delay, 0.12); return; }
  const s = from === 'left' || from === 'up' ? -1 : 1;
  const axis = from === 'left' || from === 'right' ? 'x' : 'y';
  new Timeline({ delay })
    .fromTo(targets, { [axis]: s * distance }, { [axis]: 0 }, { duration: 0.3, stagger: gap, ease: back(1.5), clear: ['transform'] })
    .fromTo(targets, { opacity: 0 }, { opacity: 1 }, { duration: 0.07, stagger: gap, ease: linear, clear: ['opacity'] }, 0);
}

/** Stop whatever an element is doing and leave it clean: for graphics that are shown again while they were folding away. */
export function rest(target: Element): void { stop(target); clean(target, ALL); }

/** Drop a number, mark or word onto the screen: big, fast, with a squashed landing. */
export function slam(target: Element | null | undefined, { from = 2.4, delay = 0 }: { from?: number; delay?: number } = {}): void {
  if (!target) return;
  stop(target);
  if (motion.reduced) { cutIn(target, delay); return; }
  new Timeline({ delay, done: () => clean(target, ['transform', 'opacity']) })
    .fromTo(target, { scale: from, opacity: 0 }, { scale: 1, opacity: 1 }, { duration: 0.13, ease: quart.in })
    .to(target, { scaleX: 1.12, scaleY: 0.86 }, { duration: 0.05, ease: cubic.out })
    .to(target, { scaleX: 1, scaleY: 1 }, { duration: 0.26, ease: elastic(1.1, 0.45) });
}

/** Throw a slab open from its left edge. */
export function unfold(target: Element | null | undefined, { delay = 0, origin = 'left center' }: { delay?: number; origin?: string } = {}): void {
  if (!target) return;
  stop(target);
  if (motion.reduced) { cutIn(target, delay); return; }
  new Timeline({ delay }).fromTo(target, { scaleX: 0, transformOrigin: origin }, { scaleX: 1 }, { duration: 0.26, ease: back(1.25), clear: ['transform', 'transformOrigin'] });
}

/** Shut a slab towards one side and run `done`. An edge passes over it: squashed letters read as a fault. Tabs over the slab go with it. */
export function fold(target: Element | null | undefined, done?: () => void, towards: 'left' | 'right' = 'right'): void {
  if (!target) { done?.(); return; }
  stop(target);
  const timeline = new Timeline({ done: () => { done?.(); clean(target, ALL); } });
  if (motion.reduced) { timeline.to(target, { opacity: 0 }, { duration: 0.08 }); return; }
  const shut = towards === 'left' ? 'inset(-100% 100% -100% 0%)' : 'inset(-100% 0% -100% 100%)';
  timeline.fromTo(target, { clipPath: 'inset(-100% 0% -100% 0%)' }, { clipPath: shut }, { duration: 0.16, ease: quart.in });
}

/** Count a figure up and hand each value to `write`. */
export function countUp(to: number, write: (v: number) => void, { duration = 0.5, delay = 0, from = 0 }: { duration?: number; delay?: number; from?: number } = {}): void {
  if (motion.reduced || to === from) { write(to); return; }
  write(from);
  new Timeline({ delay }).run((t) => write(t === 1 ? to : from + (to - from) * t), { duration, ease: quart.out });
}

/** Squash and slash of a pressed element. The CSS answers on the same frame; the class only has to be re-armed. */
export function press(el: HTMLElement): void {
  el.classList.remove('is-press');
  void el.offsetWidth;
  el.classList.add('is-press');
  after(0.16, () => el.classList.remove('is-press'));
}

/** Refuse: a short sideways shake. */
export function shake(el: Element): void {
  if (motion.reduced) return;
  new Timeline().fromTo(el, { x: -7 }, { x: 0 }, { duration: 0.32, ease: elastic(1.4, 0.22), clear: ['transform'] });
}
