import type { ScreenId } from './contracts';

/**
 * Explicit transition table of the app: from → allowed destinations. `match`, `training` and `results` are entered through
 * `startMatch`, `startTraining` and the end of a match; `settings` can overlay a paused match and return to it.
 */
export const TRANSITIONS: Readonly<Record<ScreenId, readonly ScreenId[]>> = {
  splash: ['title'],
  title: ['teamselect', 'tournament', 'training', 'customize', 'settings', 'credits', 'match', 'splash'],
  teamselect: ['title', 'match', 'tournament', 'training', 'customize'],
  match: ['results', 'title', 'settings', 'match', 'teamselect', 'tournament'],
  results: ['match', 'title', 'teamselect', 'tournament', 'customize'],
  tournament: ['match', 'title', 'teamselect', 'settings', 'tournament'],
  training: ['title', 'training', 'settings', 'customize'],
  customize: ['title', 'teamselect', 'results'],
  settings: ['title', 'match', 'training', 'tournament', 'credits'],
  credits: ['title', 'settings'],
};

/** Where `back()` leads when there is no better origin to return to. */
export const PARENT: Readonly<Record<ScreenId, ScreenId>> = {
  splash: 'title', title: 'title', teamselect: 'title', match: 'title', results: 'title', tournament: 'title', training: 'title',
  customize: 'title', settings: 'title', credits: 'title',
};

/** Screens that `back()` should return to from the one being left. */
const RETURNS: Partial<Record<ScreenId, readonly ScreenId[]>> = {
  settings: ['match', 'training', 'tournament', 'title'],
  credits: ['settings', 'title'],
  customize: ['teamselect', 'results', 'title'],
};

/** True when the state machine allows the move. */
export const canGo = (from: ScreenId, to: ScreenId): boolean => TRANSITIONS[from].includes(to);

/** Destination of `back()` from `screen`, given the screen it was opened from. */
export function backTarget(screen: ScreenId, cameFrom: ScreenId | null): ScreenId {
  return cameFrom && RETURNS[screen]?.includes(cameFrom) ? cameFrom : PARENT[screen];
}
