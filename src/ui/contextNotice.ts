import { div, h, span } from './dom';
import { createTranslate, type Lang } from './i18n';
import { stack } from './motion';

/** Seconds the browser gets to bring the picture back before the player is offered a reload. */
const PATIENCE = 4;

/** True while the notice covers the interface under `root`: no key may reach what nobody can see. */
export const pictureLost = (root: HTMLElement): boolean => root.querySelector('.notice') !== null;

/** Options of the notice. */
export interface ContextNoticeOptions {
  /** Element of the interface that holds it (`#ui`: its styles only apply there). */
  root: HTMLElement;
  lang(): Lang;
  /** Start again from scratch. */
  reload(): void;
}

/**
 * Says that the browser has taken the picture away (WebGL context lost) instead of leaving a frozen image. It stands on
 * its own because it has to work when nothing else is certain; it looks like every other dialog.
 *
 * ```ts
 * const notice = new ContextNotice({ root, lang: () => settings.lang, reload: () => location.reload() });
 * notice.show(); // lost
 * notice.hide(); // back
 * ```
 */
export class ContextNotice {
  private box: HTMLElement | null = null;
  private button: HTMLButtonElement | null = null;
  private timer = 0;

  constructor(private readonly o: ContextNoticeOptions) {}

  /** Cover the frozen picture. A way out appears if it does not come back soon. */
  show(): void {
    if (this.box) return;
    const t = createTranslate(this.o.lang);
    const text = h('p', { class: 'dialog-text' }, t('lost_text'));
    const actions = div('dialog-actions');
    this.box = h('div', {
      class: 'notice', role: 'alert',
      style: { position: 'absolute', inset: 0, 'z-index': 6, display: 'grid', 'place-items': 'center', 'pointer-events': 'auto', background: 'var(--carbon)' },
    }, div('dialog-body', h('h2', { class: 'dialog-title' }, t('lost_title')), text, actions));
    this.o.root.append(this.box);
    stack(this.box.querySelectorAll('.dialog-title, .dialog-text'));
    this.timer = window.setTimeout(() => {
      text.textContent = t('lost_reload_text');
      this.button = h('button', { class: 'btn btn-primary is-focus', type: 'button', on: { click: () => this.o.reload() } }, span('btn-label', t('reload')));
      actions.append(this.button);
      stack(this.button);
    }, PATIENCE * 1000);
  }

  /** The picture is back. */
  hide(): void {
    clearTimeout(this.timer);
    this.box?.remove();
    this.box = null;
    this.button = null;
  }

  /** Keyboard or gamepad confirmed: press the button if it is there. */
  confirm(): void { this.button?.click(); }

  dispose(): void { this.hide(); }
}
