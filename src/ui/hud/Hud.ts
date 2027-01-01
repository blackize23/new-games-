import { GOAL } from '../../core/constants';
import type { KickOutcome, MatchSetup, MatchStage, Side, TimingQuality, Vec2, Vec3 } from '../../core/contracts';
import { button, crest, tint } from '../components';
import type { Ui } from '../context';
import { div, h, measureEm, setText, span } from '../dom';
import type { Key } from '../i18n';
import { icon } from '../icons';
import { countUp, fold, rest, slam, stack, unfold, victory } from '../motion';
import { divePad } from './DivePad';
import { hintMemory, type HintId } from './hints';
import { outcomeWord, rivalOf, stake, verdict } from './outcome';
import { tagSpot } from './place';
import { ScoreBug } from './ScoreBug';

/** Seconds the timing verdict stays by the ball. */
const VERDICT_TIME = 0.95;
/** Middle of the goal line and of the crossbar: the scale of the goal on screen. */
const LINE: Readonly<Vec3> = { x: 0, y: 0, z: 0 };
const BAR: Readonly<Vec3> = { x: 0, y: GOAL.height, z: 0 };
/** Seconds into `ready` before a first-time hint shows up: quick players never see it. */
const HINT_DELAY = 0.5;

/** Everything drawn over live play: score bug, lower thirds, timing verdict, speed gun, hints, training board and pause. */
export class Hud {
  readonly el = div('hud');
  private readonly bug: ScoreBug;
  private readonly board = div('board');
  private readonly third = div('third');
  /** The one line of a kick that can end the match. */
  private readonly stake = div('stake');
  private readonly banner = div('banner');
  private readonly timing = div('timing');
  private readonly gun = div('gun');
  private readonly hint = div('hint');
  private readonly replay = div('replay-tag');
  private readonly closing = div('closing');
  private readonly pauseButton: HTMLElement;
  private readonly undo: (() => void)[];
  private pauseBox: HTMLElement | null = null;
  private pad: HTMLElement | null = null;
  private awake = false;
  private hintShown = '';
  private role = '';
  private timingLeft = 0;
  private released = false;
  private dived = false;
  private struck = false;
  /** This kick can end the match. */
  private decisive = false;
  /** The words of the kick are over the goal because the camera is still behind it. */
  private behind = false;
  /** Speed of a kick against the player's goalkeeper, km/h, until it can be shown. */
  private heldSpeed = 0;
  private outcome: KickOutcome | null = null;
  private combo = 0;
  private readonly low: Vec2 = { x: 0, y: 0 };
  private readonly high: Vec2 = { x: 0, y: 0 };
  /** The score bug has not made its entrance yet. */
  private first = true;

  constructor(private readonly ui: Ui) {
    const { app } = ui;
    this.bug = new ScoreBug(ui);
    this.pauseButton = h('button', { class: 'pause-btn', type: 'button', 'aria-label': 'Pause', on: { click: () => { ui.sound('click'); app.pause(); } } }, h('i', { html: icon('pause') }));
    this.el.append(this.bug.el, this.stake, this.board, this.third, this.banner, this.gun, this.timing, this.hint, this.replay, this.closing, this.pauseButton);
    const { bus, input } = app;
    this.undo = [
      bus.on('match:start', (setup) => { if (this.awake) this.intro(setup); }),
      bus.on('match:stage', (e) => { if (this.awake) this.stage(e.stage); }),
      bus.on('match:score', (score) => { if (this.awake && app.matchSetup) this.bug.setScore(score); }),
      bus.on('match:kickSetup', (kick) => { if (this.awake && app.match && app.matchSetup) this.bug.setKick(app.match.score, kick); }),
      bus.on('match:suddenDeath', () => { if (this.awake) this.suddenDeath(); }),
      // A tap starts nothing: whoever has shot once knows that the run is held.
      bus.on('kick:release', (e) => { if (this.awake) { if (this.shoots) hintMemory.learn('hold'); this.release(e.timing); } }),
      bus.on('kick:strike', (e) => { this.struck = true; if (this.awake) this.strike(e.solution.velocity); }),
      bus.on('keeper:dive', () => { this.dived = true; if (this.awake && app.hud.role === 'keeper') hintMemory.learn('dive'); }),
      bus.on('kick:outcome', (o) => { this.outcome = o; }),
      // Start on a gamepad always means "pause": with the overlay open it has to close it.
      input.on('pause', () => { if (this.pauseBox) app.resume(); }),
    ];
    this.sleep();
  }

