import { CHAMPION, trackInfo, type FileName, type Library } from './library';
import type { Mixer } from './mixer';

/** The song gets its place on the audio clock this many seconds ahead: less would leave the first samples to chance. */
const MARGIN = 0.02;
/** It is placed as soon as the pictures are this close to its second 0. */
const LEAD = 0.25;
/** Pictures that run ahead of the music by more than this have jumped (somebody skipped the slow motion). Seconds. */
const JUMP = 0.3;
/** Seconds of: the change of place after a jump, the first entrance, the return from the pause menu, and the way out into it. */
const CROSS = 0.08, RISE = 0.01, BACK = 0.15, HOLD = 0.12;
/** Nobody starts the song for its last second. */
const LATE = 1;
/** What an MP3 decoder that does not read the tag of the encoder leaves before the first sample: 1105 samples at 48 kHz. */
const PADDING = 1105 / 48000;
/** Way out: in this share of the fade the song falls to this level. There the song of the menu comes in, and the rest goes under it. */
const DOOR = { share: 0.48, level: 0.3 } as const;

interface Voice { source: AudioBufferSourceNode; amp: GainNode; at: number; second: number }

/**
 * The song of the champions. The pictures of the ceremony are written on its seconds, so it says at any moment which one is heard, and it
 * plays once: from the second that the pictures have when it can begin to its own end, over the results.
 *
 * ```ts
 * song.follow(frame.ceremony);       // every frame: begins, and changes its place when the pictures jump ahead
 * const second = song.heard;         // what is in the loudspeakers now
 * ```
 */
export class ChampionSong {
  private readonly out: GainNode;
  private voice: Voice | null = null;
  private over = false;
  private started = false;
  private gain = 0;

  constructor(private readonly ctx: AudioContext, mixer: Mixer, private readonly library: Library) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(mixer.input('music'));
  }

  /** Has it sounded in this ceremony? */
  get begun(): boolean { return this.started; }
  /** Second of the song that leaves the engine now, null when it does not play. Negative while it waits for its place. */
  get position(): number | null { return this.voice && this.voice.second + this.ctx.currentTime - this.voice.at; }
  /** Second of the song in the loudspeakers, null when there is none. */
  get heard(): number | null {
    const second = this.position;
    return second === null || second < this.latency ? null : second - this.latency;
  }

  playing(name: FileName): boolean { return name === CHAMPION && this.voice !== null; }

  /** Level in the mix. */
  setLevel(gain: number): void {
    if (Math.abs(gain - this.gain) < 0.004) return;
    this.gain = gain;
    if (this.voice) this.out.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.4);
    else { this.out.gain.cancelScheduledValues(0); this.out.gain.setValueAtTime(gain, this.ctx.currentTime); }
  }

  /** The pictures are at this second of the song, null when there is no ceremony. Pictures that fall behind catch up by themselves. */
  follow(second: number | null): void {
    if (second === null || this.over) return;
    const here = this.position;
    if (here !== null) { if (second - (here - this.latency) > JUMP) this.seat(second, CROSS); return; }
    if (second >= -LEAD && second < trackInfo(CHAMPION).length - LATE) this.seat(second, this.started ? BACK : RISE);
  }

  /** The pause menu: out at once, and `follow` brings it back where the pictures have stayed. */
  hold(): void { this.drop(HOLD); }

  /** The results are left. Returns the seconds after which there is room for another song: 0 when nothing was sounding. */
  leave(): number {
    const { fade = 0 } = trackInfo(CHAMPION);
    const sounding = this.voice !== null;
    this.drop(fade, true);
    this.over = false;
    this.started = false;
    return sounding ? fade * DOOR.share : 0;
  }

  dispose(): void { this.drop(0); this.out.disconnect(); }

  /** Seconds between the engine and the ear, as far as the browser knows. */
  private get latency(): number { return Math.min(0.5, this.ctx.outputLatency || this.ctx.baseLatency || 0); }

  private seat(second: number, rise: number): void {
    const buffer = this.library.track(CHAMPION);
    if (!buffer) return;
    this.drop(rise);
    const { start, length } = trackInfo(CHAMPION);
    const source = this.ctx.createBufferSource(), amp = this.ctx.createGain();
    source.buffer = buffer;
    source.connect(amp).connect(this.out);
    // What leaves the engine at `at` is heard one latency later: by then the pictures are there.
    let at = this.ctx.currentTime + MARGIN, from = second + MARGIN + this.latency;
    if (from < 0) { at -= from; from = 0; }
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(1, at + rise);
    const voice: Voice = { source, amp, at, second: from };
    source.onended = () => { amp.disconnect(); if (this.voice === voice) { this.voice = null; this.over = true; } };
    source.start(at, start + from + (buffer.duration > length + PADDING / 2 ? PADDING : 0));
    this.voice = voice;
    this.started = true;
  }

  private drop(fade: number, open = false): void {
    const { voice } = this;
    if (!voice) return;
    this.voice = null;
    const now = this.ctx.currentTime, { gain } = voice.amp, from = gain.value;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(from, now);
    if (open) gain.linearRampToValueAtTime(from * DOOR.level, now + fade * DOOR.share);
    gain.linearRampToValueAtTime(0, now + fade);
    voice.source.stop(now + fade);
  }
}
