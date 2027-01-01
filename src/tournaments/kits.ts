/** Shirts on the pitch: how different two kits look from the stand, and what each side wears against a given rival. */
import type { CharacterLook, KitPattern, KitSpec, TeamDef } from '../core/contracts';
import { colorDistance, hueGap } from './color';
import { CLUBS, type ClubId } from './clubs';

/** Share of the shirt covered by the secondary colour, per pattern. */
const COVER: Record<KitPattern, number> = {
  solid: 0, stripes: 0.5, hoops: 0.5, sash: 0.28, halves: 0.5, chevron: 0.22, pinstripe: 0.1, gradient: 0.42, bolt: 0.32, checker: 0.5,
};
/** Weight of the shorts against the shirt: they help to tell sides apart but never decide it. */
const SHORTS = 0.2;
/** Smallest `kitDistance` allowed between the outfield players of both clubs. */
export const CLASH = 21;
/** Smallest `kitDistance` allowed between a goalkeeper and any outfield player. */
export const KEEPER_CLASH = 18;
/** Smallest hue gap, in degrees, between a goalkeeper and the shirt of an outfield player: "the pink one" must be one man. */
export const KEEPER_HUE = 40;
/** Smallest `kitDistance` allowed between both goalkeepers, who are never on screen together during a kick. */
export const KEEPER_PAIR = 9;

/**
 * Perceptual distance between two kits seen from afar, 0..~100: the cheapest way of repainting one shirt as the other
 * (earth mover's distance over their colours), plus a small vote for the shorts. Two shirts that share both colours are
 * close whatever their pattern; the same red on both is not enough to separate stripes from hoops.
 */
export function kitDistance(a: KitSpec, b: KitSpec): number {
  const sa = COVER[a.pattern], sb = COVER[b.pattern];
  const pp = colorDistance(a.primary, b.primary), ps = colorDistance(a.primary, b.secondary);
  const sp = colorDistance(a.secondary, b.primary), ss = colorDistance(a.secondary, b.secondary);
  // Two colours each: the plan has one free amount (primary → primary) and the optimum lies at one of its ends.
  const cost = (x: number): number => x * pp + (1 - sa - x) * ps + (1 - sb - x) * sp + (sa + sb - 1 + x) * ss;
  const shirt = Math.min(cost(Math.min(1 - sa, 1 - sb)), cost(Math.max(0, 1 - sa - sb)));
  return (1 - SHORTS) * shirt + SHORTS * colorDistance(a.shorts, b.shorts);
}

const keeper = (pattern: KitPattern, primary: string, secondary: string, accent: string, number: string, shorts: string): KitSpec =>
  ({ pattern, primary, secondary, accent, shorts, socks: primary, number });

/** Goalkeeper kits, with shorts a tone deeper than the shirt: one colour from neck to ankle has no shape. The first four live in colours that no outfield shirt uses; the warm one is for ties between blue, violet and pink clubs. */
export const KEEPER_KITS = {
  plum: keeper('chevron', '#C01AA0', '#8E0F78', '#FFE3F7', '#FFFFFF', '#7A0C66'),
  orchid: keeper('gradient', '#C86DFF', '#A44CE6', '#1F0E33', '#FFFFFF', '#6E2BA6'),
  sky: keeper('bolt', '#1FA2FF', '#1583DB', '#0A2238', '#FFFFFF', '#1480DB'),
  indigo: keeper('sash', '#6A5CFF', '#4F40E0', '#F3F1FF', '#FFFFFF', '#3627B5'),
  ember: keeper('chevron', '#FF7A1F', '#D9560A', '#FFF0E2', '#FFFFFF', '#A63F05'),
} as const satisfies Record<string, KitSpec>;

const wear = (look: CharacterLook, kit: KitSpec): CharacterLook => ({ ...look, kit });
const dress = (team: TeamDef, kit: KitSpec): TeamDef =>
  kit === team.kit ? team : { ...team, kit, players: { ...team.players, kickers: team.players.kickers.map((p) => wear(p, kit)) } };
const dressKeeper = (team: TeamDef, kit: KitSpec): TeamDef =>
  kit === team.keeperKit ? team : { ...team, keeperKit: kit, players: { ...team.players, keeper: wear(team.players.keeper, kit) } };

/** First option that reaches `limit`, otherwise the best one. */
function choose(options: readonly KitSpec[], limit: number, score: (k: KitSpec) => number): KitSpec {
  return options.find((k) => score(k) >= limit) ?? options.reduce((best, k) => (score(k) > score(best) ? k : best));
}

/** Second kit of a club. Unknown ids (test clubs) have none. */
export function awayKit(id: string): KitSpec | null { return Object.hasOwn(CLUBS, id) ? CLUBS[id as ClubId].away : null; }

/**
 * What both clubs wear when they meet. The home side keeps its shirt; the away side changes when the shirts could be
 * confused; each keeper changes when he could be taken for an outfield player or for the other keeper. Safe to call twice.
 */
export function resolveKits(home: TeamDef, away: TeamDef): [TeamDef, TeamDef] {
  const second = awayKit(away.id);
  const visitor = dress(away, choose(second ? [away.kit, second] : [away.kit], CLASH, (k) => kitDistance(home.kit, k)));
  const pool = Object.values(KEEPER_KITS);
  const outfield = [home.kit, visitor.kit];
  /** How clearly a keeper stands apart: 1 is enough. The nearest shirt decides, by distance and by the name of its colour. */
  const clear = (k: KitSpec, mate?: KitSpec): number => Math.min(
    ...outfield.map((o) => Math.min(kitDistance(k, o) / KEEPER_CLASH, hueGap(k.primary, o.primary) / KEEPER_HUE)),
    mate ? kitDistance(k, mate) / KEEPER_PAIR : Infinity,
  );
  // His own shirt when it is clear enough; if not, the clearest there is and not merely the first that passes.
  const pick = (own: KitSpec, mate?: KitSpec): KitSpec => (clear(own, mate) >= 1 ? own : [own, ...pool].reduce((best, k) => (clear(k, mate) > clear(best, mate) ? k : best)));
  const one = pick(home.keeperKit);
  const two = pick(visitor.keeperKit, one);
  return [dressKeeper(home, one), dressKeeper(visitor, two)];
}
