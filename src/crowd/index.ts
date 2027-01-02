/** Crowd department: spectators, flags, lights, smoke and card mosaics of the stands. */
import { BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3, type Material } from 'three';
import type { QualitySettings, QualityTier } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import type { CrowdView, FrameContext, SeatLayout } from '../engine/viewContracts';
import { finishedAtlas, spriteBaker, type SpriteAtlas, type SpriteBaker } from './atlas';
import { BUILDS, midBody, nearBody, type BodyMesh } from './body';
import { CrowdDirector } from './director';
import { createFlags } from './flags';
import { bodyMaterial, spriteMaterial, type SpriteSheets } from './material';
import { allot, byBuild, cut, seatPeople, type Cast } from './people';
import { createSparks } from './sparks';
import { createTifo } from './tifo';
import { crowdUniforms, spriteTexture, type CrowdUniforms } from './uniforms';

/** What each tier spends. Every seat is always taken: whoever is not a mesh is a two-triangle sprite. */
interface CrowdBudget {
  near: number; mid: number; flags: number; lights: number; puffs: number;
  /** Width of a sprite cell, px. */
  cell: number;
}

/** Budget by tier. */
export const CROWD_BUDGET: Readonly<Record<QualityTier, CrowdBudget>> = {
  low: { near: 0, mid: 100, flags: 14, lights: 140, puffs: 0, cell: 36 },
  medium: { near: 0, mid: 660, flags: 34, lights: 260, puffs: 18, cell: 40 },
  high: { near: 250, mid: 900, flags: 52, lights: 420, puffs: 30, cell: 48 },
  ultra: { near: 440, mid: 1500, flags: 64, lights: 600, puffs: 42, cell: 48 },
};

/**
 * Sprite cells drawn per frame until the atlas is complete. The first one of a session is drawn behind the splash screen and
 * the far stands fill up when it is ready; after that a crowd of another tier borrows it until its own is.
 */
const BAKE_PER_FRAME = 6;
/** A step this long means that somebody wants a finished picture now, s. */
const SETTLE = 1;
/** The whole ground. */
const BOUNDS = new Sphere(new Vector3(0, 8, 52), 95);
/** Brightest club colour on a spectator: white shirts must not outshine the pitch. */
const BRIGHTEST = 0.62;

function instanced(cast: Cast): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  g.instanceCount = cast.count;
  g.setAttribute('aSeat', new InstancedBufferAttribute(cast.seat, 4));
  for (const [name, data] of [['aTraits', cast.traits], ['aTop', cast.top], ['aSkin', cast.skin], ['aHair', cast.hair], ['aExtra', cast.extra]] as const) {
    g.setAttribute(name, new InstancedBufferAttribute(data, 4, true));
  }
  g.boundingSphere = BOUNDS.clone();
  return g;
}

function bodies(cast: Cast, body: BodyMesh): InstancedBufferGeometry {
  const g = instanced(cast);
  g.setAttribute('position', new BufferAttribute(body.position, 3));
  g.setAttribute('normal', new BufferAttribute(body.normal, 3));
  g.setAttribute('aRig', new BufferAttribute(body.rig, 4));
  g.setIndex(new BufferAttribute(body.index, 1));
  return g;
}

