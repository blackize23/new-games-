/** The draw: who meets whom in the last 16. */
import { mixSeed, Rng } from '../gameplay/rng';
import { COMPETITION } from './competition';
import { overall, TEAMS } from './teams';

/** Fisher–Yates with the game's generator; returns a new array. */
function shuffle<T>(list: readonly T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Sixteen club ids in bracket order (ties are pairs). The four strongest of the season go to different quarters, the
 * first two to opposite halves; the next four to the other tie of each quarter. So favourites can only meet late.
 */
export function drawBracket(seed: number): string[] {
  const rng = new Rng(mixSeed(seed, 7));
  const ranked = TEAMS.map((t) => ({ id: t.id, power: overall(t) + rng.gauss(COMPETITION.form) })).sort((a, b) => b.power - a.power).map((t) => t.id);
  const top = ranked.slice(0, 4), next = shuffle(ranked.slice(4, 8), rng), rest = shuffle(ranked.slice(8), rng);
  // Quarters 0,1 are the upper half and 2,3 the lower one.
  const half = rng.chance(0.5) ? 0 : 1;
  const [a, b] = [half * 2, (1 - half) * 2];
  const flipA = rng.chance(0.5) ? 1 : 0, flipB = rng.chance(0.5) ? 1 : 0, swap = rng.chance(0.5);
  const quarter: string[] = [];
  quarter[a + flipA] = top[0]!;
  quarter[b + flipB] = top[1]!;
  quarter[a + 1 - flipA] = top[swap ? 2 : 3]!;
  quarter[b + 1 - flipB] = top[swap ? 3 : 2]!;
  const slots: string[] = [];
  for (let q = 0; q < 4; q++) {
    const ties = shuffle([[quarter[q]!, rest[q * 2]!], [next[q]!, rest[q * 2 + 1]!]], rng);
    for (const tie of ties) slots.push(...shuffle(tie, rng));
  }
  return slots;
}
