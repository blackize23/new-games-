import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, type InstancedBufferGeometry, type Mesh } from 'three';
import { EventBus } from '../../../src/core/EventBus';
import type { KickOutcome, KickSetup, KickSnapshot, MatchSetup, Side } from '../../../src/core/contracts';
import { SpriteBaker, spriteBaker, spriteCell, VIEWS } from '../../../src/crowd/atlas';
import { BUILDS, midBody, nearBody, PHYSIQUES, triangles, type BodyMesh } from '../../../src/crowd/body';
import { AWAY, CrowdDirector, HOME, NEUTRAL, TURN } from '../../../src/crowd/director';
import { ACT_STRIDE, ACTS, MOODS, writeMood, type MoodName } from '../../../src/crowd/moods';
import { allot, byBuild, castPeople, MARK, SECTOR, type Cast } from '../../../src/crowd/people';
import { packPoses, POSE_NAMES, poseIndex, POSES } from '../../../src/crowd/poses';
import { BODY, BONE, poseVertex, TOP, type PosedVertex } from '../../../src/crowd/rig';
import type { FrameContext } from '../../../src/engine/viewContracts';
import { createCrowd, prepareCrowd } from '../../../src/crowd';
import { createFlags } from '../../../src/crowd/flags';
import { crowdUniforms } from '../../../src/crowd/uniforms';
import { cardAt } from '../../../src/crowd/tifo';
import { QUALITY } from '../../../src/engine/quality';
import type { SeatLayout } from '../../../src/engine/viewContracts';

/** Two stands: rows behind the goal and rows at the far end. */
function stand(rows = 20, columns = 60): SeatLayout {
  const data: number[] = [], sector: number[] = [];
  for (const [z, yaw, side] of [[-9.3, 0, 0], [114.3, Math.PI, 1]] as const) {
    for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
      data.push((c - columns / 2) * 0.5, 1.25 + r * 0.42, z + (side === 0 ? -r : r) * 0.76, yaw);
      sector.push(side);
    }
  }
  return { data: Float32Array.from(data), sector: Uint8Array.from(sector), count: sector.length };
}

const setup = { stakes: 0.5 } as MatchSetup;
const kick = (shooter: Side, pressure = 0.3): KickSetup => ({ index: 0, shooter, round: 1, matchPoint: null, pressure });
const result = (scored: boolean): KickOutcome => ({
  kind: scored ? 'goal' : 'save', scored, at: { x: 0, y: 1 }, topCorner: false, hitPost: false, touch: null, style: 'placed', timing: 'good', speedKmh: 80,
});

describe('bodies', () => {
  it('stay inside the triangle budget', () => {
    for (const build of BUILDS) expect(triangles(nearBody(build)), build).toBeLessThanOrEqual(910);
    expect(triangles(midBody())).toBeLessThanOrEqual(185);
  });

  it('come in three builds whose shoulders, arms included, are wider than their hips', () => {
    expect(BUILDS.length).toBe(3);
    for (const { trunk } of Object.values(PHYSIQUES)) {
      const hips = Math.max(...trunk.filter((r) => r.y < 0.95).map((r) => r.rx)), chest = Math.max(...trunk.filter((r) => r.y > 1.2).map((r) => r.rx));
      const waist = Math.min(...trunk.filter((r) => r.y > 0.9 && r.y < 1.2).map((r) => r.rx));
      expect(chest).toBeGreaterThan(hips);
      expect(waist).toBeLessThan(hips);
    }
  });

  it('are closed towards the viewer: every normal is a unit vector', () => {
    for (const m of [...BUILDS.map(nearBody), midBody()] as BodyMesh[]) for (let i = 0; i < m.normal.length; i += 3) {
      expect(Math.hypot(m.normal[i]!, m.normal[i + 1]!, m.normal[i + 2]!)).toBeCloseTo(1, 4);
    }
  });
});

