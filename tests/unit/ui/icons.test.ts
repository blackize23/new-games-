import { describe, expect, it } from 'vitest';
import { studioMark } from '../../../src/ui/icons';

describe('studioMark', () => {
  // The ident moves each block with an inline transform. Safari lets that style replace the attribute without reporting it first,
  // so a block placed by an attribute falls on top of the others: seen on a phone on 2027-01-01.
  it('places the three blocks by their own coordinates, never by an attribute the ident would overwrite', () => {
    const blocks = studioMark().match(/<path[^>]*>/g)!;
    expect(blocks).toHaveLength(3);
    for (const block of blocks) expect(block).not.toMatch(/transform=/);
    const starts = blocks.map((b) => Number(/ d="M(-?[\d.]+)/.exec(b)![1]));
    expect(starts).toEqual([0, 11.6, 22.8]);
  });
});
