import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, Points, ShaderMaterial, Vector2, type Vector3 } from 'three';
import type { LightPreset, RigFrame } from './presets';

/** Side of the box of air that travels with the camera, m. */
const BOX = 9;
/** Share of the particles that are moths around the lamps behind the goal. */
const MOTHS = 0.14;

/** Specks floating in the light and moths dancing at the lamps. Everything moves in the vertex shader. */
export class Dust {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly uniforms;
  private readonly color: Color;

  constructor(preset: LightPreset, floodlights: readonly Vector3[], count: number) {
    this.color = new Color(preset.dust.color).multiplyScalar(preset.dust.intensity);
    const home = floodlights.filter((f) => f.z < 0);
    const position: number[] = [], seed: number[] = [];
    const moths = home.length > 0 ? Math.round(count * MOTHS) : 0;
    // Additive recurrence: an even spread with no generator and no clumps.
    const roll = (i: number, k: number): number => (0.5 + i * k) % 1;
    for (let i = 0; i < count; i++) {
      const lamp = i < moths ? home[i % home.length]! : null;
      position.push(...(lamp ? [lamp.x, lamp.y, lamp.z] : [roll(i, 0.819173) * BOX, roll(i, 0.671044) * BOX, roll(i, 0.549701) * BOX]));
      seed.push(roll(i, 0.618034), lamp ? 1 : 0);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(position, 3));
    g.setAttribute('aSeed', new Float32BufferAttribute(seed, 2));
    this.uniforms = { uDust: { value: new Vector2(0, 270) }, uColor: { value: new Color() } };
    this.points = new Points(g, new ShaderMaterial({
      name: 'dust', uniforms: this.uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */ `
attribute vec2 aSeed; uniform vec2 uDust; varying float vGain;
void main() {
  // Seconds, and half the height of the picture in pixels.
  float time = uDust.x;
  float s = aSeed.x * 6.2832, size;
  vec3 p;
  if (aSeed.y > 0.5) {
    float w = 1.3 + fract(aSeed.x * 7.0) * 2.4, r = 1.0 + 3.2 * fract(aSeed.x * 13.0);
    p = position + vec3(cos(time * w + s) * r, sin(time * w * 1.7 + s * 3.0) * r * 0.7 - 1.0, sin(time * w * 0.8 + s * 5.0) * r);
    size = 0.11; vGain = 1.1;
  } else {
    vec3 drift = vec3(time * 0.11 + sin(time * 0.31 + s) * 0.35, sin(time * 0.23 + s * 2.0) * 0.4 - time * 0.03, cos(time * 0.27 + s) * 0.35);
    p = mod(position + drift - cameraPosition, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)} + cameraPosition;
    size = 0.006 + 0.008 * fract(aSeed.x * 11.0);
    vec3 q = abs(p - cameraPosition) / ${(BOX / 2).toFixed(1)};
    vGain = smoothstep(1.0, 0.7, max(q.x, max(q.y, q.z))) * smoothstep(0.03, 0.3, p.y) * (0.35 + 0.65 * sin(time * 0.9 + s * 4.0) * sin(time * 0.9 + s * 4.0));
  }
  vec4 v = viewMatrix * vec4(p, 1.0);
  vGain *= smoothstep(0.35, 1.2, -v.z);
  gl_Position = projectionMatrix * v;
  float px = size * uDust.y * projectionMatrix[1][1] / max(-v.z, 0.01);
  // Under a pixel and a half it fades instead of shrinking: no sparkle.
  gl_PointSize = clamp(px, 1.5, 9.0);
  vGain *= min(1.0, px * px / 2.25);
}`,
      fragmentShader: /* glsl */ `
uniform vec3 uColor; varying float vGain;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(uColor * vGain * 0.5 * smoothstep(1.0, 0.1, r), 1.0);
}`,
    }));
    this.points.name = 'dust';
    this.points.frustumCulled = false;
    this.points.matrixAutoUpdate = false;
    this.points.renderOrder = 4;
    // Specks have a size in metres: it takes the height of the picture to turn it into pixels.
    const size = new Vector2();
    this.points.onBeforeRender = (renderer) => { this.uniforms.uDust.value.y = renderer.getDrawingBufferSize(size).y / 2; };
  }

  update(f: RigFrame): void {
    this.uniforms.uDust.value.x = f.time;
    this.uniforms.uColor.value.copy(this.color).multiplyScalar(f.dust);
  }

  dispose(): void { this.points.geometry.dispose(); this.points.material.dispose(); }
}
