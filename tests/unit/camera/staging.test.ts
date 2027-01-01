import { beforeEach, describe, expect, it } from 'vitest';
import type { MatchSetup, MatchStage, Side } from '../../../src/core/contracts';
import { reactionCuts } from '../../../src/camera';
import { SCENES, SONG, span, type CeremonyScene } from '../../../src/ceremony/score';
import { EventBus } from '../../../src/core/EventBus';
import type { Actors } from '../../../src/engine/Actors';
import { Staging, type StageCrew } from '../../../src/engine/Staging';
import type { CameraDirector, EffectsView, LightRig, ShotName } from '../../../src/engine/viewContracts';
import { MatchFlow } from '../../../src/gameplay/MatchFlow';
import { getTeam, TEAMS } from '../../../src/tournaments';

const final = (firstShooter: Side): MatchSetup => ({
  mode: 'tournament', home: getTeam(TEAMS[0]!.id), away: getTeam(TEAMS[1]!.id), humans: [], difficulty: 'pro', stadium: 'caldera', firstShooter, seed: 5, stakes: 1,
});

type ShotOptions = NonNullable<Parameters<CameraDirector['shot']>[1]>;
const CUTS = [reactionCuts('goalReaction', false, true), reactionCuts('goalReaction', true, true), reactionCuts('missReaction', true, true)];
interface Call { name: ShotName; options: ShotOptions; round: number; pressure: number; stage: MatchStage; lasts: number; song: number | null }
/** Whom some pictures of the ceremony are about. */
const SUBJECTS: Partial<Record<CeremonyScene, string>> = { hero: 'hero', roar: 'hero', hug: 'hug', walk: 'captain', grip: 'cup', orbit: 'team', cup: 'cup' };

/** Plays a cup final between machines and writes down every shot that is asked for. */
class Film {
  readonly calls: Call[] = [];
  readonly flow: MatchFlow;
  /** Points of the cast, trauma of the lens by second of the song, clouds of paper and lights. */
  readonly points: Record<string, { x: number; y: number; z: number }> = { hero: { x: 1, y: 1, z: 9 }, hug: { x: 2, y: 1, z: 9 }, captain: { x: 3, y: 1, z: 9 }, team: { x: 4, y: 1, z: 9 }, cup: { x: 5, y: 1, z: 9 } };
  readonly hits: number[] = [];
  paper = 0;
  readonly lights: { mood: string; cut: boolean; song: number | null }[] = [];
  /** Performances that were begun: when, how important and by which number they were chosen. */
  readonly acts: { at: number; stage: MatchStage; heat: number; seed: number; kick: number }[] = [];
  readonly staging: Staging;
  private readonly setup: MatchSetup;
  constructor(first: Side) {
    const bus = new EventBus(), setup = this.setup = final(first);
    const nothing = (): void => undefined;
    const shot = (name: ShotName, options: ShotOptions = {}): void => {
      this.calls.push({ name, options, round: this.flow.kick.round, pressure: this.flow.pressure, stage: this.flow.stage, lasts: this.flow.stageDuration, song: this.flow.ceremony });
    };
    const crew: StageCrew = {
      bus, resetNet: nothing,
      camera: { shot, shake: () => { this.hits.push(this.flow.ceremony ?? -1); }, punch: nothing } as unknown as CameraDirector,
      effects: () => ({ reset: nothing, confetti: () => { this.paper++; }, fireworks: () => { this.paper++; } }) as unknown as EffectsView,
      lights: () => ({ setMood: (mood: string, cut = false) => { this.lights.push({ mood, cut, song: this.flow.ceremony }); } }) as unknown as LightRig,
      actors: () => ({
        react: (_: unknown, heat: number, __: boolean, seed: number) => { this.acts.push({ at: this.flow.stageTime, stage: this.flow.stage, heat, seed, kick: this.flow.kick.index }); }, resumeReaction: nothing, subject: () => ({ x: 0, y: 1, z: 11 }),
        ceremonyPoint: (name: string) => this.points[name],
      }) as unknown as Actors,
    };
    this.staging = new Staging(crew);
    this.flow = new MatchFlow({ setup, bus, replays: () => false });
    this.staging.bind(this.flow, setup);
  }
  frame(): void { this.flow.update(1 / 60); this.staging.update(); }
  until(stage: MatchStage): void { for (let i = 0; i < 60000 && this.flow.stage !== stage; i++) this.frame(); expect(this.flow.stage).toBe(stage); }
  /** Only a person is given a ceremony: the machines play the final and the winner is then said to be one. */
  ceremony(): void { while (!this.flow.score.winner) this.frame(); this.setup.humans = [this.flow.score.winner]; this.until('trophy'); }
  of(name: ShotName): Call[] { return this.calls.filter((c) => c.name === name); }
}

