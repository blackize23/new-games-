import { describe, expect, it } from 'vitest';
import type { Vec2 } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import { MatchFlow } from '../../../src/gameplay/MatchFlow';
import { HumanControllers } from '../../../src/input/HumanControllers';
import { InputManager } from '../../../src/input/InputManager';
import { makeSetup } from './fixtures';

const DT = 1 / 60;
/** A 1000 × 500 element whose NDC maps linearly to the goal plane: x ±5 m, y −0.5..3.5 m. */
class FakeElement extends EventTarget {
  style = { touchAction: '' };
  captured: number[] = [];
  getBoundingClientRect(): DOMRect { return { left: 0, top: 0, width: 1000, height: 500 } as DOMRect; }
  setPointerCapture(id: number): void { this.captured.push(id); }
}
const project = (x: number, y: number): Vec2 => ({ x: x * 5, y: 1.5 + y * 2 });
/** Screen position of a goal point. */
const at = (x: number, y: number): { clientX: number; clientY: number } => ({ clientX: (x / 5 + 1) * 500, clientY: (1 - (y - 1.5) / 2) * 250 });

interface Rig { el: FakeElement; host: EventTarget; input: InputManager; pads: (Gamepad | null)[]; mouse(type: string, x: number, y: number, buttons: number): void; touch(type: string, id: number, x: number, y: number): void; key(type: string, code: string, extra?: object): void; pad(axes: number[], pressed: number[]): void }
function rig(): Rig {
  const el = new FakeElement();
  const host = new EventTarget();
  const pads: (Gamepad | null)[] = [];
  const input = new InputManager({ element: el as unknown as HTMLElement, projectToGoalPlane: project, host, gamepads: () => pads });
  const fire = (t: EventTarget, type: string, props: object): void => { t.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), props)); };
  return {
    el, host, input, pads,
    mouse: (type, x, y, buttons) => fire(el, type, { pointerType: 'mouse', pointerId: 1, buttons, ...at(x, y) }),
    touch: (type, id, x, y) => fire(el, type, { pointerType: 'touch', pointerId: id, buttons: 1, ...at(x, y) }),
    key: (type, code, extra = {}) => fire(host, type, { code, repeat: false, shiftKey: false, ...extra }),
    pad: (axes, pressed) => { pads[0] = { connected: true, axes, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) })) } as unknown as Gamepad; },
  };
}
function game(humans: ('home' | 'away')[], first: 'home' | 'away' = 'home', o: { assist?: boolean; mirrored?: boolean } = {}) {
  const r = rig();
  const flow = new MatchFlow({ setup: makeSetup({ humans, firstShooter: first }), bus: new EventBus(), replays: () => false });
  const ctl = new HumanControllers(r.input, { aimAssist: () => o.assist ?? false, mirrored: () => o.mirrored ?? false });
  ctl.bind(flow);
  const tick = (n = 1): void => { for (let i = 0; i < n; i++) { r.input.update(DT); ctl.update(DT); flow.update(DT); } };
  const ready = (): void => { let g = 0; while (flow.stage !== 'ready' && g++ < 2000) { tick(); flow.skip(); } };
  const until = (value: number): void => { let g = 0; while (flow.view.meter.value < value && g++ < 200) tick(); };
  return { ...r, flow, ctl, tick, ready, until };
}

