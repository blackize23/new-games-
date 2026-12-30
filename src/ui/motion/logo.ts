import { gsap } from 'gsap';
import { motion } from './index';

/** T33 STUDIOS ident: the three blocks of the monogram land like three steps of a run-up, then a blade cuts through. */
export function studioIdent(root: HTMLElement, { onImpact, done }: { onImpact: () => void; done: () => void }): gsap.core.Timeline {
  const blocks = root.querySelectorAll('.t33 path');
  const word = root.querySelector('.ident-word');
  const slash = root.querySelector('.ident-slash');
  const tl = gsap.timeline({ onComplete: done });
  if (motion.reduced) return tl.fromTo(root, { opacity: 0 }, { opacity: 1, duration: 0.2 }).to(root, { opacity: 0, duration: 0.2 }, 1.2);
  tl.set(root, { opacity: 1 }).call(onImpact, undefined, 0.28);
  blocks.forEach((b, i) => {
    tl.fromTo(b, { y: i === 1 ? 26 : -26, opacity: 0 }, { y: 0, opacity: 1, duration: 0.16, ease: 'power4.in' }, 0.12 + i * 0.19)
      .fromTo(root.querySelector('.ident-mark'), { y: 9 }, { y: 0, duration: 0.18, ease: 'back.out(3)' }, 0.28 + i * 0.19);
  });
  return tl
    .fromTo(slash, { scaleX: 0, transformOrigin: 'left center' }, { scaleX: 1, duration: 0.2, ease: 'power3.in' }, 0.78)
    .set(slash, { transformOrigin: 'right center' })
    .to(slash, { scaleX: 0, duration: 0.24, ease: 'power3.out' })
    .fromTo(word, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 -5% 0 0)', duration: 0.26, ease: 'power3.out' }, 0.98)
    .to(root, { xPercent: 0, duration: 0.62 })
    .to(root, { x: -70, opacity: 0, duration: 0.16, ease: 'power3.in' });
}

/** Official logo reveal. The artwork only moves, scales uniformly and gets light in front of or behind it. */
export function logoReveal(root: HTMLElement, { onImpact }: { onImpact?: () => void } = {}): gsap.core.Timeline {
  const art = root.querySelector('.logo-art');
  const beams = root.querySelectorAll('.logo-beam');
  const sheen = root.querySelector('.logo-sheen');
  const tl = gsap.timeline();
  if (motion.reduced) { onImpact?.(); return tl.fromTo(art, { opacity: 0 }, { opacity: 1, duration: 0.25 }).set(beams, { opacity: 0.6 }, 0); }
  return tl
    .fromTo(beams, { yPercent: -120, opacity: 1 }, { yPercent: 0, duration: 0.2, stagger: 0.06, ease: 'power3.in' })
    .fromTo(art, { scale: 1.9, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.17, ease: 'power4.in' }, 0.2)
    .call(() => onImpact?.(), undefined, 0.37)
    .fromTo(art, { scale: 0.93 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1.1, 0.5)', immediateRender: false }, 0.37)
    .fromTo(beams, { filter: 'brightness(2.6)' }, { filter: 'brightness(1)', duration: 0.5, ease: 'power2.out' }, 0.37)
    .fromTo(sheen, { backgroundPosition: '170% 0' }, { backgroundPosition: '-70% 0', duration: 0.75, ease: 'power2.inOut' }, 0.55);
}
