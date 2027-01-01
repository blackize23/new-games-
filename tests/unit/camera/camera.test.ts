import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { sampleTrack } from '../../../src/animations/tracks';
import { createCameraDirector, reactionCuts, suggestReplay, type CameraShot } from '../../../src/camera';
import { goalDepth, groundDistance, keepClear, kickerBody, NET_GIVE, SOLIDS, solidDepth } from '../../../src/camera/volumes';
import { EventBus } from '../../../src/core/EventBus';
import { SPOT } from '../../../src/core/constants';
import type { ClipName, KickOutcome, KickSnapshot, MatchStage, Settings, Vec3 } from '../../../src/core/contracts';
import { defaultSettings } from '../../../src/core/settings';
import type { CameraDirector, FrameContext, ShotName } from '../../../src/engine/viewContracts';
import { createSnapshot } from '../../../src/gameplay/snapshot';
import { netDepthAt } from '../../../src/physics/goalGeometry';

const ASPECTS = { '21:9': 21 / 9, '844x390': 844 / 390, '16:9': 16 / 9, '4:3': 4 / 3, '1:1': 1, '9:16': 9 / 16, '390x844': 390 / 844 };
const GOAL_CORNERS: [number, number][] = [[-3.78, 0], [3.78, 0], [-3.78, 2.56], [3.78, 2.56]];
const HZ = 60;

const outcome = (over: Partial<KickOutcome> = {}): KickOutcome => ({
  kind: 'goal', scored: true, at: { x: 2.8, y: 1.9 }, topCorner: false, hitPost: false, touch: null, style: 'placed', timing: 'good', speedKmh: 90, ...over,
});

/** A director with a camera, a clock and a scene that tests may move. */
class Rig {
  readonly bus = new EventBus();
  readonly camera = new PerspectiveCamera(40, 16 / 9, 0.08, 260);
  readonly settings: Settings = { ...defaultSettings('es', false) };
  readonly snap: KickSnapshot = createSnapshot();
  readonly subject: Vec3 = { x: 1.55, y: 1.3, z: 14.1 };
  readonly director: CameraDirector & { shot(name: CameraShot, o?: Parameters<CameraDirector['shot']>[1]): void };
  private readonly frame: FrameContext;

  constructor(aspect: number) {
    this.director = createCameraDirector(this.camera, this.bus, () => this.settings);
    this.director.setAspect(aspect);
    this.frame = { dt: 1 / HZ, realDt: 1 / HZ, time: 0, snapshot: this.snap, camera: this.camera, pressure: 0 };
  }
  stage(stage: MatchStage): void { this.bus.emit('match:stage', { stage, duration: 2.2 }); }
  /** Advance frame by frame; `each` moves the scene first and looks at the camera afterwards. */
  run(seconds: number, before?: (t: number) => void, after?: (t: number) => void, pressure = 0): void {
    this.frame.pressure = pressure;
    for (let n = 0; n < Math.round(seconds * HZ); n++) { before?.(n / HZ); this.director.update(this.frame); after?.(n / HZ); }
  }
  ndc(x: number, y: number, z: number): Vector3 { return new Vector3(x, y, z).project(this.camera); }
}

/** Why the lens is somewhere it must not be, or null. */
function trouble(r: Rig, players: Vec3[]): string | null {
  const { x, y, z } = r.camera.position;
  const at = `(${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`;
  if (![x, y, z, r.camera.fov].every(Number.isFinite)) return `not a number ${at}`;
  if (y < 0.12) return `under the grass ${at}`;
  if (goalDepth(x, y, z, 0.08) > 0) return `inside the goal ${at}`;
  if (solidDepth(x, y, z, 0.05) > 0) return `inside the ground ${at}`;
  if (players.some((p) => y < 2 && Math.hypot(p.x - x, p.z - z) < 0.55)) return `inside a player ${at}`;
  return null;
}

/** World path of a celebration, as the reaction director plays it from where the follow-through ends. */
function celebration(clip: ClipName, turn: number, t: number, out: Vec3): void {
  const p: Vec3 = { x: 0, y: 0, z: 0 };
  sampleTrack('root', clip, t, p);
  const yaw = Math.PI + turn;
  const slide = clip === 'celebrate_kneeslide';
  out.x = p.x * Math.cos(yaw) + p.z * Math.sin(yaw);
  out.y = slide ? 1.25 - 0.4 * Math.min(1, t / 1.2) : 1.25;
  out.z = 9.95 - p.x * Math.sin(yaw) + p.z * Math.cos(yaw);
}

/** Throw the keeper: `k` goes from standing (0) to stretched out towards (`x`, `y`); past 1 he falls and lies on the grass. */
function dive(r: Rig, x: number, y: number, k: number): void {
  const { chest, hands } = r.snap.keeper;
  const out = Math.min(1, k), fall = Math.min(1, Math.max(0, k - 1) / 0.4), s = Math.sign(x) || 1;
  chest.x = x * 0.68 * out; chest.y = (1.15 + (y * 0.62 - 1.05) * out) * (1 - fall) + 0.3 * fall; chest.z = 0.15;
  hands.x = s * 0.25 * (1 - out) + x * out; hands.y = (1 + (y - 1) * out) * (1 - fall) + 0.25 * fall; hands.z = 0.2;
  r.snap.keeper.extend = out;
}
/** Both ends of the body that `dive` describes. */
function bodyOf(r: Rig): [number, number, number][] {
  const { chest: c, hands: h } = r.snap.keeper;
  const dx = h.x - c.x, dy = h.y - c.y, d = Math.max(0.01, Math.hypot(dx, dy));
  // With the hands at the chest he is still on his feet.
  const feet: [number, number, number] = d < 0.5 ? [c.x, 0.05, c.z] : [c.x - dx / d, Math.max(0.05, c.y - dy / d), c.z];
  return [[h.x, h.y, h.z], [c.x, c.y, c.z], feet];
}

describe('gameplay views', () => {
  for (const [label, aspect] of Object.entries(ASPECTS)) {
    for (const shot of ['kickerView', 'keeperView'] as const) {
      it(`${shot} keeps the whole goal inside ${label} from the wait to the outcome`, () => {
        for (const foot of ['R', 'L'] as const) {
          const r = new Rig(aspect);
          r.settings.cameraShake = 0;
          r.snap.kicker.foot = foot;
          r.stage('ready');
          r.director.shot(shot);
          r.run(3, (t) => { r.snap.kicker.run01 = Math.min(1, Math.max(0, t - 1)); }, () => {
            for (const [x, y] of GOAL_CORNERS) {
              const p = r.ndc(x, y, 0);
              expect(Math.abs(p.x)).toBeLessThan(0.965);
              expect(p.y).toBeGreaterThan(-0.92);
              // Below the score of the match.
              expect(p.y).toBeLessThan(0.78);
            }
          }, 1);
        }
      });
    }
    it(`shows the shooter, the ball and a goal worth aiming at in ${label}`, () => {
      const r = new Rig(aspect);
      r.stage('ready');
      r.director.shot('kickerView');
      r.run(0.1);
      const ball = r.ndc(0, 0.13, 11), left = r.ndc(-3.72, 0, 0), right = r.ndc(3.72, 0, 0), chest = r.ndc(-1.55, 1.3, 14.1);
      expect(ball.y).toBeGreaterThan(-0.64);
      expect(Math.abs(chest.x)).toBeLessThan(0.98);
      expect((right.x - left.x) / 2).toBeGreaterThan(aspect > 2 ? 0.33 : 0.44);
      // On his mark the shooter stands beside or below the goal, never in front of it.
      const shoulder = r.ndc(-1.2, 1.4, 14.1), head = r.ndc(-1.55, 1.85, 14.1);
      expect(shoulder.x < left.x || head.y < left.y + 0.06).toBe(true);
    });
  }

  it('tightens with pressure and during the run', () => {
    const width = (run: number, pressure: number): number => {
      const r = new Rig(16 / 9);
      r.settings.cameraShake = 0;
      r.snap.kicker.run01 = run;
      r.director.shot('kickerView');
      r.run(0.1, undefined, undefined, pressure);
      return r.ndc(3.72, 0, 0).x - r.ndc(-3.72, 0, 0).x;
    };
    expect(width(1, 0)).toBeGreaterThan(width(0, 0) * 1.05);
    expect(width(0, 1)).toBeGreaterThan(width(0, 0) * 1.03);
  });

  it('keeps the whole back of the shooter in the picture when the kick decides, with the goal as big as before', () => {
    // His arms, head and boots while he waits on his mark, measured on the built footballer (bones over four seconds, plus skin).
    const him = [[-1.93, 0.9, 13.9], [-1.86, 1.11, 14], [-1.55, 1.82, 14.05], [-1.7, 0.05, 14], [-1.1, 0.9, 14.25]] as const;
    for (const [label, aspect] of Object.entries(ASPECTS)) for (const stadium of ['caldera', 'harbor', 'rooftop'] as const) for (const foot of ['R', 'L'] as const) {
      const at = (pressure: number, run: number): Rig => {
        const r = new Rig(aspect);
        r.settings.cameraShake = 0;
        r.bus.emit('match:start', { humans: ['home'], stadium } as never);
        r.snap.kicker.foot = foot; r.snap.kicker.run01 = run;
        r.stage('ready');
        r.director.shot('kickerView');
        r.run(0.1, undefined, undefined, pressure);
        return r;
      };
      const s = foot === 'L' ? -1 : 1, calm = at(0, 0);
      const width = (r: Rig): number => r.ndc(3.72, 0, 0).x - r.ndc(-3.72, 0, 0).x;
      for (const pressure of [0, 0.5, 1]) {
        const r = at(pressure, 0), what = `${label} ${stadium} ${foot} pressure ${pressure}`;
        for (const [x, y, z] of him) {
          const p = r.ndc(x * s, y, z);
          expect(Math.abs(p.x), what).toBeLessThan(0.985);
          expect(p.y, what).toBeGreaterThan(-1);
        }
        expect(width(r), what).toBeGreaterThan(width(calm) * 0.98);
        // The aim does not slide while he runs: the goal grows around its own middle.
        const middle = (q: Rig): number => q.ndc(0, 1.22, 0).x;
        expect(Math.abs(middle(at(pressure, 1)) - middle(r)), what).toBeLessThan(0.012);
        // The dial needs room outside the post it aims at.
        expect(Math.abs(at(pressure, 1).ndc(3.72 * s, 1.2, 0).x), what).toBeLessThan(0.96);
      }
    }
  });

});

