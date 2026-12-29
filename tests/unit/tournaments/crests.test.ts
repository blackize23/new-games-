import { describe, expect, it } from 'vitest';
import { crestSvg, TEAMS } from '../../../src/tournaments';
import { drawCrest } from '../../../src/tournaments/crestArt';
import type { ClubId } from '../../../src/tournaments/clubs';
import { disc, flatten, inside, poly, right } from '../../../src/tournaments/vector';

const SIZES = [256, 64, 32];

/** Checks a small SVG the hard way: balanced tags, known elements, quoted attributes, finite path data. */
function check(svg: string): void {
  const stack: string[] = [];
  let rest = svg;
  while (rest) {
    const m = /^<(\/?)([a-z]+)((?:\s+[a-zA-Z:-]+="[^"<>]*")*)\s*(\/?)>/.exec(rest);
    if (!m) throw new Error(`malformed near ${rest.slice(0, 60)}`);
    const [all, close, tag, , self] = m;
    if (close) expect(stack.pop()).toBe(tag); else if (!self) stack.push(tag!);
    expect(['svg', 'path']).toContain(tag);
    rest = rest.slice(all.length);
  }
  expect(stack).toHaveLength(0);
  for (const [, d] of svg.matchAll(/ d="([^"]*)"/g)) expect(d).toMatch(/^M[-\d.\sMLQCZ]+$/);
  expect(svg).not.toMatch(/NaN|undefined|Infinity|url\(|id="|<text|href/);
}

describe('Crests', () => {
  it('are valid, self-contained SVG at every size', () => {
    for (const t of TEAMS) for (const size of SIZES) {
      const svg = crestSvg(t, { size });
      check(svg);
      expect(svg).toContain(`width="${size}" height="${size}"`);
      expect(svg).toContain(`aria-label="${t.name}"`);
      expect(svg.length, t.id).toBeLessThan(20000);
    }
  });

  it('are sixteen different silhouettes, not one shield with stickers', () => {
    const outlines = TEAMS.map((t) => drawCrest(t.id as ClubId, t.colors).outline.join(''));
    expect(new Set(outlines).size).toBe(16);
    expect(new Set(TEAMS.map((t) => crestSvg(t, { size: 64 }))).size).toBe(16);
    // Compare the shapes themselves on a grid after fitting each one to its box.
    const masks = TEAMS.map((t) => mask(drawCrest(t.id as ClubId, t.colors).outline));
    for (let i = 0; i < 16; i++) for (let j = 0; j < i; j++) {
      const a = masks[i]!, b = masks[j]!;
      const differs = a.reduce((n, v, k) => n + (v !== b[k] ? 1 : 0), 0) / a.length;
      expect(differs, `${TEAMS[i]!.id}-${TEAMS[j]!.id}`).toBeGreaterThan(0.08);
    }
  });

  it('fit inside their own box', () => {
    for (const t of TEAMS) {
      const svg = crestSvg(t, { size: 256 });
      const [x, y, w, h] = /viewBox="([^"]+)"/.exec(svg)![1]!.split(' ').map(Number) as [number, number, number, number];
      expect(w).toBe(h);
      for (const [px, py] of drawCrest(t.id as ClubId, t.colors).outline.flatMap((d) => flatten(d).flat())) {
        expect(px).toBeGreaterThan(x + 8); expect(px).toBeLessThan(x + w - 8);
        expect(py).toBeGreaterThan(y + 8); expect(py).toBeLessThan(y + h - 8);
      }
    }
  });

  it('drop the finest cuts at small sizes', () => {
    for (const t of TEAMS) expect(crestSvg(t, { size: 32 }).length).toBeLessThanOrEqual(crestSvg(t, { size: 256 }).length);
  });

  it('follow the colours of the team and escape its name', () => {
    const t = TEAMS[0]!;
    expect(crestSvg({ ...t, colors: { ...t.colors, primary: '#123456' } }, { size: 64 })).toContain('#123456');
    expect(crestSvg({ ...t, name: '<b>"&' }, { size: 64 })).toContain('aria-label="&#60;b&#62;&#34;&#38;"');
    expect(crestSvg({ ...t, id: 'guest' }, { size: 64 })).toContain('<path');
  });
});

/** 32×32 occupancy of a silhouette stretched to its bounding box. */
function mask(outline: readonly string[]): boolean[] {
  const shapes = outline.flatMap((d) => flatten(d));
  const xs = shapes.flat().map((p) => p[0]), ys = shapes.flat().map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), size = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0);
  return Array.from({ length: 1024 }, (_, k) => {
    const x = x0 + (((k % 32) + 0.5) / 32) * size, y = y0 + ((Math.floor(k / 32) + 0.5) / 32) * size;
    return shapes.some((s) => s.reduce((odd, [ax, ay], i) => {
      const [bx, by] = s[(i + 1) % s.length]!;
      return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd;
    }, false));
  });
}

describe('Vector toolkit', () => {
  const area = (d: string): number => flatten(d).reduce((sum, s) => sum + Math.abs(s.reduce((a, [x, y], i) => { const [nx, ny] = s[(i + 1) % s.length]!; return a + x * ny - nx * y; }, 0) / 2), 0);
  it('cuts a square in two halves along the leaning line', () => {
    const square = poly(28, 28, 228, 28, 228, 228, 28, 228);
    expect(area(right(square))).toBeCloseTo(area(square) / 2, -1);
  });
  it('clips to a convex shape', () => {
    const circle = disc(128, 128, 50);
    expect(area(inside(poly(0, 0, 256, 0, 256, 256, 0, 256), circle))).toBeCloseTo(area(circle), -1);
    expect(inside(poly(0, 0, 10, 0, 10, 10), circle)).toBe('');
  });
  it('flattens curves through their end points', () => {
    const [s] = flatten('M0 0Q10 20 20 0C30 -10 40 -10 50 0Z');
    expect(s![0]).toEqual([0, 0]);
    expect(s![s!.length - 1]).toEqual([50, 0]);
  });
});
