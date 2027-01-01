import { describe, expect, it } from 'vitest';
import { KeeperAnimator, planDive } from '../../../src/animations';
import { turfSlide } from '../../../src/animations/KeeperAnimator';
import { sampleTrack, type TrackKind } from '../../../src/animations/tracks';
import type { CharacterPose, KeeperPhase, KeeperState, Vec2 } from '../../../src/core/contracts';
import { SIM_DT } from '../../../src/core/constants';
import { TUNING } from '../../../src/gameplay/tuning';
import { capture, MARKERS, playKick, poseStep } from './helpers';

const extras = { nerves: 0.2, time: 0, reaction: null };
const TARGETS: Vec2[] = [
  { x: 3.3, y: 2.2 }, { x: -3.3, y: 1.2 }, { x: 3.2, y: 0.2 }, { x: -2, y: 1.6 }, { x: 1.4, y: 0.7 }, { x: -0.9, y: 1 }, { x: 0.7, y: 0.2 }, { x: 0.1, y: 1.1 }, { x: 0, y: 2.3 },
];

/** A track of the action clips, blended, in world space. */
function blended(p: CharacterPose, track: TrackKind): { x: number; y: number; z: number; known: number } {
  const v = { x: 0, y: 0, z: 0 };
  const out = { x: p.position.x, y: p.position.y, z: p.position.z, known: 0 };
  for (const l of p.layers) {
    if (!l.clip.includes('dive') && !l.clip.includes('center') && !l.clip.includes('feet')) continue;
    sampleTrack(track, l.clip, l.time, v);
    out.x += v.x * l.weight; out.y += v.y * l.weight; out.z += v.z * l.weight; out.known += l.weight;
  }
  return out;
}

describe('planDive', () => {
  it.each(TARGETS)('predicts extension and touchdown of KeeperModel for %o', (diveTo) => {
    const at: Partial<Record<KeeperPhase, number>> = {};
    let full = -1;
    playKick({ diveTo }, (s, time) => {
      at[s.keeper.phase] ??= time;
      if (full < 0 && s.keeper.phase === 'dive' && s.keeper.extend >= 0.9999) full = time;
    });
    const plan = planDive(diveTo, 0, { side: 1, lateral: 0, kick: 0, extend: 0, land: 0 });
    expect(Math.abs(at.land! - at.dive! - plan.land)).toBeLessThan(2.1 * SIM_DT);
    if (full > 0) expect(Math.abs(full - at.dive! - plan.extend)).toBeLessThan(2.1 * SIM_DT);
  });
});

