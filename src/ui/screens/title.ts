import type { AppApi, Unlockable } from '../../core/AppApi';
import { crest, HeroTurn, prompts } from '../components';
import type { Screen, Ui } from '../context';
import { div, h, span } from '../dom';
import type { Key } from '../i18n';
import { icon, studioMark, type IconId } from '../icons';
import { motion, stack, unfold } from '../motion';

type Entry = 'play_now' | 'tournament' | 'versus' | 'training' | 'customization' | 'settings' | 'credits';
const ENTRIES: readonly Entry[] = ['play_now', 'tournament', 'versus', 'training', 'customization', 'settings', 'credits'];
/** The sign of every door. The big action needs none. */
const SIGNS: Readonly<Record<Entry, IconId>> = { play_now: 'double', tournament: 'trophy', versus: 'swap', training: 'target', customization: 'shirt', settings: 'sliders', credits: 'star' };
/** Seconds the cursor must rest on an item before the 3D world follows it. */
const SCENE_DELAY = 0.22;
/** The ball on the spot, for the tag that measures the distance. */
const BALL = { x: 0, y: 0.11, z: 11 } as const;

/** The captain looks past the lens, a shoulder towards the ball: face, crest and chest in one look. He squares up when he is the one chosen. */
const BACK = 0.55;

/** Item chosen last, so coming back from a screen lands on it. */
let last: Entry | null = null;

/** The locked prize that is closest. Grounds go first when nothing has been earned yet: they open with the very first matches. */
export function nextPrize(list: readonly Unlockable[]): Unlockable | null {
  const near = (u: Unlockable): number => u.progress + (u.kind === 'stadium' ? 0.25 : 0);
  return list.reduce<Unlockable | null>((best, u) => (u.progress < 1 && (!best || near(u) > near(best)) ? u : best), null);
}

/** The cup left half way: its round, the rival and, when a tie was interrupted, the goals of the player first. */
function openCup(app: AppApi): { round: Key; rival: string; score: string | null } | null {
  const cup = app.tournament.view;
  if (cup?.status !== 'playing' || !cup.next) return null;
  const home = cup.next.home === cup.teamId;
  const { resume } = cup;
  return { round: `round_${cup.round}` as Key, rival: (home ? cup.next.away : cup.next.home) ?? '', score: resume && (home ? resume : [resume[1], resume[0]]).join('-') };
}

