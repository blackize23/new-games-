import type { Screen, Ui } from '../context';
import { div, h, setText } from '../dom';
import { studioMark } from '../icons';
import { logoReveal, slam, studioIdent } from '../motion';

const METRES = 11;

/** Studio ident, then the loading told as eleven metres of chalk line, then the logo and the invitation to start. */
export function splashScreen(ui: Ui): Screen {
  const { app, t } = ui;
  const metres = h('b', { class: 'load-num' }, '0.0');
  const line = div('load', h('i', { class: 'load-line' }), h('i', { class: 'load-fill' }), h('i', { class: 'load-spot' }), div('load-ball', metres, h('small', {}, 'm')));
  const start = h('button', { class: 'splash-start', type: 'button', 'data-f': 'start' }, startLabel());
  const logo = div('splash-logo', h('i', { class: 'logo-beam' }), h('i', { class: 'logo-beam' }), h('i', { class: 'logo-beam' }),
    h('img', { class: 'logo-art', src: './logos/11meters.webp', width: 1068, height: 851, alt: '11 METERS' }), h('i', { class: 'logo-sheen' }));
  const ident = div('ident', div('ident-mark', h('i', { html: studioMark() }), h('i', { class: 'ident-slash' })), div('ident-word', t('studio')));
  const el = h('section', { class: 'screen splash', 'data-step': 'ident' }, ident, line, logo, start);

  let shown = 0;
  let step: 'ident' | 'load' | 'logo' = 'ident';
  let left = false;
  const tl = studioIdent(ident, {
    onImpact: () => app.bus.emit('ui:studio', {}),
    done: () => { if (step === 'ident') toStep(app.loading.done ? 'logo' : 'load'); },
  });

  function startLabel(): string { return t(ui.device === 'touch' ? 'press_start_touch' : ui.device === 'gamepad' ? 'press_start_pad' : 'press_start'); }
  function toStep(next: typeof step): void {
    if (step === 'ident') app.bus.emit('ui:studio-end', {});
    step = next;
    el.dataset.step = next;
    if (next === 'load') slam(metres, { from: 1.8 });
    if (next !== 'logo') return;
    logoReveal(logo, { onImpact: () => app.bus.emit('ui:logo', {}) });
    slam(start, { from: 1.5, delay: 0.85 });
  }
  /** Any key, button or touch: skip what is playing, or start. */
  function advance(): void {
    if (step === 'ident') { tl.kill(); toStep(app.loading.done ? 'logo' : 'load'); return; }
    if (step !== 'logo' || left) return;
    left = true;
    void app.unlockAudio();
    ui.sound('confirm');
    ui.go(() => app.goto('title'));
  }
  const onKey = (e: KeyboardEvent): void => { if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) advance(); };
  window.addEventListener('keydown', onKey);
  el.addEventListener('pointerup', advance);
  const offPad = app.input.on('confirm', (e) => { if (e.device === 'gamepad') advance(); });

  return {
    el,
    frame: (dt) => {
      if (step !== 'load') return;
      // The figure chases the real progress: it never jumps and never stops dead.
      shown = Math.min(METRES, shown + Math.max(0, app.loading.value * METRES - shown) * Math.min(1, dt * 7) + (app.loading.done ? dt * 6 : 0));
      el.style.setProperty('--load', String(shown / METRES));
      setText(metres, shown.toFixed(1));
      if (app.loading.done && shown >= METRES - 0.05) toStep('logo');
    },
    device: () => setText(start, startLabel()),
    dispose: () => { tl.kill(); window.removeEventListener('keydown', onKey); offPad(); },
  };
}
