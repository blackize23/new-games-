import { SONG } from '../../ceremony/score';
import type { Difficulty, KickMark, MatchResult, Side } from '../../core/contracts';
import { button, crest, prompts } from '../components';
import type { Screen, Ui } from '../context';
import { div, h, measureEm, span } from '../dom';
import type { Key } from '../i18n';
import { icon } from '../icons';
import { cupRun } from '../hud/cupRun';
import { countUp, slam, stack, unfold } from '../motion';

/** Marks of one side as leaning ticks. */
export const marks = (list: readonly KickMark[]): HTMLElement => h('span', { class: 'marks' }, ...list.map((m) => h('i', { class: `mark is-${m ?? 'open'}` })));

/** The next level, offered to whoever has just won a friendly without suffering: by two goals or for the second time running. */
export function nextLevel(difficulty: Difficulty, margin: number, streak: number): Difficulty | null {
  const up: Record<Difficulty, Difficulty | null> = { rookie: 'pro', pro: 'legend', legend: null };
  return margin >= 2 || streak >= 2 ? up[difficulty] : null;
}

/** Score, statistics, rewards and the one big button that keeps the game going. */
export function resultsScreen(ui: Ui): Screen {
  const { app, t } = ui;
  const last = app.lastResult;
  if (!last) return empty(ui);
  const { result, human, won, tournament, unlocked } = last;
  const { setup, score } = result;
  /** The cup is won: what the cup says, or the ceremony that is going on behind. */
  const champion = tournament === 'champion' || (app.match?.ceremony ?? null) !== null;
  const headline: Key = champion ? 'champions' : human ? (won ? 'victory' : 'defeat') : 'full_time';
  const winner = score.winner ? setup[score.winner] : null;
  // Between two people the news is who won, not that it is over.
  const club = human === null ? winner : null;
  const line = champion ? t('champion_line') : tournament === 'eliminated' ? t('eliminated_line')
    : club ? t('wins_match') : won && app.career.streak > 1 ? t('on_streak', { n: app.career.streak }) : human ? `${t(setup.stadium)} / ${t(setup.difficulty)}` : t(setup.stadium);

  const figure: Record<Side, HTMLElement> = { home: h('b', { class: 'res-num' }, '0'), away: h('b', { class: 'res-num' }, '0') };
  const row = (side: Side): HTMLElement => div(`res-side is-${side} ${score.winner === side ? 'is-winner' : ''}`,
    crest(app, setup[side].id), h('span', { class: 'res-club' }, setup[side].name), marks(score.marks[side]), figure[side]);
  const board = div('res-board', row('home'), row('away'));

  const again = (): void => ui.go(() => app.rematch());
  const cup = (): void => ui.go(() => app.goto('tournament'));
  const primary = tournament === 'advanced' ? button(ui, { id: 'next', kind: 'primary', label: t('continue_cup'), icon: 'trophy', start: true, press: cup })
    : tournament ? button(ui, { id: 'next', kind: 'primary', label: t('new_cup'), icon: 'trophy', start: true, press: () => ui.go(() => app.goto('teamselect', { mode: 'tournament' })) })
      : button(ui, { id: 'rematch', kind: 'primary', label: t('rematch'), icon: 'replay', start: true, press: again });
  const level = human && won && !tournament ? nextLevel(setup.difficulty, Math.abs(score.home - score.away), app.career.streak) : null;
  const second = tournament ? button(ui, { id: 'cup', label: t('see_cup'), press: cup })
    : level ? button(ui, { id: 'level', label: t('step_up', { level: t(level) }), press: () => ui.go(() => app.rematch(level)) })
    : button(ui, { id: 'clubs', label: t('change_clubs'), press: () => ui.go(() => app.goto('teamselect', { mode: setup.mode })) });
  /** The cup has been won: its whole way takes the place of the last match, and the ceremony goes on behind. */
  const run = champion && human ? cupRun(ui, setup[human].id, result.stats.bestSpeedKmh[human]) : null;
  const continued = run !== null && (app.match?.ceremony ?? 0) >= SONG.last;
  const actions = div('res-actions', primary, div('res-more', tournament === 'advanced' ? null : second, button(ui, { id: 'home', label: t('home'), press: () => ui.go(() => app.goto('title')) })));

  const SHOWN = 3;
  const prizes = unlocked.slice(0, SHOWN).map((u) => div('prize', h('i', { html: icon('star') }), span('prize-text', h('b', {}, u.name[ui.lang]), h('small', {}, t('unlocked')))));
  const more = (kind: string, n: number): void => { if (n > 0) prizes.push(div(`prize is-more ${kind}`, span('prize-text', h('b', {}, `+${n}`)))); };
  more('is-beyond', unlocked.length - SHOWN);
  // Phones only have room for the first prize next to the hero.
  more('is-rest', unlocked.length - 1);
  const headTitle = club ? h('h1', { class: 'res-title is-club' }, ...club.name.split(' ').map((w) => h('span', {}, w))) : h('h1', { class: 'res-title' }, t(headline));
  const el = h('section', { class: `screen results ${human && !won ? 'is-loss' : 'is-win'} ${run ? 'is-champion' : ''}` },
    div('res-shade'),
    div(`res-main ${run ? 'is-cup' : ''}`, headTitle, h('p', { class: 'res-line' }, line), ...(run ? [run.el] : [board, versusStats(ui, result)]), actions),
    prizes.length > 0 ? div('prizes', ...prizes) : null, prompts(ui, 'move', 'select'));

  return {
    el,
    enter: () => {
      if (club) measureEm(headTitle);
      // The words of the ceremony are already there: only what can be pressed comes in.
      if (!continued) { slam(headTitle, { from: 2.2, delay: 0.12 }); run?.enter(); }
      else run.settle();
      board.querySelectorAll('.res-side').forEach((s, i) => unfold(s, { delay: 0.22 + i * 0.07 }));
      (['home', 'away'] as const).forEach((side, i) => countUp(score[side], (v) => { figure[side].textContent = String(Math.round(v)); }, { delay: 0.34, duration: 0.35 + i * 0.1 }));
      stack(el.querySelectorAll('.duel'), { delay: 0.4 });
      stack(actions.querySelectorAll('.btn'), { delay: 0.2, gap: 0.05 });
      stack(el.querySelectorAll('.prize'), { from: 'right', delay: 0.6 });
    },
    back: () => { ui.sound('back'); ui.go(() => app.goto(tournament ? 'tournament' : 'title')); return true; },
  };
}

