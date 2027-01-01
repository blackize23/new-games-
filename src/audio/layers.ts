import { CHAMPION, isSong, TRACK_NAMES, trackInfo, type FileName, type Library, type TrackName } from './library';
import type { LayerGains } from './mix';
import type { Mixer } from './mixer';
import { Song } from './song';

/** Everything of the match lives on one bar grid (100 BPM), so songs, stamps and score are always in time with each other. */
const onGrid = (name: TrackName): boolean => name.startsWith('bed_') || name.startsWith('crowd_');
/** Seconds a silent layer keeps running before its source is stopped. */
const LINGER = 2.5;
/** A piece that waits for its beat gets its place on the audio clock this many seconds before it: no slow picture can make it miss the bar. */
const AHEAD = 3;
/** Where a piece goes and its fade constant: music breathes, the stands react, and the air belongs to nobody: no focus and no ducking takes it away. */
const DESK = { music: ['music', 0.35], bed: ['music', 0.4], crowd: ['loops', 0.28], air: ['sfx', 0.6] } as const;

interface Layer { name: TrackName; amp: GainNode; song: Song | null; source: AudioBufferSourceNode | null; target: number; silentAt: number; done: boolean; tau: number; fade: number }

/** Long pieces: started when they are needed, cross-faded, stopped when nobody hears them. */
export class Layers {
  private readonly list: Layer[];
  /** Start of bar one of the match grid. */
  private epoch = -1;
  private readonly holds = new Map<TrackName, number>();

  constructor(private readonly ctx: BaseAudioContext, mixer: Mixer, private readonly library: Library) {
    // The song of the champions follows the pictures of the ceremony instead: see champion.ts.
    this.list = TRACK_NAMES.filter((name) => name !== CHAMPION).map((name) => {
      const amp = ctx.createGain();
      amp.gain.value = 0;
      const [bus, tau] = DESK[name.split('_')[0] as keyof typeof DESK];
      amp.connect(mixer.input(bus));
      return { name, amp, song: isSong(name) ? new Song(ctx, library, name, amp) : null, source: null, target: 0, silentAt: 0, done: false, tau, fade: trackInfo(name).fade ?? 0 };
    });
  }

  /** Do not start a piece before a moment of the audio clock. */
  hold(name: TrackName, until: number): void { this.holds.set(name, until); }

  /** Is the piece being played? */
  playing(name: FileName): boolean { return this.list.some((l) => (l.song ? l.song.uses(name) : l.name === name && l.source !== null)); }

  /** Move every layer towards its target gain; a piece that is not here yet joins when it arrives. */
  apply(gains: Readonly<LayerGains>): void {
    const now = this.ctx.currentTime;
    for (const l of this.list) {
      const want = gains[l.name];
      if (want > 0) {
        l.silentAt = now;
        const at = this.holds.get(l.name) ?? 0;
        if (!this.sounding(l) && !l.done && now + AHEAD >= at) this.start(l, Math.max(now, at));
      } else {
        l.done = false;
        if (this.sounding(l) && now - l.silentAt > LINGER) this.stop(l);
      }
      l.song?.follow();
      if (Math.abs(want - l.target) < 0.004 && want !== 0) continue;
      if (want === l.target) continue;
      const entering = l.target === 0;
      l.target = want;
      if (l.fade > 0 && (entering || want === 0)) this.cut(l, want, now);
      else l.amp.gain.setTargetAtTime(want, now, l.tau);
    }
  }

  dispose(): void { for (const l of this.list) { this.stop(l); l.amp.disconnect(); } }

  /** A piece with a beginning and an end: it enters whole, and leaves in a straight line after which its source is over. */
  private cut(l: Layer, want: number, now: number): void {
    const { gain } = l.amp;
    const from = gain.value;
    gain.cancelScheduledValues(now);
    if (want > 0) { gain.setValueAtTime(want, now); return; }
    gain.setValueAtTime(from, now);
    gain.linearRampToValueAtTime(0, now + l.fade);
    l.source?.stop(now + l.fade);
  }

  private sounding(l: Layer): boolean { return l.source !== null || (l.song?.playing ?? false); }

  private start(l: Layer, now: number): void {
    if (l.song) { l.song.start(now); return; }
    const buffer = this.library.track(l.name as FileName);
    // `stock` has asked for it already, in the right order.
    if (!buffer) return;
    const info = trackInfo(l.name);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(l.amp);
    let offset = info.start;
    if (info.loop) {
      // The file repeats itself beyond both ends, so this window is seamless whatever padding the decoder left.
      source.loop = true;
      source.loopStart = info.start;
      source.loopEnd = info.start + info.length;
      if (onGrid(l.name)) {
        if (this.epoch < 0) this.epoch = now;
        offset += (now - this.epoch) % info.length;
      }
    } else source.onended = () => { if (l.source === source) { l.source = null; l.done = true; source.disconnect(); } };
    source.start(now, offset);
    l.source = source;
  }

  private stop(l: Layer): void {
    l.song?.stop();
    if (!l.source) return;
    l.source.onended = null;
    l.source.stop();
    l.source.disconnect();
    l.source = null;
  }
}
