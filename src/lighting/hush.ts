import type { KickOutcome, KickSnapshot, MatchSetup, MatchStage, Side } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import { hushUniform } from '../shaders/hush';
import { sceneLook } from '../shaders/look';

/** All the timing of the value hierarchy, in real seconds. */
export const HUSH_TIME = {
  /** From the show to silence when a kick is about to be taken. */
  fall: 0.7,
  /** From silence back to the show once there is an outcome. */
  lift: 0.42,
  /** Moment of the loudest light after the outcome, and pace at which a roar dies when another one interrupts it. */
  peak: 0.44, ebb: 0.45,
} as const;

/** Strength of the roar, 0..1. A miss only breathes out; a replay is a memory of the first time. */
export const ROAR = { goal: 1, save: 0.5, miss: 0.12, final: 0.9, replay: 0.45 } as const;

/** Stages in which the ground waits for the ball. */
const WAITING: ReadonlySet<MatchStage> = new Set(['ready', 'live']);

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** What the driver needs of a frame. */
export interface HushFrame { realDt: number; snapshot: KickSnapshot | null }

/**
 * Decides, for the whole ground, when the background steps back and when it is let go. Venue, crowd and lights read the
 * same number: 1 while a kick is prepared or in flight, 0 during the show, down to -1 at the peak of a goal.
 */
export class Hush {
  private stage: MatchStage | null = null;
  private setup: MatchSetup | null = null;
  private shooter: Side = 'home';
  /** The live kick already has an outcome. */
  private settled = false;
  /** Outcome shown by the replay, to roar once when it arrives. */
  private recalled = false;
  /** The camera has just cut: nobody can see a jump. */
  private cut = false;
  /** Way to silence, 0..1 and linear. */
  private progress = 0;
  private roar = 0;
  private force = 0;
  private age = 0;
  private readonly undo: (() => void)[];

  constructor(bus: EventBus) {
    this.undo = [
      bus.on('match:start', (setup) => { this.setup = setup; }),
      bus.on('match:kickSetup', (k) => { this.shooter = k.shooter; }),
      bus.on('match:stage', (e) => this.enter(e.stage)),
      bus.on('kick:outcome', (o) => this.settle(o)),
    ];
  }

  /** -1..1, see the class. */
  get level(): number { return smooth(this.progress) - this.roar; }

  /** Move with the frame and publish the level to every material. */
  update(frame: HushFrame): void {
    const { realDt: dt, snapshot } = frame;
    const quiet = this.wanted(snapshot);
    if (this.cut && snapshot) { this.progress = quiet ? 1 : 0; this.cut = false; }
    this.progress = Math.min(1, Math.max(0, this.progress + (quiet ? dt / HUSH_TIME.fall : -dt / HUSH_TIME.lift)));
    if (this.stage === 'replay' && snapshot?.outcome && !this.recalled) {
      this.recalled = true;
      this.shout(snapshot.outcome.scored ? ROAR.replay : ROAR.replay * ROAR.save);
    }
    this.age += dt;
    const t = this.age / HUSH_TIME.peak, swell = t * Math.exp(1 - t);
    this.roar = Math.max(this.force * swell * swell, this.roar * Math.exp(-dt / HUSH_TIME.ebb));
    hushUniform.value = this.level;
  }

  /** Leave the bus and let the ground breathe. */
  dispose(): void {
    for (const u of this.undo) u();
    hushUniform.value = 0;
  }

  /** Is everybody waiting for this ball? A venue built in the middle of a kick has not heard the stage: the picture tells. */
  private wanted(snapshot: KickSnapshot | null): boolean {
    if (!snapshot || snapshot.outcome) return false;
    return this.stage === 'replay' || ((this.stage === null || WAITING.has(this.stage)) && !this.settled);
  }

  private enter(stage: MatchStage): void {
    this.stage = stage;
    if (stage === 'walkup' || stage === 'ready') this.settled = false;
    if (stage === 'replay') { this.recalled = false; this.cut = true; }
    if (stage === 'final') this.shout(ROAR.final);
  }

  private settle(o: KickOutcome): void {
    this.settled = true;
    // A ground born in the middle of a match is told how the kick ended before any stage: it knows, but does not shout again.
    if (this.stage !== null) this.shout(o.scored ? ROAR.goal : o.kind === 'save' ? ROAR.save : ROAR.miss);
    if (!this.setup) return;
    // Light of the winner's main colour: as bright as white, so a dark shirt does not switch the towers off.
    const side: Side = o.scored === (this.shooter === 'home') ? 'home' : 'away';
    const a = sceneLook.accent.set(this.setup[side].colors.primary);
    a.multiplyScalar(1 / Math.max(a.r, a.g, a.b, 0.05));
  }

  private shout(force: number): void { this.force = force; this.age = 0; }
}
