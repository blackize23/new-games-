/** Small, fast, seedable generator (mulberry32). The simulation never touches Math.random. */
export class Rng {
  private s: number;

  constructor(seed: number) { this.s = (seed ^ 0x9e3779b9) >>> 0; }

  /** Uniform in [0, 1). */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Uniform in [min, max). */
  range(min: number, max: number): number { return min + (max - min) * this.next(); }

  /** True with probability p. Always consumes exactly one draw. */
  chance(p: number): boolean { return this.next() < p; }

  /** Normal distribution truncated at ±limit sigmas. Always consumes exactly two draws. */
  gauss(sigma = 1, limit = 2.6): number {
    const u = Math.max(1e-9, this.next());
    const v = this.next();
    const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    return sigma * Math.max(-limit, Math.min(limit, z));
  }
}

const scramble = (v: number): number => {
  let h = v >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
};

/**
 * Mixes a base seed with a stream number into an independent seed. The base is scrambled before the stream enters:
 * combining them directly would make neighbouring seeds share the same streams in another order.
 */
export function mixSeed(seed: number, stream: number): number {
  return scramble((scramble(seed + 0x9e3779b9) + Math.imul(stream + 1, 0x9e3779b1)) >>> 0);
}