describe('rig', () => {
  const poses = packPoses();
  const out: PosedVertex = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
  const wrist = (pose: (typeof POSE_NAMES)[number], bone: number): PosedVertex => {
    poseVertex(poses, poseIndex(pose), [bone, TOP, 0, 0], 1, false, { x: 0, y: BODY.fore, z: 0, nx: 0, ny: 1, nz: 0 }, out);
    return { ...out };
  };

  it('mirrors symmetric poses', () => {
    const r = wrist('arms', BONE.foreR), l = wrist('arms', BONE.foreL);
    expect(r.x).toBeCloseTo(-l.x, 5);
    expect(r.y).toBeCloseTo(l.y, 5);
  });

  it('raises the hands over the head to celebrate and drops them at rest', () => {
    expect(wrist('arms', BONE.foreR).y).toBeGreaterThan(1.7);
    expect(wrist('stand', BONE.foreR).y).toBeLessThan(1);
  });

  it('stretches the arms of a goal: hand, elbow and shoulder in one line', () => {
    const joint = (pose: (typeof POSE_NAMES)[number], bone: number, y: number): PosedVertex => {
      poseVertex(poses, poseIndex(pose), [bone, TOP, 0, 0], 1, false, { x: 0, y, z: 0, nx: 0, ny: 1, nz: 0 }, out);
      return { ...out };
    };
    for (const pose of ['arms', 'vee', 'scarf', 'clapHigh'] as const) {
      const a = joint(pose, BONE.armR, 0), b = joint(pose, BONE.foreR, BODY.fore);
      expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / (BODY.arm + BODY.fore), pose).toBeGreaterThan(0.95);
      expect(b.y - a.y, pose).toBeGreaterThan(0.35);
    }
  });

  it('bends the back at the waist: the hips lean less than the chest', () => {
    const at = (y: number): PosedVertex => {
      poseVertex(poses, poseIndex('bent'), [BONE.trunk, TOP, 0, 0], 1, false, { x: 0, y, z: 0, nx: 0, ny: 0, nz: 1 }, out);
      return { ...out };
    };
    expect(Math.abs(at(0.9).ny)).toBeLessThan(Math.abs(at(1.3).ny) * 0.6);
  });

  it('keeps every joint finite in every pose', () => {
    for (const p of POSE_NAMES) for (const b of Object.values(BONE)) expect(Number.isFinite(wrist(p, b).x + wrist(p, b).y)).toBe(true);
  });
});

describe('sprites', () => {
  it('draws every pose from every side and keeps a margin between cells', () => {
    const baker = new SpriteBaker(20);
    baker.bake(Infinity);
    const a = baker.atlas;
    const [cw, ch] = a.cell;
    for (let c = 0; c < spriteCell(POSE_NAMES.length - 1, VIEWS - 1, 2); c++) {
      const x0 = (c % 16) * cw, y0 = Math.floor(c / 16) * ch;
      let covered = 0, edge = 0;
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        const alpha = a.masks[((y0 + y) * a.width + x0 + x) * 4 + 3]!;
        if (alpha > 128) covered++;
        if (x === 0 || y === 0 || x === cw - 1 || y === ch - 1) edge += alpha;
      }
      expect(covered).toBeGreaterThan(cw * ch * 0.07);
      expect(edge).toBe(0);
    }
  });

  it('is shared per size', () => { expect(spriteBaker(20)).toBe(spriteBaker(20)); });

  it('comes out the same in slices as in one go', () => {
    const whole = new SpriteBaker(12), sliced = new SpriteBaker(12);
    expect(whole.bake(Infinity)).toBe(true);
    expect(sliced.bake(7)).toBe(false);
    let frames = 1;
    while (!sliced.bake(7)) frames++;
    expect(frames).toBeGreaterThan(30);
    expect(sliced.atlas.masks).toEqual(whole.atlas.masks);
  });
});

