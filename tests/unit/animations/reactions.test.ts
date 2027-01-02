import { describe, expect, it } from 'vitest';
import { KeeperAnimator, KickerAnimator, ReactionDirector } from '../../../src/animations';
import type { KickSnapshot } from '../../../src/core/contracts';
import { toWorld } from '../../../src/animations/pose';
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

  const caught: KickSnapshot = { ...save, keeper: { ...save.keeper, holding: true, touch: 'catch' }, outcome: { ...save.outcome!, touch: 'catch' } };
  const central: KickSnapshot = { ...caught, keeper: { ...caught.keeper, target: { x: caught.keeper.x, y: 1.1 }, chest: { x: caught.keeper.x, y: 0.95, z: 0.2 } } };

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

  it.each([['goal', goal], ['save', save], ['catch', caught], ['central catch', central]] as const)('flows out of the kick without a jump (%s)', (_n, end) => {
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
    for (const decisive of [false, true]) for (const snap of [caught, central]) {
      d.begin(snap, { importance: 1, decisive, seed: 2 });
      expect(d.keeper(0.2)).toBeNull();
      for (let t = 0; t < 7; t += 0.05) { const r = d.keeper(t); if (r) expect(r.ball, `${r.clip} at ${t.toFixed(2)}`).not.toBeNull(); }
    }
    expect(new KeeperAnimator(MARKERS).pose(caught, { nerves: 0, time: 0, reaction: null }).handsWeight).toBe(1);
  });

  it('gets up with the ball and shows it, or lifts it when it has won the match', () => {
    const d = new ReactionDirector(MARKERS), m = MARKERS.gk_celebrate;
    const acts = (snap: KickSnapshot, decisive: boolean): string => {
      d.begin(snap, { importance: 0.5, decisive, seed: 2 });
      const seen: string[] = [];
      for (let t = 0; t < 7; t += 0.02) {
        const r = d.keeper(t);
        const act = !r ? 'hug' : r.clip !== 'gk_celebrate' ? r.clip : r.t >= Number(m.win) ? 'win' : r.t >= Number(m.show) ? 'show' : 'empty hands';
        if (act !== seen.at(-1)) seen.push(act);
      }
      return seen.join(' > ');
    };
    expect(acts(caught, false)).toBe('hug > gk_getup_R > show');
    expect(acts(caught, true)).toBe('hug > gk_getup_R > win');
    expect(acts(central, false)).toBe('hug > show');
    expect(acts(central, true)).toBe('hug > win');
  });

  it.each([['lying', caught], ['standing', central]] as const)('keeps the ball under the arm that stays on it while he shows it (%s)', (_n, snap) => {
    const d = new ReactionDirector(MARKERS), m = MARKERS.gk_celebrate;
    d.begin(snap, { importance: 0.5, seed: 2 });
    let seen = 0;
    for (let t = 0; t < 4; t += 0.02) {
      const r = d.keeper(t);
      if (r?.clip !== 'gk_celebrate' || r.t < Number(m.showFree) || r.t >= Number(m.showEnd)) continue;
      expect(r.gripR, `t ${t.toFixed(2)}`).toBe(1);
      expect(r.gripL, `t ${t.toFixed(2)}`).toBe(0);
      seen++;
    }
    expect(seen).toBeGreaterThan(20);
  });

  it('rises from the turf straight into the gesture, without sinking again', () => {
    // The ball is at his chest all the way up: where it goes, he goes.
    const d = new ReactionDirector(MARKERS), show = Number(MARKERS.gk_celebrate.show);
    d.begin(caught, { importance: 0.5, seed: 2 });
    let highest = 0, drop = 0, thrust = 0;
    for (let t = 0; t < 4; t += 0.02) {
      const r = d.keeper(t);
      if (!r?.ball || (r.clip === 'gk_celebrate' && r.t > show + 0.5)) continue;
      highest = Math.max(highest, r.ball.y);
      drop = Math.max(drop, highest - r.ball.y);
      thrust = t;
    }
    expect(highest).toBeGreaterThan(0.9);
    expect(drop).toBeLessThan(0.08);
    // The label of the save is still up when he shows the ball.
    expect(thrust).toBeLessThan(1.9);
  });

  it('trusts the outcome when the drawn snapshot has not caught the ball yet, and never celebrates a goal', () => {
    const d = new ReactionDirector(MARKERS);
    d.begin({ ...caught, keeper: { ...caught.keeper, holding: false, touch: null } }, { importance: 0.5, seed: 2 });
    expect(d.keeper(3)!.ball).not.toBeNull();
    for (const decisive of [false, true]) {
      d.begin(goal, { importance: 0.9, decisive, seed: 2 });
      for (let t = 0; t < 7; t += 0.05) { const r = d.keeper(t); if (r) expect([r.ball, r.clip === 'gk_celebrate']).toEqual([null, false]); }
      d.begin(save, { importance: 0.9, decisive, seed: 2 });
      for (let t = 0; t < 7; t += 0.05) { const r = d.keeper(t); if (r) expect([r.ball, r.t <= Number(MARKERS[r.clip].done ?? 99)]).toEqual([null, true]); }
    }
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

  it('shows joy after a goal and never a scowl, whatever the celebration', () => {
    const d = new ReactionDirector(MARKERS);
    for (const celebration of ['celebrate_kneeslide', 'celebrate_fistpump', 'celebrate_plane', 'celebrate_shush'] as const) {
      d.begin(goal, { importance: 0.5, seed: 3, celebration });
      let joy = 0, frames = 0, before: { face: string; w: number } | null = null;
      for (let t = 0.4; t < 6; t += 1 / 60) {
        const r = d.kicker(t)!, now = { face: r.face!, w: r.faceWeight! };
        expect(r.face, `${celebration} at ${t.toFixed(2)}`).not.toBe('angry');
        // A mouth never jumps from one shape to another.
        if (before && before.face !== now.face) expect(Math.max(before.w, now.w), `${celebration} changes face at ${t.toFixed(2)}`).toBeLessThan(0.25);
        else if (before) expect(Math.abs(now.w - before.w)).toBeLessThan(0.3);
        before = now;
        frames++;
        if (r.face === 'joy' && now.w > 0.5) joy++;
      }
      expect(joy / frames, celebration).toBeGreaterThan(0.6);
    }
  });

  it('blames himself after a miss: frustration first, teeth only while he kicks the turf or slaps it, and never a smile', () => {
    const d = new ReactionDirector(MARKERS);
    const seen = new Set<string>();
    for (let seed = 1; seed < 20; seed++) for (const importance of [0.2, 0.9]) {
      d.begin(save, { importance, seed });
      let angry = 0;
      for (let t = 0; t < 5; t += 1 / 60) {
        const r = d.kicker(t);
        if (!r) continue;
        seen.add(`${r.clip} ${r.face}`);
        expect(['shock', 'frustrated', 'sad', 'angry']).toContain(r.face);
        if (r.face === 'angry') angry++;
      }
      expect(angry / 60).toBeLessThan(0.8);
    }
    for (const clip of ['react_headhands', 'react_kneel', 'react_kickground']) expect(seen).toContain(`${clip} frustrated`);
  });

  it('gives the keeper a second face after a save: teeth while his fist comes down, joy the rest of the time', () => {
    const d = new ReactionDirector(MARKERS);
    d.begin(save, { importance: 0.5, seed: 3, celebration: 'celebrate_fistpump' });
    const seen = { joy: 0, effort: 0 };
    let frames = 0;
    for (let t = 0; t < 5; t += 1 / 60) {
      const r = d.keeper(t);
      if (r?.clip !== 'gk_celebrate') continue;
      frames++;
      expect(['joy', 'effort'], `at ${t.toFixed(2)}`).toContain(r.face);
      if (r.faceWeight! > 0.5) seen[r.face as 'joy' | 'effort']++;
    }
    expect(seen.effort / 60).toBeGreaterThan(0.25);
    expect(seen.joy / frames).toBeGreaterThan(0.5);
  });

  it('asks for silence only in front of the other club', () => {
    const d = new ReactionDirector(MARKERS);
    const cast = (hostile: boolean): Set<string> => new Set(Array.from({ length: 40 }, (_, seed) => { d.begin(goal, { importance: 0.2, seed, hostile }); return d.kicker(1)!.clip; }));
    expect([...cast(false)].sort()).toEqual(['celebrate_fistpump', 'celebrate_plane']);
    expect([...cast(true)].sort()).toEqual(['celebrate_fistpump', 'celebrate_shush']);
  });

  it('always banks the plane away from the goal, so that it never lands against a post', () => {
    const d = new ReactionDirector(MARKERS);
    for (let seed = 0; seed < 60; seed++) {
      d.begin(goal, { importance: 0.4, seed, celebration: 'celebrate_plane' });
      const turn = d.kicker(1)!.yaw - Math.PI;
      expect(turn, `seed ${seed}`).toBeGreaterThanOrEqual(0.125);
      expect(turn, `seed ${seed}`).toBeLessThanOrEqual(0.3);
    }
  });

  it('tells once where the knees of the scorer reach the turf', () => {
    const d = new ReactionDirector(MARKERS), at = { x: 9, y: 9, z: 9 };
    const slides = (celebration: 'celebrate_kneeslide' | 'celebrate_plane'): number[] => {
      d.begin(goal, { importance: 0.5, seed: 3, celebration });
      const times: number[] = [];
      for (let i = 0; i < 400; i++) if (d.slide(i / 60, (i + 1) / 60, at) > 0) times.push((i + 1) / 60);
      return times;
    };
    expect(slides('celebrate_plane')).toEqual([]);
    const [when, ...again] = slides('celebrate_kneeslide');
    expect(again).toEqual([]);
    const r = d.kicker(when!)!, root = { x: 0, y: 0, z: 0 };
    expect(r.t).toBeCloseTo(Number(MARKERS.celebrate_kneeslide.slideStart), 1);
    toWorld(sampleTrack('root', r.clip, r.t, root), r.origin.x, r.origin.z, r.yaw, root);
    expect(Math.hypot(at.x - root.x, at.z - root.z)).toBeLessThan(0.1);
    expect(at.y).toBe(0);
  });
});
