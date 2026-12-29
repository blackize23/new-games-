/**
 * Every gameplay number that affects feel or balance. Owner: agents 08/09/10.
 * Animation timing depends on run.*, strike.* and dive.*: keep clip-spec.md in sync.
 * AI numbers live in src/ai/difficulty.ts.
 */
export const TUNING = {
  run: {
    /** Seconds from start of the run-up to the plant foot landing. */
    time: 1.2,
    /** Playback multiplier applied to the rest of the run after an early release. */
    rushScale: 1.35,
    /** Fastest the rest of the run may be played after a very early release. */
    rushMax: 2.6,
    /** The rest of the run after a release tries to fit in this many seconds. */
    rushTarget: 0.2,
    /** Seconds the stride needs to change rhythm. */
    rushEase: 0.02,
    /** Duration of the stutter feint, frozen at this run01. */
    stutterTime: 0.42,
    stutterWindow: [0.25, 0.8] as [number, number],
    /** run01 of each footfall. */
    steps: [0.17, 0.36, 0.54, 0.71, 0.87, 1] as readonly number[],
    /** Right-footed start and plant positions (x mirrored for left-footed kickers). */
    from: { x: 1.55, z: 14.1 },
    plant: { x: 0.27, z: 11.02 },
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
    /** Below this a release is a soft, placed shot. */
    soft: 0.55,
    sweet: [0.84, 0.96] as [number, number],
    /** Width of the forgiving shoulder on both sides of the sweet zone: no cliff between perfect and not. */
    perfectHalfWidth: 0.03,
    feintSweetScale: 0.7,
    /** Meter lost while stuttering, so freezing inside the sweet zone is not free. */
    feintRecoil: 0.12,
  },
  aim: {
    /** The reticle may leave the frame by this much: missing is allowed. */
    marginX: 0.9,
    marginY: 0.8,
    /** Aim assist keeps the reticle this far inside the frame. */
    assistInset: 0.24,
  },
  shot: {
    /** Seconds to a corner per timing: [start of the band, end of the band]. */
    flight: {
      soft: [1.06, 0.86] as [number, number],
      good: [0.79, 0.64] as [number, number],
      perfect: 0.55,
      overhit: [0.5, 0.45] as [number, number],
      panenka: 1.18,
    },
    /** Distance spot → corner the flight times refer to. */
    refDistance: 11.6,
    /** Effect of the power attribute on flight time, ± around 70. */
    powerGain: 0.16,
    /** One-sigma error in metres per timing. */
    sigma: { soft: 0.12, good: 0.17, shoulder: 0.07, perfect: 0.03, overhit: 0.5 },
    /** Hard limit of the error of a perfect shot: keeps "≥ 0.25 m inside = on target" true. */
    perfectMaxError: 0.08,
    /** Extra sigma per metre of late aim switch beyond the free part. */
    switchSigma: 0.05,
    switchFree: 0.6,
    /** A body that turns late strikes with less pace: extra flight time per metre of switch, and its limit. */
    switchSlow: 0.05,
    switchSlowMax: 0.28,
    /** High balls are harder to keep down. */
    highSigma: 0.55,
    /** How far an overhit ball rises above the aim, metres at the end of the meter. */
    overRise: [0.44, 2.3] as [number, number],
    /** Lateral switch that asks for full curl. */
    curlSwitch: 4.5,
    /** Side spin at full curl, rad/s, for curve = 0 and curve = 100. */
    curlSpin: [44, 80] as [number, number],
    /** Natural inside-foot curl for placed shots, rad/s. */
    naturalCurl: 7,
    topSpin: { power: 14, low: 4, high: -4, panenka: -16 },
    lowBelow: 0.55,
    highAbove: 1.65,
    panenka: { xScale: 0.35, xMax: 0.85, y: { soft: 1.05, good: 1.4, perfect: 1.6, overhit: 2.3 }, sigmaX: 0.12, sigmaY: { soft: 0.18, good: 0.16, perfect: 0.05, overhit: 0.3 } },
  },
  tell: {
    /** The body shows the aim of this many seconds ago… */
    delay: 0.3,
    /** …through this low-pass. */
    tau: 0.17,
    /** Neutral stance before the run. */
    neutral: { x: 0, y: 1 },
    /** Noise amplitude in metres for composure 0 and 100. */
    noise: [0.3, 0.8] as [number, number],
    /** Correlation time of the noise. */
    noiseTau: 0.45,
  },
  dive: {
    /** Crouch before take-off. */
    load: 0.1,
    /** Seconds from take-off to full extension for a full-width dive. */
    extendTime: 0.34,
    landTime: 0.3,
  },
  keeper: {
    shuffleRange: 1.1,
    shuffleSpeed: 2.3,
    shuffleAccel: 14,
    stance: { chestY: 1.05, chestZ: 0.08, handY: 0.95, handZ: 0.42 },
    /** Fraction of extendTime needed by a dive that hardly leaves the spot. */
    nearExtend: 0.62,
    /** Distance considered full width. */
    fullWidth: 2.9,
    /** Side step gained during the crouch. */
    loadShift: 0.13,
    /** Lateral take-off speed for reach 0 and 100. */
    launch: [5.7, 6.9] as [number, number],
    launchUpMax: 3.75,
    /** Horizontal speed fades with this time constant after full extension. */
    drift: 0.07,
    /** Chest → glove midpoint at full stretch for reach 0 and 100. */
    arm: [0.82, 0.94] as [number, number],
    /** Lateral distance where the save stops being a central block and becomes a dive. */
    central: [0.35, 1.15] as [number, number],
    /** In-flight correction of the hands towards the ball: metres and metres/second at reflexes 0 and 100. */
    adjust: [0.18, 0.4] as [number, number],
    adjustSpeed: [2.2, 4.4] as [number, number],
    /** Corrections start when the ball is this close in time. */
    adjustWindow: 0.26,
    /** Standing hands react a bit wider than flying hands. */
    adjustSet: 1.35,
    gloveHalfSpan: 0.12,
    gloveRadius: 0.1,
    forearmRadius: 0.065,
    torsoRadius: 0.18,
    headRadius: 0.13,
    legRadius: 0.085,
    legLength: 0.86,
    /** Fastest ball that sticks, m/s relative, for reflexes 0 and 100. */
    catchSpeed: [15, 23] as [number, number],
    catchOffset: 0.5,
    /** Beyond this offset only the fingers get there. */
    fingertipOffset: 0.74,
  },
  assist: {
    /** Extra hand correction for a human keeper, metres. */
    humanAdjust: 0.02,
    /** Landing marker: seconds after the strike before it shows, radii at the start and at arrival. */
    landingDelay: 0.05,
    landingRadius: [1.25, 0.2] as [number, number],
    /** Offset of the marker centre as a fraction of its radius (never exact). */
    landingBias: 0.62,
    /** "Focus": time scale right after the strike and how long it lasts (simulated seconds). */
    focusScale: 0.55,
    focusHold: 0.3,
  },
  outcome: {
    /** No kick lasts longer than this after the strike. */
    maxFlight: 3.5,
    /** A rebound past this distance and moving away is over. */
    clearZ: 0.85,
    topCorner: { x: 0.85, y: 0.7 },
  },
  flow: {
    intro: 3.2,
    walkup: 1.6,
    reaction: 2.2,
    replayMax: 3.6,
    between: 0.7,
    final: 4,
    trophy: 9,
    /** Taps cannot skip a reaction or replay before this. */
    skipGuard: 0.4,
    /** Pressure moves towards its target with this time constant. */
    pressureTau: 0.7,
    kicksEach: 5,
  },
  replay: {
    hz: 60,
    seconds: 9,
    /** Window around the key moment, simulated seconds. */
    before: 1.05,
    after: 0.75,
    /** Speeds far from and at the key moment. */
    speed: [0.8, 0.32] as [number, number],
    /** Seconds around the key moment that play slowly. */
    slowRadius: 0.24,
  },
  pressure: {
    base: 0.1,
    stakes: 0.24,
    progress: 0.2,
    matchPoint: 0.3,
    bothMatchPoint: 0.08,
    suddenDeath: 0.2,
    suddenDeathRound: 0.035,
    streak: 0.035,
    close: 0.07,
  },
  training: {
    targets: 3,
    radius: [0.42, 0.24] as [number, number],
    points: [100, 250] as [number, number],
    speed: 0.55,
    lifeTime: 0.35,
    comboStep: 0.25,
    comboMax: 4,
    goalPoints: 50,
    savePoints: 100,
    bestSavePoints: 200,
    reaction: 1.1,
    between: 0.25,
    walkup: 0.35,
  },
} as const;