describe('from the net to whoever acts', () => {
  type Reaction = 'goalReaction' | 'saveReaction' | 'missReaction';
  /** Seconds of play spent on the goal and on the stand before the picture of whoever acts. */
  const film = (aspect: number, shot: Reaction, shooter: 'home' | 'away', decided: boolean, x = 2.7, look?: (r: Rig) => void): { goal: number; stand: number; r: Rig } => {
    const r = new Rig(aspect);
    r.settings.cameraShake = 0;
    r.bus.emit('match:start', { humans: ['home', 'away'], stadium: 'caldera' } as never);
    r.bus.emit('match:kickSetup', { shooter, round: 1 } as never);
    r.stage('live');
    r.director.shot('kickerView');
    Object.assign(r.snap, { phase: 'settled' });
    Object.assign(r.snap.kicker, { phase: 'follow', t: 0.6, run01: 1 });
    Object.assign(r.snap.ball.pos, { x, y: 0.3, z: -1.2 });
    Object.assign(r.subject, { x: -0.35, y: 1.25, z: 9.95 });
    r.run(0.1);
    r.bus.emit('kick:outcome', outcome({ kind: shot === 'goalReaction' ? 'goal' : shot === 'saveReaction' ? 'save' : 'wide', scored: shot === 'goalReaction', at: { x, y: 1 } }));
    if (decided) r.bus.emit('match:decided', {} as never);
    r.stage('reaction');
    r.director.shot(shot, { subject: shot === 'saveReaction' ? r.snap.keeper.chest : r.subject });
    let goal = 0, stand = 0;
    r.run(2.2, undefined, () => {
      const { z, y } = r.camera.position, away = r.camera.getWorldDirection(new Vector3()).z < -0.5;
      if (z > 15) goal++;
      else if (away && y < 2 && z < 8 && z > 3 && Math.abs(r.camera.getWorldDirection(new Vector3()).x) > 0.2 && shot !== 'saveReaction') { stand++; look?.(r); }
    });
    return { goal: goal / HZ, stand: stand / HZ, r };
  };

  it('shows the home stand at the goals of its team and at whatever decides the match, and only then', () => {
    expect(film(16 / 9, 'goalReaction', 'home', false).stand).toBeCloseTo(0.62, 1);
    expect(film(16 / 9, 'goalReaction', 'away', false).stand).toBe(0);
    expect(film(16 / 9, 'goalReaction', 'home', true).stand).toBeCloseTo(0.65, 1);
    expect(film(16 / 9, 'goalReaction', 'away', true).stand).toBeCloseTo(0.65, 1);
    expect(film(16 / 9, 'missReaction', 'home', true).stand).toBeCloseTo(0.57, 1);
    expect(film(16 / 9, 'missReaction', 'home', false).stand).toBe(0);
    const last = reactionCuts('saveReaction', true, true), save = reactionCuts('saveReaction', false, true);
    expect(last.act - last.stand).toBeCloseTo(0.4, 5);
    expect(save.act).toBe(save.stand);
  });

  it('leaves more than a second for the scorer in an ordinary goal, and first the ball in the net', () => {
    const { goal, stand } = film(16 / 9, 'goalReaction', 'home', false);
    expect(goal).toBeCloseTo(0.42, 1);
    expect(2.2 - goal - stand).toBeGreaterThan(1.12);
  });

  it('never sees whoever slides on his knees from behind, to whichever side he goes', () => {
    for (const aspect of [16 / 9, 390 / 844]) for (const turn of [-0.6, -0.4, -0.25, 0.25, 0.4, 0.6]) {
      const r = new Rig(aspect), cuts = reactionCuts('goalReaction', false, true);
      r.settings.cameraShake = 0;
      r.bus.emit('match:kickSetup', { shooter: 'home', round: 1 } as never);
      r.director.shot('kickerView');
      r.snap.phase = 'settled';
      Object.assign(r.snap.ball.pos, { x: 2.7, y: 0.2, z: -1.2 });
      celebration('celebrate_kneeslide', turn, 0, r.subject);
      r.run(0.1);
      r.stage('reaction');
      r.director.shot('goalReaction', { subject: r.subject });
      // As the staging does it: he starts, and starts again behind the lens. The clip begins 0.12 s after he is told to.
      r.run(cuts.act + 0.6, (t) => celebration('celebrate_kneeslide', turn, Math.max(0, (t < cuts.again + 0.02 ? t : t - cuts.again) - 0.12), r.subject), (t) => {
        if (t < cuts.act + 0.1) return;
        const { x, z } = r.camera.position, off = Math.atan2(x - r.subject.x, z - r.subject.z) - (Math.PI + turn);
        expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off))), `turn ${turn} aspect ${aspect.toFixed(2)} after ${t.toFixed(2)}`).toBeLessThan(Math.PI / 2 - 0.12);
      });
    }
  });

  it('has the people in the middle of the picture, the net beside them and nobody in front of the lens', () => {
    for (const [label, aspect] of Object.entries(ASPECTS)) for (const x of [2.7, -2.7]) for (const shot of ['goalReaction', 'missReaction'] as const) {
      const s = Math.sign(x);
      const { stand } = film(aspect, shot, 'home', true, x, (r) => {
        expect(trouble(r, [r.subject, r.snap.keeper.chest]), label).toBeNull();
        // First rows of the stand next to the goal, from 8 to 11 m off centre in the three grounds.
        const row = r.ndc(s * 9.5, 3, -10.5);
        expect(row.z < 1 && Math.abs(row.x) < 0.85 && Math.abs(row.y) < 0.6, `${label} ${row.x.toFixed(2)} ${row.y.toFixed(2)}`).toBe(true);
        if (shot === 'goalReaction') { const post = r.ndc(s * 3.72, 1.2, 0); expect(Math.abs(post.x), label).toBeLessThan(0.9); }
        // He waits behind the lens.
        expect(r.camera.position.z, label).toBeLessThan(r.subject.z - 1.5);
      });
      expect(stand, label).toBeGreaterThan(0.4);
    }
  });

  it('does not make whoever skips the reaction see the rest of it', () => {
    const r = new Rig(16 / 9);
    r.bus.emit('match:kickSetup', { shooter: 'home', round: 1 } as never);
    r.director.shot('kickerView');
    r.run(0.1);
    r.stage('reaction');
    r.director.shot('goalReaction', { subject: r.subject });
    r.run(0.41);
    r.stage('between');
    r.run(0.7, undefined, () => { expect(r.camera.position.z).toBeGreaterThan(15); });
  });
});

