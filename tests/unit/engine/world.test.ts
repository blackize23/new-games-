import { Group, Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameEvents, MatchSetup, QualitySettings, Settings, StadiumId } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import { QUALITY } from '../../../src/engine/quality';
import type { Renderer } from '../../../src/engine/Renderer';
import { World } from '../../../src/engine/World';
import type { AudioEngine } from '../../../src/engine/viewContracts';
import { MatchFlow } from '../../../src/gameplay/MatchFlow';
import { getTeam, TEAMS } from '../../../src/tournaments';

/**
 * The real `World`, `prepareStadium` and `createStadium` over grounds of six steps. Everything that needs a browser is a
 * stand-in that writes down what happens to it.
 */
const STEPS = 6;
const stage = vi.hoisted(() => {
  interface View { readonly name: string; readonly heard: string[]; gone: boolean }
  return {
    /** Every step of work, every ground moved into and every ground thrown away. */
    log: [] as string[],
    arenas: [] as View[],
    effects: [] as View[],
    /** A ground that cannot be built. */
    broken: null as string | null,
    /** Calls for a picture of the ground. */
    pictures: 0,
  };
});

vi.mock('../../../src/stadium/Venue', () => ({
  assemble: function* (id: string, _: unknown, quality: QualitySettings): Generator<void, object> {
    for (let i = 0; i < STEPS; i++) { stage.log.push(`${id} ${i}`); yield; }
    return { id, tier: quality.tier, object: new Object3D(), seats: { data: new Float32Array(), sector: new Uint8Array(), count: 0 } };
  },
  releasePainted: () => { stage.log.push('released'); },
  Venue: class { constructor(readonly built: object) {} },
}));
vi.mock('../../../src/crowd', () => ({ prepareCrowd: function* (): Generator<void, void> { stage.log.push('people'); yield; } }));

/** Everything a match says about itself, as one replaceable view hears it. */
const listen = (bus: EventBus, heard: string[]): (() => void) => {
  const all: (keyof GameEvents)[] = ['match:start', 'match:kickSetup', 'match:score', 'pressure:change', 'kick:outcome', 'match:stage'];
  const undo = all.map((type) => bus.on(type, () => heard.push(type)));
  return () => { for (const u of undo) u(); };
};

vi.mock('../../../src/engine/Arena', async () => {
  const { createStadium } = await import('../../../src/stadium');
  const nothing = (): void => undefined;
  return {
    Arena: class {
      readonly heard: string[] = [];
      gone = false;
      readonly name: string;
      readonly stadium = { setScoreboard: nothing, setPower: nothing };
      readonly lights = { setMood: nothing, setPower: nothing, apply: nothing, capture: () => ++stage.pictures % 7 === 0 };
      readonly net = { reset: nothing };
      readonly install = nothing;
      readonly setTeams = nothing;
      readonly update = nothing;
      private readonly deaf: () => void;
      constructor(readonly id: StadiumId, quality: QualitySettings, bus: EventBus) {
        const before = stage.log.length;
        if (stage.broken === id) throw new Error('no ground');
        createStadium(id, quality, bus);
        stage.log.splice(before, Infinity, `${id} ${quality.tier} ${stage.log.length === before ? 'READY' : 'IN ONE PIECE'}`);
        this.name = `${id} ${quality.tier}`;
        this.deaf = listen(bus, this.heard);
        stage.arenas.push(this);
      }
      dispose(): void { this.gone = true; this.deaf(); }
    },
  };
});
vi.mock('../../../src/effects', () => ({
  createEffects: (bus: EventBus, quality: QualitySettings) => {
    const heard: string[] = [], deaf = listen(bus, heard), nothing = (): void => undefined;
    const view = { name: quality.tier, heard, gone: false, object: new Group(), reset: nothing, update: nothing, confetti: nothing, fireworks: nothing, dispose: () => { view.gone = true; deaf(); } };
    stage.effects.push(view);
    return view;
  },
}));
vi.mock('../../../src/effects/feedback', () => ({ createFeedback: () => ({ update: () => undefined, dispose: () => undefined }) }));
vi.mock('../../../src/shaders/post', () => ({
  createPostPipeline: () => ({ params: {}, setQuality: () => undefined, setSize: () => undefined, render: () => undefined, dispose: () => undefined }),
}));
vi.mock('../../../src/input', () => ({
  InputManager: class { enabled = false; update(): void {} dispose(): void {} },
  HumanControllers: class { reticle = { x: 0, y: 0 }; panenkaArmed = false; bind(): void {} update(): void {} interrupt(): void { stage.log.push('nobody holds'); } dispose(): void {} },
}));

