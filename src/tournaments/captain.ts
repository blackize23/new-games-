/** The player's own captain: what can be chosen, what is still locked and how a stored one is read. */
import type { CaptainLook, CareerView, Unlockable } from '../core/AppApi';
import type { AccessoryId, CharacterLook, ClipName, FacialHairId, HairId } from '../core/contracts';

/** Everything that is free from the first launch. */
export const CAPTAIN_OPTIONS = {
  skins: 8,
  faces: 5,
  builds: ['lean', 'athletic', 'power'] as readonly CharacterLook['build'][],
  height: { min: 0.95, max: 1.05, step: 0.01 },
  hair: ['bald', 'buzz', 'fade', 'crop', 'quiff', 'curly', 'afro', 'mohawk', 'bun', 'long', 'braids', 'spiky'] as readonly HairId[],
  facialHair: ['none', 'stubble', 'goatee', 'beard', 'moustache'] as readonly FacialHairId[],
  accessories: ['captain', 'headband', 'wristbands', 'longsleeves', 'nosestrip'] as readonly AccessoryId[],
  hairColors: ['#14110F', '#2B1A12', '#4A2C1A', '#6E3F22', '#8E3B1C', '#C05A22', '#A97F4A', '#D8B068', '#83898F'] as readonly string[],
  boots: ['#FFFFFF', '#15181C', '#FF3B4E', '#1463E0', '#FFB21A'] as readonly string[],
  gloves: ['#FFFFFF', '#15181C', '#FF3B4E', '#1463E0', '#FFB21A', '#BEFF00'] as readonly string[],
  celebrations: ['celebrate_kneeslide', 'celebrate_fistpump'] as readonly ClipName[],
  /** Longest name that still reads on a shirt. */
  nameLength: 12,
  number: { min: 1, max: 99 },
} as const;

/** First look of the player's captain. Lime boots are earned, so the first pair is white. */
export const DEFAULT_CAPTAIN: CaptainLook = {
  name: 'Captain', number: 11, foot: 'R', skin: 3, hair: 'fade', hairColor: '#2B1A12', facialHair: 'stubble', face: 1, build: 'athletic', height: 1,
  boots: '#FFFFFF', gloves: '#FFFFFF', accessories: ['captain'], celebration: 'celebrate_kneeslide',
};

const CELEBRATIONS: readonly ClipName[] = ['celebrate_kneeslide', 'celebrate_fistpump', 'celebrate_plane', 'celebrate_shush'];
const oneOf = <T>(list: readonly T[], v: unknown, fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
const number = (v: unknown, min: number, max: number, fallback: number): number => (typeof v === 'number' && v >= min && v <= max ? v : fallback);
const integer = (v: unknown, min: number, max: number, fallback: number): number => (Number.isInteger(v) ? number(v, min, max, fallback) : fallback);
const color = (v: unknown, fallback: string): string => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback);

/** Letters of any alphabet, digits, spaces and the marks real names use; never empty. */
function shirtName(v: unknown): string {
  if (typeof v !== 'string') return DEFAULT_CAPTAIN.name;
  const clean = v.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, '').replace(/\s+/g, ' ').trim();
  return [...clean].slice(0, CAPTAIN_OPTIONS.nameLength).join('').trim() || DEFAULT_CAPTAIN.name;
}

/** Reads a stored captain. Null when it is not one; otherwise every damaged field gets its default and the rest survives. */
export function parseCaptain(data: unknown): CaptainLook | null {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const d = data as Partial<Record<keyof CaptainLook, unknown>>;
  const O = CAPTAIN_OPTIONS, D = DEFAULT_CAPTAIN;
  return {
    name: shirtName(d.name), number: integer(d.number, O.number.min, O.number.max, D.number), foot: oneOf(['L', 'R'], d.foot, D.foot),
    skin: integer(d.skin, 0, O.skins - 1, D.skin), hair: oneOf(O.hair, d.hair, D.hair), hairColor: color(d.hairColor, D.hairColor),
    facialHair: oneOf(O.facialHair, d.facialHair, D.facialHair), face: integer(d.face, 0, O.faces - 1, D.face), build: oneOf(O.builds, d.build, D.build),
    height: number(d.height, O.height.min, O.height.max, D.height), boots: color(d.boots, D.boots), gloves: color(d.gloves, D.gloves),
    accessories: Array.isArray(d.accessories) ? O.accessories.filter((a) => (d.accessories as unknown[]).includes(a)) : [...D.accessories],
    celebration: oneOf(CELEBRATIONS, d.celebration, D.celebration),
  };
}

/** One selectable value; `lock` is what opens it, null when it is available. */
export interface CaptainChoice { value: string; lock: Unlockable | null }

/** Free and earned values of a customizable part, in display order, with what is still locked at the end. */
export function captainChoices(part: 'boots' | 'gloves' | 'hairColor' | 'celebration', career: Pick<CareerView, 'unlockables'>): CaptainChoice[] {
  const free = { boots: CAPTAIN_OPTIONS.boots, gloves: CAPTAIN_OPTIONS.gloves, hairColor: CAPTAIN_OPTIONS.hairColors, celebration: CAPTAIN_OPTIONS.celebrations }[part];
  const kind = part === 'hairColor' ? 'hair' : part;
  const earned = career.unlockables.filter((u) => u.kind === kind).map((u) => ({ value: u.value, lock: u.progress >= 1 ? null : u }));
  return [...free.map((value) => ({ value, lock: null })), ...earned.filter((c) => !c.lock), ...earned.filter((c) => c.lock)];
}
