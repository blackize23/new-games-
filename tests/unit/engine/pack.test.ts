import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { Cache } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { Assets } from '../../../src/engine/Assets';
import { restore, unpack } from '../../../src/engine/pack';
import { rearrange } from '../../../tools/vite/packModels';

const plain = (b: Buffer): ArrayBuffer => new Uint8Array(b).buffer;
const model = (name: string): Buffer => readFileSync(`public/models/${name}.glb`);

afterEach(() => { Cache.clear(); Cache.enabled = false; });

describe('packed models', () => {
  it.each(['footballer', 'clips'])('brings %s back byte for byte at less than half the size', async (name) => {
    const glb = model(name), packed = gzipSync(rearrange(glb), { level: 9 });
    expect(packed.length).toBeLessThan(glb.length / 2);
    expect(packed.length).toBeLessThan(gzipSync(glb, { level: 9 }).length * 0.85);
    expect(Buffer.compare(Buffer.from(await unpack(plain(packed))), glb)).toBe(0);
  });

  it('also opens a pack whose compression was undone on the way', async () => {
    const glb = model('clips');
    expect(Buffer.compare(Buffer.from(await unpack(plain(rearrange(glb)))), glb)).toBe(0);
  });

  it('refuses whatever is not a pack', async () => {
    await expect(unpack(plain(Buffer.from('<!doctype html><title>Not here</title>')))).rejects.toThrow('not a packed model');
    await expect(unpack(new ArrayBuffer(0))).rejects.toThrow('not a packed model');
    expect(() => restore(new ArrayBuffer(4))).toThrow('not a packed model');
  });
});

describe('download of a model', () => {
  const glb = model('clips');
  const shop = (pack: () => Response): { assets: Assets; asked: string[] } => {
    const asked: string[] = [];
    return { asked, assets: new Assets({ fetcher: async (url) => { asked.push(String(url)); return String(url).endsWith('.bin') ? pack() : new Response(plain(glb)); } }) };
  };

  it('takes the pack and leaves the plain file where the loader looks for it', async () => {
    const { assets, asked } = shop(() => new Response(plain(gzipSync(rearrange(glb)))));
    await assets.prefetchModel('models/clips.glb');
    expect(asked).toEqual(['models/clips.bin']);
    expect(Buffer.compare(Buffer.from(Cache.get('file:models/clips.glb') as ArrayBuffer), glb)).toBe(0);
  });

  it.each<[string, () => Response]>([
    ['is missing', () => new Response(null, { status: 404 })],
    ['is a web page', () => new Response('<!doctype html>')],
    ['arrives cut', () => new Response(plain(gzipSync(rearrange(glb)).subarray(0, 5000)))],
  ])('falls back to the plain file when the pack %s', async (_, pack) => {
    const { assets, asked } = shop(pack);
    expect((await assets.prefetchModel('models/clips.glb')).byteLength).toBe(glb.length);
    expect(asked).toEqual(['models/clips.bin', 'models/clips.glb']);
  });
});
