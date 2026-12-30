import { Color, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import type { QualitySettings, Vec3 } from '../core/contracts';
import { BRAND } from '../core/constants';
import type { EventBus } from '../core/EventBus';
import type { EffectsView, FrameContext } from '../engine/viewContracts';

export { createFeedback, type FeedbackDeps } from './feedback';

const FIELDS = 11; // px py pz vx vy vz life size spin gravity drag
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

/** Placeholder effects (agent 13 replaces this folder): one pooled instanced quad system. */
class QuadEffects implements EffectsView {
  readonly object = new Group();
  private readonly mesh: InstancedMesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly data: Float32Array;
  private readonly undo: (() => void)[];
  private head = 0;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3();
  private readonly axis = new Vector3(0.5, 0.7, 0.3).normalize();
  private readonly tint = new Color();

  constructor(bus: EventBus, private readonly quality: QualitySettings) {
    const n = quality.particles;
    this.data = new Float32Array(n * FIELDS);
    this.mesh = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ side: DoubleSide }), n);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < n; i++) { this.mesh.setMatrixAt(i, HIDDEN); this.mesh.setColorAt(i, this.tint); }
    this.object.add(this.mesh);
    this.undo = [
      bus.on('kick:strike', (e) => this.burst(e.pos, 20, 2.6, 0.035, e.solution.timing === 'perfect' ? BRAND.lime : '#5f8f4a')),
      bus.on('ball:post', (e) => this.burst(e.pos, 16, 3, 0.03, '#ffffff')),
      bus.on('keeper:touch', (e) => this.burst(e.pos, 14, 2.4, 0.035, '#e8eef2')),
      bus.on('keeper:land', (e) => this.burst(e.pos, 12, 1.6, 0.03, '#4c7a3c')),
    ];
  }

  confetti(primary: string, secondary: string, amount: number): void {
    const n = Math.round(this.quality.particles * 0.6 * amount);
    for (let i = 0; i < n; i++) {
      const r = Math.sin(i * 91.7) * 0.5 + 0.5;
      this.spawn(-6 + 12 * r, 5 + 4 * ((i * 0.37) % 1), -1 + 8 * ((i * 0.61) % 1), Math.sin(i) * 1.2, 0.6, Math.cos(i * 1.7), 4.5, 0.09, 6, 1.1, 0.8, i % 3 === 0 ? secondary : primary);
    }
  }

  fireworks(primary: string, secondary: string): void {
    for (let k = 0; k < 3; k++) {
      this.p.set(-10 + 10 * k, 14 + 2 * (k % 2), -14);
      this.burst(this.p, 46, 7, 0.2, k % 2 === 0 ? primary : secondary);
    }
  }

  reset(): void {
    for (let i = 0; i < this.data.length; i += FIELDS) this.data[i + 6] = 0;
  }

  update(frame: FrameContext): void {
    const d = this.data;
    const dt = frame.dt;
    for (let i = 0, o = 0; o < d.length; i++, o += FIELDS) {
      if (d[o + 6]! <= 0) continue;
      d[o + 6]! -= dt;
      if (d[o + 6]! <= 0) { this.mesh.setMatrixAt(i, HIDDEN); continue; }
      const drag = Math.exp(-d[o + 10]! * dt);
      d[o + 4]! -= d[o + 9]! * dt;
      for (let a = 3; a < 6; a++) d[o + a]! *= drag;
      d[o]! += d[o + 3]! * dt; d[o + 1]! = Math.max(0.02, d[o + 1]! + d[o + 4]! * dt); d[o + 2]! += d[o + 5]! * dt;
      this.q.setFromAxisAngle(this.axis, d[o + 8]! * d[o + 6]!);
      this.m.compose(this.p.set(d[o]!, d[o + 1]!, d[o + 2]!), this.q, this.s.setScalar(d[o + 7]! * Math.min(1, d[o + 6]! * 3)));
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void { for (const u of this.undo) u(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }

  private burst(at: Vec3, n: number, speed: number, size: number, color: string): void {
    for (let i = 0; i < n; i++) {
      const a = i * 2.399;
      const up = 0.25 + ((i * 0.618) % 1) * 0.9;
      this.spawn(at.x, at.y, at.z, Math.cos(a) * speed * 0.6, up * speed, Math.sin(a) * speed * 0.6, 0.45 + (i % 5) * 0.07, size, 14, 9.8, 0.6, color);
    }
  }

  private spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, spin: number, gravity: number, drag: number, color: string): void {
    const i = this.head;
    this.head = (i + 1) % this.quality.particles;
    const d = this.data;
    const o = i * FIELDS;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = life; d[o + 7] = size; d[o + 8] = spin; d[o + 9] = gravity; d[o + 10] = drag;
    this.mesh.setColorAt(i, this.tint.set(color));
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

/** Create the in-world effects. */
export function createEffects(bus: EventBus, quality: QualitySettings): EffectsView { return new QuadEffects(bus, quality); }
