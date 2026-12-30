import type { KickMark, KickSetup, MatchSetup, ScoreState, Side } from '../../core/contracts';
import { crest, tint } from '../components';
import type { Ui } from '../context';
import { div, h, setText, span } from '../dom';
import type { Key } from '../i18n';
import { slam } from '../motion';

const SIDES: readonly Side[] = ['home', 'away'];
const VISIBLE = 5;

/** Broadcast score bug: crests, codes, five marks per side and the kick counter. */
export class ScoreBug {
  readonly el = div('bug');
  private readonly tab = div('bug-tab');
  private readonly alert = div('bug-alert');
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
    this.el.replaceChildren(boxes[0]!, div('bug-score', ...nums), boxes[1]!, this.tab, this.alert);
    this.shown = { home: [], away: [] };
    this.goals = { home: score.home, away: score.away };
    this.setScore(score, false);
    this.setKick(setup, score, kick);
  }

  /** Paint the marks; the ones that just changed slam in. */
  setScore(score: ScoreState, animate = true): void {
    for (const side of SIDES) {
      const list = score.marks[side];
      // Sudden death keeps the last five kicks in view.
      const from = Math.max(0, list.length - VISIBLE);
      const { marks, num } = this.parts[side];
      for (let i = 0; i < VISIBLE; i++) {
        const m = list[from + i] ?? null;
        const el = marks[i]!;
        const fresh = this.shown[side][i] !== m;
        this.shown[side][i] = m;
        if (!fresh) continue;
        el.className = `mark is-${m ?? 'open'}`;
        if (animate && m) slam(el, { from: 4.5 });
      }
      if (this.goals[side] === score[side]) continue;
      this.goals[side] = score[side];
      setText(num, String(score[side]));
      if (animate) slam(num, { from: 2.2 });
    }
  }

  /** Point at the shooter and say how far the shootout is. */
  setKick(setup: MatchSetup, score: ScoreState, kick: KickSetup): void {
    const { t } = this.ui;
    for (const side of SIDES) {
      const { box, marks } = this.parts[side];
      const taking = kick.shooter === side;
      box.classList.toggle('is-taking', taking);
      const list = score.marks[side];
      const at = list.indexOf(null) - Math.max(0, list.length - VISIBLE);
      marks.forEach((m, i) => m.classList.toggle('is-next', taking && i === at));
    }
    this.el.classList.toggle('is-sudden', score.suddenDeath);
    setText(this.tab, score.suddenDeath ? t('sudden_death') : t('kick_of', { n: Math.min(kick.round, VISIBLE), total: VISIBLE }));
    const key = this.stake(setup, kick);
    this.alert.classList.toggle('is-on', key !== null);
    if (key) { setText(this.alert, t(key)); slam(this.alert, { from: 1.6, delay: 0.25 }); }
  }

  /** What this kick can decide, told from the side of the human. */
  private stake(setup: MatchSetup, { matchPoint, shooter }: KickSetup): Key | null {
    if (!matchPoint) return null;
    if (matchPoint === 'both') return 'both_decides';
    if (setup.humans.length === 1 && setup.humans[0] !== shooter) return matchPoint === 'score-wins' ? 'concede_loses' : 'save_wins';
    return matchPoint === 'score-wins' ? 'score_wins' : 'miss_loses';
  }
}
