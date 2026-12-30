import { Object3D, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Armpit } from '../../../src/characters/armpit';

const X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1);
const DEG = Math.PI / 180;

/** Left shoulder in metres: arm 40 degrees away from the body, armpit 15 cm under the joint. */
function shoulder() {
  const clavicle = new Object3D(), arm = new Object3D(), pit = new Object3D(), elbow = new Object3D();
  clavicle.quaternion.setFromAxisAngle(Z, -0.3);
  arm.position.set(0.15, 0.02, 0);
  arm.quaternion.setFromAxisAngle(Z, 0.7);
  pit.position.set(0.19, -0.13, 0);
  elbow.position.set(0, -0.27, 0);
  clavicle.add(arm, pit);
  arm.add(elbow);
  const rest = { p: pit.position.clone(), q: pit.quaternion.clone(), arm: arm.quaternion.clone() };
  const bone = new Armpit(pit, arm, clavicle);
  /** Raises the arm by some degrees about an axis of the clavicle and returns the distance from joint to armpit. */
  const raise = (degrees: number, axis = Z): number => {
    arm.quaternion.setFromAxisAngle(axis, degrees * DEG).multiply(rest.arm);
    bone.follow();
    return pit.position.distanceTo(arm.position);
  };
  return { clavicle, arm, pit, elbow, rest, raise };
}

describe('the armpit bone', () => {
  it('rests where the model put it when the arm rests', () => {
    const s = shoulder();
    s.raise(0);
    expect(s.pit.position.distanceTo(s.rest.p)).toBeLessThan(1e-6);
    expect(s.pit.quaternion.angleTo(s.rest.q)).toBeLessThan(1e-3);
  });

  it('goes up with the arm but closer and closer to the shoulder joint', () => {
    const s = shoulder();
    const far = [0, 40, 80, 120, 150].map((d) => s.raise(d));
    for (let i = 1; i < far.length; i++) expect(far[i]!).toBeLessThan(far[i - 1]!);
    expect(far.at(-1)! / far[0]!).toBeGreaterThan(0.4);
    expect(s.pit.position.y).toBeGreaterThan(s.rest.p.y + 0.08);
  });

  it('turns about half as far around the joint as the arm', () => {
    const s = shoulder(), a = s.rest.p.clone().sub(s.arm.position);
    for (const axis of [Z, X]) for (const d of [30, 90, 140]) {
      s.raise(d, axis);
      const b = s.pit.position.clone().sub(s.arm.position), flat = (v: Vector3): Vector3 => v.addScaledVector(axis, -v.dot(axis));
      expect(flat(a.clone()).angleTo(flat(b)) / DEG).toBeCloseTo(d / 2, 1);
    }
  });

  it('counts the lift of the clavicle as part of the raise', () => {
    const s = shoulder();
    const still = s.raise(90);
    s.clavicle.quaternion.premultiply(new Quaternion().setFromAxisAngle(Z, 25 * DEG));
    expect(s.raise(90)).toBeLessThan(still);
  });
});