  /** Enter play (or come back to it from the settings). */
  wake(fresh: boolean): void {
    const { app } = this.ui;
    this.awake = true;
    this.first = fresh;
    this.el.hidden = false;
    this.clear();
    this.closePause();
    const { match, matchSetup, training } = app;
    this.el.dataset.kind = training ? 'training' : (matchSetup?.mode ?? 'quick');
    this.bug.el.hidden = !match;
    this.board.hidden = !training;
    if (match && matchSetup) this.bug.build(matchSetup, match.score, match.kick);
    // Back from the settings in the middle of the kick that decides: the picture is still that of that kick.
    if (match && (match.stage === 'walkup' || match.stage === 'ready' || match.stage === 'live')) this.decide();
    if (training) this.buildBoard();
    this.setPad();
    this.ui.focus.open(null);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (app.paused) this.openPause();
    else if (fresh && training) stack(this.board, { from: 'up', delay: 0.3, distance: 60 });
  }

  /** Leave play. */
  sleep(): void { this.awake = false; this.el.hidden = true; this.closePause(); }

  /** The player switched device. */
  device(): void { this.hintShown = ''; if (this.awake) this.setPad(); }

  /** Once per frame: only cheap checks, no layout reads and no allocations. */
  frame(dt: number): void {
    if (!this.awake) return;
    const { app } = this.ui;
    if (app.paused !== (this.pauseBox !== null)) { if (app.paused) this.openPause(); else this.closePause(); }
    if (app.paused) return;
    // Panels keep out of the goal, and the goal is elsewhere when the camera stands behind it.
    if (app.hud.role !== this.role) { this.role = app.hud.role; this.el.dataset.role = this.role; }
    if (this.timingLeft > 0) { this.timingLeft -= dt; if (this.timingLeft <= 0) fold(this.timing, () => this.timing.classList.remove('is-on')); }
    this.updateHint();
    if (this.behind) this.watchCut();
  }

  dispose(): void { for (const u of this.undo) u(); }

  // ── Stages ──

  private get setup(): MatchSetup | null { return this.ui.app.matchSetup; }
  private get shoots(): boolean { const r = this.ui.app.hud.role; return r === 'shooter' || r === 'both'; }

  private stage(stage: MatchStage): void {
    this.el.dataset.stage = stage;
    if (stage !== 'intro') this.third.classList.remove('is-intro');
    if (stage === 'walkup' && this.first) { this.first = false; stack(this.bug.el, { from: 'up', distance: 60 }); }
    this.replay.classList.toggle('is-on', stage === 'replay');
    switch (stage) {
      case 'walkup':
        this.clear();
        this.decide();
        if (this.ui.app.match && !this.decisive) this.kicker();
        break;
      case 'ready': this.hideThird(); break;
      case 'reaction':
        this.el.classList.remove('is-decisive');
        if (this.heldSpeed > 0) { this.showGun(this.heldSpeed); this.heldSpeed = 0; }
        if (this.ui.app.training) this.trainingResult(); else this.showBanner(); break;
      case 'replay': this.calm(); this.cut(); this.replay.replaceChildren(h('i'), h('b', {}, this.ui.t('replay'))); unfold(this.replay); break;
      case 'between': this.calm(); this.hideBanner(); this.hideGun(); break;
      case 'final': this.finale(); break;
      case 'trophy': this.trophy(); break;
      case 'intro':
      case 'live': break;
    }
  }

