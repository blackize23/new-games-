/** Characters department: loads the footballer library and builds actors from looks. */
import type { CharacterActor, CharacterLibrary } from '../engine/viewContracts';
import type { CharacterLook, QualitySettings } from '../core/contracts';
import { FootballerActor } from './actor';
import { loadCharacterAssets, loadFineModel } from './assets';
import { loadKitFont } from './kitTexture';

export { setCharacterRim } from './materials';
export { MODELS } from './assets';

/** Loads the models, clips.glb and clips.json once; every actor shares their geometry. `fine` also brings the detailed model. */
export async function loadCharacterFactory(baseUrl: string, fine = false): Promise<CharacterLibrary> {
  let wish: Promise<void> | null = null, refined = false;
  const refine = (): Promise<void> => (wish ??= loadFineModel(baseUrl).then((s) => assets.refine(s), () => { console.warn('[characters] the detailed model is not available'); }).then(() => { refined = true; }));
  const [assets] = await Promise.all([loadCharacterAssets(baseUrl), loadKitFont()]);
  if (fine) await refine();
  const alive = new Set<FootballerActor>();
  return {
    markers: assets.markers,
    refine,
    get refined() { return refined; },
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
