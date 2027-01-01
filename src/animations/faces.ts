import type { ClipName, FaceExpression } from '../core/contracts';
import { ease } from './pose';

/** From this clip time on the face shows an expression this strongly. */
type Cue = readonly [from: number, face: FaceExpression, weight: number];

/** Seconds in which one expression leaves the face, and in which the next one arrives. */
const CHANGE = 0.09;

/**
 * What a face says along a clip, first cue at 0. A goal is joy: raised brows and an open mouth. Teeth only show while a fist
 * is torn down, and the finger on the lips goes with wide eyes and a mouth that really says `shh`, never with a scowl.
 */
const FACES: Partial<Record<ClipName, readonly Cue[]>> = {
  celebrate_kneeslide: [[0, 'joy', 1], [2.24, 'effort', 0.6], [2.6, 'joy', 1]],
  celebrate_fistpump: [[0, 'joy', 1], [1.07, 'effort', 0.6], [1.58, 'joy', 1]],
  celebrate_shush: [[0, 'joy', 0.85], [0.8, 'shock', 0.42], [2.05, 'joy', 0.9]],
  trophy_lift: [[0, 'joy', 0.55], [1.3, 'joy', 1]],
  // He dives into the gold, strains for an instant, and roars when it is up; a kiss with the face at rest; the breath before the drop.
  cup_take: [[0, 'joy', 0.55], [1.2, 'joy', 0.8], [1.74, 'effort', 0.75], [2.11, 'joy', 1]],
  cup_share: [[0, 'joy', 1], [0.7, 'joy', 0.3], [1.95, 'joy', 1], [3.5, 'effort', 0.7], [3.79, 'joy', 1]],
  party_burst: [[0, 'joy', 0.35], [0.46, 'joy', 1]],
  party_sway: [[0, 'joy', 0.85]], party_sway_L: [[0, 'joy', 1]], party_clap: [[0, 'joy', 0.8]],
  party_walk: [[0, 'joy', 0.5]],
  // Buried in their arms he lets go; then he shouts it out.
  hug_hero: [[0, 'joy', 1], [1.3, 'joy', 0.45], [2.5, 'joy', 1]],
  // Both fists torn down; the one of the leap with the ball under the arm; the fall on his knees with the save that wins it.
  gk_celebrate: [[0, 'joy', 1], [0.98, 'effort', 0.7], [1.62, 'joy', 1], [3.9, 'effort', 0.7], [4.34, 'joy', 1], [8.2, 'effort', 0.7], [8.9, 'joy', 1]],
};

/** Face of a clip at `time`: writes the expression and its strength; `fallback` is the face of a clip without cues. */
export function faceAt(clip: ClipName, time: number, fallback: FaceExpression, out: { face: FaceExpression; faceWeight: number }): void {
  const cues = FACES[clip];
  out.face = fallback;
  out.faceWeight = 1;
  if (!cues) return;
  let i = 0;
  while (i + 1 < cues.length && time >= cues[i + 1]![0]) i++;
  const [from, face, weight] = cues[i]!, before = cues[i - 1], after = cues[i + 1];
  out.face = face;
  out.faceWeight = weight;
  // The same smile only grows; another expression first clears the face.
  if (before) out.faceWeight = before[1] === face ? before[2] + (weight - before[2]) * ease(from, from + CHANGE * 2, time) : weight * ease(from, from + CHANGE, time);
  if (after && after[1] !== face) out.faceWeight *= 1 - ease(after[0] - CHANGE, after[0], time);
}
