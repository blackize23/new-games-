import { afterEach, describe, expect, it } from 'vitest';
import type { KickOutcome, KickSetup, KickSnapshot, MatchSetup, MatchStage } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import { Hush, HUSH_TIME, ROAR } from '../../../src/lighting/hush';
import { hushUniform } from '../../../src/shaders/hush';
import { sceneLook } from '../../../src/shaders/look';

const STEP = 1 / 60;
const GOAL: KickOutcome = { kind: 'goal', scored: true, at: { x: 2, y: 1 }, topCorner: false, hitPost: false, touch: null, style: 'power', timing: 'good', speedKmh: 95 };
const SAVE: KickOutcome = { ...GOAL, kind: 'save', scored: false };
const MISS: KickOutcome = { ...GOAL, kind: 'wide', scored: false };

function ground() {
  const bus = new EventBus(), hush = new Hush(bus);
  const snapshot = { outcome: null } as KickSnapshot;
  const stage = (name: MatchStage): void => bus.emit('match:stage', { stage: name, duration: 0 });
  /** Runs the frames and returns the level after each of them. */
  const run = (seconds: number, shown: KickSnapshot | null = snapshot): number[] => Array.from({ length: Math.round(seconds / STEP) }, () => {
    hush.update({ realDt: STEP, snapshot: shown });
    return hushUniform.value;
  });
  const settle = (outcome: KickOutcome): void => { snapshot.outcome = outcome; bus.emit('kick:outcome', outcome); stage('reaction'); };
  const kick = (): void => { snapshot.outcome = null; stage('walkup'); run(0.5); stage('ready'); run(1); stage('live'); };
  return { bus, hush, snapshot, stage, run, settle, kick };
}

describe('the hush before the shot', () => {
  afterEach(() => { hushUniform.value = 0; });

  it('is silent in the menus and while the shooter walks up', () => {
    const g = ground();
    expect(Math.max(...g.run(1, null))).toBe(0);
    g.stage('walkup');
    expect(Math.max(...g.run(1))).toBe(0);
  });

  it('is complete before a kick can start and holds until the ball has an outcome', () => {
    const g = ground();
    g.stage('walkup'); g.run(0.5); g.stage('ready');
    g.run(HUSH_TIME.fall);
    expect(hushUniform.value).toBeCloseTo(1, 5);
    g.stage('live');
    expect(Math.min(...g.run(3))).toBeCloseTo(1, 5);
  });

  it('does not roar for a goal it is only told about, but stays in the show', () => {
    const g = ground();
    g.snapshot.outcome = GOAL;
    // A ground born in the middle of a match hears the outcome first and then the stage.
    g.bus.emit('kick:outcome', GOAL); g.stage('reaction');
    expect(g.run(3).every((level) => level === 0)).toBe(true);
    g.kick();
    expect(hushUniform.value).toBeCloseTo(1, 5);
  });

  it('roars after a goal, less after a save, hardly after a miss, and always comes back to the show', () => {
    const peak = (o: KickOutcome): number => {
      const g = ground();
      g.kick(); g.settle(o);
      const levels = g.run(4);
      expect(levels[levels.length - 1]!).toBeCloseTo(0, 2);
      return -Math.min(...levels);
    };
    const goal = peak(GOAL), save = peak(SAVE), miss = peak(MISS);
    expect(goal).toBeGreaterThan(0.8);
    expect(goal).toBeLessThanOrEqual(ROAR.goal);
    expect(save).toBeGreaterThan(miss);
    expect(goal).toBeGreaterThan(save);
    expect(miss).toBeLessThan(0.15);
  });

  it('never pops: no frame moves it by more than a sixteenth of its range, whatever interrupts it', () => {
    const g = ground();
    g.kick();
    const levels = [hushUniform.value];
    g.settle(GOAL); levels.push(...g.run(0.3));
    g.stage('final'); levels.push(...g.run(0.4));
    g.snapshot.outcome = null; g.stage('walkup'); levels.push(...g.run(0.05));
    g.stage('ready'); levels.push(...g.run(0.3));
    g.settle(SAVE); levels.push(...g.run(2));
    const jumps = levels.slice(1).map((v, i) => Math.abs(v - levels[i]!));
    expect(Math.max(...jumps)).toBeLessThan(2 / 16);
  });

  it('starts a replay already quiet, because the camera cuts, and roars again when the ball gets there', () => {
    const g = ground();
    g.kick(); g.settle(GOAL); g.run(3); g.stage('replay');
    const recorded = { outcome: null } as KickSnapshot;
    expect(g.run(STEP, recorded)[0]).toBeGreaterThan(0.99);
    g.run(1, recorded);
    recorded.outcome = GOAL;
    const levels = g.run(2, recorded);
    expect(Math.min(...levels)).toBeLessThan(-0.3);
    expect(-Math.min(...levels)).toBeLessThanOrEqual(ROAR.replay);
  });

  it('stands still while the game is paused', () => {
    const g = ground();
    g.stage('ready'); g.run(0.3);
    const before = hushUniform.value;
    for (let i = 0; i < 50; i++) g.hush.update({ realDt: 0, snapshot: g.snapshot });
    expect(hushUniform.value).toBeCloseTo(before, 6);
  });

  it('is right in a ground rebuilt in the middle of a kick, and lets go when the ground is torn down', () => {
    const g = ground();
    g.run(1);
    expect(hushUniform.value).toBeCloseTo(1, 5);
    g.hush.dispose();
    expect(hushUniform.value).toBe(0);
  });

  it('gives the light of the celebration to whoever has won the kick, at full brightness', () => {
    const g = ground();
    const side = (primary: string): MatchSetup['home'] => ({ colors: { primary, secondary: '#ffffff' } }) as MatchSetup['home'];
    g.bus.emit('match:start', { home: side('#800000'), away: side('#0000ff') } as MatchSetup);
    g.bus.emit('match:kickSetup', { shooter: 'home' } as KickSetup);
    g.settle(GOAL);
    expect(sceneLook.accent.r).toBeCloseTo(1, 5);
    expect(sceneLook.accent.b).toBe(0);
    g.settle(SAVE);
    expect(sceneLook.accent.b).toBeCloseTo(1, 5);
    expect(sceneLook.accent.r).toBe(0);
  });
});
