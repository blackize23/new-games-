import { place, quart, stop, Timeline } from '../../core/tween';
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
    stop(this.blades);
    return new Promise((resolve) => {
      let finished = false;
      const done = (): void => { if (!finished) { finished = true; place(this.blades, { xPercent: 0, opacity: 1 }); resolve(); } };
      setTimeout(done, PATIENCE_MS);
      if (motion.reduced) { new Timeline({ done }).fromTo(this.blades, { opacity: 0, xPercent: 0 }, { opacity: 1 }, { duration: 0.1 }); return; }
      new Timeline({ done }).fromTo(this.blades, { xPercent: -112, opacity: 1 }, { xPercent: 0 }, { duration: 0.22, stagger: 0.035, ease: quart.in });
    });
  }

  /** Hide the picture at once (a change of screen nobody announced). */
  cut(): void {
    stop(this.blades);
    this.covered = true;
    this.el.classList.add('is-on');
    place(this.blades, { xPercent: 0, opacity: 1 });
  }

  /** Uncover the new picture. */
  reveal(): void {
    if (!this.covered) return;
    this.covered = false;
    stop(this.blades);
    const off = (): void => { if (!this.covered) this.el.classList.remove('is-on'); };
    if (motion.reduced) { new Timeline({ done: off }).to(this.blades, { opacity: 0 }, { duration: 0.12 }); return; }
    new Timeline({ done: off }).to([...this.blades].reverse(), { xPercent: 112 }, { duration: 0.34, stagger: 0.05, ease: quart.inOut });
  }
}
