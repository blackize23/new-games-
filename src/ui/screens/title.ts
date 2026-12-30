import { crest, prompts } from '../components';
import type { Screen, Ui } from '../context';
import { div, h, span } from '../dom';
import type { Key } from '../i18n';
import { icon, studioMark } from '../icons';
import { stack, unfold } from '../motion';

type Entry = 'play_now' | 'tournament' | 'versus' | 'training' | 'customization' | 'settings' | 'credits';
const ENTRIES: readonly Entry[] = ['play_now', 'tournament', 'versus', 'training', 'customization', 'settings', 'credits'];
/** Seconds the cursor must rest on an item before the 3D world follows it. */
const SCENE_DELAY = 0.22;
/** The ball on the spot, for the tag that measures the distance. */
const BALL = { x: 0, y: 0.11, z: 11 } as const;

/** Item chosen last, so coming back from a screen lands on it. */
let last: Entry = 'play_now';

/** Main menu: the live stadium on the right, a leaning stack of modes on the left, and what the chosen mode offers. */
export function titleScreen(ui: Ui): Screen {
  const { app, t } = ui;
  const { career, lastTeam } = app;
  const cup = app.tournament.view?.status === 'playing' ? app.tournament.view : null;

  const run: Record<Entry, () => void> = {
    play_now: () => ui.go(() => app.goto('teamselect', { mode: 'quick' })),
    tournament: () => ui.go(() => (cup ? app.goto('tournament') : app.goto('teamselect', { mode: 'tournament' }))),
    versus: () => ui.go(() => app.goto('teamselect', { mode: 'versus' })),
    training: () => ui.go(() => app.startTraining('shoot', false)),
    customization: () => ui.go(() => app.goto('customize')),
    settings: () => ui.go(() => app.goto('settings')),
    credits: () => ui.go(() => app.goto('credits')),
  };

  const items = ENTRIES.map((id, i) => {
    const b = h('button', { class: `menu-item ${i === 0 ? 'is-main' : ''}`, type: 'button', 'data-f': id, 'data-default': id === last },
      span('un', span('menu-num', String(i + 1).padStart(2, '0')), span('menu-label', t(id)), h('i', { class: 'menu-go', html: icon('double') })));
    b.addEventListener('click', () => { ui.sound(i === 0 ? 'confirm' : 'click'); run[id](); });
    b.addEventListener('focused', () => preview(id));
    return b;
  });

  // ── What the chosen mode offers ──
  const context = div('ctx');
  const fact = (art: Node, title: string, sub: string): Node[] => [span('ctx-art', art), span('ctx-text', h('b', {}, title), span('', sub))];
  const figure = (v: string | number): Node => h('b', { class: 'ctx-figure' }, String(v));
  const facts: Record<Entry, () => Node[]> = {
    play_now: () => fact(crest(app, lastTeam), app.team(lastTeam).name, t('ctx_play')),
    tournament: () => {
      const rival = cup?.next && (cup.next.home === cup.teamId ? cup.next.away : cup.next.home);
      return cup && rival ? fact(crest(app, rival), t(`round_${cup.round}` as Key), t('ctx_cup_next', { rival: app.team(rival).name })) : fact(h('i', { html: icon('trophy') }), t('ctx_cup_new'), t('ctx_cup_new_sub'));
    },
    versus: () => fact(h('i', { html: icon('swap') }), t('ctx_versus'), t('ctx_versus_sub')),
    training: () => (career.bestTraining > 0 ? fact(figure(career.bestTraining), t('ctx_training_best'), t('ctx_training_sub')) : fact(h('i', { html: icon('touch') }), t('ctx_training'), t('ctx_training_sub'))),
    customization: () => {
      const epithet = career.unlockables.find((u) => u.kind === 'title' && u.value === app.captain.title);
      return fact(figure(app.captain.number), app.captain.name, epithet ? epithet.name[ui.lang] : t('ctx_captain_sub'));
    },
    settings: () => fact(figure(t('lang_name').slice(0, 2)), t('ctx_settings'), t('ctx_settings_sub')),
    credits: () => fact(h('i', { html: studioMark() }), t('cr_team'), t('ctx_credits_sub')),
  };
  let shown: Entry | null = null;
  let rest = 0;
  let scene: 'orbit' | 'hero' | 'trophy' = 'orbit';
  function preview(id: Entry): void {
    if (shown === id) return;
    shown = id;
    last = id;
    rest = 0;
    context.replaceChildren(...facts[id]());
    unfold(context, { origin: 'right center' });
  }

  const record = career.matches > 0
    ? div('record', ...([['wins', career.wins], ['streak', career.streak], ['titles', career.titles]] as const).map(([k, v]) => span('record-item', h('b', {}, String(v)), t(k)))) : null;
  const tag = div('spot-tag', h('i'), span('', h('b', {}, '11.00'), 'm'));
  const menu = h('nav', { class: 'menu lean' }, ...items);
  const el = h('section', { class: 'screen title' },
    div('title-shade'),
    h('img', { class: 'title-logo', src: './logos/11meters.webp', width: 1068, height: 851, alt: '11 METERS' }),
    menu, record, tag, context, prompts(ui, 'move', 'select'), h('i', { class: 'title-studio', html: studioMark() }));
  preview(last);

  const at = { x: 0, y: 0 };
  return {
    el,
    focus: last,
    enter: () => {
      stack(el.querySelectorAll('.menu-item'), { delay: 0.12, gap: 0.04, distance: 180 });
      stack([el.querySelector('.title-logo')!], { from: 'up', delay: 0.1, distance: 60 });
      if (record) stack(record.children, { from: 'up', delay: 0.35, distance: 40 });
    },
    frame: (dt) => {
      rest += dt;
      const want = shown === 'customization' ? 'hero' : shown === 'tournament' ? 'trophy' : 'orbit';
      if (want !== scene && rest > SCENE_DELAY) {
        scene = want;
        if (want === 'hero') { app.menu.hero(app.captainLook(lastTeam)); app.menu.heroSide(1); }
        app.menu.scene(want);
      }
      const seen = scene === 'orbit' && rest > 0 && app.menu.project(BALL, at);
      tag.style.transform = `translate3d(${Math.round(at.x)}px, ${Math.round(at.y)}px, 0)`;
      tag.classList.toggle('is-seen', seen && at.x > window.innerWidth * 0.34 && at.x < window.innerWidth * 0.92);
    },
  };
}