  private clear(): void {
    this.setBehind(false);
    this.calm();
    this.released = false;
    this.dived = false;
    this.struck = false;
    this.heldSpeed = 0;
    this.outcome = null;
    this.timingLeft = 0;
    for (const x of [this.third, this.banner, this.timing, this.gun, this.replay, this.closing]) { rest(x); x.classList.remove('is-on', 'is-intro'); }
    this.closing.replaceChildren();
    this.showHint('');
  }

  /** Match presentation: both clubs from both edges. */
  private intro(setup: MatchSetup): void {
    const { app, t } = this.ui;
    const cup = setup.mode === 'tournament' ? app.tournament.view : null;
    const half = (side: Side): HTMLElement => div(`meet is-${side}`, div('meet-in', crest(app, setup[side].id), h('b', {}, ...setup[side].name.split(' ').map((w) => h('span', {}, w)))));
    const label = cup ? `${t('cup_name')} / ${t(`round_${cup.round}` as Key)}` : t(setup.stadium);
    this.third.replaceChildren(half('home'), h('i', { class: 'meet-vs' }, t('vs')), half('away'), div('meet-label', label));
    for (const side of ['home', 'away'] as const) this.third.querySelector<HTMLElement>(`.is-${side}`)!.style.setProperty('--club', tint(setup[side]));
    this.third.classList.add('is-on', 'is-intro');
    unfold(this.third.querySelector('.is-home'), { delay: 0.35 });
    unfold(this.third.querySelector('.is-away'), { delay: 0.35, origin: 'right center' });
    slam(this.third.querySelector('.meet-vs'), { delay: 0.55 });
    stack(this.third.querySelectorAll('.meet-label'), { from: 'up', delay: 0.62, distance: 24 });
  }

  /** Who takes the kick, and what the player has to do. */
  private kicker(): void {
    const { app, t } = this.ui;
    const { match } = app;
    const setup = this.setup;
    if (!match || !setup) return;
    const shooter = match.kick.shooter;
    const { role } = app.hud;
    const man = match.kicker;
    const team = setup[shooter];
    const duel = match.humanRole === 'both';
    // The player's captain is introduced with the title he has earned.
    const captain = setup.humans.length === 1 && setup.humans[0] === shooter && man?.name === app.captain.name;
    const epithet = captain ? app.career.unlockables.find((u) => u.kind === 'title' && u.value === app.captain.title) : undefined;
    const cue: Key = duel ? 'shoots' : match.humanRole === 'shooter' ? 'you_shoot' : match.humanRole === 'keeper' ? 'you_save' : role === 'none' ? 'shoots' : 'watch';
    const lead = duel ? h('b', { class: 'third-cue' }, `${team.short} ${t('shoots')}`) : h('b', { class: 'third-cue' }, t(cue));
    const tail = duel ? h('b', { class: 'third-cue is-second' }, `${setup[rivalOf(shooter)].short} ${t('saves_verb')}`) : null;
    this.third.style.setProperty('--club', tint(team));
    this.third.replaceChildren(lead, div('third-man', h('b', { class: 'third-num' }, String(man?.number ?? '')), span('third-name', h('b', {}, man?.name ?? team.name), h('small', {}, epithet?.name[this.ui.lang] ?? team.name)), crest(app, team.id)), ...(tail ? [tail] : []));
    rest(this.third);
    this.third.classList.add('is-on');
    stack(this.third.children, { gap: 0.06, distance: 160 });
  }

  /** When a kick can end the match everything steps back: no lower third, the edges go dark, and one line says what is at stake. */
  private decide(): void {
    const { app, t } = this.ui;
    const what = app.match && this.setup ? stake(app.match.kick, this.setup) : null;
    this.decisive = what !== null;
    this.el.classList.toggle('is-decisive', this.decisive);
    if (what) this.stake.replaceChildren(h('b', {}, t(what.line, { club: this.setup![what.club].name })));
  }
  /** The kick has been decided: back to the usual picture. */
  private calm(): void { this.decisive = false; this.el.classList.remove('is-decisive'); }

  private hideThird(): void { if (this.third.classList.contains('is-on')) fold(this.third, () => this.third.classList.remove('is-on'), 'left'); }

  // ── Kick ──

