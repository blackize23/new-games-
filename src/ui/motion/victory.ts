import { back, elastic, quint, Timeline } from '../../core/tween';
import { motion } from './index';

/** Closing graphics of a won match: blades cross, the club name slams, the word holds with a breathing scale. */
export function victory(root: HTMLElement): Timeline {
  const blades = root.querySelectorAll('.v-blade');
  const words = root.querySelectorAll('.v-word');
  const rest = root.querySelectorAll('.v-rest');
  const tl = new Timeline();
  if (motion.reduced) return tl.fromTo([...words, ...rest], { opacity: 0 }, { opacity: 1 }, { duration: 0.2 });
  return tl
    .fromTo(blades, { scaleX: 0, transformOrigin: 'left center' }, { scaleX: 1 }, { duration: 0.28, stagger: 0.06, ease: quint.out })
    .fromTo(words, { scale: 2.6, opacity: 0 }, { scale: 1, opacity: 1 }, { duration: 0.16, stagger: 0.14, ease: quint.in }, 0.12)
    .fromTo(root, { y: 14 }, { y: 0 }, { duration: 0.4, ease: elastic(1.4, 0.3), clear: ['transform'] }, 0.29)
    .fromTo(rest, { x: -80, opacity: 0 }, { x: 0, opacity: 1 }, { duration: 0.28, stagger: 0.06, ease: back(1.6) }, 0.42);
}
