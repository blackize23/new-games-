import { Vector3, type PerspectiveCamera } from 'three';
import type { Vec2, Vec3 } from '../core/contracts';

/** Rays flatter than this against the goal plane are rejected. */
const MIN_SLOPE = 1e-3;

/** Converts between the screen and the goal plane (z = 0) with the camera of the last rendered frame. No allocations. */
export class GoalProjection {
  private readonly far = new Vector3();
  private readonly point = new Vector3();
  private readonly hit: Vec2 = { x: 0, y: 0 };

  constructor(private readonly camera: PerspectiveCamera) {}

  /** Goal-plane point under a screen position in NDC, or null when the camera does not see the plane there. The object is reused. */
  readonly toGoal = (ndcX: number, ndcY: number): Vec2 | null => {
    const o = this.camera.position;
    this.far.set(ndcX, ndcY, 0.5).unproject(this.camera).sub(o).normalize();
    if (Math.abs(this.far.z) < MIN_SLOPE) return null;
    const t = -o.z / this.far.z;
    if (t <= 0) return null;
    this.hit.x = o.x + this.far.x * t;
    this.hit.y = o.y + this.far.y * t;
    return this.hit;
  };

  /** Project a world point to NDC. Returns false when it is behind the camera. */
  toScreen(p: Vec3, out: Vec2): boolean {
    this.point.set(p.x, p.y, p.z).project(this.camera);
    out.x = this.point.x;
    out.y = this.point.y;
    return this.point.z > -1 && this.point.z < 1;
  }

  /** Smaller half extent, in metres, of what the camera sees at the goal plane: markers scale with it. */
  halfExtent(): number {
    const c = this.camera;
    const h = Math.abs(c.position.z) * Math.tan((c.fov * Math.PI) / 360);
    return Math.min(h, h * c.aspect);
  }

  /** True when the camera looks from behind the goal, where screen-left is world +X. */
  get mirrored(): boolean { return this.camera.matrixWorld.elements[0]! < 0; }
}
