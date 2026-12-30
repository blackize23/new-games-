import type { Settings } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import type { AudioEngine } from '../engine/viewContracts';
import { AudioDirector } from './director';
import { browserHost, type AudioHost } from './host';

/** Create the audio engine. Silent until `unlock` is called from a user gesture, and for ever where there is no Web Audio. */
export function createAudio(bus: EventBus, getSettings: () => Readonly<Settings>, host: AudioHost = browserHost()): AudioEngine {
  return new AudioDirector(bus, getSettings, host);
}
