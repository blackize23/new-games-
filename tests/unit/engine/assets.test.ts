import { Cache } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Assets } from '../../../src/engine/Assets';

const bytes = (n: number): Uint8Array<ArrayBuffer> => new Uint8Array(n).fill(7);
const reply = (n: number, length = n): Response => new Response(bytes(n), { headers: { 'content-length': String(length) } });

afterEach(() => { Cache.clear(); Cache.enabled = false; });

describe('Assets', () => {
  it('streams a file into the three.js cache with progress', async () => {
    const assets = new Assets({ fetcher: async () => reply(1000) });
    const seen: number[] = [];
    const buffer = await assets.prefetch('a.glb', (f) => seen.push(f));
    expect(buffer.byteLength).toBe(1000);
    expect(seen.at(-1)).toBe(1);
    expect(Cache.get('file:a.glb')).toBe(buffer);
    assets.releaseFiles();
    expect(Cache.get('file:a.glb')).toBeUndefined();
  });

  it('accepts compressed transfers that announce fewer bytes', async () => {
    const assets = new Assets({ fetcher: async () => reply(1000, 300) });
    expect((await assets.prefetch('a.glb')).byteLength).toBe(1000);
  });

  it('retries with back-off and then succeeds', async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('offline')).mockResolvedValue('ok');
    const assets = new Assets({ backoffMs: 1 });
    assets.expect(1);
    await expect(assets.load({ label: 'x', weight: 1, run })).resolves.toBe('ok');
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('gives up with a readable error', async () => {
    const assets = new Assets({ backoffMs: 1, retries: 1, fetcher: async () => new Response(null, { status: 404 }) });
    await expect(assets.load({ label: 'model', weight: 1, run: () => assets.prefetch('gone.glb') })).rejects.toThrow('model: 404 gone.glb');
  });

  it('weights tasks and never moves the bar backwards', async () => {
    const assets = new Assets({ backoffMs: 1 });
    const seen: number[] = [];
    assets.onProgress((p) => seen.push(p.value));
    assets.expect(3);
    assets.expect(1);
    let first = true;
    await Promise.all([
      assets.load({ label: 'big', weight: 3, run: async (report) => { report(0.8); if (first) { first = false; throw new Error('cut'); } report(0.2); } }),
      assets.load({ label: 'small', weight: 1, run: async () => undefined }),
    ]);
    assets.complete();
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
    expect(assets.state).toMatchObject({ value: 1, done: true });
  });

  it('turns failures of idle work into null', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const assets = new Assets({ backoffMs: 1, retries: 0 });
    await expect(assets.idle('music', async () => { throw new Error('x'); })).resolves.toBeNull();
    await expect(assets.idle('music', async () => 5)).resolves.toBe(5);
    warn.mockRestore();
  });
});