describe('what Staging asks of the camera', () => {
  let film: Film;
  beforeEach(() => { film = new Film('home'); });

  it('gives the whole walk-up to the face of the shooter when the kick matters, and then cuts to the kick', () => {
    film.until('final');
    const walks = film.of('walkup');
    const faces = walks.filter((c) => (c.options.duration ?? 0) > 0);
    expect(walks.length).toBeGreaterThan(5);
    expect(walks[0]!.options.duration).toBe(0);
    expect(faces.length).toBeGreaterThan(0);
    for (const c of walks) {
      const what = `round ${c.round}, pressure ${c.pressure.toFixed(2)}`;
      if (c.pressure >= 0.6 || c.round >= 5) expect(c.options.duration, what).toBeGreaterThan(c.lasts);
      if (c.pressure < 0.55 && c.round < 5) expect(c.options.duration, what).toBe(0);
      // The wait is the same for all of them.
      expect(c.lasts, what).toBeCloseTo(walks[0]!.lasts, 5);
      const next = film.calls[film.calls.indexOf(c) + 1]!;
      expect(next.stage, what).toBe('ready');
      expect(next.options.blend, what).toBe(c.options.duration ? 0 : 0.55);
    }
  });

  it('makes whoever scored wait while the picture is on the stand, and begin the same performance again just before it is on him', () => {
    film.until('final');
    const kicks = [...new Set(film.acts.map((a) => a.kick))];
    let waited = 0;
    for (const kick of kicks) {
      const [first, again, ...rest] = film.acts.filter((a) => a.kick === kick && a.stage === 'reaction');
      expect(first!.at).toBeLessThan(0.02);
      expect(rest).toEqual([]);
      if (!again) continue;
      waited++;
      expect(again.seed).toBe(first!.seed);
      expect(again.heat).toBe(first!.heat);
      // Behind the lens: after the cut to the stand, and long enough before the cut to him.
      expect(CUTS.some((c) => again.at >= c.stand && again.at < c.act - 0.5 && Math.abs(again.at - c.again) < 0.03), `began again at ${again.at}`).toBe(true);
    }
    expect(waited).toBeGreaterThan(0);
    expect(waited).toBeLessThan(kicks.length);
  });

  it('puts the first shooter over the name of his club', () => {
    film.until('walkup');
    const away = new Film('away');
    away.until('walkup');
    expect(film.of('faceoff').map((c) => c.options.side)).toEqual([-1]);
    expect(away.of('faceoff').map((c) => c.options.side)).toEqual([1]);
  });

  it('cuts to one shot for each picture of the ceremony, when its music comes, and hits the lens on the drop', () => {
    film.ceremony();
    while (!film.flow.finished) film.frame();
    const cuts = film.calls.filter((c) => c.name.startsWith('ceremony:'));
    expect(cuts.map((c) => c.name)).toEqual(SCENES.slice(1).map((s) => `ceremony:${s.name}`));
    for (const c of cuts) {
      const scene = c.name.slice('ceremony:'.length) as CeremonyScene;
      // A replay that lasts a little longer eats the beginning of the first one.
      if (scene !== 'hero') expect(Math.abs(c.song! - span(scene).at), scene).toBeLessThan(0.04);
      expect(c.options.blend ?? 0, scene).toBe(0);
      expect(c.options.subject, scene).toBe(film.points[SUBJECTS[scene]!] ?? c.options.subject);
    }
    expect(film.hits.some((t) => Math.abs(t - SONG.drop) < 0.04)).toBe(true);
    expect(film.calls.some((c) => c.name === 'trophy')).toBe(false);
  });

  it('leaves paper and fire to the ceremony itself, and changes the light with the walk to the cup', () => {
    film.ceremony();
    film.paper = 0;
    while (!film.flow.finished) film.frame();
    expect(film.paper).toBe(0);
    const [walk] = film.of('ceremony:walk');
    const cut = film.lights.filter((l) => l.mood === 'trophy');
    expect(cut).toEqual([{ mood: 'trophy', cut: true, song: walk!.song }]);
    expect(film.lights.at(-1)).toBe(cut[0]);
  });

  it('films the running picture again when the views are rebuilt in the middle of it', () => {
    film.ceremony();
    while ((film.flow.ceremony ?? 0) < 26) film.frame();
    const before = film.calls.at(-1)!;
    film.staging.restage();
    expect(film.calls.at(-1)).not.toBe(before);
    expect(film.calls.at(-1)!.name).toBe('ceremony:orbit');
    expect(film.lights.at(-1)!.mood).toBe('trophy');
  });
});
