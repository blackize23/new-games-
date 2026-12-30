import type { KickOutcome, KickSetup, MatchSetup, Side } from '../../core/contracts';
import type { Key } from '../i18n';

/** How a banner feels to the person playing: lime, white or dark. */
export type Tone = 'glory' | 'plain' | 'loss';
/** Text of the outcome banner. */
export interface Verdict { word: Key; tone: Tone; /** Club that comes out on top. */ hero: Side }

/** Turn the outcome of a kick into the words of the banner, seen from the side of the human player. */
export function verdict(o: KickOutcome, setup: Pick<MatchSetup, 'humans'>, kick: Pick<KickSetup, 'shooter'>): Verdict {
  const { shooter } = kick;
  const keeper: Side = shooter === 'home' ? 'away' : 'home';
  const alone = setup.humans.length === 1 ? setup.humans[0]! : null;
  const hero = o.scored ? shooter : keeper;
  const word: Key = o.scored ? (o.topCorner ? 'top_corner' : 'goal')
    : o.kind === 'save' ? (o.touch === 'fingertip' ? 'great_save' : 'saved') : o.kind === 'post' ? 'post' : o.kind === 'over' ? 'over' : 'wide';
  const earned = o.scored || o.kind === 'save';
  const tone: Tone = alone && alone !== hero ? 'loss' : earned ? 'glory' : 'plain';
  return { word, tone, hero };
}
