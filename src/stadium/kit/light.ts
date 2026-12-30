import type { Baked } from './Batch';
import { linear } from './Batch';

/** A practical lamp baked into the vertices: a point, or a line when `x2` is given. No shadows, short reach. */
export interface BakedLight {
  x: number; y: number; z: number;
  x2?: number; y2?: number; z2?: number;
  color: string;
  /** Radiance next to the lamp. */
  power: number;
  /** Distance at which it has faded to a fifth, m. */
  reach: number;
}

/** World-space box where the sky is partly hidden: roofs, tunnels, the space under an upper tier. */
export interface ShadeZone {
  min: readonly [number, number, number];
  max: readonly [number, number, number];
  /** Share of light that still arrives in the depth of the zone. */
  open: number;
  /** Metres over which it darkens from the edge. */
  soft: number;
}

/** Sum of every baked lamp and shade zone at a vertex. */
export function createBaker(lights: readonly BakedLight[], zones: readonly ShadeZone[]) {
  const colors = lights.map((l) => linear(l.color));
  return (x: number, y: number, z: number, nx: number, ny: number, nz: number, out: Baked): void => {
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i]!;
      let px = l.x, py = l.y, pz = l.z;
      if (l.x2 !== undefined && l.y2 !== undefined && l.z2 !== undefined) {
        const ex = l.x2 - px, ey = l.y2 - py, ez = l.z2 - pz;
        const t = Math.min(1, Math.max(0, ((x - px) * ex + (y - py) * ey + (z - pz) * ez) / (ex * ex + ey * ey + ez * ez)));
        px += ex * t; py += ey * t; pz += ez * t;
      }
      const dx = px - x, dy = py - y, dz = pz - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      const r2 = l.reach * l.reach;
      if (d2 > r2 * 9) continue;
      const d = Math.sqrt(d2) || 1e-3;
      // Wrapped cosine: stands are full of bounce light.
      const facing = Math.max(0, ((dx * nx + dy * ny + dz * nz) / d + 0.35) / 1.35);
      const edge = 1 - d2 / (r2 * 9);
      const k = (l.power * facing * edge * edge) / (1 + (4 * d2) / r2);
      const c = colors[i]!;
      out[0] += c[0] * k; out[1] += c[1] * k; out[2] += c[2] * k;
    }
    for (const s of zones) {
      const inside = Math.min(x - s.min[0], s.max[0] - x, y - s.min[1], s.max[1] - y, z - s.min[2], s.max[2] - z);
      if (inside <= 0) continue;
      const k = Math.min(1, inside / s.soft);
      out[3] *= 1 - (1 - s.open) * k * k * (3 - 2 * k);
    }
  };
}
