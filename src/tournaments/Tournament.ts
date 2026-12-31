/**
 * A knockout of sixteen. The only state is the draw and the results: the bracket is derived from them, so it cannot
 * contradict itself, and a damaged save can be repaired by playing again from the last thing that makes sense.
 */
import type { BracketTie, TournamentRun, TournamentView } from '../core/AppApi';
import type { Difficulty, KickMark, MatchProgress, MatchResult, MatchSetup, Side } from '../core/contracts';
import { mixSeed } from '../gameplay/rng';
import { COMPETITION, type RoundIndex } from './competition';
import { drawBracket } from './draw';
import { resolveKits } from './kits';
import { halfway, readProgress, readTie, recordTie, replay, simulateTie, type TieResult } from './simulate';
import { getTeam, isClub } from './teams';

/** A tie with the marks of every kick, for the scoreboards of the bracket. */
export interface TournamentTie extends BracketTie {
  /** Kick by kick, null until played or when only the score survived. */
  marks: Readonly<Record<Side, readonly KickMark[]>> | null;
}
/** `TournamentView` plus what a richer hub can use. */
export interface TournamentState extends TournamentView {
  ties: readonly TournamentTie[];
  next: TournamentTie | null;
  /** Club that lifted the trophy; known as soon as the human's run is over. */
  champion: string | null;
}

/** Version written by `serialize`. Version 1 was the prototype that stored the ties themselves. */
export const TOURNAMENT_SCHEMA = 2;
/** The tie that the human left half way, and its round. */
type Playing = MatchProgress & { round: RoundIndex };
interface Core { teamId: string; difficulty: Difficulty; seed: number; draw: string[]; results: (TieResult | null)[]; playing: Playing | null }
interface Save extends Core { schema: number }

const ROUNDS: readonly RoundIndex[] = [0, 1, 2, 3];
/** Position of the first tie of each round in the flat list of fifteen. */
const START = [0, 8, 12, 14] as const;
const TIES = 15;
const DIFFICULTIES: readonly Difficulty[] = ['rookie', 'pro', 'legend'];
/** Streams of `mixSeed`: rival ties, the human's matches and the tour of grounds. */
const STREAM = { tie: 100, match: 40, tour: 21 } as const;

/** Who kicks first in a match of the human. */
const firstOf = (match: number): Side => (match % 2 === 0 ? 'home' : 'away');

class Tournament implements TournamentRun {
  private state: TournamentState;

  constructor(private readonly core: Core) { this.state = this.derive(); }

  /** Replaced, never mutated, when a result comes in. */
  get view(): TournamentState { return this.state; }

  nextMatch(): MatchSetup | null {
    const tie = this.state.next;
    if (!tie || !tie.home || !tie.away) return null;
    const { teamId, difficulty, seed } = this.core;
    const C = COMPETITION, r = tie.round;
    const [home, away] = resolveKits(getTeam(tie.home), getTeam(tie.away));
    const match = this.matchSeed(r);
    const { playing } = this.core;
    return {
      mode: 'tournament', home, away, humans: [tie.home === teamId ? 'home' : 'away'], difficulty: C.ladder[difficulty][r],
      stadium: C.tours[mixSeed(seed, STREAM.tour) % C.tours.length]![r], firstShooter: firstOf(match), seed: match,
      stakes: C.stakes[r], roundLabel: C.labels[r],
      ...(playing ? { resume: { kicks: playing.kicks, stats: structuredClone(playing.stats), resumed: playing.resumed } } : {}),
    };
  }

  /** Remembers the pending tie as it stands. Ignores kicks that could not have happened or that have already decided it. */
  keep(progress: MatchProgress): void {
    const tie = this.state.next;
    if (!tie || !halfway(progress.kicks, firstOf(this.matchSeed(tie.round)))) return;
    this.core.playing = { round: tie.round, ...structuredClone(progress) };
    this.state = this.derive();
  }

  /** Ignores results that are not the pending tie of this run (reported twice, abandoned, another match). */
  report(result: MatchResult): void {
    const tie = this.state.next;
    if (!tie || result.setup.home.id !== tie.home || result.setup.away.id !== tie.away) return;
    const played = recordTie(result.score, result.setup.firstShooter);
    if (!played) return;
    this.core.results[START[tie.round] + tie.slot] = played;
    this.core.playing = null;
    this.state = this.derive();
  }

  serialize(): unknown {
    const { teamId, difficulty, seed, draw, results, playing } = this.core;
    const save: Save = { schema: TOURNAMENT_SCHEMA, teamId, difficulty, seed, draw: [...draw], results: results.map((r) => r && { ...r, score: [...r.score] }), playing: structuredClone(playing) };
    return save;
  }

  private matchSeed(round: RoundIndex): number { return mixSeed(this.core.seed, STREAM.match + round); }

