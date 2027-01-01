/**
 * The air of the night and the lamp that casts the shadows, as the screen-space passes see them. The light rig writes it every frame and the
 * post pipeline reads it: neither side knows the other. World metres, linear colours.
 */
import { Color, Vector3, Vector4 } from 'three';

/** Live state of the air. */
export interface SceneAir {
  /** Where the lamp with the shadow map hangs. */
  readonly key: Vector3;
  /** The towers (xyz) and what each one sends into the air (w). */
  readonly lamps: readonly [Vector4, Vector4, Vector4, Vector4];
  /** Colour of their light on the droplets, strength included. */
  readonly glow: Color;
  /** Colour that distance leans to. */
  readonly haze: Color;
  /** Density on the grass, 1/m, and height at which a third of it is left, m. */
  density: number;
  height: number;
  /** How damp the grass is, 0..1: strength of the reflections on it. */
  damp: number;
}

/** The one air in use: there is a single picture on screen. */
export const sceneAir: SceneAir = {
  key: new Vector3(-19, 22, 17), lamps: [new Vector4(), new Vector4(), new Vector4(), new Vector4()],
  glow: new Color(0, 0, 0), haze: new Color(0, 0, 0), density: 0, height: 12, damp: 0,
};
