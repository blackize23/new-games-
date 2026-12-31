import type { BracketTie, TournamentView } from '../../core/AppApi';
import type { TeamDef } from '../../core/contracts';
import { COMPETITION } from '../../tournaments';
import { button, crest, header, prompts, stars } from '../components';
import type { Screen, Ui } from '../context';
import { div, h, span } from '../dom';
import type { Key } from '../i18n';
import { icon } from '../icons';
import { slam, stack, unfold } from '../motion';

/** Depth of each round from the edge of the bracket to its centre, 0..0.5: as columns when wide, as rows when tall. */
const DEPTH = { wide: [0.07, 0.2, 0.305, 0.385], tall: [0.066, 0.193, 0.3, 0.402] } as const;

/** One team standing in one round. */
interface Spot { team: string | null; tie: BracketTie; round: number; index: number; side: 0 | 1 }

/** The cup: all sixteen clubs on one mirrored bracket, the path of the player lit, and the next rival at the bottom. */
export function tournamentScreen(ui: Ui): Screen {
  const { app, t } = ui;
  const view = app.tournament.view;
  if (!view) return noCup(ui);
  const next = view.status === 'playing' ? view.next : null;
  const rival = next && (next.home === view.teamId ? next.away : next.home);
  const abandon = button(ui, { id: 'abandon', kind: 'quiet', label: t('abandon'), press: () => ui.ask({ title: 'abandon_q', text: 'abandon_sub', yes: 'leave', no: 'stay', onYes: () => { app.tournament.abandon(); ui.go(() => app.goto('title')); } }) });

  const foot = rival ? nextTie(ui, view, app.team(rival)) : over(ui, view);
  const el = h('section', { class: `screen cup is-${view.status}` },
    div('cup-shade is-open'), header(ui, t('cup_name'), view.status === 'playing' ? h('p', { class: 'head-note' }, t(`round_${view.round}` as Key)) : null, view.status === 'playing' ? abandon : null),
    bracket(ui, view), foot, prompts(ui, 'select', 'back'));
  // The bracket is cut open in the middle: the real cup stands there, live.
  app.menu.scene('trophy');
  return {
    el,
    focus: 'play',
    enter: () => {
      const byRound = (r: number): NodeListOf<Element> => el.querySelectorAll(`.node[data-round="${r}"] .node-in`);
      for (let r = 0; r < 4; r++) stack(byRound(r), { from: 'up', delay: 0.08 + r * 0.1, gap: 0.012, distance: 24 });
      slam(el.querySelector('.cup-centre'), { from: 1.8, delay: 0.5 });
      unfold(foot, { delay: 0.2 });
      stack(foot.querySelectorAll('.foot-in > *'), { delay: 0.3 });
    },
  };
}

function bracket(ui: Ui, view: TournamentView): HTMLElement {
  const { app, t } = ui;
  const spots: Spot[] = view.ties.flatMap((tie) => ([0, 1] as const).map((side) => ({ team: side === 0 ? tie.home : tie.away, tie, round: tie.round, index: tie.slot * 2 + side, side })));
  /** Position along the depth (0..1 across the bracket) and along the breadth. */
  const place = (round: number, index: number, shape: keyof typeof DEPTH): { d: number; b: number } => {
    const half = 8 >> round;
    const far = index >= half;
    const depth = DEPTH[shape][round]!;
    return { d: far ? 1 - depth : depth, b: ((index % half) + 0.5) / half };
  };
  const nodes = spots.map(({ team, tie, round, index, side }) => {
    const p = place(round, index, 'wide');
    const lost = tie.winner !== null && tie.winner !== team;
    const mine = team !== null && team === view.teamId;
    return h('div', {
      class: `node ${team ? '' : 'is-open'} ${lost ? 'is-out' : ''} ${mine ? 'is-mine' : ''} ${index >= 8 >> round ? 'is-far' : ''}`,
      'data-round': round, style: { '--d': p.d, '--dt': place(round, index, 'tall').d, '--b': p.b }, title: team ? app.team(team).name : undefined,
    }, div('node-in', team ? crest(app, team, '', true) : h('i', { class: 'node-hole' }), team ? h('b', { class: 'node-short' }, app.team(team).short) : null, tie.score ? h('b', { class: 'node-score' }, String(tie.score[side])) : null));
  });

  // Two copies of the lines, one per orientation: CSS shows the one that fits.
  const wire = (tall: boolean): string => {
    const shape = tall ? 'tall' : 'wide';
    const paths = spots.filter((s) => s.round < 3).map((s) => {
      const a = place(s.round, s.index, shape);
      const b = place(s.round + 1, s.index >> 1, shape);
      const mid = (a.d + b.d) / 2;
      const at = (d: number, br: number): string => (tall ? `${br * 1000} ${d * 1000}` : `${d * 1000} ${br * 1000}`);
      const won = s.tie.winner !== null && s.tie.winner === s.team;
      const cls = won && s.team === view.teamId ? 'is-path' : won ? 'is-won' : '';
      return { rank: cls === 'is-path' ? 2 : cls ? 1 : 0, svg: `<path class="${cls}" d="M${at(a.d, a.b)}L${at(mid, a.b)}L${at(mid, b.b)}L${at(b.d, b.b)}"/>` };
    });
    return `<svg class="wires ${tall ? 'is-tall' : 'is-wide'}" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">${paths.sort((x, y) => x.rank - y.rank).map((p) => p.svg).join('')}</svg>`;
  };
  const champion = view.ties.find((x) => x.round === 3)?.winner ?? null;
  const centre = div(`cup-centre ${champion ? 'is-won' : ''}`, champion ? crest(app, champion) : null, h('b', {}, champion ? app.team(champion).name : t('round_3')));
  return div('bracket', h('div', { class: 'wire-box', html: wire(false) + wire(true) }), ...nodes, centre);
}

