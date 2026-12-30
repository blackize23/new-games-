/** Runtime footballer: stateless pose application on top of the baked clips. */
import * as THREE from 'three';
import type { CharacterActor } from '../engine/viewContracts';
import type { CharacterLook, CharacterPose, QualitySettings } from '../core/contracts';
import { BALL } from '../core/constants';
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
  breatheRate: 1.55, blinkEvery: 2.9, blinkLength: 0.15,
} as const;

const UP = new THREE.Vector3(0, 1, 0);
const v = Array.from({ length: 12 }, () => new THREE.Vector3());
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const m0 = new THREE.Matrix4();

type Tracked = 'head' | 'handMid' | 'handL' | 'handR' | 'footL' | 'footR' | 'chest';

/** Deterministic hash → 0..1. */
function hash(n: number): number { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }

/** Blink amount at a time; `seed` desynchronises actors. */
export function blinkAt(time: number, seed: number, rate = 1): number {
  const period = RIG.blinkEvery / rate;
  const k = Math.floor(time / period);
  const start = (0.15 + 0.7 * hash(k + seed * 17)) * period;
  const t = (time - k * period - start) / RIG.blinkLength;
  // Now and then a second blink follows the first.
  return hash(k * 3.1 + seed) > 0.78 ? Math.max(lidCurve(t), lidCurve(t - 1.5)) : lidCurve(t);
}

/** One blink over 0..1: quick to close, slower to open. */
function lidCurve(t: number): number { return t <= 0 || t >= 1 ? 0 : t < 0.4 ? t / 0.4 : 1 - (t - 0.4) / 0.6; }

/** Heading of a direction in the chest frame. Targets overhead or slightly behind must not whip the head round: the forward part never falls under 0.35. */
const yawOf = (d: THREE.Vector3, side: THREE.Vector3, fwd: THREE.Vector3): number => Math.atan2(d.dot(side), Math.max(d.dot(fwd), 0.35));
const pitchOf = (d: THREE.Vector3, up: THREE.Vector3): number => Math.asin(THREE.MathUtils.clamp(d.dot(up), -1, 1));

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
  private readonly seed: number;

  /** `onDispose` lets the factory forget the actor, so nothing keeps it alive. */
  constructor(private readonly assets: CharacterAssets, look: CharacterLook, quality: QualitySettings, private readonly onDispose: (gone: FootballerActor) => void) {
    const { root, skeleton } = assets.createSkeleton();
    this.bones = skeleton.bones;
    assets.boneNames.forEach((n, i) => { this.b[n] = skeleton.bones[i]!; });
    this.object.name = `footballer:${look.name}`;
    this.object.add(root);
    this.look = look;
    this.seed = hash(look.number * 7.3 + look.name.length * 3.7 + look.skin) * 10;
    this.object.updateMatrixWorld(true);
    this.body = new CharacterBody(assets, skeleton, quality.tier === 'low' ? 1024 : 2048, quality.shadowMapSize > 0);
    this.object.add(this.body.group);
    this.setLook(look);
  }

  setLook(look: CharacterLook): void {
    this.look = look;
    this.body.apply(look);
    this.object.scale.setScalar(look.height);
    this.object.updateMatrixWorld(true);
  }

  applyPose(pose: CharacterPose, time: number): void {
    const { b, object } = this;
    this.assets.clips.apply(pose.layers, this.bones);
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
    if (pose.lookAt && pose.lookWeight > 0) this.lookAt(pose.lookAt, pose.lookWeight);
    if (pose.hands && pose.handsWeight > 0) this.reachHands(pose.hands, pose.handsWeight);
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
    const rate = RIG.breatheRate * (1 + nerves * 1.1);
    const s = Math.sin(time * rate + this.seed);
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

  private lookAt(target: THREE.Vector3Like, weight: number): void {
    const { b } = this;
    const eye = v[0]!.addVectors(worldPos(b.eye_L!, v[1]!), worldPos(b.eye_R!, v[2]!)).multiplyScalar(0.5);
    const dir = v[3]!.set(target.x, target.y, target.z).sub(eye);
    if (dir.lengthSq() < 1e-6) return;
    dir.normalize();
    // Work in the chest frame so clamps are anatomical.
    const ref = b.chest!;
    const f = v[4]!.copy(this.faceAxis(b.head!, v[5]!));
    const up = v[6]!.set(0, 1, 0).transformDirection(ref.matrixWorld);
    const side = v[7]!.crossVectors(up, this.chestForward(v[8]!)).normalize();
    const fwd = v[8]!.crossVectors(side, up).normalize();
    const ty = THREE.MathUtils.clamp(yawOf(dir, side, fwd), -RIG.headYaw, RIG.headYaw);
    const tp = THREE.MathUtils.clamp(pitchOf(dir, up), -RIG.headPitchDown, RIG.headPitchUp);
    const dy = THREE.MathUtils.euclideanModulo(ty - yawOf(f, side, fwd) + Math.PI, Math.PI * 2) - Math.PI, dp = tp - pitchOf(f, up);
    // Eyes lead: the head covers most of the turn, the eyes the rest.
    const w = weight * 0.86;
    for (let i = 0; i < 2; i++) {
      const bone = i === 0 ? b.neck! : b.head!, share = i === 0 ? RIG.neckShare : 1 - RIG.neckShare;
      q2.setFromAxisAngle(up, dy * w * share);
      rotateWorld(bone, q2);
      this.faceAxis(b.head!, v[9]!);
      v[10]!.crossVectors(up, v[9]!).normalize();
      q2.setFromAxisAngle(v[10]!, -dp * w * share);
      rotateWorld(bone, q2);
    }
    for (let i = 0; i < 2; i++) {
      const e = i === 0 ? b.eye_L! : b.eye_R!;
      worldPos(e, v[0]!);
      v[1]!.set(target.x, target.y, target.z).sub(v[0]!).normalize();
      // Eye bones are children of the head: clamp in head space.
      const hf = this.faceAxis(b.head!, v[2]!);
      const hu = v[5]!.set(0, 1, 0).transformDirection(b.head!.matrixWorld);
      const hs = v[6]!.crossVectors(hu, hf).normalize();
      const ey = THREE.MathUtils.clamp(Math.atan2(v[1]!.dot(hs), v[1]!.dot(hf)), -RIG.eyeYaw, RIG.eyeYaw) * weight;
      const ep = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(v[1]!.dot(hu), -1, 1)), -RIG.eyePitch, RIG.eyePitch) * weight;
      q2.setFromAxisAngle(hu, ey);
      q0.setFromAxisAngle(hs, -ep);
      rotateWorld(e, q2.multiply(q0));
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
    const contact = v[2]!.lerpVectors(a, c, 0.62);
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
    const calm = pose.face === 'shock' ? 0.15 : 1;
    w[EXPRESSIONS.length - 1] = blinkAt(time, this.seed, 1 + pose.nerves * 0.9) * calm;
    // Nerves tighten the brow even on a neutral face.
    if (pose.face === 'neutral') w[0] = Math.max(w[0]!, pose.nerves * 0.35);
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
      case 'footL': return worldPos(b.foot_L!, out).lerp(worldPos(b.toes_L!, v[11]!), 0.62);
      case 'footR': return worldPos(b.foot_R!, out).lerp(worldPos(b.toes_R!, v[11]!), 0.62);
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
