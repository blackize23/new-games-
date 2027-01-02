/** Loads footballer.glb + clips.glb once and prepares shared geometry for every actor. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { CharacterLook, ClipMarkers, ClipName } from '../core/contracts';
import { ClipLibrary } from './clips';

/** Expression shape keys, in the order they are kept on runtime geometry. `brows` and `breath` are layers over the others; `blink` stays last. */
export const EXPRESSIONS = ['focus', 'effort', 'joy', 'shock', 'sad', 'angry', 'smile', 'frustrated', 'brows', 'breath', 'blink'] as const;
/** Name of an expression shape key. */
export type ExpressionKey = (typeof EXPRESSIONS)[number];

/** Every node that ships in footballer.glb. */
export type PartName =
  | 'skin_head' | 'eyes' | 'brows' | 'mouth' | 'shirt_short' | 'shirt_long' | 'shorts' | 'socks' | 'legs' | 'arms' | 'hands'
  | 'gloves' | 'boots' | 'acc_headband' | 'acc_nosestrip' | 'acc_wristbands' | 'acc_captain'
  | `hair_${string}` | `fhair_${string}`;

interface Source { count: number; index: Uint32Array; attrs: Record<string, Float32Array>; morphs: Map<string, { p: Float32Array; n: Float32Array }> }

const SIZES: Record<string, number> = { position: 3, normal: 3, uv: 2, _mask: 4, _strand: 3, skinIndex: 4, skinWeight: 4 };

function toFloat(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: number): Float32Array {
  const out = new Float32Array(a.count * size);
  for (let i = 0; i < a.count; i++) for (let j = 0; j < size; j++) out[i * size + j] = a.getComponent(i, j);
  return out;
}

/** Shared, immutable character resources. */
export class CharacterAssets {
  readonly clips: ClipLibrary;
  readonly boneNames: string[];
  readonly boneInverses: THREE.Matrix4[];
  readonly restP: Float32Array;
  readonly restQ: Float32Array;
  private readonly sources = new Map<string, Source>();
  /** The same parts with several times the triangles, for whoever is seen from close by. Empty until `refine`. */
  private readonly fineSources = new Map<string, Source>();
  private readonly cache = new Map<string, THREE.BufferGeometry>();
  private readonly rig: THREE.Object3D;