describe('KeeperAnimator', () => {
  it.each(TARGETS)('never jumps between phases for %o', (diveTo) => {
    const anim = new KeeperAnimator(MARKERS);
    let prev: ReturnType<typeof capture> | null = null;
    playKick({ diveTo, shuffle: 0.8 }, (snap, time) => {
      const pose = anim.pose(snap, { ...extras, time });
      expect(pose.layers.reduce((s, l) => s + l.weight, 0)).toBeCloseTo(1, 5);
      const now = capture(pose);
      if (prev) {
        const d = poseStep(prev, now);
        expect(d.weight).toBeLessThan(0.17);
        expect(d.root).toBeLessThan(0.12);
        expect(d.time).toBeLessThan(0.06);
        expect(Math.abs(now.y - prev.y)).toBeLessThan(0.05);
      }
      prev = now;
    });
  });

  it('meets a ball within reach with the gloves of the clip, moving arms and body only a little', () => {
    const anim = new KeeperAnimator(MARKERS);
    for (const diveTo of TARGETS.filter((t) => Math.abs(t.x) >= 1.4)) {
      let met = false;
      playKick({ aim: diveTo, diveTo, diveAt: 0.06 }, (s, time) => {
        const { keeper: k, ball } = s;
        const p = anim.pose(s, { ...extras, time });
        const eta = (ball.pos.z - k.hands.z) / -ball.vel.z;
        if (met || k.phase !== 'dive' || k.extend < 0.9 || !(eta > 0 && eta < 0.05)) return;
        met = true;
        const gloves = blended(p, 'hands'), chest = blended(p, 'chest');
        expect(chest.known).toBeCloseTo(1, 4);
        // What is left for the arm solver: a correction, never a new pose.
        expect(Math.hypot(k.hands.x - gloves.x, k.hands.y - gloves.y, k.hands.z - gloves.z)).toBeLessThan(0.13);
        expect(Math.hypot(chest.x - k.chest.x, chest.y - k.chest.y)).toBeLessThan(0.24);
        expect(p.handsWeight).toBeGreaterThan(0.95);
        expect(p.handsGrip).toBe(0);
      });
      expect(met).toBe(true);
    }
  });

  it('leaves the arms to the clip when the ball goes the other way', () => {
    const anim = new KeeperAnimator(MARKERS);
    let most = 0;
    playKick({ aim: { x: -2.8, y: 1 }, diveTo: { x: 2.8, y: 1.2 } }, (s, time) => {
      const p = anim.pose(s, { ...extras, time });
      if (s.keeper.phase === 'dive') most = Math.max(most, p.handsWeight);
    });
    expect(most).toBe(0);
  });

  it('flies with long arms: the gloves of a dive lead the chest from take-off to touchdown', () => {
    const at = { x: 0, y: 0, z: 0 }, chest = { x: 0, y: 0, z: 0 };
    for (const clip of ['gk_dive_low_L', 'gk_dive_mid_L', 'gk_dive_high_L', 'gk_dive_mid_R'] as const) {
      const extend = MARKERS[clip].extend as number;
      for (let t = 0.3; t <= extend + 0.06; t += 0.02) {
        sampleTrack('hands', clip, t, at);
        sampleTrack('chest', clip, t, chest);
        expect(Math.hypot(at.x - chest.x, at.y - chest.y, at.z - chest.z)).toBeGreaterThan(0.72);
      }
    }
  });

  it('stretches the arms in the flight of a side dive and nowhere else', () => {
    const anim = new KeeperAnimator(MARKERS);
    let most = 0;
    playKick({ diveTo: { x: 3.2, y: 1.15 } }, (s, time) => {
      const { armStretch } = anim.pose(s, { ...extras, time });
      most = Math.max(most, armStretch);
      if (s.keeper.phase === 'set' || s.keeper.phase === 'down') expect(armStretch).toBe(0);
    });
    expect(most).toBeGreaterThan(0.15);
    playKick({ diveTo: { x: 0, y: 1.1 } }, (s, time) => expect(anim.pose(s, { ...extras, time }).armStretch).toBe(0));
  });

  it('warps the clip so launch, extend and land meet the simulated phases', () => {
    const anim = new KeeperAnimator(MARKERS);
    const m = MARKERS.gk_dive_mid_L;
    const seen = new Set<KeeperPhase>();
    playKick({ diveTo: { x: 3.2, y: 1.15 } }, (s, time) => {
      const layer = anim.pose(s, { ...extras, time }).layers.find((l) => l.clip === 'gk_dive_mid_L');
      if (seen.has(s.keeper.phase)) return;
      seen.add(s.keeper.phase);
      if (s.keeper.phase === 'dive') expect(layer!.time).toBeCloseTo(m.launch as number, 1);
      if (s.keeper.phase === 'land') expect(layer!.time).toBeCloseTo(m.land as number, 1);
      if (s.keeper.phase === 'down') expect(layer!.time).toBeCloseTo((m.land as number) + TUNING.dive.landTime, 1);
    });
    expect(seen.size).toBe(5);
  });

  it('mirrors dives and holds the ball', () => {
    const anim = new KeeperAnimator(MARKERS);
    playKick({ aim: { x: 0, y: 1 }, diveTo: { x: 0, y: 1 }, releaseAt: 0.4 }, (s, time) => {
      const p = anim.pose(s, { ...extras, time });
      if (s.keeper.holding) expect(p.handsWeight).toBe(1);
    });
    let right = false;
    playKick({ diveTo: { x: -3, y: 1.1 } }, (s, time) => { right ||= anim.pose(s, { ...extras, time }).layers.some((l) => l.clip === 'gk_dive_mid_R'); });
    expect(right).toBe(true);
  });

  it.each([{ x: 3.2, y: 1.15 }, { x: -3.2, y: 0.2 }])('skids on across the turf past the simulated touchdown, then keeps breathing (%o)', (diveTo) => {
    const anim = new KeeperAnimator(MARKERS);
    let last: KeeperState | null = null, landed = 0, end = 0, moved = 0, before = -1;
    playKick({ aim: { x: 0, y: 2 }, diveTo }, (s, time) => {
      const k = s.keeper;
      if (k.phase !== 'land' && k.phase !== 'down') return;
      const pose = anim.pose(s, { ...extras, time });
      end = blended(pose, 'chest').x;
      landed ||= end;
      last = structuredClone(k);
      if (k.phase === 'down' && k.t > 1) {
        const now = pose.layers.find((l) => l.clip.includes('dive') && l.weight > 0.5)!.time;
        if (before >= 0) moved = Math.max(moved, Math.abs(now - before));
        expect(now === before).toBe(false);
        before = now;
      }
    });
    const out = Math.sign(diveTo.x), slide = turfSlide(MARKERS, last!);
    expect(slide * out).toBeGreaterThan(0.12);
    expect((end - landed) * out).toBeGreaterThan(0.12);
    expect(Math.abs(end - (last!.chest.x + slide))).toBeLessThan(0.03);
    expect(moved).toBeGreaterThan(0);
  });

  it('does not let the body run away from a ball it is holding', () => {
    playKick({ diveTo: { x: 3.2, y: 1.15 } }, (s) => {
      if (s.keeper.target) expect(turfSlide(MARKERS, { ...s.keeper, holding: true })).toBe(0);
    });
  });
});