  /**
   * Builds the whole bracket. Rival ties are simulated when the human's tie of that round has been played, and all the
   * remaining ones once the human is out: the tournament goes on without you.
   */
  private derive(): TournamentState {
    const { teamId, difficulty, seed, draw, results } = this.core;
    const ties: TournamentTie[] = [];
    let alive = true;
    let round: RoundIndex = 0;
    for (const r of ROUNDS) {
      const count = 8 >> r;
      const pairs = Array.from({ length: count }, (_, slot): [string | null, string | null] =>
        (r === 0 ? [draw[slot * 2]!, draw[slot * 2 + 1]!] : [ties[START[r - 1]! + slot * 2]!.winner, ties[START[r - 1]! + slot * 2 + 1]!.winner]));
      const mine = draw.indexOf(teamId) >> (r + 1);
      const ready = pairs.every(([h, a]) => h !== null && a !== null);
      const done = !alive || (ready && results[START[r] + mine] !== null);
      if (alive && ready) round = r;
      pairs.forEach(([home, away], slot) => {
        const i = START[r] + slot, human = alive && slot === mine;
        if (done && home && away && !human) results[i] ??= simulateTie(getTeam(home), getTeam(away), mixSeed(seed, STREAM.tie + i), COMPETITION.stakes[r]);
        if (!done) results[i] = null;
        const res = results[i] ?? null;
        const marks = res?.kicks ? (replay(res.kicks, res.first)?.marks ?? null) : null;
        ties.push({ round: r, slot, home, away, score: res && [...res.score], winner: res && (res.score[0] > res.score[1] ? home : away), human, marks });
      });
      if (alive && done && ties[START[r] + mine]!.winner !== teamId) alive = false;
    }
    const champion = ties[TIES - 1]!.winner;
    const status = !alive ? 'eliminated' : champion ? 'champion' : 'playing';
    const { playing } = this.core;
    const half = playing && status === 'playing' && playing.round === round ? halfway(playing.kicks, firstOf(this.matchSeed(round))) : null;
    if (!half) this.core.playing = null;
    return {
      teamId, difficulty, round, ties, status, champion, resume: half && playing!.kicks ? [half.home, half.away] : null,
      next: status === 'playing' ? ties[START[round] + (draw.indexOf(teamId) >> (round + 1))]! : null,
    };
  }
}

/** Draws a new tournament. Unknown clubs play as the first one. */
export function createTournament(o: { teamId: string; difficulty: Difficulty; seed: number }): Tournament {
  const seed = o.seed >>> 0;
  return new Tournament({ teamId: getTeam(o.teamId).id, difficulty: o.difficulty, seed, draw: drawBracket(seed), results: new Array<null>(TIES).fill(null), playing: null });
}

/** Clubs of the prototype (schema 1) → the ones that took their place. */
const RENAMED: Readonly<Record<string, string>> = {
  harbor: 'kites', norte: 'isfjell', ferro: 'hammer', duna: 'aqrab', cobalt: 'baobab', cumbre: 'cime', raven: 'vrana', coral: 'motu', oliva: 'ulivo',
};

/** Schema 1 stored `ties`; turns them into a draw and results. */
function migrate(old: Record<string, unknown>): Record<string, unknown> {
  const rename = (id: unknown): unknown => (typeof id === 'string' ? (RENAMED[id] ?? id) : id);
  const ties = (Array.isArray(old.ties) ? old.ties : []).filter((t): t is Record<string, unknown> => typeof t === 'object' && t !== null);
  const at = (i: number): Record<string, unknown> | undefined => ties.find((t) => START[t.round as RoundIndex]! + (t.slot as number) === i);
  return {
    ...old, teamId: rename(old.teamId), schema: 2,
    draw: Array.from({ length: 16 }, (_, i) => rename(at(i >> 1)?.[i % 2 ? 'away' : 'home'])),
    results: Array.from({ length: TIES }, (_, i) => { const score = at(i)?.score; return score ? { score, first: 'home', kicks: null } : null; }),
  };
}

const isDraw = (v: unknown): v is string[] => Array.isArray(v) && v.length === COMPETITION.clubs && v.every(isClub) && new Set(v).size === v.length;

/**
 * Reads a stored tournament and never trusts it. Null only when there is nothing to save (no club, or a newer game wrote
 * it). Otherwise it repairs: a broken draw starts the same run again, a broken result of the human replays that round, a
 * broken rival tie is simulated again with its own seed, which gives the same result it had.
 */
export function restoreTournament(data: unknown): Tournament | null {
  if (typeof data !== 'object' || data === null) return null;
  let raw = data as Record<string, unknown>;
  if (raw.schema === undefined || raw.schema === 1) raw = migrate(raw);
  if (raw.schema !== TOURNAMENT_SCHEMA || !isClub(raw.teamId)) return null;
  const teamId = raw.teamId;
  const difficulty = DIFFICULTIES.find((d) => d === raw.difficulty) ?? 'pro';
  const seed = typeof raw.seed === 'number' && Number.isFinite(raw.seed) ? raw.seed >>> 0 : 1;
  if (!isDraw(raw.draw)) return createTournament({ teamId, difficulty, seed });
  const stored = Array.isArray(raw.results) ? raw.results : [];
  const progress = readProgress(raw.playing);
  const round = ROUNDS.find((r) => r === (raw.playing as Partial<Playing> | undefined)?.round);
  return new Tournament({
    teamId, difficulty, seed, draw: [...raw.draw], results: Array.from({ length: TIES }, (_, i) => readTie(stored[i])),
    playing: progress && round !== undefined ? { round, ...progress } : null,
  });
}
