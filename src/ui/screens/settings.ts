import type { QualityTier, Settings } from '../../core/contracts';
import { button, header, level, prompts, stepper, type Row } from '../components';
import type { Screen, Ui } from '../context';
import { div, h, wrap } from '../dom';
import type { Key } from '../i18n';
import { hintMemory } from '../hud/hints';
import { stack, unfold } from '../motion';

const QUALITIES: readonly (QualityTier | 'auto')[] = ['auto', 'low', 'medium', 'high', 'ultra'];
type Amount = 'master' | 'music' | 'sfx' | 'crowd' | 'cameraShake';
type Flag = 'dynamicResolution' | 'reducedMotion' | 'replays' | 'aimAssist';

/** Every option of the game. Changes apply at once: there is nothing to save. */
export function settingsScreen(ui: Ui): Screen {
  const { app, t } = ui;
  const amount = (key: Amount, label: Key): Row => level(ui, { id: key, label: t(label), value: () => app.settings[key], set: (v) => app.setSettings({ [key]: v } as Partial<Settings>) });
  const flag = (key: Flag, label: Key): Row => stepper(ui, { id: key, label: t(label), value: () => t(app.settings[key] ? 'on' : 'off'), change: () => app.setSettings({ [key]: !app.settings[key] } as Partial<Settings>) });

  const game = group('g_game',
    // The whole interface is rebuilt in the other language; the cursor stays on this row.
    stepper(ui, { id: 'lang', label: t('language'), start: true, value: () => t('lang_name'), change: () => app.setSettings({ lang: app.settings.lang === 'es' ? 'en' : 'es' }) }),
    stepper(ui, { id: 'foot', label: t('foot'), value: () => t(`foot_${app.settings.foot}`), change: () => { const foot = app.settings.foot === 'L' ? 'R' : 'L'; app.setSettings({ foot }); app.setCaptain({ foot }); } }),
    flag('aimAssist', 'assist'), flag('replays', 'replays'));
  const picture = group('g_picture',
    stepper(ui, { id: 'quality', label: t('quality'), value: () => (app.settings.quality === 'auto' ? `${t('q_auto')} · ${t(`q_${app.tier}`)}` : t(`q_${app.settings.quality}`)), change: (dir) => app.setSettings({ quality: QUALITIES[wrap(QUALITIES.indexOf(app.settings.quality) + dir, QUALITIES.length)]! }) }),
    flag('dynamicResolution', 'dynres'), amount('cameraShake', 'shake'), flag('reducedMotion', 'reduced'));
  const sound = group('g_sound', amount('master', 'master'), amount('music', 'music'), amount('sfx', 'sfx'), amount('crowd', 'crowd'));
  const reset = button(ui, { id: 'reset', kind: 'quiet', label: t('reset'), press: () => ui.ask({ title: 'reset_q', text: 'reset_sub', yes: 'erase', no: 'keep', onYes: () => { app.resetData(); hintMemory.forget(); ui.refresh(); } }) });

  const HELP: Readonly<Record<string, Key>> = {
    lang: 'h_lang', foot: 'h_foot', aimAssist: 'h_assist', replays: 'h_replays', quality: 'h_quality', dynamicResolution: 'h_dynres', cameraShake: 'h_shake', reducedMotion: 'h_reduced',
    master: 'h_master', music: 'h_music', sfx: 'h_sfx', crowd: 'h_crowd', reset: 'h_reset',
  };
  const help = h('p', { class: 'set-help' });

  function group(title: Key, ...rows: HTMLElement[]): HTMLElement { return div('set-group', h('h2', {}, t(title)), div('set-rows block', ...rows)); }

  const el = h('section', { class: 'screen settings' }, div('set-shade'), header(ui, t('settings')), div('set-body scroll', game, picture, sound, reset), help, prompts(ui, 'move', 'change', 'back'));
  el.addEventListener('focused', (e) => { const key = HELP[(e.target as HTMLElement).dataset.f ?? '']; help.textContent = key ? t(key) : ''; });
  return {
    el,
    focus: 'lang',
    enter: () => {
      unfold(el.querySelector('.head-title'), { delay: 0.08 });
      el.querySelectorAll('.set-group').forEach((g, i) => stack([g.firstElementChild!, ...g.lastElementChild!.children], { delay: 0.12 + i * 0.07, gap: 0.025, distance: 70 }));
    },
  };
}