  /** PERFECT, GOOD, SOFT or OVERHIT, over the dial that has just been released: the kicker and the ball keep the grass for themselves. */
  private release(timing: TimingQuality): void {
    if (!this.shoots || this.released) return;
    this.released = true;
    if (timing === 'perfect' || timing === 'good') hintMemory.learn('release');
    const { app } = this.ui;
    const word = h('b', {}, this.ui.t(timing));
    rest(this.timing);
    this.timing.className = `timing is-on is-${timing}`;
    this.timing.replaceChildren(word);
    app.menu.project(LINE, this.low);
    app.menu.project(BAR, this.high);
    const spot = tagSpot({ dial: app.hud.reticle, bar: this.high.y, metre: (this.low.y - this.high.y) / GOAL.height, tag: { w: word.offsetWidth, h: word.offsetHeight }, width: this.el.clientWidth, top: this.bug.el.offsetTop + this.bug.el.offsetHeight });
    this.timing.style.left = `${Math.round(spot.x)}px`;
    this.timing.style.top = `${Math.round(spot.y)}px`;
    slam(word, { from: timing === 'perfect' ? 3 : 1.8 });
    this.timingLeft = VERDICT_TIME;
  }

  private strike(v: { x: number; y: number; z: number }): void {
    const kmh = Math.hypot(v.x, v.y, v.z) * 3.6;
    // A goalkeeper has half a second and needs the whole picture, and a kick that ends the match wants no figures: they wait for the outcome.
    if (this.ui.app.hud.role === 'keeper' || this.decisive) this.heldSpeed = kmh; else this.showGun(kmh);
  }

  /** Speed gun: the figure of the kick, held until the next one. */
  private showGun(kmh: number): void {
    const num = h('b', { class: 'gun-num' }, '0');
    this.gun.replaceChildren(num, h('small', { class: 'gun-unit' }, this.ui.t('kmh')), span('gun-style'));
    rest(this.gun);
    this.gun.classList.add('is-on');
    unfold(this.gun, { origin: 'right center' });
    countUp(kmh, (x) => setText(num, String(Math.round(x))), { duration: 0.42 });
  }
  private hideGun(): void { if (this.gun.classList.contains('is-on')) fold(this.gun, () => this.gun.classList.remove('is-on')); }

  /** The word of the kick, as wide as the picture allows. */
  private showBanner(): void {
    const { app, t } = this.ui;
    const o = this.outcome;
    const setup = this.setup;
    const { match } = app;
    if (!o || !setup || !match) return;
    const v = verdict(o, setup, match.kick);
    const team = setup[v.by];
    rest(this.banner);
    this.banner.className = `banner is-on is-${v.tone} ${this.decisive ? 'is-last' : ''}`;
    const word = t(v.word);
    this.banner.replaceChildren(h('b', { class: `banner-word ${word.length > 9 ? 'is-long' : ''}` }, h('span', {}, word)), span('banner-by', crest(app, team.id), h('span', {}, team.name)));
    const title = this.banner.querySelector<HTMLElement>('.banner-word')!;
    measureEm(title);
    this.findKicker();
    this.setBehind(app.hud.role === 'keeper' && app.menu.project(BAR, this.high));
    unfold(this.banner);
    slam(title, this.decisive ? { from: 2.8, delay: 0.05 } : { from: 1.7, delay: 0.08 });
    stack(this.banner.querySelector('.banner-by'), { delay: 0.24 });
    const style = this.gun.querySelector('.gun-style');
    if (style) { style.replaceChildren(h('span', {}, t(`st_${o.style}`)), h('span', { class: `is-${o.timing}` }, t(o.timing))); stack(style.children, { from: 'right', delay: 0.15, distance: 40 }); }
  }
  private setBehind(on: boolean): void { this.behind = on; this.el.classList.toggle('is-behind', on); }
  /** The goal jumps on the screen when the camera leaves it: from that frame on the words are at their usual place. */
  private watchCut(): void {
    const { x, y } = this.high;
    if (!this.ui.app.menu.project(BAR, this.high) || Math.abs(this.high.x - x) + Math.abs(this.high.y - y) > window.innerHeight * 0.1) this.setBehind(false);
  }
  /** The picture cuts to a replay or to the end of the match: the words of the kick are gone on that same frame. */
  private cut(): void {
    this.timingLeft = 0;
    this.setBehind(false);
    for (const x of [this.banner, this.gun, this.timing]) { rest(x); x.classList.remove('is-on'); }
  }
  private hideBanner(): void { if (this.banner.classList.contains('is-on')) fold(this.banner, () => this.banner.classList.remove('is-on')); }

