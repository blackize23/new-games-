import { DataUtils } from 'three';
import { describe, expect, it } from 'vitest';
import { broken } from '../../../src/lighting/environment';

const texels = (...values: number[]): Uint16Array => Uint16Array.from(values, (v) => DataUtils.toHalfFloat(v));

describe('picture of a ground', () => {
  it('is fine with the brightest lamp a half float can hold', () => { expect(broken(texels(0, 1, -3, 65504))).toBe(false); });

  it('is spoilt by one value that is no number, or infinite', () => {
    const one = texels(0.2, 0.4, 0.1, 1);
    one[2] = 0x7e00;
    expect(broken(one)).toBe(true);
    one[2] = 0xfc00;
    expect(broken(one)).toBe(true);
  });
});