const SETUP: MatchSetup = {
  mode: 'quick', home: getTeam(TEAMS[0]!.id), away: getTeam(TEAMS[1]!.id), humans: [], difficulty: 'pro', stadium: 'caldera', firstShooter: 'home', seed: 5, stakes: 0.2,
};
const FRAME = 1 / 60;

let bus: EventBus, world: World;
/** What is said to everybody. */
let said: string[];

beforeEach(() => {
  // Every look at the clock costs more than a slice: the work stops after each step.
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => (now += 10));
  bus = new EventBus();
  world = new World({
    bus, surface: {} as HTMLElement, quality: QUALITY.high, stadium: 'caldera', manual: true,
    renderer: { gl: { setRenderTarget: () => undefined, compileAsync: () => Promise.resolve(), getContext: () => ({ isContextLost: () => false }), info: { render: {} } }, beginFrame: () => undefined, width: 960, height: 540, aspect: 16 / 9, setRenderScale: () => true, setQuality: () => undefined } as unknown as Renderer,
    audio: { update: () => undefined } as unknown as AudioEngine,
    getSettings: () => ({ lang: 'es', cameraShake: 0 }) as unknown as Settings,
  });
  stage.log.length = 0;
  said = [];
  listen(bus, said);
});
afterEach(() => {
  world.dispose();
  vi.restoreAllMocks();
  stage.log.length = stage.arenas.length = stage.effects.length = 0;
  stage.broken = null;
});

const steps = (id: StadiumId, n = STEPS): string[] => Array.from({ length: n }, (_, i) => `${id} ${i}`);
/** Let the page take `n` turns. */
const turns = async (n: number): Promise<void> => { for (let i = 0; i < n; i++) await new Promise((done) => { setTimeout(done, 0); }); };
const standing = (): string[] => stage.arenas.filter((a) => !a.gone).map((a) => a.name);

describe('a pause', () => {
  it('takes the hand of the player away when it begins, not when it ends', () => {
    world.setPaused(true);
    expect(stage.log).toEqual(['nobody holds']);
    world.setPaused(false);
    expect(stage.log).toEqual(['nobody holds']);
  });
});

describe('moving to another ground', () => {
  it('prepares it in slices, with its public, while the old one stands', async () => {
    const move = world.setStadium('harbor');
    await turns(2);
    expect(standing()).toEqual(['caldera high']);
    await move;
    expect(stage.log).toEqual([...steps('harbor'), 'people', 'harbor high READY']);
    expect(standing()).toEqual(['harbor high']);
    expect(world.stadium).toBe('harbor');
  });

  it('asked for the same one twice, builds it once and both wait for it', async () => {
    const first = world.setStadium('harbor');
    await turns(3);
    await world.setStadium('harbor');
    expect(world.stadium).toBe('harbor');
    await first;
    expect(stage.log).toEqual([...steps('harbor'), 'people', 'harbor high READY']);
  });

  it('asked for two, moves to the last and leaves the first unfinished', async () => {
    const first = world.setStadium('harbor');
    await turns(2);
    const last = world.setStadium('rooftop');
    await Promise.all([first, last]);
    expect(stage.log.filter((l) => l.startsWith('harbor')).length).toBeLessThan(STEPS);
    expect(stage.log.filter((l) => !l.startsWith('harbor'))).toEqual([...steps('rooftop'), 'people', 'rooftop high READY']);
    expect(standing()).toEqual(['rooftop high']);
  });

  it('asked for one, another and the first again, never builds in one piece', async () => {
    const moves = [world.setStadium('harbor')];
    await turns(2);
    moves.push(world.setStadium('rooftop'));
    await turns(2);
    moves.push(world.setStadium('harbor'));
    await Promise.all(moves);
    expect(stage.log.slice(-STEPS - 2)).toEqual([...steps('harbor'), 'people', 'harbor high READY']);
    expect(stage.log.join()).not.toContain('PIECE');
    expect(standing()).toEqual(['harbor high']);
  });

  it('stays when the ground on screen is asked for again, and keeps nothing of the other', async () => {
    const move = world.setStadium('harbor');
    await turns(3);
    await world.setStadium('caldera');
    const done = stage.log.length;
    await move;
    await turns(3);
    expect(stage.log.length).toBe(done);
    expect(standing()).toEqual(['caldera high']);
    // Nothing was put aside: the next wish starts from the first step.
    stage.log.length = 0;
    await world.setStadium('harbor');
    expect(stage.log[0]).toBe('harbor 0');
  });

  it('takes another tier on the way: the ground on screen changes at once and the wish is still granted, in slices', async () => {
    const move = world.setStadium('harbor');
    await turns(3);
    world.setQuality(QUALITY.low);
    expect(standing()).toEqual(['caldera low']);
    await move;
    expect(stage.log.filter((l) => /[A-Z]/.test(l))).toEqual(['caldera low IN ONE PIECE', 'harbor low READY']);
    expect(standing()).toEqual(['harbor low']);
  });

  it('ends with the world: no more work, no ground, nothing kept', async () => {
    const move = world.setStadium('harbor');
    await turns(2);
    world.dispose();
    expect(stage.log.at(-1)).toBe('released');
    const done = stage.log.length;
    await move;
    await turns(3);
    expect(stage.log.length).toBe(done);
    expect(standing()).toEqual([]);
  });

  it('leaves the old ground standing when the new one cannot be built', async () => {
    stage.broken = 'rooftop';
    await expect(world.setStadium('rooftop')).rejects.toThrow('no ground');
    expect(standing()).toEqual(['caldera high']);
    await world.setStadium('harbor');
    expect(standing()).toEqual(['harbor high']);
  });
});

