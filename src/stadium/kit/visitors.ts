import { FINISH, type Batch } from './Batch';
import type { SeatSink, StandPlace, TierSpec } from './stand';

/** Share of the seats for the visitors and width of the empty strip beside them, m. The crowd leaves the same strip empty. */
const VISITORS = { share: 0.065, gap: 1.6 } as const;
/** World z behind which a seat belongs to the far end. */
const FAR_END = 114;

/** The corner of the visitors: which side of the pitch, whether it is in the far end, and where the empty strip starts. */
export interface VisitorBlock {
  readonly side: -1 | 1;
  readonly end: boolean;
  /** Distance of the first empty seat from the middle: along x at the far end, along z on a long side, m. */
  readonly edge: number;
}

/**
 * Narrow the seats offered to visitors (sector 1) to one full-height corner block with an empty strip next to it, and hand
 * the others to everyone (sector 2). Returns where the block ends, or null when a ground offers no seats.
 */
export function settleVisitors(sink: SeatSink): VisitorBlock | null {
  const { data, sector } = sink;
  const offered: number[] = [];
  let lean = 0;
  sector.forEach((s, i) => { if (s === 1) { offered.push(i); lean += data[i * 4]!; } });
  const side = lean < 0 ? -1 : 1;
  const far = offered.filter((i) => data[i * 4 + 2]! > FAR_END), end = far.length > 0;
  const along = (i: number): number => (end ? side * data[i * 4]! : data[i * 4 + 2]!);
  const stand = (end ? far : offered.filter((i) => side * data[i * 4]! > 0)).sort((a, b) => along(b) - along(a));
  const first = stand[Math.round(sector.length * VISITORS.share)];
  if (first === undefined) return null;
  const edge = along(first);
  for (const i of offered) sector[i] = 2;
  for (const i of stand) { if (along(i) <= edge - VISITORS.gap) break; sector[i] = 1; }
  return { side, end, edge };
}

/** Tarpaulin over the empty strip, with a fence up the rake on both sides of it. */
export function visitorFence(solid: Batch, fence: Batch, place: StandPlace, tier: TierSpec, block: VisitorBlock, cloth: string, rail: string): void {
  const cos = Math.cos(place.yaw), sin = Math.sin(place.yaw);
  const local = (along: number): number => (block.end ? (block.side * along - place.x) * cos : -(along - place.z) * sin);
  const p = local(block.edge - VISITORS.gap - 0.2), q = local(block.edge + 0.25);
  const from = Math.max(tier.from, Math.min(p, q)), to = Math.min(tier.to, Math.max(p, q));
  const d0 = tier.depth, d1 = d0 + tier.rows * tier.tread, y0 = tier.y, y1 = y0 + tier.rows * tier.rise;
  for (const b of [solid, fence]) b.at(place.x, 0, place.z, place.yaw);
  solid.paint(cloth, FINISH.paint);
  solid.quad([from, y0 + 0.5, -d0], [to, y0 + 0.5, -d0], [to, y1 + 0.5, -d1], [from, y1 + 0.5, -d1], undefined, 1, Math.ceil(tier.rows / 2));
  solid.quad([from, y0, -d0], [to, y0, -d0], [to, y0 + 0.5, -d0], [from, y0 + 0.5, -d0]);
  for (const x of [from, to]) {
    solid.paint(rail, FINISH.metal);
    solid.tube([x, y0 + 1.5, -d0], [x, y1 + 1.5, -d1], 0.035, 0.035, 5);
    for (let r = 0; r <= tier.rows; r += 3) {
      const t = r / tier.rows, y = y0 + (y1 - y0) * t, z = -(d0 + (d1 - d0) * t);
      solid.tube([x, y, z], [x, y + 1.5, z], 0.03, 0.03, 4);
    }
    fence.paint('#aeb6bd', 0.3);
    fence.quad([x, y0, -d0], [x, y1, -d1], [x, y1 + 1.5, -d1], [x, y0 + 1.5, -d0], undefined, 4, 1);
  }
}
