/** The part of `Storage` the store needs; injected in tests. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Everything the game persists. */
export type SlotName = 'settings' | 'customization' | 'tournament' | 'progress';

/** How one slot is stored. `parse` receives whatever was on disk and must never trust it. */
export interface SlotSpec<T> {
  name: SlotName;
  /** Schema version written with the data. */
  version: number;
  /** Fresh value for first launch or unreadable data. */
  fallback(): T;
  /** Validate and, when `version` is older, migrate. Return null to reject the data. */
  parse(data: unknown, version: number): T | null;
}

/** `n` counts the writes of a slot, whoever makes them: two tabs share one shelf. Saves from before the count have none. */
interface Envelope { v: number; n?: number; data: unknown }

const PREFIX = 'm11.';
const isEnvelope = (x: unknown): x is Envelope => typeof x === 'object' && x !== null && typeof (x as Envelope).v === 'number' && 'data' in x;

/** Writes that this raw slot has seen, 0 when nobody counted them. */
function countOf(raw: string | null): number {
  try {
    const box: unknown = raw === null ? null : JSON.parse(raw);
    return isEnvelope(box) && Number.isSafeInteger(box.n) && box.n! > 0 ? box.n! : 0;
  } catch { return 0; }
}

/**
 * Versioned persistence over localStorage. Never throws: when storage is blocked, full or corrupted the game keeps
 * running on memory. Unreadable data is kept aside under `<slot>.bad` instead of being destroyed.
 */
export class SaveStore {
  private readonly memory = new Map<string, string>();
  private blocked = false;
  /** Count of each slot when this store last read or wrote it. */
  private readonly known = new Map<SlotName, number>();

  constructor(private readonly storage: StorageLike | null) {}

  /** False once a write had to stay in memory only (private mode, quota, blocked storage). */
  get persistent(): boolean { return this.storage !== null && !this.blocked; }

  /** Read a slot, falling back to a fresh value when missing or invalid. */
  read<T>(spec: SlotSpec<T>): T {
    const raw = this.get(PREFIX + spec.name);
    this.known.set(spec.name, countOf(raw));
    if (raw === null) return spec.fallback();
    try {
      const box: unknown = JSON.parse(raw);
      if (isEnvelope(box) && box.v === 0 && box.data === null) return spec.fallback();
      // Data from a newer build is not ours to reinterpret.
      if (isEnvelope(box) && box.v <= spec.version) {
        const value = spec.parse(box.data, box.v);
        if (value !== null) return value;
      }
    } catch { /* fall through: treated as corrupted below */ }
    this.set(`${PREFIX + spec.name}.bad`, raw);
    return spec.fallback();
  }

  /** Write a slot with its schema version. */
  write<T>(spec: SlotSpec<T>, value: T): void {
    this.put(spec.name, spec.version, value);
  }

  /** Another tab has written this slot since this store last read or wrote it: what this one remembers is old. */
  newer(name: SlotName): boolean { return countOf(this.get(PREFIX + name)) > (this.known.get(name) ?? 0); }

  /** Forget one slot and its quarantined copy. Its count goes on, so that no other tab brings it back. */
  remove(name: SlotName): void {
    this.put(name, 0, null);
    const bad = `${PREFIX + name}.bad`;
    this.memory.delete(bad);
    try { this.storage?.removeItem(bad); } catch { this.blocked = true; }
  }

  private put(name: SlotName, version: number, data: unknown): void {
    const n = Math.max(this.known.get(name) ?? 0, countOf(this.get(PREFIX + name))) + 1;
    this.known.set(name, n);
    const box: Envelope = { v: version, n, data };
    this.set(PREFIX + name, JSON.stringify(box));
  }

  private get(key: string): string | null {
    const kept = this.memory.get(key);
    if (kept !== undefined) return kept;
    try { return this.storage?.getItem(key) ?? null; } catch { this.blocked = true; return null; }
  }

  private set(key: string, value: string): void {
    try {
      if (!this.storage) throw new Error('no storage');
      this.storage.setItem(key, value);
      this.memory.delete(key);
    } catch {
      this.blocked = this.storage !== null;
      this.memory.set(key, value);
    }
  }
}

/** localStorage when the browser allows it, otherwise null. */
export function browserStorage(): StorageLike | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}
