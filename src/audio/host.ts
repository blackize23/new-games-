/** What the audio engine needs from the outside; replaced by a fake in tests. */
export interface AudioHost {
  /** A new context, or null when the browser has no Web Audio. */
  context(): AudioContext | null;
  /** Samples of a compressed file, at the rate it was made for when the browser can. Leaves `data` untouched. */
  decode(ctx: AudioContext, data: ArrayBuffer, rate: number): Promise<AudioBuffer>;
  /** Bytes of a file of the audio folder. */
  fetch(file: string): Promise<ArrayBuffer>;
  hidden(): boolean;
  /** Visibility of the page changed. Returns the unsubscriber. */
  onVisibility(cb: () => void): () => void;
  /** The player touched something: the only moment a browser lets sound start. Returns the unsubscriber. */
  onGesture(cb: () => void): () => void;
  random(): number;
}

/** Events that iOS and desktop browsers accept as permission to play. */
const GESTURES = ['pointerup', 'touchend', 'keydown', 'click'] as const;

/** Signs that somebody is back in front of the page. */
const RETURNS = ['pageshow', 'focus'] as const;

/** Rate of the files and, on computers, of the whole engine: samples go from the file to the mix untouched. */
const STUDIO_RATE = 44100;
/** Highest rate kept in memory on phones: a third less for the music, and nothing their speakers can tell. */
const POCKET_RATE = 32000;

/** The real browser. Works, silently, where there is none. */
export function browserHost(): AudioHost {
  const page = typeof document === 'undefined' ? null : document;
  const base = `${import.meta.env.BASE_URL}audio/`;
  const pocket = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return {
    context: () => {
      if (typeof AudioContext === 'undefined') return null;
      // Phones keep the rate of their hardware: some of them crackle at any other.
      try { return new AudioContext({ latencyHint: 'interactive', ...(pocket ? {} : { sampleRate: STUDIO_RATE }) }); } catch { /* A browser that refuses the rate may take its own. */ }
      try { return new AudioContext(); } catch { return null; }
    },
    decode: async (ctx, data, rate) => {
      const target = pocket ? Math.min(rate, POCKET_RATE) : rate;
      // A file is decoded at the rate of the context that decodes it: a small one of the right rate keeps its samples small too.
      if (target < ctx.sampleRate) {
        try { return await new OfflineAudioContext(1, 1, target).decodeAudioData(data.slice(0)); } catch { /* Rate not supported here: decode at the rate of the device. */ }
      }
      return ctx.decodeAudioData(data.slice(0));
    },
    fetch: async (file) => {
      const r = await fetch(base + file);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.arrayBuffer();
    },
    hidden: () => page?.hidden ?? false,
    onVisibility: (cb) => {
      page?.addEventListener('visibilitychange', cb);
      // A page that comes back from the cache of the browser, or from under a call, may only say so here.
      for (const type of RETURNS) page?.defaultView?.addEventListener(type, cb);
      return () => {
        page?.removeEventListener('visibilitychange', cb);
        for (const type of RETURNS) page?.defaultView?.removeEventListener(type, cb);
      };
    },
    onGesture: (cb) => {
      for (const type of GESTURES) page?.addEventListener(type, cb, { passive: true });
      return () => { for (const type of GESTURES) page?.removeEventListener(type, cb); };
    },
    random: Math.random,
  };
}
