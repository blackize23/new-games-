import type { KeeperCommands, ShooterCommands, Vec2 } from '../core/contracts';
import { BALL, GOAL } from '../core/constants';
import { clamp, damp, lerp } from '../gameplay/math';
import type { HumanRole, KickFlow } from '../gameplay/MatchFlow';
import { TUNING } from '../gameplay/tuning';
import type { InputDevice, InputEvents, InputManager } from './InputManager';

/** Below this height (metres under the goal line on screen) a release is a panenka. */
export const PANENKA_DEPTH = -0.12;
/** Speed of the keyboard reticle, m/s. */
const KEY_SPEED = 6.2;
/** Thumb clearance for touch aiming, NDC. */
const TOUCH_LIFT = 0.12;

const reachable = (stage: KickFlow['stage']): boolean => stage === 'ready' || stage === 'live';

/** Human with the ball: press starts the run, drag changes the aim, release strikes. */
export class HumanShooter {
  /** Reticle in goal metres after aim assist. */
  readonly reticle: Vec2 = { x: 0, y: 1 };
  /** True while releasing now would chip a panenka. */
  panenkaArmed = false;
  private readonly cursor: Vec2 = { x: 0, y: 1 };
  private readonly stick: Vec2 = { x: 0, y: 0 };
  private stickLive = false;
  private keyX = 0;
  private keyY = 0;
  private holding: InputDevice | null = null;

  constructor(private readonly aimAssist: () => boolean) {}

  /** Start of a kick: forget held buttons, keep the reticle where the player left it. */
  reset(): void { this.holding = null; this.panenkaArmed = false; this.keyX = 0; this.keyY = 0; this.stickLive = false; }

  /** Pointer position on the goal plane. */
  point(goal: Vec2 | null, cmd: ShooterCommands): void {
    if (!goal) return;
    this.cursor.x = goal.x;
    this.cursor.y = goal.y;
    this.panenkaArmed = goal.y < PANENKA_DEPTH;
    this.apply(cmd);
  }

  /** Arrow keys or stick. */
  axis(device: InputDevice, x: number, y: number): void {
    if (device === 'gamepad') { this.stick.x = x; this.stick.y = y; this.stickLive = x !== 0 || y !== 0; } else { this.keyX = x; this.keyY = y; }
  }

  /** Start the run-up. */
  press(device: InputDevice, goal: Vec2 | null, cmd: ShooterCommands): void {
    this.point(goal, cmd);
    this.apply(cmd);
    this.holding = device;
    cmd.startRun();
  }

  /** Strike. Only the device that started the run may release it. */
  release(device: InputDevice, goal: Vec2 | null, panenka: boolean, cmd: ShooterCommands): void {
    if (this.holding !== device) return;
    this.holding = null;
    this.point(goal, cmd);
    this.apply(cmd);
    cmd.release({ panenka: panenka || (goal !== null && goal.y < PANENKA_DEPTH) });
    this.panenkaArmed = false;
  }

  /** Integrate keyboard and stick aiming. */
  update(dt: number, cmd: ShooterCommands): void {
    const c = this.cursor;
    if (this.stickLive) {
      // Absolute mapping: the corner of the stick is the corner of the goal, slightly outside at full tilt.
      const f = damp(dt, 0.055);
      c.x += (this.stick.x * 1.08 * GOAL.halfWidth - c.x) * f;
      c.y += (lerp(BALL.radius, 2.5, clamp((this.stick.y + 0.75) / 1.5, 0, 1)) - c.y) * f;
    } else if (this.keyX !== 0 || this.keyY !== 0) {
      c.x = clamp(c.x + this.keyX * KEY_SPEED * dt, -GOAL.halfWidth - TUNING.aim.marginX, GOAL.halfWidth + TUNING.aim.marginX);
      c.y = clamp(c.y + this.keyY * KEY_SPEED * 0.6 * dt, BALL.radius, GOAL.height + TUNING.aim.marginY);
    } else return;
    this.panenkaArmed = false;
    this.apply(cmd);
  }

