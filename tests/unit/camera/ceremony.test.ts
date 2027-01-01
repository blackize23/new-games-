import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createCameraDirector } from '../../../src/camera';
import { goalDepth, solidDepth } from '../../../src/camera/volumes';
import { HUG, PLINTH } from '../../../src/ceremony/marks';
import { beat, SCENES, SONG, span, type CeremonyScene } from '../../../src/ceremony/score';
import type { Settings, Vec3 } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import { defaultSettings } from '../../../src/core/settings';
import type { CameraDirector, FrameContext } from '../../../src/engine/viewContracts';

const ASPECTS = { '20:9': 20 / 9, '16:9': 16 / 9, '9:16': 9 / 16, '390x844': 390 / 844 };
const HZ = 60;
type Picture = Exclude<CeremonyScene, 'impact'>;
const PICTURES = SCENES.slice(1).map((s) => s.name as Picture);

/** The camera, a song and the people of the ceremony as far as a lens is concerned. */
class Set {
  readonly bus = new EventBus();
  readonly camera = new PerspectiveCamera(40, 16 / 9, 0.08, 260);
  readonly settings: Settings = { ...defaultSettings('es', false), cameraShake: 0 };
  readonly director: CameraDirector;
  readonly subject: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly frame: FrameContext = { dt: 1 / HZ, realDt: 1 / HZ, time: 0, snapshot: null, camera: this.camera, pressure: 0 };
  constructor(aspect: number) {
    this.director = createCameraDirector(this.camera, this.bus, () => this.settings);
    this.director.setAspect(aspect);
  }
  /** Film a picture from its first second (or from `from`) to its last; `each` is told the second of the song. */
  film(scene: Picture, move: (t: number, out: Vec3) => void, each: (t: number) => void, from = span(scene).at, end = span(scene).end): void {
    move(from, this.subject);
    this.director.shot(`ceremony:${scene}`, { subject: this.subject });
    for (let t = from; t < end; t += 1 / HZ) this.step(t, () => { move(t, this.subject); }, () => { each(t); });
  }
  step(t: number, before: () => void, after: () => void): void { before(); this.frame.ceremony = t; this.director.update(this.frame); after(); }
  ndc(x: number, y: number, z: number): Vector3 { return new Vector3(x, y, z).project(this.camera); }
}

/** Where the subject of each picture is, for both ways of winning: whoever scored comes from the spot, a keeper from his goal. */
function path(scene: Picture, keeper: boolean): (t: number, out: Vec3) => void {
  return (t, out) => {
    const put = (x: number, y: number, z: number): void => { out.x = x; out.y = y; out.z = z; };
    if (scene === 'hero' || scene === 'stand' || scene === 'roar') {
      const k = Math.min(1, (t - span('hero').at) / 3.2), x = keeper ? -2.4 : 0.3, z = keeper ? 1.6 : 10.3;
      put(x + (HUG.x - x) * k, 1.1, z + (HUG.z - z) * k);
    } else if (scene === 'mates' || scene === 'hug' || scene === 'flags') put(HUG.x, 1.1, HUG.z);
    else if (scene === 'walk') { const k = Math.min(1, (t - span('walk').at) / 1.5); put(0, 1.2, PLINTH.z - 0.7 - 3 * (1 - k)); }
    else if (scene === 'grip' || scene === 'cup') put(0, 1.2, PLINTH.z);
    else if (scene === 'lift') put(0, t < SONG.drop ? 1.1 : 2.05, PLINTH.z);
    else put(0, 1.1, PLINTH.z);
  };
}

