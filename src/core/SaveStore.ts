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

interface Envelope { v: number; data: unknown }

const PREFIX = 'm11.';
const isEnvelope = (x: unknown): x is Envelope => typeof x === 'object' && x !== null && typeof (x as Envelope).v === 'number' && 'data' in x;

/**
 * Versioned persistence over localStorage. Never throws: when storage is blocked, full or corrupted the game keeps
 * running on memory. Unreadable data is kept aside under `<slot>.bad` instead of being destroyed.
 */
export class SaveStore {
  private readonly memory = new Map<string, string>();
  private blocked = false;

  constructor(private readonly storage: StorageLike | null) {}

  /** False once a write had to stay in memory only (private mode, quota, blocked storage). */
  get persistent(): boolean { return this.storage !== null && !this.blocked; }

  /** Read a slot, falling back to a fresh value when missing or invalid. */
  read<T>(spec: SlotSpec<T>): T {
    const raw = this.get(PREFIX + spec.name);
    if (raw === null) return spec.fallback();
    try {
      const box: unknown = JSON.parse(raw);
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
    const box: Envelope = { v: spec.version, data: value };
    this.set(PREFIX + spec.name, JSON.stringify(box));
  }

  /** Forget one slot and its quarantined copy. */
  remove(name: SlotName): void {
    for (const key of [PREFIX + name, `${PREFIX + name}.bad`]) {
      this.memory.delete(key);
      try { this.storage?.removeItem(key); } catch { this.blocked = true; }
    }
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
