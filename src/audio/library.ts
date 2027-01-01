import manifest from './manifest.json';

/** Songs in several files, see song.ts. */
export type SongName = keyof typeof manifest.songs;
/** Long pieces: music and the layers of the stands. */
export type TrackName = keyof typeof manifest.tracks | SongName;
type SpriteName = keyof typeof manifest.sprites;
/** Short sounds, each with one or more variants inside a sprite. */
export type CueName = { [S in SpriteName]: keyof (typeof manifest.sprites)[S]['cues'] }[SpriteName];
/** Anything that can be downloaded, decoded and forgotten. */
export type FileName = keyof typeof manifest.tracks | SpriteName | `${SongName}-${number}`;

/** One playable region of a decoded file, in seconds. */
export interface Clip { buffer: AudioBuffer | null; start: number; length: number }

/** Silence in front of every sprite entry. A decoder that keeps the padding of the codec delays the sound by up to this much. */
const SEARCH = 0.1;
/** A sample above this share of the loudest one counts as the attack. */
const ATTACK = 0.02;
/** Seconds before a file that failed is tried again. */
const RETRY = 15;

const FILES = { ...manifest.sprites, ...manifest.tracks } as Record<FileName, { file: string; rate: number; version: string }>;
for (const [name, { rate, parts }] of Object.entries(manifest.songs)) parts.forEach(({ file, version }, i) => { FILES[`${name as SongName}-${i}`] = { file, version, rate }; });
const CUES = new Map<CueName, { sprite: SpriteName; list: number[][] }>();
for (const [sprite, entry] of Object.entries(manifest.sprites)) {
  for (const [cue, list] of Object.entries(entry.cues)) CUES.set(cue as CueName, { sprite: sprite as SpriteName, list });
}

/** Every cue of the game. */
export const CUE_NAMES: readonly CueName[] = [...CUES.keys()];
/** Every long piece of the game. */
export const TRACK_NAMES = [...Object.keys(manifest.songs), ...Object.keys(manifest.tracks)] as TrackName[];
/** Every song in parts. */
export const isSong = (name: TrackName): name is SongName => name in manifest.songs;
/** Parts of a song: each file starts its music at `start` seconds and holds `length` seconds of it from `at` on. */
export function songOf(name: SongName): { start: number; length: number; parts: readonly { at: number; length: number }[] } { return manifest.songs[name]; }
/** Long piece as the mix needs to know it. */
export interface TrackInfo {
  start: number;
  length: number;
  loop: boolean;
  /** Seconds of the straight fade with which it leaves. It comes in at once. Without it, the piece breathes like its bus. */
  fade?: number;
}
/** Loop length and behaviour of a long piece. */
export function trackInfo(name: TrackName): TrackInfo { return isSong(name) ? { ...songOf(name), loop: true } : manifest.tracks[name]; }
/** Music of a quick match won by the player. It was given by the user: see GIVEN in tools/audio/build.py. */
export const ANTHEM = 'music_quick_victory' as const satisfies TrackName;
/** Music of the person who wins the cup, given by the user too: src/ceremony/score.ts is written on its seconds. */
export const CHAMPION = 'music_champion' as const satisfies TrackName;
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
  /** Samples at (about) the given rate. The bytes stay with the library and must not be handed over to the browser. */
  decode(data: ArrayBuffer, rate: number): Promise<AudioBuffer>;
  /** Seconds, any origin. */
  now(): number;
  /** Something to play while the file of a cue is not here, or null. */
  standIn(cue: CueName): AudioBuffer | null;
}

/**
 * Downloads, decodes and hands out sounds. The compressed files stay (5 MB for the whole game), so a sound that was let go comes back
 * without the network; samples are 20 times heavier and only live while a scene needs them. A missing or broken file is a silent sound,
 * never an error for the game.
 */
export class Library {
  private readonly buffers = new Map<FileName, AudioBuffer>();
  private readonly bytes = new Map<FileName, Promise<ArrayBuffer>>();
  private readonly pending = new Map<FileName, Promise<void>>();
  private readonly failed = new Map<FileName, number>();
  /** Let go while they were still being decoded. */
  private readonly unwanted = new Set<FileName>();
  private readonly attacks = new Map<CueName, number[]>();
  private readonly last = new Map<CueName, number>();

  constructor(private readonly source: LibrarySource, private readonly random: () => number = Math.random) {}

  /** Download without decoding: allowed before the first gesture. Resolves in any case. */
  prefetch(name: FileName): Promise<void> {
    let job = this.bytes.get(name);
    if (!job && this.source.now() >= (this.failed.get(name) ?? -Infinity)) {
      job = this.source.fetch(`${FILES[name]!.file}?v=${FILES[name]!.version}`);
      this.bytes.set(name, job);
      job.catch(() => { this.bytes.delete(name); });
    }
    // `load` reports the failure; here it only must not surface as unhandled.
    return job ? job.then(() => undefined, () => undefined) : Promise.resolve();
  }

  /** Download and decode. Resolves in any case. */
  load(name: FileName): Promise<void> {
    this.unwanted.delete(name);
    if (this.buffers.has(name)) return Promise.resolve();
    const busy = this.pending.get(name);
    if (busy) return busy;
    if (this.source.now() < (this.failed.get(name) ?? -Infinity)) return Promise.resolve();
    void this.prefetch(name);
    const job = this.bytes.get(name)!.then((data) => this.source.decode(data, FILES[name]!.rate)).then((buffer) => {
      if (!this.unwanted.delete(name)) this.buffers.set(name, buffer);
    }).catch((e: unknown) => {
      this.bytes.delete(name);
      this.failed.set(name, this.source.now() + RETRY);
      console.warn(`[audio] ${FILES[name]!.file} is not available`, e);
    }).finally(() => { this.pending.delete(name); });
    this.pending.set(name, job);
    return job;
  }

  /** Are the samples of a file in memory? */
  has(name: FileName): boolean { return this.buffers.has(name); }

  /** Files whose samples are in memory. */
  loaded(): IterableIterator<FileName> { return this.buffers.keys(); }

  /** Forget the samples of a file, also when they are still on their way. What is sounding ends normally. */
  release(name: FileName): void {
    this.buffers.delete(name);
    if (this.pending.has(name)) this.unwanted.add(name);
  }

  /** Decoded long piece, or null while it is not here. */
  track(name: FileName): AudioBuffer | null { return this.buffers.get(name) ?? null; }

  /** File that holds a cue. */
  fileOf(cue: CueName): FileName { return CUES.get(cue)!.sprite; }

  /** A variant of the cue, never the same twice in a row. While the sprite is not here, its stand-in; null when it has none. */
  pick(cue: CueName, out: Clip): Clip | null {
    const entry = CUES.get(cue);
    const buffer = entry && this.buffers.get(entry.sprite);
    if (!entry) return null;
    if (!buffer) {
      out.buffer = this.source.standIn(cue);
      out.start = 0;
      out.length = out.buffer?.duration ?? 0;
      return out.buffer && out;
    }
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
