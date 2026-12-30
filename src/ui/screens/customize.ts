import type { CaptainProfile, HeroFocus, Unlockable } from '../../core/AppApi';
import type { AccessoryId, ClipName } from '../../core/contracts';
import { STANDARD_BALL } from '../../core/constants';
import { CAPTAIN_OPTIONS, captainChoices } from '../../tournaments';
import { crest, header, prompts, stepper, type Row } from '../components';
import type { Screen, Ui } from '../context';
import { div, h, span, wrap } from '../dom';
import type { Key } from '../i18n';
import { icon } from '../icons';
import { stack, unfold } from '../motion';

/** Swatches shown for `CharacterLook.skin` 0..7, light to dark. */
const SKINS = ['#f3c09c', '#e8ab80', '#d99464', '#c57d4d', '#a9653b', '#8a4e2e', '#6b3b25', '#4f2b1d'] as const;
const O = CAPTAIN_OPTIONS;
/** Heights on offer, as scale factors; two decimals so they compare exactly. */
const heights = Array.from({ length: Math.round((O.height.max - O.height.min) / O.height.step) + 1 }, (_, i) => Math.round((O.height.min + i * O.height.step) * 100) / 100);
/** Seconds a celebration plays before the hero stands again. */
const PARTY_TIME = 3.2;

/** Rows that deserve a closer camera than their tab. */
const CLOSE_UP: Readonly<Record<string, HeroFocus>> = { boots: 'feet', head: 'head' };

type Tab = 'face' | 'gear' | 'player';
const TABS: readonly Tab[] = ['face', 'gear', 'player'];
let lastTab: Tab = 'face';

