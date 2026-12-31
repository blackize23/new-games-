import { describe, expect, it } from 'vitest';
import { SaveStore, type SlotSpec, type StorageLike } from '../../../src/core/SaveStore';
import { defaultSettings, mergeSettings, settingsSlot } from '../../../src/core/settings';

interface Data { coins: number }

const spec = (over: Partial<SlotSpec<Data>> = {}): SlotSpec<Data> => ({
  name: 'progress', version: 2, fallback: () => ({ coins: 0 }),
  parse: (d, v) => {
    const o = d as { coins?: unknown; money?: unknown } | null;
    if (v === 1 && typeof o?.money === 'number') return { coins: o.money };
    return typeof o?.coins === 'number' ? { coins: o.coins } : null;
  },
  ...over,
});

class FakeStorage implements StorageLike {
  readonly map = new Map<string, string>();
  fail = false;
  getItem(k: string): string | null { return this.map.get(k) ?? null; }
  setItem(k: string, v: string): void { if (this.fail) throw new Error('QuotaExceededError'); this.map.set(k, v); }
  removeItem(k: string): void { this.map.delete(k); }
}

describe('SaveStore', () => {
  it('gives the fallback on first launch and round-trips data', () => {
    const disk = new FakeStorage();
    const s = new SaveStore(disk);
    expect(s.read(spec())).toEqual({ coins: 0 });
    s.write(spec(), { coins: 7 });
    expect(new SaveStore(disk).read(spec())).toEqual({ coins: 7 });
    expect(JSON.parse(disk.map.get('m11.progress')!)).toEqual({ v: 2, n: 1, data: { coins: 7 } });
  });

  it('migrates older versions', () => {
    const disk = new FakeStorage();
    disk.map.set('m11.progress', JSON.stringify({ v: 1, data: { money: 12 } }));
    expect(new SaveStore(disk).read(spec())).toEqual({ coins: 12 });
  });

  it.each([
    ['broken JSON', '{"v":2,'], ['a foreign shape', '"hello"'], ['invalid content', '{"v":2,"data":{"coins":"many"}}'],
    ['a newer version', '{"v":99,"data":{"coins":1}}'], ['null', 'null'],
  ])('survives %s and keeps a copy', (_name, raw) => {
    const disk = new FakeStorage();
    disk.map.set('m11.progress', raw);
    expect(new SaveStore(disk).read(spec())).toEqual({ coins: 0 });
    expect(disk.map.get('m11.progress.bad')).toBe(raw);
  });

  it('keeps working in memory when storage is full or missing', () => {
    const disk = new FakeStorage();
    disk.fail = true;
    for (const s of [new SaveStore(disk), new SaveStore(null)]) {
      s.write(spec(), { coins: 3 });
      expect(s.read(spec())).toEqual({ coins: 3 });
      expect(s.persistent).toBe(false);
    }
  });

  it('returns to the disk once it accepts writes again', () => {
    const disk = new FakeStorage();
    const s = new SaveStore(disk);
    disk.fail = true;
    s.write(spec(), { coins: 1 });
    disk.fail = false;
    s.write(spec(), { coins: 2 });
    expect(new SaveStore(disk).read(spec())).toEqual({ coins: 2 });
  });

  it('forgets a slot together with its quarantined copy', () => {
    const disk = new FakeStorage();
    disk.map.set('m11.progress', 'x');
    const s = new SaveStore(disk);
    s.read(spec());
    s.remove('progress');
    // Only the count stays, so that another tab knows that this was the last thing said.
    expect([...disk.map]).toEqual([['m11.progress', '{"v":0,"n":1,"data":null}']]);
    expect(new SaveStore(disk).read(spec())).toEqual({ coins: 0 });
    expect(disk.map.size).toBe(1);
  });

  it('knows when somebody else has written later', () => {
    const disk = new FakeStorage();
    const a = new SaveStore(disk), b = new SaveStore(disk);
    a.read(spec()); b.read(spec());
    expect(a.newer('progress')).toBe(false);
    b.write(spec(), { coins: 1 });
    expect([a.newer('progress'), b.newer('progress')]).toEqual([true, false]);
    a.read(spec());
    expect(a.newer('progress')).toBe(false);
    a.write(spec(), { coins: 2 });
    expect(b.newer('progress')).toBe(true);
    b.remove('progress');
    expect(a.newer('progress')).toBe(true);
    // A save from before the count is the oldest of all.
    disk.map.set('m11.progress', '{"v":2,"data":{"coins":5}}');
    expect(new SaveStore(disk).newer('progress')).toBe(false);
  });
});

describe('settings', () => {
  it('follows the browser language and the motion preference', () => {
    expect(defaultSettings('es-MX').lang).toBe('es');
    expect(defaultSettings('fr').lang).toBe('en');
    expect(defaultSettings('en', true).reducedMotion).toBe(true);
  });

  it('repairs bad fields one by one', () => {
    const base = defaultSettings('en');
    const out = mergeSettings(base, { master: 4, music: 'loud', lang: 'es', quality: 'insane', foot: 'L', replays: 0, crowd: Number.NaN });
    expect(out).toEqual({ ...base, master: 1, lang: 'es', foot: 'L' });
  });

  it('rejects a slot that is not an object', () => {
    expect(settingsSlot(() => defaultSettings()).parse(3, 1)).toBeNull();
  });
});
