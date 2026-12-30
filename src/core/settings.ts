import type { QualityTier, Settings } from './contracts';
import type { SlotSpec } from './SaveStore';

const QUALITIES: readonly (QualityTier | 'auto')[] = ['auto', 'low', 'medium', 'high', 'ultra'];

/** Factory settings. `lang` follows the browser, `reducedMotion` the operating system. */
export function defaultSettings(lang = 'en', reducedMotion = false): Settings {
  return {
    lang: lang.toLowerCase().startsWith('es') ? 'es' : 'en',
    quality: 'auto',
    dynamicResolution: true,
    master: 0.9, music: 0.6, sfx: 0.9, crowd: 0.8,
    cameraShake: reducedMotion ? 0.25 : 1,
    reducedMotion,
    replays: true,
    aimAssist: true,
    foot: 'R',
  };
}

const unit = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
const flag = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
const pick = <T>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);

/** Merge untrusted values over a valid base: every field is checked on its own, so one bad value never resets the rest. */
export function mergeSettings(base: Settings, patch: unknown): Settings {
  const p = (typeof patch === 'object' && patch !== null ? patch : {}) as Partial<Record<keyof Settings, unknown>>;
  return {
    lang: pick(p.lang, ['es', 'en'], base.lang),
    quality: pick(p.quality, QUALITIES, base.quality),
    dynamicResolution: flag(p.dynamicResolution, base.dynamicResolution),
    master: unit(p.master, base.master), music: unit(p.music, base.music), sfx: unit(p.sfx, base.sfx), crowd: unit(p.crowd, base.crowd),
    cameraShake: unit(p.cameraShake, base.cameraShake),
    reducedMotion: flag(p.reducedMotion, base.reducedMotion),
    replays: flag(p.replays, base.replays),
    aimAssist: flag(p.aimAssist, base.aimAssist),
    foot: pick(p.foot, ['L', 'R'], base.foot),
  };
}

/** Storage description of the settings slot. */
export function settingsSlot(fallback: () => Settings): SlotSpec<Settings> {
  return {
    name: 'settings', version: 1, fallback,
    parse: (data) => (typeof data === 'object' && data !== null ? mergeSettings(fallback(), data) : null),
  };
}