describe('ceremony', () => {
  it('swaps the people next to the pitch for the bodies of the rows behind, and back', () => {
    const crowd = createCrowd(stand(), QUALITY.high, new EventBus()), at = (name: string): boolean | undefined => crowd.object.getObjectByName(name)?.visible;
    const frame = { dt: 0, realDt: 0, time: 0, pressure: 0, snapshot: null } as unknown as FrameContext;
    crowd.update(frame);
    expect([at('crowd-near-lad'), at('crowd-plain')]).toEqual([true, false]);
    crowd.update({ ...frame, ceremony: 3 });
    expect([at('crowd-near-lad'), at('crowd-plain')]).toEqual([false, true]);
    crowd.update(frame);
    expect([at('crowd-near-lad'), at('crowd-plain')]).toEqual([true, false]);
    crowd.dispose();
  });
});

describe('loading', () => {
  const step = (realDt: number) => ({ dt: 0, realDt, time: 0, snapshot: null, camera: new PerspectiveCamera(), pressure: 0 });
  const people = (crowd: ReturnType<typeof createCrowd>): number => ((crowd.object.getObjectByName('crowd-far') as Mesh).geometry as InstancedBufferGeometry).instanceCount;

  it('fills the far stands after some frames, or at once when a settled picture is asked for', () => {
    const patient = createCrowd(stand(), QUALITY.low, new EventBus());
    patient.update(step(1 / 60));
    expect(people(patient)).toBe(0);
    patient.update(step(10));
    expect(people(patient)).toBeGreaterThan(1000);
    patient.dispose();
    // The atlas is shared: the next ground of the session is full from its first frame.
    const next = createCrowd(stand(), QUALITY.low, new EventBus());
    next.update(step(1 / 60));
    expect(people(next)).toBeGreaterThan(1000);
    next.dispose();
  });

  it('borrows the atlas of another tier until its own is drawn, and never stops the game for it', () => {
    const first = createCrowd(stand(), QUALITY.low, new EventBus());
    first.update(step(10));
    first.dispose();
    const crowd = createCrowd(stand(), QUALITY.high, new EventBus());
    const own = spriteBaker(48);
    expect(own.done).toBe(false);
    expect(people(crowd)).toBeGreaterThan(1000);
    crowd.update(step(10));
    expect(own.done).toBe(false);
    for (let i = 0; i < 100 && !own.done; i++) crowd.update(step(1 / 60));
    expect(own.done).toBe(true);
    expect(people(crowd)).toBeGreaterThan(1000);
    crowd.dispose();
  });

  /** Numbers of everybody and everything that is drawn many times. */
  const picture = (crowd: ReturnType<typeof createCrowd>): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    crowd.object.traverse((o) => {
      const g = (o as Mesh).geometry as InstancedBufferGeometry | undefined;
      if (g) for (const [name, a] of Object.entries(g.attributes)) if ('isInstancedBufferAttribute' in a) out[`${o.name} ${name}`] = a.array;
    });
    return out;
  };

  it('seats the same public ahead and in small pieces', () => {
    const seats = stand(), whole = createCrowd(stand(), QUALITY.medium, new EventBus());
    const pieces = [...prepareCrowd(seats, QUALITY.medium)].length;
    expect(pieces).toBeGreaterThan(8);
    const early = createCrowd(seats, QUALITY.medium, new EventBus());
    expect(Object.keys(picture(early)).length).toBeGreaterThan(10);
    expect(picture(early)).toEqual(picture(whole));
    // The same people sit there on every tier, only drawn in another way.
    for (const _ of prepareCrowd(seats, QUALITY.low));
    const again = createCrowd(seats, QUALITY.medium, new EventBus());
    expect(picture(again)).toEqual(picture(whole));
    for (const c of [whole, early, again]) c.dispose();
  });

  it('raises every flag wherever there is room, also when the visitors or the home end have none', () => {
    const flags = (seats: SeatLayout, count: number): number => createFlags(seats, count, false, crowdUniforms(new CrowdDirector(new EventBus()))).geometry.instanceCount;
    // Along one side of the pitch there is always room.
    const ends = stand(20, 120), side = Array.from({ length: 4000 }, (_, i) => [40 + Math.floor(i / 80) * 0.5, 5, (i % 80) * 0.5, -1]);
    const seats: SeatLayout = { data: Float32Array.from([...ends.data, ...side.flat()]), sector: Uint8Array.from([...allot(ends).sector, ...side.map(() => SECTOR.home)]), count: ends.count + side.length };
    const visitors = (left: number): SeatLayout => ({ ...seats, sector: seats.sector.map((s) => (s === SECTOR.away && left-- <= 0 ? SECTOR.neutral : s)) });
    for (const count of [34, 64]) for (const guests of [Infinity, 1, 0]) expect(flags(visitors(guests), count), `${count} flags, ${guests} visitors`).toBe(count);
  });
});

