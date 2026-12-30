/**
 * Grade of the place and the moment. The light rig writes it every frame and the post pipeline multiplies it into
 * `PostParams`: that way a stadium and a mood carry their own colour without either side knowing the other.
 */
import { Color } from 'three';

/** Live grade shared by the light rig and the post pipeline. Plain factors are 1 when neutral. */
export interface SceneLook {
  exposure: number;
  saturation: number;
  contrast: number;
  bloom: number;
  vignette: number;
  /** Linear colour added to the blacks: night is blue, never grey, never empty. */
  readonly lift: Color;
  /** Tint of the dark and of the bright half of the picture (white = none). */
  readonly shadows: Color;
  readonly highlights: Color;
  /** Linear colour of the side that celebrates, at full brightness. */
  readonly accent: Color;
}

/** The one grade in use: there is a single picture on screen. */
export const sceneLook: SceneLook = {
  exposure: 1, saturation: 1, contrast: 1, bloom: 1, vignette: 1,
  lift: new Color(0.002, 0.0026, 0.004), shadows: new Color(1, 1, 1), highlights: new Color(1, 1, 1), accent: new Color(1, 1, 1),
};
