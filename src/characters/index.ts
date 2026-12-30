/** Characters department: loads the footballer library and builds actors from looks. */
import type { CharacterActor, CharacterFactory } from '../engine/viewContracts';
import type { CharacterLook, QualitySettings } from '../core/contracts';
import { FootballerActor } from './actor';
import { loadCharacterAssets } from './assets';
import { loadKitFont } from './kitTexture';

export { setCharacterRim } from './materials';

/** Loads footballer.glb, clips.glb and clips.json once; every actor shares their geometry. */
export async function loadCharacterFactory(baseUrl: string): Promise<CharacterFactory> {
  const [assets] = await Promise.all([loadCharacterAssets(baseUrl), loadKitFont()]);
  const alive = new Set<FootballerActor>();
  return {
    markers: assets.markers,
    create(look: CharacterLook, quality: QualitySettings): CharacterActor {
      const actor = new FootballerActor(assets, look, quality, (gone) => alive.delete(gone));
      alive.add(actor);
      return actor;
    },
    dispose(): void {
      for (const a of alive) a.dispose();
      alive.clear();
      assets.dispose();
    },
  };
}