describe('far end', () => {
  it('has six to eight flags in the rows that the keeper has in front of him, on every tier', () => {
    const seats = allot(stand(20, 120)), uniforms = crowdUniforms(new CrowdDirector(new EventBus()));
    for (const [count, fine] of [[14, false], [34, true], [52, true], [64, true]] as const) {
      const { aSpot } = createFlags(seats, count, fine, uniforms).geometry.attributes;
      const lower = Array.from({ length: aSpot!.count }, (_, i) => i).filter((i) => aSpot!.getZ(i) > 100 && aSpot!.getY(i) < 7 && Math.abs(aSpot!.getX(i)) < 24);
      expect(lower.length, `${count} flags`).toBeGreaterThanOrEqual(6);
      expect(lower.length, `${count} flags`).toBeLessThanOrEqual(12);
    }
  });
});

describe('moods', () => {
  it('keep the hands off the head until something goes wrong', () => {
    for (const m of Object.keys(MOODS) as MoodName[]) if (m !== 'groan' && m !== 'broken') for (const a of MOODS[m]) expect([a.a, a.b], m).not.toContain('headHold');
  });

  it('give the stand at least six ways to wait for a kick', () => {
    for (const m of ['hush', 'vigil'] as const) expect(new Set(MOODS[m].flatMap((a) => [a.a, a.b])).size, m).toBeGreaterThanOrEqual(6);
  });

  it('lift the arms of the winners and keep those of the losers down', () => {
    const raised = (m: MoodName): number => MOODS[m].reduce((sum, a) => sum + a.share * (Math.max(POSES[a.a].right[1], POSES[a.b].right[1]) > 0.5 && a.hop > 0 ? 1 : 0), 0);
    expect(raised('erupt')).toBeGreaterThan(0.7);
    expect(raised('broken')).toBe(0);
  });

  it('share out all the public', () => {
    const out = new Float32Array(ACTS * ACT_STRIDE);
    for (const m of Object.keys(MOODS) as MoodName[]) {
      writeMood(m, 1, out, 0);
      expect(out[(ACTS - 1) * ACT_STRIDE + 5], m).toBeCloseTo(1, 5);
    }
  });
});

describe('away end', () => {
  const seats = stand(20, 120), ground = allot(seats);
  const where = (code: number): number[] => [...ground.sector.keys()].filter((i) => ground.sector[i] === code);

  it('is a small block in one corner behind an empty strip', () => {
    const away = where(SECTOR.away), closed = where(SECTOR.closed);
    expect(away.length / seats.count).toBeCloseTo(0.065, 2);
    const xs = away.map((i) => seats.data[i * 4]!);
    expect(Math.min(...xs) > 0 || Math.max(...xs) < 0).toBe(true);
    expect(closed.length).toBeGreaterThan(20);
    const cast = castPeople(ground, { near: 0, mid: 0 });
    expect(cast.far.count).toBeLessThan(seats.count - closed.length);
  });

  it('moves to the end of a long side where the ground has no far stand', () => {
    const data: number[] = [], sector: number[] = [];
    for (const x of [-42, 42]) for (let r = 0; r < 12; r++) for (let c = 0; c < 100; c++) { data.push(x + Math.sign(x) * r * 0.76, 1.25 + r * 0.42, 2 + c, x > 0 ? -1.57 : 1.57); sector.push(c > 60 && x > 0 ? 1 : 2); }
    const open = allot({ data: Float32Array.from(data), sector: Uint8Array.from(sector), count: sector.length });
    const away = [...open.sector.keys()].filter((i) => open.sector[i] === SECTOR.away);
    expect(away.length / open.count).toBeCloseTo(0.065, 2);
    expect(Math.min(...away.map((i) => data[i * 4 + 2]!))).toBeGreaterThan(80);
  });

  it('leaves the home end alone', () => { expect(where(SECTOR.home).length).toBe([...seats.sector].filter((s) => s === 0).length); });
});

