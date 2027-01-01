import { HUG, PLINTH, type CeremonyPoint } from '../ceremony/marks';
import { SONG, span, type CeremonyScene } from '../ceremony/score';
import type { KickOutcome, MatchSetup, MatchStage, Side, Vec3 } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import { reactionCuts, suggestReplay, type ReplayPlan } from '../camera';
import { MatchFlow, type KickFlow } from '../gameplay/MatchFlow';
import { TUNING } from '../gameplay/tuning';
import { HERO_SPOT, TROPHY_SPOT, type Actors } from './Actors';
import type { HeroFocus } from '../core/AppApi';
import type { CameraDirector, EffectsView, LightRig, ShotName } from './viewContracts';

/** Framing of the hero for each part of the body. */
const HERO_SHOT = { body: 'portrait', poster: 'poster', head: 'portraitHead', feet: 'portraitFeet' } as const satisfies Record<HeroFocus, ShotName>;
/** What the world shows while no kick is running. */
export type MenuShot = 'orbit' | 'hero' | 'stadium' | 'trophy';

type Mood = Parameters<LightRig['setMood']>[0];

/** Live access to the views the staging conducts (they are rebuilt when the venue or the quality changes). */
export interface StageCrew {
  bus: EventBus;
  camera: CameraDirector;
  lights(): LightRig;
  effects(): EffectsView;
  actors(): Actors | null;
  resetNet(): void;
}

/** Share of the intro spent on the wide shot before cutting to the players: half of it, so each face can be read. */
const INTRO_WIDE = 0.5;
/**
 * The whole walk-up is the face of the shooter when the kick matters: one beat, no longer than any other walk-up and skipped
 * like it. More than its time, so that no frame of another picture slips in before the cut to the kick...
 */
const FACE_TIME = 1.1;
/** ...which is when it can decide, or from the fifth kick of each side on. */
const FACE_ROUND = 5;

/** Who or what each picture of the ceremony is about. */
const SUBJECTS: Record<Exclude<CeremonyScene, 'impact'>, CeremonyPoint> = {
  hero: 'hero', stand: 'hero', roar: 'hero', mates: 'hug', hug: 'hug', flags: 'hug', walk: 'captain', grip: 'cup', lift: 'cup', orbit: 'team', ground: 'team', team: 'captain',
  champions: 'team', club: 'team', cup: 'cup',
};
/** Where they are while nobody plays them. */
const MARKS: Record<CeremonyPoint, Vec3> = { hero: HUG, hug: HUG, captain: PLINTH, team: PLINTH, cup: { ...PLINTH, y: 1.225 } };
/** The hits of the song that the camera feels: second, trauma and degrees that the lens tightens. */
const HITS: readonly (readonly [at: number, trauma: number, punch: number])[] = [
  [SONG.second, 0.25, 1.6], [SONG.push, 0.42, 1.8], [SONG.answer, 0.15, 1], [SONG.drop, 0.55, 3.4], [SONG.turn, 0.25, 1.6], [SONG.anthem, 0.35, 2.4],
];

/**
 * Conducts the presentation: which shot, which light mood and which celebration belong to each stage of the match.
 * It holds no gameplay; everything comes from the flow and from bus events.
 */
export class Staging {
  private flow: KickFlow | null = null;
  /** The same flow when it is a match, null in training. */
  private match: MatchFlow | null = null;
  private setup: MatchSetup | null = null;
  private outcome: KickOutcome | null = null;
  private plan: ReplayPlan | null = null;
  private cut = 0;
  private duration = 0;
  private kicks = 0;
  /** Second of the reaction at which the performance begins again, while the picture is on the stand. */
  private take = Infinity;
  /** What the performance is chosen by: fixed when the kick ends, so that it is the same one however often it begins. */
  private seed = 0;
  private heat = 0;
  /** Light asked for last: a rig that is born later has to get it too. */
  private mood: Mood = 'menu';
  /** Picture of the ceremony that is running, and the second of its song at the last frame. */
  private scene: CeremonyScene | null = null;
  private song = 0;
  private readonly undo: (() => void)[];

  constructor(private readonly crew: StageCrew) {
    const { bus } = crew;
    this.undo = [
      bus.on('kick:outcome', (o) => { this.outcome = o; }),
      bus.on('match:stage', (e) => { if (this.flow) this.enter(e.stage, e.duration); }),
      bus.on('ceremony:scene', (e) => { if (this.flow) { this.scene = e.scene; this.film(e.scene); } }),
    ];
  }

