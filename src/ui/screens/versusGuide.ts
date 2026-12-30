import type { TeamDef } from '../../core/contracts';
import { button, crest } from '../components';
import type { Ui } from '../context';
import { div, h } from '../dom';
import type { Key } from '../i18n';
import { icon, type IconId } from '../icons';
import { stack, unfold } from '../motion';

const GOAL = '<path d="M20 112V14H304V112" fill="none" stroke="currentColor" stroke-width="7"/><path d="M4 113H320" stroke="currentColor" stroke-width="3"/>';
/** The gesture of the shooter: first aim, change of mind, ball. */
const SHOT = `<svg viewBox="0 0 324 176" aria-hidden="true">${GOAL}<circle cx="162" cy="158" r="13" fill="currentColor"/><path d="M162 138 98 74" stroke="currentColor" stroke-width="4" stroke-dasharray="3 9" stroke-linecap="round"/>`
  + '<circle cx="92" cy="68" r="9" fill="none" stroke="currentColor" stroke-width="4"/><path d="M106 64Q190 34 248 42" fill="none" stroke="currentColor" stroke-width="5"/><path d="m244 28 24 16-26 12z" fill="currentColor"/></svg>';
/** The six places a goalkeeper can fly to. */
const DIVE = `<svg viewBox="0 0 324 120" aria-hidden="true">${GOAL}<g fill="currentColor">${[[66, 40, -52], [162, 38, 0], [258, 40, 52], [66, 88, -96], [258, 88, 96]].map(([x, y, r]) => `<path transform="translate(${x} ${y}) rotate(${r})" d="M0-16 14 6H5v12h-10V6h-9z"/>`).join('')}</g>`
  + '<circle cx="162" cy="92" r="10" fill="none" stroke="currentColor" stroke-width="5"/></svg>';

/** Explains who holds what before a versus match: two halves of the screen, one per player. */
export function versusGuide(ui: Ui, host: HTMLElement, home: TeamDef, away: TeamDef, start: () => void): void {
  const { app, t } = ui;
  const touch = ui.device === 'touch';
  const half = (cls: string, role: Key, who: Key, art: IconId, team: TeamDef, picture: string, lines: Key[]): HTMLElement => div(`guide-half ${cls}`,
    div('guide-in', div('guide-role', crest(app, team.id), h('h2', {}, t(role))), h('p', { class: 'guide-who' }, h('i', { html: icon(art) }), t(who)), h('i', { class: 'guide-art', html: picture }), h('ol', {}, ...lines.map((k) => h('li', {}, t(k))))));
  const shooter = half('is-shoot', 'shooter', touch ? 'shoot_touch' : 'shoot_mouse', touch ? 'touch' : 'mouse', home, SHOT, ['shoot_1', 'shoot_2', 'shoot_3']);
  const keeper = half('is-keep', 'keeper', touch ? 'keep_touch' : 'keep_keys', touch ? 'touch' : 'keys', away, DIVE, touch ? ['keep_1_touch', 'keep_2_touch'] : ['keep_1', 'keep_2']);
  const close = (): void => { box.remove(); ui.focus.pop(before); };
  const go = button(ui, { id: 'start', kind: 'primary', label: t('kick_off'), start: true, press: start });
  const box = div('dialog guide', shooter, keeper, div('guide-foot', h('p', {}, h('i', { html: icon('swap') }), t('how_versus')), go));
  box.addEventListener('dismiss', close);
  host.append(box);
  const before = ui.focus.push(box);
  unfold(shooter);
  unfold(keeper, { delay: 0.07, origin: 'right center' });
  stack(box.querySelectorAll('.guide-in > *'), { delay: 0.16, gap: 0.03 });
  stack(box.querySelector('.guide-foot'), { from: 'down', delay: 0.3 });
}
