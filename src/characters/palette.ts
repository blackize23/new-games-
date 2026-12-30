/** Colour data for characters: skin tones, eyes and shared cloth colours. */

/** One skin tone: base, lip, blush (thin skin) and the warm colour of the light terminator. */
export interface SkinTone { base: string; lip: string; blush: string; terminator: string }

/** Eight warm tones, light to dark. Indexed by `CharacterLook.skin`. */
export const SKIN_TONES: readonly SkinTone[] = [
  { base: '#f3c09c', lip: '#d4796b', blush: '#ee8a6c', terminator: '#ff5a34' },
  { base: '#e8ab80', lip: '#c56a58', blush: '#e07c58', terminator: '#ff5630' },
  { base: '#d99464', lip: '#b45c48', blush: '#cf6b46', terminator: '#fb5228' },
  { base: '#c57d4d', lip: '#a04f3d', blush: '#b85a38', terminator: '#f24d22' },
  { base: '#a9653b', lip: '#884236', blush: '#9a472d', terminator: '#e5481f' },
  { base: '#8a4e2e', lip: '#713730', blush: '#7e3826', terminator: '#d8421e' },
  { base: '#6b3b25', lip: '#5a2c29', blush: '#632b20', terminator: '#c43a1c' },
  { base: '#4f2b1d', lip: '#472322', blush: '#4c2019', terminator: '#ad321a' },
];

/** Iris colours per skin index and face preset: light eyes only where they read as natural. */
export const IRIS: readonly (readonly string[])[] = [
  ['#3f7fb0', '#5c8a4a', '#7a5230', '#6b8f9c', '#4b7f6e'],
  ['#5c8a4a', '#6d4526', '#3f7fb0', '#7a5230', '#6b7f55'],
  ['#6d4526', '#5a7a3e', '#54331d', '#7a5230', '#4a6c70'],
  ['#54331d', '#6d4526', '#4b2c18', '#6a5a2c', '#54331d'],
  ['#4b2c18', '#54331d', '#3e2413', '#5c4020', '#4b2c18'],
  ['#3e2413', '#4b2c18', '#3e2413', '#54331d', '#3e2413'],
  ['#35200f', '#3e2413', '#35200f', '#4b2c18', '#35200f'],
  ['#2f1c0e', '#35200f', '#2f1c0e', '#3e2413', '#2f1c0e'],
];
