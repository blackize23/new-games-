import { describe, expect, it } from 'vitest';
import { KeeperAnimator, KickerAnimator } from '../../../src/animations';
import type { CharacterPose, ClipName, GameEvents } from '../../../src/core/contracts';
import { thudDelay } from '../../../src/audio/mix';
import { SIM_DT } from '../../../src/core/constants';
import { EventBus } from '../../../src/core/EventBus';
import { KickSim } from '../../../src/gameplay/KickSim';
import type { KickSnapshot, Vec2 } from '../../../src/core/contracts';
import { MARKERS } from '../animations/helpers';

/** What the eye accepts as one event with its sound: two frames at 60 Hz. */
const TOGETHER = 2 / 60;
const extras = { nerves: 0, time: 0, reaction: null };

/** Play a kick with a dive at the contact and note when events of one kind are heard, on the clock of the pictures. */
function watch<K extends keyof GameEvents>(event: K, diveTo: Vec2, look: (s: KickSnapshot, time: number) => void, late: (e: GameEvents[K]) => number = () => 0): number[] {
  const bus = new EventBus();
  const heard: number[] = [];
  let time = 0;
  bus.on(event, (e) => heard.push(time + late(e)));
  const sim = new KickSim({
    foot: 'R', shooter: { power: 75, accuracy: 85, curve: 60, composure: 80 }, keeper: { reflexes: 80, reach: 80, reading: 60, composure: 70 },
    seed: 7, humanShooter: false, humanKeeper: false, difficulty: 'legend', pressure: 0.4, bus,
  });
  sim.aim({ x: 2.4, y: 1 });
  sim.startRun();
  for (let dived = false; time < 4;) {
    const k = sim.snapshot.kicker;
    if (k.run01 >= 0.75 && k.phase === 'runup') sim.release({ panenka: false });
    if (!dived && sim.sinceStrike >= 0) { sim.dive(diveTo); dived = true; }
    time += SIM_DT;
    sim.step(SIM_DT);
    look(sim.snapshot, time);
  }
  return heard;
}
/** Main action layer of a pose. */
const main = (p: CharacterPose, of: RegExp): { clip: ClipName; time: number } | null =>
  p.layers.filter((l) => of.test(l.clip) && l.weight > 0.34).sort((a, b) => b.weight - a.weight)[0] ?? null;

describe('sound and picture', () => {
  it('steps and strikes when the foot does', () => {
    const anim = new KickerAnimator(MARKERS);
    const marks = ['step1', 'step2', 'step3', 'step4', 'plant'].map((m) => (MARKERS.k_run_R as Record<string, number>)[m]!);
    const seen: number[] = [];
    let contact = -1;
    const to = { x: 2.5, y: 1 };
    const steps = watch('kick:footstep', to, (s, time) => {
      const p = anim.pose(s, { ...extras, time });
      const run = main(p, /^k_run/), hit = main(p, /^k_strike/);
      if (run && seen.length < 5 && run.time >= marks[seen.length]! - 1e-6) seen.push(time);
      if (hit) { if (seen.length === 4) seen.push(time); if (contact < 0 && hit.time >= 0.2 - 1e-6) contact = time; }
    });
    const [strike] = watch('kick:strike', to, () => undefined);
    expect(steps).toHaveLength(5);
    steps.forEach((t, i) => { expect(Math.abs(t - seen[i]!)).toBeLessThan(TOGETHER); });
    expect(Math.abs(strike! - contact)).toBeLessThan(TOGETHER);
  });

  it.each([
    { x: 3.3, y: 2.2 }, { x: -3.3, y: 1.2 }, { x: 3.2, y: 0.2 }, { x: -2, y: 1.6 }, { x: 2, y: 0.4 }, { x: 0.7, y: 0.2 }, { x: 0, y: 2.3 },
  ])('lands with the body for a dive to %o', (diveTo) => {
    const anim = new KeeperAnimator(MARKERS);
    let landed = -1;
    const [land] = watch('keeper:land', diveTo, (s, time) => {
      const l = main(anim.pose(s, { ...extras, time }), /^gk_(dive|jump|block|feet)/);
      const mark = l && (MARKERS[l.clip] as Record<string, number>).land;
      if (landed < 0 && l && mark && l.time >= mark - 1e-6) landed = time;
    }, (e) => thudDelay(diveTo.y, e.strength));
    expect(landed).toBeGreaterThan(0);
    expect(Math.abs(land! - landed)).toBeLessThan(0.02);
  });
});
