/** Runtime footballer: stateless pose application on top of the baked clips. */
import * as THREE from 'three';
import type { CharacterActor } from '../engine/viewContracts';
import type { CharacterLook, CharacterPose, QualitySettings } from '../core/contracts';
import { BALL } from '../core/constants';
import { Armpit } from './armpit';
import { EXPRESSIONS } from './assets';
import type { CharacterAssets, ExpressionKey } from './assets';
import { rotateWorld, setWorldQuat, twoBoneIK, worldPos, worldQuat } from './ik';
import { CharacterBody } from './look';

/** Limits and distances of the procedural layers. */
const RIG = {
  headYaw: 1.15, headPitchUp: 0.55, headPitchDown: 0.75, neckShare: 0.38,
  eyeYaw: 0.42, eyePitch: 0.26,
  /** Wrist to centre of the palm, metres. */
  palm: 0.085, palmGlove: 0.098,
  /** Palm centre to ball surface. */
  palmDepth: 0.022, palmDepthGlove: 0.036,
  /** Breaths of a calm and of a nervous player, radians per second. */
  breathe: 1.55, breatheFast: 3.25,
  /** Seconds. A blink starts somewhere in the middle of every slot, so two are never closer than 2.6 s nor further than 4.8 s. */
  blinkEvery: 3.7, blinkLength: 0.14, swallowEvery: 5.3, swallowLength: 0.55,
  /** Nervous eyes jump to the side and back: seconds between jumps, and their size in radians. */
  dartEvery: 0.62, dartYaw: 0.17, dartPitch: 0.06,
} as const;

/**
 * Where the instep is, as a share of the way from the ankle to the toes: the point that meets `CharacterPose.footTarget`.
 * The strike clips are built around the same point (`INSTEP_AT` in tools/blender/build_clips.py; a unit test compares both).
 */
export const INSTEP_AT = 0.62;

const UP = new THREE.Vector3(0, 1, 0);
const v = Array.from({ length: 12 }, () => new THREE.Vector3());
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const m0 = new THREE.Matrix4();
const FOCUS = EXPRESSIONS.indexOf('focus'), SAD = EXPRESSIONS.indexOf('sad');

type Tracked = 'head' | 'handMid' | 'handL' | 'handR' | 'footL' | 'footR' | 'chest';

/** Deterministic hash → 0..1. */
function hash(n: number): number { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }

/** 0..1 of a one-off event that happens once per slot of `every` seconds and lasts `length`; `seed` desynchronises actors. */
function eventAt(time: number, seed: number, every: number, length: number): number {
  const k = Math.floor(time / every);
  return (time - (k + 0.35 + 0.3 * hash(k + seed * 17)) * every) / length;
}

/** How far the lids are closed. Nerves never change it: the eyes are what the camera shows in the moments that matter. */
export function blinkAt(time: number, seed: number): number {
  const t = eventAt(time, seed, RIG.blinkEvery, RIG.blinkLength);
  // Quick to close, shut for an instant, slower to open.
  return t <= 0 || t >= 1 ? 0 : t < 0.34 ? t / 0.34 : t < 0.42 ? 1 : (1 - t) / 0.58;
}

/** Strength of a swallow, 0..1..0. */
function swallowAt(time: number, seed: number): number {
  const t = eventAt(time, seed + 5, RIG.swallowEvery, RIG.swallowLength);
  return t <= 0 || t >= 1 ? 0 : Math.sin(t * Math.PI) ** 2;
}

/** Where nervous eyes have jumped to, -1..1: held still, then a quick jump. */
function dartAt(time: number, seed: number): number {
  const s = time / RIG.dartEvery + seed, k = Math.floor(s);
  const from = hash(k * 1.7 + seed), to = hash((k + 1) * 1.7 + seed);
  // Most of the time the eyes stay on their target.
  const a = from > 0.55 ? from * 4.4 - 3.4 : 0, b = to > 0.55 ? to * 4.4 - 3.4 : 0;
  return a + (b - a) * Math.min((s - k) / 0.08, 1);
}

/**
 * Angles of the current look, in radians. Numbers that travel between functions as plain values are boxed on the heap
 * until the engine inlines them, sixty times a second per actor; through this buffer they never are.
 */
const angles = new Float64Array(6);
const YAW = 0, PITCH = 1, YAW_NOW = 2, PITCH_NOW = 3, DART_YAW = 4, DART_PITCH = 5;