describe('reduced motion', () => {
  it('keeps one still picture from the mark to the net, in which the shooter never hides the goal', () => {
    for (const [label, aspect] of Object.entries(ASPECTS)) for (const foot of ['R', 'L'] as const) {
      const r = new Rig(aspect);
      r.settings.reducedMotion = true;
      r.snap.kicker.foot = foot;
      r.stage('ready');
      r.director.shot('kickerView');
      r.run(0.1);
      const s = foot === 'L' ? -1 : 1, was = r.camera.projectionMatrix.clone().multiply(r.camera.matrixWorldInverse).elements;
      // The whole shooter on his mark, and the goal below the score, which ends at 0.8.
      for (const [x, y, z] of [[-1.55 * s, 0.02, 14.1], [-1.55 * s, 1.9, 14.1], [-1.93 * s, 1.1, 14.1], [0, 0.11, 11]] as const) {
        const p = r.ndc(x, y, z);
        expect(Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.93, `${label} ${foot} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).toBe(true);
      }
      expect(r.ndc(0, 2.5, 0).y, label).toBeLessThan(0.7);
      Object.assign(r.snap, { phase: 'flight' });
      Object.assign(r.snap.kicker, { phase: 'follow', run01: 1 });
      let t = 0;
      r.run(0.8, () => { r.snap.kicker.t = t += 1 / HZ; });
      r.camera.projectionMatrix.clone().multiply(r.camera.matrixWorldInverse).elements.forEach((v, n) => { expect(v, label).toBeCloseTo(was[n]!, 6); });
      expect(hidden(r), `${label} ${foot}`).toBeLessThan(0.07);
    }
  });
});

/** Share of the goal mouth behind the shooter: a box 0.9 m wide and 1.85 m high where the follow-through leaves him. */
function hidden(r: Rig): number {
  const { x, y, z } = r.camera.position, at = kickerBody(r.snap, { x: 0, y: 0, z: 0 });
  let n = 0, all = 0;
  for (let a = -3.5; a <= 3.5; a += 0.25) for (let h = 0.1; h <= 2.4; h += 0.1) {
    const k = (z - at.z) / z;
    all++;
    if (Math.abs(x + (a - x) * k - at.x) < 0.45 && y + (h - y) * k < 1.85) n++;
  }
  return n / all;
}

describe('the view of the shooter once the ball has gone', () => {
  it('rises over him until the whole goal is clear of his back, without moving the goal', () => {
    for (const [label, aspect] of Object.entries(ASPECTS)) for (const foot of ['R', 'L'] as const) {
      const r = new Rig(aspect);
      r.settings.cameraShake = 0;
      r.snap.kicker.foot = foot; r.snap.kicker.run01 = 1; r.snap.kicker.phase = 'strike'; r.snap.phase = 'strike';
      r.stage('live');
      r.director.shot('kickerView');
      r.run(0.1);
      const before = GOAL_CORNERS.map(([x, y]) => r.ndc(x, y, 0));
      r.snap.kicker.phase = 'follow'; r.snap.phase = 'flight';
      let t = 0;
      r.run(0.6, () => { r.snap.kicker.t = t += 1 / HZ; }, () => {
        GOAL_CORNERS.forEach(([x, y], n) => {
          expect(Math.abs(r.ndc(x, y, 0).x - before[n]!.x), `${label} ${foot}`).toBeLessThan(0.05);
          expect(Math.abs(r.ndc(x, y, 0).y - before[n]!.y), `${label} ${foot}`).toBeLessThan(0.05);
        });
      });
      expect(hidden(r), `${label} ${foot}`).toBeLessThan(0.02);
    }
  });
});

describe('the view of the goalkeeper', () => {
  /** His picture with the shooter somewhere along the run. */
  const view = (aspect: number, foot: 'R' | 'L' = 'R', run = 0, pressure = 0): Rig => {
    const r = new Rig(aspect);
    r.settings.cameraShake = 0;
    r.snap.kicker.foot = foot; r.snap.kicker.run01 = run;
    r.stage('ready');
    r.director.shot('keeperView');
    r.run(0.1, undefined, undefined, pressure);
    return r;
  };
  const RUN = [0, 0.4, 0.8, 1];

  it('makes the shooter about twice as big as from the grass behind the net, and lets him grow as he comes', () => {
    // From 5.7 m behind the line (7.7 m held upright), where this view used to stand, with the goal as wide as it is now.
    const before = (aspect: number): number => { const back = aspect < 1 ? 7.7 : 5.7; return back / (back + 14.1); };
    for (const [label, aspect] of Object.entries(ASPECTS)) {
      const tall = (r: Rig, x: number, z: number): number => r.ndc(x, 1.85, z).y - r.ndc(x, 0, z).y;
      const metre = (r: Rig): number => (r.ndc(0, 1.85, 0).y - r.ndc(0, 0, 0).y);
      const calm = view(aspect), late = view(aspect, 'R', 1);
      expect(tall(calm, -1.55, 14.1) / metre(calm), label).toBeGreaterThan(before(aspect) * 1.7);
      expect(tall(late, -0.5, 11.6), label).toBeGreaterThan(tall(calm, -1.55, 14.1) * 1.1);
    }
  });

  it('shows him whole next to the keeper: hips and shoulders under the bar, or over it when the picture is upright', () => {
    for (const [label, aspect] of Object.entries(ASPECTS)) for (const foot of ['R', 'L'] as const) for (const run of RUN) for (const pressure of [0, 1]) {
      const r = view(aspect, foot, run, pressure), s = foot === 'L' ? -1 : 1, what = `${label} ${foot} run ${run} pressure ${pressure}`;
      const x = -s * (1.55 - 1.05 * run), z = 14.1 - 2.5 * run;
      const head = r.ndc(x, 1.85, z), hips = r.ndc(x, 0.8, z), feet = r.ndc(x, 0.05, z), bar = r.ndc(0, 2.5, 0);
      if (aspect > 1.2) expect(head.y, what).toBeLessThan(bar.y + 0.02);
      else if (aspect < 0.9) expect(hips.y, what).toBeGreaterThan(bar.y);
      // The keeper: arms open, 0.55 m to each side, 1.62 m high. Neither the ball nor the shooter is behind him.
      const top = r.ndc(0, 1.62, 0.3), left = r.ndc(-0.55, 1, 0.3).x, right = r.ndc(0.55, 1, 0.3).x;
      const behind = (p: Vector3): boolean => p.y < top.y && p.x > Math.min(left, right) && p.x < Math.max(left, right);
      for (const p of [head, hips, feet, r.ndc(0, 0.11, 11)]) expect(behind(p), what).toBe(false);
    }
  });

  it('draws him larger than life on a picture held upright, and only there', () => {
    for (const [label, aspect] of Object.entries(ASPECTS)) {
      const r = view(aspect);
      if (aspect >= 1.25) expect(r.director.stature, label).toBe(1);
      if (aspect > 0.8) continue;
      // Size of the shooter on his mark next to a keeper of the same height.
      const k = r.director.stature ?? 1, tall = (z: number, size: number): number => r.ndc(0, 1.85 * size, z).y - r.ndc(0, 0, z).y;
      expect(tall(SPOT.z + 3.1 * k, k) / tall(0, 1), label).toBeGreaterThan(0.95);
      r.director.shot('kickerView');
      r.run(0.1);
      expect(r.director.stature, label).toBe(1);
    }
  });

  it('keeps the ball over the crossbar until it is hit when the picture is held upright', () => {
    for (const [label, aspect] of Object.entries(ASPECTS)) if (aspect < 0.8) for (const run of RUN) for (const pressure of [0, 1]) {
      const r = view(aspect, 'R', run, pressure);
      expect(r.ndc(0, 0, SPOT.z).y - r.ndc(0, 2.5, 0).y, `${label} run ${run} pressure ${pressure}`).toBeGreaterThan(0.01);
    }
  });

  it('keeps the far goal and the horizon off the crossbar', () => {
    for (const [label, aspect] of Object.entries(ASPECTS)) for (const run of RUN) {
      const r = view(aspect, 'R', run);
      expect(r.ndc(0, 0, 105).y - r.ndc(0, 2.5, 0).y, label).toBeGreaterThan(0.05);
    }
  });

  it('pulls back during the run without moving the target', () => {
    for (const [label, aspect] of Object.entries(ASPECTS)) {
      const still = view(aspect);
      for (const run of RUN) {
        const r = view(aspect, 'R', run);
        for (const [x, y] of GOAL_CORNERS) {
          // At 1280x720: under 3 pixels sideways and 6 up or down in the whole run.
          expect(Math.abs(r.ndc(x, y, 0).x - still.ndc(x, y, 0).x), `${label} run ${run}`).toBeLessThan(0.0045);
          expect(Math.abs(r.ndc(x, y, 0).y - still.ndc(x, y, 0).y), `${label} run ${run}`).toBeLessThan(0.0165);
        }
      }
    }
  });

  it('films through the stand: nothing solid is drawn before the net, and the grass reaches the edge of the picture', () => {
    for (const [label, aspect] of Object.entries(ASPECTS)) for (const foot of ['R', 'L'] as const) for (const run of RUN) for (const pressure of [0, 1]) {
      const r = view(aspect, foot, run, pressure), what = `${label} ${foot} run ${run} pressure ${pressure}`;
      const drawn = (p: Vector3): boolean => p.z > -1 && p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1;
      for (const [x0, x1, top, z0, z1] of SOLIDS) {
        if (z1 > 0) continue;
        for (let a = 0; a <= 40; a++) for (let b = 0; b <= 6; b++) for (const z of [Math.max(z0, -30), z1]) {
          expect(drawn(r.ndc(x0 + ((x1 - x0) * a) / 40, (top * b) / 6, z)), `${what}: solid at ${z}`).toBe(false);
        }
      }
      // The net, stretched to the full, is behind the near plane.
      for (const x of [-3.72, 0, 3.72]) for (const y of [0, 1.2, 2.5]) expect(r.ndc(x, y, -netDepthAt(y) - NET_GIVE).z, what).toBeGreaterThan(-1);
      // Along the lower edge the first thing drawn is still turf.
      for (const x of [-1, 0, 1]) {
        const o = r.camera.position, d = new Vector3(x, -1, 0.5).unproject(r.camera).sub(o).normalize();
        const hit = o.clone().addScaledVector(d, -o.y / d.y);
        expect(hit.z, what).toBeGreaterThan(-6.9);
        expect(hit.clone().project(r.camera).z, what).toBeGreaterThan(-1);
      }
    }
  });
});

describe('lens and solid things', () => {
  const REST: CameraShot[] = ['menuOrbit', 'splash', 'stadiumIntro', 'faceoff', 'walkup', 'kickerView', 'versusView', 'training', 'portrait', 'poster', 'portraitHead', 'portraitFeet', 'trophy'];
  for (const [label, aspect] of Object.entries(ASPECTS)) {
    it(`${label}: menus, presentation and gameplay stay in free air`, () => {
      for (const name of REST) for (const foot of ['R', 'L'] as const) for (const rival of [false, true]) {
        const r = new Rig(aspect);
        r.snap.kicker.foot = foot;
        const f = foot === 'L' ? -1 : 1;
        const hero = name.startsWith('portrait') || name === 'poster' ? { x: -0.9, y: 0, z: 13.4 } : name === 'trophy' ? { x: 0, y: 0, z: 7.5 } : r.subject;
        if (rival) {
          r.bus.emit('match:start', { humans: ['away'], stadium: 'harbor' } as never);
          r.bus.emit('match:kickSetup', { shooter: 'home' } as never);
        }
        r.director.shot(name, { subject: hero, side: f, duration: 3 });
        r.run(name === 'menuOrbit' || name === 'stadiumIntro' ? 40 : 5, (t) => {
          // The shooter backs away from the ball to his mark.
          if (name === 'walkup') { const k = Math.min(1, t / 1.6); r.subject.x = -f * 1.55 * k; r.subject.z = 11.6 + 2.5 * k; } else { r.subject.x = -f * 1.55; r.subject.z = 14.1; }
        }, () => expect(trouble(r, [hero, r.snap.keeper.chest]), `${name} ${foot}`).toBeNull());
      }
    });

    it(`${label}: replays and flights stay in free air whatever the corner`, () => {
      const names: ShotName[] = ['replayBehindNet', 'replaySide', 'replayLow', 'replayKeeper', 'ballFollow', 'kickerView'];
      for (const name of names) for (const foot of ['R', 'L'] as const) for (const [ax, ay] of [[-3.4, 2.2], [0, 1], [3.4, 0.2], [2, 3.4], [-5, 1]] as const) {
        const r = new Rig(aspect);
        r.snap.kicker.foot = foot;
        r.bus.emit('kick:outcome', outcome({ at: { x: ax, y: ay } }));
        r.director.shot(name);
        const kicker: Vec3 = { x: 0, y: 0, z: 0 };
        r.run(2.4, (t) => {
          const run = Math.min(1, t / 0.6), k = Math.min(1.16, Math.max(0, (t - 0.6) / 0.8));
          r.snap.kicker.run01 = run;
          r.snap.phase = t < 0.6 ? 'runup' : 'flight';
          r.snap.ball.pos.x = ax * k; r.snap.ball.pos.y = 0.13 + ay * k; r.snap.ball.pos.z = 11 * (1 - k);
          r.snap.keeper.chest.x = ax * 0.75 * Math.min(1, k);
          kickerBody(r.snap, kicker);
        }, () => expect(trouble(r, [r.snap.keeper.chest, kicker]), `${name} ${foot} ${ax}`).toBeNull());
      }
    });
  }
});

/** The way the game gets to its closing scene: the reaction, a replay somewhere else, and the performance goes on. */
function closing(r: Rig, clip: ClipName, turn: number): void {
  celebration(clip, turn, 0, r.subject);
  r.stage('ready');
  r.director.shot('kickerView');
  r.run(0.1);
  r.stage('reaction');
  r.director.shot('goalReaction', { subject: r.subject });
  r.run(2.2, (t) => celebration(clip, turn, t, r.subject));
  r.stage('replay');
  r.director.shot('replayBehindNet');
  Object.assign(r.subject, { x: -1.55, y: 1.3, z: 14.1 });
  r.run(1);
  celebration(clip, turn, 2.2, r.subject);
  r.stage('final');
  r.director.shot('goalReaction', { subject: r.subject });
}

describe('performances', () => {
  const CLIPS: ClipName[] = ['celebrate_kneeslide', 'celebrate_plane', 'celebrate_shush', 'celebrate_fistpump'];
  for (const [label, aspect] of Object.entries(ASPECTS)) for (const stage of ['reaction', 'final'] as const) {
    it(`${label}: every celebration is whole, above the interface and clear of the goal in the ${stage}`, () => {
      for (const clip of CLIPS) for (const turn of [-0.6, -0.25, 0.25, 0.6]) {
        const r = new Rig(aspect);
        r.settings.cameraShake = 0;
        r.snap.phase = 'settled';
        r.snap.ball.pos.x = 2.6; r.snap.ball.pos.z = -1.4;
        r.snap.keeper.chest.x = -1.8; r.snap.keeper.chest.y = 0.4;
        const from = stage === 'final' ? 2.2 : 0.6;
        if (stage === 'final') closing(r, clip, turn);
        else { celebration(clip, turn, from, r.subject); r.stage(stage); r.director.shot('goalReaction', { subject: r.subject }); }
        r.run(stage === 'final' ? 4 : 1.6, (t) => celebration(clip, turn, from + t, r.subject), (t) => {
          const what = `${clip} ${turn} at ${t.toFixed(2)}`;
          expect(trouble(r, [r.subject]), what).toBeNull();
          const chest = r.ndc(r.subject.x, r.subject.y, r.subject.z), head = r.ndc(r.subject.x, r.subject.y + 0.55, r.subject.z);
          for (const p of [chest, head]) { expect(p.z, what).toBeLessThan(1); expect(Math.abs(p.x), what).toBeLessThan(0.75); expect(p.y, what).toBeLessThan(0.97); }
          // The strip of the closing scene reaches up to -0.32; the hips stay above it.
          expect(chest.y, what).toBeGreaterThan(stage === 'final' ? 0.1 : -0.1);
          expect(r.ndc(r.subject.x, r.subject.y - 0.45, r.subject.z).y, what).toBeGreaterThan(stage === 'final' ? -0.3 : -0.6);
          // The label of the outcome reaches up to -0.47, and a long one passes under the performer: the feet stay above it.
          if (stage === 'reaction') expect(r.ndc(r.subject.x, 0.02, r.subject.z).y, `feet, ${what}`).toBeGreaterThan(-0.5);
        });
      }
    });
  }

  it('leaves the posts outside the picture of whoever celebrates next to one', () => {
    // An invented performer, so that the rule does not depend on what any clip does today: he runs from the spot to one
    // side of the goal and stays there, hopping, at arm's length from a post, on either side of it or right in front.
    let looked = 0;
    for (const aspect of [16 / 9, 4 / 3, 390 / 844]) for (const side of [-1, 1]) for (const [x, z] of [[2.2, 0.8], [2.6, 1.1], [3.1, 1.4], [3.6, 1.9], [4.4, 1.2]] as const) {
      const r = new Rig(aspect);
      r.settings.cameraShake = 0;
      r.snap.phase = 'settled';
      r.snap.ball.pos.x = 2.6; r.snap.ball.pos.z = -1.4;
      r.snap.keeper.chest.x = -1.8;
      const at = (t: number): void => { const k = Math.min(1, t); Object.assign(r.subject, { x: side * x * k, y: 1.25 + 0.15 * Math.abs(Math.sin(t * 5)), z: 9.5 + (z - 9.5) * k }); };
      at(0);
      r.stage('final');
      r.director.shot('goalReaction', { subject: r.subject });
      r.run(5, at, (t) => {
        // He stops after a second; half a second later no post may be left.
        if (t < 1.5) return;
        const near = r.camera.position.distanceTo(new Vector3(r.subject.x, r.subject.y, r.subject.z));
        for (const px of [-3.72, 3.72]) {
          if (r.camera.position.distanceTo(new Vector3(px, 1.2, 0)) > near) continue;
          looked++;
          const post = r.ndc(px, 1.2, 0);
          expect(post.z > 1 || Math.abs(post.x) > 1, `(${side * x}, ${z}) aspect ${aspect.toFixed(2)} post at ${post.x.toFixed(2)} after ${t.toFixed(2)} s`).toBe(true);
        }
      });
    }
    // Posts did stand nearer than the performer: the rule above was put to the test.
    expect(looked).toBeGreaterThan(1000);
  });

  it('cuts to the celebration only after the ball has been seen in the net', () => {
    const r = new Rig(16 / 9);
    r.stage('ready');
    r.director.shot('kickerView');
    r.run(0.3);
    r.stage('reaction');
    r.director.shot('goalReaction', { blend: 0.35, subject: r.subject });
    r.run(0.4);
    expect(r.camera.position.z).toBeGreaterThan(18);
    expect(r.director.current).toBe('goalReaction');
    r.run(0.4);
    expect(r.camera.position.z).toBeLessThan(13);
  });

  it('films the keeper from the pitch without the ball in the lens', () => {
    for (const x of [-2.4, 0, 2.4]) {
      const r = new Rig(16 / 9);
      r.snap.phase = 'settled';
      r.snap.keeper.chest.x = x;
      Object.assign(r.snap.ball.pos, { x: x * 1.2, y: 0.5, z: 3.1 });
      Object.assign(r.subject, { x, y: 0.9, z: 0.1 });
      r.stage('final');
      r.director.shot('saveReaction', { subject: r.subject });
      r.run(3, undefined, () => {
        expect(trouble(r, [r.subject])).toBeNull();
        expect(r.camera.position.z).toBeGreaterThan(0.3);
        const ball = r.ndc(r.snap.ball.pos.x, r.snap.ball.pos.y, r.snap.ball.pos.z), keeper = r.ndc(x, 0.9, 0.1);
        expect(ball.z > 1 || ball.z > keeper.z || Math.abs(ball.x - keeper.x) > 0.18).toBe(true);
      });
    }
  });
});

describe('moves', () => {
  /** Largest jump of the camera between frames, metres, and of its speed, m/s. */
  const smoothness = (r: Rig, seconds: number): { step: number; kick: number } => {
    const last = r.camera.position.clone(), speed = new Vector3(), now = new Vector3();
    let step = 0, kick = 0, first = true;
    r.run(seconds, undefined, () => {
      now.copy(r.camera.position).sub(last);
      step = Math.max(step, now.length());
      now.multiplyScalar(HZ);
      if (!first) kick = Math.max(kick, now.distanceTo(speed));
      first = false;
      speed.copy(now); last.copy(r.camera.position);
    });
    return { step, kick };
  };

  it('blends without jumps in position or speed', () => {
    const r = new Rig(16 / 9);
    r.settings.cameraShake = 0;
    r.subject.x = -1.55;
    r.director.shot('walkup', { subject: r.subject });
    r.run(1.6);
    r.director.shot('kickerView', { blend: 0.55 });
    const { step, kick } = smoothness(r, 1);
    expect(step).toBeGreaterThan(0.01);
    expect(step).toBeLessThan(0.3);
    expect(kick).toBeLessThan(2.4);
  });

  it('shows captain and ball together on the title held upright, both above the logo', () => {
    // Top of the logo as the style sheet places it, in the coordinates of the picture.
    for (const [width, height, logo] of [[430, 932, 0.04], [390, 844, 0.045], [360, 740, 0.046], [412, 780, 0.06], [390, 664, 0.157], [375, 667, 0.152], [820, 1180, 0.046]] as const) {
      const r = new Rig(width / height);
      r.director.shot('poster', { subject: { x: -0.9, y: 0, z: 13.4 } });
      r.run(3, () => {}, () => {
        const ball = r.ndc(SPOT.x, 0.11, SPOT.z), head = r.ndc(-0.9, 1.9, 13.4), feet = r.ndc(-0.9, 0.1, 13.4), what = `${width} x ${height}`;
        expect(Math.abs(ball.x), what).toBeLessThan(0.5);
        expect(ball.y, what).toBeGreaterThan(logo + 0.03);
        expect(head.y, what).toBeLessThan(0.93);
        expect(head.y - feet.y, what).toBeGreaterThan(0.6);
      });
    }
  });

  it('keeps the speed of a move that is interrupted half way', () => {
    const r = new Rig(16 / 9);
    r.settings.cameraShake = 0;
    r.director.shot('portrait', { subject: { x: -0.9, y: 0, z: 13.4 } });
    r.run(0.5);
    r.director.shot('portraitHead', { subject: { x: -0.9, y: 0, z: 13.4 }, blend: 0.8 });
    r.run(0.4);
    const a = r.camera.position.clone();
    r.run(1 / HZ);
    const before = r.camera.position.clone().sub(a).multiplyScalar(HZ);
    r.director.shot('portrait', { subject: { x: -0.9, y: 0, z: 13.4 }, blend: 0.8 });
    a.copy(r.camera.position);
    r.run(1 / HZ);
    const after = r.camera.position.clone().sub(a).multiplyScalar(HZ);
    expect(before.length()).toBeGreaterThan(1);
    expect(after.distanceTo(before)).toBeLessThan(before.length() * 0.35);
  });

  it('opens the menu on the ball when it comes from the splash, and only then', () => {
    const distance = (before: ShotName): number => {
      const r = new Rig(16 / 9);
      r.director.shot(before, { subject: { x: -0.9, y: 0, z: 13.4 } });
      r.run(1);
      r.director.shot('menuOrbit', { blend: 0.9 });
      r.run(1.2);
      return r.camera.position.distanceTo(new Vector3(0, 0.13, 11));
    };
    expect(distance('stadiumIntro')).toBeLessThan(2);
    expect(distance('portrait')).toBeGreaterThan(5);
  });

  it('cuts instead of flying through the goal or across the pitch', () => {
    const r = new Rig(16 / 9);
    r.settings.cameraShake = 0;
    r.director.shot('walkup', { subject: r.subject });
    r.run(0.5);
    r.director.shot('keeperView', { blend: 0.55 });
    r.run(1 / HZ);
    expect(r.camera.position.z).toBeLessThan(-5);
  });

  it('holds still with reduced motion, whatever hits it', () => {
    const r = new Rig(16 / 9);
    r.settings.reducedMotion = true;
    r.director.shot('kickerView');
    r.run(0.2);
    const pos = r.camera.position.clone(), turn = r.camera.quaternion.clone(), { fov } = r.camera;
    r.director.shake(1);
    r.director.punch(3);
    r.run(0.5, undefined, () => {
      expect(r.camera.position.distanceTo(pos)).toBeLessThan(1e-6);
      expect(r.camera.quaternion.angleTo(turn)).toBeLessThan(1e-4);
      expect(r.camera.fov).toBeCloseTo(fov, 5);
    });
  });

  it('scales the impact with the setting', () => {
    const swing = (amount: number): number => {
      const r = new Rig(16 / 9);
      r.settings.cameraShake = amount;
      r.director.shot('kickerView');
      r.run(0.1);
      const turn = r.camera.quaternion.clone();
      r.director.shake(1);
      let most = 0;
      r.run(0.25, undefined, () => { most = Math.max(most, r.camera.quaternion.angleTo(turn)); });
      return most;
    };
    expect(swing(1)).toBeGreaterThan(swing(0.3) * 1.8);
    expect(swing(0)).toBeLessThan(0.004);
  });
});

describe('replays', () => {
  const cases: [string, KickOutcome, ShotName][] = [
    ['a clean goal from behind the net', outcome(), 'replayBehindNet'],
    ['a save from the grass in front of the keeper', outcome({ kind: 'save', scored: false, touch: 'fingertip' }), 'replayKeeper'],
    ['a shot against the woodwork from the side', outcome({ kind: 'post', scored: false, hitPost: true }), 'replaySide'],
    ['a goal along the grass from the side', outcome({ at: { x: -3, y: 0.3 } }), 'replaySide'],
    ['a goal through the gloves from the keeper', outcome({ touch: 'fingertip' }), 'replayKeeper'],
  ];
  for (const [label, o, second] of cases) {
    it(`explains ${label}`, () => {
      const { cuts } = suggestReplay(o);
      expect(cuts[0]!.at).toBe(0);
      expect(cuts.at(-1)!.shot).toBe(second);
      for (let n = 1; n < cuts.length; n++) expect(cuts[n]!.at).toBeGreaterThan(cuts[n - 1]!.at);
    });
  }

  it('keeps the ball in the picture while it goes in, on every screen', () => {
    for (const aspect of Object.values(ASPECTS)) for (const [ax, ay] of [[-3.3, 2.1], [0.3, 1], [3.3, 0.3]] as const) for (const shot of ['replayBehindNet', 'replayKeeper', 'replaySide'] as const) {
      const r = new Rig(aspect);
      r.settings.cameraShake = 0;
      r.bus.emit('kick:outcome', outcome({ at: { x: ax, y: ay } }));
      r.snap.phase = 'flight';
      // The keeper camera is only chosen when he touches the ball; the others also have to work when he dives the wrong way.
      const at = (k: number): void => { Object.assign(r.snap.ball.pos, { x: ax * k, y: 0.13 + ay * k, z: 11 * (1 - k) }); };
      at(0.45);
      r.director.shot(shot);
      // Slow motion: the last half of the flight takes more than a second, then the net holds the ball.
      r.run(2, (t) => {
        at(Math.min(1.13, 0.45 + 0.45 * t));
        if (shot === 'replayKeeper') dive(r, ax, ay, t / 1.2); else dive(r, -Math.sign(ax) * 2.4, 1, t / 1.1);
      }, (t) => {
        // It passes beside the lens of the cameras next to the goal on its way: there it counts from the line on.
        if (t < 0.7 || (shot !== 'replaySide' && r.snap.ball.pos.z > -0.1)) return;
        const p = r.ndc(r.snap.ball.pos.x, r.snap.ball.pos.y, r.snap.ball.pos.z);
        expect(p.z < 1 && Math.abs(p.x) < 0.93 && Math.abs(p.y) < 0.9, `${shot} ${aspect.toFixed(2)} ${ax} at ${t.toFixed(2)}: ${p.x.toFixed(2)}, ${p.y.toFixed(2)}`).toBe(true);
      });
    }
  });

  it('shows a goal with the whole dive until the net takes the ball, and then closes on the ball in the net', () => {
    for (const aspect of Object.values(ASPECTS)) for (const [ax, ay] of [[-3.3, 2.1], [3.4, 2.3], [1.2, 1.9], [-0.4, 1.2]] as const) for (const to of [-2.7, -1.5, 1.5, 2.9]) {
      const r = new Rig(aspect);
      r.settings.cameraShake = 0;
      r.bus.emit('kick:outcome', outcome({ at: { x: ax, y: ay } }));
      r.director.shot('replayBehindNet');
      let wide = 0;
      r.run(2.1, (t) => {
        const k = Math.min(1.12, 0.5 + 0.55 * t), drop = Math.max(0, t - 1.4);
        Object.assign(r.snap.ball.pos, { x: ax * Math.min(1, k), y: Math.max(0.12, 0.13 + ay * Math.min(1, k) - 4 * drop * drop), z: 11 * (1 - k) });
        dive(r, to, 1.1, t / 1);
      }, (t) => {
        if (t < 0.5) return;
        const b = r.snap.ball.pos, what = `${aspect.toFixed(2)} ball ${ax} dive ${to} at ${t.toFixed(2)}`, flying = b.z > -0.2;
        if (flying) wide = r.camera.fov; else expect(trouble(r, []), what).toBeNull();
        // His whole flight while the ball is in the air, and the ball from the line on, until the last frame.
        for (const q of [...(b.z < 0.3 ? [[b.x, b.y, b.z]] : []), ...(flying ? bodyOf(r) : [])] as const) {
          const p = r.ndc(q[0]!, q[1]!, q[2]!);
          expect(p.z < 1 && Math.abs(p.x) < 0.97 && Math.abs(p.y) < 0.95, `${what}: ${q.map((n) => n!.toFixed(1)).join()} at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}`).toBe(true);
        }
      });
      // With the keeper far away the picture had to be wide: now it is the net that fills it.
      if (Math.abs(ax - to) > 4) expect(r.camera.fov / wide, `${aspect.toFixed(2)} ball ${ax} dive ${to}`).toBeLessThan(0.9);
    }
  });

  it('ends with a ball that can be seen in the net, without a tube of the goal across it', () => {
    const onScreen = (r: Rig, p: readonly number[]): [number, number] => { const q = r.ndc(p[0]!, p[1]!, p[2]!); return [q.x * r.camera.aspect, q.y]; };
    for (const aspect of [21 / 9, 16 / 9, 4 / 3, 390 / 844]) for (const s of [-1, 1]) for (const [ax, ay] of [[3.3, 2.2], [3.3, 0.35], [2.9, 1.9], [2.4, 1.1], [2.4, 2.2]] as const) {
      const r = new Rig(aspect);
      r.bus.emit('kick:outcome', outcome({ at: { x: ax * s, y: ay } }));
      dive(r, -1.6 * s, 0.8, 1.4);
      r.director.shot('replayBehindNet');
      const ball = r.snap.ball.pos;
      // As in the simulation: the net gives, holds it up to 1.7 m behind the line and lets it slide down.
      r.run(1.2, (t) => { ball.x = ax * s; ball.y = ay * (1 - 0.6 * Math.max(0, t - 0.6)); ball.z = Math.max(-1.7, 0.6 - 3 * t); }, () => {
        if (ball.z > -1) return;
        const c = onScreen(r, [ball.x, ball.y, ball.z]), edge = onScreen(r, [ball.x, ball.y + 0.11, ball.z]);
        const radius = Math.abs(edge[1] - c[1]);
        expect(radius / Math.min(1.5, aspect), `size of the ball at ${aspect.toFixed(2)}`).toBeGreaterThan(0.035);
        const tubes = [
          [[3.72, 2.5, -0.95], [3.72, 0, -2.15]], [[3.72, 0, 0], [3.72, 2.5, 0]], [[-3.72, 2.5, -0.95], [-3.72, 0, -2.15]], [[-3.72, 0, 0], [-3.72, 2.5, 0]],
        ] as const;
        for (const [a, b] of tubes) for (let k = 0; k <= 40; k++) {
          const q = onScreen(r, [s * a[0], a[1] + ((b[1] - a[1]) * k) / 40, a[2] + ((b[2] - a[2]) * k) / 40]);
          // Only what stands between the lens and the ball.
          const { position } = r.camera, near = Math.hypot(s * a[0] - position.x, a[2] + ((b[2] - a[2]) * k) / 40 - position.z);
          if (near > Math.hypot(ball.x - position.x, ball.z - position.z)) continue;
          expect(Math.hypot(q[0] - c[0], q[1] - c[1]), `${ax * s}, ${ay} at ${aspect.toFixed(2)}, ball at ${ball.z.toFixed(2)}`).toBeGreaterThan(radius * 1.1);
        }
      });
    }
  });

  it('keeps the ball in the picture after a save: pushed wide, or in his gloves and not behind his head', () => {
    for (const [label, aspect] of Object.entries(ASPECTS)) for (const s of [-1, 1]) for (const touch of ['fingertip', 'catch'] as const) {
      const r = new Rig(aspect);
      r.settings.cameraShake = 0;
      const { ball, keeper } = r.snap;
      r.bus.emit('kick:outcome', outcome({ kind: 'save', scored: false, touch, at: { x: 2.6 * s, y: 1.1 } }));
      r.director.shot('replayKeeper');
      r.run(1.5, (t) => {
        const k = Math.min(1, 0.4 + 0.6 * t), out = Math.max(0, t - 1);
        dive(r, 2.6 * s, 1.1, t / 0.95);
        if (t < 1) Object.assign(ball.pos, { x: 2.6 * s * k, y: 0.13 + 1.1 * k, z: 11 * (1 - k) + 0.3 });
        else if (touch === 'catch') Object.assign(ball.pos, keeper.hands);
        // Past the post at 3 m/s.
        else Object.assign(ball.pos, { x: s * (2.6 + 3 * out), y: 1.2, z: 0.2 });
      }, (t) => {
        if (t < 1.05) return;
        const p = r.ndc(ball.pos.x, ball.pos.y, ball.pos.z), what = `${label} ${touch} ${s} at ${t.toFixed(2)}`;
        // Upright the keeper alone fills the width: there the ball may leave.
        if (aspect > 0.9 || touch === 'catch') expect(Math.abs(p.x) < 1 && Math.abs(p.y) < 1, `${what}: ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).toBe(true);
        // From the side of the post his head is behind the ball, not before it.
        if (touch === 'catch') expect((r.camera.position.x - keeper.hands.x) * s, what).toBeGreaterThan(0.3);
      });
    }
  });

  it('shows the whole keeper from take-off to the grass when he saves', () => {
    for (const aspect of Object.values(ASPECTS)) for (const [ax, ay] of [[-3, 2.1], [2.6, 0.4], [0.5, 1.6]] as const) {
      const r = new Rig(aspect);
      r.settings.cameraShake = 0;
      r.bus.emit('kick:outcome', outcome({ kind: 'save', scored: false, touch: 'fingertip', at: { x: ax, y: ay } }));
      r.director.shot('replayKeeper');
      r.run(2.1, (t) => {
        const k = Math.min(1, 0.4 + 0.6 * t);
        Object.assign(r.snap.ball.pos, t < 1 ? { x: ax * k, y: 0.13 + ay * k, z: 11 * (1 - k) + 0.3 } : { x: ax * (1 + (t - 1)), y: ay, z: 0.3 + 4 * (t - 1) });
        dive(r, ax, ay, t / 0.95);
      }, (t) => {
        for (const q of bodyOf(r)) {
          const p = r.ndc(...q);
          expect(p.z < 1 && Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.95, `${aspect.toFixed(2)} to ${ax} at ${t.toFixed(2)}: ${p.x.toFixed(2)}, ${p.y.toFixed(2)}`).toBe(true);
        }
        // The glove on the ball.
        if (t > 0.97 && t < 1.05) { const p = r.ndc(ax, ay, 0.3); expect(Math.abs(p.x) < 0.97 && Math.abs(p.y) < 0.95, `ball ${aspect.toFixed(2)} ${ax}`).toBe(true); }
      });
    }
  });

  it('returns to the performer when the replay ends', () => {
    const r = new Rig(16 / 9);
    r.stage('reaction');
    r.director.shot('goalReaction', { subject: r.subject });
    r.stage('replay');
    r.director.shot('replayBehindNet');
    r.run(0.2);
    expect(r.camera.position.z).toBeLessThan(0);
    r.stage('between');
    r.run(0.1);
    expect(r.camera.position.z).toBeGreaterThan(5);
  });
});