/** Who comes next, how they shoot, and the button that starts it. */
function nextTie(ui: Ui, view: TournamentView, rival: TeamDef): HTMLElement {
  const { app, t } = ui;
  const { left, center, right, panenka, feint, boldness } = rival.tendencies;
  const sum = left + center + right || 1;
  const habit: Key = panenka > 0.15 ? 'habit_chip' : feint > 0.3 ? 'habit_feint' : boldness > 0.65 ? 'habit_bold' : 'habit_safe';
  // As the goalkeeper sees it: the shooter's right is the left of the picture.
  const zones = [right, center, left].map((v) => { const share = v / sum; return h('i', { style: { '--v': share } }, h('b', {}, `${Math.round(share * 100)}`, h('small', {}, '%'))); });
  // In the order of the two crests: the player first.
  const goals = view.resume && (view.next?.home === view.teamId ? view.resume : [view.resume[1], view.resume[0]]);
  return div('cup-foot', div('foot-in',
    div('tie', crest(app, view.teamId), h('i', { class: 'tie-vs' }, t('vs')), crest(app, rival.id)),
    div('tie-who', h('small', { class: 'tie-level' }, span('', t('next_rival')), h('b', {}, `${t('difficulty')}: ${t(COMPETITION.ladder[view.difficulty][view.round])}`)), h('h2', {}, rival.name), span('tie-line', stars(rival.stars), t(habit))),
    div('scout', h('small', {}, t('scout')), div('scout-goal', ...zones)),
    button(ui, { id: 'play', kind: 'primary', label: goals ? t('resume_tie', { score: goals.join('-') }) : t('play_tie'), start: true, press: () => ui.go(() => app.tournament.playNext()) })));
}

/** The run is finished: say how, and offer another one. */
function over(ui: Ui, view: TournamentView): HTMLElement {
  const { app, t } = ui;
  const won = view.status === 'champion';
  return div('cup-foot', div('foot-in',
    div('tie', crest(app, view.teamId)),
    div('tie-who', h('small', {}, app.team(view.teamId).name), h('h2', {}, t(won ? 'cup_won' : 'cup_out'))),
    button(ui, { id: 'play', kind: 'primary', label: t('new_cup'), start: true, press: () => ui.go(() => app.goto('teamselect', { mode: 'tournament' })) })));
}

function noCup(ui: Ui): Screen {
  const { app, t } = ui;
  return {
    el: h('section', { class: 'screen cup is-none' }, div('cup-shade'), header(ui, t('cup_name')),
      div('cup-none', h('i', { html: icon('trophy') }), h('h2', {}, t('ctx_cup_new')), h('p', {}, t('ctx_cup_new_sub')),
        button(ui, { id: 'play', kind: 'primary', label: t('pick_cup'), start: true, press: () => ui.go(() => app.goto('teamselect', { mode: 'tournament' })) }))),
    focus: 'play',
  };
}
