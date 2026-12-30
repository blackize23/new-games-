/**
 * Closed-form flight with linear drag. Particles are never stepped: the CPU writes the start once and the vertex shader
 * evaluates the same formulas, so a paused, slowed or replayed picture is always exact.
 */

/** Height after `t` seconds. `drag` in 1/s, `gravity` in m/s², both above zero. */
export function heightAt(y0: number, vy: number, gravity: number, drag: number, t: number): number {
  const f = (1 - Math.exp(-drag * t)) / drag;
  return y0 + vy * f - (gravity * (t - f)) / drag;
}

/** Seconds until a particle meets the ground, 0 when it starts on it and does not rise. */
export function landingTime(y0: number, vy: number, gravity: number, drag: number, ground: number): number {
  if (y0 <= ground && vy <= 0) return 0;
  // The curve is concave: from any point past the landing, Newton walks back to it without overshooting.
  let t = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * gravity * Math.max(0, y0 - ground)))) / gravity + 0.05;
  for (let n = 0; n < 12 && heightAt(y0, vy, gravity, drag, t) > ground; n++) t *= 1.7;
  for (let n = 0; n < 7; n++) {
    const fall = Math.exp(-drag * t);
    const speed = vy * fall - (gravity * (1 - fall)) / drag;
    if (speed > -1e-4) break;
    t -= (heightAt(y0, vy, gravity, drag, t) - ground) / speed;
  }
  return Math.max(0, t);
}

/** Small repeatable generator (mulberry32). Reseeded per contact, so the replay throws exactly the same turf. */
export class Dice {
  private state = 1;

  seed(value: number): void { this.state = Math.imul(value | 0, 0x9e3779b1) ^ 0x5bd1e995; }

  /** 0..1 */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(a: number, b: number): number { return a + (b - a) * this.next(); }
  /** -a..a */
  spread(a: number): number { return (this.next() * 2 - 1) * a; }
}