describe('casting', () => {
  const seats = stand();
  const budget = { near: 100, mid: 300 };
  const cast = castPeople(seats, budget);
  const nearest = (c: Cast): number => Math.min(...Array.from({ length: c.count }, (_, i) => Math.hypot(c.seat[i * 4]!, c.seat[i * 4 + 1]! - 4, c.seat[i * 4 + 2]! - 2)));

  it('packs the ground: every tier fills more than nine seats out of ten', () => {
    const total = cast.near.count + cast.mid.count + cast.far.count;
    expect(cast.near.count).toBe(budget.near);
    expect(cast.mid.count).toBe(budget.mid);
    expect(total / seats.count).toBeGreaterThan(0.93);
    const poor = castPeople(seats, { near: 0, mid: 20 });
    expect(poor.mid.count + poor.far.count).toBe(total);
  });

  it('spends the detail next to the goal', () => {
    expect(nearest(cast.near)).toBeLessThan(nearest(cast.mid));
    expect(nearest(cast.mid)).toBeLessThan(nearest(cast.far));
  });

  it('is the same public every time', () => { expect(castPeople(seats, budget).far.top).toEqual(cast.far.top); });

  it('seats friends side by side with the same seed and facing sides', () => {
    const { near } = cast;
    const paired = [...Array(near.count).keys()].filter((i) => ((near.extra[i * 4 + 1]! >> 1) & 3) !== 0);
    expect(paired.length / near.count).toBeGreaterThan(0.3);
    const left = paired.filter((i) => ((near.extra[i * 4 + 1]! >> 1) & 3) === 1);
    const matched = left.filter((i) => paired.some((j) => ((near.extra[j * 4 + 1]! >> 1) & 3) === 2 && near.extra[j * 4 + 3] === near.extra[i * 4 + 3]
      && Math.hypot(near.seat[i * 4]! - near.seat[j * 4]!, near.seat[i * 4 + 2]! - near.seat[j * 4 + 2]!) < 0.7));
    expect(matched.length / left.length).toBeGreaterThan(0.9);
  });

  it('does not repeat neighbours', () => {
    const seen = new Set<string>();
    for (let i = 0; i < cast.near.count; i++) seen.add([cast.near.top, cast.near.skin, cast.near.hair, cast.near.traits].map((a) => a.slice(i * 4, i * 4 + 4).join()).join('|'));
    expect(seen.size).toBe(cast.near.count);
  });

  it('dresses everybody unlike whoever sits around them', () => {
    const { mid } = cast, same = (i: number, j: number): number => {
      const outfit = mid.top[i * 4 + 3] === mid.top[j * 4 + 3] && (mid.top[i * 4 + 3]! > 1 || mid.top.slice(i * 4, i * 4 + 3).every((v, k) => Math.abs(v - mid.top[j * 4 + k]!) < 12));
      return (outfit ? 1 : 0) + (mid.hair[i * 4 + 3] === mid.hair[j * 4 + 3] ? 1 : 0);
    };
    let pairs = 0, twins = 0;
    for (let i = 0; i < mid.count; i++) for (let j = 0; j < i; j++) {
      if (Math.hypot(mid.seat[i * 4]! - mid.seat[j * 4]!, mid.seat[i * 4 + 1]! - mid.seat[j * 4 + 1]!, mid.seat[i * 4 + 2]! - mid.seat[j * 4 + 2]!) > 0.7) continue;
      pairs++;
      if (same(i, j) === 2) twins++;
    }
    expect(pairs).toBeGreaterThan(150);
    expect(twins / pairs).toBeLessThan(0.01);
  });

  it('puts the barrier in front of the first row only', () => {
    const front = (c: Cast): number[] => Array.from({ length: c.count }, (_, i) => i).filter((i) => ((c.extra[i * 4 + 2]! / MARK.step) & MARK.front) !== 0);
    const rows = [cast.near, cast.mid, cast.far].flatMap((c) => front(c).map((i) => c.seat[i * 4 + 1]!));
    expect(rows.length).toBeGreaterThan(100);
    for (const y of rows) expect(y).toBeLessThan(1.3);
  });

  it('splits the first rows by build without losing anybody', () => {
    const parts = BUILDS.map((b) => byBuild(cast.near, b).count);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(cast.near.count);
    for (const n of parts) expect(n).toBeGreaterThan(cast.near.count * 0.15);
  });
});

