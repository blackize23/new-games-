import { BoxGeometry, Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { QualitySettings } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import type { CrowdView, FrameContext, SeatLayout } from '../engine/viewContracts';

/** Placeholder crowd (agent 05 replaces this folder): two-box people that bounce in the vertex shader. */
class BoxCrowd implements CrowdView {
  readonly object = new Group();
  private readonly mesh: InstancedMesh<BoxGeometry, MeshStandardMaterial>;
  private readonly uniforms = { uTime: { value: 0 }, uHype: { value: 0.1 } };
  private readonly sectors: Uint8Array;
  private readonly undo: (() => void)[];
  private hype = 0;

  constructor(seats: SeatLayout, quality: QualitySettings, bus: EventBus) {
    const count = Math.min(quality.crowdCount, seats.count);
    const body = new BoxGeometry(0.42, 0.62, 0.26).translate(0, 0.36, 0);
    const head = new BoxGeometry(0.2, 0.24, 0.2).translate(0, 0.82, 0);
    const person = mergeGeometries([body, head]) as BoxGeometry;
    body.dispose(); head.dispose();
    const material = new MeshStandardMaterial({ roughness: 1 });
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uHype; attribute float aSeed;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += abs(sin(uTime * (3.0 + aSeed) + aSeed * 40.0)) * uHype * (0.3 + aSeed);');
    };
    this.mesh = new InstancedMesh(person, material, count);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.sectors = new Uint8Array(count);
    const seed = new Float32Array(count);
    const m = new Matrix4();
    // Low tiers sit fewer people: spread them over the whole stadium instead of filling the first rows.
    const stride = seats.count / count;
    for (let i = 0; i < count; i++) {
      const s = Math.floor(i * stride);
      const r = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
      m.makeRotationY(seats.data[s * 4 + 3]!).setPosition(seats.data[s * 4]! + (r - 0.5) * 0.12, seats.data[s * 4 + 1]!, seats.data[s * 4 + 2]!);
      this.mesh.setMatrixAt(i, m);
      this.sectors[i] = seats.sector[s]!;
      seed[i] = r;
    }
    person.setAttribute('aSeed', new InstancedBufferAttribute(seed, 1));
    this.mesh.computeBoundingSphere();
    this.object.add(this.mesh);
    this.undo = [
      bus.on('kick:outcome', (o) => { this.hype = o.scored ? 1 : 0.6; }),
      bus.on('match:end', () => { this.hype = 1; }),
    ];
  }

  setTeams(home: { primary: string; secondary: string }, away: { primary: string; secondary: string }): void {
    const c = new Color();
    for (let i = 0; i < this.sectors.length; i++) {
      const r = Math.abs(Math.sin(i * 78.233) * 9631.13) % 1;
      const team = this.sectors[i] === 0 ? home : away;
      c.set(r < 0.45 ? team.primary : r < 0.62 ? team.secondary : r < 0.86 ? '#20262d' : '#6d7780').multiplyScalar(0.35 + 0.4 * ((r * 7) % 1));
      this.mesh.setColorAt(i, c);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(frame: FrameContext): void {
    this.hype = Math.max(0, this.hype - frame.dt * 0.3);
    this.uniforms.uTime.value = frame.time;
    this.uniforms.uHype.value = 0.06 + 0.1 * frame.pressure + 0.4 * this.hype;
  }

  dispose(): void { for (const u of this.undo) u(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}

/** Fill the seats of a stadium. */
export function createCrowd(seats: SeatLayout, quality: QualitySettings, bus: EventBus): CrowdView { return new BoxCrowd(seats, quality, bus); }
