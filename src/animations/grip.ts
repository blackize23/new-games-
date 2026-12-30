import type { Vec3 } from '../core/contracts';
import { BALL } from '../core/constants';

/** From the wrist to the middle of the palm along the fingers, and from there to the face of the glove, as `FootballerActor` lays them on a ball. */
const PALM = 0.098, PADDING = 0.036;

/**
 * World centre of a ball lying in a glove, from the world matrix (column-major) of the hand bone: fingers along its Y, palm
 * facing +X on the left hand and -X on the right one. Works for footballers of any size.
 */
export function ballInGlove(matrix: ArrayLike<number>, side: 'L' | 'R', out: Vec3): Vec3 {
  const size = Math.hypot(matrix[0]!, matrix[1]!, matrix[2]!);
  const palm = ((side === 'L' ? 1 : -1) * (BALL.radius + PADDING * size)) / size;
  out.x = matrix[12]! + matrix[4]! * PALM + matrix[0]! * palm;
  out.y = matrix[13]! + matrix[5]! * PALM + matrix[1]! * palm;
  out.z = matrix[14]! + matrix[6]! * PALM + matrix[2]! * palm;
  return out;
}
