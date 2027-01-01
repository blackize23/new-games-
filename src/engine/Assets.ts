import { Cache } from 'three';
import { canUnpack, unpack } from './pack';

/** Snapshot of a loading session, sent on every change. */
export interface LoadProgress {
  /** 0..1 over the critical assets; never goes backwards. */
  value: number;
  loadedBytes: number;
  /** Label of the asset being worked on. */
  current: string;
  done: boolean;
}

/** One thing to load. */
export interface AssetTask<T> {
  /** Shown while loading and in error messages. */
  label: string;
  /** Relative cost used for the progress bar. */
  weight: number;
  run(report: (fraction: number) => void): Promise<T>;
}

/** Tunables, overridable in tests. */
export interface AssetOptions {
  /** Extra attempts after a failure. */
  retries?: number;
  /** First wait before a retry, doubled each time, milliseconds. */
  backoffMs?: number;
  fetcher?: typeof fetch;
}

const wait = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));

/**
 * Progressive loader. Critical tasks move one weighted progress bar; `idle` work waits until the browser has nothing
 * better to do, so it never delays the first interactive frame. Failures are retried with exponential back-off.
 */
export class Assets {
  private readonly listeners = new Set<(p: LoadProgress) => void>();
  private readonly retries: number;
  private readonly backoff: number;
  private readonly fetcher: typeof fetch;
  private readonly progress: LoadProgress = { value: 0, loadedBytes: 0, current: '', done: false };
  private total = 0;
  private finished = 0;

  constructor(o: AssetOptions = {}) {
    this.retries = o.retries ?? 3;
    this.backoff = o.backoffMs ?? 350;
    this.fetcher = o.fetcher ?? ((input, init) => fetch(input, init));
  }

  /** Latest progress (the object is reused). */
  get state(): Readonly<LoadProgress> { return this.progress; }

  /** Watch progress; returns the unsubscribe function. */
  onProgress(cb: (p: Readonly<LoadProgress>) => void): () => void {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  }

  /** Declare the weight of everything critical before starting, so the bar does not jump. */
  expect(weight: number): void { this.total += weight; }

  /** Run a critical task with retries. Weight must have been announced through `expect`. */
  async load<T>(task: AssetTask<T>): Promise<T> {
    let mine = 0;
    const report = (fraction: number): void => {
      const now = Math.min(1, Math.max(mine, fraction));
      this.finished += (now - mine) * task.weight;
      mine = now;
      this.publish(task.label);
    };
    const value = await this.attempt(task.label, () => task.run(report));
    report(1);
    return value;
  }

  /** Mark the critical phase as complete. */
  complete(): void { this.progress.value = 1; this.progress.done = true; this.notify(); }

  /** Stream a file with byte progress and leave it in the three.js cache, where any later loader finds it. */
  async prefetch(url: string, report: (fraction: number) => void = () => undefined): Promise<ArrayBuffer> {
    return this.keep(url, await this.download(url, report));
  }

  /** The same for a `.glb`, in its packed form (`.bin`) where that works: less than half the bytes of the plain file. */
  async prefetchModel(url: string, report: (fraction: number) => void = () => undefined): Promise<ArrayBuffer> {
    if (canUnpack()) {
      try { return this.keep(url, await unpack(await this.download(url.replace(/\.glb$/, '.bin'), report))); } catch { /* The plain file is always there. */ }
    }
    return this.prefetch(url, report);
  }

  private keep(url: string, buffer: ArrayBuffer): ArrayBuffer {
    Cache.enabled = true;
    Cache.add(`file:${url}`, buffer);
    return buffer;
  }

  private async download(url: string, report: (fraction: number) => void): Promise<ArrayBuffer> {
    const res = await this.fetcher(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    // Compressed transfers announce fewer bytes than they deliver: the size is a hint, never a buffer length.
    const size = Number(res.headers.get('content-length')) || 0;
    const reader = res.body?.getReader();
    if (!reader) return res.arrayBuffer();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
      this.progress.loadedBytes += value.length;
      if (size > 0) report(total / size);
    }
    const bytes = new Uint8Array(total);
    let at = 0;
    for (const c of chunks) { bytes.set(c, at); at += c.length; }
    return bytes.buffer;
  }

  /** Decode and run something non-essential when the main thread is free. */
  idle<T>(label: string, run: () => Promise<T>): Promise<T | null> {
    return new Promise((resolve) => {
      const go = (): void => {
        this.attempt(label, run).then(resolve, (e: unknown) => { console.warn(`[assets] ${label} skipped:`, e); resolve(null); });
      };
      if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 4000 });
      else setTimeout(go, 200);
    });
  }

  /** Free the raw file buffers once everything has been parsed. */
  releaseFiles(): void { Cache.clear(); Cache.enabled = false; }

  private async attempt<T>(label: string, run: () => Promise<T>): Promise<T> {
    for (let i = 0; ; i++) {
      try { return await run(); } catch (e) {
        if (i >= this.retries) throw new Error(`${label}: ${e instanceof Error ? e.message : String(e)}`, { cause: e });
        await wait(this.backoff * 2 ** i);
      }
    }
  }

  private publish(label: string): void {
    this.progress.current = label;
    this.progress.value = Math.max(this.progress.value, this.total > 0 ? Math.min(1, this.finished / this.total) : 0);
    this.notify();
  }

  private notify(): void { for (const cb of [...this.listeners]) cb(this.progress); }
}
