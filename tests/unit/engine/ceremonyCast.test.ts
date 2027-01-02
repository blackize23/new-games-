import { readFileSync } from 'node:fs';
import { type Bone, Matrix4, PerspectiveCamera, Vector3, type Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { PLINTH } from '../../../src/ceremony/marks';
import { beat, SCENES, SONG, span } from '../../../src/ceremony/score';
import { FootballerActor } from '../../../src/characters/actor';
import { CharacterAssets, type PartName } from '../../../src/characters/assets';
import type { CharacterLook, ClipName, KickSetup, MatchSetup, QualityTier } from '../../../src/core/contracts';
import { Actors } from '../../../src/engine/Actors';
import { CAST_SIZE } from '../../../src/engine/CeremonyCast';
import { cupGeometry } from '../../../src/engine/trophyShape';
import { QUALITY } from '../../../src/engine/quality';
import type { CharacterActor, CharacterFactory, FrameContext } from '../../../src/engine/viewContracts';
import { createSnapshot } from '../../../src/gameplay/snapshot';
import { CAPTAIN_OPTIONS, getTeam, TEAMS } from '../../../src/tournaments';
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
let factory: CharacterFactory, assets: CharacterAssets;
const load = (name: string): Promise<GLTF> => {
  const f = readFileSync(new URL(`../../../public/models/${name}`, import.meta.url));
  return new GLTFLoader().parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.length) as ArrayBuffer, '');
};
beforeAll(async () => {
  const [body, clips] = await Promise.all([load('footballer.glb'), load('clips.glb')]);
  const markers = MARKERS as CharacterFactory['markers'];
  assets = new CharacterAssets(body.scene, clips.animations, markers);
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
  constructor(scored = true, round = 3, tier: QualityTier = 'high', celebration: ClipName | null = null, captain: CharacterLook | null = null) {
    made.length = 0;
    this.actors = new Actors(factory, QUALITY[tier]);
    const home = getTeam('marea');
    this.actors.setMatch(final({
      ...(celebration ? { captain: { celebration, ball: '', title: '' } } : {}),
      ...(captain ? { home: { ...home, players: { ...home.players, kickers: [captain, ...home.players.kickers.slice(1)] } } } : {}),
    }));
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
    for (const m of this.men) m.object.traverse((o: Object3D) => { if (!(o as Bone).isBone) return; o.getWorldPosition(p); out.push(p.x, p.y, p.z); });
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
    // It waits low in the silence, and everybody sees it go: slowly at first, and faster and faster.
    const y = (before: number): number => party.draw(SONG.drop - before).actors.cup.position.y;
    expect(y(0.36)).toBeLessThan(1);
    expect(y(0.2)).toBeGreaterThan(1.1);
    expect(y(0.2)).toBeLessThan(1.4);
    expect(y(0.1)).toBeGreaterThan(1.5);
    // And it bounces once he has it there.
    expect(y(-0.13)).toBeLessThan(top - 0.06);
    expect(y(-0.29)).toBeGreaterThan(y(-0.13) + 0.04);
  });

  it('throws the arms of all the others up at that instant', () => {
    const party = new Party();
    party.draw(SONG.drop - 0.15);
    const before = party.points('handMid').map((p) => p.y);
    party.draw(SONG.drop + 0.05);
    party.points('handMid').forEach((p, i) => { expect(p.y).toBeGreaterThan(1.95); expect(p.y - before[i]!).toBeGreaterThan(0.5); });
  });
});

/** Captains of all the clubs, and every hair that the captain of the player may wear, with and without a headband. */
const captains = (): CharacterLook[] => [
  ...TEAMS.map((t) => t.players.kickers[0]!),
  ...CAPTAIN_OPTIONS.hair.flatMap((hair) => [[], ['headband']].map((accessories) => ({ ...getTeam('marea').players.kickers[0]!, hair, accessories: accessories as CharacterLook['accessories'], height: hair.length % 2 ? 0.95 : 1.05 }))),
];
/** Corners of the head, hair and band of somebody, in the space of his head bone. */
function headOf(look: CharacterLook): Vector3[] {
  const parts: PartName[][] = [['skin_head']];
  const band = look.accessories.includes('headband');
  if (look.hair !== 'bald') parts.push([`hair_${look.hair}`]);
  if (band) parts.push(['acc_headband']);
  const bone = assets.boneNames.indexOf('head'), out: Vector3[] = [];
  for (const part of parts) {
    const g = assets.geometry(part, look.build, look.face, false, band), p = g.getAttribute('position'), at = g.getAttribute('skinIndex'), w = g.getAttribute('skinWeight');
    for (let i = 0; i < p.count; i++) for (let k = 0; k < 4; k++) if (at.getComponent(i, k) === bone && w.getComponent(i, k) > 0.6) out.push(new Vector3().fromBufferAttribute(p, i).applyMatrix4(assets.boneInverses[bone]!));
  }
  return out;
}
/** Free room around the cup: metres to its gold, looked up in cells of 1 cm; `far` beyond that. */
function roomAround(far: number): (p: Vector3) => number {
  const cells = new Map<number, number>(), p = cupGeometry().getAttribute('position'), v = new Vector3(), n = Math.ceil(far * 100), seen = new Set<number>();
  const key = (x: number, y: number, z: number): number => (x + 200) * 1e6 + (y + 200) * 1e3 + z + 200;
  // Triangles are cut until no side is longer than 2 cm: no part of the gold is further than 12 mm from a point.
  const points: Vector3[] = [];
  const cut = (a: Vector3, b: Vector3, c: Vector3): void => {
    const sides = [a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)], long = Math.max(...sides);
    if (long <= 0.02) { points.push(a, b, c); return; }
    const [p0, p1, p2] = sides[0] === long ? [a, b, c] : sides[1] === long ? [b, c, a] : [c, a, b], half = p0!.clone().add(p1!).multiplyScalar(0.5);
    cut(p0!, half, p2!);
    cut(half, p1!, p2!);
  };
  for (let i = 0; i < p.count; i += 3) cut(...([0, 1, 2].map((k) => new Vector3().fromBufferAttribute(p, i + k)) as [Vector3, Vector3, Vector3]));
  for (const q of points) {
    const [x, y, z] = [Math.round(q.x * 100), Math.round(q.y * 100), Math.round(q.z * 100)], at = key(x, y, z);
    if (seen.has(at)) continue;
    seen.add(at);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (let k = -n; k <= n; k++) { const d = Math.hypot(i, j, k) / 100, c = key(x + i, y + j, z + k); if (d <= far && d < (cells.get(c) ?? far)) cells.set(c, d); }
  }
  return (w) => { v.copy(w).multiplyScalar(100).round(); return cells.get(key(v.x, v.y, v.z)) ?? far; };
}

