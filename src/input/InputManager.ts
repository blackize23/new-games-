import type { Vec2 } from '../core/contracts';

/** Device a semantic input came from. */
export type InputDevice = 'pointer' | 'touch' | 'keyboard' | 'gamepad';

/**
 * Where a pointer is. The camera moves too, so the same finger means another place a moment later: `moved` tells what the
 * pointer itself did. Reused objects: copy what has to last.
 */
export interface Pointed {
  device: InputDevice;
  ndc: Vec2;
  /** Goal-plane metres under the pointer (y < 0 = on the pitch), or null when it cannot be projected. */
  goal: Vec2 | null;
  /**
   * Metres that the pointer crossed over the goal since its last event, both ends seen by the camera of now. Null for a new contact,
   * zero when what moved was the picture (a phone that turns, a window that changes size).
   */
  moved: Vec2 | null;
}

/** Semantic input events. */
export interface InputEvents {
  /** The pointer moved (hover or drag). */
  aim: Pointed;
  /** Main action down: finger, left button, Enter or gamepad A. Keyboard and gamepad carry `goal: null`. */
  press: Pointed;
  /** Main action up. `panenka`: Shift or LB held. */
  release: Pointed & { panenka: boolean };
  /** The system took the main action away (a gesture of the phone, a gamepad unplugged): nobody let go on purpose. */
  cancel: { device: InputDevice };
  /** Feint: right button, second finger, Space or gamepad X. */
  secondary: { device: InputDevice };
  /** Stick or arrows, -1..1, screen axes (y up). Sent every frame while active and once when it returns to zero. */
  axis: { device: InputDevice; x: number; y: number };
  /** Menu step from arrows, d-pad or stick. dy > 0 = down. */
  nav: { dx: number; dy: number };
  confirm: { device: InputDevice };
  back: Record<string, never>;
  pause: Record<string, never>;
  /** The player switched device (prompts should change). */
  device: { device: InputDevice };
}

/** Construction options. The last two exist for tests. */
export interface InputManagerOptions {
  /** Element receiving pointer events (the canvas or a full-screen layer). */
  element: HTMLElement;
  projectToGoalPlane(ndcX: number, ndcY: number): Vec2 | null;
  /** Receives keyboard and focus events. Default: window. */
  host?: EventTarget;
  gamepads?: () => ArrayLike<Gamepad | null>;
}

type PointerKind = 'down' | 'move' | 'up' | 'cancel';
type Handlers = { [K in keyof InputEvents]: Set<(e: InputEvents[K]) => void> };

const DEAD_ZONE = 0.2;
const NAV_DELAY = 0.36;
const NAV_REPEAT = 0.13;
const PAD = { a: 0, b: 1, x: 2, lb: 4, start: 9, up: 12, down: 13, left: 14, right: 15 } as const;
const MOVE_KEYS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1],
};
const isEnter = (code: string): boolean => code === 'Enter' || code === 'NumpadEnter';
const isTyping = (t: EventTarget | null): boolean => {
  const tag = (t as { tagName?: string } | null)?.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
};

/**
 * Turns pointer, touch, keyboard and gamepad activity into semantic input. Pointer and keyboard events are forwarded
 * synchronously (no frame of latency); gamepads and held keys are read once per frame in `update`.
 */
export class InputManager {
  /** False while a menu is open: gameplay events stop; nav, confirm and back start. */
  enabled = true;
  /** Raises the aim above the finger, in NDC, so the thumb does not hide the reticle. Set per role by the controllers. */
  touchLift = 0;
  private last: InputDevice = 'pointer';
  private readonly handlers: Handlers = {
    aim: new Set(), press: new Set(), release: new Set(), cancel: new Set(), secondary: new Set(), axis: new Set(), nav: new Set(), confirm: new Set(), back: new Set(), pause: new Set(), device: new Set(),
  };
  private readonly ndc: Vec2 = { x: 0, y: 0 };
  private readonly before: Vec2 = { x: 0, y: 0 };
  private readonly goal: Vec2 = { x: 0, y: 0 };
  private readonly moved: Vec2 = { x: 0, y: 0 };
  /** Device whose last position is `ndc`, null when nothing points at the screen. */
  private pointing: InputDevice | null = null;
  /** `before` and `ndc` belong to the same contact. */
  private same = false;
  /** Size of the picture at the last event, and whether it changed for this one. */
  private width = 0;
  private height = 0;
  private resized = false;
  /** Lift of the finger on the glass: fixed for a contact, whatever role comes next. */
  private lift = 0;
  /** A mouse button went down on something else (the interface, another window): it is not ours until every button is up. */
  private foreign = false;
  private readonly held = new Set<string>();
  private readonly undo: (() => void)[] = [];
  private primary: number | null = null;
  private buttons = 0;
  private keyPressed = false;
  private keyAxis = false;
  private padAxis = false;
  private padBits = 0;
  private navTimer = 0;
  private navX = 0;
  private navY = 0;