describe('Two-touch shooting', () => {
  it('press starts the run at the first aim, drag changes it, release strikes there', () => {
    const g = game(['home']);
    g.ready();
    g.mouse('pointermove', -2.5, 1, 0);
    g.mouse('pointerdown', -2.5, 1, 1);
    g.tick();
    expect(g.flow.stage).toBe('live');
    expect(g.flow.view.kicker.phase).toBe('runup');
    g.until(0.5);
    g.mouse('pointermove', 2.8, 0.7, 1);
    g.until(0.9);
    g.mouse('pointerup', 2.8, 0.7, 0);
    g.tick();
    expect(g.flow.view.meter.released).toBe(true);
    expect(g.flow.view.aim.x).toBeCloseTo(2.8, 2);
    expect(g.flow.view.aim.y).toBeCloseTo(0.7, 2);
    expect(g.el.captured).toEqual([1]);
    let n = 0;
    while (g.flow.stage === 'live' && n++ < 600) g.tick();
    expect(g.flow.score.marks.home[0]).not.toBeNull();
  });

  it('feints with the right button while the left one is held, in any release order', () => {
    const g = game(['home']);
    g.ready();
    g.mouse('pointerdown', 2, 1, 1);
    g.until(0.4);
    // Browsers report chorded buttons as moves.
    g.mouse('pointermove', 2, 1, 3);
    g.tick(2);
    expect(g.flow.view.kicker.phase).toBe('stutter');
    expect(g.flow.view.meter.released).toBe(false);
    g.tick(30);
    g.mouse('pointermove', 2, 1, 2);
    g.tick();
    expect(g.flow.view.meter.released).toBe(true);
    g.mouse('pointerup', 2, 1, 0);
  });

  it('uses the second finger as feint and ignores its lift', () => {
    const g = game(['home']);
    g.ready();
    g.touch('pointerdown', 5, 2, 1);
    g.until(0.4);
    g.touch('pointerdown', 6, -3, 1);
    g.tick(2);
    expect(g.flow.view.kicker.phase).toBe('stutter');
    g.touch('pointerup', 6, -3, 1);
    g.tick(30);
    expect(g.flow.view.meter.released).toBe(false);
    g.touch('pointerup', 5, 2, 1);
    g.tick();
    expect(g.flow.view.meter.released).toBe(true);
    // The aim floats above the finger.
    expect(g.flow.view.aim.y).toBeGreaterThan(1.15);
  });

  it('arms and chips a panenka by releasing below the goal', () => {
    const g = game(['home']);
    g.ready();
    g.mouse('pointerdown', 1, 1, 1);
    g.until(0.7);
    expect(g.ctl.panenkaArmed).toBe(false);
    g.mouse('pointermove', 0.4, -0.4, 1);
    expect(g.ctl.panenkaArmed).toBe(true);
    g.until(0.88);
    g.mouse('pointerup', 0.4, -0.4, 0);
    let n = 0;
    while (g.flow.view.phase !== 'strike' && n++ < 100) g.tick();
    expect(g.flow.view.kicker.style).toBe('panenka');
  });

  it('is fully playable with the keyboard, Shift chips', () => {
    const g = game(['home']);
    g.ready();
    g.key('keydown', 'ArrowRight');
    g.tick(20);
    g.key('keyup', 'ArrowRight');
    const x = g.ctl.reticle.x;
    expect(x).toBeGreaterThan(1);
    g.key('keydown', 'Enter');
    g.until(0.4);
    g.key('keydown', 'Space');
    g.tick(2);
    expect(g.flow.view.kicker.phase).toBe('stutter');
    g.tick(30);
    g.until(0.85);
    g.key('keyup', 'Enter', { shiftKey: true });
    let n = 0;
    while (g.flow.view.phase !== 'strike' && n++ < 100) g.tick();
    expect(g.flow.view.kicker.style).toBe('panenka');
  });

  it('is fully playable with a gamepad', () => {
    const g = game(['home']);
    g.ready();
    g.pad([0.9, -0.4], []);
    g.tick(30);
    expect(g.ctl.reticle.x).toBeGreaterThan(2.8);
    expect(g.ctl.reticle.y).toBeGreaterThan(1.3);
    g.pad([0, 0], [0]);
    g.tick();
    const held = g.ctl.reticle.x;
    g.tick();
    expect(g.flow.stage).toBe('live');
    expect(g.ctl.reticle.x).toBe(held);
    g.until(0.88);
    g.pad([0, 0], []);
    g.tick(2);
    expect(g.flow.view.meter.released).toBe(true);
    expect(g.input.lastDevice).toBe('gamepad');
  });

  it('keeps assisted aims inside the frame and lets the others miss', () => {
    for (const assist of [true, false]) {
      const g = game(['home'], 'home', { assist });
      g.ready();
      g.mouse('pointermove', 4.4, 3, 0);
      expect(Math.abs(g.ctl.reticle.x) < 3.66 && g.ctl.reticle.y < 2.44).toBe(assist);
    }
  });

  it('skips presentation with a tap without turning that tap into a kick', () => {
    const g = game(['home']);
    g.tick(3);
    expect(g.flow.stage).toBe('intro');
    g.mouse('pointerdown', 1, 1, 1);
    g.mouse('pointerup', 1, 1, 0);
    expect(g.flow.stage).toBe('walkup');
    g.mouse('pointerdown', 1, 1, 1);
    expect(g.flow.stage).toBe('ready');
    g.tick(20);
    g.mouse('pointerup', 1, 1, 0);
    g.tick(5);
    expect(g.flow.stage).toBe('ready');
    expect(g.flow.view.phase).toBe('ready');
  });
});

