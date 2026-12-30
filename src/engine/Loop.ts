/** Longest step a frame may simulate; slower frames slow the game down instead of skipping it. */
export const MAX_FRAME_DT = 1 / 15;

/** Clock and scheduler, injectable for tests. */
export interface LoopHost {
  request(cb: (ms: number) => void): number;
  cancel(id: number): void;
  hidden(): boolean;
  onVisibility(cb: () => void): () => void;
}

/** requestAnimationFrame and page visibility. */
export function browserHost(): LoopHost {
  return {
    request: (cb) => requestAnimationFrame(cb),
    cancel: (id) => cancelAnimationFrame(id),
    hidden: () => document.hidden,
    onVisibility: (cb) => {
      document.addEventListener('visibilitychange', cb);
      return () => document.removeEventListener('visibilitychange', cb);
    },
  };
}

/** Construction options of the loop. */
export interface LoopOptions {
  /** One frame: `dt` is clamped real seconds, `rawDt` the untouched interval, `render` false for skipped pictures. */
  frame(dt: number, rawDt: number, render: boolean): void;
  /** The tab was hidden or shown. */
  visibility?(hidden: boolean): void;
  /** Manual clock: nothing moves until `advance`. */
  manual: boolean;
  host?: LoopHost;
}

/** Drives the game: display clock in normal play, explicit steps for captures and tests. */
export class Loop {
  private readonly host: LoopHost;
  private readonly unwatch: () => void;
  private id = 0;
  private last = -1;
  private wanted = false;
  private readonly tick = (ms: number): void => {
    this.id = this.host.request(this.tick);
    const raw = this.last < 0 ? 1 / 60 : Math.max(0, (ms - this.last) / 1000);
    this.last = ms;
    this.o.frame(Math.min(raw, MAX_FRAME_DT), raw, true);
  };

  constructor(private readonly o: LoopOptions) {
    this.host = o.host ?? browserHost();
    this.unwatch = this.host.onVisibility(() => {
      const hidden = this.host.hidden();
      this.o.visibility?.(hidden);
      this.sync();
    });
  }

  /** True when time only moves through `advance`. */
  get manual(): boolean { return this.o.manual; }

  /** Begin (or resume after `stop`). */
  start(): void { this.wanted = true; this.sync(); }

  /** Stop scheduling frames. */
  stop(): void { this.wanted = false; this.sync(); }

  /** Step a fixed amount of time and draw only the last frame (or nothing). */
  advance(seconds: number, fps = 60, draw = true): void {
    const steps = Math.max(1, Math.round(seconds * fps));
    const dt = seconds > 0 ? seconds / steps : 0;
    for (let i = 1; i <= steps; i++) this.o.frame(dt, dt, draw && i === steps);
  }

  /** Stop for good. */
  dispose(): void { this.stop(); this.unwatch(); }

  private sync(): void {
    const run = this.wanted && !this.o.manual && !this.host.hidden();
    if (run && this.id === 0) { this.last = -1; this.id = this.host.request(this.tick); }
    else if (!run && this.id !== 0) { this.host.cancel(this.id); this.id = 0; }
  }
}
