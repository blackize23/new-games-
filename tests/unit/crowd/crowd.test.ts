import { describe, expect, it } from 'vitest';
import { EventBus } from '../../../src/core/EventBus';
import type { KickOutcome, KickSetup, KickSnapshot, MatchSetup, Side } from '../../../src/core/contracts';
import { spriteAtlas, spriteCell, VIEWS } from '../../../src/crowd/atlas';
import { midBody, nearBody, triangles, type BodyMesh } from '../../../src/crowd/body';
import { AWAY, CrowdDirector, HOME, NEUTRAL } from '../../../src/crowd/director';
import { ACT_STRIDE, ACTS, MOODS, writeMood, type MoodName } from '../../../src/crowd/moods';
import { castPeople, type Cast } from '../../../src/crowd/people';
import { packPoses, POSE_NAMES, poseIndex } from '../../../src/crowd/poses';
import { BODY, BONE, poseVertex, TOP, type PosedVertex } from '../../../src/crowd/rig';
import { cardAt } from '../../../src/crowd/tifo';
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
    expect(triangles(nearBody())).toBeLessThanOrEqual(260);
    expect(triangles(midBody())).toBeLessThanOrEqual(90);
  });

  it('are closed towards the viewer: every normal is a unit vector', () => {
    for (const m of [nearBody(), midBody()] as BodyMesh[]) for (let i = 0; i < m.normal.length; i += 3) {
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

  it('keeps every joint finite in every pose', () => {
    for (const p of POSE_NAMES) for (const b of Object.values(BONE)) expect(Number.isFinite(wrist(p, b).x + wrist(p, b).y)).toBe(true);
  });
});

describe('sprites', () => {
  it('draws every pose from every side and keeps a margin between cells', () => {
    const a = spriteAtlas(20);
    const [cw, ch] = a.cell;
    for (let c = 0; c < spriteCell(POSE_NAMES.length - 1, VIEWS - 1, 2); c++) {
      const x0 = (c % 16) * cw, y0 = Math.floor(c / 16) * ch;
      let covered = 0, edge = 0;
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        const alpha = a.masks[((y0 + y) * a.width + x0 + x) * 4 + 3]!;
        if (alpha > 128) covered++;
        if (x === 0 || y === 0 || x === cw - 1 || y === ch - 1) edge += alpha;
      }
      expect(covered).toBeGreaterThan(cw * ch * 0.08);
      expect(edge).toBe(0);
    }
  });

  it('is baked once per size', () => { expect(spriteAtlas(20)).toBe(spriteAtlas(20)); });
});

describe('moods', () => {
  it('share out all the public', () => {
    const out = new Float32Array(ACTS * ACT_STRIDE);
    for (const m of Object.keys(MOODS) as MoodName[]) {
      writeMood(m, 1, out, 0);
      expect(out[(ACTS - 1) * ACT_STRIDE + 5], m).toBeCloseTo(1, 5);
    }
  });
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

  it('does not repeat neighbours', () => {
    const seen = new Set<string>();
    for (let i = 0; i < cast.near.count; i++) seen.add([cast.near.top, cast.near.skin, cast.near.hair, cast.near.traits].map((a) => a.slice(i * 4, i * 4 + 4).join()).join('|'));
    expect(seen.size).toBe(cast.near.count);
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
