import { beforeEach, describe, expect, it } from 'vitest';
import type { MatchSetup } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import type { Actors } from '../../../src/engine/Actors';
import { Staging, type StageCrew } from '../../../src/engine/Staging';
import type { CameraDirector, EffectsView, LightRig } from '../../../src/engine/viewContracts';
import { MatchFlow } from '../../../src/gameplay/MatchFlow';
import { getTeam, TEAMS } from '../../../src/tournaments';

const CUP_FINAL: MatchSetup = {
  mode: 'tournament', home: getTeam(TEAMS[0]!.id), away: getTeam(TEAMS[1]!.id), humans: [], difficulty: 'pro', stadium: 'caldera', firstShooter: 'home', seed: 5, stakes: 1,
};

const NONE = { home: 0, away: 0 };

/** Views that only write down what they are told. */
class Crew {
  moods: string[] = [];
  acts: string[] = [];
  readonly shots: string[] = [];
  readonly crew: StageCrew;
  constructor(bus: EventBus) {
    const camera = { shot: (name: string) => { this.shots.push(name); } } as unknown as CameraDirector;
    const effects = { reset: () => undefined, confetti: () => undefined, fireworks: () => undefined } as unknown as EffectsView;
    this.crew = {
      bus, camera, effects: () => effects, resetNet: () => undefined,
      lights: () => ({ setMood: (m: string) => { this.moods.push(m); } }) as unknown as LightRig,
      actors: () => ({ react: () => { this.acts.push('react'); }, resumeReaction: () => undefined, celebrateTrophy: () => { this.acts.push('trophy'); }, subject: () => ({ x: 0, y: 1, z: 11 }) }) as unknown as Actors,
    };
  }
  /** The views are thrown away and built again. */
  rebuild(): void { this.moods = []; this.acts = []; }
}

describe('Staging', () => {
  let bus: EventBus, crew: Crew, staging: Staging, flow: MatchFlow;
  const until = (stage: string): void => { for (let i = 0; i < 6000 && flow.stage !== stage; i++) flow.update(1 / 60); expect(flow.stage).toBe(stage); };
  beforeEach(() => {
    bus = new EventBus();
    crew = new Crew(bus);
    staging = new Staging(crew.crew);
    flow = new MatchFlow({ setup: CUP_FINAL, bus, replays: () => false });
    staging.bind(flow, CUP_FINAL);
  });

  it('lights new views like the ones they replace', () => {
    staging.menu('orbit', 1, 0);
    until('ready');
    const before = crew.moods.at(-1);
    expect(before).not.toBe('menu');
    crew.rebuild();
    staging.restage();
    expect(crew.moods).toEqual([before]);
    expect(crew.acts).toEqual([]);
  });

  it('puts new footballers in the middle of the reaction, but not in one that is over', () => {
    until('reaction');
    crew.rebuild();
    staging.restage();
    expect(crew.acts).toEqual(['react']);
    until('walkup');
    crew.rebuild();
    staging.restage();
    expect(crew.acts).toEqual([]);
  });

  it('gives the face of a deciding kick its own light, and the kick the usual one', () => {
    const setup: MatchSetup = { ...CUP_FINAL, resume: { kicks: '11111110', stats: { perfect: NONE, saves: NONE, topCorners: NONE, bestSpeedKmh: NONE }, resumed: 0 } };
    flow = new MatchFlow({ setup, bus, replays: () => false });
    staging.bind(flow, setup);
    until('walkup');
    expect(crew.moods.at(-1)).toBe('face');
    until('ready');
    expect(crew.moods.at(-1)).toBe('decisive');
  });

  it('cuts from the ground to the players during the intro', () => {
    flow.update(1 / 60);
    staging.update();
    expect(crew.shots).toEqual(['stadiumIntro']);
    for (let t = 0; t < flow.stageDuration * 0.8; t += 1 / 60) { flow.update(1 / 60); staging.update(); }
    expect(crew.shots).toEqual(['stadiumIntro', 'faceoff']);
  });

  it('goes back to the light of the menus', () => {
    until('ready');
    staging.bind(null, null);
    staging.menu('trophy', 1, 0);
    expect(crew.moods.at(-1)).toBe('trophy');
    crew.rebuild();
    staging.restage();
    expect(crew.moods).toEqual(['trophy']);
  });
});
