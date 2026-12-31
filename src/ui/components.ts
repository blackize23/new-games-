/** Building blocks shared by the screens. All of them lean, none of them is a web widget. */
import type { AppApi } from '../core/AppApi';
import type { TeamDef } from '../core/contracts';
import type { Ui } from './context';
import { clamp, div, h, span, type Kid } from './dom';
import type { Key } from './i18n';
import { icon, type IconId } from './icons';
import { shake } from './motion';

/** Options of a slab button. */
export interface ButtonOptions {
  /** Focus id (`data-f`). */
  id: string;
  label: string;
  /** `primary` is the one dominant action of a screen. */
  kind?: 'primary' | 'plain' | 'quiet' | 'danger';
  icon?: IconId;
  start?: boolean;
  /** Return false to refuse (shake and deny sound). */
  press(): unknown;
}

/** A leaning slab that reacts to focus, press and refusal. */
export function button(ui: Ui, o: ButtonOptions): HTMLButtonElement {
  const kind = o.kind ?? 'plain';
  const el = h('button', { class: `btn btn-${kind}`, type: 'button', 'data-f': o.id, 'data-default': o.start },
    o.icon ? span('btn-ico', h('i', { html: icon(o.icon) })) : null, span('btn-label', o.label), kind === 'primary' ? h('i', { class: 'btn-go', html: icon('double') }) : null);
  el.addEventListener('click', () => {
    if (o.press() === false) { ui.sound('deny'); shake(el); } else ui.sound(kind === 'primary' ? 'confirm' : 'click');
  });
  return el;
}

/** Title bar of a menu screen: back slab plus the name of the screen. */
export function header(ui: Ui, title: string, ...extra: Kid[]): HTMLElement {
  const back = h('button', { class: 'head-back', type: 'button', 'data-f': 'back', 'aria-label': ui.t('back'), on: { click: () => ui.back() } }, h('i', { html: icon('left') }));
  return h('header', { class: 'head' }, back, h('h1', { class: 'head-title' }, title), ...extra);
}

/** Options of a row that steps through values. */
export interface StepperOptions {
  id: string;
  label: string;
  /** Value as shown right now. */
  value(): string | Node;
  /** Step by ±1. Return false to refuse. */
  change(dir: 1 | -1): boolean | void;
  start?: boolean;
  cls?: string;
}
/** A row that can repaint its value. */
export type Row = HTMLElement & { paint(): void };

/** `label  ◂ value ▸`, driven by left/right, the arrows or a confirm. */
export function stepper(ui: Ui, o: StepperOptions): Row {
  const value = span('step-value');
  const arrow = (dir: 1 | -1): HTMLElement => h('i', { class: `step-arrow ${dir < 0 ? 'is-prev' : 'is-next'}`, html: icon(dir < 0 ? 'left' : 'right') });
  const [prev, next] = [arrow(-1), arrow(1)];
  const el = h('div', { class: `row step ${o.cls ?? ''}`, role: 'spinbutton', tabindex: '-1', 'data-f': o.id, 'data-default': o.start, 'aria-label': o.label },
    span('row-label', o.label), span('step-box', prev, value, next)) as unknown as Row;
  const paint = (): void => { const v = o.value(); value.replaceChildren(v); el.setAttribute('aria-valuetext', value.textContent ?? ''); };
  const step = (dir: 1 | -1): void => {
    if (o.change(dir) === false) { ui.sound('deny'); shake(value); return; }
    ui.sound('click');
    paint();
    const a = dir < 0 ? prev : next;
    a.classList.remove('is-hit');
    void a.offsetWidth;
    a.classList.add('is-hit');
  };
  ui.focus.steer(el, (dx) => { if (dx === 0) return false; step(dx > 0 ? 1 : -1); return true; });
  el.addEventListener('click', (e) => step(e.target instanceof Element && e.target.closest('.is-prev') ? -1 : 1));
  el.paint = paint;
  paint();
  return el;
}

/** Options of a level row. */
export interface LevelOptions { id: string; label: string; value(): number; set(v: number): void }

const NOTCHES = 10;

