import { Group, Mesh, type PlaneGeometry, type ShaderMaterial } from 'three';
import type { TrainingTarget } from '../../gameplay/Training';
import { markerMaterial, markerQuad } from './sdf';

const DECL = 'uniform float uLife, uHit, uTime; uniform int uPoints;';
const BODY = /* glsl */ `
  vec2 q = lean(vP * 1.18);
  float burst = uHit * (1.0 - uLife);
  float outer = brackets(q, 0.86 + burst * 0.1, 0.46, 0.11);
  float plate = slab(q, vec2(0.66));
  float thin = max(abs(max(abs(q.x), abs(q.y)) - 0.66) - 0.02, -1.0);
  vec2 d = q * vec2(3.6, 3.1);
  int a = uPoints / 100, b = (uPoints / 10) % 10;
  float num = min(seven(d - vec2(-1.22, 0.0), a), min(seven(d, b), seven(d - vec2(1.22, 0.0), 0)));
  float pulse = 0.5 + 0.5 * sin(uTime * 5.0);
  vec3 rim = mix(WHITE, LIME, uHit);
  float o = ink(outer);
  float n = ink(num);
  float body = ink(plate) * 0.62;
  vec3 rgb = mix(CARBON, rim, max(o, max(n, ink(thin) * 0.6)));
  float al = max(max(o, n), max(body, ink(thin) * (0.45 + 0.25 * pulse)));
  col = vec4(rgb, al * smoothstep(0.0, 0.5, uLife));
`;

/** Training targets hanging in the goal mouth, with their value printed on them. */
export class TargetViews {
  readonly object = new Group();
  private readonly meshes: Mesh<PlaneGeometry, ShaderMaterial>[] = [];

  constructor(count: number) {
    const quad = markerQuad();
    for (let i = 0; i < count; i++) {
      const uniforms = { uLife: { value: 0 }, uHit: { value: 0 }, uTime: { value: 0 }, uPoints: { value: 100 } };
      const mesh = new Mesh(quad, markerMaterial(uniforms, DECL, BODY, true));
      mesh.renderOrder = 10;
      mesh.visible = false;
      this.meshes.push(mesh);
      this.object.add(mesh);
    }
    this.object.name = 'training-targets';
  }

  update(time: number, targets: readonly TrainingTarget[] | null): void {
    for (let i = 0; i < this.meshes.length; i++) {
      const mesh = this.meshes[i]!;
      const t = targets?.[i];
      mesh.visible = t !== undefined && t.life > 0.01;
      if (!t || !mesh.visible) continue;
      const u = mesh.material.uniforms;
      u.uLife!.value = t.life; u.uHit!.value = t.hit ? 1 : 0; u.uTime!.value = time; u.uPoints!.value = t.points;
      mesh.position.set(t.x, t.y, 0.03);
      // Pop in with a small overshoot; a hit target blows up while it fades.
      const k = t.hit ? 1.35 - 0.35 * t.life : 1 - (1 - t.life) ** 2 * (1 - 2.2 * t.life);
      mesh.scale.setScalar(t.radius * 1.3 * Math.max(0.01, k));
    }
  }

  dispose(): void { this.meshes[0]?.geometry.dispose(); for (const m of this.meshes) m.material.dispose(); }
}
