import type { KeeperCommands, ShooterCommands, Vec2 } from '../core/contracts';
import { BALL, GOAL } from '../core/constants';
import { clamp, damp, lerp } from '../gameplay/math';
import type { HumanRole, KickFlow } from '../gameplay/MatchFlow';
import { TUNING } from '../gameplay/tuning';
import type { InputDevice, InputEvents, InputManager, Pointed } from './InputManager';

const reachable = (stage: KickFlow['stage']): boolean => stage === 'ready' || stage === 'live';

/**
 * Human with the ball: press starts the run, drag changes the aim, release strikes. The target belongs to the goal and not to
 * the glass: the camera closes in during the run, and only what the pointer itself moves may move the target.
 */
export class HumanShooter {
  /** Reticle in goal metres after aim assist. */
  readonly reticle: Vec2 = { x: 0, y: 1 };
  /** True while releasing now would chip a panenka. It is what the reticle shows, and what happens. */
  panenkaArmed = false;
  /** Device that placed the reticle last. */
  aimedBy: InputDevice | null = null;
  private readonly cursor: Vec2 = { x: 0, y: 1 };
  private readonly stick: Vec2 = { x: 0, y: 0 };
  private stickLive = false;
  private keyX = 0;
  private keyY = 0;
  private holding: InputDevice | null = null;

  constructor(private readonly aimAssist: () => boolean) {}

  /** Device that holds the run, or null. */
  get heldBy(): InputDevice | null { return this.holding; }

  /** Start of a kick: forget held buttons, keep the reticle where the player left it. */
  reset(): void { this.holding = null; this.panenkaArmed = false; this.keyX = 0; this.keyY = 0; this.stickLive = false; }

  /** The hand is gone without a release. */
  letGo(): void { this.holding = null; }

  /** Put the reticle at a point of the goal plane. */
  place(goal: Vec2, cmd: ShooterCommands): void {
    this.cursor.x = goal.x;
    this.cursor.y = goal.y;
    this.arm();
    this.apply(cmd);
  }

  /** A pointer is somewhere: a new contact is a new place, the same one moves the reticle by what it moved. */
  point(e: Pointed, cmd: ShooterCommands): void {
    if (!e.goal) return;
    const c = this.cursor;
    if (e.moved && (this.aimedBy === e.device || this.holding !== null)) { c.x += e.moved.x; c.y += e.moved.y; } else { c.x = e.goal.x; c.y = e.goal.y; }
    this.aimedBy = e.device;
    this.arm();
    this.apply(cmd);
  }

  /** Arrow keys or stick. */
  axis(device: InputDevice, x: number, y: number): void {
    if (device === 'gamepad') { this.stick.x = x; this.stick.y = y; this.stickLive = x !== 0 || y !== 0; } else { this.keyX = x; this.keyY = y; }
    if (x !== 0 || y !== 0) this.aimedBy = device;
  }

  /** Start the run-up at the reticle, or go on with the one that was waiting. */
  hold(device: InputDevice, cmd: ShooterCommands): void {
    // A key chips with Shift and a gamepad with LB: a mouse forgotten on the grass has no say.
    if (device === 'keyboard' || device === 'gamepad') this.lift();
    this.arm();
    this.apply(cmd);
    this.holding = device;
    cmd.startRun();
  }

