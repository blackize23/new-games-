import type { Vec2 } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import { MatchFlow } from '../../../src/gameplay/MatchFlow';
import { HumanControllers } from '../../../src/input/HumanControllers';
import { InputManager } from '../../../src/input/InputManager';
import { makeSetup } from './fixtures';

export const DT = 1 / 60;

/** An element of any size that receives pointer events. */
class FakeElement extends EventTarget {
  style = { touchAction: '' };
  captured: number[] = [];
  constructor(private width: number, private height: number) { super(); }
  /** The window changes shape or the phone turns. */
  resize(width: number, height: number): void { this.width = width; this.height = height; }
  getBoundingClientRect(): DOMRect { return { left: 0, top: 0, width: this.width, height: this.height } as DOMRect; }
  setPointerCapture(id: number): void { this.captured.push(id); }
}

/** Screen position in CSS pixels of a goal point. */
type Place = (x: number, y: number) => { clientX: number; clientY: number };

export interface Rig {
  el: FakeElement; host: EventTarget; input: InputManager; pads: (Gamepad | null)[];
  /** Pointer events at a goal point. */
  mouse(type: string, x: number, y: number, buttons: number): void;
  touch(type: string, id: number, x: number, y: number): void;
  /** Pointer events at a pixel. */
  pixel(kind: 'mouse' | 'touch', type: string, clientX: number, clientY: number, buttons?: number, id?: number): void;
  key(type: string, code: string, extra?: object): void;
  pad(axes: number[], pressed: number[]): void;
}

/** A 1000 × 500 screen whose NDC maps linearly to the goal plane: x ±5 m, y −0.5..3.5 m. */
const flat = (x: number, y: number): Vec2 => ({ x: x * 5, y: 1.5 + y * 2 });
const onFlat: Place = (x, y) => ({ clientX: (x / 5 + 1) * 500, clientY: (1 - (y - 1.5) / 2) * 250 });

/** Pointer, touch, keyboard and gamepad of a player. */
export function rig(o: { width?: number; height?: number; project?: (x: number, y: number) => Vec2 | null; place?: Place } = {}): Rig {
  const el = new FakeElement(o.width ?? 1000, o.height ?? 500);
  const at = o.place ?? onFlat;
  const host = new EventTarget();
  const pads: (Gamepad | null)[] = [];
  const input = new InputManager({ element: el as unknown as HTMLElement, projectToGoalPlane: o.project ?? flat, host, gamepads: () => pads });
  const fire = (t: EventTarget, type: string, props: object): void => { t.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), props)); };
  return {
    el, host, input, pads,
    mouse: (type, x, y, buttons) => fire(el, type, { pointerType: 'mouse', pointerId: 1, buttons, ...at(x, y) }),
    touch: (type, id, x, y) => fire(el, type, { pointerType: 'touch', pointerId: id, buttons: 1, ...at(x, y) }),
    pixel: (kind, type, clientX, clientY, buttons = 1, id = 1) => fire(el, type, { pointerType: kind, pointerId: id, buttons, clientX, clientY }),
    key: (type, code, extra = {}) => fire(host, type, { code, repeat: false, shiftKey: false, ...extra }),
    pad: (axes, pressed) => { pads[0] = { connected: true, axes, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) })) } as unknown as Gamepad; },
  };
}

/** A match driven through the real input chain. */
export function game(humans: ('home' | 'away')[], first: 'home' | 'away' = 'home', o: { assist?: boolean; mirrored?: boolean } = {}) {
  const r = rig();
  const bus = new EventBus();
  const flow = new MatchFlow({ setup: makeSetup({ humans, firstShooter: first }), bus, replays: () => false });
  const ctl = new HumanControllers(r.input, { aimAssist: () => o.assist ?? false, mirrored: () => o.mirrored ?? false });
  ctl.bind(flow);
  const tick = (n = 1): void => { for (let i = 0; i < n; i++) { r.input.update(DT); ctl.update(DT); flow.update(DT); } };
  const ready = (): void => { let g = 0; while (flow.stage !== 'ready' && g++ < 2000) { tick(); flow.skip(); } };
  const until = (value: number): void => { let g = 0; while (flow.view.meter.value < value && g++ < 200) tick(); };
  /** What the app does: the world stands still, gameplay input stops, and the hand of the player is gone. */
  const pause = (): void => { r.input.enabled = false; ctl.interrupt(); };
  const resume = (): void => { r.input.enabled = true; };
  return { ...r, bus, flow, ctl, tick, ready, until, pause, resume };
}
