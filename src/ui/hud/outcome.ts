import type { KickMark, KickOutcome, KickSetup, MatchSetup, Side } from '../../core/contracts';
import type { Key } from '../i18n';

/** How a banner feels to the person playing: lime, white or dark. */
export type Tone = 'glory' | 'plain' | 'loss';
/** Text of the outcome banner. */
export interface Verdict { word: Key; tone: Tone; /** Club the word is about. */ by: Side }

/** The other side of the pitch. */
export const rivalOf = (s: Side): Side => (s === 'home' ? 'away' : 'home');

const WORDS: Record<KickOutcome['kind'], Key> = { goal: 'goal', save: 'saved', post: 'post', wide: 'wide', over: 'over' };

/** The word that names what happened to a kick. */
export function outcomeWord(o: KickOutcome): Key {
  if (o.kind === 'goal' && o.topCorner) return 'top_corner';
  if (o.kind === 'save' && o.touch === 'fingertip') return 'great_save';
  return WORDS[o.kind];
}

/**
 * The words of the banner, seen from the side of the human player. A save is signed by the goalkeeper;
 * everything else, the woodwork and the stands included, is the work of whoever shot.
 */
export function verdict(o: KickOutcome, setup: Pick<MatchSetup, 'humans'>, kick: Pick<KickSetup, 'shooter'>): Verdict {
  const { shooter } = kick;
  const keeper = rivalOf(shooter);
  const saved = o.kind === 'save';
  const winner = o.scored ? shooter : keeper;
  const alone = setup.humans.length === 1 ? setup.humans[0]! : null;
  const tone: Tone = alone && alone !== winner ? 'loss' : o.scored || saved ? 'glory' : 'plain';
  return { word: outcomeWord(o), tone, by: saved ? keeper : shooter };
}

/**
 * What a kick that can end the match decides, in one line: told to the person who plays it, or by the name of the club
 * when two people (or none) are playing. Null for any other kick.
 */
export function stake({ matchPoint, shooter }: Pick<KickSetup, 'matchPoint' | 'shooter'>, { humans }: Pick<MatchSetup, 'humans'>): { line: Key; /** Club named in the line. */ club: Side } | null {
  if (!matchPoint) return null;
  const club: Side = matchPoint === 'miss-loses' ? rivalOf(shooter) : shooter;
  if (matchPoint === 'both') return { line: 'both_decides', club };
  const scores = matchPoint === 'score-wins';
  if (humans.length !== 1) return { line: scores ? 'club_scores' : 'club_misses', club };
  if (humans[0] === shooter) return { line: scores ? 'score_wins' : 'miss_loses', club };
  return { line: scores ? 'concede_loses' : 'save_wins', club };
}

/** Marks of each side in view. */
export const VISIBLE = 5;

/** First kick in view: the last five. The place for a kick of sudden death opens when that kick is set up, not while the last one is still being shown. */
export function firstMark(list: readonly KickMark[], decided: boolean): number {
  const kicks = decided && list.length > VISIBLE && list[list.length - 1] === null ? list.length - 1 : list.length;
  return Math.max(0, kicks - VISIBLE);
}