describe('the ceremony through the lens', () => {
  for (const [label, aspect] of Object.entries(ASPECTS)) {
    it(`${label}: never enters the goal, the ground, the grass or the people it films`, () => {
      for (const scene of PICTURES) for (const keeper of [false, true]) for (const calm of [false, true]) {
        const s = new Set(aspect);
        s.settings.reducedMotion = calm;
        s.film(scene, path(scene, keeper), (t) => {
          const { x, y, z } = s.camera.position, what = `${scene} at ${t.toFixed(2)}: (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`;
          expect([x, y, z, s.camera.fov].every(Number.isFinite), what).toBe(true);
          expect(y, what).toBeGreaterThan(0.25);
          expect(goalDepth(x, y, z, 0.1), what).toBe(0);
          expect(solidDepth(x, y, z, 0.1), what).toBe(0);
          if (scene !== 'flags' && scene !== 'mates') expect(Math.hypot(x - s.subject.x, z - s.subject.z), what).toBeGreaterThan(scene === 'grip' ? 1 : 1.5);
        });
      }
    });

    it(`${label}: moves without a jerk, and cuts inside a picture only on the music`, () => {
      for (const scene of PICTURES) {
        const s = new Set(aspect), last = new Vector3();
        const cuts: number[] = [];
        s.film(scene, path(scene, false), (t) => {
          if (t > span(scene).at && s.camera.position.distanceTo(last) > 0.35) cuts.push(t);
          last.copy(s.camera.position);
        });
        const wanted = scene === 'hug' ? [SONG.lead] : scene === 'team' ? [beat(28)] : scene === 'ground' ? [beat(20)] : [];
        expect(cuts.length, scene).toBe(wanted.length);
        for (let n = 0; n < cuts.length; n++) expect(Math.abs(cuts[n]! - wanted[n]!), scene).toBeLessThan(0.04);
      }
    });

    it(`${label}: shows the cup whole on the drop, with sky over it`, () => {
      const s = new Set(aspect);
      s.film('lift', path('lift', false), (t) => {
        if (t < SONG.drop + 0.35) return;
        // From the base in his hands to the tips.
        for (const y of [s.subject.y - 0.1, s.subject.y + 0.62]) for (const x of [-0.25, 0.25]) {
          const p = s.ndc(x, y, PLINTH.z);
          expect(Math.abs(p.x), `${t}`).toBeLessThan(0.7);
          expect(p.y, `${t}`).toBeLessThan(0.72);
          expect(p.y, `${t}`).toBeGreaterThan(-0.3);
        }
        expect(s.ndc(0, 1.6, PLINTH.z).y).toBeGreaterThan(-0.7);
      });
    });

    it(`${label}: keeps the champions over the word and the name of the club`, () => {
      for (const scene of ['champions', 'club'] as const) {
        const s = new Set(aspect);
        s.film(scene, path(scene, false), (t) => {
          const feet = s.ndc(0, 0, PLINTH.z), tips = s.ndc(0, 2.75, PLINTH.z);
          expect(feet.y, `${scene} ${t}`).toBeGreaterThan(-0.4);
          expect(tips.y, `${scene} ${t}`).toBeLessThan(0.9);
          for (const x of [-1.8, 1.8]) expect(Math.abs(s.ndc(x, 1.6, PLINTH.z).x), `${scene} ${t}`).toBeLessThan(0.97);
        });
      }
    });

    it(`${label}: makes room for the numbers under any picture, little by little, and gives it back`, () => {
      const s = new Set(aspect), tall = aspect < 1;
      const inside = (what: string): void => {
        for (const y of [s.subject.y - 0.1, s.subject.y + 0.6]) {
          const p = s.ndc(s.subject.x, y, s.subject.z);
          if (tall) { expect(p.y, what).toBeGreaterThan(0.04); expect(p.y, what).toBeLessThan(0.97); expect(Math.abs(p.x), what).toBeLessThan(0.6); }
          else { expect(p.x, what).toBeGreaterThan(0.1); expect(p.x, what).toBeLessThan(0.9); expect(Math.abs(p.y), what).toBeLessThan(0.9); }
        }
      };
      let before = -1;
      // As long as anybody reads.
      s.film('cup', path('cup', false), (t) => {
        const p = s.ndc(0, 1.5, PLINTH.z), now = tall ? p.y : p.x;
        if (t > SONG.last) expect(Math.abs(now - before)).toBeLessThan(0.05);
        before = now;
        if (t > SONG.last + 1) inside(`cup ${t}`);
      }, SONG.last, SONG.last + 90);
      const early = new Set(aspect);
      early.film('orbit', path('orbit', false), (t) => { if (t > 26 && t < 26 + 1 / HZ) { expect(early.camera.view).toBeNull(); early.bus.emit('match:end', {} as never); } });
      const p = early.ndc(0, 1.2, PLINTH.z);
      if (tall) expect(p.y).toBeGreaterThan(0.05); else expect(p.x).toBeGreaterThan(0.3);
      early.director.shot('menuOrbit');
      early.step(0, () => undefined, () => undefined);
      expect(early.camera.view).toBeNull();
    });
  }

  it('goes round the team: two hundred degrees, and the stand of the winners behind them on the way', () => {
    const s = new Set(16 / 9);
    let turned = 0, last: number | null = null, front = false;
    s.film('orbit', path('orbit', false), () => {
      const a = Math.atan2(s.camera.position.x, s.camera.position.z - PLINTH.z);
      if (last !== null) turned += a - last;
      last = a;
      if (Math.abs(a) < 0.1) front = true;
    });
    expect((Math.abs(turned) * 180) / Math.PI).toBeGreaterThan(200);
    expect(front).toBe(true);
  });

  it('holds still inside every picture for whoever wants no movement', () => {
    for (const scene of PICTURES) {
      const s = new Set(16 / 9), last = new Vector3();
      s.settings.reducedMotion = true;
      const at = { ...PLINTH, y: 1.2 };
      let moved = 0;
      s.film(scene, (_, out) => { Object.assign(out, at); }, () => { if (s.camera.position.distanceTo(last) > 1e-4) moved++; last.copy(s.camera.position); });
      expect(moved, scene).toBe(scene === 'hug' || scene === 'team' || scene === 'ground' ? 2 : 1);
    }
  });

  it('comes into the middle of a picture where the song is', () => {
    const whole = new Set(16 / 9), late = new Set(16 / 9);
    whole.film('orbit', path('orbit', false), () => undefined);
    late.film('orbit', path('orbit', false), () => undefined, 27);
    expect(late.camera.position.distanceTo(whole.camera.position)).toBeLessThan(0.1);
  });
});
