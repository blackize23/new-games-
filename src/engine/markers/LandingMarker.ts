import { Mesh, type PlaneGeometry, type ShaderMaterial } from 'three';
import type { Vec2 } from '../../core/contracts';
import { overlay } from '../../shaders/post/overlay';
import { markerMaterial, markerQuad, trackPixelRatio } from './sdf';

/** Half size of the quad relative to the circle. */
const SPAN = 1.3;
/** Radii in metres between which the marker goes from a hint to a verdict. */
const VAGUE = 1.1;
const SURE = 0.55;

const BODY = /* glsl */ `
  vec2 p = vP * ${SPAN};
  float unit = pixel(p);
  float px = unit * uDot;
  float r = length(p);
  // Strokes are measured on the screen: the circle closes, its line does not grow with it.
  float w = px * mix(1.9, 2.6, uSure);
  float o = px * mix(1.5, 2.0, uSure);
  float turn = atan(p.y, p.x) / 6.2831853 + 0.125;
  float along = (abs(fract(turn * 4.0) - 0.5) - mix(0.25, 0.36, uSure)) * 6.2831853 / 4.0 * r;
  float ring = max(abs(r - 1.0) - w, along);
  // Four ticks lead the eye from the line to the point, which only shows when there is one.
  float across = (fract(turn * 4.0) - 0.5) * 6.2831853 / 4.0 * r;
  float ticks = max(abs(across) - w, abs(r - 1.0 + px * 5.0) - px * 5.0);
  float mark = r - px * 3.4;
  float d = min(ring, ticks);
  float k = mix(0.85, 1.0, uSure);
  put(col, d - o, CARBON, 0.75 * k, unit);
  put(col, mark - o, CARBON, 0.75 * uSure, unit);
  put(col, d, WHITE, k, unit);
  put(col, mark, WHITE, uSure, unit);
  col.a *= uAlpha;
`;

/** Shrinking circle that tells a human keeper roughly where the shot is going. Hollow: the kicker and the ball stay in sight. */
export class LandingMarker {
  readonly object: Mesh<PlaneGeometry, ShaderMaterial>;
  private alpha = 0;
  private radius = 1;

  constructor() {
    const uDot = { value: 1 };
    const uniforms = { uAlpha: { value: 0 }, uSure: { value: 0 }, uDot };
    this.object = new Mesh(markerQuad(), markerMaterial(uniforms, 'uniform float uAlpha, uSure, uDot;', BODY, false));
    this.object.renderOrder = 49;
    this.object.name = 'landing-marker';
    overlay(this.object);
    this.object.frustumCulled = false;
    trackPixelRatio(this.object, uDot);
  }

  update(dt: number, landing: { at: Vec2; radius: number } | null): void {
    const u = this.object.material.uniforms;
    this.alpha += ((landing ? 1 : 0) - this.alpha) * (1 - Math.exp(-dt / 0.05));
    this.object.visible = this.alpha > 0.01;
    if (!this.object.visible) return;
    if (landing) { this.radius = landing.radius; this.object.position.set(landing.at.x, landing.at.y, 0.04); }
    this.object.scale.setScalar(this.radius * SPAN);
    u.uAlpha!.value = this.alpha;
    u.uSure!.value = Math.min(1, Math.max(0, (VAGUE - this.radius) / (VAGUE - SURE)));
  }

  dispose(): void { this.object.geometry.dispose(); this.object.material.dispose(); }
}
