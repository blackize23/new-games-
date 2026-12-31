import { beforeEach, describe, expect, it } from 'vitest';
import type { Vector3 } from 'three';
import type { MatchSetup, MatchStage, Side } from '../../../src/core/contracts';
import { reactionCuts } from '../../../src/camera';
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
interface Call { name: ShotName; options: ShotOptions; round: number; pressure: number; stage: MatchStage; lasts: number }

/** Plays a cup final between machines and writes down every shot that is asked for. */
class Film {
  readonly calls: Call[] = [];
  readonly flow: MatchFlow;
  grip = 0.9;
  /** Performances that were begun: when, how important and by which number they were chosen. */
  readonly acts: { at: number; stage: MatchStage; heat: number; seed: number; kick: number }[] = [];
  private readonly staging: Staging;
  private readonly setup: MatchSetup;
  constructor(first: Side) {
    const bus = new EventBus(), setup = this.setup = final(first);
    const nothing = (): void => undefined;
    const shot = (name: ShotName, options: ShotOptions = {}): void => {
      this.calls.push({ name, options, round: this.flow.kick.round, pressure: this.flow.pressure, stage: this.flow.stage, lasts: this.flow.stageDuration });
    };
    const crew: StageCrew = {
      bus, resetNet: nothing,
      camera: { shot } as unknown as CameraDirector,
      effects: () => ({ reset: nothing, confetti: nothing, fireworks: nothing }) as unknown as EffectsView,
      lights: () => ({ setMood: nothing }) as unknown as LightRig,
      actors: () => ({
        react: (_: unknown, heat: number, __: boolean, seed: number) => { this.acts.push({ at: this.flow.stageTime, stage: this.flow.stage, heat, seed, kick: this.flow.kick.index }); }, resumeReaction: nothing, celebrateTrophy: nothing, subject: () => ({ x: 0, y: 1, z: 11 }),
        trophyGrip: (out: Vector3) => { out.set(9, this.grip, 9); return true; },
      }) as unknown as Actors,
    };
    this.staging = new Staging(crew);
    this.flow = new MatchFlow({ setup, bus, replays: () => false });
    this.staging.bind(this.flow, setup);
  }
  frame(): void { this.flow.update(1 / 60); this.staging.update(); }
  until(stage: MatchStage): void { for (let i = 0; i < 60000 && this.flow.stage !== stage; i++) this.frame(); expect(this.flow.stage).toBe(stage); }
  /** Only a person is given a ceremony: the machines play the final and the winner is then said to be one. */
  ceremony(): void { this.until('final'); this.setup.humans = [this.flow.score.winner!]; this.until('trophy'); }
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

  it('tells the ceremony how high the hands of the captain are, frame by frame, without moving him', () => {
    film.ceremony();
    film.frame();
    const [call] = film.of('trophy');
    const spot = { ...call!.options.subject! };
    expect(spot.y).toBeCloseTo(0.9);
    film.grip = 2.05;
    film.frame();
    expect(call!.options.subject).toEqual({ ...spot, y: 2.05 });
  });
});