describe('director', () => {
  const play = (shooter: Side, scored: boolean): { crowd: CrowdDirector; bus: EventBus } => {
    const bus = new EventBus();
    const crowd = new CrowdDirector(bus);
    bus.emit('match:start', setup);
    bus.emit('match:kickSetup', kick(shooter));
    crowd.update(0.1, 10, 0.3, null);
    bus.emit('match:stage', { stage: 'live', duration: 0 });
    bus.emit('kick:outcome', result(scored));
    return { crowd, bus };
  };

  it('splits the ground after a goal', () => {
    const { crowd } = play('home', true);
    expect(crowd.moodOf(HOME)).toBe('erupt');
    expect(crowd.moodOf(AWAY)).toBe('groan');
  });

  /** The state of the home end at a pressure: silence before the kick, then its goal. */
  const moment = (pressure: number): { crowd: CrowdDirector; silence: number; burst: number[] } => {
    const bus = new EventBus(), crowd = new CrowdDirector(bus);
    bus.emit('match:start', setup);
    bus.emit('match:kickSetup', kick('home', pressure));
    bus.emit('match:stage', { stage: 'ready', duration: 0 });
    for (let t = 1; t <= 60; t++) crowd.update(1 / 20, 10 + t / 20, pressure, null);
    const silence = crowd.burst[HOME * 4 + 3]!;
    bus.emit('match:stage', { stage: 'live', duration: 0 });
    crowd.update(1 / 60, 13.1, pressure, null);
    bus.emit('kick:outcome', result(true));
    return { crowd, silence, burst: [...crowd.burst.slice(0, 3)] };
  };

  it('grows with the pressure: deeper silence, then higher leaps of more people for longer', () => {
    const light = moment(0.12), tense = moment(0.4), last = moment(0.7);
    expect(tense.silence).toBeGreaterThan(light.silence + 0.1);
    expect(last.silence).toBeGreaterThan(tense.silence + 0.1);
    for (let i = 0; i < 3; i++) { expect(tense.burst[i]!).toBeGreaterThan(light.burst[i]!); expect(last.burst[i]!).toBeGreaterThan(tense.burst[i]!); }
    // Half of the people jump at least a head, 0.38 m, after any goal; everybody else in the ground joins when it is the last one.
    expect(light.burst[0]!).toBeGreaterThan(0.38);
    expect(light.burst[2]!).toBeGreaterThan(0.5);
    expect(last.crowd.moodOf(NEUTRAL)).toBe('erupt');
  });

  it('leaves the ground behind the goal in less than 0.3 s, also under slow motion', () => {
    const { crowd } = moment(0.7);
    const [start, perMetre, spread] = crowd.news;
    // The last of the first six rows on the side, with the arms halfway up.
    expect(Math.hypot(16, 14) * perMetre! + spread! + TURN.burst / 2).toBeLessThan(0.3);
    // A freeze of 0.1 s: the clock of the shaders stands still and the news goes on.
    for (let i = 0; i < 6; i++) crowd.update(0, 13.1, 0.7, null, 1 / 60);
    expect(start! - crowd.news[0]!).toBeGreaterThan(0.05);
    crowd.update(0, 13.1, 0.7, null, 10);
    expect(start! - crowd.news[0]!).toBeLessThan(0.2);
  });

  it('never leaps for a goal of the rival', () => {
    const { crowd } = play('away', true);
    expect(crowd.burst[HOME * 4]).toBe(0);
    expect(crowd.burst[AWAY * 4]).toBeGreaterThan(0);
  });

  it('celebrates the failures of the visitors and mourns their goals', () => {
    const saved = play('away', false).crowd, goal = play('away', true).crowd;
    expect(saved.moodOf(HOME)).toBe('roar');
    expect(saved.moodOf(AWAY)).toBe('groan');
    expect(goal.moodOf(HOME)).toBe('groan');
    expect(goal.moodOf(AWAY)).toBe('erupt');
  });

  it('holds its breath during the run-up and turns the party on after the eruption', () => {
    const { crowd } = play('home', true);
    crowd.update(5, 15, 0.3, null);
    expect(crowd.moodOf(HOME)).toBe('party');
  });

  it('lives the replay again without any event', () => {
    const { crowd, bus } = play('home', true);
    bus.emit('match:stage', { stage: 'replay', duration: 3 });
    crowd.update(0.1, 14, 0.3, { outcome: null } as KickSnapshot);
    expect(crowd.moodOf(HOME)).toBe('rise');
    crowd.update(0.1, 14.1, 0.3, { outcome: result(true) } as KickSnapshot);
    expect(crowd.moodOf(HOME)).toBe('erupt');
  });

  it('raises the card mosaic for finals only, and lowers it before the kick', () => {
    const bus = new EventBus(), crowd = new CrowdDirector(bus);
    const intro = (stakes: number): number => {
      bus.emit('match:start', { ...setup, stakes });
      bus.emit('match:kickSetup', kick('home'));
      bus.emit('match:stage', { stage: 'intro', duration: 3 });
      crowd.update(3, 20, 0.3, null);
      return crowd.levels.tifo;
    };
    expect(intro(0.3)).toBe(0);
    expect(intro(1)).toBeGreaterThan(0.9);
    bus.emit('match:stage', { stage: 'ready', duration: 0 });
    crowd.update(5, 25, 0.3, null);
    expect(crowd.levels.tifo).toBe(0);
  });

  it('lights phones only when a kick is decisive', () => {
    const phones = (pressure: number): number => {
      const bus = new EventBus(), crowd = new CrowdDirector(bus);
      bus.emit('match:start', setup);
      bus.emit('match:kickSetup', kick('home', pressure));
      bus.emit('match:stage', { stage: 'ready', duration: 0 });
      crowd.update(5, 20, pressure, null);
      return crowd.levels.phones;
    };
    expect(phones(0.2)).toBeLessThan(0.01);
    expect(phones(0.9)).toBeGreaterThan(0.8);
  });

  it('goes back to its songs when the match is left', () => {
    const { crowd, bus } = play('away', true);
    bus.emit('app:screen', { screen: 'title', from: 'match' });
    expect(['chant', 'spur', 'anthem', 'party']).toContain(crowd.moodOf(HOME));
    expect(crowd.moodOf(NEUTRAL)).toBe('idle');
  });

  it('stays in a match that waits behind the settings, whatever it was doing', () => {
    const { crowd, bus } = play('home', true);
    const moods = (): MoodName[] => [HOME, NEUTRAL, AWAY].map((g) => crowd.moodOf(g as typeof HOME));
    bus.emit('match:stage', { stage: 'between', duration: 1 });
    const before = moods(), smoke = crowd.smokeAt;
    bus.emit('app:screen', { screen: 'settings', from: 'match' });
    expect(moods()).toEqual(before);
    bus.emit('app:screen', { screen: 'match', from: 'settings' });
    expect(moods()).toEqual(before);
    expect(crowd.smokeAt).toBe(smoke);
    // From the settings one can also go home.
    bus.emit('app:screen', { screen: 'settings', from: 'match' });
    bus.emit('app:screen', { screen: 'title', from: 'settings' });
    expect(crowd.moodOf(NEUTRAL)).toBe('idle');
    crowd.update(1, 1000, 0, null);
    expect(['chant', 'spur', 'anthem', 'party']).toContain(crowd.moodOf(HOME));
  });

  it('stops listening when it is disposed', () => {
    const { crowd, bus } = play('home', true);
    crowd.dispose();
    bus.emit('match:stage', { stage: 'live', duration: 0 });
    expect(crowd.moodOf(HOME)).toBe('erupt');
  });
});

