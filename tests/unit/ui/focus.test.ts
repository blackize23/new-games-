import { describe, expect, it } from 'vitest';
import { pickNext, type Box } from '../../../src/ui/focus';

const box = (left: number, top: number, width = 100, height = 40): Box => ({ left, top, right: left + width, bottom: top + height });
/** Three columns by two rows. */
const GRID = [box(0, 0), box(110, 0), box(220, 0), box(0, 50), box(110, 50), box(220, 50)];
const from = (i: number, dx: number, dy: number, boxes = GRID): number => {
  const others = boxes.map((_, k) => k).filter((k) => k !== i);
  return others[pickNext(boxes[i]!, dx, dy, others.map((k) => boxes[k]!))] ?? -1;
};

describe('spatial focus', () => {
  it('moves to the neighbour in each direction', () => {
    expect(from(0, 1, 0)).toBe(1);
    expect(from(4, -1, 0)).toBe(3);
    expect(from(1, 0, 1)).toBe(4);
    expect(from(5, 0, -1)).toBe(2);
  });

  it('wraps to the other end of the same row or column', () => {
    expect(from(2, 1, 0)).toBe(0);
    expect(from(0, 0, -1)).toBe(3);
  });

  it('prefers the same column over a nearer diagonal', () => {
    const column = [box(0, 0), box(105, 45), box(0, 120)];
    expect(from(0, 0, 1, column)).toBe(2);
  });

  it('answers -1 when there is nowhere to go', () => {
    expect(pickNext(box(0, 0), 1, 0, [])).toBe(-1);
    expect(pickNext(box(0, 0), 0, 0, GRID)).toBe(-1);
  });
});
