import { songOf, type FileName, type Library, type SongName } from './library';

/** Seconds in which one part gives way to the next. Both carry the same music there: only the codec changes hands. */
const SEAM = 0.02;
/** A part that arrives after its turn rises in this many seconds. */
const LATE = 0.05;

interface Voice { file: FileName; source: AudioBufferSourceNode; amp: GainNode }

/**
 * A song too long to live in memory: it plays from parts of some eleven seconds. One sounds and the next one waits on the audio clock with
 * its place already taken, so neither a slow picture nor a scene being built can open a hole. After the last part comes the first.
 */
export class Song {
  private readonly voices: Voice[] = [];
  /** The part that has no place on the clock yet, and the place it will have. */
  private next = 0;
  private at = 0;
  private running = false;

  constructor(private readonly ctx: BaseAudioContext, private readonly library: Library, private readonly name: SongName, private readonly out: AudioNode) {}

  get playing(): boolean { return this.running; }
  /** Does it play this file, or will it be the next one? */
  uses(file: FileName): boolean { return this.running && (this.file(this.next) === file || this.voices.some((v) => v.file === file)); }

  /** From the first bar, at a moment of the audio clock. Does nothing while the first part is not here. */
  start(at: number): void {
    if (this.running || !this.library.track(this.file(0))) return;
    this.running = true;
    this.next = 0;
    this.at = at;
    this.place(0, at);
  }

  /** Give the next part its place as soon as there is room for it in memory. Call it often. */
  follow(): void {
    if (!this.running || this.voices.length > 1) return;
    const file = this.file(this.next);
    // One request at a time, and only for the part that comes: the files of the match go first on a slow line.
    if (!this.library.track(file)) { void this.library.load(file); return; }
    const now = this.ctx.currentTime;
    const late = this.at - SEAM < now;
    this.place(late ? LATE : SEAM, late ? now + 2 * LATE : this.at);
  }

  stop(): void {
    this.running = false;
    for (const v of this.voices) { v.source.onended = null; v.source.stop(); this.free(v); }
    this.voices.length = 0;
  }

  private file(i: number): FileName { return `${this.name}-${i}`; }

  /** Put the next part on the clock: its first beat at `at`, and `rise` seconds before it to come in. */
  private place(rise: number, at: number): void {
    const { parts, start } = songOf(this.name);
    const { length } = parts[this.next]!;
    const file = this.file(this.next);
    const source = this.ctx.createBufferSource();
    source.buffer = this.library.track(file);
    const amp = this.ctx.createGain();
    if (rise > 0) {
      amp.gain.setValueAtTime(0, at - rise);
      amp.gain.linearRampToValueAtTime(1, at);
    }
    amp.gain.setValueAtTime(1, at + length - SEAM);
    amp.gain.linearRampToValueAtTime(0, at + length);
    source.connect(amp).connect(this.out);
    const voice: Voice = { file, source, amp };
    source.onended = () => { this.voices.splice(this.voices.indexOf(voice), 1); this.free(voice); };
    source.start(at - rise, start - rise, length + rise);
    this.voices.push(voice);
    this.next = (this.next + 1) % parts.length;
    this.at = at + length;
  }

  private free({ source, amp }: Voice): void { source.disconnect(); amp.disconnect(); }
}
