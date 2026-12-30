import type { Unlockable } from '../../core/AppApi';
import type { Difficulty, GameMode, MatchSetup, StadiumId, TeamDef } from '../../core/contracts';
import { button, crest, header, prompts, stars, stat, stepper, tint, type Row } from '../components';
import type { Screen, Ui } from '../context';
import { div, h, span, wrap } from '../dom';
import type { Key } from '../i18n';
import { icon } from '../icons';
import { shake, slam, stack, unfold } from '../motion';
import { versusGuide } from './versusGuide';

const DIFFICULTIES: readonly Difficulty[] = ['rookie', 'pro', 'legend'];
const STADIUMS: readonly StadiumId[] = ['caldera', 'harbor', 'rooftop'];
/** Seconds the cursor rests on a crest before the 3D hero changes shirt. */
const DRESS_DELAY = 0.12;

/** Choices kept between visits. */
const memory: { difficulty: Difficulty; stadium: StadiumId } = { difficulty: 'pro', stadium: 'caldera' };

/** Crest wall with the hero wearing the chosen kit; also the club choice of the cup and of both players in versus. */
export function teamSelectScreen(ui: Ui): Screen {
  const { app, t } = ui;
  const mode: GameMode = app.params.mode ?? 'quick';
  const versus = mode === 'versus';
  let mine = app.team(app.lastTeam);
  let rival: TeamDef | null = null;
  /** Versus: whose turn it is to pick. */
  let turn: 1 | 2 = 1;
  let undressed = 0;
  /** Club on show. A mouse passing over a crest only shows it; the choice is `mine` or `rival`. */
  let shown = mine;

  const titleKey = (): Key => (versus ? (turn === 1 ? 'pick_p1' : 'pick_p2') : mode === 'tournament' ? 'pick_cup' : 'pick_club');
  const head = header(ui, t(titleKey()));

  // ── Who ──
  const name = h('h2', { class: 'club-name' });
  const motto = h('p', { class: 'club-motto' });
  const starBox = span('club-stars');
  const stats = div('club-stats');
  const info = div('club', name, div('club-line', starBox, motto));

  const tiles = app.teams.map((team) => {
    const b = h('button', { class: 'tile', type: 'button', 'data-f': team.id, 'aria-label': team.name }, span('un', crest(app, team.id), h('b', { class: 'tile-short' }, team.short)));
    b.addEventListener('focused', (e) => { if ((e as CustomEvent<{ hover: boolean }>).detail.hover) show(team); else choose(team); });
    b.addEventListener('click', () => {
      if (versus && turn === 2 && team === mine) { ui.sound('deny'); shake(b); return; }
      ui.sound('click');
      choose(team);
      if (versus && turn === 1) secondTurn(); else ui.focus.set(go);
    });
    return b;
  });
  const wall = h('div', { class: 'wall lean scroll', role: 'group', 'aria-label': t(titleKey()) }, ...tiles);

  /** Name of the group plus its mean: the only figure that fits on a phone. */
  const groupHead = (key: Key, skill: object): HTMLElement => { const v = Object.values(skill) as number[]; return h('h3', {}, t(key), h('b', {}, String(Math.round(v.reduce((a, b) => a + b, 0) / v.length)))); };
  function describe(team: TeamDef): void {
    name.replaceChildren(...team.name.split(' ').map((w) => h('span', {}, w)));
    name.classList.toggle('is-long', Math.max(...team.name.split(' ').map((w) => w.length)) > 8);
    motto.textContent = team.motto[ui.lang];
    starBox.replaceChildren(stars(team.stars));
    const { shooter: s, keeper: k } = team;
    stats.replaceChildren(
      div('stat-group', groupHead('shooting', s), stat(t('power'), s.power), stat(t('accuracy'), s.accuracy), stat(t('curve'), s.curve), stat(t('composure'), s.composure)),
      div('stat-group', groupHead('keeping', k), stat(t('reflexes'), k.reflexes), stat(t('reach'), k.reach), stat(t('reading'), k.reading), stat(t('nerve'), k.composure)));
    el.style.setProperty('--club', tint(team));
  }
  function show(team: TeamDef): void {
    if (team === shown) return;
    shown = team;
    undressed = DRESS_DELAY;
    describe(team);
    slam(name, { from: 1.25 });
  }
  function choose(team: TeamDef): void {
    if (versus && turn === 2) { if (team !== mine) rival = team; } else { mine = team; if (rival === team) rival = null; }
    show(team);
    paint();
  }
  function secondTurn(): void {
    turn = 2;
    head.querySelector('.head-title')!.textContent = t('pick_p2');
    slam(head.querySelector('.head-title'));
    const other = app.teams.find((x) => x !== mine)!;
    ui.focus.set(tiles[app.teams.indexOf(other)]!, { quiet: true });
  }

  // ── Against whom, how and where ──
  const rows: Row[] = [];
  const cycle = <T>(all: readonly T[], now: T, dir: number): T => all[wrap(all.indexOf(now) + dir, all.length)]!;
  if (mode === 'quick') {
    rows.push(stepper(ui, {
      id: 'rival', label: t('rival'), cls: 'is-rival',
      value: () => (rival ? span('rival', crest(app, rival.id), h('span', {}, rival.name)) : span('rival', t('random'))),
      change: (dir) => { const options: (TeamDef | null)[] = [null, ...app.teams.filter((x) => x !== mine)]; rival = cycle(options, rival, dir); paint(); },
    }));
  }
  if (!versus) rows.push(stepper(ui, { id: 'difficulty', label: t('difficulty'), value: () => t(memory.difficulty), change: (dir) => { memory.difficulty = cycle(DIFFICULTIES, memory.difficulty, dir); } }));
  /** Stadium on show; a locked one can be visited but not played in. */
  let ground = memory.stadium;
  const stadiumLock = (): Unlockable | undefined => app.career.unlockables.find((u) => u.kind === 'stadium' && u.value === ground && u.progress < 1);
  if (mode !== 'tournament') {
    const row = stepper(ui, {
      id: 'stadium', label: t('stadium'),
      value: () => { const lock = stadiumLock(); return lock ? span('rival is-locked', h('i', { html: icon('lock') }), h('span', {}, lock.goal[ui.lang])) : t(ground); },
      change: (dir) => { ground = cycle(STADIUMS, ground, dir); if (!stadiumLock()) memory.stadium = ground; void app.menu.stadium(ground); },
    });
    rows.push(row);
  }
  const pair = versus ? div('pair') : null;
  const go = button(ui, {
    id: 'go', kind: 'primary', label: t(mode === 'tournament' ? 'start_cup' : 'kick_off'), start: true,
    press: () => {
      if (stadiumLock()) { shake(rows.at(-1)!); return false; }
      if (versus && turn === 1) { secondTurn(); return true; }
      if (versus) { guide(); return true; }
      ui.go(() => (mode === 'tournament' ? app.tournament.start(mine.id, memory.difficulty) : app.startMatch(quickSetup())));
      return true;
    },
  });
  const quickSetup = (): Partial<MatchSetup> => ({ mode: 'quick', home: mine, ...(rival ? { away: rival } : {}), humans: ['home'], difficulty: memory.difficulty, stadium: memory.stadium });
  function guide(): void {
    const away = rival ?? app.teams.find((x) => x !== mine)!;
    versusGuide(ui, el, mine, away, () => ui.go(() => app.startMatch({ mode: 'versus', home: mine, away, humans: ['home', 'away'], firstShooter: 'home', stadium: memory.stadium })));
  }
  function paint(): void {
    tiles.forEach((b, i) => { b.classList.toggle('is-mine', app.teams[i] === mine); b.classList.toggle('is-rival', app.teams[i] === rival); });
    for (const r of rows) r.paint();
    pair?.replaceChildren(crest(app, mine.id), h('b', {}, mine.short), h('i', {}, t('vs')), h('b', {}, rival?.short ?? '?'), rival ? crest(app, rival.id) : span('crest is-empty'));
  }

  const bar = div('deal', pair, ...rows, go);
  const el = h('section', { class: `screen teamselect is-${mode}` }, div('ts-shade'), head, wall, stats, info, bar, prompts(ui, 'move', 'select', 'back'));
  describe(mine);
  paint();
  app.menu.hero(app.captainLook(mine.id));
  // Another visit may have left a locked ground on show.
  if (mode !== 'tournament') void app.menu.stadium(ground);
  app.menu.heroSide(1);

  // The mouse leaves the wall: back to the club that has been chosen.
  wall.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') show(versus && turn === 2 ? rival ?? mine : mine); });
  // Drag anywhere on the picture to turn the hero.
  el.addEventListener('pointermove', (e) => { if (e.buttons & 1 && !(e.target as Element).closest('[data-f]')) app.menu.turnHero(e.movementX * 0.012); });

  return {
    el,
    focus: versus ? mine.id : 'go',
    enter: () => {
      stack(tiles, { from: 'left', delay: 0.1, gap: 0.014, distance: 120 });
      slam(name, { from: 1.8, delay: 0.24 });
      stack(stats.children, { from: 'left', delay: 0.26 });
      stack(bar.children, { from: 'down', delay: 0.2, distance: 60 });
      unfold(head.querySelector('.head-title'), { delay: 0.08 });
    },
    frame: (dt) => {
      if (undressed <= 0) return;
      undressed -= dt;
      if (undressed <= 0) app.menu.hero(app.captainLook(shown.id));
    },
    back: () => {
      if (!versus || turn === 1) return false;
      turn = 1;
      rival = null;
      head.querySelector('.head-title')!.textContent = t('pick_p1');
      ui.sound('back');
      ui.focus.set(tiles[app.teams.indexOf(mine)]!, { quiet: true });
      paint();
      return true;
    },
  };
}
