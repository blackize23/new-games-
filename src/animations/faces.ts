import type { ClipName, FaceExpression } from '../core/contracts';
import { ease } from './pose';

/** From this clip time on the face shows an expression this strongly. */
type Cue = readonly [from: number, face: FaceExpression, weight: number];

/** Seconds in which one expression leaves the face, and in which the next one arrives. */
const CHANGE = 0.09;

/** Faces of the ceremony of the champions that replace the ones of a clip shared with the matches. */
export type CeremonyFace = 'roar';

/**
 * What a face says along a clip, first cue at 0. A goal is joy: raised brows and an open mouth. Teeth only show while a fist
 * is torn down, and the finger on the lips goes with wide eyes and a mouth that really says `shh`, never with a scowl.
 */
const FACES: Partial<Record<ClipName | CeremonyFace, readonly Cue[]>> = {
  // The ceremony: nobody tears anything down any more, he only laughs and shouts.
  roar: [[0, 'joy', 0.9], [0.46, 'joy', 1], [1.5, 'joy', 0.8], [2.1, 'joy', 1]],
  celebrate_kneeslide: [[0, 'joy', 1], [2.24, 'effort', 0.6], [2.6, 'joy', 1]],
  celebrate_fistpump: [[0, 'joy', 1], [1.07, 'effort', 0.6], [1.58, 'joy', 1]],
  celebrate_shush: [[0, 'joy', 0.85], [0.8, 'shock', 0.42], [2.05, 'joy', 0.9]],
  trophy_lift: [[0, 'smile', 0.9], [1.3, 'joy', 1]],
  // He smiles at the gold, strains for an instant in the dark, and roars when it is up.
  cup_take: [[0, 'smile', 1], [0.9, 'joy', 0.95], [1.66, 'joy', 0.5], [1.95, 'joy', 1]],
  cup_share: [[0, 'joy', 1]],
  party_burst: [[0, 'smile', 0.8], [0.46, 'joy', 1]],
  party_sway: [[0, 'joy', 0.85]], party_sway_L: [[0, 'joy', 1]], party_clap: [[0, 'joy', 0.8]],
  party_walk: [[0, 'smile', 1]],
  // A miss: he cannot believe it, he blames himself, and only then it hurts. The scowl lasts as long as the kick at the turf or the slap on it.
  react_headhands: [[0, 'shock', 0.55], [0.34, 'frustrated', 1], [1.9, 'sad', 0.9]],
  react_kneel: [[0, 'frustrated', 0.9], [1.1, 'sad', 1]],
  react_kickground: [[0, 'frustrated', 1], [0.42, 'angry', 0.9], [0.95, 'frustrated', 1]],
  gk_frustrated: [[0, 'frustrated', 0.9], [0.5, 'angry', 0.9], [1.25, 'frustrated', 1], [2.3, 'sad', 0.8]],
  // Both fists torn down; the one of the leap with the ball under the arm; the fall on his knees with the save that wins it.
  gk_celebrate: [[0, 'joy', 1], [0.98, 'effort', 0.7], [1.62, 'joy', 1], [3.9, 'effort', 0.7], [4.34, 'joy', 1], [8.2, 'effort', 0.7], [8.9, 'joy', 1]],
};

/** Expressions that grow out of each other without clearing the face in between: the actor cross-fades them. */
const KIN: Partial<Record<FaceExpression, number>> = { smile: 1, joy: 1, frustrated: 2, angry: 2, sad: 2 };
const kin = (a: FaceExpression, b: FaceExpression): boolean => a === b || (KIN[a] !== undefined && KIN[a] === KIN[b]);

/** Face of a clip at `time`: writes the expression and its strength; `fallback` is the face of a clip without cues. */
export function faceAt(clip: ClipName | CeremonyFace, time: number, fallback: FaceExpression, out: { face: FaceExpression; faceWeight: number }): void {
  const cues = FACES[clip];
  out.face = fallback;
  out.faceWeight = 1;
  if (!cues) return;
  let i = 0;
  while (i + 1 < cues.length && time >= cues[i + 1]![0]) i++;
  const [from, face, weight] = cues[i]!, before = cues[i - 1], after = cues[i + 1];
  out.face = face;
  out.faceWeight = weight;
  // A smile only grows; another expression first clears the face.
  if (before) out.faceWeight = kin(before[1], face) ? before[2] + (weight - before[2]) * ease(from, from + CHANGE * 2, time) : weight * ease(from, from + CHANGE, time);
  if (after && !kin(after[1], face)) out.faceWeight *= 1 - ease(after[0] - CHANGE, after[0], time);
}