  constructor(private readonly o: InputManagerOptions) {
    const el = o.element;
    const host = o.host ?? window;
    el.style.touchAction = 'none';
    this.listen(el, 'pointerdown', (e) => this.onPointer(e as PointerEvent, 'down'));
    this.listen(el, 'pointermove', (e) => this.onPointer(e as PointerEvent, 'move'));
    this.listen(el, 'pointerup', (e) => this.onPointer(e as PointerEvent, 'up'));
    this.listen(el, 'pointercancel', (e) => this.onPointer(e as PointerEvent, 'cancel'));
    this.listen(el, 'contextmenu', (e) => e.preventDefault());
    this.listen(host, 'keydown', (e) => this.onKeyDown(e as KeyboardEvent));
    this.listen(host, 'keyup', (e) => this.onKeyUp(e as KeyboardEvent));
    this.listen(host, 'blur', () => this.onBlur());
  }

  /** Device used last, for on-screen prompts. */
  get lastDevice(): InputDevice { return this.last; }

  /** Goal point under a mouse at rest or a finger on the glass, with the camera of the last frame. Null when nothing points. */
  hover(device: InputDevice): Vec2 | null { return this.pointing === device ? this.o.projectToGoalPlane(this.ndc.x, this.ndc.y) : null; }

  /** Subscribe; returns the unsubscribe function. */
  on<K extends keyof InputEvents>(type: K, handler: (e: InputEvents[K]) => void): () => void {
    this.handlers[type].add(handler);
    return () => { this.handlers[type].delete(handler); };
  }

  /** Poll gamepads and held keys once per rendered frame (real seconds). */
  update(realDt: number): void {
    this.pollKeys();
    this.pollPad();
    if (!this.enabled && (this.navX !== 0 || this.navY !== 0)) {
      this.navTimer -= realDt;
      if (this.navTimer <= 0) { this.navTimer = NAV_REPEAT; this.emit('nav', { dx: this.navX, dy: this.navY }); }
    }
  }

  /** Remove every listener. */
  dispose(): void {
    for (const u of this.undo) u();
    this.undo.length = 0;
    for (const set of Object.values(this.handlers)) set.clear();
  }

  private listen(target: EventTarget, type: string, fn: (e: Event) => void): void {
    target.addEventListener(type, fn);
    this.undo.push(() => target.removeEventListener(type, fn));
  }

  private emit<K extends keyof InputEvents>(type: K, e: InputEvents[K]): void { for (const h of this.handlers[type]) h(e); }

  private use(device: InputDevice): void {
    if (device === this.last) return;
    this.last = device;
    this.emit('device', { device });
  }

  // ── Pointer ──

  private onPointer(e: PointerEvent, kind: PointerKind): void {
    const device: InputDevice = e.pointerType === 'mouse' ? 'pointer' : 'touch';
    if (kind === 'down') this.use(device);
    if (device === 'pointer') this.onMouse(e, kind);
    else this.onTouch(e, kind);
  }

