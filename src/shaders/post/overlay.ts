/**
 * Layer of what helps to aim: the reticle with its meter and the mark of the landing. They are instruments and not part of the picture, so the
 * pipeline draws them over the finished one, at full size: no grade, no blur and nothing of the last picture ever touches them.
 */
import type { Object3D } from 'three';

/** Layer of the camera pass that draws over the finished picture. */
export const OVERLAY = 2;

/** Take an object and everything in it out of the scene and into that pass. */
export function overlay(object: Object3D): void { object.traverse((o) => { o.layers.set(OVERLAY); }); }