/**
 * Writes heading and elevation of a direction in a frame. With `floor`, targets overhead or slightly behind must not whip
 * the head round: the forward part never falls under 0.35.
 */
function measure(d: THREE.Vector3, side: THREE.Vector3, up: THREE.Vector3, fwd: THREE.Vector3, floor: boolean, at: 0 | 2): void {
  const s = d.x * side.x + d.y * side.y + d.z * side.z, u = d.x * up.x + d.y * up.y + d.z * up.z, f = d.x * fwd.x + d.y * fwd.y + d.z * fwd.z;
  angles[at] = Math.atan2(s, floor && f < 0.35 ? 0.35 : f);
  angles[at + 1] = Math.asin(u < -1 ? -1 : u > 1 ? 1 : u);
}

/** Rotation of `angles[index]` about a unit axis. */
function turnOf(axis: THREE.Vector3, index: number, out: THREE.Quaternion): THREE.Quaternion {
  const h = angles[index]! * 0.5, s = Math.sin(h);
  return out.set(axis.x * s, axis.y * s, axis.z * s, Math.cos(h));
}

/** Bone names per side, spelled out once so posing never builds strings. */
const BONES = {
  L: { hand: 'hand_L', upperArm: 'upperArm_L', foreArm: 'foreArm_L', fingers1: 'fingers1_L', foot: 'foot_L', toes: 'toes_L', upperLeg: 'upperLeg_L', lowerLeg: 'lowerLeg_L' },
  R: { hand: 'hand_R', upperArm: 'upperArm_R', foreArm: 'foreArm_R', fingers1: 'fingers1_R', foot: 'foot_R', toes: 'toes_R', upperLeg: 'upperLeg_R', lowerLeg: 'lowerLeg_R' },
} as const;

/** One footballer on the pitch. */
export class FootballerActor implements CharacterActor {
  readonly object = new THREE.Group();
  private readonly body: CharacterBody;
  private readonly bones: THREE.Bone[];
  private readonly b: Record<string, THREE.Bone> = {};
  private readonly weights = new Float32Array(EXPRESSIONS.length);
  private look: CharacterLook;
  /** Only the high tier draws the detailed model. */
  private readonly strong: boolean;
  private readonly seed: number;
  private readonly armpits: readonly Armpit[];
  /** Bones at the end of a stretch of arm, and where they sit in an arm of natural length. */
  private readonly links: readonly { bone: THREE.Bone; rest: THREE.Vector3 }[];

  /** `onDispose` lets the factory forget the actor, so nothing keeps it alive. */
  constructor(private readonly assets: CharacterAssets, look: CharacterLook, quality: QualitySettings, private readonly onDispose: (gone: FootballerActor) => void) {
    this.strong = quality.tier === 'high';
    const { root, skeleton } = assets.createSkeleton();
    this.bones = skeleton.bones;
    assets.boneNames.forEach((n, i) => { this.b[n] = skeleton.bones[i]!; });
    this.object.name = `footballer:${look.name}`;
    this.object.add(root);
    this.look = look;
    this.seed = hash(look.number * 7.3 + look.name.length * 3.7 + look.skin) * 10;
    this.object.updateMatrixWorld(true);
    this.armpits = (['L', 'R'] as const).map((s) => new Armpit(this.b[`armpit_${s}`]!, this.b[BONES[s].upperArm]!, this.b[`clavicle_${s}`]!));
    this.links = [BONES.L.foreArm, BONES.L.hand, BONES.R.foreArm, BONES.R.hand].map((n) => ({ bone: this.b[n]!, rest: this.b[n]!.position.clone() }));
    this.body = new CharacterBody(assets, skeleton, quality.tier === 'low' ? 1024 : 2048, quality.shadowMapSize > 0);
    this.object.add(this.body.group);
    this.setLook(look);
  }

  setFine(fine: boolean): void { this.body.setFine(fine && this.strong); }

  setLook(look: CharacterLook): void {
    this.look = look;
    this.body.apply(look);
    this.object.scale.setScalar(look.height);
    this.object.updateMatrixWorld(true);
  }