  private suddenDeath(): void {
    const { t } = this.ui;
    const words = t('sudden_death').split(' ');
    this.closing.replaceChildren(div('sudden', ...words.map((w) => h('b', { class: 'v-word' }, w))));
    this.closing.className = 'closing is-on is-sudden';
    // It follows the reaction of the kick that made it necessary.
    this.closing.querySelectorAll('.v-word').forEach((w, i) => slam(w, { from: 2.6, delay: 0.9 + i * 0.16 }));
  }

  // ── Closing ──

  private finale(): void {
    const { app, t } = this.ui;
    this.calm();
    const { match } = app;
    const setup = this.setup;
    if (!match?.score.winner || !setup) return;
    this.cut();
    const team = setup[match.score.winner];
    const human = setup.humans.length === 1 ? setup.humans[0]! : null;
    const won = human === null || human === match.score.winner;
    this.closing.className = `closing is-on is-final ${won ? 'is-glory' : 'is-loss'}`;
    // Between two people the winner is a club: its words are stacked, or in one fitted line in portrait.
    const word = human === null ? h('b', { class: 'v-word final-word is-club' }, ...team.name.split(' ').map((w) => h('span', {}, w)))
      : h('b', { class: 'v-word final-word' }, t(won ? 'victory' : 'defeat'));
    this.closing.replaceChildren(h('i', { class: 'v-blade' }), h('i', { class: 'v-blade' }),
      div('final', h('span', { class: 'v-rest final-crest' }, crest(app, (human ? setup[human] : team).id)), word,
        h('span', { class: 'v-rest final-score' }, `${match.score.home} - ${match.score.away}`, h('small', {}, `${setup.home.short} / ${setup.away.short}`))));
    if (human === null) measureEm(word);
    victory(this.closing);
  }

  private trophy(): void {
    const { app, t } = this.ui;
    const setup = this.setup;
    const winner = app.match?.score.winner;
    if (!setup || !winner) return;
    const me = setup[winner].id;
    const step = (rival: string, mine: number, theirs: number): HTMLElement => h('span', { class: 'v-rest path-step' }, crest(app, rival), h('b', {}, `${mine}-${theirs}`));
    // The cup only knows the final once the match is over, so its score comes from the pitch.
    const path = (app.tournament.view?.ties ?? []).filter((x) => x.human && x.round < 3 && x.winner === me && x.score).sort((a, b) => a.round - b.round)
      .map((x) => (x.home === me ? step(x.away!, x.score![0], x.score![1]) : step(x.home!, x.score![1], x.score![0])));
    path.push(step(setup[rivalOf(winner)].id, app.match!.score[winner], app.match!.score[rivalOf(winner)]));
    this.closing.className = 'closing is-on is-trophy';
    this.closing.replaceChildren(h('i', { class: 'v-blade' }), h('i', { class: 'v-blade' }),
      div('champ', h('span', { class: 'v-rest champ-club' }, crest(app, me), h('span', {}, setup[winner].name)), h('b', { class: 'v-word champ-word' }, t('champions')), h('span', { class: 'v-rest champ-cup' }, t('cup_name')), div('path', ...path)));
    victory(this.closing);
  }

  // ── Training ──

