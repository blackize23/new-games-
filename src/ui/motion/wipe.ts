import { gsap } from 'gsap';
import { h } from '../dom';
import { motion } from './index';

/** Longest wait for the cover animation in real time, so a stalled clock never blocks navigation. */
const PATIENCE_MS = 420;

/** Transition between screens: three leaning blades cross the picture, like the two ones and the ball trail of the logo. */
export class Wipe {
  readonly el = h('div', { class: 'wipe', 'aria-hidden': 'true' }, h('i', { class: 'wipe-lime' }), h('i', { class: 'wipe-white' }), h('i', { class: 'wipe-body' }));
  /** True while the picture is hidden. */
  covered = false;
  private readonly blades = [...this.el.children];

  /** Hide the picture. Resolves when nothing behind can be seen. */
  cover(): Promise<void> {
    if (this.covered) return Promise.resolve();
    this.covered = true;
    this.el.classList.add('is-on');
    gsap.killTweensOf(this.blades);
    return new Promise((resolve) => {
      let finished = false;
      const done = (): void => { if (!finished) { finished = true; gsap.set(this.blades, { xPercent: 0, opacity: 1 }); resolve(); } };
      setTimeout(done, PATIENCE_MS);
      if (motion.reduced) { gsap.fromTo(this.blades, { opacity: 0, xPercent: 0 }, { opacity: 1, duration: 0.1, onComplete: done }); return; }
      gsap.fromTo(this.blades, { xPercent: -112, opacity: 1 }, { xPercent: 0, duration: 0.22, stagger: 0.035, ease: 'power3.in', onComplete: done });
    });
  }

  /** Hide the picture at once (a change of screen nobody announced). */
  cut(): void {
    gsap.killTweensOf(this.blades);
    this.covered = true;
    this.el.classList.add('is-on');
    gsap.set(this.blades, { xPercent: 0, opacity: 1 });
  }

  /** Uncover the new picture. */
  reveal(): void {
    if (!this.covered) return;
    this.covered = false;
    gsap.killTweensOf(this.blades);
    const off = (): void => { if (!this.covered) this.el.classList.remove('is-on'); };
    if (motion.reduced) { gsap.to(this.blades, { opacity: 0, duration: 0.12, onComplete: off }); return; }
    gsap.to([...this.blades].reverse(), { xPercent: 112, duration: 0.34, stagger: 0.05, ease: 'power3.inOut', onComplete: off });
  }
}