  applyPose(pose: CharacterPose, time: number): void {
    const { b, object } = this;
    this.assets.clips.apply(pose.layers, this.bones);
    for (const { bone, rest } of this.links) bone.position.copy(rest).multiplyScalar(1 + pose.armStretch);
    object.position.set(pose.position.x, pose.position.y, pose.position.z);
    object.rotation.set(0, pose.yaw, 0);
    const root = b.root!;
    root.position.x *= pose.rootScale.x; root.position.y *= pose.rootScale.y; root.position.z *= pose.rootScale.z;
    object.updateMatrixWorld(true);

    if (Math.abs(pose.hipYaw) > 1e-4) this.twistHips(pose.hipYaw);
    this.breathe(time, pose.nerves);
    if (Math.abs(pose.chestYaw) > 1e-4) {
      q2.setFromAxisAngle(UP, pose.chestYaw * 0.5);
      rotateWorld(b.spine!, q2);
      q2.setFromAxisAngle(UP, pose.chestYaw * 0.5);
      rotateWorld(b.chest!, q2);
    }
    if (pose.footTarget && pose.footWeight > 0) this.reachFoot(pose);
    angles[DART_YAW] = dartAt(time, this.seed) * RIG.dartYaw * pose.nerves;
    angles[DART_PITCH] = dartAt(time, this.seed + 31) * RIG.dartPitch * pose.nerves;
    if (pose.lookAt && pose.lookWeight > 0) this.lookAt(pose.lookAt, pose.lookWeight);
    this.swallow(swallowAt(time, this.seed) * pose.nerves);
    if (pose.hands && pose.handsWeight > 0) {
      if (pose.handsGrip < 1) this.moveHands(pose.hands, pose.handsWeight);
      if (pose.handsGrip > 0) this.reachHands(pose.hands, pose.handsWeight * pose.handsGrip);
    }
    for (let i = 0; i < this.armpits.length; i++) this.armpits[i]!.follow();
    this.express(pose, time);
  }

  /** Turns the pelvis while the feet stay where the clip planted them. */
  private twistHips(yaw: number): void {
    const { b } = this;
    const fl = worldPos(b.foot_L!, v[0]!), fr = worldPos(b.foot_R!, v[1]!);
    const ql = FootballerActor.keep.l.copy(worldQuat(b.foot_L!, q1));
    const qr = FootballerActor.keep.r.copy(worldQuat(b.foot_R!, q1));
    q2.setFromAxisAngle(UP, yaw);
    rotateWorld(b.hips!, q2);
    // The torso keeps most of its own heading.
    q2.setFromAxisAngle(UP, -yaw * 0.65);
    rotateWorld(b.spine!, q2);
    const fwd = this.forward(v[2]!);
    twoBoneIK(b.upperLeg_L!, b.lowerLeg_L!, b.foot_L!, fl, fwd);
    setWorldQuat(b.foot_L!, ql);
    twoBoneIK(b.upperLeg_R!, b.lowerLeg_R!, b.foot_R!, fr, fwd);
    setWorldQuat(b.foot_R!, qr);
  }

  private static readonly keep = { l: new THREE.Quaternion(), r: new THREE.Quaternion() };

  private forward(out: THREE.Vector3): THREE.Vector3 {
    return out.set(0, 0, 1).transformDirection(this.b.hips!.parent!.matrixWorld);
  }

  /** Breathing lifts the rib cage and shoulders; nerves add amplitude, rate and tremor. */
  private breathe(time: number, nerves: number): void {
    const { b } = this;
    // Two steady rhythms blended: a rate that followed the nerves would make the phase jump whenever they change.
    const calm = Math.sin(time * RIG.breathe + this.seed), s = calm + (Math.sin(time * RIG.breatheFast + this.seed) - calm) * nerves;
    const amp = 0.010 + nerves * 0.026;
    const right = v[3]!.set(1, 0, 0).transformDirection(b.chest!.matrixWorld);
    const jitter = nerves * 0.006 * (Math.sin(time * 31 + this.seed) + Math.sin(time * 47.3) * 0.6);
    q2.setFromAxisAngle(right, -s * amp + jitter);
    rotateWorld(b.chest!, q2);
    q2.setFromAxisAngle(right, s * amp * 0.8 - jitter * 0.6);
    rotateWorld(b.neck!, q2);
    const f = v[4]!.set(0, 0, 1).transformDirection(this.object.matrixWorld);
    q2.setFromAxisAngle(f, s * amp * 0.9);
    rotateWorld(b.clavicle_L!, q2);
    q2.setFromAxisAngle(f, -s * amp * 0.9);
    rotateWorld(b.clavicle_R!, q2);
  }