  private buildBoard(): void {
    const { app, t } = this.ui;
    const tr = app.training!;
    this.combo = tr.combo;
    const mode = app.params.training ?? 'shoot';
    const swap = (to: 'shoot' | 'save') => (): void => { if ((app.params.training ?? 'shoot') !== to) this.ui.go(() => app.startTraining(to, false)); };
    const tag = (label: Key, on: boolean, run: () => void): HTMLElement => h('button', { class: `board-tag ${on ? 'is-on' : ''}`, type: 'button', 'aria-pressed': on, on: { click: () => { this.ui.sound('click'); run(); } } }, h('span', {}, t(label)));
    this.board.replaceChildren(
      div('board-score', h('small', {}, t('score')), h('b', { class: 'board-num' }, String(tr.score)), h('small', { class: 'board-best' }, `${t('best')} ${Math.max(app.career.bestTraining, tr.score)}`)),
      div('board-combo', h('b', {}), h('small', {}, t('combo'))),
      div('board-tags', tag('practise_shoot', mode === 'shoot', swap('shoot')), tag('practise_save', mode === 'save', swap('save')),
        ...(mode === 'shoot' ? [tag('with_keeper', tr.keeperVisible, () => { tr.setKeeper(!tr.keeperVisible); this.buildBoard(); })] : [])));
    this.paintCombo();
  }

  private paintCombo(): void {
    const box = this.board.querySelector('.board-combo');
    if (!box) return;
    box.classList.toggle('is-on', this.combo > 1);
    box.querySelector('b')!.textContent = `x${this.combo}`;
  }

  private trainingResult(): void {
    const { app, t } = this.ui;
    const tr = app.training!;
    const num = this.board.querySelector('.board-num')!;
    const before = tr.score - tr.lastPoints;
    if (tr.lastPoints > 0) {
      countUp(tr.score, (v) => setText(num, String(Math.round(v))), { from: before, duration: 0.45 });
      setText(this.board.querySelector('.board-best')!, `${t('best')} ${Math.max(app.career.bestTraining, tr.score)}`);
    }
    if (tr.combo !== this.combo) { this.combo = tr.combo; this.paintCombo(); if (this.combo > 1) slam(this.board.querySelector('.board-combo b'), { from: 2 }); }
    const o = this.outcome;
    rest(this.banner);
    this.banner.className = `banner is-on is-points ${tr.lastPoints > 0 ? 'is-glory' : 'is-loss'}`;
    this.banner.replaceChildren(h('b', { class: 'banner-word' }, tr.lastPoints > 0 ? `+${tr.lastPoints}` : o ? t(outcomeWord(o)) : ''), ...(tr.lesson ? [span('banner-why', t(`lesson_${tr.lesson}`))] : []));
    slam(this.banner.firstElementChild, { from: 2.2 });
    stack(this.banner.querySelector('.banner-why'), { delay: 0.18 });
  }

  // ── Hints ──

  private updateHint(): void {
    const { app, device } = this.ui;
    const { hud } = app;
    let id: HintId | null = null;
    let key: Key = 'hint_hold';
    // Two players: the keyboard and the gamepad belong to the goalkeeper.
    const how = hud.role === 'both' ? '' : device === 'keyboard' ? '_keys' : device === 'gamepad' ? '_pad' : '';
    // Not a lesson but the state of the kick: it stands still until somebody holds again. It is said every time.
    if ((app.match ?? app.training)?.waiting && !this.pauseBox) { this.showHint(`hint_go_on${how}`); return; }
    if (hud.role === 'keeper') {
      // The rival does not wait: a goalkeeper has to know it from the first moment, until he dives or the ball flies. Half a second is too
      // short to read, and what he has to look at is the ball.
      if ((hud.stage === 'ready' || hud.stage === 'live') && !this.dived && !this.struck) { id = 'dive'; key = device === 'touch' ? 'hint_dive' : device === 'keyboard' ? 'hint_dive_keys' : device === 'gamepad' ? 'hint_dive_pad' : 'hint_dive_mouse'; }
    } else if (hud.stage === 'ready' && hud.stageTime > HINT_DELAY) {
      if (this.shoots) { id = 'hold'; key = `hint_hold${how}`; }
    } else if (hud.stage === 'live' && !this.released && this.shoots) {
      if (hud.panenkaArmed) { id = 'panenka'; key = 'hint_panenka'; } else { id = 'release'; key = 'hint_release'; }
    }
    if (id && hintMemory.needs(id)) this.showHint(key); else this.showHint('');
  }

