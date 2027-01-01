import { back, cubic, elastic, quart, quint, Timeline } from '../../core/tween';
import { motion } from './index';

/** The ident plays while the page is still loading: no frame, however late, takes more than this from it. Seconds. */
const IDENT_STEP = 1 / 24;

/** T33 STUDIOS ident: the three blocks of the monogram land like three steps of a run-up, then a blade cuts through. */
export function studioIdent(root: HTMLElement, { onImpact, done }: { onImpact: () => void; done: () => void }): Timeline {
  const mark = root.querySelector('.ident-mark');
  const word = root.querySelector('.ident-word');
  const slash = root.querySelector('.ident-slash');
  const tl = new Timeline({ done, most: IDENT_STEP });
  if (motion.reduced) return tl.fromTo(root, { opacity: 0 }, { opacity: 1 }, { duration: 0.2 }).to(root, { opacity: 0 }, { duration: 0.2 }, 1.2);
  tl.set(root, { opacity: 1 }).call(onImpact, 0.28);
  root.querySelectorAll('.t33 path').forEach((block, i) => {
    tl.fromTo(block, { y: i === 1 ? 26 : -26, opacity: 0 }, { y: 0, opacity: 1 }, { duration: 0.16, ease: quint.in }, 0.12 + i * 0.19)
      .fromTo(mark, { y: 9 }, { y: 0 }, { duration: 0.18, ease: back(3) }, 0.28 + i * 0.19);
  });
  return tl
    .fromTo(slash, { scaleX: 0, transformOrigin: 'left center' }, { scaleX: 1 }, { duration: 0.2, ease: quart.in }, 0.78)
    .set(slash, { transformOrigin: 'right center' })
    .to(slash, { scaleX: 0 }, { duration: 0.24, ease: quart.out })
    .fromTo(word, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 -5% 0 0)' }, { duration: 0.26, ease: quart.out }, 0.98)
    .to(root, { x: -70, opacity: 0 }, { duration: 0.16, ease: quart.in }, 1.86);
}

/** Official logo reveal. The artwork only moves, scales uniformly and gets light in front of or behind it. */
export function logoReveal(root: HTMLElement, { onImpact }: { onImpact?: () => void } = {}): Timeline {
  const art = root.querySelector('.logo-art');
  const beams = root.querySelectorAll('.logo-beam');
  const sheen = root.querySelector('.logo-sheen');
  const tl = new Timeline();
  if (motion.reduced) { onImpact?.(); return tl.fromTo(art, { opacity: 0 }, { opacity: 1 }, { duration: 0.25 }).set(beams, { opacity: 0.6 }, 0); }
  return tl
    .fromTo(beams, { yPercent: -120, opacity: 1 }, { yPercent: 0 }, { duration: 0.2, stagger: 0.06, ease: quart.in })
    .fromTo(art, { scale: 1.9, opacity: 0 }, { scale: 1, opacity: 1 }, { duration: 0.17, ease: quint.in }, 0.2)
    .call(() => onImpact?.(), 0.37)
    .fromTo(art, { scale: 0.93 }, { scale: 1 }, { duration: 0.5, ease: elastic(1.1, 0.5), wait: true }, 0.37)
    .fromTo(beams, { filter: 'brightness(2.6)' }, { filter: 'brightness(1)' }, { duration: 0.5, ease: cubic.out }, 0.37)
    .fromTo(sheen, { backgroundPosition: '170% 0' }, { backgroundPosition: '-70% 0' }, { duration: 0.75, ease: cubic.inOut }, 0.55);
}
