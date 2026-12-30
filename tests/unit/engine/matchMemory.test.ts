import { describe, expect, it } from 'vitest';
import { EventBus } from '../../../src/core/EventBus';
import type { GameEvents, KickOutcome, KickSetup, MatchSetup, ScoreState } from '../../../src/core/contracts';
import { CrowdDirector } from '../../../src/crowd/director';
import { MatchMemory, ViewBus } from '../../../src/engine/MatchMemory';

const SETUP = { mode: 'tournament', stakes: 1, humans: ['home'], firstShooter: 'home' } as unknown as MatchSetup;
const KICK: KickSetup = { index: 8, round: 5, shooter: 'home', pressure: 0.8, matchPoint: 'score-wins' } as unknown as KickSetup;
const SCORE = { home: 3, away: 3, winner: null } as unknown as ScoreState;
const GOAL = { kind: 'goal', scored: true, at: { x: 2, y: 1 }, topCorner: false } as unknown as KickOutcome;
const HOME = 0;

/** A match up to the wait for the decisive kick. */
const begin = (bus: EventBus): void => {
  bus.emit('app:screen', { screen: 'match', from: 'title' });
  bus.emit('match:start', SETUP);
  bus.emit('match:stage', { stage: 'intro', duration: 3 });
  bus.emit('match:score', SCORE);
  bus.emit('match:kickSetup', KICK);
  bus.emit('match:stage', { stage: 'walkup', duration: 2 });
  bus.emit('pressure:change', { value: 0.8 });
  bus.emit('match:stage', { stage: 'ready', duration: 0 });
};
/** Energy of the home end after a goal: 0.35 means the crowd believes it is watching training. */
const joy = (crowd: CrowdDirector, bus: EventBus): number => { bus.emit('kick:outcome', GOAL); return crowd.news[HOME * 4 + 3]!; };

describe('ViewBus', () => {
  it('hears everybody, speaks to everybody and can be spoken to alone', () => {
    const bus = new EventBus(), ear = new ViewBus(bus);
    const mine: number[] = [], others: number[] = [];
    ear.on('pressure:change', (e) => mine.push(e.value));
    const off = bus.on('pressure:change', (e) => others.push(e.value));
    bus.emit('pressure:change', { value: 1 });
    ear.emit('pressure:change', { value: 2 });
    ear.tell('pressure:change', { value: 3 });
    expect(mine).toEqual([1, 2, 3]);
    expect(others).toEqual([1, 2]);
    off();
  });

  it('lets a view go completely', () => {
    const bus = new EventBus(), ear = new ViewBus(bus);
    let heard = 0;
    ear.on('match:start', () => { heard++; })();
    bus.emit('match:start', SETUP);
    ear.tell('match:start', SETUP);
    expect(heard).toBe(0);
  });
});

describe('MatchMemory', () => {
  it('repeats the present state in the order a view needs, to that view alone', () => {
    const bus = new EventBus(), memory = new MatchMemory(bus);
    begin(bus);
    let others = 0;
    bus.on('match:stage', () => { others++; });
    const ear = new ViewBus(bus);
    const heard: (keyof GameEvents)[] = [];
    let stage = '';
    for (const type of ['match:stage', 'pressure:change', 'match:start', 'match:kickSetup', 'match:score', 'kick:outcome'] as const) ear.on(type, () => heard.push(type));
    ear.on('match:stage', (e) => { stage = e.stage; });
    memory.tell(ear);
    expect(heard).toEqual(['match:start', 'match:kickSetup', 'match:score', 'pressure:change', 'match:stage']);
    expect(stage).toBe('ready');
    expect(others).toBe(0);
  });

  it('knows the outcome of this kick, not of the one before', () => {
    const bus = new EventBus(), memory = new MatchMemory(bus);
    begin(bus);
    const outcomes = (): number => { const ear = new ViewBus(bus); let n = 0; ear.on('kick:outcome', () => { n++; }); memory.tell(ear); return n; };
    bus.emit('kick:outcome', GOAL);
    expect(outcomes()).toBe(1);
    bus.emit('match:kickSetup', { ...KICK, index: 9 });
    expect(outcomes()).toBe(0);
  });

  it('has nothing to say before a flow starts or after it is gone', () => {
    const bus = new EventBus(), memory = new MatchMemory(bus);
    const ear = new ViewBus(bus);
    begin(bus);
    memory.forget();
    let heard = 0;
    ear.on('match:start', () => { heard++; });
    memory.tell(ear);
    expect(heard).toBe(0);
    expect(memory.running).toBe(false);
  });
});

describe('the crowd of a match', () => {
  it('celebrates a decisive goal the same when it was born in the middle of the match', () => {
    const bus = new EventBus(), memory = new MatchMemory(bus);
    const witness = new CrowdDirector(bus);
    begin(bus);
    const ear = new ViewBus(bus);
    const late = new CrowdDirector(ear);
    memory.tell(ear);
    expect([0, 1, 2].map((g) => late.moodOf(g as 0))).toEqual([0, 1, 2].map((g) => witness.moodOf(g as 0)));
    expect(joy(late, bus)).toBeCloseTo(0.9, 5);
    expect(late.smokeBy).toBe(HOME);
  });

  it('is still at the match after the settings were opened from the pause', () => {
    const bus = new EventBus(), crowd = new CrowdDirector(bus);
    begin(bus);
    bus.emit('app:screen', { screen: 'settings', from: 'match' });
    bus.emit('app:screen', { screen: 'match', from: 'settings' });
    expect(joy(crowd, bus)).toBeCloseTo(0.9, 5);
  });

  it('knows who scored when it is born after the goal, but does not celebrate it again', () => {
    const bus = new EventBus(), memory = new MatchMemory(bus);
    const witness = new CrowdDirector(bus);
    witness.update(0.1, 50, 0.8, null);
    begin(bus);
    bus.emit('match:stage', { stage: 'live', duration: 0 });
    bus.emit('kick:outcome', GOAL);
    bus.emit('match:stage', { stage: 'reaction', duration: 2 });
    expect(witness.moodOf(HOME)).toBe('erupt');
    const ear = new ViewBus(bus), late = new CrowdDirector(ear);
    const smoke = late.smokeAt;
    memory.tell(ear);
    expect(late.moodOf(HOME)).toBe('chant');
    expect(late.smokeAt).toBe(smoke);
    bus.emit('match:stage', { stage: 'final', duration: 2 });
    expect([0, 1, 2].map((g) => late.moodOf(g as 0))).toEqual([0, 1, 2].map((g) => witness.moodOf(g as 0)));
    expect(late.moodOf(HOME)).toBe('party');
  });
});
