/** Regulation dimensions in metres. Ball is slightly oversized for arcade legibility. */
export const GOAL = { width: 7.32, height: 2.44, halfWidth: 3.66, depthTop: 0.95, depthBottom: 2.15, postRadius: 0.06 } as const;
export const BALL = { radius: 0.13, mass: 0.43 } as const;
export const SPOT = { x: 0, y: 0, z: 11 } as const;
export const PITCH = { boxHalfWidth: 20.16, boxDepth: 16.5, sixHalfWidth: 9.16, sixDepth: 5.5, arcRadius: 9.15, halfWidth: 34, length: 105 } as const;
/** Panel, print and accent colours of the ball that comes with the game, as written in a ball skin. */
export const STANDARD_BALL = '#F4F6F3,#14191E,#BEFF00';
/** Brand palette — single source of truth. */
export const BRAND = { carbon: '#090B0D', lime: '#BEFF00', white: '#FFFFFF', turf: '#2FA84F', steel: '#8A949E', graphite: '#1B2025', danger: '#FF3B4E' } as const;
/** Fixed simulation step. */
export const SIM_DT = 1 / 120;