/** Dress the captain: three groups of rows on one side, the live 3D hero on the other. */
export function customizeScreen(ui: Ui): Screen {
  const { app, t } = ui;
  /** Locked things can be tried on, never kept: they live here until the cursor leaves the row. */
  let trial: Partial<CaptainProfile> = {};
  let club = app.lastTeam;
  let party = 0;

  const look = (): CaptainProfile => ({ ...app.captain, ...trial });
  const wear = (clip: ClipName = 'portrait_idle'): void => {
    const { celebration: _celebration, ball, title: _title, ...mine } = look();
    app.menu.hero({ ...app.captainLook(club), ...mine }, clip);
    app.menu.ball(ball);
  };
  const lock = div('lock');
  const showLock = (u: Unlockable | null): void => {
    lock.classList.toggle('is-on', u !== null);
    if (u) lock.replaceChildren(h('i', { html: icon('lock') }), div('lock-text', h('b', {}, u.name[ui.lang]), span('', u.goal[ui.lang])), h('i', { class: 'lock-bar', style: { '--v': u.progress } }));
  };

  type Choice<T> = { value: T; lock: Unlockable | null };
  const free = <T>(values: readonly T[]): Choice<T>[] => values.map((value) => ({ value, lock: null }));
  /** A row over a list of values. Locked ones show what opens them. */
  const pick = <K extends keyof CaptainProfile>(key: K, label: Key, choices: readonly Choice<CaptainProfile[K]>[], show: (v: CaptainProfile[K]) => string | Node, after?: (v: CaptainProfile[K]) => void): Row => stepper(ui, {
    id: String(key), label: t(label), value: () => show(look()[key]),
    change: (dir) => {
      const now = String(look()[key]).toLowerCase();
      const at = Math.max(0, choices.findIndex((c) => String(c.value).toLowerCase() === now));
      const { value, lock: closed } = choices[wrap(at + dir, choices.length)]!;
      const patch = { [key]: value } as Partial<CaptainProfile>;
      trial = closed ? patch : {};
      showLock(closed);
      if (!closed) app.setCaptain(patch);
      if (after) after(value); else wear();
    },
  });
  /** Colours and celebrations that the career opens. */
  const earned = <K extends 'boots' | 'gloves' | 'hairColor' | 'celebration'>(part: K): Choice<CaptainProfile[K]>[] => captainChoices(part, app.career) as Choice<CaptainProfile[K]>[];
  /** Balls and titles: "none" is free, everything else is earned; what is still locked goes last. */
  const prizes = (kind: 'ball' | 'title'): Choice<string>[] => {
    const all = app.career.unlockables.filter((u) => u.kind === kind).map((u) => ({ value: u.value, lock: u.progress >= 1 ? null : u }));
    return [{ value: '', lock: null }, ...all.filter((c) => !c.lock), ...all.filter((c) => c.lock)];
  };
  const ballSwatch = (skin: string): Node => { const [a = '', b = '', c = ''] = (skin || STANDARD_BALL).split(','); return h('i', { class: 'swatch is-ball', style: { '--c': a, '--c2': b, '--c3': c } }); };
  const titleName = (value: string): string => app.career.unlockables.find((u) => u.kind === 'title' && u.value === value)?.name[ui.lang] ?? t('x_none');
  const swatch = (color: string): Node => h('i', { class: 'swatch', style: { '--c': color } });
  /** One accessory out of a group that shares the same place on the body. */
  const extra = (id: string, label: Key, group: readonly (AccessoryId | null)[], show: (v: AccessoryId | null) => string): Row => stepper(ui, {
    id, label: t(label), value: () => show(group.find((g) => g !== null && app.captain.accessories.includes(g)) ?? null),
    change: (dir) => {
      const now = group.find((g) => g !== null && app.captain.accessories.includes(g)) ?? null;
      const v = group[wrap(group.indexOf(now) + dir, group.length)] ?? null;
      app.setCaptain({ accessories: [...app.captain.accessories.filter((a) => !group.includes(a)), ...(v ? [v] : [])] });
      wear();
    },
  });

  const nameRow = (): HTMLElement => {
    const input = h('input', { class: 'name-input', type: 'text', maxlength: O.nameLength, value: app.captain.name, autocomplete: 'off', spellcheck: 'false', 'aria-label': t('c_name'), enterkeyhint: 'done' });
    const row = h('div', { class: 'row name-row', 'data-f': 'name', tabindex: '-1' }, span('row-label', t('c_name')), input);
    const save = (): void => { const v = input.value.trim(); if (v) app.setCaptain({ name: v }); input.value = app.captain.name; wear(); };
    row.addEventListener('click', () => { input.focus(); input.select(); });
    input.addEventListener('keydown', (e) => {
      if (e.code !== 'Enter' && e.code !== 'NumpadEnter' && e.code !== 'Escape') return;
      e.stopPropagation();
      if (e.code === 'Escape') input.value = app.captain.name;
      input.blur();
      row.focus({ preventScroll: true });
    });
    input.addEventListener('change', save);
    return row;
  };
  const groups: Record<Tab, () => HTMLElement[]> = {
    face: () => [
      pick('skin', 'c_skin', free(SKINS.map((_, i) => i)), (v) => swatch(SKINS[v] ?? SKINS[0])),
      pick('face', 'c_face', free(Array.from({ length: O.faces }, (_, i) => i)), (v) => `${v + 1} / ${O.faces}`),
      pick('hair', 'c_hair', free(O.hair), (v) => t(`hair_${v}`)),
      pick('hairColor', 'c_hair_color', earned('hairColor'), swatch),
      pick('facialHair', 'c_beard', free(O.facialHair), (v) => t(`beard_${v}`)),
    ],
    gear: () => [
      stepper(ui, {
        id: 'club', label: t('c_club'), value: () => span('rival', crest(app, club, '', true), h('span', {}, app.team(club).name)),
        change: (dir) => { club = app.teams[wrap(app.teams.findIndex((x) => x.id === club) + dir, app.teams.length)]!.id; wear(); },
      }),
      pick('boots', 'c_boots', earned('boots'), swatch),
      pick('gloves', 'c_gloves', earned('gloves'), swatch),
      pick('ball', 'c_ball', prizes('ball'), ballSwatch),
      extra('head', 'c_head', [null, 'headband', 'nosestrip'], (v) => t(v ? `x_${v as 'headband' | 'nosestrip'}` : 'x_none')),
      extra('arms', 'c_arms', [null, 'wristbands', 'longsleeves'], (v) => t(v ? `x_${v as 'wristbands' | 'longsleeves'}` : 'x_none')),
      extra('band', 'c_band', [null, 'captain'], (v) => t(v ? 'on' : 'off')),
    ],
    player: () => [
      nameRow(),
      pick('number', 'c_number', free(Array.from({ length: O.number.max }, (_, i) => i + O.number.min)), (v) => String(v)),
      pick('build', 'c_build', free(O.builds), (v) => t(`build_${v}`)),
      pick('height', 'c_height', free(heights), (v) => `${Math.round(v * 183)} cm`),
      stepper(ui, { id: 'foot', label: t('c_foot'), value: () => t(`foot_${app.settings.foot}`), change: () => { const foot = app.settings.foot === 'L' ? 'R' : 'L'; app.setSettings({ foot }); app.setCaptain({ foot }); } }),
      pick('celebration', 'c_celebration', earned('celebration'), (v) => t(`cel_${v.replace('celebrate_', '')}` as Key), (v) => { party = PARTY_TIME; wear(v); }),
      pick('title', 'c_title', prizes('title'), titleName),
    ],
  };

  const list = div('cus-list block scroll');
  const tabs = TABS.map((id) => {
    const b = h('button', { class: 'tab', type: 'button', 'data-f': `tab-${id}`, role: 'tab' }, span('un', t(`tab_${id}`)));
    b.addEventListener('click', () => { if (id !== lastTab) { ui.sound('click'); open(id, true); } });
    b.addEventListener('focused', () => { if (id !== lastTab && ui.device !== 'pointer' && ui.device !== 'touch') open(id, true); });
    return b;
  });
  /** The camera goes to what is being changed. */
  function look3d(row: string): void { app.menu.heroFocus(CLOSE_UP[row] ?? (lastTab === 'face' ? 'head' : 'body')); }
  function open(id: Tab, animate: boolean): void {
    lastTab = id;
    leaveRow();
    tabs.forEach((b, i) => { const on = TABS[i] === id; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', String(on)); });
    list.replaceChildren(...groups[id]());
    look3d('');
    if (animate) stack(list.children, { gap: 0.025, distance: 60 });
  }
  function leaveRow(): void { showLock(null); if (Object.keys(trial).length === 0) return; trial = {}; list.querySelectorAll<Row>('.step').forEach((r) => r.paint?.()); wear(); }
  list.addEventListener('focused', leaveRow);
  list.addEventListener('focused', (e) => look3d((e.target as Element).closest('[data-f]')?.getAttribute('data-f') ?? ''));

  const el = h('section', { class: 'screen customize' }, div('cus-shade'), header(ui, t('customization')), h('div', { class: 'tabs lean', role: 'tablist' }, ...tabs), list, lock, prompts(ui, 'move', 'change', 'back'));
  open(lastTab, false);
  app.menu.heroSide(1);
  wear();
  el.addEventListener('pointermove', (e) => { if (e.buttons & 1 && !(e.target as Element).closest('[data-f]')) app.menu.turnHero(e.movementX * 0.012); });

  return {
    el,
    focus: list.querySelector<HTMLElement>('[data-f]')?.dataset.f ?? 'back',
    enter: () => {
      unfold(el.querySelector('.head-title'), { delay: 0.08 });
      stack(tabs, { delay: 0.12 });
      stack(list.children, { delay: 0.18 });
    },
    frame: (dt) => { if (party > 0) { party -= dt; if (party <= 0) wear(); } },
  };
}
