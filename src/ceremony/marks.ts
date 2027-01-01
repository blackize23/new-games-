/** Where everything of the ceremony stands, metres. Goal line z = 0, the pitch grows towards +Z; yaw 0 faces +Z. The stands of the winners are behind the goal. */
import type { Vec3 } from '../core/contracts';

/** The plinth of the cup, and later the captain with it over his head. */
export const PLINTH: Readonly<Vec3> = { x: 0, y: 0, z: 7.5 };
/** Where the team-mates catch the one who decided it. */
export const HUG: Readonly<Vec3> = { x: -4.2, y: 0, z: 12.5 };
/** Points of the cast that cameras and lights may follow. */
export type CeremonyPoint = 'hero' | 'hug' | 'captain' | 'team' | 'cup';
