import type { KickMark, Side } from '../../core/contracts';
import { crest } from '../components';
import type { Ui } from '../context';
import { div, h } from '../dom';
import type { Key } from '../i18n';
import { countUp, stack, unfold } from '../motion';
import { rivalOf } from './outcome';

/** One tie of the cup that has been won, seen from the winners. */
export interface Step { round: 0 | 1 | 2 | 3; rival: string; mine: number; theirs: number; taken: number | null; failed: number | null }

const count = (marks: readonly KickMark[], mark: KickMark): number => marks.filter((m) => m === mark).length;

/** The way to the cup: every tie of the winners. The final comes from the pitch, because the cup only learns of it when it has been played. */
export function cupSteps(ui: Ui, me: string): Step[] {
  const { app } = ui;
  const steps: Step[] = [];
  for (const tie of app.tournament.view?.ties ?? []) {
    if (!tie.human || tie.round === 3 || tie.winner !== me || !tie.score) continue;
    const side: Side = tie.home === me ? 'home' : 'away', other = rivalOf(side);
    const marks = (tie as { marks?: Readonly<Record<Side, readonly KickMark[]>> | null }).marks ?? null;
    const [home, away] = tie.score;
    steps.push({ round: tie.round, rival: tie[other]!, mine: side === 'home' ? home : away, theirs: side === 'home' ? away : home,
      taken: marks && count(marks[side], 'goal') + count(marks[side], 'miss'), failed: marks && count(marks[other], 'miss') });
  }
  steps.sort((a, b) => a.round - b.round);
  const result = app.lastResult?.result, setup = app.matchSetup ?? result?.setup, score = app.match?.score ?? result?.score;
  if (setup && score?.winner && setup[score.winner].id === me) {
    const side = score.winner, other = rivalOf(side), { marks } = score;
    steps.push({ round: 3, rival: setup[other].id, mine: score[side], theirs: score[other], taken: count(marks[side], 'goal') + count(marks[side], 'miss'), failed: count(marks[other], 'miss') });
  }
  return steps;
}

/** The ties as a ladder that ends in the final, and the figures of the whole cup. `speed` is the best kick of the final, km/h. */
export function cupRun(ui: Ui, me: string, speed: number): { el: HTMLElement; enter(): void; settle(): void } {
  const { app, t } = ui;
  const steps = cupSteps(ui, me);
  const rows = steps.map((s) => div(`run-step ${s.round === 3 ? 'is-final' : ''}`, h('span', { class: 'run-round' }, t(`round_${s.round}` as Key)), crest(app, s.rival), h('span', { class: 'run-rival' }, app.team(s.rival).name), h('b', {}, `${s.mine}-${s.theirs}`)));
  const sum = (of: (s: Step) => number | null): number | null => steps.reduce<number | null>((n, s) => { const v = of(s); return n === null || v === null ? null : n + v; }, 0);
  const figures: HTMLElement[] = [], counts: (() => void)[] = [], ends: (() => void)[] = [];
  const figure = (label: Key, value: number | null, unit = ''): void => {
    if (value === null) return;
    const num = h('b', {}, '0');
    figures.push(div('run-figure', span2(num, unit), h('small', {}, t(label))));
    ends.push(() => { num.textContent = String(Math.round(value)); });
    counts.push(() => countUp(value, (v) => { num.textContent = String(Math.round(v)); }, { delay: 0.35, duration: 0.7 }));
  };
  const taken = sum((s) => s.taken);
  figure('run_goals', sum((s) => s.mine), taken === null ? '' : `/${taken}`);
  figure('run_failed', sum((s) => s.failed));
  figure('run_speed', speed > 0 ? speed : null, 'km/h');
  return {
    el: div('run', div('run-steps', ...rows), div('run-figures', ...figures)),
    enter: () => { rows.forEach((r, i) => unfold(r, { delay: 0.1 + i * 0.09 })); stack(figures, { delay: 0.4, gap: 0.07, distance: 18 }); for (const c of counts) c(); },
    settle: () => { for (const e of ends) e(); },
  };
}
const span2 = (num: HTMLElement, unit: string): HTMLElement => h('span', {}, num, unit ? h('i', {}, unit) : null);
