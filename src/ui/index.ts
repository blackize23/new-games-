/** The interface: DOM, CSS and SVG over the live 3D picture. Mount it with `createUi(root, app)`. */
import '@fontsource/kanit/700-italic.css';
import '@fontsource/kanit/800-italic.css';
import '@fontsource/kanit/900-italic.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import './styles/base.css';
import './styles/components.css';
import './styles/screens.css';
import './styles/hud.css';
import './styles/portrait.css';
import './styles/short.css';
import { SONG } from '../ceremony/score';
import type { AppApi, UiRoot } from '../core/AppApi';
import type { ScreenId } from '../core/contracts';
import type { InputDevice } from '../input/InputManager';
import { button } from './components';
import type { DialogOptions, Screen, ScreenFactory, Ui, UiSound } from './context';
import { div, h } from './dom';
import { FocusManager } from './focus';
import { pictureLost } from './contextNotice';
import { createTranslate, type Lang } from './i18n';
import { Hud } from './hud/Hud';
import { motion, press, stack, Wipe } from './motion';
import { creditsScreen } from './screens/credits';
import { customizeScreen } from './screens/customize';
import { resultsScreen } from './screens/results';
import { settingsScreen } from './screens/settings';
import { splashScreen } from './screens/splash';
import { teamSelectScreen } from './screens/teamselect';
import { titleScreen } from './screens/title';
import { tournamentScreen } from './screens/tournament';
import { installTextures } from './textures';

/** Faces used by the first screen, requested before anything is laid out. */
/** Text that only the Latin file of a face has. */
const LETTER = 'A';
const FACES = ['italic 900 1em Kanit', 'italic 800 1em Kanit', '700 1em "Barlow Condensed"', '600 1em "Barlow Condensed"'];

const SCREENS: Partial<Record<ScreenId, ScreenFactory>> = {
  splash: splashScreen, title: titleScreen, teamselect: teamSelectScreen, results: resultsScreen, tournament: tournamentScreen,
  customize: customizeScreen, settings: settingsScreen, credits: creditsScreen,
};

/** Owns the mounted screen, the HUD, the wipe, the cursor and the dialogs. */
class Shell implements UiRoot, Ui {
  readonly focus: FocusManager;
  readonly t = createTranslate(() => this.app.settings.lang);
  device: InputDevice;
  lang: Lang;
  private readonly stage = div('stage');
  private readonly wipe = new Wipe();
  private readonly hud: Hud;
  private readonly undo: (() => void)[] = [];
  private screen: Screen | null = null;
  private shown: ScreenId | null = null;
  private busy = false;

  constructor(private readonly root: HTMLElement, readonly app: AppApi) {
    this.lang = app.settings.lang;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : app.input.device;
    installTextures(root);
    // Every alphabet of a face claims the space, which is what an empty request asks for: a letter brings only the Latin one.
    for (const face of FACES) void document.fonts.load(face, LETTER);
    this.focus = new FocusManager(root, { onMove: () => this.sound('hover'), onPress: press });
    this.hud = new Hud(this);
    root.replaceChildren(this.hud.el, this.stage, this.wipe.el);
    const { bus, input } = app;
    const watchDevice = (e: PointerEvent): void => this.useDevice(e.pointerType === 'mouse' ? 'pointer' : 'touch');
    window.addEventListener('pointerdown', watchDevice, true);
    // The menu of the browser has no business over the menus of the game.
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.undo.push(
      () => window.removeEventListener('pointerdown', watchDevice, true),
      bus.on('app:screen', (e) => this.show(e.screen)),
      bus.on('settings:change', () => this.applySettings()),
      input.on('device', (e) => this.useDevice(e.device)),
      input.on('nav', (e) => { if (!this.hidden) this.focus.nav(e.dx, e.dy); }),
      input.on('confirm', () => { if (!this.hidden) this.focus.confirm(); }),
      input.on('back', () => this.onBack()),
      app.onFrame((dt) => { this.hud.frame(dt); this.screen?.frame?.(dt); }),
    );
    this.applySettings();
    this.useDevice(this.device);
    this.show(app.screen);
  }

  sound(kind: UiSound): void { this.app.bus.emit(`ui:${kind}`, {}); }