describe('card mosaic', () => {
  it('shows figures on tall tiers and only rays on low ones', () => {
    const colours = (rows: number): Set<number> => {
      const s = new Set<number>();
      for (let x = -25; x <= 25; x += 0.5) for (let r = 0; r < rows; r++) s.add(cardAt(x, r / (rows - 1), rows * 0.42, rows));
      return s;
    };
    expect(colours(13).size).toBe(3);
    expect(colours(6).size).toBe(2);
  });
});

describe('the stands of the champions', () => {
  /** A final that has just been decided, at a second of its song. */
  const final = (shooter: Side, scored: boolean) => {
    const bus = new EventBus(), d = new CrowdDirector(bus);
    bus.emit('match:start', setup);
    bus.emit('match:kickSetup', kick(shooter, 1));
    bus.emit('kick:outcome', result(scored));
    bus.emit('match:stage', { stage: 'trophy', duration: 40 });
    let time = 10;
    const at = (song: number | null, seconds = 1 / 60): void => { for (let s = 0; s < seconds; s += 1 / 60) { time += 1 / 60; d.update(1 / 60, time, 0, null, 1 / 60, song === null ? null : song + s); } };
    return { bus, d, at };
  };

  it.each([['home', true, false], ['away', false, false], ['away', true, true], ['home', false, true]] as const)('behind the goal are those who have won (%s shoots, goal: %s)', (shooter, scored, guests) => {
    const s = final(shooter, scored);
    s.at(8, 3);
    expect(s.d.guestsCrowned).toBe(guests);
    expect(s.d.moodOf(HOME)).toBe('party');
    expect(s.d.moodOf(AWAY)).toBe('broken');
    s.at(null);
    expect(s.d.guestsCrowned).toBe(false);
  });

  it('light their phones for the void, take the picture of the lift, and leave the mosaic for another night: cards would hide them', () => {
    const s = final('home', true);
    s.at(20.7, 1.7);
    expect(s.d.levels.phones).toBeGreaterThan(0.85);
    expect(s.d.levels.tifo).toBe(0);
    s.at(22.47, 1.5);
    expect(s.d.levels.flashes).toBeGreaterThan(5);
    expect(s.d.levels.tifo).toBe(0);
    expect(s.d.levels.phones).toBeLessThan(0.15);
    expect(s.d.levels.flags[HOME]).toBeGreaterThan(0.9);
  });

  it('are found celebrating by whoever arrives in the middle, and go on for as long as somebody looks', () => {
    for (const t of [25, 34, 53, 500]) {
      const s = final('home', true);
      s.at(t, 2);
      expect(s.d.levels.flags[HOME], String(t)).toBeGreaterThan(0.8);
      expect(s.d.levels.joy[HOME], String(t)).toBeGreaterThan(0.4);
    }
  });
});
