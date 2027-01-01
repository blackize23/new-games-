import { readFileSync } from 'node:fs';
import { MeshDepthMaterial, type SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CharacterAssets } from '../../../src/characters/assets';
import { CharacterBody, SHADOW } from '../../../src/characters/look';
import type { ClipMarkers, ClipName } from '../../../src/core/contracts';
import { TEAMS } from '../../../src/tournaments';

/** A canvas that accepts every stroke and draws none. */
const canvas = (): unknown => {
  const ctx: unknown = new Proxy({}, { get: (_, key) => (key === 'measureText' ? () => ({ width: 10 }) : key === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => ctx), set: () => true });
  return { width: 1, height: 1, getContext: () => ctx };
};

let assets: CharacterAssets;

beforeAll(async () => {
  vi.stubGlobal('document', { createElement: canvas });
  vi.stubGlobal('Image', class { addEventListener(): void {} decode(): Promise<void> { return new Promise(() => undefined); } });
  const glb = readFileSync(new URL('../../../public/models/footballer.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(glb).buffer, '');
  assets = new CharacterAssets(scene, [], {} as Record<ClipName, ClipMarkers>);
});
afterAll(() => { vi.unstubAllGlobals(); });

describe('shadows of the footballers', () => {
  it('draws every face with one material and every other part with another, for the whole cast', () => {
    const casters: SkinnedMesh[] = [];
    for (const look of [TEAMS[0]!.players.kickers[0]!, TEAMS[1]!.players.keeper]) {
      const body = new CharacterBody(assets, assets.createSkeleton().skeleton, 64, true);
      body.apply(look);
      body.group.traverse((o) => { if (o.castShadow) casters.push(o as SkinnedMesh); });
    }
    expect(casters.length).toBeGreaterThan(8);
    expect(SHADOW.face).not.toBe(SHADOW.body);
    expect(SHADOW.face).toBeInstanceOf(MeshDepthMaterial);
    for (const m of casters) expect(m.customDepthMaterial, m.name).toBe(m.morphTargetInfluences?.length ? SHADOW.face : SHADOW.body);
  });
});