/** Main menu: the poster of the game. The captain under the floodlights, one thing to press, and what is waiting behind it. */
export function titleScreen(ui: Ui): Screen {
  const { app, t } = ui;
  const { career, lastTeam } = app;
  const cup = openCup(app);
  const prize = nextPrize(career.unlockables);
  // A cup under way is what the player came back for: it takes the place of the big action.
  const order: readonly Entry[] = cup ? ['tournament', ...ENTRIES.filter((e) => e !== 'tournament')] : ENTRIES;

  // Back from a friendly the cup is still the first thing: only the smaller doors are remembered.
  const start: Entry = last && last !== 'play_now' ? last : order[0]!;

  const run: Record<Entry, () => void> = {
    play_now: () => ui.go(() => app.goto('teamselect', { mode: 'quick' })),
    tournament: () => ui.go(() => (cup ? app.goto('tournament') : app.goto('teamselect', { mode: 'tournament' }))),
    versus: () => ui.go(() => app.goto('teamselect', { mode: 'versus' })),
    training: () => ui.go(() => app.startTraining('shoot', false)),
    customization: () => ui.go(() => app.goto('customize')),
    settings: () => ui.go(() => app.goto('settings')),
    credits: () => ui.go(() => app.goto('credits')),
  };
  const mainLabel = cup ? (cup.score ? t('resume_tie', { score: cup.score }) : t('resume')) : t('play_now');
  const mainSub = cup ? `${t(cup.round)}: ${app.team(cup.rival).name}` : career.streak > 1 ? t('keep_streak', { n: career.streak }) : app.team(lastTeam).name;

  const items = order.map((id, i) => {
    const text = i === 0 ? span('menu-main', span('menu-label', mainLabel), span('menu-sub', mainSub)) : span('menu-label', t(id));
    const small = id === 'settings' || id === 'credits';
    const b = h('button', { class: `menu-item ${small ? 'is-small' : ''} ${i === 0 ? `is-main ${mainLabel.length > 9 ? 'is-long' : ''}` : ''}`, type: 'button', 'data-f': id, 'data-default': id === start },
      span('un', i === 0 ? null : h('i', { class: 'menu-sign', html: icon(SIGNS[id]) }), text, h('i', { class: 'menu-go', html: icon('double') })));
    b.addEventListener('click', () => { last = id; ui.sound(i === 0 ? 'confirm' : 'click'); run[id](); });
    b.addEventListener('focused', () => preview(id));
    return b;
  });

  // ── What the chosen mode offers ──
  const context = div('ctx');
  const fact = (art: Node, title: string, sub: string, bar?: number): Node[] => [span('ctx-art', art),
    span('ctx-text', bar === undefined ? null : h('small', {}, t('next_prize')), h('b', {}, title), span('', sub), bar === undefined ? null : h('i', { class: 'ctx-bar', style: { '--v': bar } }))];
  const figure = (v: string | number): Node => h('b', { class: 'ctx-figure' }, String(v));
  const drawn = (id: IconId): Node => h('i', { html: icon(id) });
  const reward = (): Node[] => (prize ? fact(prizeArt(prize), prize.name[ui.lang], prize.goal[ui.lang], prize.progress) : fact(crest(app, lastTeam), app.team(lastTeam).name, t('ctx_play')));
  const facts: Record<Entry, () => Node[]> = {
    play_now: reward,
    tournament: () => (cup ? reward() : fact(drawn('trophy'), t('ctx_cup_new'), t('ctx_cup_new_sub'))),
    versus: () => fact(drawn('swap'), t('ctx_versus'), t('ctx_versus_sub')),
    training: () => (career.bestTraining > 0 ? fact(figure(career.bestTraining), t('ctx_training_best'), t('ctx_training_sub')) : fact(drawn('touch'), t('ctx_training'), t('ctx_training_sub'))),
    customization: () => {
      const epithet = career.unlockables.find((u) => u.kind === 'title' && u.value === app.captain.title);
      return fact(figure(app.captain.number), app.captain.name, epithet ? epithet.name[ui.lang] : t('ctx_captain_sub'));
    },
    settings: () => fact(figure(t('lang_name').slice(0, 2)), t('ctx_settings'), t('ctx_settings_sub')),
    credits: () => fact(h('i', { html: studioMark() }), t('cr_team'), t('ctx_credits_sub')),
  };
  let shown: Entry | null = null;
  let rest = 0;
  let scene: 'hero' | 'trophy' = 'hero';
  function preview(id: Entry): void {
    if (shown === id) return;
    shown = id;
    rest = 0;
    context.replaceChildren(...facts[id]());
    unfold(context, { origin: 'right center' });
  }

  const record = career.matches > 0
    ? div('record', ...([['streak', career.streak], ['wins', career.wins], ['titles', career.titles]] as const).map(([k, v]) => span('record-item', h('b', {}, String(v)), t(k)))) : null;
  const tag = div('spot-tag', h('i'), span('', h('b', {}, '11.00'), 'm'));
  const el = h('section', { class: 'screen title' },
    div('title-shade'),
    h('img', { class: 'title-logo', src: './logos/11meters.webp', width: 1068, height: 851, decoding: 'sync', alt: '11 METERS' }),
    h('nav', { class: 'menu lean' }, ...items), tag, div('title-side', context, record), prompts(ui, 'move', 'select'), h('i', { class: 'title-studio', html: studioMark() }));
  preview(start);

  const pose = new HeroTurn(app);
  pose.by(BACK);
  app.menu.hero(app.captainLook(lastTeam));
  app.menu.heroSide(1);
  app.menu.heroFocus('poster');
  app.menu.scene('hero');

  const at = { x: 0, y: 0 };
  return {
    el,
    focus: start,
    enter: () => {
      stack(el.querySelectorAll('.menu-item'), { delay: 0.12, gap: 0.04, distance: 180 });
      stack([el.querySelector('.title-logo')!], { from: 'up', delay: 0.1, distance: 60 });
      if (record) stack(record.children, { from: 'up', delay: 0.35, distance: 40 });
    },
    frame: (dt) => {
      rest += dt;
      const want = shown === 'tournament' && !cup ? 'trophy' : 'hero';
      if (want !== scene && rest > SCENE_DELAY) { scene = want; app.menu.scene(want); }
      pose.toward(shown === 'customization' ? 0 : BACK, motion.reduced ? 10 : dt);
      const seen = scene === 'hero' && rest > 0 && app.menu.project(BALL, at);
      tag.style.transform = `translate3d(${Math.round(at.x)}px, ${Math.round(at.y)}px, 0)`;
      tag.classList.toggle('is-seen', seen);
      tag.classList.toggle('is-left', at.x > window.innerWidth * 0.84);
    },
    dispose: () => pose.undo(),
  };
}

/** A prize in one sign: its colour when it is something to wear, its picture otherwise. */
function prizeArt({ kind, value }: Unlockable): Node {
  if (kind === 'boots' || kind === 'gloves' || kind === 'hair' || kind === 'ball') return h('i', { class: `ctx-swatch is-${kind}`, style: { '--c': value.split(',')[0]!, '--d': value.split(',')[2] ?? value } });
  return h('i', { html: icon('star') });
}