  private showHint(key: Key | ''): void {
    if (key === this.hintShown) return;
    this.hintShown = key;
    if (!key) { this.hint.classList.remove('is-on'); return; }
    const art = key.endsWith('_keys') ? 'keys' : key.endsWith('_pad') ? 'pad' : this.ui.device === 'touch' ? 'touch' : 'mouse';
    this.hint.replaceChildren(h('i', { html: icon(art) }), h('b', {}, this.ui.t(key)));
    this.findKicker();
    this.hint.classList.add('is-on');
    unfold(this.hint, { origin: 'center' });
  }

  /** Upright, behind the goal, words stand on the grass over the head of the kicker, wherever this screen puts him. */
  private findKicker(): void {
    const { hud, menu } = this.ui.app;
    if (hud.role === 'keeper' && menu.overKicker(this.high)) this.el.style.setProperty('--over', `${Math.round(this.high.y)}px`);
  }

  // ── Versus pad and pause ──

  private setPad(): void {
    const want = this.ui.app.matchSetup?.mode === 'versus' && this.ui.app.match !== null && this.ui.device === 'touch';
    this.el.classList.toggle('has-pad', want);
    if (want === (this.pad !== null)) return;
    this.pad?.remove();
    this.pad = want ? divePad(this.ui.app, this.ui.t) : null;
    if (this.pad) this.el.append(this.pad);
  }

  private openPause(): void {
    if (this.pauseBox) return;
    const { app, t } = this.ui;
    const { training, matchSetup, match } = app;
    const go = (fn: () => unknown) => (): void => this.ui.go(fn);
    const mode = app.params.training ?? 'shoot';
    const items = [
      button(this.ui, { id: 'resume', kind: 'primary', label: t('resume'), start: true, press: () => app.resume() }),
      ...(training ? [button(this.ui, { id: 'swap', label: t(mode === 'shoot' ? 'practise_save' : 'practise_shoot'), press: go(() => app.startTraining(mode === 'shoot' ? 'save' : 'shoot', false)) })] : []),
      // On the pitch this is a tag for the pointer; the pad and the keyboard find it here.
      ...(training && mode === 'shoot' ? [button(this.ui, { id: 'keeper', label: `${t('with_keeper')}: ${t(training.keeperVisible ? 'on' : 'off')}`, press: () => { training.setKeeper(!training.keeperVisible); this.buildBoard(); app.resume(); } })] : []),
      ...(match && matchSetup?.mode !== 'tournament' ? [button(this.ui, { id: 'restart', label: t('restart'), press: go(() => app.rematch()) })] : []),
      button(this.ui, { id: 'settings', label: t('settings'), press: go(() => app.goto('settings')) }),
      button(this.ui, { id: 'quit', kind: 'quiet', label: t(training ? 'quit_training' : 'quit'), press: go(() => app.quit()) }),
    ];
    const score = match && matchSetup ? div('pause-score', crest(app, matchSetup.home.id), h('b', {}, `${match.score.home} - ${match.score.away}`), crest(app, matchSetup.away.id)) : null;
    this.el.classList.add('is-paused');
    this.pauseBox = div('pause', div('pause-panel'), div('pause-in', h('h1', { class: 'pause-title' }, t('pause')), score, div('pause-list', ...items), ...(app.leavingCounts ? [h('p', { class: 'pause-note' }, t('leave_counts'))] : [])));
    this.el.append(this.pauseBox);
    this.ui.focus.open(this.pauseBox);
    unfold(this.pauseBox.querySelector('.pause-panel'));
    slam(this.pauseBox.querySelector('.pause-title'), { from: 1.7 });
    stack(items, { delay: 0.08 });
  }

  private closePause(): void {
    if (!this.pauseBox) return;
    this.pauseBox.remove();
    this.el.classList.remove('is-paused');
    this.pauseBox = null;
    this.ui.focus.open(null);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
}