describe('the head of the captain', () => {
  it('never touches the cup, whatever his hair', () => {
    const room = roomAround(0.06), world = new Matrix4(), cup = new Matrix4(), one = new Vector3(), p = new Vector3(), bad: string[] = [];
    for (const look of captains()) {
      const party = new Party(true, 3, 'low', null, look), head = headOf(look);
      let near = 1, when = 0;
      for (let t = span('grip').at - 0.2; t < SONG.last; t += t < 24.4 ? 1 / 30 : 0.11) {
        const { position, turn, taken, where } = party.draw(t).actors.cup, size = where === 'hands' ? 1.25 - 0.15 * taken : 1.25;
        const captain = made.find((m) => worn.get(m) === look.name)!;
        cup.compose(p.set(0, -0.14 * size, 0).applyQuaternion(turn).add(position).clone(), turn, one.setScalar(size)).invert();
        world.multiplyMatrices(cup, captain.object.getObjectByName('head')!.matrixWorld);
        for (let i = 0; i < head.length; i++) { const d = room(p.copy(head[i]!).applyMatrix4(world)); if (d < near) { near = d; when = t; } }
      }
      if (near < 0.03) bad.push(`${look.name} ${look.hair}${look.accessories.includes('headband') ? '+band' : ''} ${near.toFixed(2)} at ${when.toFixed(2)}`);
    }
    expect(bad).toEqual([]);
  }, 60_000);
});

describe('the hands', () => {
  it('never hide the face of their owner from a lens in front of him', () => {
    const party = new Party(), bad = new Map<string, string>(), h = new Vector3(), q = new Vector3(), e = new Vector3(), w = new Vector3();
    for (let t = SONG.void; t < 90; t += 0.07) {
      if (t > SONG.close + 20 && t < 60) continue;
      for (const m of party.draw(t).men) {
        m.object.getObjectByName('head')!.getWorldPosition(h);
        // The cup and the hands on it have their own test.
        if (worn.get(m) === final().home.players.kickers[0]!.name && t < SONG.last) continue;
        for (const s of ['L', 'R']) {
          m.object.getObjectByName(`foreArm_${s}`)!.getWorldPosition(e);
          m.object.getObjectByName(`fingers2_${s}`)!.getWorldPosition(w);
          for (let k = 0; k <= 4; k++) {
            q.lerpVectors(e, w, k / 4).sub(h);
            const yaw = m.object.rotation.y;
            // Across the picture of a lens up to 20 degrees to either side.
            for (const a of [-0.35, 0, 0.35]) {
              const x = q.x * Math.cos(yaw + a) - q.z * Math.sin(yaw + a), z = q.x * Math.sin(yaw + a) + q.z * Math.cos(yaw + a);
              if (z > 0 && Math.abs(x) < 0.14 && q.y > 0.04 && q.y < 0.25) bad.set(`${worn.get(m)} ${s} ${Math.floor(t)}`, `t ${t.toFixed(2)} lens ${a} x ${x.toFixed(2)} y ${q.y.toFixed(2)}`);
            }
          }
        }
      }
    }
    expect([...bad].map((b) => b.join(': '))).toEqual([]);
  }, 30_000);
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
      // 0.3 m in a frame is a fist at 18 m/s, for a man of average size: the goalkeeper is drawn larger, and his arm is longer.
      if (now.length === last.length && !cuts.some((c) => c > t - DT - 1e-6 && c <= t + 1e-6)) {
        const sizes = party.men.map((m) => m.object.scale.x), each = now.length / sizes.length;
        let far = 0;
        for (let i = 0; i < now.length; i++) far = Math.max(far, Math.abs(now[i]! - last[i]!) / sizes[Math.floor(i / each)]!);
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

  it('have one number each in the ceremony, whatever number the captain wears', () => {
    const { players } = getTeam('marea'), mate = players.kickers[2]!;
    const party = new Party(true, 3, 'high', null, { ...players.kickers[0]!, name: 'Once', number: mate.number }), numbers = new Map<string, number>();
    made.forEach((a) => { const dress = a.setLook.bind(a); a.setLook = (l) => { numbers.set(l.name, l.number); dress(l); }; });
    party.draw(3);
    expect([...numbers.keys()]).toEqual([mate.name]);
    expect([mate.number, players.keeper.number, ...players.kickers.slice(1).map((k) => k.number)]).not.toContain(numbers.get(mate.name));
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
