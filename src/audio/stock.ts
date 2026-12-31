import type { FileName } from './library';
import type { MixState } from './mix';

/** A match can do without music and even without a crowd for a moment, but not without the ball. */
const GROUND: readonly FileName[] = ['ball', 'crowd_base', 'stands', 'hands', 'air_wind'];
const KICKS: readonly FileName[] = ['moments', 'bed_pulse', 'crowd_home', 'crowd_tension', 'crowd_jeer', 'bed_drums', 'crowd_away', 'bed_riser'];

/** The song of the menu brings its other parts by itself, one ahead of the one that sounds. */
export const MENU_SONG: FileName = 'music_menu-0';

/** Downloads worth having before a match begins, in the order a match needs them. */
export const MATCH_FILES: readonly FileName[] = [...GROUND, ...KICKS, 'crowd_victory'];

/**
 * Files whose samples a situation needs in memory, the most urgent first. A match weighs 55 MB, so the
 * menus and the match never live together, and a match drops its score as soon as the result is known.
 */
export function stock(s: MixState): FileName[] {
  const list: FileName[] = ['core'];
  const ending: FileName = s.won ? 'music_victory' : 'music_defeat';
  switch (s.scene) {
    case 'splash': list.push('stings', MENU_SONG); break;
    case 'menu': list.push(MENU_SONG); break;
    case 'trophy': list.push('music_trophy', 'crowd_victory'); break;
    case 'results':
      list.push('crowd_base', 'crowd_victory', s.champion ? 'music_trophy' : ending);
      // The song is ready when the player walks out, or when the defeat has been mourned.
      list.push(MENU_SONG);
      break;
    case 'match':
      list.push(...GROUND);
      if (s.training) list.push('bed_pulse');
      else if (s.decided) list.push('moments', 'crowd_away', 'crowd_victory', ending, ...(s.cup ? ['music_trophy' as const] : []));
      else list.push(...KICKS);
      break;
  }
  return list;
}
