/**
 * Every gameplay number that affects feel or balance. Owner: agents 08/09/10.
 * Animation timing depends on run.*, strike.* and dive.*: keep clip-spec.md in sync.
 * AI numbers live in src/ai/difficulty.ts.
 */
export const TUNING = {
  /**
   * What the eight attributes do. Every formula gives its base number at `mid`, the average of the league; a gain is the
   * relative change per 100 points, so 45 → 95 moves a number by half its gain. Balance: GAME_DESIGN.md §3.
   */
  skill: {
    mid: 72,
    /** Flight time. */
    power: { flight: -0.7 },
    /** Dispersion and width of the sweet zone. */
    accuracy: { sigma: -1.3, sweet: 1 },
    /** Spin of a late change of side, natural curl of the inside foot, what the change costs in pace and precision, and how late the hips betray it. */
    curve: { spin: 1.4, natural: 1.6, turn: -2.4, disguise: 1.8 },
    /** Hand speed, last correction of the hands, fastest ball that sticks, strength of the hands, and delay of an AI decision. */
    reflexes: { hands: 0.9, correction: 0.7, grip: 0.6, strength: 0.7, reaction: -0.8 },
    /** Arm, side leap, last stretch of the hands and size of the gloves. */
    reach: { arm: 0.2, launch: 0.7, stretch: 1.1, glove: 0.5 },
    /** Error of an AI reading the body, its faith in hunches, and radius of the landing marker of a human. */
    reading: { error: -1.6, hunch: -1.2, marker: -1.5 },
    /** Chance that an AI keeper buys a feint. */
    composure: { bite: -2 },
  },
  /**
   * What THE PRESSURE SYSTEM does to a kick. For everybody the sweet zone gets narrower, and the ring shows it before it
   * matters. The sway is only for rivals: the controls of a person stay exact, and the ball goes where the reticle is released.
   */
  nerves: {
    /** Nervousness for composure 0 and 100. */
    calm: [1.35, 0.05] as [number, number],
    /** Share of the sweet zone lost at full pressure and nervousness 1, and the least that is ever left. */
    sweet: 0.65,
    sweetFloor: 0.58,
    /** Sway of a rival's reticle in metres at full pressure and nervousness 1, the pressure where it starts, its rates in Hz and vertical share. */
    sway: 0.24,
    swayFrom: 0.3,
    swayRate: [0.55, 1.15] as [number, number],
    swayY: 0.6,
    /** The sway never carries a safe reticle closer to the frame than this. */
    swayInset: 0.25,
    /** Extra radius of a human keeper's landing marker at full pressure and nervousness 1. */
    marker: 0.9,
  },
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
    steps: [0.167, 0.363, 0.558, 0.754, 1] as readonly number[],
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
  /** What tells a tap from a hold and a pointer from a camera. Real seconds. */
  input: {
    /** People finish a double tap within this time (Android waits as long for the second one): a press this soon after a skip has to outlast it before it moves anything. */
    echo: 0.3,
    /** After a pause a hold has to last this long before the run goes on. Longer than a tap, shorter than a doubt. */
    hold: 0.2,
    /** A waiting mouse places the reticle while the camera arrives at the kick (a blend of 0.55 s). From then on only its own movement does. */
    settle: 0.6,
    /** Metres under the goal line, as the reticle sees it, from which a release is a panenka. */
    panenkaDepth: 0.12,
    /** Speed of the reticle with the arrow keys, m/s: sideways and up. */
    keySpeed: [6.2, 3.72] as [number, number],
    /** The aim floats this far above a finger (NDC), so that the thumb does not hide it. */
    touchLift: 0.12,
  },
  shot: {
    /** Seconds to a corner per timing: [start of the band, end of the band]. */
    flight: {
      soft: [1.06, 0.86] as [number, number],
      good: [0.79, 0.64] as [number, number],
      perfect: 0.55,
      overhit: [0.53, 0.49] as [number, number],
      panenka: 1.18,
    },
    /** Flight time factor of a ball driven along the turf and of one lifted to the top corner. */
    pace: { low: 0.92, high: 1.12, lowTo: [0.25, 0.9] as [number, number], highFrom: [1.3, 2] as [number, number] },
    /** Distance spot → corner the flight times refer to. */
    refDistance: 11.6,
    /** One-sigma error in metres per timing. */
    sigma: { soft: 0.1, good: 0.15, shoulder: 0.06, perfect: 0.03, overhit: 0.8 },
    /** Hard limit of the error of a perfect shot: keeps "≥ 0.25 m inside = on target" true. */
    perfectMaxError: 0.08,
    /** Extra sigma per metre of late aim switch beyond the free part. */
    switchSigma: 0.065,
    switchFree: 0.6,
    /** A body that turns late strikes with less pace: extra flight time per metre of switch, and its limit. */
    switchSlow: 0.05,
    switchSlowMax: 0.28,
    /** High balls are harder to keep down. */
    highSigma: 0.55,
    /** How far an overhit ball rises above the aim, metres at the end of the meter. */
    overRise: [1.5, 3] as [number, number],
    /** Lateral switch that asks for full curl. */
    curlSwitch: 4.5,
    /** Side spin at full curl, rad/s. */
    curlSpin: 69,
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
    noise: [0.12, 0.35] as [number, number],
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
    /** A crouch that waits leaves so that the stretch ends this long before the ball arrives, seconds. */
    early: 0.03,
    /** Fraction of extendTime needed by a dive that hardly leaves the spot. */
    nearExtend: 0.62,
    /** Distance considered full width. */
    fullWidth: 2.9,
    /** Side step gained during the crouch. */
    loadShift: 0.13,
    /** Lateral take-off speed. */
    launch: 6.56,
    launchUpMax: 3.75,
    /** Horizontal speed fades with this time constant after full extension. */
    drift: 0.07,
    /**
     * A caught ball: seconds to fold round it, metres from chest to gloves, how far in front of the line a side dive takes
     * it (the visible body throws itself forward as it falls), and the time constants of that and of the arms coming down.
     */
    hold: { fold: 0.45, front: 0.27, forth: 0.42, forthTime: 0.1, lower: 0.15 },
    /** Chest → glove midpoint at full stretch. */
    arm: 0.906,
    /** Lateral distance where the save stops being a central block and becomes a dive. */
    central: [0.35, 1.15] as [number, number],
    /** In-flight correction of the hands towards the ball: metres and metres/second. */
    adjust: 0.338,
    adjustSpeed: 3.78,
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
    /** Fastest ball that sticks, m/s relative. */
    catchSpeed: 20.8,
    catchOffset: 0.5,
    /** Beyond this offset only the fingers get there. */
    fingertipOffset: 0.74,
    /** A hard ball bursts through a hand that is not behind it: contact offset that still blocks it at these speeds, m/s. */
    burst: { speed: [12, 22] as [number, number], offset: [1, 0.36] as [number, number] },
  },
  assist: {
    /** Extra hand correction for a human keeper, metres. */
    humanAdjust: 0,
    /** A dive told too soon waits in the crouch for a ball that is still far, up to this many seconds. Beyond that, early is early. */
    patience: 0.2,
    /**
     * A chosen spot this near the ball (metres) is a right reading and the body finds it; this far it is a wrong one, and only the
     * `blind` share of the last correction of the hands is left. Errors of height count `height` of what sideways ones do. Reading is
     * what saves: neither arms nor legs grow.
     */
    read: { near: 0.2, far: 0.4, height: 0.4, blind: 0 },
    /** Landing marker: seconds after the strike before it shows, radii at the start and at arrival. */
    landingDelay: 0.05,
    landingRadius: [1.3, 0.3] as [number, number],
    /** Seconds of flight the marker needs to tighten: a hard ball leaves less time to read it. */
    landingTime: 0.6,
    /**
     * Metres from the centre of the marker to the ball (never exact), for a goalkeeper who reads like most and is calm. The same from the
     * first moment to the last: what closes is the circle. Waiting for a truer centre was worth more than going at once on the slow
     * balls of a rookie, and going at once is the good answer.
     */
    landingOffset: [0.42, 0.28] as [number, number],
    /**
     * What training calls a mistake of the goalkeeper: seconds after and before the right moment of the full stretch (the legs hold
     * the crouch for `patience`), and share of the way from `read.near` to `read.far`.
     */
    lesson: { late: 0.02, early: 0.27, miss: 0.5 },
    /** Shortest wait of the rival after the whistle, seconds, the first time a person keeps goal in a match, and in the first match of his life. */
    firstRead: { match: 2.5, newcomer: 3.5 },
    /** "Focus": time scale from the plant foot on, how fast it sets in and how long it lasts after the strike (simulated seconds). */
    focusScale: { rookie: 0.5, pro: 0.56, legend: 0.62 },
    focusIn: 0.08,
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
    after: 0.45,
    /** The same after a save: the picture leaves with the glove on the ball, not with the keeper on the grass. */
    afterSave: 0.18,
    /** The same for the kick that wins a cup, whose picture leaves on the music. */
    champion: { after: 0.85, afterSave: 0.3, max: 4.5 },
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
    /** From this pressure on a kick is lived as one that decides: light, faces and stands change together. */
    decisive: 0.6,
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
    /** The same in goal, where there is a line to read. */
    lesson: 1.9,
    between: 0.25,
    walkup: 0.35,
  },
} as const;
