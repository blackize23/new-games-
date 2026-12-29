/**
 * Every gameplay number that affects feel or balance. Owner: agents 08/09/10.
 * Animation timing depends on run.*, strike.* and dive.*: keep clip-spec.md in sync.
 */
export const TUNING = {
  run: {
    /** Seconds from start of the run-up to the plant foot landing. */
    time: 1.2,
    /** Playback multiplier applied to the rest of the run after an early release. */
    rushScale: 1.35,
    /** Duration of the stutter feint, frozen at this run01. */
    stutterTime: 0.42,
    stutterWindow: [0.25, 0.8] as [number, number],
  },
  strike: {
    /** Seconds from plant to boot-ball contact. */
    lead: 0.2,
    followTime: 0.9,
  },
  meter: {
    /** run01 at which the meter starts filling; it reaches 1.15 at run01 = 1. */
    startAt: 0.08,
    max: 1.15,
    sweet: [0.84, 0.96] as [number, number],
    perfectHalfWidth: 0.03,
    feintSweetScale: 0.7,
  },
  dive: {
    /** Crouch before take-off. */
    load: 0.1,
    /** Seconds from take-off to full extension for a full-width dive. */
    extendTime: 0.34,
    landTime: 0.3,
  },
} as const;