  /** Attach to a running flow. `setup` is null in training. */
  bind(flow: KickFlow | null, setup: MatchSetup | null): void {
    this.flow = flow;
    this.match = flow instanceof MatchFlow ? flow : null;
    this.setup = setup;
    this.outcome = null;
    this.plan = null;
    this.kicks = 0;
    this.scene = null;
    this.song = 0;
  }

  /** Camera and light of the menus. */
  menu(kind: MenuShot, side: -1 | 0 | 1, blend: number, focus: HeroFocus = 'body'): void {
    const { camera } = this.crew;
    this.light(kind === 'trophy' ? 'trophy' : 'menu');
    if (kind === 'hero') camera.shot(HERO_SHOT[focus], { blend, subject: HERO_SPOT, side: side < 0 ? -1 : 1 });
    else if (kind === 'trophy') camera.shot('trophy', { blend, subject: TROPHY_SPOT });
    else if (kind === 'stadium') camera.shot('stadiumIntro', { blend, duration: 14 });
    else camera.shot('menuOrbit', { blend });
  }

  /** Timed cuts inside a stage. */
  update(): void {
    const flow = this.flow;
    if (!flow) return;
    if (flow.stage === 'intro' && this.cut === 0 && flow.stageTime > this.duration * INTRO_WIDE) {
      this.cut = 1;
      // The shooter goes over the name of his club: home is on the left of the strip.
      this.crew.camera.shot('faceoff', { subject: this.at('kicker'), side: this.shooterSide() === 'home' ? -1 : 1, duration: this.duration * (1 - INTRO_WIDE) });
    }
    if (this.scene && this.match) this.feel(this.match.ceremony ?? 0);
    if (flow.stage === 'reaction' && flow.stageTime >= this.take && this.outcome) {
      this.act(this.outcome);
      this.take = Infinity;
    }
    if (flow.stage !== 'replay' || !this.plan) return;
    const next = this.plan.cuts[this.cut];
    if (next && flow.stageTime >= next.at * this.duration) { this.cut++; this.play(next.shot); }
  }

  /** Views were rebuilt in the middle of something: give the new ones the light and the act that were on. */
  restage(): void {
    this.light(this.mood);
    // The champions dress themselves; the camera has to follow the new ones.
    if (this.scene) this.film(this.scene);
    // The outcome is only known from the end of a kick until the next walk-up: exactly while they act.
    else if (this.match && this.outcome) this.act(this.outcome);
  }

  dispose(): void { for (const u of this.undo) u(); this.flow = null; }

  private light(mood: Mood, cut = false): void { this.mood = mood; this.crew.lights().setMood(mood, cut, this.side()); }

  private enter(stage: MatchStage, duration: number): void {
    const { camera } = this.crew;
    this.duration = duration;
    this.cut = 0;
    switch (stage) {
      case 'intro':
        this.light('match');
        camera.shot('stadiumIntro', { duration });
        break;
      case 'walkup':
        this.crew.resetNet();
        this.crew.effects().reset();
        this.outcome = null;
        // The light of a face arrives and leaves with the cuts of the camera.
        if (this.decisive() && this.match) this.light('face', true); else this.light(this.decisive() ? 'decisive' : 'match');
        if (!this.match) camera.shot(this.roleShot(), { blend: this.kicks++ === 0 ? 0 : 0.3 });
        else camera.shot('walkup', { subject: this.at('kicker'), side: this.side(), duration: this.matters() ? duration * FACE_TIME : 0 });
        break;
      case 'ready':
        // From a face there is only one way to the kick: a cut.
        if (this.mood === 'face') this.light('decisive', true);
        if (this.match) camera.shot(this.roleShot(), { blend: this.matters() ? 0 : 0.55 });
        break;
      case 'live': break;
      case 'reaction': this.react(); break;
      case 'replay':
        this.plan = this.outcome ? suggestReplay(this.outcome) : null;
        this.crew.resetNet();
        if (this.plan) { this.cut = 1; this.play(this.plan.cuts[0]!.shot); }
        break;
      case 'between': this.crew.resetNet(); break;
      case 'final': this.finale(); break;
      // The ceremony: its first picture is announced at once.
      case 'trophy': this.scene = null; break;
    }
  }

