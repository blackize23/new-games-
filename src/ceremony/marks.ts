/** Where everything of the ceremony stands, metres. Goal line z = 0, the pitch grows towards +Z; yaw 0 faces +Z. The stands of the winners are behind the goal. */
import type { Vec3 } from '../core/contracts';

/** The plinth of the cup, and later the captain with it over his head (from the scene `lift` on). Everybody faces +Z there. */
export const PLINTH: Readonly<Vec3> = { x: 0, y: 0, z: 7.5 };
/** Where the team-mates catch the one who decided it. He stands in the middle, facing his own stand, and they close a ring of 0.66 m around him... */
export const HUG: Readonly<Vec3> = { x: -4.2, y: 0, z: 12.5 };
/** ...that stays open on the side he faces (yaw, the same in the scenes `stand`, `roar` and `mates`): 120 degrees from which a lens sees his face. */
export const HUG_OPEN = Math.PI - 0.68;
/** From the scene `cup` on, for as long as anybody looks, the team stands this far behind the plinth, shoulder to shoulder along X and facing +Z. */
export const LINE_BACK = 1.7;
/** Points of the cast that cameras and lights may follow: two chests, the middle of the embrace, the middle of the team, and the cup where hands hold it. */
export type CeremonyPoint = 'hero' | 'hug' | 'captain' | 'team' | 'cup';