  private apply(cmd: ShooterCommands): void {
    const r = this.reticle;
    r.x = this.cursor.x;
    r.y = Math.max(BALL.radius, this.cursor.y);
    if (this.aimAssist()) {
      const inset = TUNING.aim.assistInset;
      r.x = clamp(r.x, -GOAL.halfWidth + inset, GOAL.halfWidth - inset);
      r.y = Math.min(r.y, GOAL.height - inset);
    }
    cmd.aim(r);
  }
}

/** Human in goal: the pointer leans the keeper, a click dives there; stick or arrows plus action do the same. */
export class HumanKeeper {
  /** Where a dive would go right now, goal metres. */
  readonly reticle: Vec2 = { x: 0, y: 1 };
  private readonly target: Vec2 = { x: 0, y: 1 };
  private pointed = false;
  private dirX = 0;
  private dirY = 0;
  private analog = false;

  constructor(private readonly mirrored: () => boolean) {}

  /** Start of a kick. */
  reset(): void { this.pointed = false; this.dirX = 0; this.dirY = 0; }

  /** Pointer position on the goal plane. */
  point(goal: Vec2 | null): void {
    if (!goal) return;
    this.pointed = true;
    this.reticle.x = goal.x;
    this.reticle.y = Math.max(0.1, goal.y);
  }

  /** Arrow keys or stick in screen axes. */
  axis(device: InputDevice, x: number, y: number): void {
    this.pointed = false;
    this.analog = device === 'gamepad';
    this.dirX = this.mirrored() ? -x : x;
    this.dirY = y;
  }

  /** Dive: to the pointer, or in the held direction. */
  dive(goal: Vec2 | null, keeperX: number, cmd: KeeperCommands): void {
    if (goal) { this.point(goal); this.target.x = this.reticle.x; this.target.y = this.reticle.y; }
    else this.fromDirection(this.dirX, this.dirY, keeperX);
    this.reticle.x = this.target.x;
    this.reticle.y = this.target.y;
    cmd.dive(this.target);
  }

  /** Dive from a virtual pad: u, v in -1..1, screen axes. */
  pad(u: number, v: number, keeperX: number, cmd: KeeperCommands): void {
    this.analog = true;
    this.fromDirection(this.mirrored() ? -u : u, v, keeperX);
    cmd.dive(this.target);
  }

  /** Shuffle along the line, following the pointer or the held direction. */
  update(keeperX: number, cmd: KeeperCommands): void {
    if (this.pointed) {
      const want = clamp(this.reticle.x * 0.3, -TUNING.keeper.shuffleRange, TUNING.keeper.shuffleRange);
      const d = want - keeperX;
      cmd.shuffle(Math.abs(d) < 0.03 ? 0 : clamp(d * 3.5, -1, 1));
    } else cmd.shuffle(this.dirX);
  }

  private fromDirection(x: number, y: number, keeperX: number): void {
    if (this.analog) {
      this.target.x = Math.abs(x) < 0.25 ? keeperX : x * 3.3;
      this.target.y = clamp(1.1 + y * 1.25, 0.2, 2.3);
    } else {
      this.target.x = x === 0 ? keeperX : Math.sign(x) * 3;
      this.target.y = y > 0 ? (x === 0 ? 2.25 : 1.95) : y < 0 ? 0.3 : 1.1;
    }
  }
}

/** Live options read by the controllers. */
export interface ControllerOptions {
  aimAssist(): boolean;
  /** True when the camera looks from behind the goal, where screen-left is world +X. */
  mirrored(): boolean;
}

/**
 * Routes semantic input to the human role(s) of the current kick and turns taps outside the kick into skips.
 * Single player: every device drives the active role. Versus: pointer/touch shoot; keyboard, gamepad or the touch pad keep goal.
 */
export class HumanControllers {
  private readonly shooter: HumanShooter;
  private readonly keeper: HumanKeeper;
  private readonly undo: (() => void)[];
  private flow: KickFlow | null = null;
  private lastStage: KickFlow['stage'] | null = null;