  private react(): void {
    const o = this.outcome;
    const flow = this.flow!;
    if (!o) return;
    const { camera } = this.crew;
    this.light(o.scored ? 'goal' : 'match');
    this.take = Infinity;
    this.seed = (this.setup?.seed ?? 0) + flow.view.time * 1000;
    this.heat = this.importance();
    // Training is short: only a keeper with the ball in his gloves has something to show there.
    if (!this.match) { if (o.touch === 'catch') this.act(o); return; }
    this.act(o);
    const cuts = reactionCuts(o.scored ? 'goalReaction' : o.kind === 'save' ? 'saveReaction' : 'missReaction', this.decided(), this.shooterSide() === 'home');
    if (cuts.act > cuts.stand) this.take = cuts.again;
    if (o.scored) {
      this.confetti(0.5 + 0.5 * flow.pressure);
      camera.shot('goalReaction', { blend: 0.35, subject: this.at('kicker'), side: this.side() });
    } else if (o.kind === 'save') camera.shot('saveReaction', { blend: 0.3, subject: this.at('keeper'), side: flow.view.keeper.chest.x > 0 ? 1 : -1 });
    else camera.shot('missReaction', { blend: 0.4, subject: this.at('kicker'), side: this.side() });
  }

  /** Who celebrates and who suffers. */
  private act(outcome: KickOutcome): void {
    const { view } = this.flow!;
    // The drawn snapshot trails the simulation by a fraction of a step and may not carry the outcome yet.
    this.crew.actors()?.react({ ...view, outcome }, this.heat, this.decided(), this.seed);
  }

  /** One picture of the ceremony: the cut falls on the music, and so does the light when it changes. */
  private film(scene: CeremonyScene): void {
    if (scene === 'impact') return;
    const mood = this.solemn(scene) ? 'trophy' : 'goal';
    if (this.mood !== mood) this.light(mood, true);
    const point = SUBJECTS[scene];
    this.crew.camera.shot(`ceremony:${scene}`, { subject: this.crew.actors()?.ceremonyPoint(point) ?? MARKS[point], duration: span(scene).end - span(scene).at });
  }

  /** From the walk to the cup on, the ground has the light of the cup. */
  private solemn(scene: CeremonyScene): boolean { return span(scene).at >= span('walk').at; }

  /** The hits of the song between the last frame and this one. */
  private feel(song: number): void {
    const { camera } = this.crew;
    for (const [at, trauma, punch] of HITS) if (this.song < at && song >= at && song - at < 0.25) { camera.shake(trauma); camera.punch(punch); }
    this.song = song;
  }

  private finale(): void {
    const { camera } = this.crew;
    const scored = this.outcome?.scored ?? false;
    this.crew.actors()?.resumeReaction(0.5);
    this.light('goal');
    this.confetti(1);
    camera.shot(scored ? 'goalReaction' : 'saveReaction', { subject: this.at(scored ? 'kicker' : 'keeper'), side: this.side() });
  }

  /** Colours of whoever has something to celebrate. */
  private confetti(amount: number): void {
    if (!this.setup) return;
    const winner = this.match?.score.winner ?? this.shooterSide();
    const { primary, secondary } = this.setup[winner].colors;
    this.crew.effects().confetti(primary, secondary, amount);
  }

  private play(shot: ShotName): void { this.crew.camera.shot(shot, { duration: this.duration }); }

  private roleShot(): ShotName {
    const role = this.flow!.humanRole;
    return role === 'keeper' ? 'keeperView' : role === 'both' ? 'versusView' : 'kickerView';
  }

  private at(who: 'kicker' | 'keeper'): { x: number; y: number; z: number } {
    return this.crew.actors()?.subject(who) ?? { x: 0, y: 1.1, z: who === 'kicker' ? 12 : 0 };
  }

  /** A kick that deserves to show who takes it. */
  private decisive(): boolean { return this.flow!.pressure >= TUNING.pressure.decisive; }
  private matters(): boolean { return this.decisive() || (this.match?.kick.round ?? 0) >= FACE_ROUND; }
  private side(): 1 | -1 { return this.flow?.view.kicker.foot === 'L' ? -1 : 1; }
  private importance(): number { return Math.min(1, (this.flow?.pressure ?? 0) * 0.8 + (this.setup?.stakes ?? 0) * 0.4); }
  private shooterSide(): Side { return this.match?.kick.shooter ?? 'home'; }
  private decided(): boolean { return this.match !== null && this.match.score.winner !== null; }
}
