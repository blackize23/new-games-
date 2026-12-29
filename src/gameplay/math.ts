import type { Vec2, Vec3 } from '../core/contracts';

/** Clamp v into [lo, hi]. */
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
/** Clamp v into [0, 1]. */
export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Linear interpolation. */
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Position of v between a and b, clamped to 0..1. */
export const invLerp = (a: number, b: number, v: number): number => clamp01((v - a) / (b - a));
/** Hermite step between two edges. */
export const smoothstep = (a: number, b: number, v: number): number => { const t = invLerp(a, b, v); return t * t * (3 - 2 * t); };
/** Frame-rate independent low-pass factor for time constant tau. */
export const damp = (dt: number, tau: number): number => 1 - Math.exp(-dt / tau);
/** Copy b into a. */
export const set2 = (a: Vec2, b: Vec2): void => { a.x = b.x; a.y = b.y; };
/** Copy b into a. */
export const set3 = (a: Vec3, b: Vec3): void => { a.x = b.x; a.y = b.y; a.z = b.z; };
/** Write components. */
export const put3 = (a: Vec3, x: number, y: number, z: number): void => { a.x = x; a.y = y; a.z = z; };
/** Length of a vector. */
export const len3 = (v: Vec3): number => Math.hypot(v.x, v.y, v.z);