  /** The chin dips and comes back up. */
  private swallow(amount: number): void {
    if (amount < 1e-3) return;
    const { b } = this;
    rotateWorld(b.head!, q2.setFromAxisAngle(v[3]!.set(1, 0, 0).transformDirection(b.head!.matrixWorld), amount * 0.07));
  }

  private lookAt(target: THREE.Vector3Like, weight: number): void {
    const { b } = this;
    const neck = b.neck!, head = b.head!;
    const eye = v[0]!.addVectors(worldPos(b.eye_L!, v[1]!), worldPos(b.eye_R!, v[2]!)).multiplyScalar(0.5);
    const dir = v[3]!.set(target.x, target.y, target.z).sub(eye);
    if (dir.lengthSq() < 1e-6) return;
    dir.normalize();
    // Work in the chest frame so clamps are anatomical.
    const up = v[6]!.set(0, 1, 0).transformDirection(b.chest!.matrixWorld);
    const side = v[7]!.crossVectors(up, this.chestForward(v[8]!)).normalize();
    const fwd = v[8]!.crossVectors(side, up).normalize();
    measure(dir, side, up, fwd, true, YAW);
    measure(this.faceAxis(head, v[5]!), side, up, fwd, true, YAW_NOW);
    // Eyes lead: the head covers most of the turn, the eyes the rest. Both headings are within ±90°, so their difference never wraps.
    const yaw = Math.min(Math.max(angles[YAW]!, -RIG.headYaw), RIG.headYaw) - angles[YAW_NOW]!;
    const pitch = Math.min(Math.max(angles[PITCH]!, -RIG.headPitchDown), RIG.headPitchUp) - angles[PITCH_NOW]!;
    for (let i = 0; i < 2; i++) {
      const bone = i === 0 ? neck : head, share = weight * 0.86 * (i === 0 ? RIG.neckShare : 1 - RIG.neckShare);
      angles[YAW] = yaw * share;
      angles[PITCH] = -pitch * share;
      rotateWorld(bone, turnOf(up, YAW, q2));
      rotateWorld(bone, turnOf(v[10]!.crossVectors(up, this.faceAxis(head, v[9]!)).normalize(), PITCH, q2));
    }
    // Eye bones are children of the head: clamp in head space.
    const hf = this.faceAxis(head, v[2]!), hu = v[5]!.set(0, 1, 0).transformDirection(head.matrixWorld), hs = v[6]!.crossVectors(hu, hf).normalize();
    for (let i = 0; i < 2; i++) {
      const e = i === 0 ? b.eye_L! : b.eye_R!;
      v[1]!.set(target.x, target.y, target.z).sub(worldPos(e, v[0]!)).normalize();
      measure(v[1]!, hs, hu, hf, false, YAW);
      angles[YAW] = Math.min(Math.max(angles[YAW]! + angles[DART_YAW]!, -RIG.eyeYaw), RIG.eyeYaw) * weight;
      angles[PITCH] = -Math.min(Math.max(angles[PITCH]! + angles[DART_PITCH]!, -RIG.eyePitch), RIG.eyePitch) * weight;
      rotateWorld(e, turnOf(hu, YAW, q2).multiply(turnOf(hs, PITCH, q0)));
    }
  }

  /** Direction the face points to: +Z of the model carried by the head bone (bone Y is up, rest pose upright). */
  private faceAxis(head: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
    return this.carried('head', head, out);
  }

  private chestForward(out: THREE.Vector3): THREE.Vector3 { return this.carried('chest', this.b.chest!, out); }

  private carried(name: string, bone: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
    const i = this.assets.boneNames.indexOf(name);
    // world · inverseBind maps model +Z to where the bone currently carries it.
    m0.multiplyMatrices(bone.matrixWorld, this.assets.boneInverses[i]!);
    return out.set(0, 0, 1).transformDirection(m0);
  }