/** Ten leaning notches for volumes and amounts, 0..1. */
export function level(ui: Ui, o: LevelOptions): Row {
  const notches = Array.from({ length: NOTCHES }, () => h('i'));
  const bar = span('level-bar', ...notches);
  const number = span('level-num');
  const el = h('div', { class: 'row level', role: 'slider', tabindex: '-1', 'data-f': o.id, 'aria-label': o.label, 'aria-valuemin': 0, 'aria-valuemax': NOTCHES },
    span('row-label', o.label), span('level-box', bar, number)) as unknown as Row;
  const paint = (): void => {
    const n = Math.round(o.value() * NOTCHES);
    notches.forEach((b, i) => b.classList.toggle('is-on', i < n));
    number.textContent = String(n);
    el.setAttribute('aria-valuenow', String(n));
  };
  const set = (n: number): void => {
    const to = clamp(n, 0, NOTCHES);
    if (to === Math.round(o.value() * NOTCHES)) return;
    o.set(to / NOTCHES);
    ui.sound('click');
    paint();
  };
  ui.focus.steer(el, (dx) => { if (dx === 0) return false; set(Math.round(o.value() * NOTCHES) + (dx > 0 ? 1 : -1)); return true; });
  const point = (e: PointerEvent): void => { const r = bar.getBoundingClientRect(); set(Math.ceil(((e.clientX - r.left) / r.width) * NOTCHES - 0.1)); };
  bar.addEventListener('pointerdown', (e) => { bar.setPointerCapture(e.pointerId); point(e); });
  bar.addEventListener('pointermove', (e) => { if (bar.hasPointerCapture(e.pointerId)) point(e); });
  el.paint = paint;
  paint();
  return el;
}

/** Club crest from the league, sized by CSS. `small` asks for the drawing made for icon sizes. */
export const crest = (app: AppApi, id: string, cls = '', small = false): HTMLElement => h('span', { class: `crest ${cls}`, html: app.crest(id, small ? 40 : 128) });

/** Perceived brightness of a hex colour, 0..1. */
const brightness = (hex: string): number => {
  const n = parseInt(hex.slice(1), 16);
  return (((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) / 255;
};
/** The first club colour that can be seen on carbon: some clubs wear almost black. */
export function tint({ colors }: Pick<TeamDef, 'colors'>): string {
  return [colors.primary, colors.secondary, colors.accent].find((c) => brightness(c) > 0.3) ?? colors.accent;
}

/** Five pips, `n` of them lit. */
export const stars = (n: number): HTMLElement => h('span', { class: 'stars', role: 'img', 'aria-label': `${n}/5` }, ...Array.from({ length: 5 }, (_, i) => h('i', { class: i < n ? 'is-on' : '', html: icon('star') })));

/** Attribute line: name, leaning bar, figure. */
export const stat = (label: string, value: number): HTMLElement => div('stat', span('stat-label', label), span('stat-bar', h('i', { style: { '--v': value / 100 } })), span('stat-num', value));

/** Key prompts for keyboard and gamepad; the shell hides them for mouse and touch. */
export function prompts(ui: Ui, ...items: ('move' | 'select' | 'back' | 'change')[]): HTMLElement {
  const cap = (what: (typeof items)[number], pad: boolean): Kid[] => {
    if (what === 'move') return [span('cap', h('i', { html: icon('updown') }))];
    if (what === 'change') return [span('cap', h('i', { html: icon('swap') }))];
    if (what === 'select') return [span('cap', pad ? 'A' : h('i', { html: icon('enter') }))];
    return [span('cap', pad ? 'B' : 'Esc')];
  };
  const pad = ui.device === 'gamepad';
  return div('prompts', ...items.map((i) => span('prompt', ...cap(i, pad), ui.t(i as Key))));
}

/** Turns the captain of the menus, and gives him back as he was: the next screen expects him looking at the player. */
export class HeroTurn {
  private yaw = 0;

  constructor(private readonly app: AppApi) {}

  /** Turn him by some radians. */
  by(delta: number): void { this.yaw += delta; this.app.menu.turnHero(delta); }
  /** Follow a drag anywhere on `el` that does not start on a control. */
  drag(el: HTMLElement): void { el.addEventListener('pointermove', (e) => { if (e.buttons & 1 && !(e.target as Element).closest('[data-f]')) this.by(e.movementX * 0.012); }); }
  /** Ease towards an angle; call it once per frame. */
  toward(yaw: number, dt: number): void { const left = yaw - this.yaw; if (left !== 0) this.by(Math.abs(left) < 0.002 ? left : left * (1 - Math.exp(-dt / 0.11))); }
  /** Undo every turn. */
  undo(): void { this.by(-this.yaw); }
}
