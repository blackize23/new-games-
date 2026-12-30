/** What the audio engine needs from the outside; replaced by a fake in tests. */
export interface AudioHost {
  /** A new context, or null when the browser has no Web Audio. */
  context(): AudioContext | null;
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

/** The real browser. Works, silently, where there is none. */
export function browserHost(): AudioHost {
  const page = typeof document === 'undefined' ? null : document;
  const base = `${import.meta.env.BASE_URL}audio/`;
  return {
    context: () => {
      try { return typeof AudioContext === 'undefined' ? null : new AudioContext({ latencyHint: 'interactive' }); } catch { return null; }
    },
    fetch: async (file) => {
      const r = await fetch(base + file);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.arrayBuffer();
    },
    hidden: () => page?.hidden ?? false,
    onVisibility: (cb) => {
      page?.addEventListener('visibilitychange', cb);
      return () => page?.removeEventListener('visibilitychange', cb);
    },
    onGesture: (cb) => {
      for (const type of GESTURES) page?.addEventListener(type, cb, { passive: true });
      return () => { for (const type of GESTURES) page?.removeEventListener(type, cb); };
    },
    random: Math.random,
  };
}
