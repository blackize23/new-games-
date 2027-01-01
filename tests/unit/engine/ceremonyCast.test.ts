import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Vector3, type Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { PLINTH } from '../../../src/ceremony/marks';
import { beat, SCENES, SONG, span } from '../../../src/ceremony/score';
import { FootballerActor } from '../../../src/characters/actor';
import { CharacterAssets } from '../../../src/characters/assets';
import type { ClipName, KickSetup, MatchSetup, QualityTier } from '../../../src/core/contracts';
import { Actors } from '../../../src/engine/Actors';
import { CAST_SIZE } from '../../../src/engine/CeremonyCast';
import { QUALITY } from '../../../src/engine/quality';
import type { CharacterActor, CharacterFactory, FrameContext } from '../../../src/engine/viewContracts';
import { createSnapshot } from '../../../src/gameplay/snapshot';
import { getTeam } from '../../../src/tournaments';
import { MARKERS } from '../animations/helpers';

// The real skeleton, the real clips and the real arm IK; only the skin needs a browser.
vi.mock('../../../src/characters/look', async () => {
  const { Group } = await import('three');
  const nothing = (): undefined => undefined;
  return { CharacterBody: class { constructor() { return new Proxy({ group: new Group() }, { get: (t, k) => (k in t ? t[k as 'group'] : nothing) }); } } };
});

const made: CharacterActor[] = [];
/** Who wears the shirt of each actor. */
const worn = new WeakMap<CharacterActor, string>();
let factory: CharacterFactory;
const load = (name: string): Promise<GLTF> => {
  const f = readFileSync(new URL(`../../../public/models/${name}`, import.meta.url));
  return new GLTFLoader().parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.length) as ArrayBuffer, '');
};
beforeAll(async () => {
  const [body, clips] = await Promise.all([load('footballer.glb'), load('clips.glb')]);
  const markers = MARKERS as CharacterFactory['markers'];
  const assets = new CharacterAssets(body.scene, clips.animations, markers);
  factory = { markers, create: (look, quality) => {
    const a = new FootballerActor(assets, look, quality, () => undefined), dress = a.setLook.bind(a);
    worn.set(a, look.name);
    a.setLook = (l) => { worn.set(a, l.name); dress(l); };
    made.push(a);
    return a;
  }, dispose: () => undefined };
});

const DT = 1 / 60;
const final = (more: Partial<MatchSetup> = {}): MatchSetup => ({
  mode: 'tournament', home: getTeam('marea'), away: getTeam('trueno'), humans: ['home'], difficulty: 'pro', stadium: 'caldera', firstShooter: 'home', seed: 1, stakes: 1, ...more,
});

/** A won final, ready to draw any second of its song. */
class Party {
  readonly actors: Actors;
  private readonly snapshot = createSnapshot();
  constructor(scored = true, round = 3, tier: QualityTier = 'high', celebration: ClipName | null = null) {
    made.length = 0;
    this.actors = new Actors(factory, QUALITY[tier]);
    this.actors.setMatch(final(celebration ? { captain: { celebration, ball: '', title: '' } } : {}));
    for (let r = 1; r <= round; r++) this.actors.setKick({ index: r * 2, round: r, shooter: scored ? 'home' : 'away' } as KickSetup);
    this.snapshot.outcome = { scored } as NonNullable<typeof this.snapshot.outcome>;
    this.actors.setState({ stage: 'trophy', stageTime: 0, stageDuration: 40, snapshot: this.snapshot, keeperVisible: true });
  }
  draw(song: number): this {
    this.actors.update({ dt: DT, realDt: DT, time: song, snapshot: this.snapshot, pressure: 0, camera: new PerspectiveCamera(), ceremony: song } as unknown as FrameContext);
    return this;
  }
  get men(): CharacterActor[] { return made.filter((a) => a.object.visible && a.object.position.y > -10); }
  points(name: 'chest' | 'head' | 'handMid'): Vector3[] { return this.men.map((m) => m.getPoint(name, new Vector3())); }
  /** Every bone of everybody, to compare two pictures. */
  get picture(): number[] {
    const out: number[] = [], p = new Vector3();
    for (const m of this.men) m.object.traverse((o: Object3D) => { o.getWorldPosition(p); out.push(p.x, p.y, p.z); });
    return out;
  }
}
/** Seconds of the song worth a look, far beyond its end included. */
const EVERY = Array.from({ length: 300 }, (_, i) => 2.5 + i * 0.25);
/** The run and the crash, frame by frame: there they pass close to each other. */
const CRASH = Array.from({ length: 240 }, (_, i) => 9.55 + i / 60);
const CASES: [string, boolean, number, QualityTier][] = [['a team-mate scores', true, 3, 'high'], ['the captain scores', true, 1, 'high'], ['the keeper saves', false, 2, 'high'], ['medium', true, 5, 'medium'], ['low', false, 3, 'low']];

