import { describe, expect, it } from 'vitest';
import { allot, SECTOR } from '../../../src/crowd/people';
import { settleVisitors } from '../../../src/stadium/kit/visitors';
import type { SeatSink } from '../../../src/stadium/kit/stand';

const PITCH = 0.5;
const HOME = 0, OFFERED = 1, NEUTRAL = 2;

/** Rows of seats along x (far end) or along z (long side at the given x). */
function block(sink: SeatSink, rows: number, from: number, to: number, seat: (along: number, row: number) => [number, number, number], sector: (along: number) => number): void {
  for (let r = 0; r < rows; r++) for (let a = from; a < to; a += PITCH) { sink.data.push(...seat(a, r), 0); sink.sector.push(sector(a)); }
}

/** A ground with a home end, one long side and, if wanted, a stand at the far end. */
function ground(farEnd: boolean): SeatSink {
  const sink: SeatSink = { data: [], sector: [] };
  block(sink, 12, -20, 20, (x, r) => [x, r, -10 - r], () => HOME);
  block(sink, 12, 0, 100, (z, r) => [40 + r, r, z], (z) => (z > 60 ? OFFERED : NEUTRAL));
  if (farEnd) block(sink, 12, -25, 25, (x, r) => [x, r, 115 + r], (x) => (x > -10 ? OFFERED : NEUTRAL));
  return sink;
}

describe('the corner of the visitors', () => {
  it.each([true, false])('is the block that the crowd leaves to them, empty strip included (far end: %s)', (farEnd) => {
    const sink = ground(farEnd);
    const found = settleVisitors(sink);
    expect(found?.end).toBe(farEnd);
    const seats = { data: Float32Array.from(sink.data), sector: Uint8Array.from(sink.sector), count: sink.sector.length };
    const crowd = allot(seats);
    for (let i = 0; i < seats.count; i++) {
      expect(seats.sector[i] === OFFERED).toBe(crowd.sector[i] === SECTOR.away || crowd.sector[i] === SECTOR.closed);
    }
  });

  it('is a small share of the ground and leaves the home end alone', () => {
    const sink = ground(true);
    const home = sink.sector.filter((s) => s === HOME).length;
    settleVisitors(sink);
    const share = sink.sector.filter((s) => s === OFFERED).length / sink.sector.length;
    expect(share).toBeGreaterThan(0.06);
    expect(share).toBeLessThan(0.09);
    expect(sink.sector.filter((s) => s === HOME)).toHaveLength(home);
  });

  it('offers nothing where no seat is offered', () => {
    const sink: SeatSink = { data: [], sector: [] };
    block(sink, 4, 0, 10, (x, r) => [x, r, -10], () => HOME);
    expect(settleVisitors(sink)).toBeNull();
  });
});