describe('ceremony and faces', () => {
  /** Top of the panel of the champions, NDC, per aspect. */
  const panel = (aspect: number): number => (aspect < 1 ? -0.56 : aspect > 2 ? -0.52 : -0.48);

  it('films the cup by the hands of the captain, whatever the height he holds it at and the timing of the lift', () => {
    for (const [label, aspect] of Object.entries(ASPECTS)) for (const lift of [0.9, 1.6, 2.4]) for (const hold of [0.88, 1.1]) {
      const r = new Rig(aspect);
      r.settings.cameraShake = 0;
      const captain: Vec3 = { x: 0, y: hold, z: 7.5 };
      r.stage('trophy');
      r.director.shot('trophy', { subject: captain, duration: 9 });
      let cuts = 0;
      const last = new Vector3();
      let widest = 0;
      r.run(9, (t) => { captain.y = hold + (2.05 - hold) * Math.min(1, Math.max(0, (t - lift) / 0.35)); }, (t) => {
        const what = `${label} lift ${lift} from ${hold} at ${t.toFixed(2)}`;
        expect(trouble(r, [captain]), what).toBeNull();
        if (t > 0 && r.camera.position.distanceTo(last) > 0.6) cuts++;
        last.copy(r.camera.position);
        widest = Math.max(widest, last.distanceTo(new Vector3(0, 1, 7.5)));
        // In front of him, never behind; the face and the tips of the cup in the free part of the picture.
        expect(last.z, what).toBeGreaterThan(7.8);
        // The blades end 0.55 m above his hands.
        for (const y of [captain.y < 1.5 ? captain.y + 0.5 : 1.65, captain.y + 0.55]) {
          const p = r.ndc(0, y, 7.55);
          expect(p.y, what).toBeLessThan(0.95);
          expect(p.y, what).toBeGreaterThan(panel(aspect));
          expect(Math.abs(p.x), what).toBeLessThan(0.6);
        }
      });
      expect(cuts, label).toBe(2);
      expect(widest).toBeGreaterThan(6.5);
      // The last picture belongs to the stand, but the champion is still somebody: with his cup, 45 % of the height.
      expect(r.ndc(0, captain.y + 0.55, 7.55).y - r.ndc(0, 0, 7.5).y, label).toBeGreaterThan(0.9);
    }
  });

  it('takes the cup from the side where its blades do not cross his face', () => {
    // Wind-up before the lift, measured on the built scene: his eyes, his mouth and the edges of both blades.
    const face = [[0, 1.46, 7.74], [-0.05, 1.45, 7.73], [0.05, 1.45, 7.73], [0, 1.35, 7.74]] as const;
    const blades = [[[-0.15, 1.03], [0.01, 1.51]], [[0.04, 1.03], [0.22, 1.6]]] as const;
    for (const [label, aspect] of Object.entries(ASPECTS)) {
      const r = new Rig(aspect);
      r.settings.cameraShake = 0;
      const captain: Vec3 = { x: 0, y: 0.88, z: 7.5 };
      r.stage('trophy');
      r.director.shot('trophy', { subject: captain, duration: 9 });
      r.run(1.35, (t) => { captain.y = t < 1.2 ? 0.88 : 1.085; });
      const flat = (x: number, y: number, z: number): [number, number] => { const q = r.ndc(x, y, z); return [q.x * aspect, q.y]; };
      // Half a blade, in the units of the picture, at the distance of the cup.
      const [ax, ay] = flat(0, 1, 7.93), [bx, by] = flat(0, 1.05, 7.93), half = Math.hypot(bx - ax, by - ay);
      for (const p of face) for (const [a, b] of blades) for (let k = 0; k <= 20; k++) {
        const [px, py] = flat(p[0], p[1], p[2]), [qx, qy] = flat(a[0] + ((b[0] - a[0]) * k) / 20, a[1] + ((b[1] - a[1]) * k) / 20, 7.93);
        expect(Math.hypot(px - qx, py - qy), label).toBeGreaterThan(half);
      }
    }
  });

  it('shows the face of the shooter first when it is told to, and only then', () => {
    for (const [label, aspect] of Object.entries(ASPECTS)) for (const foot of ['R', 'L'] as const) for (const rival of [false, true]) {
      const r = new Rig(aspect);
      r.settings.cameraShake = 0;
      r.snap.kicker.foot = foot;
      const f = foot === 'L' ? -1 : 1;
      const walk = (t: number): void => { const k = Math.min(1, t / 1.6); r.subject.x = -f * 1.55 * k; r.subject.y = 1.27; r.subject.z = 11.7 + 2.4 * k; };
      r.bus.emit('match:start', { humans: [rival ? 'away' : 'home'], stadium: 'caldera' } as never);
      r.bus.emit('match:kickSetup', { shooter: 'home' } as never);
      walk(0);
      r.director.shot('walkup', { subject: r.subject, side: f, duration: 0.8 });
      r.run(1.6, walk, (t) => {
        const what = `${label} ${foot} at ${t.toFixed(2)}`;
        expect(trouble(r, [r.subject]), what).toBeNull();
        if (t > 0.76) return;
        const eyes = r.ndc(r.subject.x, 1.66, r.subject.z - 0.12), chin = r.ndc(r.subject.x, 1.5, r.subject.z - 0.12);
        expect(r.camera.position.z, what).toBeLessThan(r.subject.z - 2);
        expect(eyes.y - chin.y, what).toBeGreaterThan(0.14);
        expect(eyes.y, what).toBeLessThan(0.7);
        expect(Math.abs(eyes.x), what).toBeLessThan(0.7);
      });
      if (!rival) expect(r.camera.position.z).toBeGreaterThan(16);
      r.director.shot('walkup', { subject: r.subject, side: f });
      r.run(0.1);
      if (!rival) expect(r.camera.position.z).toBeGreaterThan(16);
    }
  });
  it('pushes from number and crest to the eyes for as long as the face lasts, and comes round to where he looks', () => {
    for (const [label, aspect] of Object.entries(ASPECTS)) {
      const r = new Rig(aspect);
      r.settings.cameraShake = 0;
      const walk = (t: number): void => { const u = Math.min(1, t / 1.6), k = u * u * (3 - 2 * u); r.subject.x = -1.55 * k; r.subject.y = 1.27; r.subject.z = 11.7 + 2.4 * k; };
      walk(0);
      r.director.shot('walkup', { subject: r.subject, side: 1, duration: 1.76 });
      const size: number[] = [];
      /** Angle between the lens and the middle of the goal, seen from his eyes. */
      const off = (): number => { const { x, z } = r.camera.position; return Math.abs(Math.atan2(x - r.subject.x, r.subject.z - z) - Math.atan2(-r.subject.x, r.subject.z)); };
      let first = 0;
      r.run(1.6, walk, (t) => {
        size.push(r.ndc(r.subject.x, 1.85, r.subject.z).y - r.ndc(r.subject.x, 1.5, r.subject.z).y);
        if (t > 0) return;
        first = off();
        // The panel of the interface ends at -0.6; the crest and the number are between 1.12 and 1.36 m.
        expect(r.ndc(r.subject.x, 1.12, r.subject.z - 0.15).y, label).toBeGreaterThan(-0.6);
      });
      for (let n = 1; n < size.length; n++) expect(size[n], `${label} frame ${n}`).toBeGreaterThan(size[n - 1]! - 1e-3);
      expect(size.at(-1)! / size[0]!, label).toBeGreaterThan(1.5);
      expect(off(), label).toBeLessThan(first);
    }
  });
  it('turns round in every second ordinary walk-up, and is behind him again before it ends', () => {
    for (const [label, aspect] of Object.entries(ASPECTS)) for (const round of [1, 2, 3, 4]) {
      const r = new Rig(aspect);
      const walk = (t: number): void => { const k = Math.min(1, t / 1.6); r.subject.x = -1.55 * k; r.subject.y = 1.27; r.subject.z = 11.7 + 2.4 * k; };
      r.bus.emit('match:start', { humans: ['home'], stadium: 'caldera' } as never);
      r.bus.emit('match:kickSetup', { shooter: 'home', round } as never);
      walk(0);
      r.director.shot('walkup', { subject: r.subject, side: 1, duration: 0 });
      let front = 0;
      r.run(1.6, walk, () => { expect(trouble(r, [r.subject]), label).toBeNull(); if (r.camera.position.z < r.subject.z) front++; });
      expect(front / HZ, `${label} round ${round}`).toBeCloseTo(round % 2 ? 0 : 0.85, 1);
      expect(r.camera.position.z).toBeGreaterThan(16);
    }
  });

  it('has a picture of the face-off even if it is given no time', () => {
    const r = new Rig(16 / 9);
    r.director.shot('faceoff', { subject: r.subject, side: 1, duration: 0 });
    // The first picture of a clock that stands still.
    r.director.update({ dt: 0, realDt: 0, time: 0, snapshot: r.snap, camera: r.camera, pressure: 0 });
    expect([...r.camera.position.toArray(), r.camera.fov].every(Number.isFinite)).toBe(true);
  });

  it('puts each face over the name of his club, above the versus strip', () => {
    for (const side of [-1, 1] as const) {
      const r = new Rig(16 / 9);
      r.settings.cameraShake = 0;
      const at: Vec3 = { x: -1.55, y: 1.3, z: 14.1 };
      r.director.shot('faceoff', { subject: at, side, duration: 1.6 });
      const head = (x: number, z: number): Vector3 => r.ndc(x, 1.66, z);
      r.run(0.7);
      expect(head(at.x, at.z).x * side).toBeGreaterThan(0.25);
      expect(head(at.x, at.z).y).toBeGreaterThan(0);
      // The strip begins at -0.38: crest and face are above it.
      expect(r.ndc(at.x, 1.18, at.z - 0.15).y).toBeGreaterThan(-0.38);
      r.run(0.7);
      const k = r.snap.keeper.chest;
      expect(head(k.x, k.z + 0.25).x * side).toBeLessThan(-0.25);
      expect(r.ndc(k.x, 1, k.z + 0.4).y).toBeGreaterThan(-0.38);
    }
  });

  it('survives turning the phone in the frame a move begins', () => {
    for (const [from, to] of [[390 / 844, 844 / 390], [844 / 390, 390 / 844]] as const) for (const late of [0, 1]) {
      const r = new Rig(from);
      r.settings.cameraShake = 0;
      r.director.shot('walkup', { subject: r.subject });
      r.run(0.5);
      r.director.setAspect(to);
      r.run(late / HZ);
      r.director.shot('kickerView', { blend: 0.7 });
      r.run(1, undefined, (t) => {
        expect(r.camera.fov, `${from.toFixed(2)} at ${t.toFixed(2)}`).toBeGreaterThan(5);
        expect(r.camera.fov, `${from.toFixed(2)} at ${t.toFixed(2)}`).toBeLessThan(90);
      });
      const goal = [r.ndc(-3.78, 0, 0), r.ndc(3.78, 2.56, 0)];
      for (const p of goal) expect(Math.abs(p.x)).toBeLessThan(0.97);
    }
  });

  it('keeps the ceremony still between its cuts with reduced motion', () => {
    const r = new Rig(16 / 9);
    r.settings.reducedMotion = true;
    const captain: Vec3 = { x: 0, y: 2.05, z: 7.5 };
    r.stage('trophy');
    r.director.shot('trophy', { subject: captain, duration: 9 });
    let moved = 0, last = new Vector3();
    r.run(8, undefined, () => { if (r.camera.position.distanceTo(last) > 1e-4) moved++; last = r.camera.position.clone(); });
    expect(moved).toBe(3);
  });
});