  go(action: () => unknown): void {
    if (this.busy) return;
    this.busy = true;
    this.app.bus.emit('ui:whoosh', { strength: 0.7 });
    void this.wipe.cover()
      .then(() => action())
      .catch((e: unknown) => { console.error(e); })
      .finally(() => { this.busy = false; this.uncover(); });
  }

  back(): void { this.sound('back'); this.go(() => this.app.back()); }

  ask(o: DialogOptions): void {
    let before: HTMLElement | null = null;
    const close = (): void => { box.remove(); this.focus.pop(before); };
    const box = div('dialog',
      div('dialog-body', h('h2', { class: 'dialog-title' }, this.t(o.title)), h('p', { class: 'dialog-text' }, this.t(o.text)),
        div('dialog-actions',
          button(this, { id: 'no', label: this.t(o.no), kind: 'primary', start: true, press: close }),
          button(this, { id: 'yes', label: this.t(o.yes), kind: 'danger', press: () => { close(); o.onYes(); } }))));
    box.addEventListener('dismiss', close);
    this.root.insertBefore(box, this.wipe.el);
    before = this.focus.push(box);
    stack(box.querySelectorAll('.dialog-title, .dialog-text, .btn'));
  }

  refresh(): void {
    const id = this.focus.current?.dataset.f;
    const scroll = this.screen?.el.querySelector('.scroll')?.scrollTop ?? 0;
    this.mount(false, id);
    const list = this.screen?.el.querySelector('.scroll');
    if (list) list.scrollTop = scroll;
  }

  dispose(): void {
    for (const u of this.undo) u();
    this.screen?.dispose?.();
    this.hud.dispose();
    this.focus.dispose();
    this.root.replaceChildren();
  }

  // ── Internals ──

  /** Nobody can see the menus: a wipe or the notice of a lost picture is in front of them. */
  private get hidden(): boolean { return this.wipe.covered || pictureLost(this.root); }

  private show(id: ScreenId): void {
    const first = this.shown === null;
    this.shown = id;
    this.root.dataset.screen = id;
    // The results of the champions grow out of the last picture of their ceremony: nothing crosses the screen.
    const through = id === 'results' && (this.app.match?.ceremony ?? 0) >= SONG.last;
    if (!first && !through && !this.wipe.covered) this.wipe.cut();
    this.mount(true);
    if (!first && !through && !this.busy) this.uncover();
    else if (first || through) this.screen?.enter?.();
  }

  /** Build the DOM of the current screen. The HUD is permanent and only wakes up during play. */
  private mount(fresh: boolean, prefer?: string): void {
    this.root.querySelectorAll('.dialog').forEach((d) => d.remove());
    this.screen?.dispose?.();
    this.screen = null;
    const make = this.shown ? SCREENS[this.shown] : undefined;
    if (make) {
      this.hud.sleep();
      this.screen = make(this);
      this.stage.replaceChildren(this.screen.el);
      this.focus.open(this.screen.el, prefer ?? this.screen.focus);
    } else {
      this.stage.replaceChildren();
      this.hud.wake(fresh);
    }
  }

  private uncover(): void {
    if (!this.wipe.covered) return;
    this.wipe.reveal();
    this.screen?.enter?.();
  }

  private onBack(): void {
    if (this.hidden || this.busy) return;
    const dialog = this.root.querySelector('.dialog');
    if (dialog) { this.sound('back'); dialog.dispatchEvent(new Event('dismiss')); return; }
    if (this.screen?.back?.()) return;
    if (this.shown === 'title' || this.shown === 'splash') return;
    if (this.screen) this.back();
    else void this.app.back();
  }

  private useDevice(device: InputDevice): void {
    const before = this.device;
    this.device = device;
    this.root.dataset.device = device;
    if (before !== device) { this.screen?.device?.(); this.hud.device(); }
  }

  private applySettings(): void {
    const s = this.app.settings;
    motion.reduced = s.reducedMotion;
    this.root.classList.toggle('is-calm', s.reducedMotion);
    document.documentElement.lang = s.lang;
    if (s.lang === this.lang) return;
    this.lang = s.lang;
    if (this.shown) this.refresh();
  }
}

/** Mount the interface over the canvas. Call once; the returned object removes everything. */
export function createUi(root: HTMLElement, app: AppApi): UiRoot { return new Shell(root, app); }
