import type { EventBus } from '../core/EventBus';
import { CURTAIN, ENTRY, sceneAt, SCENES, SONG } from './score';

/** A gap with the music larger than this is closed at once (a picture that froze); a smaller one, little by little. Seconds. */
const LOST = 0.25;
/** Share of a small gap closed per second. */
const CHASE = 4;
/** A second request to leave counts from here on, so that a double tap is one, until the first one is forgotten. Seconds. */
const AGAIN = 0.3, FORGOTTEN = 3;

/**
 * Where the ceremony of the champions is, in seconds of its song. It walks with the frames and follows the music that is being heard, so a
 * slow machine drops pictures but never falls behind the drums. Without sound it walks alone.
 *
 * ```ts
 * clock.start(untilTheBallHits);   // the replay begins: its key moment falls on the first hit
 * clock.raise();                   // the replay is over...
 * clock.open();                    // ...and pictures are announced from here on
 * const dt = clock.advance(frame, heard);
 * ```
 */
export class CeremonyClock {
  private at: number | null = null;
  private shown = -1;
  private raised = false;
  private asked = -Infinity;
  /** Own seconds, for the requests to leave. */
  private own = 0;

  constructor(private readonly bus: EventBus) {}

  /** Second of the song, null before the ceremony. Negative while the music waits for the replay. */
  get time(): number | null { return this.at; }
  /** The last picture is over. */
  get over(): boolean { return this.at !== null && this.at >= CURTAIN; }
  /** Seconds of ceremony left. */
  get left(): number { return Math.max(0, CURTAIN - (this.at ?? 0)); }

  /** The slow motion begins, `untilHit` seconds before its key moment. */
  start(untilHit: number): void { this.at = SONG.hit - untilHit; this.shown = -1; this.raised = false; this.asked = -Infinity; }

  /** The slow motion is over, or nobody wanted to see it. */
  raise(skipped = false): void {
    if (this.at === null || skipped) this.at = Math.max(this.at ?? 0, ENTRY);
    this.at = Math.max(this.at, SCENES[1].at);
  }

  /** Everybody is told of the picture of now, and of each one from here on. */
  open(): void { this.raised = true; this.announce(); }

  /** One frame. `heard` is the second of the song in the loudspeakers, null when there is none. Returns the seconds that the pictures have to move. */
  advance(dt: number, heard: number | null): number {
    if (this.at === null) return dt;
    this.own += dt;
    const gap = heard === null ? 0 : heard - this.at - dt;
    const step = gap > LOST ? dt + gap : Math.max(0, dt + gap * Math.min(1, dt * CHASE));
    this.at += step;
    if (this.raised) this.announce();
    return step;
  }

  /** Somebody wants to leave. True when it is the second time. */
  ask(): boolean {
    const since = this.own - this.asked;
    if (since >= AGAIN && since < FORGOTTEN) return true;
    if (since >= AGAIN) { this.asked = this.own; this.bus.emit('ceremony:leaving', {}); }
    return false;
  }

  private announce(): void {
    const at = this.at!, i = sceneAt(at);
    if (i === this.shown || at >= CURTAIN) return;
    this.shown = i;
    this.bus.emit('ceremony:scene', { scene: SCENES[i]!.name, at, duration: (SCENES[i + 1]?.at ?? CURTAIN) - at });
  }
}
