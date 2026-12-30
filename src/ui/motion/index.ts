/**
 * Movement vocabulary of the interface. Fast in, elastic settle; numbers slam; nothing fades in politely.
 * Every helper leaves the element clean (no inline transforms) and becomes a short cut-in when motion is reduced.
 */
import { gsap } from 'gsap';

export { Wipe } from './wipe';
export { logoReveal, studioIdent } from './logo';
export { victory } from './victory';

/** Motion preferences, kept in sync with the settings by the shell. */
export const motion = { reduced: false };

type Targets = Element | Iterable<Element> | null | undefined;
const list = (t: Targets): Element[] => (!t ? [] : t instanceof Element ? [t] : [...t]);

/** Slide a stack of elements in from one side, one after the other. */
export function stack(targets: Targets, { from = 'left', delay = 0, gap = 0.035, distance = 90 }: { from?: 'left' | 'right' | 'up' | 'down'; delay?: number; gap?: number; distance?: number } = {}): void {
  const els = list(targets);
  if (els.length === 0) return;
  gsap.killTweensOf(els);
  if (motion.reduced) { gsap.fromTo(els, { opacity: 0 }, { opacity: 1, duration: 0.12, delay, clearProps: 'opacity' }); return; }
  const s = from === 'left' || from === 'up' ? -1 : 1;
  const axis = from === 'left' || from === 'right' ? 'x' : 'y';
  gsap.fromTo(els, { [axis]: s * distance, opacity: 0 }, { [axis]: 0, duration: 0.3, delay, stagger: gap, ease: 'back.out(1.5)', clearProps: 'transform' });
  gsap.fromTo(els, { opacity: 0 }, { opacity: 1, duration: 0.07, delay, stagger: gap, ease: 'none', clearProps: 'opacity' });
}

/** Stop whatever an element is doing and leave it clean: for graphics that are shown again while they were folding away. */
export function rest(target: Element): void { gsap.killTweensOf(target); gsap.set(target, { clearProps: 'transform,transformOrigin,opacity' }); }

/** Drop a number, mark or word onto the screen: big, fast, with a squashed landing. */
export function slam(target: Element | null | undefined, { from = 2.4, delay = 0 }: { from?: number; delay?: number } = {}): void {
  if (!target) return;
  gsap.killTweensOf(target);
  if (motion.reduced) { gsap.fromTo(target, { opacity: 0 }, { opacity: 1, duration: 0.1, delay, clearProps: 'opacity' }); return; }
  gsap.timeline({ delay, onComplete: () => { gsap.set(target, { clearProps: 'transform,opacity' }); } })
    .fromTo(target, { scale: from, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.13, ease: 'power3.in', immediateRender: true })
    .to(target, { scaleX: 1.12, scaleY: 0.86, duration: 0.05, ease: 'power2.out' })
    .to(target, { scaleX: 1, scaleY: 1, duration: 0.26, ease: 'elastic.out(1.1, 0.45)' });
}

/** Throw a slab open from its left edge. */
export function unfold(target: Element | null | undefined, { delay = 0, origin = 'left center' }: { delay?: number; origin?: string } = {}): void {
  if (!target) return;
  gsap.killTweensOf(target);
  if (motion.reduced) { gsap.fromTo(target, { opacity: 0 }, { opacity: 1, duration: 0.1, delay, clearProps: 'opacity' }); return; }
  gsap.fromTo(target, { scaleX: 0, transformOrigin: origin }, { scaleX: 1, duration: 0.26, delay, ease: 'back.out(1.25)', clearProps: 'transform,transformOrigin' });
}

/** Fold a slab away and run `done`. */
export function fold(target: Element | null | undefined, done?: () => void, origin = 'right center'): void {
  if (!target) { done?.(); return; }
  gsap.killTweensOf(target);
  gsap.to(target, {
    ...(motion.reduced ? { opacity: 0 } : { scaleX: 0, transformOrigin: origin }), duration: motion.reduced ? 0.08 : 0.15, ease: 'power3.in',
    onComplete: () => { done?.(); gsap.set(target, { clearProps: 'transform,transformOrigin,opacity' }); },
  });
}

/** Count a figure up and hand each value to `write`. */
export function countUp(to: number, write: (v: number) => void, { duration = 0.5, delay = 0, from = 0 }: { duration?: number; delay?: number; from?: number } = {}): void {
  if (motion.reduced || to === from) { write(to); return; }
  const o = { v: from };
  write(from);
  gsap.to(o, { v: to, duration, delay, ease: 'power3.out', onUpdate: () => write(o.v), onComplete: () => write(to) });
}

/** Squash and slash of a pressed element. The CSS answers on the same frame; the class only has to be re-armed. */
export function press(el: HTMLElement): void {
  el.classList.remove('is-press');
  void el.offsetWidth;
  el.classList.add('is-press');
  gsap.delayedCall(0.16, () => el.classList.remove('is-press'));
}

/** Refuse: a short sideways shake. */
export function shake(el: Element): void {
  if (motion.reduced) return;
  gsap.fromTo(el, { x: -7 }, { x: 0, duration: 0.32, ease: 'elastic.out(1.4, 0.22)', clearProps: 'transform' });
}
