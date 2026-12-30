/**
 * Stateless clip sampler. Unlike an AnimationMixer it keeps no playback state, so any
 * set of (clip, time, weight) layers always yields the same pose, in any order.
 */
import type * as THREE from 'three';
import type { PoseLayer } from '../core/contracts';

interface Track { bone: number; size: 3 | 4; times: Float32Array; values: Float32Array }
interface Clip { duration: number; loop: boolean; tracks: Track[] }

/** All clips of clips.glb resolved against a bone list. */
export class ClipLibrary {
  private readonly clips = new Map<string, Clip>();
  private readonly q: Float32Array;
  private readonly p: Float32Array;
  private readonly qw: Float32Array;
  private readonly pw: Float32Array;

  constructor(private readonly restQ: Float32Array, private readonly restP: Float32Array, private readonly count: number) {
    this.q = new Float32Array(count * 4);
    this.p = new Float32Array(count * 3);
    this.qw = new Float32Array(count);
    this.pw = new Float32Array(count);
  }

  /** Registers one animation clip. */
  add(clip: THREE.AnimationClip, bones: readonly string[], loop: boolean): void {
    const tracks: Track[] = [];
    for (const t of clip.tracks) {
      const dot = t.name.lastIndexOf('.');
      const bone = bones.indexOf(t.name.slice(0, dot));
      const prop = t.name.slice(dot + 1);
      if (bone < 0 || (prop !== 'quaternion' && prop !== 'position')) continue;
      tracks.push({ bone, size: prop === 'quaternion' ? 4 : 3, times: Float32Array.from(t.times), values: Float32Array.from(t.values) });
    }
    this.clips.set(clip.name, { duration: clip.duration, loop, tracks });
  }

  /** True when the clip was found in clips.glb. */
  has(name: string): boolean { return this.clips.has(name); }

  /** Blends the layers and writes local transforms into the bones. Missing clips fall back to the rest pose. */
  apply(layers: readonly PoseLayer[], bones: readonly THREE.Object3D[]): void {
    const { q, p, qw, pw, restQ, restP, count } = this;
    q.fill(0); p.fill(0); qw.fill(0); pw.fill(0);
    let total = 0;
    for (let i = 0; i < layers.length; i++) total += Math.max(0, layers[i]!.weight);
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i]!;
      const clip = this.clips.get(l.clip);
      if (!clip || l.weight <= 0) continue;
      const w = l.weight / total;
      const d = clip.duration;
      const t = clip.loop && d > 0 ? ((l.time % d) + d) % d : Math.min(Math.max(l.time, 0), d);
      for (let k = 0; k < clip.tracks.length; k++) this.accumulate(clip.tracks[k]!, t, w);
    }
    for (let b = 0; b < count; b++) {
      const bone = bones[b]!;
      const o = b * 4, r = b * 3;
      const rq = 1 - qw[b]!;
      if (rq > 1e-4) {
        const s = q[o]! * restQ[o]! + q[o + 1]! * restQ[o + 1]! + q[o + 2]! * restQ[o + 2]! + q[o + 3]! * restQ[o + 3]! < 0 ? -rq : rq;
        for (let j = 0; j < 4; j++) q[o + j] = q[o + j]! + restQ[o + j]! * s;
      }
      // Math.sqrt on purpose: Math.hypot allocates on every call.
      const n = 1 / Math.max(Math.sqrt(q[o]! * q[o]! + q[o + 1]! * q[o + 1]! + q[o + 2]! * q[o + 2]! + q[o + 3]! * q[o + 3]!), 1e-8);
      bone.quaternion.set(q[o]! * n, q[o + 1]! * n, q[o + 2]! * n, q[o + 3]! * n);
      const rp = 1 - pw[b]!;
      bone.position.set(p[r]! + restP[r]! * rp, p[r + 1]! + restP[r + 1]! * rp, p[r + 2]! + restP[r + 2]! * rp);
    }
  }

  private accumulate(tr: Track, t: number, w: number): void {
    const times = tr.times;
    let lo = 0, hi = times.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (times[m]! <= t) lo = m; else hi = m; }
    const span = times[hi]! - times[lo]!;
    const a = span > 0 ? Math.min(Math.max((t - times[lo]!) / span, 0), 1) : 0;
    const v = tr.values, n = tr.size, i0 = lo * n, i1 = hi * n;
    if (n === 3) {
      const o = tr.bone * 3;
      for (let j = 0; j < 3; j++) this.p[o + j] = this.p[o + j]! + (v[i0 + j]! * (1 - a) + v[i1 + j]! * a) * w;
      this.pw[tr.bone] = this.pw[tr.bone]! + w;
      return;
    }
    const o = tr.bone * 4, q = this.q;
    const flip = v[i0]! * v[i1]! + v[i0 + 1]! * v[i1 + 1]! + v[i0 + 2]! * v[i1 + 2]! + v[i0 + 3]! * v[i1 + 3]! < 0 ? -a : a;
    const x = v[i0]! * (1 - a) + v[i1]! * flip, y = v[i0 + 1]! * (1 - a) + v[i1 + 1]! * flip;
    const z = v[i0 + 2]! * (1 - a) + v[i1 + 2]! * flip, s = v[i0 + 3]! * (1 - a) + v[i1 + 3]! * flip;
    const k = (q[o]! * x + q[o + 1]! * y + q[o + 2]! * z + q[o + 3]! * s < 0 ? -w : w) / Math.max(Math.sqrt(x * x + y * y + z * z + s * s), 1e-8);
    q[o] = q[o]! + x * k; q[o + 1] = q[o + 1]! + y * k; q[o + 2] = q[o + 2]! + z * k; q[o + 3] = q[o + 3]! + s * k;
    this.qw[tr.bone] = this.qw[tr.bone]! + w;
  }
}
