/**
 * Every number that shapes how the ball and the net feel. Owner: agent 07.
 * Units: SI, forces and stiffnesses expressed per kilogram of ball (accelerations).
 */
export const PHYSICS = {
  gravity: 9.81,
  air: {
    /** Quadratic drag, 1/m. A real ball is ~0.013; slightly slicker so hard shots stay punchy. */
    drag: 0.0095,
    /** Magnus acceleration = magnus · (spin × velocity). ~1.3× a real ball: 60 rad/s is a visible banana. */
    magnus: 0.0078,
    /** Exponential spin decay in the air, 1/s. */
    spinDecay: 0.45,
  },
  /** Moment of inertia of a hollow sphere is `inertia · m · r²`. */
  inertia: 2 / 3,
  ground: {
    restitution: 0.6,
    friction: 0.34,
    /** Vertical speeds below this stop bouncing and start rolling, m/s. */
    restSpeed: 0.45,
    /** Rolling resistance: constant part (m/s²) and speed-proportional part (1/s). */
    roll: 0.85,
    rollDrag: 0.22,
    /** Decay of spin around the vertical axis while touching grass, 1/s. */
    twistDecay: 3,
  },
  post: { restitution: 0.68, friction: 0.22 },
  /** Contact with characters when gameplay does not override the response. */
  body: { restitution: 0.42, friction: 0.35, muteTime: 0.08 },
  boards: { z: -7.5, thickness: 0.08, height: 1.0, halfWidth: 26, restitution: 0.42, friction: 0.4 },
  /** Soft outer limits so a stray ball never leaves the set. */
  bounds: { halfWidth: 24, back: -11.5, front: 36, restitution: 0.15, friction: 0.5 },
  net: {
    /** Undamped angular frequency of a deep central pocket, rad/s. Higher = shallower bulge and quicker stop. */
    frequency: 11,
    /** Extra stiffness share when the pocket is fully stretched. */
    hardening: 0.9,
    dampingRatio: 0.62,
    /** Deepest bulge (ball surface past the resting net), m. */
    maxBulge: 0.92,
    /** Bulge available right at a pinned edge and its growth per metre away from it. */
    edgeBulge: 0.24,
    edgeSlope: 1.15,
    /** Metres a ball may lean out over the ground pegs per metre of height, and how far inside of them it stays when low. */
    pegLean: 0.9,
    pegMargin: 0.02,
    /** Pocket depth used for the stiffness where there is hardly any pocket, m. */
    tightest: 0.06,
    /** How much stiffer shallow pockets near the edges are: 0 = as soft as the middle, 1 = in proportion. */
    edgeStiffness: 0.55,
    /** Deepest dent made by a ball that comes from outside, m. */
    maxBulgeOutside: 0.3,
    /** Fastest speed at which the relaxing net hands the ball back, m/s. */
    release: 0.65,
    /** Bounce of a ball that dropped out of the net: the slack mesh on the grass deadens it. */
    floorRestitution: 0.45,
    /** Friction coefficient of the mesh around the ball. */
    grip: 0.8,
    spinDecay: 9,
    /** Slower touches are silent, m/s. */
    eventSpeed: 0.8,
    /** The net must be free this long before it reports another touch, s. */
    eventGap: 0.25,
  },
  /** A ball slower than this (m/s) for `settleTime` seconds is settled. */
  settleSpeed: 0.06,
  settleTime: 0.2,
  /** Ground contacts slower than this (m/s) are not reported. */
  bounceEventSpeed: 0.5,
} as const;

/** Cloth numbers of the visible net (NetSim). Forces per kilogram of net. */
export const NET_CLOTH = {
  /** Mesh size in metres per detail level. */
  cell: { 1: 0.24, 2: 0.16 },
  /** Longest solver slice, s. */
  maxSlice: 1 / 240,
  /** Pull that shapes the hanging net. Light, so the mesh hangs within a hand of the planes the ball collides with. */
  gravity: 3.4,
  /** Thread length over straight distance while hanging: gives the mesh its scallops. */
  slack: 1.004,
  /** Extra thread length once hung; the mesh only bites after this much stretch, which makes waves soft and wide. */
  looseness: 1.01,
  /** Thread elasticity, s² (XPBD compliance at unit node mass). */
  compliance: 1.2e-5,
  /** Spring that brings every knot back to its resting place, rad/s. */
  memory: 4,
  /** Stiffer guide rope along the crest between roof and back, rad/s. */
  crestMemory: 7,
  /** How fast ripples run across the mesh, m/s. */
  rippleSpeed: 2.6,
  /** Air damping, 1/s. */
  damping: 1.15,
  /** Smoothing of speed differences between neighbours, 1/s. */
  weave: 5,
  /** Share of the ball's sliding motion taken by the knots it touches, per slice. */
  drag: 0.3,
  /** Clearance between thread centre and ball surface, m. */
  skin: 0.012,
  /** Width of the pocket around the ball in cells, so it never pokes through the mesh. */
  pocket: 0.8,
  /** Acceleration of full wind, m/s². */
  wind: 3.2,
  /** Mean kinetic plus elastic energy per knot (J/kg) under which the net sleeps. */
  sleep: 2e-7,
} as const;