/** Four figures, one bar each, both clubs pulling from the middle. */
function versusStats(ui: Ui, { stats }: MatchResult): HTMLElement {
  const { t } = ui;
  const duel = (label: Key, a: number, b: number, unit = ''): HTMLElement => {
    const total = Math.max(1, a + b);
    const num = (v: number, best: boolean): HTMLElement => h('b', { class: best ? 'is-best' : '' }, `${Math.round(v)}${unit}`);
    return div('duel', num(a, a > b), span('duel-label', t(label)), num(b, b > a), h('i', { class: 'duel-bar', style: { '--a': a / total, '--b': b / total } }));
  };
  return div('duels',
    duel('s_perfect', stats.perfect.home, stats.perfect.away), duel('s_saves', stats.saves.home, stats.saves.away),
    duel('s_corners', stats.topCorners.home, stats.topCorners.away), duel('s_speed', stats.bestSpeedKmh.home, stats.bestSpeedKmh.away));
}

/** Reached only by address bar: nothing has been played yet. */
function empty(ui: Ui): Screen {
  const { app, t } = ui;
  return {
    el: h('section', { class: 'screen results' }, div('res-shade'), div('res-main', h('h1', { class: 'res-title' }, t('full_time')),
      div('res-actions', button(ui, { id: 'play', kind: 'primary', label: t('play_now'), start: true, press: () => ui.go(() => app.startMatch()) }), button(ui, { id: 'home', label: t('home'), press: () => ui.go(() => app.goto('title')) })))),
  };
}
