import type { AppApi } from '../../core/AppApi';
import { div, h } from '../dom';
import type { Translate } from '../i18n';
import { icon } from '../icons';

/**
 * Versus on one phone: the pad of the player at the far edge, turned upside down so it reads correctly for them. It is a small
 * goal of six zones plus two edges to shuffle along the line.
 */
export function divePad(app: AppApi, t: Translate): HTMLElement {
  const zone = (column: -1 | 0 | 1, high: boolean): HTMLElement => {
    const el = h('button', { class: `pad-zone ${high ? 'is-high' : ''}`, type: 'button', 'aria-label': `${t(high ? 'high' : 'low')} ${t(column < 0 ? 'left' : column > 0 ? 'right' : 'centre')}` }, h('i'));
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      // The pad is turned but both players look at the same goal: their left is the right of the screen.
      app.input.padDive(-column, high ? 1 : -1);
      el.classList.remove('is-hit');
      void el.offsetWidth;
      el.classList.add('is-hit');
    });
    return el;
  };
  const edge = (side: -1 | 1): HTMLElement => {
    const el = h('button', { class: 'pad-edge', type: 'button', 'aria-label': t(side < 0 ? 'left' : 'right'), html: icon(side < 0 ? 'left' : 'right') });
    const stop = (): void => app.input.padShuffle(0);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); app.input.padShuffle(-side); });
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
    return el;
  };
  return div('pad', edge(-1), div('pad-goal', zone(-1, true), zone(0, true), zone(1, true), zone(-1, false), zone(0, false), zone(1, false)), edge(1));
}