function sprites(cast: Cast): InstancedBufferGeometry {
  const g = instanced(cast);
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

/** A ground with its public. */
interface House { ground: SeatLayout; seats: SeatLayout; cast: Cast }
/** The last grounds that were filled, half a megabyte each: a match goes back to the same one and another tier only cuts it anew. */
const houses: House[] = [];
const HOUSES = 2;

const sameSeats = (a: SeatLayout, b: SeatLayout): boolean => a === b
  || (a.count === b.count && a.data.every((v, i) => v === b.data[i]) && a.sector.every((v, i) => v === b.sector[i]));

/** Everybody in their place, in small pieces; at once for a ground that is still remembered. */
function* fill(ground: SeatLayout): Generator<void, House> {
  const known = houses.findIndex((h) => sameSeats(h.ground, ground));
  if (known >= 0) { const house = houses.splice(known, 1)[0]!; houses.push(house); return house; }
  const seats = allot(ground);
  yield;
  const house = { ground, seats, cast: yield* seatPeople(seats) };
  houses.push(house);
  if (houses.length > HOUSES) houses.shift();
  return house;
}

/**
 * Seat the public and draw its sprites ahead, a little between two pauses. The next `createCrowd` with the same seats finds
 * everything there; without this it does the same work in one go.
 */
export function* prepareCrowd(ground: SeatLayout, { tier }: QualitySettings): Generator<void, void> {
  yield* fill(ground);
  const baker = spriteBaker(CROWD_BUDGET[tier].cell);
  while (!baker.bake(BAKE_PER_FRAME)) yield;
}

/** `fill` without pauses. */
function filled(ground: SeatLayout): House {
  const work = fill(ground);
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}

/** The public of a stadium. */
class Crowd implements CrowdView {
  readonly object = new Group();
  private readonly director: CrowdDirector;
  private readonly uniforms: CrowdUniforms;
  private readonly tifo: Mesh;
  private readonly sheets: SpriteSheets;
  private readonly baker: SpriteBaker;
  private readonly far: InstancedBufferGeometry;
  private readonly farCount: number;
  private baked = false;
  /** Those next to the pitch, and the same people with the body of the rows behind. */
  private readonly close: Mesh[] = [];
  private plain: Mesh | null = null;
  /** Home and away colours, and whether the two ends have exchanged them. */
  private clubs: readonly string[] = [];
  private exchanged = false;

  constructor(ground: SeatLayout, quality: QualitySettings, bus: EventBus) {
    this.object.name = 'crowd';
    const budget = CROWD_BUDGET[quality.tier];
    this.director = new CrowdDirector(bus);
    this.uniforms = crowdUniforms(this.director);
    const { seats, cast: all } = filled(ground), cast = cut(all, budget);
    const body = bodyMaterial(this.uniforms);
    for (const build of BUILDS) {
      const those = byBuild(cast.near, build);
      if (those.count > 0) this.close.push(this.add(bodies(those, nearBody(build)), body, `crowd-near-${build}`));
    }
    if (cast.near.count > 0) { this.plain = this.add(bodies(cast.near, midBody()), body, 'crowd-plain'); this.plain.visible = false; }
    if (cast.mid.count > 0) this.add(bodies(cast.mid, midBody()), body, 'crowd-mid');
    this.baker = spriteBaker(budget.cell);
    const { atlas, done } = this.baker, ready = done ? atlas : finishedAtlas();
    this.sheets = { uMasks: { value: spriteTexture(atlas, 'masks') }, uRelief: { value: spriteTexture(atlas, 'relief') } };
    this.far = sprites(cast.far);
    this.farCount = cast.far.count;
    this.baked = done;
    if (ready) this.show(ready); else this.far.instanceCount = 0;
    this.add(this.far, spriteMaterial(this.uniforms, this.sheets, atlas.rows, quality.msaa > 0), 'crowd-far');
    const fine = quality.tier !== 'low';
    this.tifo = createTifo(seats, this.uniforms);
    this.object.add(createFlags(seats, budget.flags, fine, this.uniforms), createSparks(seats, budget.lights, budget.puffs, this.uniforms), this.tifo);
    this.object.traverse((o) => { o.matrixAutoUpdate = false; });
  }

  setTeams(home: { primary: string; secondary: string }, away: { primary: string; secondary: string }): void {
    this.clubs = [home.primary, home.secondary, away.primary, away.secondary];
    this.dress();
  }

  /** Colours of both ends. The champions of the ceremony always have theirs behind the goal. */
  private dress(): void {
    const kit = this.uniforms.uKit.value, from = this.exchanged ? 2 : 0;
    this.clubs.forEach((hex, i) => {
      const c = kit[(i + from) % 4]!.set(hex);
      const top = Math.max(c.r, c.g, c.b);
      if (top > BRIGHTEST) c.multiplyScalar(BRIGHTEST / top);
    });
  }

  update(frame: FrameContext): void {
    const { director, uniforms: u } = this;
    // Somebody who cannot wait gets the borrowed atlas if there is one; only an empty stand is drawn in one go.
    if (!this.baked && this.baker.bake(frame.realDt >= SETTLE && this.far.instanceCount === 0 ? Infinity : BAKE_PER_FRAME)) {
      this.baked = true;
      this.show(this.baker.atlas);
    }
    director.update(frame.dt, frame.time, frame.pressure, frame.snapshot, frame.realDt, frame.ceremony ?? null);
    if (director.guestsCrowned !== this.exchanged) { this.exchanged = director.guestsCrowned; this.dress(); }
    u.uTime.value = frame.time;
    // The ceremony looks at eleven champions in the middle of the pitch and keeps the stands out of focus: fingers up there are paid for nothing.
    if (this.plain) {
      this.plain.visible = typeof frame.ceremony === 'number';
      for (const mesh of this.close) mesh.visible = !this.plain.visible;
    }
    const ball = frame.snapshot?.ball.pos;
    // Without a kick people look around; the closer it gets, the more heads follow the same ball.
    u.uGaze.value.set(ball ? ball.x : 0, ball ? ball.z : 6, director.levels.heed);
    u.uPhones.value = director.levels.phones;
    u.uFlashes.value = director.levels.flashes;
    u.uTifo.value = director.levels.tifo;
    u.uSmoke.value.set(director.smokeAt, director.smokeBy);
    this.tifo.visible = director.levels.tifo > 0;
  }

  dispose(): void {
    this.director.dispose();
    this.sheets.uMasks.value.dispose(); this.sheets.uRelief.value.dispose();
    this.object.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as Material).dispose(); } });
    this.object.clear();
  }

  /** Put the far public on screen with an atlas that is finished. */
  private show(atlas: SpriteAtlas): void {
    for (const [sheet, layer] of [[this.sheets.uMasks, 'masks'], [this.sheets.uRelief, 'relief']] as const) {
      sheet.value.dispose();
      sheet.value = spriteTexture(atlas, layer);
      sheet.value.needsUpdate = true;
    }
    this.far.instanceCount = this.farCount;
  }

  private add(geometry: InstancedBufferGeometry, material: Material, name: string): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    this.object.add(mesh);
    return mesh;
  }
}

/** Fill the seats of a stadium. */
export function createCrowd(seats: SeatLayout, quality: QualitySettings, bus: EventBus): CrowdView { return new Crowd(seats, quality, bus); }