  constructor(scene: THREE.Object3D, clipAnimations: THREE.AnimationClip[], readonly markers: Record<ClipName, ClipMarkers>) {
    let skeleton: THREE.Skeleton | null = null;
    scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      skeleton ??= m.skeleton;
      this.sources.set(m.name, CharacterAssets.extract(m));
    });
    if (!skeleton) throw new Error('footballer.glb has no skinned mesh');
    const sk = skeleton as THREE.Skeleton;
    this.boneNames = sk.bones.map((b) => b.name);
    this.boneInverses = sk.boneInverses.map((m) => m.clone());
    const root = sk.bones.find((b) => b.name === 'root');
    if (!root) throw new Error('footballer.glb has no root bone');
    this.rig = root;
    const n = sk.bones.length;
    this.restP = new Float32Array(n * 3);
    this.restQ = new Float32Array(n * 4);
    sk.bones.forEach((b, i) => { b.position.toArray(this.restP, i * 3); b.quaternion.toArray(this.restQ, i * 4); });
    this.clips = new ClipLibrary(this.restQ, this.restP, n);
    for (const c of clipAnimations) this.clips.add(c, this.boneNames, markers[c.name as ClipName]?.loop ?? false);
  }

  private static extract(m: THREE.SkinnedMesh): Source {
    const g = m.geometry;
    const attrs: Record<string, Float32Array> = {};
    const count = g.getAttribute('position').count;
    for (const [name, size] of Object.entries(SIZES)) {
      const a = g.getAttribute(name);
      if (!a && name === '_strand') continue;   // only hair has strands
      attrs[name] = a ? toFloat(a, size) : new Float32Array(count * size);
    }
    const morphs = new Map<string, { p: Float32Array; n: Float32Array }>();
    const names = m.morphTargetDictionary ?? {};
    for (const [name, i] of Object.entries(names)) {
      const p = g.morphAttributes.position?.[i], n = g.morphAttributes.normal?.[i];
      if (p && n) morphs.set(name, { p: toFloat(p, 3), n: toFloat(n, 3) });
    }
    const index = g.getIndex();
    if (!index) throw new Error(`${m.name}: indexed geometry expected`);
    return { count, index: Uint32Array.from(index.array), attrs, morphs };
  }

  /** Adds the detailed model. Both share skeleton, clips and materials. */
  refine(scene: THREE.Object3D): void {
    scene.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) this.fineSources.set(m.name, CharacterAssets.extract(m)); });
  }

  /** Fresh bone hierarchy in rest pose, bones in skeleton order. */
  createSkeleton(): { root: THREE.Object3D; skeleton: THREE.Skeleton } {
    const root = this.rig.clone(true);
    const byName = new Map<string, THREE.Bone>();
    root.traverse((o) => { if ((o as THREE.Bone).isBone) byName.set(o.name, o as THREE.Bone); });
    const bones = this.boneNames.map((name, i) => {
      const b = byName.get(name);
      if (!b) throw new Error(`Missing bone ${name}`);
      b.position.fromArray(this.restP, i * 3);
      b.quaternion.fromArray(this.restQ, i * 4);
      return b;
    });
    return { root, skeleton: new THREE.Skeleton(bones, this.boneInverses) };
  }

  /**
   * Merged geometry with the static shapes (build, face preset) baked in, so only the
   * expression keys remain as runtime morphs. `banded` presses hair flat under a headband; `fine` takes the detailed model
   * if it is there. Cached and shared between actors.
   */
  geometry(parts: readonly PartName[], build: CharacterLook['build'], face: number, expressive: boolean, banded = false, fine = false): THREE.BufferGeometry {
    const bake = [build === 'lean' ? 'build_lean' : build === 'power' ? 'build_power' : '', face > 0 ? `face_${face}` : '', banded ? 'band' : ''];
    const key = `${parts.join('+')}|${bake.join('|')}|${expressive}|${fine && this.fineSources.size > 0}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const src = parts.map((n) => {
      const s = (fine ? this.fineSources.get(n) : undefined) ?? this.sources.get(n);
      if (!s) throw new Error(`footballer.glb has no part ${n}`);
      return s;
    });
    const total = src.reduce((a, s) => a + s.count, 0);
    const data: Record<string, Float32Array> = {};
    const sizes = Object.entries(SIZES).filter(([name]) => src.every((s) => s.attrs[name]));
    for (const [name, size] of sizes) data[name] = new Float32Array(total * size);
    const index = new Uint32Array(src.reduce((a, s) => a + s.index.length, 0));
    let v = 0, f = 0;
    for (const s of src) {
      for (const [name, size] of sizes) data[name]!.set(s.attrs[name]!, v * size);
      for (const b of bake) {
        const m = s.morphs.get(b);
        if (!m) continue;
        const P = data.position!, N = data.normal!;
        for (let i = 0; i < s.count * 3; i++) { P[v * 3 + i] = P[v * 3 + i]! + m.p[i]!; N[v * 3 + i] = N[v * 3 + i]! + m.n[i]!; }
      }
      for (let i = 0; i < s.index.length; i++) index[f + i] = s.index[i]! + v;
      v += s.count; f += s.index.length;
    }
    const N = data.normal!;
    for (let i = 0; i < total; i++) {
      const l = 1 / Math.max(Math.hypot(N[i * 3]!, N[i * 3 + 1]!, N[i * 3 + 2]!), 1e-6);
      for (let j = 0; j < 3; j++) N[i * 3 + j] = N[i * 3 + j]! * l;
    }
    const g = new THREE.BufferGeometry();
    g.setIndex(total < 65536 ? new THREE.BufferAttribute(Uint16Array.from(index), 1) : new THREE.BufferAttribute(index, 1));
    for (const [name, size] of sizes) {
      g.setAttribute(name, name === 'skinIndex' ? new THREE.BufferAttribute(Uint8Array.from(data[name]!), size) : new THREE.BufferAttribute(data[name]!, size));
    }
    if (expressive) {
      g.morphTargetsRelative = true;
      g.morphAttributes.position = [];
      g.morphAttributes.normal = [];
      for (const e of EXPRESSIONS) {
        const p = new Float32Array(total * 3), n = new Float32Array(total * 3);
        let o = 0;
        for (const s of src) { const m = s.morphs.get(e); if (m) { p.set(m.p, o * 3); n.set(m.n, o * 3); } o += s.count; }
        const ap = new THREE.BufferAttribute(p, 3), an = new THREE.BufferAttribute(n, 3);
        ap.name = an.name = e;
        g.morphAttributes.position.push(ap);
        g.morphAttributes.normal.push(an);
      }
    }
    // Generous static bounds: actors dive and stretch far from the rest pose.
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6);
    this.cache.set(key, g);
    return g;
  }

  dispose(): void {
    for (const g of this.cache.values()) g.dispose();
    this.cache.clear();
  }
}

/** Files of the two models: every machine loads the light one, strong ones also the other. */
export const MODELS = { light: 'models/footballer-lite.glb', fine: 'models/footballer.glb' } as const;

const inFolder = (baseUrl: string): string => (baseUrl.endsWith('/') || baseUrl === '' ? baseUrl : `${baseUrl}/`);

/** Fetches the light model, the clips and their markers. Missing clips are tolerated (rest pose). */
export async function loadCharacterAssets(baseUrl: string): Promise<CharacterAssets> {
  const base = inFolder(baseUrl), loader = new GLTFLoader();
  const [model, clips, markers] = await Promise.all([
    loader.loadAsync(base + MODELS.light),
    loader.loadAsync(`${base}models/clips.glb`).then((g) => g.animations, () => [] as THREE.AnimationClip[]),
    fetch(`${base}models/clips.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
  ]);
  if (clips.length === 0) console.warn('[characters] clips.glb is not available: actors stay in their rest pose');
  return new CharacterAssets(model.scene, clips, markers as Record<ClipName, ClipMarkers>);
}

/** Fetches the detailed model. */
export async function loadFineModel(baseUrl: string): Promise<THREE.Object3D> {
  return (await new GLTFLoader().loadAsync(inFolder(baseUrl) + MODELS.fine)).scene;
}
