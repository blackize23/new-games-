import { describe, expect, it } from 'vitest';
import { KeeperAnimator, KickerAnimator, ReactionDirector } from '../../../src/animations';
import type { KickSnapshot } from '../../../src/core/contracts';
import { sampleTrack } from '../../../src/animations/tracks';
import { capture, MARKERS, playKick, poseStep, rootOf } from './helpers';

function finished(diveTo: { x: number; y: number }, aim: { x: number; y: number }): KickSnapshot {
  const sim = playKick({ diveTo, aim, releaseAt: 0.8 }, () => undefined, 5);
  expect(sim.snapshot.outcome).not.toBeNull();
  return structuredClone(sim.snapshot);
}

describe('ReactionDirector', () => {
  const goal = finished({ x: -3, y: 1 }, { x: 2.6, y: 1.2 });
  const save: KickSnapshot = { ...goal, outcome: { ...goal.outcome!, kind: 'save', scored: false, touch: 'parry' } };

  it('is deterministic for a seed and varied across seeds', () => {
    const d = new ReactionDirector(MARKERS);
    const cast = (seed: number): string => { d.begin(goal, { importance: 0.5, seed }); return d.kicker(1)!.clip; };
    expect(cast(3)).toBe(cast(3));
    expect(new Set(Array.from({ length: 24 }, (_, i) => cast(i + 1))).size).toBeGreaterThan(1);
  });

  it('gives the big moments the big celebrations and the losers the frustration', () => {
    const d = new ReactionDirector(MARKERS);
    d.begin(goal, { importance: 0.9, decisive: true, seed: 5 });
    expect(['celebrate_kneeslide', 'celebrate_plane']).toContain(d.kicker(1)!.clip);
    expect(d.keeper(2.2)!.clip).toBe('gk_frustrated');
    d.begin(save, { importance: 0.9, seed: 5 });
    expect(d.kicker(1)!.clip).toBe('react_kneel');
    expect(d.keeper(0.6)!.clip).toBe('gk_getup_R');
    expect(d.keeper(2.2)!.clip).toBe('gk_celebrate');
  });

  it.each([['goal', goal], ['save', save]] as const)('flows out of the kick without a jump (%s)', (_n, end) => {
    const d = new ReactionDirector(MARKERS);
    const kicker = new KickerAnimator(MARKERS), keeper = new KeeperAnimator(MARKERS);
    d.begin(end, { importance: 0.8, seed: 11 });
    let a: ReturnType<typeof capture> | null = null, b: ReturnType<typeof capture> | null = null;
    for (let t = 0; t < 3; t += 1 / 60) {
      const p = capture(kicker.pose(end, { nerves: 0, time: t, reaction: d.kicker(t) }));
      const q = capture(keeper.pose(end, { nerves: 0, time: t, reaction: d.keeper(t) }));
      for (const [prev, now] of [[a, p], [b, q]] as const) {
        if (!prev) continue;
        const step = poseStep(prev, now);
        expect(step.weight).toBeLessThan(0.36);
        expect(step.root).toBeLessThan(0.16);
      }
      a = p; b = q;
    }
  });

  it.each([
    [{ x: 2.9, y: 2 }, 'save', 0], [{ x: -2.8, y: 0.3 }, 'goal', 0], [{ x: 3.2, y: 1.2 }, 'goal', 0.25],
  ] as const)('lets the landing play out, then gets up from where the body lies (%o, %s, dive at %d s)', (diveTo, kind, diveAt) => {
    const d = new ReactionDirector(MARKERS), keeper = new KeeperAnimator(MARKERS);
    let begun = -1, touched = -1, up = -1, gap = NaN;
    playKick({ aim: { x: diveTo.x * 0.8, y: diveTo.y }, diveTo, diveAt, releaseAt: 0.8 }, (s, time) => {
      if (s.outcome && begun < 0) { begun = time; d.begin({ ...s, outcome: { ...s.outcome, kind, scored: kind === 'goal', touch: 'parry' } }, { importance: 0.5, seed: 4 }); }
      if (s.keeper.phase === 'land' && touched < 0) touched = time;
      const act = begun < 0 ? null : d.keeper(time - begun);
      if (!act || up >= 0) return;
      up = time;
      const lying = keeper.pose(s, { nerves: 0, time, reaction: null }), v = { x: 0, y: 0, z: 0 };
      let x = lying.position.x;
      for (const l of lying.layers) x += sampleTrack('chest', l.clip, l.time, v).x * l.weight;
      gap = Math.abs(act.origin.x + sampleTrack('chest', act.clip, act.t, v).x - x);
    });
    expect(touched).toBeGreaterThan(0);
    expect(up - touched).toBeGreaterThan(0.33);
    expect(up - touched).toBeLessThan(0.9);
    expect(gap).toBeLessThan(0.05);
  });

  it('never takes a caught ball out of the gloves', () => {
    const d = new ReactionDirector(MARKERS);
    const caught: KickSnapshot = { ...save, keeper: { ...save.keeper, holding: true, touch: 'catch' } };
    d.begin(caught, { importance: 1, decisive: true, seed: 2 });
    for (const t of [0.2, 0.6, 1.5, 3]) expect(d.keeper(t)).toBeNull();
    expect(new KeeperAnimator(MARKERS).pose(caught, { nerves: 0, time: 0, reaction: null }).handsWeight).toBe(1);
  });

  it('keeps every performer alive through the longest stage', () => {
    const d = new ReactionDirector(MARKERS);
    for (const end of [goal, save]) for (let seed = 1; seed < 14; seed++) for (const importance of [0.2, 0.5, 0.9]) {
      d.begin(end, { importance, seed });
      for (const who of ['kicker', 'keeper'] as const) {
        let last = { clip: '', t: -1 };
        for (let t = 4.2; t < 6; t += 0.25) {
          const r = d[who](t);
          if (!r) continue;
          expect(r.clip === last.clip && Math.abs(r.t - last.t) < 1e-3).toBe(false);
          expect(r.clip).not.toBe('celebrate_plane');
          last = { clip: r.clip, t: r.t };
        }
      }
    }
  });

  it('walks back from the ball into the idle stance', () => {
    const d = new ReactionDirector(MARKERS);
    const anim = new KickerAnimator(MARKERS);
    for (const foot of ['R', 'L'] as const) {
      const snap = structuredClone(goal);
      Object.assign(snap.kicker, { phase: 'idle', t: 0, run01: 0, foot, style: null });
      const idle = rootOf(anim.pose(snap, { nerves: 0, time: 0, reaction: null }));
      for (const duration of [1.6, 4.4]) {
        const start = rootOf(anim.pose(snap, { nerves: 0, time: 0, reaction: d.walkup(0, duration, foot) }));
        expect(Math.hypot(start.x - idle.x, start.z - idle.z)).toBeGreaterThan(0.8);
        const end = rootOf(anim.pose(snap, { nerves: 0, time: 0, reaction: d.walkup(duration - 1e-4, duration, foot) }));
        expect(Math.hypot(end.x - idle.x, end.z - idle.z)).toBeLessThan(0.05);
        expect(Math.abs(end.yaw - idle.yaw)).toBeLessThan(0.02);
      }
    }
  });
});
