import type { Settings } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import type { AudioEngine } from '../engine/viewContracts';

/** Silent placeholder (agent 14 replaces this folder). */
class SilentAudio implements AudioEngine {
  async unlock(): Promise<void> { /* nothing to unlock */ }
  setScene(): void { /* silent */ }
  setPressure(): void { /* silent */ }
  setPaused(): void { /* silent */ }
  update(): void { /* silent */ }
  dispose(): void { /* nothing held */ }
}

/** Create the audio engine. */
export function createAudio(_bus: EventBus, _getSettings: () => Settings): AudioEngine { return new SilentAudio(); }
