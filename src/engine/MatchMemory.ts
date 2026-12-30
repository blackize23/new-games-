import type { GameEvents } from '../core/contracts';
import { EventBus } from '../core/EventBus';

/** Events that describe where a match is, in the order in which a view has to hear them. */
const STORY = ['match:start', 'match:kickSetup', 'match:score', 'pressure:change', 'kick:outcome', 'match:stage'] as const;
type StoryEvent = (typeof STORY)[number];

/**
 * The bus as one replaceable view hears it. It passes everything through; besides, `tell` speaks to this view alone, so
 * it can be told what happened before it was born without the rest of the game hearing it twice.
 *
 * ```ts
 * const ear = new ViewBus(bus);
 * const crowd = createCrowd(seats, quality, ear); // hears `bus` as always
 * memory.tell(ear);                               // and only the crowd learns the present state
 * ```
 */
export class ViewBus extends EventBus {
  constructor(private readonly bus: EventBus) { super(); }

  override on<K extends keyof GameEvents>(type: K, handler: (payload: GameEvents[K]) => void): () => void {
    const here = super.on(type, handler);
    const there = this.bus.on(type, handler);
    return () => { here(); there(); };
  }

  /** What a view says is for everybody. */
  override emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]): void { this.bus.emit(type, payload); }

  /** Say something to this view only. */
  tell<K extends keyof GameEvents>(type: K, payload: GameEvents[K]): void { super.emit(type, payload); }
}

/**
 * Remembers where the running match or training is. State that travels in events is lost on whoever is born late (another
 * quality, another ground) or was sent away (settings opened from a pause): this is the one place that can repeat it.
 *
 * ```ts
 * const memory = new MatchMemory(bus);
 * memory.forget();      // a new flow is bound, or none
 * memory.tell(viewBus); // match, kick, score, pressure, outcome and stage as they are now
 * ```
 */
export class MatchMemory {
  private readonly last = new Map<StoryEvent, GameEvents[StoryEvent]>();
  private readonly undo: (() => void)[];

  constructor(bus: EventBus) {
    this.undo = STORY.map((type) => bus.on(type, (payload) => {
      // A new kick has no outcome yet.
      if (type === 'match:kickSetup') this.last.delete('kick:outcome');
      this.last.set(type, payload);
    }));
  }

  /** True once the flow has announced a stage. */
  get running(): boolean { return this.last.has('match:stage'); }

  /** The flow is over, or a new one is about to speak. */
  forget(): void { this.last.clear(); }

  /** Repeat the present state to one view. Says nothing while nothing is running. */
  tell(ear: ViewBus): void {
    if (!this.running) return;
    for (const type of STORY) {
      const payload = this.last.get(type);
      if (payload !== undefined) ear.tell(type, payload);
    }
  }

  dispose(): void { for (const u of this.undo) u(); this.forget(); }
}
