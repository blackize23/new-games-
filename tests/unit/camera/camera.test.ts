import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { sampleTrack } from '../../../src/animations/tracks';
import { createCameraDirector, suggestReplay, type CameraShot } from '../../../src/camera';
import { goalDepth, kickerBody, solidDepth } from '../../../src/camera/volumes';
import { EventBus } from '../../../src/core/EventBus';
import type { ClipName, KickOutcome, KickSnapshot, MatchStage, Settings, Vec3 } from '../../../src/core/contracts';
import { defaultSettings } from '../../../src/core/settings';
import type { CameraDirector, FrameContext, ShotName } from '../../../src/engine/viewContracts';
import { createSnapshot } from '../../../src/gameplay/snapshot';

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

  it('never sees the boards in front of the keeper view on a phone', () => {
    const r = new Rig(390 / 844);
    r.director.shot('keeperView');
    r.run(0.1);
    // Top edge of the LED boards behind the goal.
    for (const x of [-3, 0, 3]) expect(r.ndc(x, 1.05, -7).y).toBeLessThan(-1.02);
  });
});

describe('lens and solid things', () => {
  const REST: CameraShot[] = ['menuOrbit', 'splash', 'stadiumIntro', 'faceoff', 'walkup', 'kickerView', 'keeperView', 'versusView', 'training', 'portrait', 'portraitHead', 'portraitFeet', 'trophy'];
  for (const [label, aspect] of Object.entries(ASPECTS)) {
    it(`${label}: menus, presentation and gameplay stay in free air`, () => {
      for (const name of REST) for (const foot of ['R', 'L'] as const) for (const rival of [false, true]) {
        const r = new Rig(aspect);
        r.snap.kicker.foot = foot;
        const f = foot === 'L' ? -1 : 1;
        const hero = name.startsWith('portrait') ? { x: -0.9, y: 0, z: 13.4 } : name === 'trophy' ? { x: 0, y: 0, z: 7.5 } : r.subject;
        if (rival) {
          r.bus.emit('match:start', { humans: ['away'] } as never);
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
      const names: ShotName[] = ['replayBehindNet', 'replaySide', 'replayLow', 'replayKeeper', 'ballFollow', 'kickerView', 'keeperView'];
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

  it('leaves the posts outside the picture once the plane has landed next to them', () => {
    // Every direction the reaction director can draw, in steps of three degrees.
    const turns = Array.from({ length: 8 }, (_, n) => 0.25 + 0.05 * n).flatMap((a) => [-a, a]);
    let looked = 0;
    for (const aspect of [16 / 9, 4 / 3, 390 / 844]) for (const turn of turns) {
      const r = new Rig(aspect);
      r.settings.cameraShake = 0;
      r.snap.phase = 'settled';
      r.snap.ball.pos.x = 2.6; r.snap.ball.pos.z = -1.4;
      r.snap.keeper.chest.x = -1.8;
      closing(r, 'celebrate_plane', turn);
      r.run(4, (t) => celebration('celebrate_plane', turn, 2.2 + t, r.subject), (t) => {
        if (t < 2) return;
        const near = r.camera.position.distanceTo(new Vector3(r.subject.x, r.subject.y, r.subject.z));
        for (const x of [-3.72, 3.72]) {
          if (r.camera.position.distanceTo(new Vector3(x, 1.2, 0)) > near) continue;
          looked++;
          const post = r.ndc(x, 1.2, 0);
          expect(post.z > 1 || Math.abs(post.x) > 1, `turn ${turn} aspect ${aspect.toFixed(2)} post at ${post.x.toFixed(2)}`).toBe(true);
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
      r.snap.keeper.chest.x = shot === 'replayKeeper' ? ax * 0.72 : -Math.sign(ax) * 1.6;
      const at = (k: number): void => { Object.assign(r.snap.ball.pos, { x: ax * k, y: 0.13 + ay * k, z: 11 * (1 - k) }); };
      at(0.45);
      r.director.shot(shot);
      // Slow motion: the last half of the flight takes more than a second, then the net holds the ball.
      r.run(2, (t) => at(Math.min(1.13, 0.45 + 0.45 * t)), (t) => {
        // It passes beside the lens of the keeper camera on its way: there it counts from the line on.
        if (t < 0.7 || (shot === 'replayKeeper' && r.snap.ball.pos.z > 0.9)) return;
        const p = r.ndc(r.snap.ball.pos.x, r.snap.ball.pos.y, r.snap.ball.pos.z);
        expect(p.z < 1 && Math.abs(p.x) < 0.93 && Math.abs(p.y) < 0.9, `${shot} ${aspect.toFixed(2)} ${ax} at ${t.toFixed(2)}: ${p.x.toFixed(2)}, ${p.y.toFixed(2)}`).toBe(true);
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
    expect(r.camera.position.z).toBeLessThan(-3);
    r.stage('between');
    r.run(0.1);
    expect(r.camera.position.z).toBeGreaterThan(5);
  });
});
