import { header, prompts } from '../components';
import type { Screen, Ui } from '../context';
import { div, h, span } from '../dom';
import type { Key } from '../i18n';
import { studioMark } from '../icons';
import { stack, unfold } from '../motion';

const CRAFTS: readonly Key[] = ['cr_direction', 'cr_play', 'cr_heroes', 'cr_arena', 'cr_interface', 'cr_sound'];

/** One composed page instead of an endless crawl: the studio, what it did, and what it stands on. */
export function creditsScreen(ui: Ui): Screen {
  const { t } = ui;
  const el = h('section', { class: 'screen credits' }, div('set-shade'), header(ui, t('credits')),
    div('cr-body scroll',
      div('cr-studio', h('p', { class: 'cr-by' }, t('made_by')), h('i', { class: 'cr-mark', html: studioMark() }), h('p', { class: 'cr-word' }, t('studio'))),
      h('ul', { class: 'cr-crafts' }, ...CRAFTS.map((k) => h('li', {}, t(k)))),
      h('dl', { class: 'cr-notes' }, h('dt', {}, t('cr_open')), h('dd', {}, t('cr_open_line')), h('dt', {}, t('cr_type')), h('dd', {}, t('cr_type_line'))),
      h('p', { class: 'cr-fiction' }, t('cr_fiction')),
      h('p', { class: 'cr-sign' }, span('', '11 METERS'), ' © T33 Studios')),
    prompts(ui, 'back'));
  return {
    el,
    enter: () => {
      unfold(el.querySelector('.head-title'), { delay: 0.08 });
      stack(el.querySelectorAll('.cr-studio > *'), { delay: 0.14 });
      stack(el.querySelectorAll('.cr-crafts li'), { delay: 0.24 });
      stack(el.querySelectorAll('.cr-notes, .cr-fiction, .cr-sign'), { delay: 0.36, from: 'down', distance: 30 });
    },
  };
}
