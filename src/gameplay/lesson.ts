import type { Vec2 } from '../core/contracts';
import { BALL, GOAL } from '../core/constants';
import { clamp } from './math';
import { TUNING } from './tuning';

/** Why a dive ended as it did, said in one line. */
export type Lesson = 'still' | 'side' | 'late' | 'early' | 'height' | 'spot' | 'beaten' | 'lucky' | 'perfect';

/** A dive against its ball. Times in seconds of the simulation. */
export interface DiveRecord {
  /** Where the player asked to go, or null when he never did. */
  target: Vec2 | null;
  /** When he asked, and how long the body needs from there to the full stretch. */
  askedAt: number;
  needs: number;
  /** Where and when the ball crosses the line of the hands. */
  ball: Vec2;
  arrives: number;
  saved: boolean;
}

const third = (x: number): number => (Math.abs(x) < GOAL.halfWidth / 3 ? 0 : Math.sign(x));

/** The first thing that went wrong, in the order in which a goalkeeper decides: side, moment, spot. */
function flaw(d: DiveRecord): Lesson | null {
  const L = TUNING.assist.lesson, R = TUNING.assist.read;
  if (!d.target) return 'still';
  // A ball that goes wide is met at the frame: there is nothing to reach for outside.
  const x = clamp(d.ball.x, -GOAL.halfWidth, GOAL.halfWidth), y = clamp(d.ball.y, BALL.radius, GOAL.height);
  const dx = Math.abs(d.target.x - x), dy = Math.abs(d.target.y - y) * R.height;
  if (dx > GOAL.halfWidth / 3 && third(d.target.x) !== third(x)) return 'side';
  const late = d.askedAt + d.needs - d.arrives;
  if (late > L.late) return 'late';
  if (late < -L.early) return 'early';
  if (Math.hypot(dx, dy) > R.near + (R.far - R.near) * L.miss) return dy > dx ? 'height' : 'spot';
  return null;
}

/** What a kick against a person in goal teaches. */
export function lessonOf(d: DiveRecord): Lesson {
  const why = flaw(d);
  if (d.saved) return why ? 'lucky' : 'perfect';
  return why ?? 'beaten';
}
