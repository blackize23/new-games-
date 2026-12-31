import { describe, expect, it } from 'vitest';
import { EventBus } from '../../../src/core/EventBus';
import { SIM_DT } from '../../../src/core/constants';
import { lessonOf, type DiveRecord, type Lesson } from '../../../src/gameplay/lesson';
import { Training } from '../../../src/gameplay/Training';
import { TEAMS } from '../../../src/tournaments';
import { DICTIONARY } from '../../../src/ui/i18n';

const GOOD: DiveRecord = { target: { x: 2.4, y: 0.8 }, askedAt: 0.3, needs: 0.4, ball: { x: 2.5, y: 0.9 }, arrives: 0.72, saved: true };
const of = (patch: Partial<DiveRecord>): Lesson => lessonOf({ ...GOOD, ...patch });

describe('what a kick teaches in goal', () => {
  it('names the cause: side first, then the moment, then the spot', () => {
    expect(of({})).toBe('perfect');
    expect(of({ saved: false })).toBe('beaten');
    expect(of({ saved: false, target: null })).toBe('still');
    expect(of({ saved: false, target: { x: -2.4, y: 0.8 } })).toBe('side');
    expect(of({ saved: false, target: { x: -2.4, y: 0.8 }, askedAt: 0.6 })).toBe('side');
    expect(of({ saved: false, target: { x: 0, y: 1 } })).toBe('side');
    expect(of({ saved: false, askedAt: 0.45 })).toBe('late');
    expect(of({ saved: false, askedAt: -0.2 })).toBe('early');
    expect(of({ saved: false, target: { x: 2.5, y: 2.2 } })).toBe('height');
    expect(of({ saved: false, target: { x: 1.5, y: 0.9 } })).toBe('spot');
    expect(of({ target: { x: 1.5, y: 0.9 } })).toBe('lucky');
  });

  /** One kick in goal with a dive that knows the answer up to an error. */
  const kick = (seed: number, error: { x: number; y: number; t: number; mirror?: boolean } | null): { lesson: Lesson; saved: boolean } => {
    const flow = new Training({ mode: 'save', keeper: true, difficulty: 'pro', seed, team: TEAMS[seed % TEAMS.length]!, bus: new EventBus() });
    const sim = (): Training['sim'] => flow['sim'];
    for (let i = 0; i < 4000 && flow.stage !== 'reaction'; i++) {
      flow.update(SIM_DT);
      if (flow.stage === 'walkup') flow.skip();
      const shot = sim().solution;
      if (!error || !shot || flow.stage !== 'live') continue;
      const at = { x: shot.target.x * (error.mirror ? -1 : 1) + error.x, y: shot.target.y + error.y };
      if (sim().sinceStrike >= Math.max(0, shot.flightTime - 0.42 + error.t)) flow.keeperCommands.dive(at);
    }
    return { lesson: flow.lesson!, saved: sim().snapshot.outcome!.kind === 'save' };
  };
  const tally = (error: Parameters<typeof kick>[1]): Partial<Record<Lesson, number>> => {
    const n: Partial<Record<Lesson, number>> = {};
    for (let s = 1; s <= 60; s++) { const { lesson } = kick(s, error); n[lesson] = (n[lesson] ?? 0) + 1 / 60; }
    return n;
  };

  it('says it about real kicks, and never blames who did it right', () => {
    const right = tally({ x: 0, y: 0, t: -0.05 });
    expect((right.perfect ?? 0) + (right.beaten ?? 0)).toBeGreaterThan(0.95);
    // A late body is sometimes hit all the same, and then it is called luck.
    const late = tally({ x: 0, y: 0, t: 0.12 });
    expect(late.late).toBeGreaterThan(0.75);
    expect((late.late ?? 0) + (late.lucky ?? 0)).toBeGreaterThan(0.95);
    expect(tally({ x: 0, y: 0, t: -0.05, mirror: true }).side).toBeGreaterThan(0.7);
    // Now and then the ball hits a goalkeeper who stands still.
    const still = tally(null);
    expect(still.still).toBeGreaterThan(0.75);
    expect((still.still ?? 0) + (still.lucky ?? 0)).toBeCloseTo(1, 5);
  });

  it('is one short line in both languages', () => {
    for (const l of ['still', 'side', 'late', 'early', 'height', 'spot', 'beaten', 'lucky', 'perfect'] as const) for (const lang of ['es', 'en'] as const) {
      const line = DICTIONARY[lang][`lesson_${l}`];
      expect(line.split(' ').length, line).toBeLessThanOrEqual(6);
      expect(line, line).not.toMatch(/[.!:]/);
    }
  });
});
