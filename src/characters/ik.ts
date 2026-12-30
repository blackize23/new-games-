/** Allocation-free IK helpers that work on world matrices of a bone hierarchy. */
import * as THREE from 'three';

const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion();
const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3();
const ab = new THREE.Vector3(), cb = new THREE.Vector3(), at = new THREE.Vector3(), axis = new THREE.Vector3(), pole = new THREE.Vector3();
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3();

/** World position from an up-to-date matrixWorld. */
export function worldPos(o: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
  return out.setFromMatrixPosition(o.matrixWorld);
}

/** World rotation from an up-to-date matrixWorld (uniform scale). */
export function worldQuat(o: THREE.Object3D, out: THREE.Quaternion): THREE.Quaternion {
  o.matrixWorld.decompose(v0, out, v1);
  return out;
}

/** Rotates a bone by a world-space rotation about its own origin and refreshes its subtree. */
export function rotateWorld(bone: THREE.Object3D, q: THREE.Quaternion): void {
  if (!bone.parent) return;
  worldQuat(bone.parent, qa);
  // local' = parent⁻¹ · q · parent · local
  qb.copy(qa).invert().multiply(q).multiply(qa);
  bone.quaternion.premultiply(qb);
  bone.updateMatrixWorld(true);
}

/** Sets the world rotation of a bone and refreshes its subtree. */
export function setWorldQuat(bone: THREE.Object3D, q: THREE.Quaternion): void {
  if (!bone.parent) return;
  worldQuat(bone.parent, qa);
  bone.quaternion.copy(qa.invert().multiply(q));
  bone.updateMatrixWorld(true);
}

/**
 * Two-bone IK: moves the origin of `end` to `target` by rotating `upper` and `lower`.
 * The current bend plane is kept; `hint` (world direction) is used when the limb is straight.
 */
export function twoBoneIK(upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, target: THREE.Vector3, hint: THREE.Vector3): void {
  worldPos(upper, pa); worldPos(lower, pb); worldPos(end, pc);
  const l1 = pa.distanceTo(pb), l2 = pb.distanceTo(pc);
  at.subVectors(target, pa);
  const reach = Math.min(Math.max(at.length(), Math.abs(l1 - l2) + 1e-3), (l1 + l2) * 0.998);
  if (at.lengthSq() < 1e-8) return;
  at.normalize();
  // Desired bend direction, perpendicular to the reach line.
  ab.subVectors(pb, pa);
  cb.subVectors(pc, pa).normalize();
  pole.copy(ab).addScaledVector(cb, -ab.dot(cb));
  if (pole.lengthSq() < 1e-4 * l1 * l1) pole.copy(hint);
  // Carry the pole with the swing of the whole limb.
  qc.setFromUnitVectors(cb, at);
  pole.applyQuaternion(qc);
  pole.addScaledVector(at, -pole.dot(at));
  if (pole.lengthSq() < 1e-8) return;
  pole.normalize();
  const cosA = (l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach);
  const x = l1 * Math.min(Math.max(cosA, -1), 1), y = Math.sqrt(Math.max(l1 * l1 - x * x, 0));
  // Upper bone: aim at the new elbow/knee.
  axis.copy(at).multiplyScalar(x).addScaledVector(pole, y).normalize();
  ab.normalize();
  qc.setFromUnitVectors(ab, axis);
  rotateWorld(upper, qc);
  // Lower bone: aim at the target.
  worldPos(lower, pb); worldPos(end, pc);
  cb.subVectors(pc, pb).normalize();
  v0.copy(at).multiplyScalar(reach).add(pa).sub(pb).normalize();
  qc.setFromUnitVectors(cb, v0);
  rotateWorld(lower, qc);
}