  /** Carries both gloves until the point between the palms meets `target`. Arms and palms keep the shape the clip gave them. */
  private moveHands(target: THREE.Vector3Like, weight: number): void {
    const { b } = this;
    const mid = this.palm('L', v[3]!).add(this.palm('R', v[4]!)).multiplyScalar(0.5);
    const by = v[0]!.set(target.x, target.y, target.z).sub(mid).multiplyScalar(weight);
    for (let i = 0; i < 2; i++) {
      const bones = BONES[i === 0 ? 'L' : 'R'], hand = b[bones.hand]!;
      worldQuat(hand, FootballerActor.keep.l);
      twoBoneIK(b[bones.upperArm]!, b[bones.foreArm]!, hand, worldPos(hand, v[10]!).add(by), v[11]!.set(0, -1, 0));
      setWorldQuat(hand, FootballerActor.keep.l);
    }
  }

  /** Brings both palms to the sides of a ball centred at `target`. */
  private reachHands(target: THREE.Vector3Like, weight: number): void {
    const { b } = this;
    const glove = this.look.role === 'keeper';
    const chest = worldPos(b.chest!, v[0]!);
    const mid = v[1]!.set(target.x, target.y, target.z);
    const reach = v[2]!.subVectors(mid, chest).normalize();
    // Separation axis: from the right palm to the left one as the clip holds them, square to the reach.
    const l = this.palm('L', v[3]!), r = this.palm('R', v[4]!);
    const sep = v[5]!.subVectors(l, r);
    const across = v[6]!.set(1, 0, 0).transformDirection(b.chest!.matrixWorld);
    sep.normalize().lerp(across, 0.5);
    sep.addScaledVector(reach, -sep.dot(reach)).normalize();
    const half = BALL.radius + (glove ? RIG.palmDepthGlove : RIG.palmDepth);
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 'L' : 'R', sg = i === 0 ? 1 : -1;
      const hand = b[BONES[s].hand]!, upper = b[BONES[s].upperArm]!, lower = b[BONES[s].foreArm]!;
      // Fingers point along the reach, palms face the ball and open slightly behind it.
      const finger = v[7]!.copy(reach).addScaledVector(sep, sg * 0.22).normalize();
      const palmN = v[8]!.copy(sep).multiplyScalar(-sg).addScaledVector(reach, 0.38);
      palmN.addScaledVector(finger, -palmN.dot(finger)).normalize();
      this.handBasis(s, finger, palmN, q1);
      worldQuat(hand, q0).slerp(q1, weight);
      FootballerActor.keep.l.copy(q0);
      // Palm centre sits on the ball's flank, a little behind its equator.
      const palmAt = v[9]!.copy(mid).addScaledVector(palmN, -half);
      const wrist = v[10]!.copy(palmAt).addScaledVector(finger, -(glove ? RIG.palmGlove : RIG.palm) * this.look.height);
      wrist.lerpVectors(worldPos(hand, v[11]!), wrist, weight);
      v[11]!.set(0, -1, 0).addScaledVector(across, sg * 0.4);
      twoBoneIK(upper, lower, hand, wrist, v[11]!);
      setWorldQuat(hand, FootballerActor.keep.l);
    }
  }

  /** World rotation for a hand whose fingers and palm point to the given directions. */
  private handBasis(s: 'L' | 'R', finger: THREE.Vector3, palmN: THREE.Vector3, out: THREE.Quaternion): void {
    const rest = this.handRest(s);
    FootballerActor.basis.makeBasis(FootballerActor.bx.crossVectors(finger, palmN).normalize(), finger, palmN);
    out.setFromRotationMatrix(FootballerActor.basis).multiply(rest);
  }

  private static readonly basis = new THREE.Matrix4();
  private static readonly bx = new THREE.Vector3();
  private readonly restHand: Partial<Record<'L' | 'R', THREE.Quaternion>> = {};

  /** Maps the hand bone frame to (finger × palm, finger, palm), derived once from the bind pose. */
  private handRest(s: 'L' | 'R'): THREE.Quaternion {
    const hit = this.restHand[s];
    if (hit) return hit;
    const inv = this.assets.boneInverses, n = this.assets.boneNames;
    const bindHand = new THREE.Matrix4().copy(inv[n.indexOf(`hand_${s}`)]!).invert();
    const bindTip = new THREE.Matrix4().copy(inv[n.indexOf(`fingers1_${s}`)]!).invert();
    const h = new THREE.Vector3().setFromMatrixPosition(bindHand), k = new THREE.Vector3().setFromMatrixPosition(bindTip);
    const finger = k.sub(h).normalize();
    // In the A-pose the thumb side faces the front (+Z), so the palm normal is finger × front.
    const palm = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 0, 1), finger).multiplyScalar(s === 'L' ? -1 : 1);
    if (palm.x * (s === 'L' ? 1 : -1) > 0) palm.negate();
    palm.addScaledVector(finger, -palm.dot(finger)).normalize();
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(finger, palm).normalize(), finger, palm);
    const hq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(bindHand));
    const r = new THREE.Quaternion().setFromRotationMatrix(basis).invert().multiply(hq);
    this.restHand[s] = r;
    return r;
  }

  /** Centre of a palm in world space. */
  private palm(s: 'L' | 'R', out: THREE.Vector3): THREE.Vector3 {
    const { b } = this;
    worldPos(b[BONES[s].hand]!, out);
    const k = worldPos(b[BONES[s].fingers1]!, v[11]!);
    return out.lerp(k, 0.88);
  }

  /** Pulls the kicking instep onto the target while the foot keeps its attitude. */
  private reachFoot(pose: CharacterPose): void {
    const { b } = this;
    const s = this.look.foot;
    const foot = b[BONES[s].foot]!, toes = b[BONES[s].toes]!;
    worldQuat(foot, q1);
    FootballerActor.keep.l.copy(q1);
    const a = worldPos(foot, v[0]!), c = worldPos(toes, v[1]!);
    const contact = v[2]!.lerpVectors(a, c, INSTEP_AT);
    const t = pose.footTarget!;
    v[3]!.set(t.x, t.y, t.z).sub(contact).multiplyScalar(pose.footWeight);
    // Never stretch the clip by more than a hand's width: the sim and the clip already agree closely.
    v[3]!.clampLength(0, 0.32);
    a.add(v[3]!);
    twoBoneIK(b[BONES[s].upperLeg]!, b[BONES[s].lowerLeg]!, foot, a, this.forward(v[4]!));
    setWorldQuat(foot, FootballerActor.keep.l);
  }

  private express(pose: CharacterPose, time: number): void {
    const w = this.weights;
    w.fill(0);
    if (pose.face !== 'neutral') {
      const i = EXPRESSIONS.indexOf(pose.face as ExpressionKey);
      if (i >= 0) w[i] = THREE.MathUtils.clamp(pose.faceWeight, 0, 1);
    }
    w[EXPRESSIONS.length - 1] = blinkAt(time, this.seed) * (pose.face === 'shock' ? 0.15 : 1);
    // Nerves show on a face that shows nothing else: a tight brow, worry that comes and goes, lips pressed in a swallow.
    if (pose.face === 'neutral' || pose.face === 'focus') {
      const worry = Math.max(Math.sin(time * 0.9 + this.seed * 3), 0);
      w[FOCUS] = Math.max(w[FOCUS]!, pose.nerves * (0.35 + 0.4 * swallowAt(time, this.seed)) * (1 - 0.6 * worry));
      w[SAD] = pose.nerves * 0.45 * worry;
    }
    const { expressive } = this.body;
    for (let k = 0; k < expressive.length; k++) {
      const inf = expressive[k]!.morphTargetInfluences;
      if (inf) for (let i = 0; i < w.length; i++) inf[i] = w[i]!;
    }
    this.body.setSweat(THREE.MathUtils.smoothstep(pose.nerves, 0.35, 1));
  }

  getPoint(name: Tracked, out: THREE.Vector3): THREE.Vector3 {
    const { b } = this;
    switch (name) {
      case 'head': return worldPos(b.eye_L!, out).add(worldPos(b.eye_R!, v[11]!)).multiplyScalar(0.5);
      case 'chest': return worldPos(b.chest!, out).lerp(worldPos(b.neck!, v[11]!), 0.5);
      case 'handL': return this.palm('L', out);
      case 'handR': return this.palm('R', out);
      case 'handMid': { const l = this.palm('L', v[10]!); return this.palm('R', out).add(l).multiplyScalar(0.5); }
      case 'footL': return worldPos(b.foot_L!, out).lerp(worldPos(b.toes_L!, v[11]!), INSTEP_AT);
      case 'footR': return worldPos(b.foot_R!, out).lerp(worldPos(b.toes_R!, v[11]!), INSTEP_AT);
    }
  }

  setVisible(on: boolean): void { this.object.visible = on; }

  dispose(): void {
    this.onDispose(this);
    this.body.dispose();
    this.object.removeFromParent();
    this.object.clear();
  }
}