  /** Chorded mouse buttons arrive as moves, never as extra down/up events: compare the button mask instead. */
  private onMouse(e: PointerEvent, kind: PointerKind): void {
    // The first button of a chord always arrives as a down event. A move that brings buttons with it started somewhere else.
    if (kind === 'down' || e.buttons === 0) this.foreign = false;
    else if (this.buttons === 0) this.foreign = true;
    const mask = this.foreign ? 0 : e.buttons;
    const before = this.buttons;
    this.buttons = mask;
    const pressed = mask & ~before;
    const released = before & ~mask;
    this.locate(e, 'pointer', 0, false);
    if (kind === 'cancel') { this.primary = null; if (released & 1) this.cancel('pointer'); return; }
    if (pressed & 1) { this.primary = e.pointerId; this.capture(e); this.send('press', 'pointer'); }
    if (pressed & 2) { this.capture(e); if (this.enabled) this.emit('secondary', { device: 'pointer' }); }
    if (!(pressed & 1) && !(released & 1)) this.send('aim', 'pointer');
    if (released & 1) { this.primary = null; this.send('release', 'pointer'); }
  }

  private onTouch(e: PointerEvent, kind: PointerKind): void {
    if (kind === 'down') {
      // The first finger on the glass is always the first one, even if the lift of the one before was never told (a page that was hidden).
      if (this.primary !== null && !e.isPrimary) { if (this.enabled) this.emit('secondary', { device: 'touch' }); return; }
      this.primary = e.pointerId;
      this.lift = this.touchLift;
      this.capture(e);
    } else if (e.pointerId !== this.primary) return;
    if (kind === 'cancel') { this.primary = null; this.pointing = null; this.cancel('touch'); return; }
    this.locate(e, 'touch', this.lift, kind === 'down');
    if (kind === 'up') this.primary = null;
    this.send(kind === 'down' ? 'press' : kind === 'move' ? 'aim' : 'release', 'touch');
    if (kind === 'up') this.pointing = null;
  }

  private cancel(device: InputDevice): void { if (this.enabled) this.emit('cancel', { device }); }

  private send(type: 'aim' | 'press' | 'release', device: InputDevice): void {
    if (!this.enabled) return;
    const { ndc, before } = this;
    let goal: Vec2 | null = null;
    let moved: Vec2 | null = null;
    // The projection reuses its result: take the first point before asking for the second.
    const now = this.o.projectToGoalPlane(ndc.x, ndc.y);
    if (now) {
      goal = this.goal;
      goal.x = now.x; goal.y = now.y;
      const was = this.same ? this.o.projectToGoalPlane(before.x, before.y) : null;
      if (was) {
        moved = this.moved;
        moved.x = this.resized ? 0 : goal.x - was.x;
        moved.y = this.resized ? 0 : goal.y - was.y;
      }
    }
    if (type === 'release') this.emit('release', { device, ndc, goal, moved, panenka: this.held.has('ShiftLeft') || this.held.has('ShiftRight') });
    else this.emit(type, { device, ndc, goal, moved });
  }

  private locate(e: PointerEvent, device: InputDevice, lift: number, contact: boolean): void {
    const r = this.o.element.getBoundingClientRect();
    this.same = !contact && this.pointing === device;
    this.pointing = device;
    this.resized = this.same && (r.width !== this.width || r.height !== this.height);
    this.width = r.width;
    this.height = r.height;
    this.before.x = this.ndc.x;
    this.before.y = this.ndc.y;
    this.ndc.x = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
    this.ndc.y = 1 - ((e.clientY - r.top) / Math.max(1, r.height)) * 2 + lift;
  }

  private capture(e: PointerEvent): void {
    // Throws if the pointer is already gone (fast taps); losing the capture is harmless then.
    try { this.o.element.setPointerCapture(e.pointerId); } catch { /* the pointer ended before we could capture it */ }
  }

  // ── Keyboard ──

  private onKeyDown(e: KeyboardEvent): void {
    if (isTyping(e.target)) return;
    const code = e.code;
    const move = MOVE_KEYS[code];
    if (move || code === 'Space') e.preventDefault();
    if (e.repeat) {
      if (move && !this.enabled) this.emit('nav', { dx: move[0], dy: -move[1] });
      return;
    }
    if (move || isEnter(code) || code === 'Space') this.use('keyboard');
    this.held.add(code);
    if (code === 'Escape') { if (this.enabled) this.emit('pause', {}); else this.emit('back', {}); return; }
    if (!this.enabled) {
      if (move) this.emit('nav', { dx: move[0], dy: -move[1] });
      else if (isEnter(code) || code === 'Space') this.emit('confirm', { device: 'keyboard' });
      return;
    }
    if (isEnter(code)) { e.preventDefault(); this.keyPressed = true; this.emit('press', { device: 'keyboard', ndc: this.ndc, goal: null, moved: null }); }
    else if (code === 'Space') this.emit('secondary', { device: 'keyboard' });
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.held.delete(e.code);
    if (!isEnter(e.code) || !this.keyPressed) return;
    this.keyPressed = false;
    if (this.enabled) this.emit('release', { device: 'keyboard', ndc: this.ndc, goal: null, moved: null, panenka: e.shiftKey });
  }

