import type { Settings } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import type { CameraDirector, FrameContext, GameSystem, PostParams, TimeDirectorApi } from '../engine/viewContracts';

/** What feedback may touch. The World creates one instance per session. */
export interface FeedbackDeps {
  bus: EventBus;
  time: TimeDirectorApi;
  camera: Pick<CameraDirector, 'shake' | 'punch'>;
  /** Live grading parameters. Feedback owns radialBlur, chroma and flash; the World owns the rest. */
  post: PostParams;
  getSettings(): Settings;
}

/** Placeholder feedback (agent 13 replaces this file): hit-stop, shake and post kicks from gameplay events. */
class BasicFeedback implements GameSystem {
  private readonly undo: (() => void)[];
  private blur = 0;
  private flash = 0;

  constructor(private readonly d: FeedbackDeps) {
    const { bus, time, camera } = d;
    this.undo = [
      bus.on('kick:strike', (e) => {
        const p = e.solution.power01;
        time.hitStop(40 + 30 * p);
        camera.shake(0.18 + 0.3 * p);
        camera.punch(e.solution.timing === 'perfect' ? 2.2 : 0.9);
        this.blur = 0.05 * p;
      }),
      bus.on('ball:post', () => { time.hitStop(90); camera.shake(0.6); }),
      bus.on('keeper:touch', () => { time.hitStop(90); time.slowmo(0.35, 0.22); camera.shake(0.35); }),
      bus.on('kick:outcome', (o) => { if (o.scored) { camera.shake(0.3); this.flash = d.getSettings().reducedMotion ? 0 : 0.06; } }),
    ];
  }

  update(frame: FrameContext): void {
    const k = Math.exp(-frame.realDt / 0.1);
    this.blur *= k;
    this.flash *= k;
    this.d.post.radialBlur = this.blur;
    this.d.post.chroma = this.blur * 0.06;
    this.d.post.flash = this.flash;
  }

  dispose(): void { for (const u of this.undo) u(); }
}

/** Create the feedback director. */
export function createFeedback(deps: FeedbackDeps): GameSystem { return new BasicFeedback(deps); }
