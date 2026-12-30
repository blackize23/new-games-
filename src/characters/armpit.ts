/** Pose-driven helper bone that carries the cloth between flank and sleeve, so a raised arm never tears the shirt. */
import * as THREE from 'three';

const CLOTH = {
  /** How much the armpit closes in on the shoulder joint as the arm turns away from its rest pose. */
  draw: 0.7,
  /** Share of its own travel that also turns the cloth: the flank is mostly carried upwards. */
  turn: 0.4,
} as const;

const q = new THREE.Quaternion(), back = new THREE.Quaternion();

/** One armpit. Clips do not know this bone: it is posed from the arm after everything else has moved the arm. */
export class Armpit {
  /** Rest pose in the axes of the chest: rotation of the helper, its offset from the shoulder joint, and the inverse rotation of the arm. */
  private readonly restQ: THREE.Quaternion;
  private readonly offset: THREE.Vector3;
  private readonly restArm: THREE.Quaternion;

  /** Reads the rest pose from the bones: create it before any clip has moved them. */
  constructor(private readonly pit: THREE.Object3D, private readonly arm: THREE.Object3D, private readonly clavicle: THREE.Object3D) {
    this.restQ = clavicle.quaternion.clone().multiply(pit.quaternion);
    this.offset = pit.position.clone().sub(arm.position).applyQuaternion(clavicle.quaternion);
    this.restArm = clavicle.quaternion.clone().multiply(arm.quaternion).conjugate();
  }

  /** Travels half as far around the shoulder joint as the arm and is drawn towards it, as the cloth of a real sleeve. */
  follow(): void {
    const { pit, arm, clavicle } = this;
    q.multiplyQuaternions(clavicle.quaternion, arm.quaternion).multiply(this.restArm);
    if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    // Adding the identity and normalising halves a rotation.
    q.w += 1;
    q.normalize();
    back.copy(clavicle.quaternion).conjugate();
    pit.position.copy(this.offset).applyQuaternion(q).multiplyScalar(1 - CLOTH.draw * (1 - q.w)).applyQuaternion(back).add(arm.position);
    q.set(q.x * CLOTH.turn, q.y * CLOTH.turn, q.z * CLOTH.turn, 1 - CLOTH.turn * (1 - q.w)).normalize();
    pit.quaternion.multiplyQuaternions(back, q).multiply(this.restQ);
  }
}
