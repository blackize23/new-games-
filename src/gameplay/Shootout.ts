import type { KickMark, KickSetup, ScoreState, Side } from '../core/contracts';
import { TUNING } from './tuning';

/** The other side. */
export const other = (s: Side): Side => (s === 'home' ? 'away' : 'home');

interface Tally { goals: number; taken: number }

/** Winner of a shootout given goals and kicks taken, or null while it is still open. */
export function decide(home: Tally, away: Tally, kicksEach: number): Side | null {
  if (home.taken > kicksEach || away.taken > kicksEach) {
    if (home.taken !== away.taken || home.goals === away.goals) return null;
    return home.goals > away.goals ? 'home' : 'away';
  }
  if (home.goals > away.goals + (kicksEach - away.taken)) return 'home';
  if (away.goals > home.goals + (kicksEach - home.taken)) return 'away';
  return null;
}

/** Pure penalty-shootout rules: alternate kicks, early finish, sudden death. */
export class Shootout {
  /** Live score object, updated in place. */
  readonly score: ScoreState;
  private readonly kicksEach: number;
  private readonly first: Side;
  private readonly taken: Record<Side, number> = { home: 0, away: 0 };

  constructor(firstShooter: Side, kicksEach: number = TUNING.flow.kicksEach) {
    this.first = firstShooter;
    this.kicksEach = kicksEach;
    const empty = (): KickMark[] => new Array<KickMark>(kicksEach).fill(null);
    this.score = { home: 0, away: 0, marks: { home: empty(), away: empty() }, suddenDeath: false, winner: null };
  }

  /** 0-based number of the next kick. */
  get index(): number { return this.taken.home + this.taken.away; }
  /** Who takes the next kick. */
  get shooter(): Side { return this.index % 2 === 0 ? this.first : other(this.first); }
  /** 1-based pair of kicks. */
  get round(): number { return Math.floor(this.index / 2) + 1; }
  /** True once there is a winner. */
  get finished(): boolean { return this.score.winner !== null; }

  /** What the next kick can decide. */
  matchPoint(): KickSetup['matchPoint'] {
    if (this.finished) return null;
    const s = this.shooter;
    const wins = this.after(s, true) === s;
    const loses = this.after(s, false) === other(s);
    return wins && loses ? 'both' : wins ? 'score-wins' : loses ? 'miss-loses' : null;
  }

  /** Consecutive identical results of a side, positive for goals and negative for misses. */
  streak(side: Side): number {
    const marks = this.score.marks[side];
    let n = 0;
    for (let i = this.taken[side] - 1; i >= 0; i--) {
      const v = marks[i] === 'goal' ? 1 : -1;
      if (n !== 0 && Math.sign(n) !== v) break;
      n += v;
    }
    return n;
  }

  /** Record the next kick. */
  register(scored: boolean): ScoreState {
    if (this.finished) return this.score;
    const s = this.shooter;
    const marks = this.score.marks;
    marks[s][this.taken[s]] = scored ? 'goal' : 'miss';
    this.taken[s]++;
    if (scored) this.score[s]++;
    this.score.winner = decide(this.tally('home'), this.tally('away'), this.kicksEach);
    if (!this.finished && this.taken.home === this.taken.away && this.taken.home >= this.kicksEach) {
      this.score.suddenDeath = true;
      marks.home.push(null);
      marks.away.push(null);
    }
    return this.score;
  }

  private tally(side: Side): Tally { return { goals: this.score[side], taken: this.taken[side] }; }

  private after(side: Side, scored: boolean): Side | null {
    const home = this.tally('home');
    const away = this.tally('away');
    const t = side === 'home' ? home : away;
    t.taken++;
    if (scored) t.goals++;
    return decide(home, away, this.kicksEach);
  }
}