  /** Strike. Only the device that started the run may release it. */
  release(e: InputEvents['release'], cmd: ShooterCommands): void {
    if (this.holding !== e.device) return;
    this.point(e, cmd);
    this.holding = null;
    cmd.release({ panenka: e.panenka || this.panenkaArmed });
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
      const [side, up] = TUNING.input.keySpeed;
      c.x = clamp(c.x + this.keyX * side * dt, -GOAL.halfWidth - TUNING.aim.marginX, GOAL.halfWidth + TUNING.aim.marginX);
      c.y = clamp(c.y + this.keyY * up * dt, BALL.radius, GOAL.height + TUNING.aim.marginY);
    } else return;
    this.arm();
    this.apply(cmd);
  }

  private lift(): void { this.cursor.y = Math.max(BALL.radius, this.cursor.y); }

  private arm(): void { this.panenkaArmed = this.cursor.y < -TUNING.input.panenkaDepth; }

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
  /** Device that said last where to go. */
  aimedBy: InputDevice | null = null;
  private readonly cursor: Vec2 = { x: 0, y: 1 };
  private readonly target: Vec2 = { x: 0, y: 1 };
  private pointed = false;
  private dirX = 0;
  private dirY = 0;
  private analog = false;

  constructor(private readonly mirrored: () => boolean) {}

  /** Start of a kick. */
  reset(): void { this.pointed = false; this.dirX = 0; this.dirY = 0; }

  /** Put the reticle at a point of the goal plane. */
  place(goal: Vec2): void {
    this.cursor.x = goal.x;
    this.cursor.y = goal.y;
    this.show();
  }

  /** A pointer is somewhere. As for the shooter, only its own movement moves the reticle. */
  point(e: Pointed): void {
    if (!e.goal) return;
    const c = this.cursor;
    if (e.moved && this.pointed) { c.x += e.moved.x; c.y += e.moved.y; } else { c.x = e.goal.x; c.y = e.goal.y; }
    this.aimedBy = e.device;
    this.show();
  }

  /** Arrow keys or stick in screen axes. */
  axis(device: InputDevice, x: number, y: number): void {
    this.pointed = false;
    if (x !== 0 || y !== 0) this.aimedBy = device;
    this.analog = device === 'gamepad';
    this.dirX = this.mirrored() ? -x : x;
    this.dirY = y;
  }

  /** Dive: to the pointer, or in the held direction. */
  dive(e: Pointed, keeperX: number, cmd: KeeperCommands): void {
    if (e.goal) { this.point(e); this.target.x = this.reticle.x; this.target.y = this.reticle.y; }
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

  private show(): void {
    this.pointed = true;
    this.reticle.x = this.cursor.x;
    this.reticle.y = Math.max(0.1, this.cursor.y);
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
 *
 * A tap is not a kick: the press that follows a skip, and the one that ends a pause, move nothing until they last longer
 * than a tap. Every other press acts in the frame it arrives.
 */
export class HumanControllers {
  private readonly shooter: HumanShooter;
  private readonly keeper: HumanKeeper;
  private readonly undo: (() => void)[];
  private flow: KickFlow | null = null;
  private lastStage: KickFlow['stage'] | null = null;
  /** Real seconds of play, to measure taps with. */
  private clock = 0;
  /** Until when the next press of each source may be the second tap of a skip. The pad of the keeper is another pair of hands. */
  private readonly echo = new Map<InputDevice | 'pad', number>();
  /** A press that still has to prove that it is a hold, and when it will have. */
  private proving: { device: InputDevice; at: number } | null = null;
  /** Until when a pointer at rest is allowed to place the reticle: the camera is still arriving. */
  private settled = 0;

  constructor(private readonly input: InputManager, options: ControllerOptions) {
    this.shooter = new HumanShooter(() => options.aimAssist());
    this.keeper = new HumanKeeper(() => options.mirrored());
    this.undo = [
      input.on('aim', (e) => this.onAim(e)),
      input.on('press', (e) => this.onPress(e)),
      input.on('release', (e) => this.onRelease(e)),
      input.on('cancel', (e) => {
        if (this.proving?.device === e.device) this.proving = null;
        if (this.shooter.heldBy === e.device) this.interrupt();
      }),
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
    this.proving = null;
    this.echo.clear();
    this.shooter.reset();
    this.keeper.reset();
  }

  /**
   * The player is not there any more (pause, lost focus or picture, a finger taken by the system). Whatever was held is not:
   * a run under way waits for a new hold.
   */
  interrupt(): void {
    this.proving = null;
    this.shooter.letGo();
    this.settled = this.clock + TUNING.input.settle;
    this.flow?.interrupt();
  }

  /** Call once per frame, after input.update and before flow.update. */
  update(realDt: number): void {
    this.clock += realDt;
    const flow = this.flow;
    if (!flow) return;
    if (flow.stage !== this.lastStage) {
      if (flow.stage === 'walkup') { this.shooter.reset(); this.keeper.reset(); this.proving = null; }
      if (flow.stage === 'ready' && this.lastStage !== 'live') this.settled = this.clock + TUNING.input.settle;
      this.lastStage = flow.stage;
    }
    const role = flow.humanRole;
    this.input.touchLift = role === 'keeper' || role === 'none' ? 0 : TUNING.input.touchLift;
    if (!reachable(flow.stage)) return;
    if (this.proving && this.clock >= this.proving.at) {
      const { device } = this.proving;
      this.proving = null;
      if (flow.waiting) flow.carryOn();
      this.shooter.hold(device, flow.shooterCommands);
    }
    if (flow.waiting) return;
    const arriving = this.clock < this.settled;
    if (role === 'shooter' || role === 'both') {
      if (arriving && this.shooter.heldBy === null) this.underPointer(this.shooter, (at) => this.shooter.place(at, flow.shooterCommands));
      this.shooter.update(realDt, flow.shooterCommands);
    }
    if (role === 'keeper' || role === 'both') {
      if (arriving) this.underPointer(this.keeper, (at) => this.keeper.place(at));
      this.keeper.update(flow.view.keeper.x, flow.keeperCommands);
    }
  }

  private underPointer(who: { aimedBy: InputDevice | null }, place: (at: Vec2) => void): void {
    const at = who.aimedBy && this.input.hover(who.aimedBy);
    if (at) place(at);
  }

  /** Versus on phones: the keeper's own pad. u, v in -1..1 in that player's screen axes. */
  padDive(u: number, v: number): void {
    const flow = this.flow;
    if (!flow || this.role !== 'both') return;
    if (!reachable(flow.stage)) this.skip('pad');
    else if (!this.echoes('pad')) this.keeper.pad(u, v, flow.view.keeper.x, flow.keeperCommands);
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

  private skip(source: InputDevice | 'pad'): void {
    this.echo.set(source, this.clock + TUNING.input.echo);
    this.flow!.skip();
  }

  /** The press of this source may be the second tap of a skip. */
  private echoes(source: InputDevice | 'pad'): boolean { return this.clock < (this.echo.get(source) ?? 0); }

  private onAim(e: InputEvents['aim']): void {
    const flow = this.flow;
    if (!flow) return;
    // Outside the kick another camera is looking: who points is worth remembering, where is not.
    const play = reachable(flow.stage) && !flow.waiting;
    if (this.shoots(e.device)) { if (play) this.shooter.point(e, flow.shooterCommands); this.shooter.aimedBy = e.device; }
    if (this.keeps(e.device)) { if (play) this.keeper.point(e); this.keeper.aimedBy = e.device; }
  }

  private onPress(e: InputEvents['press']): void {
    const flow = this.flow;
    if (!flow) return;
    if (!reachable(flow.stage) || flow.humanRole === 'none') {
      const early = flow.stage === 'walkup' && this.shoots(e.device);
      this.skip(e.device);
      // Whoever hurries and keeps holding wants to shoot: the run starts when it can no longer be a tap, from where he points.
      if (early) { this.proving = { device: e.device, at: this.echo.get(e.device)! }; this.shooter.aimedBy = e.device; }
      return;
    }
    if (this.shoots(e.device)) {
      if (flow.waiting) { this.proving = { device: e.device, at: this.clock + TUNING.input.hold }; return; }
      this.shooter.point(e, flow.shooterCommands);
      if (this.echoes(e.device)) this.proving = { device: e.device, at: this.echo.get(e.device)! };
      else this.shooter.hold(e.device, flow.shooterCommands);
    } else if (this.keeps(e.device) && !flow.waiting && !this.echoes(e.device)) this.keeper.dive(e, flow.view.keeper.x, flow.keeperCommands);
  }

  private onRelease(e: InputEvents['release']): void {
    if (this.proving?.device === e.device) { this.proving = null; return; }
    if (this.flow && this.shoots(e.device)) this.shooter.release(e, this.flow.shooterCommands);
  }
}