// Every test above passes without this net: the shots are planned clear of everything. It is tried here on its own.
describe('last line of defence', () => {
  it('takes a lens out of the turf, the goal, the solids and the players', () => {
    const snap = createSnapshot();
    const scratch: Vec3 = { x: 0, y: 0, z: 0 };
    const body = { ...kickerBody(snap, scratch) }, { chest } = snap.keeper;
    let inside = 0;
    for (let x = -14; x <= 14; x += 0.7) for (let y = -0.4; y <= 3; y += 0.35) for (let z = -7.4; z <= 14.5; z += 0.45) {
      if (goalDepth(x, y, z, 0) > 0 || solidDepth(x, y, z, 0) > 0 || y < 0) inside++;
      const p: Vec3 = { x, y, z };
      keepClear(p, snap, scratch);
      const what = `${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`;
      expect(p.y, what).toBeGreaterThan(0.1);
      if (goalDepth(x, y, z, 0) > 0) expect(goalDepth(p.x, p.y, p.z, 0), `goal ${what}`).toBe(0);
      if (solidDepth(x, y, z, 0) > 0) expect(solidDepth(p.x, p.y, p.z, 0), `solid ${what}`).toBe(0);
      if (p.y < 2) for (const who of [body, chest]) expect(groundDistance(p, who.x, who.z, who.x, who.z), `player ${what}`).toBeGreaterThan(0.6);
    }
    expect(inside).toBeGreaterThan(500);
  });

  it('leaves a lens that is already clear where it was', () => {
    const p: Vec3 = { x: 2, y: 2.2, z: 18 };
    keepClear(p, createSnapshot(), { x: 0, y: 0, z: 0 });
    expect(p).toEqual({ x: 2, y: 2.2, z: 18 });
  });
});