describe('the lift of the cup', () => {
  it.each(CASES)('reaches the top with the drop: %s', (_n, scored, round, tier) => {
    const party = new Party(scored, round, tier);
    let top = 0, at = 0;
    for (let t = SONG.void; t < span('orbit').at; t += DT / 2) { const { y } = party.draw(t).actors.cup.position; if (y > top + 1e-4) { top = y; at = t; } }
    expect(Math.abs(at - SONG.drop)).toBeLessThanOrEqual(DT);
    expect(top).toBeGreaterThan(2);
    // It was low in the silence, and it goes up in a fifth of a second.
    expect(party.draw(SONG.drop - 0.2).actors.cup.position.y).toBeLessThan(1.1);
  });

  it('throws the arms of all the others up at that instant', () => {
    const party = new Party();
    party.draw(SONG.drop - 0.15);
    const before = party.points('handMid').map((p) => p.y);
    party.draw(SONG.drop + 0.05);
    party.points('handMid').forEach((p, i) => { expect(p.y).toBeGreaterThan(1.95); expect(p.y - before[i]!).toBeGreaterThan(0.5); });
  });
});

describe('the cup', () => {
  it('is nowhere, then on its plinth, then in both hands, then on its plinth for good', () => {
    const party = new Party();
    const where = (t: number): string => party.draw(t).actors.cup.where;
    expect([5, 18.7, 19, 20.9, 21.5, 23, 40, 44.5, 44.7, 52, 200].map(where)).toEqual(['away', 'away', 'plinth', 'plinth', 'hands', 'hands', 'hands', 'hands', 'plinth', 'plinth', 'plinth']);
  });

  it('leaves the plinth without a jump, whatever the size of the captain', () => {
    const party = new Party();
    const last = party.draw(20.6).actors.cup.position.clone();
    for (let t = 20.6; t < SONG.void - DT; t += DT) {
      const { position, turn } = party.draw(t).actors.cup;
      expect(position.distanceTo(last), `at ${t.toFixed(2)}`).toBeLessThan(0.05);
      expect(Math.abs(turn.w)).toBeGreaterThan(0.99);
      last.copy(position);
    }
  });
});

