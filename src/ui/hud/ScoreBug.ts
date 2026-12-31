import type { KickMark, KickSetup, MatchSetup, ScoreState, Side } from '../../core/contracts';
import { crest, tint } from '../components';
import type { Ui } from '../context';
import { div, h, setText, span } from '../dom';
import { slam } from '../motion';
import { firstMark, VISIBLE } from './outcome';

const SIDES: readonly Side[] = ['home', 'away'];

/** Broadcast score bug: crests, codes, five marks per side and the kick counter. */
export class ScoreBug {
  readonly el = div('bug');
  private readonly tab = div('bug-tab');
  private readonly parts = {} as Record<Side, { box: HTMLElement; num: HTMLElement; marks: HTMLElement[] }>;
  private shown: Record<Side, (KickMark | undefined)[]> = { home: [], away: [] };
  private goals: Record<Side, number> = { home: 0, away: 0 };

  constructor(private readonly ui: Ui) {}

  /** Dress the bug for a match and show the score as it stands, without animation. */
  build(setup: MatchSetup, score: ScoreState, kick: KickSetup): void {
    const { app } = this.ui;
    const nums = SIDES.map((side) => h('b', { class: 'bug-num' }, String(score[side])));
    const boxes = SIDES.map((side, i) => {
      const marks = Array.from({ length: VISIBLE }, () => h('i', { class: 'mark' }));
      const team = setup[side];
      const box = div(`bug-side is-${side}`, div('bug-in', crest(app, team.id, '', true), h('b', { class: 'bug-short' }, team.short), span('marks', ...marks)));
      box.style.setProperty('--club', tint(team));
      this.parts[side] = { box, num: nums[i]!, marks };
      return box;
    });
    this.el.replaceChildren(boxes[0]!, div('bug-score', ...nums), boxes[1]!, this.tab);
    this.shown = { home: [], away: [] };
    this.goals = { home: score.home, away: score.away };
    this.setScore(score, false);
    this.setKick(score, kick);
  }

  /** A kick has been decided: its mark slams in where it was waiting, and nobody shoots now. */
  setScore(score: ScoreState, animate = true): void {
    for (const side of SIDES) {
      const { num, marks } = this.parts[side];
      for (const m of marks) m.classList.remove('is-next');
      this.paint(side, score.marks[side], true, animate);
      if (this.goals[side] === score[side]) continue;
      this.goals[side] = score[side];
      setText(num, String(score[side]));
      if (animate) slam(num, { from: 2.2 });
    }
  }

  private paint(side: Side, list: readonly KickMark[], decided: boolean, animate: boolean): void {
    const from = firstMark(list, decided);
    this.parts[side].marks.forEach((el, i) => {
      const m = list[from + i] ?? null;
      if (this.shown[side][i] === m) return;
      this.shown[side][i] = m;
      el.className = `mark is-${m ?? 'open'}`;
      if (animate && m) slam(el, { from: 4.5 });
    });
  }

  /** Point at the shooter and say how far the shootout is. */
  setKick(score: ScoreState, kick: KickSetup): void {
    const { t } = this.ui;
    for (const side of SIDES) {
      const { box, marks } = this.parts[side];
      const taking = kick.shooter === side;
      box.classList.toggle('is-taking', taking);
      const list = score.marks[side];
      this.paint(side, list, false, false);
      // After a visit to the settings the kick may already be decided: then nobody shoots now.
      const at = (list[kick.round - 1] ?? null) === null ? kick.round - 1 - firstMark(list, false) : -1;
      marks.forEach((m, i) => m.classList.toggle('is-next', taking && i === at));
    }
    this.el.classList.toggle('is-sudden', score.suddenDeath);
    setText(this.tab, score.suddenDeath ? t('sudden_death') : t('kick_of', { n: Math.min(kick.round, VISIBLE), total: VISIBLE }));
  }
}
