/** Career bookkeeping: counters, streaks, titles and what they unlock. */
import type { CareerView, Progression, Unlockable } from '../core/AppApi';
import type { Difficulty, MatchResult, Side } from '../core/contracts';
import { other } from '../gameplay/Shootout';
import { isClub } from './teams';
import { STAT_KEYS, UNLOCKABLES, type CareerFacts, type StatKey, type UnlockRule } from './unlockables';

/** Version written by `serialize`. Version 1 was a flat record of counters. */
export const CAREER_SCHEMA = 2;
/** A career written by a newer game: it cannot be read here and must not be written over. */
export const isNewerCareer = (data: unknown): boolean => isRecord(data) && typeof data.schema === 'number' && data.schema > CAREER_SCHEMA;
/** Fewest kicks that make a shootout without misses worth celebrating. */
const FLAWLESS_KICKS = 3;
/** Most goals conceded in an "iron" win. */
const IRON_GOALS = 2;
/** Counters above this are damage, not dedication. */
const CEILING = 1e6;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const count = (v: unknown): number => (typeof v === 'number' && v >= 0 && v <= CEILING ? Math.floor(v) : 0);
const clubs = (v: unknown): Set<string> => new Set(Array.isArray(v) ? v.filter(isClub) : []);

class Career implements Progression, CareerFacts {
  readonly stats: Record<StatKey, number>;
  readonly wonWith: Set<string>;
  readonly beaten: Set<string>;
  private readonly unlocked: Set<string>;
  private state: CareerView;

  constructor(data: unknown) {
    // Data from a newer game is not ours to reinterpret; version 1 kept the counters at the top level.
    const raw = isRecord(data) && (data.schema === undefined || (typeof data.schema === 'number' && data.schema <= CAREER_SCHEMA)) ? data : {};
    const numbers = isRecord(raw.stats) ? raw.stats : raw;
    const s = (this.stats = Object.fromEntries(STAT_KEYS.map((k) => [k, count(numbers[k])])) as Record<StatKey, number>);
    // Counters that contradict each other are brought back to what is possible.
    s.wins = Math.min(s.wins, s.matches);
    s.titles = Math.min(s.titles, s.wins);
    s.legendTitles = Math.min(s.legendTitles, s.titles);
    s.bestStreak = Math.min(s.bestStreak, s.wins);
    s.streak = Math.min(s.streak, s.bestStreak);
    this.wonWith = clubs(raw.wonWith);
    this.beaten = clubs(raw.beaten);
    const known = new Set(UNLOCKABLES.map((u) => u.id));
    this.unlocked = new Set(Array.isArray(raw.unlocked) ? raw.unlocked.filter((id): id is string => typeof id === 'string' && known.has(id)) : []);
    // Goals met before the item existed, or lost with a damaged list, count at once.
    this.earn();
    this.state = this.draw();
  }

  /** Replaced, never mutated, when something is recorded. */
  get view(): CareerView { return this.state; }

  recordMatch(result: MatchResult, human: Side, cup: Difficulty | null): Unlockable[] {
    const s = this.stats;
    const rival = other(human);
    const { score, stats, setup } = result;
    const won = score.winner === human;
    const kicks = score.marks[human].filter((m) => m !== null);
    s.matches++;
    s.goals += score[human];
    s.saves += stats.saves[human];
    s.perfects += stats.perfect[human];
    s.topCorners += stats.topCorners[human];
    s.bestSaves = Math.max(s.bestSaves, stats.saves[human]);
    s.bestSpeedKmh = Math.max(s.bestSpeedKmh, Math.round(stats.bestSpeedKmh[human]));
    s.streak = won ? s.streak + 1 : 0;
    s.bestStreak = Math.max(s.bestStreak, s.streak);
    if (won) {
      s.wins++;
      if (score.suddenDeath) s.suddenWins++;
      if (kicks.length >= FLAWLESS_KICKS && !kicks.includes('miss')) s.flawless++;
      if (score[rival] <= IRON_GOALS) s.ironWins++;
      if (setup[rival].stars >= 5) s.giants++;
      if (isClub(setup[human].id)) this.wonWith.add(setup[human].id);
      if (isClub(setup[rival].id)) this.beaten.add(setup[rival].id);
    }
    if (cup) {
      s.titles++;
      // The level of the run, not of the final: a Pro cup also ends against a Legend rival.
      if (cup === 'legend') s.legendTitles++;
    }
    return this.commit();
  }

  recordTraining(score: number): Unlockable[] {
    this.stats.bestTraining = Math.max(this.stats.bestTraining, count(score));
    return this.commit();
  }

  serialize(): unknown {
    return { schema: CAREER_SCHEMA, stats: { ...this.stats }, wonWith: [...this.wonWith], beaten: [...this.beaten], unlocked: [...this.unlocked] };
  }

  /** Marks every goal just met and returns its items. */
  private earn(): UnlockRule[] {
    const fresh = UNLOCKABLES.filter((u) => !this.unlocked.has(u.id) && u.have(this) >= u.need);
    for (const u of fresh) this.unlocked.add(u.id);
    return fresh;
  }

  private commit(): Unlockable[] {
    const fresh = new Set(this.earn().map((u) => u.id));
    this.state = this.draw();
    return this.state.unlockables.filter((u) => fresh.has(u.id));
  }

  private draw(): CareerView {
    const s = this.stats;
    return {
      matches: s.matches, wins: s.wins, goals: s.goals, saves: s.saves, perfects: s.perfects, topCorners: s.topCorners, titles: s.titles,
      streak: s.streak, bestStreak: s.bestStreak, bestSpeedKmh: s.bestSpeedKmh, bestTraining: s.bestTraining,
      // Once earned it stays earned, even if a later version asks for more.
      unlockables: UNLOCKABLES.map(({ id, kind, value, name, goal, need, have }) =>
        ({ id, kind, value, name, goal, progress: this.unlocked.has(id) ? 1 : Math.min(0.99, have(this) / need) })),
    };
  }
}

/** Career bookkeeping from stored data (null, damaged or missing data give a new career). */
export function createProgression(data: unknown): Progression { return new Career(data); }
