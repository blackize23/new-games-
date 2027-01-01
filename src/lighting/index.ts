/** Lighting department: the floodlit night of every venue. */
import type { QualitySettings, StadiumId } from '../core/contracts';
import type { LightRig, StadiumView } from '../engine/viewContracts';
import { NightRig } from './LightRig';
import { PRESETS } from './presets';

/** Light a stadium. The venue is recognised by the name of its root object, `stadium-<id>`. */
export function createLightRig(stadium: StadiumView, quality: QualitySettings): LightRig {
  const id = stadium.object.name.replace('stadium-', '');
  return new NightRig(PRESETS[(id in PRESETS ? id : 'caldera') as StadiumId], stadium.floodlights, quality, (level, dark) => stadium.setPower(level, dark));
}
