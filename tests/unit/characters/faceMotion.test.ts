import { describe, expect, it } from 'vitest';
import { EXPRESSIONS, type ExpressionKey } from '../../../src/characters/assets';
import { breathAt, FaceMotion } from '../../../src/characters/faceMotion';
import { FACE_PRESETS } from '../../../src/characters/palette';
import type { CharacterPose, ClipName, FaceExpression } from '../../../src/core/contracts';

const FPS = 60, STEP = 1 / FPS;
const SEEDS = [0.4, 2.9, 7.3];
const FACES: FaceExpression[] = ['neutral', 'focus', 'effort', 'joy', 'shock', 'sad', 'angry', 'smile', 'frustrated'];

/** A pose that only says what the face reads. */
function pose(face: FaceExpression, o: { faceWeight?: number; nerves?: number; clip?: ClipName } = {}): CharacterPose {
  return {
    layers: [{ clip: o.clip ?? 'k_idle', time: 0, weight: 1 }], position: { x: 0, y: 0, z: 0 }, yaw: 0, rootScale: { x: 1, y: 1, z: 1 }, lookAt: null, lookWeight: 0,
    hands: null, handsWeight: 0, hipYaw: 0, chestYaw: 0, armStretch: 0, handsGrip: 1, footTarget: null, footWeight: 0, face, faceWeight: o.faceWeight ?? 1, nerves: o.nerves ?? 0,
  };
}
const of = (m: FaceMotion, e: ExpressionKey): number => m.weights[EXPRESSIONS.indexOf(e)]!;
/** Plays a pose from `from` to `to` seconds and hands every frame over. */
function play(m: FaceMotion, p: CharacterPose, from: number, to: number, see?: (time: number) => void): void {
  for (let i = Math.round(from * FPS); i < Math.round(to * FPS); i++) { m.update(p, i * STEP); see?.(i * STEP); }
}

describe('expressions', () => {
  it('has the four new shape keys and keeps the blink last', () => {
    expect(EXPRESSIONS).toEqual(expect.arrayContaining(['smile', 'frustrated', 'brows', 'breath']));
    expect(EXPRESSIONS.at(-1)).toBe('blink');
    for (const f of FACES) if (f !== 'neutral') expect(EXPRESSIONS).toContain(f);
  });
});