describe('the team', () => {
  it.each(CASES)('never puts two bodies in one place: %s', (_n, scored, round, tier) => {
    const party = new Party(scored, round, tier);
    for (const t of [...EVERY, ...CRASH]) {
      const chests = party.draw(t).points('chest');
      for (let i = 0; i < chests.length; i++) for (let j = 0; j < i; j++) expect(chests[i]!.distanceTo(chests[j]!), `${i} and ${j} at ${t}`).toBeGreaterThan(0.3);
    }
  });

  it.each(CASES)('is complete from the run to the end: %s', (_n, scored, round, tier) => {
    const party = new Party(scored, round, tier);
    expect(party.draw(8).men).toHaveLength(1);
    for (const t of EVERY) if (t >= span('mates').at) expect(party.draw(t).men).toHaveLength(CAST_SIZE[tier]);
  });

  it('draws any second by itself', () => {
    const party = new Party();
    const many = [...SCENES.slice(1).map((s) => s.at + 0.4), 21.3, 50, 52.1, 61, 75, 300];
    const inOrder = many.map((t) => party.draw(t).picture);
    for (let i = many.length - 1; i >= 0; i--) {
      made.length = 0;
      const alone = new Party().draw(many[i]!).picture, first = inOrder[i]!;
      expect(alone.length).toBe(first.length);
      expect(Math.max(...alone.map((v, k) => Math.abs(v - first[k]!))), `at ${many[i]}`).toBeLessThan(1e-4);
    }
  });

  it('moves without jumps inside each picture, and for ever after the last one', () => {
    const party = new Party();
    // The scene `team` has a cut of its own, half way.
    const cuts = [...SCENES.map((s) => s.at), beat(28)];
    let last = party.draw(2.5).picture;
    for (let t = 2.5 + DT; t < 92; t += DT) {
      const now = party.draw(t).picture;
      // 0.3 m in a frame is a fist at 18 m/s.
      if (now.length === last.length && !cuts.some((c) => c > t - DT - 1e-6 && c <= t + 1e-6)) {
        let far = 0;
        for (let i = 0; i < now.length; i++) far = Math.max(far, Math.abs(now[i]! - last[i]!));
        expect(far, `at ${t.toFixed(3)}`).toBeLessThan(0.3);
      }
      last = now;
    }
  }, 30_000);

  it('keeps the toe where it lands, running and when they wait for him', () => {
    const party = new Party();
    const toes = (t: number): Vector3[] => party.draw(t).men.flatMap((m) => ['toes_L', 'toes_R'].map((n) => m.object.getObjectByName(n)!.getWorldPosition(new Vector3())));
    const start = span('mates').at + 0.05, slides: number[] = [];
    const last = toes(start), held: (Vector3 | null)[] = last.map(() => null);
    for (let t = start + DT; t < SONG.push - 0.35; t += DT) toes(t).forEach((p, i) => {
      // Planted from the second picture on the grass: in the first one it is still coming down.
      if (p.y >= 0.035 || last[i]!.y >= 0.035) held[i] = null;
      else if (!held[i]) held[i] = p;
      else slides.push(Math.hypot(p.x - held[i]!.x, p.z - held[i]!.z));
      last[i] = p;
    });
    slides.sort((a, b) => a - b);
    expect(slides.length).toBeGreaterThan(100);
    expect(slides[slides.length >> 1]).toBeLessThan(0.01);
    expect(slides.at(-1)).toBeLessThan(0.05);
  });

  it('lands on the beat', () => {
    const party = new Party();
    for (const n of [5, 9, 20, 36]) {
      const height = (t: number): number => Math.min(...party.draw(t).points('chest').map((p) => p.y));
      expect(height(beat(n) + 0.06)).toBeLessThan(height(beat(n) - 0.2) - 0.05);
    }
  });

  it('follows the captain and the cup with the same objects all the time', () => {
    const { actors } = new Party().draw(23);
    const cup = actors.ceremonyPoint('cup'), captain = actors.ceremonyPoint('captain');
    expect(cup.y).toBeGreaterThan(1.9);
    expect(captain.x).toBeCloseTo(PLINTH.x, 0);
    expect(actors.ceremonyPoint('cup')).toBe(cup);
  });
});

describe('the shirts', () => {
  const dressed = (setup: MatchSetup, tier: QualityTier = 'high'): number => { made.length = 0; new Actors(factory, QUALITY[tier]).setMatch(setup); return made.length; };

  it('are two kickers and two keepers in every match that is not the final of a cup with a person in it', () => {
    expect(dressed(final({ stakes: 0.8 }))).toBe(4);
    expect(dressed(final({ mode: 'quick' }))).toBe(4);
    expect(dressed(final({ humans: [] }))).toBe(4);
  });

  it('are ready before the final begins, and nobody changes for the ceremony', () => {
    expect(dressed(final())).toBe(4 + 4);
    expect(dressed(final(), 'low')).toBe(4 + 2);
    for (const tier of ['low', 'medium', 'high'] as const) for (let round = 1; round < 12; round++) {
      const party = new Party(true, round, tier), changes = made.map((a) => vi.spyOn(a, 'setLook')), count = made.length;
      party.draw(3).draw(23);
      expect(made).toHaveLength(count);
      for (const c of changes) expect(c).not.toHaveBeenCalled();
      // The one who scored is the one who celebrates.
      const { kickers } = final().home.players;
      expect(worn.get(party.draw(3).men[0]!)).toBe(kickers[(round - 1) % kickers.length]!.name);
    }
  });
});
