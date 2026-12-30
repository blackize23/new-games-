import { captainChoices, DEFAULT_CAPTAIN, parseCaptain } from '../tournaments';
import type { CaptainLook, CaptainProfile, CareerView } from './AppApi';
import type { CaptainStyle } from './contracts';

type Career = Pick<CareerView, 'unlockables'>;

/** Parts of the captain that the career can keep closed. */
const EARNED = ['boots', 'gloves', 'hairColor', 'celebration', 'ball', 'title'] as const;
type EarnedPart = (typeof EARNED)[number];

/** The captain of a new player: standard ball, no title. */
export const defaultCaptain = (): CaptainProfile => ({ ...DEFAULT_CAPTAIN, ball: '', title: '' });

/** Read a stored captain; null when the data is not one. Saves from before balls and titles existed get neither. */
export function readCaptain(data: unknown): CaptainProfile | null {
  const look = parseCaptain(data);
  if (!look) return null;
  const { ball, title } = data as Partial<Record<'ball' | 'title', unknown>>;
  return { ...look, ball: typeof ball === 'string' ? ball : '', title: typeof title === 'string' ? title : '' };
}

/** Whether the career has opened a value. Example: `isOpen('ball', '', career)` is always true, the standard ball is free. */
export function isOpen(part: EarnedPart, value: string, career: Career): boolean {
  if (part === 'ball' || part === 'title') return value === '' || career.unlockables.some((u) => u.kind === part && u.value === value && u.progress >= 1);
  return captainChoices(part, career).some((c) => c.lock === null && c.value.toLowerCase() === value.toLowerCase());
}

/** The same patch without the things that are still locked or do not exist. */
export function openOnly(patch: Partial<CaptainProfile>, career: Career): Partial<CaptainProfile> {
  const out = { ...patch };
  for (const part of EARNED) {
    const value = out[part];
    if (value !== undefined && !isOpen(part, value, career)) delete out[part];
  }
  return out;
}

/** Split a captain into what the body wears and what the match shows. */
export function splitCaptain(captain: CaptainProfile): { look: Omit<CaptainLook, 'celebration'>; style: CaptainStyle } {
  const { celebration, ball, title, ...look } = captain;
  return { look, style: { celebration, ball, title } };
}
