import type { AppApi } from '../core/AppApi';
import type { InputDevice } from '../input/InputManager';
import type { FocusManager } from './focus';
import type { Key, Lang, Translate } from './i18n';

/** A yes/no question on top of everything. */
export interface DialogOptions { title: Key; text: Key; yes: Key; no: Key; onYes(): void }

/** Sounds a screen can ask for. */
export type UiSound = 'hover' | 'click' | 'confirm' | 'back' | 'deny';

/** What every screen receives from the shell. */
export interface Ui {
  readonly app: AppApi;
  readonly focus: FocusManager;
  readonly t: Translate;
  readonly lang: Lang;
  /** Device the player touched last, menus included. */
  readonly device: InputDevice;
  sound(kind: UiSound): void;
  /** Cover the picture, run the action (usually a change of screen) and uncover. Ignored while another one runs. */
  go(action: () => unknown): void;
  /** Leave the current screen through the wipe. */
  back(): void;
  ask(o: DialogOptions): void;
  /** Build the current screen again, keeping the cursor (language or data changed). */
  refresh(): void;
}

/** A mounted screen. */
export interface Screen {
  readonly el: HTMLElement;
  /** `data-f` of the element that starts focused. */
  readonly focus?: string;
  /** The picture is being uncovered: play the entrance. */
  enter?(): void;
  /** Once per rendered frame, real seconds. */
  frame?(dt: number): void;
  /** Return true when the screen dealt with "back" itself. */
  back?(): boolean;
  /** The player switched device: prompts may change. */
  device?(): void;
  dispose?(): void;
}

/** Builds a screen from the live state of the app. */
export type ScreenFactory = (ui: Ui) => Screen;
