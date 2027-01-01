import type { Vec3 } from '../core/contracts';

/** State of a virtual camera. Yaw 0 looks at the goal (-Z), PI looks at the far end; positive pitch looks up. Radians. */
export interface Frame {
  pos: Vec3;
  yaw: number;
  pitch: number;
  roll: number;
  /** Vertical field of view, degrees. */
  fov: number;
  /** Distance that is sharp, metres. */
  focus: number;
  /** Blur of everything else, 0..1, and how many metres away from `focus` it is complete. */
  blur: number;
  range: number;
  /** Hand-held movement of the shot, 0 = on a head, 1 = on a shoulder. */
  hand: number;
  /** Nothing nearer than this is drawn, metres. Beyond `NEAR` the lens films through what stands in front of it. */
  near: number;
  /**
   * Forced perspective: how much larger than life the shooter and the ball on the spot are drawn, 1 = as they are. The ball
   * is back to its own size on the goal line.
   */
  stature: number;
}

/** Near plane of a lens in free air, metres. */
export const NEAR = 0.08;

/** Region of the picture in NDC that the interface leaves free. */
export interface Window { left: number; right: number; bottom: number; top: number }

/** An upright body: position on the ground, vertical extent and half width, metres. */
export interface Figure { x: number; z: number; low: number; high: number; half: number }

const DEG = Math.PI / 180;

/** A frame with neutral values. */
export const createLensFrame = (): Frame => ({ pos: { x: 0, y: 2, z: 20 }, yaw: 0, pitch: 0, roll: 0, fov: 40, focus: 10, blur: 0, range: 10, hand: 0, near: NEAR, stature: 1 });

/** Copy a frame without allocating. */
export function copyLensFrame(from: Frame, to: Frame): void {
  to.pos.x = from.pos.x; to.pos.y = from.pos.y; to.pos.z = from.pos.z;
  to.yaw = from.yaw; to.pitch = from.pitch; to.roll = from.roll; to.fov = from.fov;
  to.focus = from.focus; to.blur = from.blur; to.range = from.range; to.hand = from.hand; to.near = from.near; to.stature = from.stature;
}

/** Tangent of half the vertical field of view. */
export const tangent = (fov: number): number => Math.tan((fov / 2) * DEG);
/** Vertical field of view in degrees from the tangent of its half. */
export const fovOf = (t: number): number => (2 * Math.atan(t)) / DEG;

/** Place the lens in free air. */
export function place(f: Frame, x: number, y: number, z: number): void { f.pos.x = x; f.pos.y = y; f.pos.z = z; f.near = NEAR; f.stature = 1; }

/** Look at a point and focus on it. */
export function lookAt(f: Frame, x: number, y: number, z: number): void {
  const dx = x - f.pos.x, dy = y - f.pos.y, dz = z - f.pos.z;
  const ground = Math.sqrt(dx * dx + dz * dz);
  f.yaw = Math.atan2(-dx, -dz);
  f.pitch = Math.atan2(dy, ground);
  f.focus = Math.sqrt(ground * ground + dy * dy);
}

/** Look so that a point lands at (`u`, `v`) of the picture with the current field of view. */
export function lookBeside(f: Frame, x: number, y: number, z: number, u: number, v: number, aspect: number): void {
  lookAt(f, x, y, z);
  const t = tangent(f.fov);
  f.yaw += Math.atan(u * t * aspect);
  f.pitch -= Math.atan(v * t);
}

/**
 * Frame a body inside a window of the picture from where the lens stands: picks the angle of view (between `min` and
 * `max` degrees) and the direction. When the window is too narrow for the body, height gives way before width.
 */
export function frameFigure(f: Frame, b: Figure, w: Window, aspect: number, min: number, max: number): void {
  const dx = b.x - f.pos.x, dz = b.z - f.pos.z;
  const d = Math.max(0.3, Math.sqrt(dx * dx + dz * dz));
  const low = Math.atan2(b.low - f.pos.y, d), high = Math.atan2(b.high - f.pos.y, d);
  const cu = (w.left + w.right) / 2, cv = (w.bottom + w.top) / 2;
  const wide = (2 * b.half) / d / ((w.right - w.left) * aspect);
  const lo = tangent(min), hi = tangent(max);
  let pitch = (low + high) / 2;
  let t = lo;
  for (let i = 0; i < 4; i++) {
    t = Math.min(hi, Math.max(lo, wide, (Math.tan(high - pitch) - Math.tan(low - pitch)) / (w.top - w.bottom)));
    pitch = (low + high) / 2 - Math.atan(cv * t);
  }
  f.fov = fovOf(t);
  f.pitch = pitch;
  f.yaw = Math.atan2(-dx, -dz) + Math.atan(cu * t * aspect);
  f.focus = d;
}

/** Things that must be in the picture together: `count` points as x, y, z and the radius of what is around them. */
export interface Cloud { readonly at: Float64Array; count: number }
/** Room for `n` points. */
export const createCloud = (n: number): Cloud => ({ at: new Float64Array(n * 4), count: 0 });
/** Add a point to a cloud. */
export function addPoint(c: Cloud, x: number, y: number, z: number, radius: number): void {
  const o = c.count * 4;
  if (o >= c.at.length) return;
  c.at[o] = x; c.at[o + 1] = y; c.at[o + 2] = z; c.at[o + 3] = radius;
  c.count++;
}

/**
 * Turn and zoom so that a whole cloud fits a window of the picture from where the lens stands. Points behind the lens do
 * not count. When it cannot fit with `max` degrees it is at least centred.
 */
export function embrace(f: Frame, c: Cloud, w: Window, aspect: number, min: number, max: number): void {
  const { at } = c;
  const cu = (w.left + w.right) / 2, cv = (w.bottom + w.top) / 2;
  const lo = tangent(min), hi = tangent(max);
  let t = lo;
  let x = 0, y = 0, z = 0;
  for (let n = 0; n < c.count; n++) { x += at[n * 4]! / c.count; y += at[n * 4 + 1]! / c.count; z += at[n * 4 + 2]! / c.count; }
  lookAt(f, x, y, z);
  for (let step = 0; step < 6; step++) {
    const cy = Math.cos(f.yaw), sy = Math.sin(f.yaw), cp = Math.cos(f.pitch), sp = Math.sin(f.pitch);
    let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
    for (let n = 0; n < c.count; n++) {
      const dx = at[n * 4]! - f.pos.x, dy = at[n * 4 + 1]! - f.pos.y, dz = at[n * 4 + 2]! - f.pos.z, r = at[n * 4 + 3]!;
      const ahead = -dx * sy - dz * cy;
      const depth = ahead * cp + dy * sp;
      if (depth < 0.4) continue;
      const u = (dx * cy - dz * sy) / depth, v = (dy * cp - ahead * sp) / depth, pad = r / depth;
      left = Math.min(left, u - pad); right = Math.max(right, u + pad); bottom = Math.min(bottom, v - pad); top = Math.max(top, v + pad);
    }
    if (left > right) return;
    t = Math.min(hi, Math.max(lo, (right - left) / ((w.right - w.left) * aspect), (top - bottom) / (w.top - w.bottom)));
    f.yaw -= Math.atan((left + right) / 2 - cu * t * aspect);
    f.pitch += Math.atan((bottom + top) / 2 - cv * t);
  }
  f.fov = fovOf(t);
}