describe('Read and fly goalkeeping', () => {
  const live = (g: ReturnType<typeof game>): void => { g.ready(); let n = 0; while (g.flow.stage !== 'live' && n++ < 400) g.tick(); };

  it('leans after the pointer and dives where it is clicked', () => {
    const g = game(['away']);
    g.ready();
    g.mouse('pointermove', 3, 1, 0);
    g.tick(25);
    expect(g.flow.view.keeper.x).toBeGreaterThan(0.5);
    let n = 0;
    while (g.flow.stage !== 'live' && n++ < 400) g.tick();
    g.mouse('pointerdown', -2.6, 1.8, 1);
    g.tick();
    expect(g.flow.view.keeper.target!.x).toBeCloseTo(-2.6, 2);
    expect(g.flow.view.keeper.target!.y).toBeCloseTo(1.8, 2);
  });

  it('dives with arrows plus Enter, mirrored when the camera is behind the net', () => {
    for (const mirrored of [false, true]) {
      const g = game(['away'], 'home', { mirrored });
      live(g);
      g.key('keydown', 'ArrowLeft');
      g.key('keydown', 'ArrowUp');
      g.tick();
      g.key('keydown', 'Enter');
      g.tick();
      const t = g.flow.view.keeper.target!;
      expect(Math.sign(t.x)).toBe(mirrored ? 1 : -1);
      expect(t.y).toBeGreaterThan(1.7);
    }
  });
});

describe('Local versus', () => {
  it('splits devices: pointer shoots, keyboard, gamepad and pad keep goal', () => {
    for (const kind of ['keyboard', 'gamepad', 'pad'] as const) {
      const g = game(['home', 'away']);
      g.ready();
      g.key('keydown', 'Enter');
      g.key('keyup', 'Enter');
      g.tick();
      expect(g.flow.view.phase).toBe('ready');
      g.mouse('pointerdown', 2, 1, 1);
      g.tick(5);
      expect(g.flow.stage).toBe('live');
      g.key('keydown', 'Space');
      g.tick(20);
      expect(g.flow.view.kicker.phase).toBe('runup');
      if (kind === 'keyboard') { g.key('keydown', 'KeyD'); g.tick(); g.key('keydown', 'Enter'); }
      if (kind === 'gamepad') { g.pad([0.9, 0], []); g.tick(); g.pad([0.9, 0], [0]); }
      if (kind === 'pad') g.ctl.padDive(0.8, 0.2);
      g.tick();
      expect(g.flow.view.keeper.target!.x, kind).toBeGreaterThan(2);
      expect(g.flow.view.meter.released).toBe(false);
    }
  });
});

describe('InputManager', () => {
  it('switches to navigation when disabled, repeats held directions and never leaks gameplay events', () => {
    const r = rig();
    const log: string[] = [];
    for (const t of ['press', 'release', 'aim', 'secondary', 'confirm', 'back', 'pause'] as const) r.input.on(t, () => { log.push(t); });
    r.input.on('nav', (e) => { log.push(`nav${e.dx},${e.dy}`); });
    r.input.enabled = false;
    r.mouse('pointerdown', 1, 1, 1);
    r.mouse('pointerup', 1, 1, 0);
    r.key('keydown', 'ArrowDown');
    r.key('keydown', 'Enter');
    r.key('keyup', 'Enter');
    r.key('keydown', 'Escape');
    expect(log).toEqual(['nav0,1', 'confirm', 'back']);
    log.length = 0;
    r.pad([0, 0], [15]);
    for (let i = 0; i < 40; i++) r.input.update(DT);
    expect(log.length).toBeGreaterThan(2);
    expect(new Set(log)).toEqual(new Set(['nav1,0']));
    log.length = 0;
    r.pad([0, 0], [0]);
    r.input.update(DT);
    r.input.enabled = true;
    r.key('keydown', 'Escape');
    expect(log).toEqual(['confirm', 'pause']);
  });

  it('asks for a pause and forgets held buttons when the window loses focus mid-kick', () => {
    const r = rig();
    const log: string[] = [];
    r.input.on('pause', () => { log.push('pause'); });
    r.input.on('release', () => { log.push('release'); });
    r.host.dispatchEvent(new Event('blur'));
    expect(log).toEqual([]);
    r.mouse('pointerdown', 1, 1, 1);
    r.host.dispatchEvent(new Event('blur'));
    r.key('keyup', 'Enter');
    expect(log).toEqual(['pause']);
  });

  it('leaves typing alone and stops after dispose', () => {
    const r = rig();
    let n = 0;
    r.input.on('press', () => { n++; });
    const e = Object.assign(new Event('keydown', { cancelable: true }), { code: 'Enter', repeat: false });
    Object.defineProperty(e, 'target', { value: { tagName: 'INPUT' } });
    r.host.dispatchEvent(e);
    expect(n).toBe(0);
    r.input.dispose();
    r.key('keydown', 'Enter');
    r.mouse('pointerdown', 1, 1, 1);
    expect(n).toBe(0);
  });
});