  private pollKeys(): void {
    if (!this.enabled) return;
    let x = 0;
    let y = 0;
    for (const code of this.held) { const m = MOVE_KEYS[code]; if (m) { x += m[0]; y += m[1]; } }
    x = Math.max(-1, Math.min(1, x));
    y = Math.max(-1, Math.min(1, y));
    const active = x !== 0 || y !== 0;
    if (active || this.keyAxis) this.emit('axis', { device: 'keyboard', x, y });
    this.keyAxis = active;
  }

  /** Focus lost: keys would stick. If something was held the player deserves a pause, not a wasted kick. */
  private onBlur(): void {
    const busy = this.primary !== null || this.keyPressed || (this.padBits & (1 << PAD.a)) !== 0;
    this.held.clear();
    this.primary = null;
    this.pointing = null;
    this.buttons = 0;
    this.keyPressed = false;
    if (busy && this.enabled) this.emit('pause', {});
  }

  // ── Gamepad ──

  private pollPad(): void {
    const pads = this.o.gamepads ? this.o.gamepads() : typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    let pad: Gamepad | null = null;
    for (let i = 0; i < pads.length; i++) { const p = pads[i]; if (p?.connected) { pad = p; break; } }
    if (!pad) {
      if (this.padBits & (1 << PAD.a)) this.cancel('gamepad');
      this.padBits = 0;
      this.setNav(0, 0);
      return;
    }
    let bits = 0;
    for (let i = 0; i < Math.min(16, pad.buttons.length); i++) if (pad.buttons[i]!.pressed) bits |= 1 << i;
    const pressed = bits & ~this.padBits;
    const released = this.padBits & ~bits;
    this.padBits = bits;
    const has = (mask: number, b: number): boolean => (mask & (1 << b)) !== 0;

    let x = pad.axes[0] ?? 0;
    let y = -(pad.axes[1] ?? 0);
    const m = Math.hypot(x, y);
    const k = m < DEAD_ZONE ? 0 : Math.min(1, (m - DEAD_ZONE) / (0.95 - DEAD_ZONE)) / m;
    x *= k;
    y *= k;
    if (k > 0 || pressed) this.use('gamepad');

    if (has(pressed, PAD.start)) this.emit('pause', {});
    if (!this.enabled) {
      if (has(pressed, PAD.a)) this.emit('confirm', { device: 'gamepad' });
      if (has(pressed, PAD.b)) this.emit('back', {});
      const dx = has(bits, PAD.right) || x > 0.6 ? 1 : has(bits, PAD.left) || x < -0.6 ? -1 : 0;
      const dy = has(bits, PAD.down) || y < -0.6 ? 1 : has(bits, PAD.up) || y > 0.6 ? -1 : 0;
      this.setNav(dx, dy);
      return;
    }
    this.setNav(0, 0);
    if (k > 0 || this.padAxis) this.emit('axis', { device: 'gamepad', x, y });
    this.padAxis = k > 0;
    if (has(pressed, PAD.a)) this.emit('press', { device: 'gamepad', ndc: this.ndc, goal: null, moved: null });
    if (has(pressed, PAD.x)) this.emit('secondary', { device: 'gamepad' });
    if (has(released, PAD.a)) this.emit('release', { device: 'gamepad', ndc: this.ndc, goal: null, moved: null, panenka: has(bits, PAD.lb) });
  }

  private setNav(dx: number, dy: number): void {
    if (dx === this.navX && dy === this.navY) return;
    this.navX = dx;
    this.navY = dy;
    this.navTimer = NAV_DELAY;
    if (dx !== 0 || dy !== 0) this.emit('nav', { dx, dy });
  }
}
