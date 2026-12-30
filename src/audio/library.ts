import manifest from './manifest.json';

/** Pieces with a file of their own: music and the layers of the stands. */
export type TrackName = keyof typeof manifest.tracks;
type SpriteName = keyof typeof manifest.sprites;
/** Short sounds, each with one or more variants inside a sprite. */
export type CueName = { [S in SpriteName]: keyof (typeof manifest.sprites)[S]['cues'] }[SpriteName];
type FileName = TrackName | SpriteName;

/** One playable region of a decoded file, in seconds. */
export interface Clip { buffer: AudioBuffer; start: number; length: number }

/** Silence in front of every sprite entry. A decoder that keeps the padding of the codec delays the sound by up to this much. */
const SEARCH = 0.1;
/** A sample above this share of the loudest one counts as the attack. */
const ATTACK = 0.02;
/** Seconds before a file that failed is tried again. */
const RETRY = 15;

const FILES = { ...manifest.sprites, ...manifest.tracks } as Record<FileName, { file: string; version: string }>;
const CUES = new Map<CueName, { sprite: SpriteName; list: number[][] }>();
for (const [sprite, entry] of Object.entries(manifest.sprites)) {
  for (const [cue, list] of Object.entries(entry.cues)) CUES.set(cue as CueName, { sprite: sprite as SpriteName, list });
}

/** Every cue of the game. */
export const CUE_NAMES: readonly CueName[] = [...CUES.keys()];
/** Every long piece of the game. */
export const TRACK_NAMES = Object.keys(manifest.tracks) as TrackName[];
/** Loop length and behaviour of a long piece. */
export function trackInfo(name: TrackName): { start: number; length: number; loop: boolean } { return manifest.tracks[name]; }
/** How many recordings a cue has. */
export function variants(cue: CueName): number { return CUES.get(cue)?.list.length ?? 0; }

/**
 * First audible sample at or after `from`, in seconds. Decoders disagree about the padding of MP3: some remove it, some
 * leave 25 to 50 ms of silence. Looking at the samples makes a strike start on its strike everywhere.
 */
export function findAttack(buffer: AudioBuffer, from: number, length: number): number {
  const data = buffer.getChannelData(0);
  const rate = buffer.sampleRate;
  const a = Math.max(0, Math.round((from - 0.004) * rate));
  const b = Math.min(data.length, Math.round((from + Math.max(SEARCH, Math.min(length, 0.5))) * rate));
  let peak = 0;
  for (let i = a; i < b; i++) peak = Math.max(peak, Math.abs(data[i]!));
  if (peak === 0) return from;
  const limit = Math.min(b, Math.round((from + SEARCH) * rate));
  for (let i = a; i < limit; i++) if (Math.abs(data[i]!) > peak * ATTACK) return i / rate;
  return from;
}

/** Where bytes come from and how they become samples. */
export interface LibrarySource {
  /** Bytes of a file in the audio folder. */
  fetch(file: string): Promise<ArrayBuffer>;
  /** Null while there is no way to decode. */
  decode(data: ArrayBuffer): Promise<AudioBuffer>;
  /** Seconds, any origin. */
  now(): number;
}

/** Downloads, decodes and hands out sounds. A missing or broken file is a silent sound, never an error for the game. */
export class Library {
  private readonly buffers = new Map<FileName, AudioBuffer>();
  private readonly bytes = new Map<FileName, Promise<ArrayBuffer>>();
  private readonly pending = new Map<FileName, Promise<void>>();
  private readonly failed = new Map<FileName, number>();
  private readonly attacks = new Map<CueName, number[]>();
  private readonly last = new Map<CueName, number>();

  constructor(private readonly source: LibrarySource, private readonly random: () => number = Math.random) {}

  /** Download without decoding: allowed before the first gesture. */
  prefetch(name: FileName): void {
    if (this.buffers.has(name) || this.bytes.has(name) || this.pending.has(name)) return;
    const job = this.source.fetch(`${FILES[name].file}?v=${FILES[name].version}`);
    // The failure is reported by `load`; here it only must not surface as unhandled.
    job.catch(() => undefined);
    this.bytes.set(name, job);
  }

  /** Download and decode. Resolves in any case. */
  load(name: FileName): Promise<void> {
    if (this.buffers.has(name)) return Promise.resolve();
    const busy = this.pending.get(name);
    if (busy) return busy;
    if (this.source.now() < (this.failed.get(name) ?? -Infinity)) return Promise.resolve();
    this.prefetch(name);
    const bytes = this.bytes.get(name)!;
    const job = bytes.then((data) => this.source.decode(data)).then((buffer) => { this.buffers.set(name, buffer); }).catch((e: unknown) => {
      this.failed.set(name, this.source.now() + RETRY);
      console.warn(`[audio] ${FILES[name].file} is not available`, e);
    }).finally(() => { this.pending.delete(name); this.bytes.delete(name); });
    this.pending.set(name, job);
    return job;
  }

  /** Forget the samples of a long piece (a minute of music is 23 MB of memory); the browser keeps the file. */
  release(name: TrackName): void { this.buffers.delete(name); }

  /** Decoded long piece, or null while it is not here. */
  track(name: TrackName): AudioBuffer | null { return this.buffers.get(name) ?? null; }

  /** File that holds a cue. */
  fileOf(cue: CueName): FileName { return CUES.get(cue)!.sprite; }

  /** A variant of the cue, never the same twice in a row. Null while the sprite is not here. */
  pick(cue: CueName, out: Clip): Clip | null {
    const entry = CUES.get(cue);
    const buffer = entry && this.buffers.get(entry.sprite);
    if (!entry || !buffer) return null;
    const n = entry.list.length;
    const before = this.last.get(cue);
    let i = Math.min(n - 1, Math.floor(this.random() * n));
    if (i === before && n > 1) i = (i + 1) % n;
    this.last.set(cue, i);
    let known = this.attacks.get(cue);
    if (!known) this.attacks.set(cue, (known = entry.list.map(([at, length]) => findAttack(buffer, at!, length!))));
    out.buffer = buffer;
    out.start = known[i]!;
    out.length = entry.list[i]![1]!;
    return out;
  }
}
