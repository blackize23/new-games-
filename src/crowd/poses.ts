/**
 * Body language of the stands. A pose says where the hands are, how the trunk leans and whether the person stands; the rig
 * (`rig.ts`) solves the rest. The same table feeds the vertex shader and the sprite baker.
 */

/** Hand target as [away from the midline, up from the shoulders, forward], m. */
export type Hand = readonly [number, number, number];

/** One pose. */
export interface Pose {
  right: Hand;
  left: Hand;
  /** Elbows: 0 = hanging down, 1 = pointing outwards. */
  flare: number;
  /** 0 = sitting, 1 = on their feet. */
  stand: number;
  /** Trunk forwards and sideways, rad. */
  lean: number;
  roll: number;
  /** Head: down is positive, and tilt to the side, rad. */
  nod: number;
  tilt: number;
}

const both = (hand: Hand, rest: Partial<Pose> = {}): Pose => ({ right: hand, left: hand, flare: 0, stand: 1, lean: 0, roll: 0, nod: 0, tilt: 0, ...rest });

/** Every pose by name. */
export const POSES = {
  sit: both([0.13, -0.34, 0.34], { stand: 0, lean: 0.08 }),
  sitCross: both([-0.09, -0.2, 0.2], { stand: 0, lean: -0.06, tilt: 0.06 }),
  sitLean: both([0.02, -0.12, 0.27], { stand: 0, lean: 0.42, nod: -0.32, flare: 0.15 }),
  sitClap: both([0.02, -0.12, 0.33], { stand: 0, lean: 0.1 }),
  sitClapOpen: both([0.2, -0.12, 0.3], { stand: 0, lean: 0.06 }),
  sitCrushed: both([0.07, 0.15, 0.24], { stand: 0, lean: 0.62, nod: 0.5, flare: 0.1 }),
  stand: both([0.25, -0.49, 0.07]),
  cross: both([-0.09, -0.19, 0.19], { lean: -0.05, nod: 0.04 }),
  clap: both([0.02, -0.05, 0.34], { lean: 0.03 }),
  clapOpen: both([0.23, -0.04, 0.3], { lean: 0, nod: -0.05 }),
  clapHigh: both([0.02, 0.62, 0.14], { flare: 0.7, nod: -0.15 }),
  clapHighOpen: both([0.32, 0.6, 0.12], { flare: 0.8, nod: -0.12 }),
  // Out of reach on purpose: the rig stretches the arms as far as they go.
  arms: both([0.33, 0.68, 0.03], { flare: 0.7, lean: -0.06, nod: -0.24 }),
  vee: both([0.55, 0.62, 0.07], { flare: 0.7, lean: -0.12, nod: -0.32 }),
  fist: { ...both([0.25, 0.68, 0.08], { flare: 0.6, lean: -0.05, nod: -0.18, roll: 0.06 }), left: [0.26, -0.18, 0.22] },
  pump: both([0.2, -0.02, 0.33], { flare: 0.5, lean: 0.16, nod: -0.2 }),
  headHold: both([0.15, 0.43, 0.02], { flare: 1, lean: -0.1, nod: -0.14 }),
  mouth: both([0.03, 0.07, 0.25], { flare: 0.02, lean: 0.12, nod: 0.05 }),
  slump: both([0.2, -0.5, 0.12], { lean: 0.3, nod: 0.62 }),
  point: { ...both([0.12, 0.1, 0.5], { lean: 0.12, roll: -0.05 }), left: [0.25, -0.45, 0.1] },
  jeer: both([0.27, 0.16, 0.42], { flare: 0.5, lean: 0.14 }),
  jeerDown: both([0.42, -0.08, 0.32], { flare: 0.4, lean: 0.02, nod: 0.06 }),
  scarf: both([0.44, 0.62, 0.08], { flare: 0.9, nod: -0.08 }),
  phone: { ...both([0.05, 0.24, 0.36], { flare: 0.2, nod: -0.06 }), left: [0.07, 0.13, 0.33] },
  hug: both([0.5, 0.0, -0.07], { flare: 0.8 }),
  pray: both([0.012, -0.03, 0.22], { flare: 0.25, lean: 0.12, nod: 0.34 }),
  hide: both([0.045, 0.17, 0.21], { flare: 0.12, lean: 0.14, nod: 0.3 }),
  heavens: both([0.52, 0.06, 0.26], { flare: 0.1, lean: -0.16, nod: -0.4 }),
  bent: both([0.13, -0.4, 0.36], { flare: 0.5, lean: 0.78, nod: 0.3 }),
  /** Hands on the rail in front, weight on the arms. */
  rail: both([0.29, -0.2, 0.21], { flare: 0.6, lean: 0.34, nod: -0.24 }),
  /** Telling a story to whoever is next to them. */
  chat: { ...both([0.2, -0.13, 0.36], { flare: 0.2, lean: 0.05, nod: 0.02, tilt: 0.1 }), left: [0.17, -0.47, 0.05] },
  relief: { ...both([0.03, -0.12, 0.17], { flare: 0.5, lean: -0.14, nod: -0.42 }), left: [0.24, -0.36, 0.06] },
} as const satisfies Record<string, Pose>;

/** Name of a pose. */
export type PoseName = keyof typeof POSES;

/** Order of the poses in uniforms and atlas. */
export const POSE_NAMES = Object.keys(POSES) as PoseName[];

/** Position of a pose in that order. */
export const poseIndex = (name: PoseName): number => POSE_NAMES.indexOf(name);

/** Numbers per pose in `packPoses`. */
export const POSE_STRIDE = 12;

/** Poses as three vec4 each: right hand + flare, left hand + stand, lean + roll + nod + tilt. */
export function packPoses(): Float32Array {
  const out = new Float32Array(POSE_NAMES.length * POSE_STRIDE);
  POSE_NAMES.forEach((n, i) => {
    const p: Pose = POSES[n];
    out.set([...p.right, p.flare, ...p.left, p.stand, p.lean, p.roll, p.nod, p.tilt], i * POSE_STRIDE);
  });
  return out;
}
