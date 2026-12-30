import { Mesh, type PlaneGeometry, type ShaderMaterial } from 'three';
import type { Vec2 } from '../../core/contracts';
import { markerMaterial, markerQuad } from './sdf';

const BODY = /* glsl */ `
  float r = length(vP) * 1.25;
  float a = atan(vP.y, vP.x) + uSpin;
  float seg = abs(fract(a / 6.2831853 * 4.0) - 0.5);
  float w = 0.05 * uWidth;
  float ring = max(abs(r - 1.0 + w) - w, seg - 0.40);
  float inner = abs(r - 0.30) - 0.022 * uWidth;
  // Four blades pointing at the centre: they close in with the circle.
  float t = (fract(a / 6.2831853 * 4.0) - 0.5) * 6.2831853 / 4.0 * r;
  float blade = max(abs(t + (r - 0.8) * 0.325) - 0.03 * uWidth, abs(r - 0.82) - 0.15);
  float d = min(ring, min(inner, blade));
  float fill = (1.0 - smoothstep(0.0, 1.0, r)) * 0.10 + 0.06 * ink(r - 1.0);
  float shade = (1.0 - smoothstep(0.0, 0.08, d)) * 0.28;
  float hit = ink(d);
  col = vec4(mix(mix(CARBON, WHITE, step(shade, fill)), WHITE, hit), max(max(fill, shade), hit) * uAlpha);
`;

/** Shrinking circle that tells a human keeper roughly where the shot is going. */
export class LandingMarker {
  readonly object: Mesh<PlaneGeometry, ShaderMaterial>;
  private alpha = 0;
  private radius = 1;

  constructor() {
    const uniforms = { uAlpha: { value: 0 }, uSpin: { value: 0 }, uWidth: { value: 1 } };
    this.object = new Mesh(markerQuad(), markerMaterial(uniforms, 'uniform float uAlpha, uSpin, uWidth;', BODY, false));
    this.object.renderOrder = 49;
    this.object.name = 'landing-marker';
    this.object.frustumCulled = false;
  }

  update(dt: number, landing: { at: Vec2; radius: number } | null): void {
    const u = this.object.material.uniforms;
    this.alpha += ((landing ? 1 : 0) - this.alpha) * (1 - Math.exp(-dt / 0.05));
    this.object.visible = this.alpha > 0.01;
    if (!this.object.visible) return;
    if (landing) { this.radius = landing.radius; this.object.position.set(landing.at.x, landing.at.y, 0.04); }
    this.object.scale.setScalar(this.radius * 1.25);
    u.uAlpha!.value = this.alpha;
    u.uSpin!.value += dt * 2.4;
    // Constant stroke in metres while the circle shrinks.
    u.uWidth!.value = Math.min(3, 0.75 / this.radius);
  }

  dispose(): void { this.object.geometry.dispose(); this.object.material.dispose(); }
}