describe('a match in the world', () => {
  const begin = (): MatchFlow => {
    const flow = new MatchFlow({ setup: SETUP, bus, replays: () => false });
    world.bindFlow(flow, SETUP);
    return flow;
  };
  const run = (seconds: number): void => { for (let t = 0; t < seconds; t += FRAME) world.frame(FRAME, false); };
  const until = (name: string, flow: MatchFlow): void => { for (let i = 0; i < 6000 && flow.stage !== name; i++) world.frame(FRAME, false); expect(flow.stage).toBe(name); };

  it('stands still, without a word, until it is told to play', () => {
    const flow = begin();
    run(1);
    expect(said).toEqual([]);
    expect(flow.stageTime).toBe(0);
    world.play();
    run(0.5);
    expect(said.filter((e) => e === 'match:start')).toHaveLength(1);
    expect(stage.arenas[0]!.heard).toEqual(said);
    expect(flow.stageTime).toBeGreaterThan(0.4);
  });

  it('gives a new pair of teams a new picture of the ground, one piece per frame', () => {
    begin();
    for (let i = 0; i < 20; i++) world.frame(FRAME, true);
    stage.pictures = 0;
    world.setTeams(getTeam(TEAMS[2]!.id), getTeam(TEAMS[3]!.id));
    let most = 0;
    for (let i = 0; i < 30; i++) { const had = stage.pictures; world.frame(FRAME, true); most = Math.max(most, stage.pictures - had); }
    expect(most).toBe(1);
    expect(stage.pictures).toBe(7);
  });

  it('is held again by the next flow', () => {
    begin();
    world.play();
    run(0.2);
    const next = begin();
    run(0.5);
    expect(next.stageTime).toBe(0);
  });

  it('tells views born in the middle where it is, once, and nobody else', () => {
    const flow = begin();
    world.play();
    until('live', flow);
    const before = said.length;
    world.setQuality(QUALITY.low);
    const [oldArena, arena] = stage.arenas, [oldEffects, effects] = stage.effects;
    const story = ['match:start', 'match:kickSetup', 'pressure:change', 'match:stage'];
    expect(arena!.heard).toEqual(story);
    expect(effects!.heard).toEqual(story);
    expect(said.length).toBe(before);
    // From here on the new ones hear what everybody hears, and the old ones nothing.
    const heard = [oldArena!.heard.length, oldEffects!.heard.length];
    until('reaction', flow);
    expect(arena!.heard.slice(story.length)).toEqual(said.slice(before));
    expect(effects!.heard.slice(story.length)).toEqual(said.slice(before));
    expect([oldArena!.heard.length, oldEffects!.heard.length]).toEqual(heard);
  });

  it('goes on after the settings without telling anybody the same goal twice', () => {
    const flow = begin();
    world.play();
    until('reaction', flow);
    const before = stage.arenas[0]!.heard.length;
    expect(stage.arenas[0]!.heard).toContain('kick:outcome');
    world.play();
    expect(stage.arenas[0]!.heard.length).toBe(before);
  });

  it('has nothing to tell new views when no match is running', () => {
    world.setQuality(QUALITY.low);
    expect(stage.arenas[1]!.heard).toEqual([]);
    begin();
    world.setQuality(QUALITY.high);
    expect(stage.arenas[2]!.heard).toEqual([]);
  });
});
