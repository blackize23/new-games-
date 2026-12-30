/** First-time hints: each one disappears for good once the player has done the thing a few times. */

/** Things a new player has to discover. */
export type HintId = 'hold' | 'release' | 'dive' | 'panenka' | 'versus';

const KEY = '11m.hints';
/** How many times the action must succeed before its hint is retired. */
const ENOUGH: Readonly<Record<HintId, number>> = { hold: 2, release: 3, dive: 2, panenka: 3, versus: 2 };

/** Counts what the player already knows, in local storage when there is one. */
export class HintMemory {
  private readonly done: Partial<Record<HintId, number>>;

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null = browserStore()) {
    let data: unknown = null;
    try { data = JSON.parse(this.storage?.getItem(KEY) ?? 'null'); } catch { /* unreadable: start again */ }
    this.done = {};
    for (const id of Object.keys(ENOUGH) as HintId[]) {
      const v = typeof data === 'object' && data !== null ? (data as Record<string, unknown>)[id] : 0;
      this.done[id] = typeof v === 'number' && v >= 0 ? v : 0;
    }
  }

  /** Whether the hint should still be shown. */
  needs(id: HintId): boolean { return (this.done[id] ?? 0) < ENOUGH[id]; }

  /** The player did it. */
  learn(id: HintId): void {
    if (!this.needs(id)) return;
    this.done[id] = (this.done[id] ?? 0) + 1;
    try { this.storage?.setItem(KEY, JSON.stringify(this.done)); } catch { /* storage full or blocked: hints simply come back */ }
  }

  /** Show everything again (part of "erase everything"). */
  forget(): void {
    for (const id of Object.keys(ENOUGH) as HintId[]) this.done[id] = 0;
    try { this.storage?.removeItem(KEY); } catch { /* nothing to remove */ }
  }
}

function browserStore(): Storage | null { try { return window.localStorage; } catch { return null; } }

/** Shared memory of this device. */
export const hintMemory = new HintMemory(typeof window === 'undefined' ? null : undefined);