describe('the living face', () => {
  it('never adds up to a broken face, whatever the expression, the nerves, the head and the clip', () => {
    for (const face of FACES) for (const nerves of [0, 1]) for (let head = 0; head < FACE_PRESETS; head++) for (const clip of ['k_idle', 'celebrate_plane'] as const) {
      const m = new FaceMotion(head * 1.3, head);
      let least = 1, most = 0, total = 0;
      play(m, pose(face, { nerves, clip }), 0, 15, () => {
        let sum = 0;
        for (let i = 0; i < m.weights.length; i++) { const w = m.weights[i]!; least = Math.min(least, w); most = Math.max(most, w); if (i < m.weights.length - 1) sum += w; }
        total = Math.max(total, sum);
      });
      expect(least, face).toBeGreaterThanOrEqual(0);
      expect(most, face).toBeLessThanOrEqual(1);
      expect(total, face).toBeLessThanOrEqual(1.1501);
    }
  });

  it('leaves a strong expression alone', () => {
    const m = new FaceMotion(1.1, 3);
    for (const face of ['joy', 'effort', 'shock', 'angry'] as const) play(m, pose(face, { clip: 'celebrate_plane' }), 0, 10, () => {
      for (const layer of ['brows', 'breath', 'smile', 'frustrated'] as const) expect(of(m, layer)).toBeLessThan(1e-3);
    });
  });

  it('acts the same twice, and another player acts differently', () => {
    const run = (seed: number): number[] => { const m = new FaceMotion(seed, 2), out: number[] = []; play(m, pose('focus', { nerves: 0.4 }), 0, 20, () => out.push(...m.weights)); return out; };
    expect(run(2.9)).toEqual(run(2.9));
    expect(run(2.9)).not.toEqual(run(7.3));
  });

  it('looks the same at 30 and at 120 frames a second', () => {
    const run = (fps: number): number[] => {
      const m = new FaceMotion(2.9, 1);
      for (let i = 0; i <= 4 * fps; i++) m.update(pose('neutral', { clip: i < 2 * fps ? 'k_run_R' : 'k_idle' }), i / fps);
      return [...m.weights];
    };
    const slow = run(30), fast = run(120);
    slow.forEach((w, i) => expect(w).toBeCloseTo(fast[i]!, 1.5));
  });

  it('moves while he stands still: brows now and then, lips with the air, and a temper of his own', () => {
    for (const seed of SEEDS) {
      const merry = new FaceMotion(seed, 5), stern = new FaceMotion(seed, 7);
      let raises = 0, up = false, smiled = 0, frowned = 0;
      play(merry, pose('neutral'), 0, 60, () => { const now = of(merry, 'brows') > 0.15; if (now && !up) raises++; up = now; smiled = Math.max(smiled, of(merry, 'smile')); expect(of(merry, 'frustrated')).toBe(0); });
      play(stern, pose('neutral'), 0, 60, () => { frowned = Math.max(frowned, of(stern, 'frustrated')); expect(of(stern, 'smile')).toBe(0); });
      expect(raises).toBeGreaterThanOrEqual(7);
      expect(raises).toBeLessThanOrEqual(10);
      expect(smiled).toBeGreaterThan(0.15);
      expect(frowned).toBeGreaterThan(0.15);
    }
  });

  it('opens the lips with the chest, wider after an effort, and calms down again', () => {
    const m = new FaceMotion(2.9, 0);
    /** Widest lips of a stretch of time; `steady` ones must come with the lungs full. */
    const widest = (clip: ClipName, from: number, to: number, steady = true): number => {
      let best = 0, lungs = 0;
      play(m, pose('neutral', { clip }), from, to, (t) => { if (of(m, 'breath') > best) { best = of(m, 'breath'); lungs = breathAt(t, 2.9, 0); } });
      if (steady) expect(lungs).toBeGreaterThan(0.85);
      return best;
    };
    const calm = widest('k_idle', 0, 8), spent = widest('celebrate_plane', 8, 16), after = widest('k_idle', 16, 21, false), later = widest('k_idle', 45, 53);
    expect(calm).toBeGreaterThan(0.1);
    expect(spent).toBeGreaterThan(calm * 3);
    expect(after).toBeGreaterThan(calm * 1.8);
    expect(later).toBeLessThan(calm * 1.15);
  });

  it('cross-fades two expressions and starts afresh after a cut', () => {
    const m = new FaceMotion(0.4, 0), joy = EXPRESSIONS.indexOf('joy'), sad = EXPRESSIONS.indexOf('sad');
    play(m, pose('joy'), 0, 1);
    expect(m.weights[joy]).toBeCloseTo(1, 2);
    let before = [...m.weights], both = false;
    play(m, pose('sad'), 1, 1.4, () => {
      for (const i of [joy, sad]) expect(Math.abs(m.weights[i]! - before[i]!)).toBeLessThan(0.3);
      both ||= m.weights[joy]! > 0.3 && m.weights[sad]! > 0.3;
      before = [...m.weights];
    });
    expect(both).toBe(true);
    expect(m.weights[sad]).toBeGreaterThan(0.98);
    m.update(pose('angry'), 9);
    expect(of(m, 'angry')).toBe(1);
    expect(m.weights[sad]).toBe(0);
    m.wear(3);
    m.update(pose('joy'), 9 + STEP);
    expect(of(m, 'joy')).toBe(1);
  });

  it('closes lids that are already low only by what is missing', () => {
    const shut = (face: FaceExpression): number => { const m = new FaceMotion(0.4, 0); let most = 0; play(m, pose(face), 0, 12, () => { most = Math.max(most, of(m, 'blink')); }); return most; };
    expect(shut('neutral')).toBeGreaterThan(0.9);
    expect(shut('effort')).toBeLessThan(0.6);
    expect(shut('frustrated')).toBeLessThan(shut('neutral'));
    expect(shut('shock')).toBeLessThan(0.2);
  });

  it('writes into the same buffer and allocates nothing of its own once warm', () => {
    const m = new FaceMotion(1, 1), buffer = m.weights, still = pose('focus', { nerves: 0.5 });
    const frames = 20_000;
    let time = 0, least = Infinity;
    // The quietest of several rounds: the engine itself may allocate while it compiles the loop.
    for (let round = 0; round < 12; round++) {
      const before = process.memoryUsage().heapUsed;
      for (let i = 0; i < frames; i++) m.update(still, (time += STEP));
      least = Math.min(least, Math.abs(process.memoryUsage().heapUsed - before) / frames);
    }
    expect(m.weights).toBe(buffer);
    // Sixteen bytes are the clock itself: the engine boxes a number that is handed to a function. One more would be ours.
    expect(least, 'bytes per frame').toBeLessThan(20);
  });
});