  constructor(private readonly input: InputManager, options: ControllerOptions) {
    this.shooter = new HumanShooter(() => options.aimAssist());
    this.keeper = new HumanKeeper(() => options.mirrored());
    this.undo = [
      input.on('aim', (e) => this.onAim(e)),
      input.on('press', (e) => this.onPress(e)),
      input.on('release', (e) => this.onRelease(e)),
      input.on('secondary', (e) => { if (this.shoots(e.device)) this.flow!.shooterCommands.feint(); }),
      input.on('axis', (e) => {
        if (this.shoots(e.device)) this.shooter.axis(e.device, e.x, e.y);
        if (this.keeps(e.device)) this.keeper.axis(e.device, e.x, e.y);
      }),
    ];
  }

  /** Reticle of the active human in goal metres (the shooter's in versus). */
  get reticle(): Vec2 { return this.role === 'keeper' ? this.keeper.reticle : this.shooter.reticle; }
  /** True while releasing now would chip a panenka. */
  get panenkaArmed(): boolean { return this.shooter.panenkaArmed; }

  /** Attach to a match or training flow, or null for menus. */
  bind(flow: KickFlow | null): void {
    this.flow = flow;
    this.lastStage = null;
    this.shooter.reset();
    this.keeper.reset();
  }

  /** Call once per frame, after input.update and before flow.update. */
  update(realDt: number): void {
    const flow = this.flow;
    if (!flow) return;
    if (flow.stage !== this.lastStage) {
      if (flow.stage === 'walkup') { this.shooter.reset(); this.keeper.reset(); }
      this.lastStage = flow.stage;
    }
    const role = flow.humanRole;
    this.input.touchLift = role === 'keeper' || role === 'none' ? 0 : TOUCH_LIFT;
    if (!reachable(flow.stage)) return;
    if (role === 'shooter' || role === 'both') this.shooter.update(realDt, flow.shooterCommands);
    if (role === 'keeper' || role === 'both') this.keeper.update(flow.view.keeper.x, flow.keeperCommands);
  }

  /** Versus on phones: the keeper's own pad. u, v in -1..1 in that player's screen axes. */
  padDive(u: number, v: number): void {
    const flow = this.flow;
    if (!flow || this.role !== 'both') return;
    if (reachable(flow.stage)) this.keeper.pad(u, v, flow.view.keeper.x, flow.keeperCommands);
    else flow.skip();
  }

  /** Versus on phones: lean of the keeper's pad, -1..1. */
  padShuffle(axis: number): void { if (this.role === 'both') this.keeper.axis('touch', axis, 0); }

  /** Detach from the input manager. */
  dispose(): void {
    for (const u of this.undo) u();
    this.undo.length = 0;
    this.flow = null;
  }

  private get role(): HumanRole { return this.flow?.humanRole ?? 'none'; }

  private shoots(device: InputDevice): boolean {
    return this.role === 'shooter' || (this.role === 'both' && (device === 'pointer' || device === 'touch'));
  }

  private keeps(device: InputDevice): boolean {
    return this.role === 'keeper' || (this.role === 'both' && (device === 'keyboard' || device === 'gamepad'));
  }

  private onAim(e: InputEvents['aim']): void {
    if (!this.flow) return;
    if (this.shoots(e.device)) this.shooter.point(e.goal, this.flow.shooterCommands);
    if (this.keeps(e.device)) this.keeper.point(e.goal);
  }

  private onPress(e: InputEvents['press']): void {
    const flow = this.flow;
    if (!flow) return;
    if (!reachable(flow.stage) || flow.humanRole === 'none') { flow.skip(); return; }
    if (this.shoots(e.device)) this.shooter.press(e.device, e.goal, flow.shooterCommands);
    else if (this.keeps(e.device)) this.keeper.dive(e.goal, flow.view.keeper.x, flow.keeperCommands);
  }

  private onRelease(e: InputEvents['release']): void {
    if (this.flow && this.shoots(e.device)) this.shooter.release(e.device, e.goal, e.panenka, this.flow.shooterCommands);
  }
}
