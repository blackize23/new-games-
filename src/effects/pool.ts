import { DynamicDrawUsage, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, type BufferAttribute, type Vector4 } from 'three';

/** Floats per instance: five vec4 attributes. */
export const STRIDE = 20;
/** The five attributes of every instanced effect. Their meaning is documented by each field. */
const LAYOUT = ['aFrom', 'aVel', 'aForm', 'aTint', 'aPhys'] as const;

/**
 * Ring of instances in one interleaved buffer. The first `marks` slots are kept for things that stay (turf scars), the
 * rest is reused oldest first. Only the written range travels to the GPU, and an idle pool draws nothing.
 */
export class InstancePool {
  readonly geometry = new InstancedBufferGeometry();
  readonly data: Float32Array;
  private readonly buffer: InstancedInterleavedBuffer;
  private readonly range = { start: 0, count: 0 };
  private from = 0;
  private to = 0;
  private head = 0;
  private markHead = 0;
  private used = 0;
  private markUsed = 0;
  /** Clock value at which the last transient instance is gone. In an array: doubles in fields and arguments get boxed. */
  private readonly until = new Float64Array([-Infinity]);

  constructor(shape: { position: BufferAttribute; index: number[] }, readonly size: number, private readonly marks = 0) {
    this.data = new Float32Array(size * STRIDE);
    this.buffer = new InstancedInterleavedBuffer(this.data, STRIDE);
    this.buffer.setUsage(DynamicDrawUsage);
    // Pictures may be skipped (hidden tab, captures): the range grows until a draw really uploads it.
    this.buffer.onUpload(() => { this.from = this.data.length; this.to = 0; });
    this.from = this.data.length;
    this.geometry.setAttribute('position', shape.position);
    this.geometry.setIndex(shape.index);
    LAYOUT.forEach((name, i) => this.geometry.setAttribute(name, new InterleavedBufferAttribute(this.buffer, 4, i * 4)));
    this.geometry.instanceCount = 0;
  }

  /** Offset in `data` of the next free (or oldest) transient slot, alive until the clock reads `until`. */
  take(until: number): number {
    const room = this.size - this.marks;
    const slot = this.marks + this.head;
    this.head = (this.head + 1) % room;
    this.used = Math.min(room, Math.max(this.used, slot - this.marks + 1));
    if (until > this.until[0]!) this.until[0] = until;
    return this.touch(slot);
  }

  /** Offset of the next slot for a lasting mark. */
  takeMark(): number {
    const slot = this.markHead;
    this.markHead = (this.markHead + 1) % this.marks;
    this.markUsed = Math.min(this.marks, Math.max(this.markUsed, slot + 1));
    return this.touch(slot);
  }

  /** Decide what is drawn and hand the written range to the renderer. Once per frame. `now[0]` is the clock. */
  commit(now: Float64Array): void {
    if (this.used > 0 && now[0]! >= this.until[0]!) { this.used = 0; this.head = 0; this.until[0] = -Infinity; }
    this.geometry.instanceCount = this.used > 0 ? this.marks + this.used : this.markUsed;
    if (this.to <= this.from) return;
    this.range.start = this.from;
    this.range.count = this.to - this.from;
    // The same object is still waiting when the last picture was skipped.
    if (this.buffer.updateRanges.length === 0) this.buffer.updateRanges.push(this.range);
    this.buffer.needsUpdate = true;
  }

  /** Forget every instance; `marks` too unless asked to keep them. */
  clear(): void {
    this.data.fill(0);
    this.head = 0; this.markHead = 0; this.used = 0; this.markUsed = 0;
    this.until[0] = -Infinity;
    this.from = 0;
    this.to = this.data.length;
  }

  /** Forget the transient instances only. */
  settle(): void {
    const start = this.marks * STRIDE;
    this.data.fill(0, start);
    this.head = 0; this.used = 0;
    this.until[0] = -Infinity;
    this.from = Math.min(this.from, start);
    this.to = this.data.length;
  }

  private touch(slot: number): number {
    const at = slot * STRIDE;
    this.from = Math.min(this.from, at);
    this.to = Math.max(this.to, at + STRIDE);
    return at;
  }
}

/** What no particle may cover, shared by every field. Positions are in view space. */
export interface Guard {
  /** w = 1: the ball. w = -1: a player celebrating in the middle of the picture, and no paper close to the lens passes there. 0: off. */
  ball: { value: Vector4 };
  /** Face of the keeper and its radius in w, 0 when nobody is looking at him. */
  face: { value: Vector4 };
}

/** GLSL of the rule. `v` is a point in view space and `radius` the size in metres of what is drawn there. */
export const GUARD = /* glsl */ `
uniform vec4 uBall, uFace;
/** 0 where something in front of a subject that measures "size" metres would cover it, 1 behind it and beside it. */
float clearOf(vec3 subject, float size, vec3 v, float radius) {
  if (subject.z > -0.2 || v.z > -0.05) return 1.0;
  float gap = length(v.xy / -v.z - subject.xy / -subject.z) - radius / -v.z;
  return max(smoothstep(0.02, 0.3, subject.z - v.z), smoothstep(1.0, 2.2, gap * -subject.z / size));
}
float faceGuard(vec3 v, float radius) { return uFace.w > 0.0 ? clearOf(uFace.xyz, uFace.w, v, radius) : 1.0; }
/** Around the ball in play and around the face of the keeper. */
float guard(vec3 v, float radius) { return faceGuard(v, radius) * (uBall.w > 0.5 ? clearOf(uBall.xyz, 0.13, v, radius) : 1.0); }
#ifdef PAPER
/** During a celebration no paper close to the lens crosses the middle of the picture: the hero is there. */
float heroGuard(vec3 v, float radius) {
  if (uBall.w > -0.5) return 1.0;
  if (v.z > -0.05) return 0.0;
  float across = (abs(v.x) - radius) * projectionMatrix[0][0] / -v.z;
  return max(smoothstep(8.5, 10.0, -v.z), smoothstep(0.52, 0.66, across));
}
#endif
`;
