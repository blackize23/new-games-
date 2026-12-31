import { describe, expect, it } from 'vitest';
import { KickerAnimator, strikeClip } from '../../../src/animations';
import { SPOT } from '../../../src/core/constants';
import { TUNING } from '../../../src/gameplay/tuning';
import { sampleTrack } from '../../../src/animations/tracks';
import { capture, MARKERS, playKick, poseStep, rootOf, type Script } from './helpers';

const extras = { nerves: 0.5, time: 0, reaction: null };

describe('clips.json', () => {
  it('matches the timing constants of the simulation', () => {
    expect(MARKERS.k_run_R.duration).toBeCloseTo(TUNING.run.time, 3);
    expect(MARKERS.k_stutter_R.duration).toBeCloseTo(TUNING.run.stutterTime, 3);
    for (const kind of ['power', 'placed', 'chip'] as const) expect(MARKERS[`k_strike_${kind}_L`].contact).toBeCloseTo(TUNING.strike.lead, 3);
  });
});

describe('KickerAnimator', () => {
  it('maps shot styles to strike clips', () => {
    expect(strikeClip('panenka', 'L')).toBe('k_strike_chip_L');
    expect(strikeClip('low', 'R')).toBe('k_strike_placed_R');
    expect(strikeClip('high', 'R')).toBe('k_strike_power_R');
    expect(strikeClip(null, 'R')).toBe('k_strike_placed_R');
  });

  it.each(['R', 'L'] as const)('stands at the start of the run-up and plants beside the ball (%s)', (foot) => {
    const anim = new KickerAnimator(MARKERS);
    const side = foot === 'R' ? 1 : -1;
    let first = true;
    playKick({ foot }, (snap, time) => {
      const root = rootOf(anim.pose(snap, { ...extras, time }));
      if (first) {
        // Actor yaw is π, so clip +X is world -X.
        expect(root.x).toBeCloseTo(-side * TUNING.run.from.x, 1);
        expect(root.z).toBeCloseTo(TUNING.run.from.z, 1);
        first = false;
      }
      if (snap.kicker.phase === 'follow' && snap.kicker.t < 0.01) expect(Math.hypot(root.x, root.z - SPOT.z)).toBeLessThan(0.6);
    });
  });

  const scripts: [string, Script][] = [
    ['power, right foot', { aim: { x: 3, y: 2 }, releaseAt: 0.8 }],
    ['placed, left foot', { foot: 'L', aim: { x: -2.6, y: 0.4 }, releaseAt: 0.5 }],
    ['panenka after a stutter', { panenka: true, feintAt: 0.55, releaseAt: 0.85 }],
    ['early stutter, left foot', { foot: 'L', feintAt: 0.3, releaseAt: 0.8 }],
  ];
  it.each(scripts)('never jumps between phases: %s', (_name, script) => {
    const anim = new KickerAnimator(MARKERS);
    let prev: ReturnType<typeof capture> | null = null;
    playKick(script, (snap, time) => {
      const pose = anim.pose(snap, { ...extras, time });
      expect(pose.layers.reduce((s, l) => s + l.weight, 0)).toBeCloseTo(1, 5);
      const now = capture(pose);
      if (prev) {
        const d = poseStep(prev, now);
        expect(d.weight).toBeLessThan(0.17);
        expect(d.time).toBeLessThan(0.05);
        expect(d.root).toBeLessThan(0.09);
        expect(d.yaw).toBeLessThan(0.15);
      }
      prev = now;
    });
  });

  it('puts the kicking boot goal behind the ball exactly at contact', () => {
    const anim = new KickerAnimator(MARKERS);
    let seen = false;
    playKick({}, (snap, time) => {
      const p = anim.pose(snap, { ...extras, time });
      if (snap.kicker.phase === 'follow' && !seen) {
        seen = true;
        expect(p.footWeight).toBeGreaterThan(0.95);
        const gap = Math.hypot(p.footTarget!.x, p.footTarget!.y - 0.13, p.footTarget!.z - SPOT.z);
        expect(gap).toBeGreaterThan(0.13);
        expect(gap).toBeLessThan(0.33);
      }
    });
    expect(seen).toBe(true);
  });

  it('opens the body towards the tell', () => {
    const anim = new KickerAnimator(MARKERS);
    let right = 0, left = 0;
    playKick({ aim: { x: 3.2, y: 1 } }, (s, time) => { if (s.kicker.phase === 'strike') right = anim.pose(s, { ...extras, time }).chestYaw; });
    playKick({ aim: { x: -3.2, y: 1 } }, (s, time) => { if (s.kicker.phase === 'strike') left = anim.pose(s, { ...extras, time }).chestYaw; });
    expect(right).toBeLessThan(-0.1);
    expect(left).toBeGreaterThan(0.1);
  });

  it('tells more with every stride, and never turns like a doll', () => {
    const anim = new KickerAnimator(MARKERS);
    const turn = (aim: number): number[] => {
      const seen: number[] = [];
      playKick({ aim: { x: aim, y: 1 } }, (s, time) => { if (s.kicker.phase === 'runup' || s.kicker.phase === 'strike') { const p = anim.pose(s, { ...extras, time }); if (Math.abs(p.chestYaw) > Math.abs(seen.at(-1) ?? 0) - 1e-3) seen.push(p.chestYaw); else seen.push(NaN); expect(Math.abs(p.chestYaw)).toBeLessThan(0.75); expect(Math.abs(p.hipYaw)).toBeLessThan(Math.abs(p.chestYaw) + 1e-6); } });
      return seen;
    };
    for (const aim of [2.6, -2.6]) {
      const seen = turn(aim);
      // What a goalkeeper has to see: a quarter of a right angle at the strike for a ball near the post.
      expect(Math.abs(seen.at(-1)!)).toBeGreaterThan(Math.PI / 8);
      expect(seen.filter(Number.isNaN).length / seen.length).toBeLessThan(0.1);
    }
  });

  it('goes after the ball with his chest and never freezes while he waits', () => {
    const anim = new KickerAnimator(MARKERS);
    for (const side of [1, -1]) {
      let turned = 0, still = 0, before = -1;
      playKick({ aim: { x: 3.4 * side, y: 1 } }, (s, time) => {
        if (s.kicker.phase !== 'follow') return;
        const p = anim.pose(s, { ...extras, time });
        if (s.kicker.t > 0.45 && s.kicker.t < 0.6) turned = p.chestYaw;
        still = Math.abs(p.layers[0]!.time - before) < 1e-6 ? still + 1 : 0;
        expect(still).toBeLessThan(12);
        before = p.layers[0]!.time;
      }, 6);
      expect(turned * side).toBeLessThan(-0.15);
    }
  });

  it('is stateless: any time order gives the same pose', () => {
    const anim = new KickerAnimator(MARKERS);
    let snapCopy: Parameters<KickerAnimator['pose']>[0] | null = null;
    let expected = '';
    playKick({}, (snap, time) => {
      const json = JSON.stringify(anim.pose(snap, { ...extras, time: 1 }));
      if (!snapCopy && snap.kicker.run01 > 0.5) { snapCopy = structuredClone(snap); expected = json; void time; }
    });
    expect(JSON.stringify(anim.pose(snapCopy!, { ...extras, time: 1 }))).toBe(expected);
  });

  it('mirrors left and right tracks', () => {
    const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
    sampleTrack('root', 'k_run_R', 0.61, a);
    sampleTrack('root', 'k_run_L', 0.61, b);
    expect(b.x).toBeCloseTo(-a.x, 6);
    expect(b.z).toBeCloseTo(a.z, 6);
  });
});
