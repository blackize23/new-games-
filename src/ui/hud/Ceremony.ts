import type { Side } from '../../core/contracts';
import { beat, pulse, SONG, span } from '../../ceremony/score';
import { crest, tint } from '../components';
import type { Ui } from '../context';
import { div, h } from '../dom';
import { fold, rest, slam, stack, unfold, victory } from '../motion';
import { cupRun } from './cupRun';

/** Seconds that the word takes to land: it starts this early, so that it lands on the music. */
const FALL = 0.28;
/** Seconds that the offer to leave stays. */
const OFFER = 3;
/** What is on the screen, and from which second of the song. */
const ACTS = [
  { name: 'none', at: -Infinity },
  { name: 'word', at: SONG.anthem - FALL },
  { name: 'club', at: span('club').at - FALL / 2 },
  { name: 'run', at: SONG.last },
] as const;
type Act = (typeof ACTS)[number]['name'];

/**
 * The words of the ceremony of the champions: nothing until the last third of the song, then CAMPEONES, the club, and the way to the cup.
 * They follow the clock of the ceremony, so each one lands on its beat.
 */
export class CeremonyWords {
  readonly el = div('cer');
  private readonly strip = div('cer-strip');
  private readonly panel = div('cer-panel');
  private readonly offer = div('cer-offer');
  private act: Act = 'none';
  private offered = 0;

  constructor(private readonly ui: Ui) { this.el.append(this.strip, this.panel, this.offer); }

  /** Empty the screen. */
  clear(): void {
    this.act = 'none';
    this.offered = 0;
    for (const x of [this.strip, this.panel, this.offer]) { rest(x); x.classList.remove('is-on'); x.replaceChildren(); }
  }

  /** Once per frame with the second of the song, null outside of the ceremony. */
  frame(dt: number, song: number | null): void {
    if (this.offered > 0 && (this.offered -= dt) <= 0) fold(this.offer, () => this.offer.classList.remove('is-on'));
    if (song === null) { if (this.act !== 'none') this.clear(); return; }
    let act: Act = 'none';
    for (const a of ACTS) if (song >= a.at) act = a.name;
    if (act !== this.act) { this.act = act; this.show(act); }
    if (act === 'word' && !this.ui.app.settings.reducedMotion) this.el.style.setProperty('--beat', (1 + pulse(song) * 0.025 * Math.min(1, Math.max(0, song - beat(33)))).toFixed(4));
  }

  /** The first tap does not leave: it offers to. */
  leaving(): void {
    this.offered = OFFER;
    this.offer.replaceChildren(h('b', {}, this.ui.t(this.ui.device === 'touch' ? 'skip_tap' : 'skip_press')));
    this.offer.classList.add('is-on');
    unfold(this.offer, { origin: 'right center' });
  }

  private show(act: Act): void {
    const { app, t } = this.ui;
    const setup = app.matchSetup, side = app.match?.score.winner as Side | null | undefined;
    if (!setup || !side) return;
    const team = setup[side];
    this.el.style.setProperty('--club', tint(team));
    if (act === 'word') {
      this.strip.replaceChildren(h('i', { class: 'v-blade' }), h('i', { class: 'v-blade' }), h('b', { class: 'v-word cer-word' }, t('champions')));
      this.strip.className = 'cer-strip is-on';
      victory(this.strip);
    } else if (act === 'club') {
      const name = h('b', { class: 'cer-name' }, ...team.name.split(' ').map((w) => h('span', {}, w)));
      const badge = h('span', { class: 'cer-crest' }, crest(app, team.id)), line = h('small', { class: 'cer-line' }, `${t('champions')} / ${t('cup_name')}`);
      const sweep = h('i', { class: 'cer-sweep' });
      this.strip.replaceChildren(h('i', { class: 'v-blade' }), h('i', { class: 'v-blade' }), div('cer-club', badge, div('cer-who', name, line)), sweep);
      this.strip.className = 'cer-strip is-on is-club';
      fold(sweep, () => sweep.remove());
      slam(badge, { from: 2, delay: 0.05 });
      stack([...name.children, line], { delay: 0.12, gap: 0.07, distance: 120 });
    } else if (act === 'run') {
      if (this.strip.classList.contains('is-on')) fold(this.strip, () => this.strip.classList.remove('is-on'));
      const run = cupRun(this.ui, team.id, app.match!.result().stats.bestSpeedKmh[side]);
      const title = h('h1', { class: 'res-title' }, t('champions')), line = h('p', { class: 'res-line' }, t('champion_line'));
      const shade = div('res-shade');
      this.panel.replaceChildren(shade, div('res-main is-cup', title, line, run.el, div('res-actions')));
      this.panel.className = 'cer-panel results is-win is-champion is-on';
      unfold(shade);
      slam(title, { from: 1.6, delay: 0.12 });
      run.enter();
    } else this.clear();
  }
}
