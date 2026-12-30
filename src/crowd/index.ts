/** Crowd department: spectators, flags, lights, smoke and card mosaics of the stands. */
import { BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3, type Material, type Texture } from 'three';
import type { QualitySettings, QualityTier } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import type { CrowdView, FrameContext, SeatLayout } from '../engine/viewContracts';
import { spriteBaker, type SpriteBaker } from './atlas';
import { midBody, nearBody, type BodyMesh } from './body';
import { CrowdDirector } from './director';
import { createFlags } from './flags';
import { bodyMaterial, spriteMaterial } from './material';
import { allot, castPeople, seatPeople, type Cast, type Public } from './people';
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
  low: { near: 0, mid: 112, flags: 14, lights: 140, puffs: 0, cell: 36 },
  medium: { near: 0, mid: 660, flags: 34, lights: 260, puffs: 18, cell: 40 },
  high: { near: 250, mid: 900, flags: 52, lights: 420, puffs: 30, cell: 48 },
  ultra: { near: 440, mid: 1500, flags: 64, lights: 600, puffs: 42, cell: 48 },
};

/** Sprite cells drawn per frame until the atlas is complete, behind the splash screen. The far stands fill up when it is. */
const BAKE_PER_FRAME = 8;
/** A step this long means that somebody wants the finished picture now, s. */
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

/** Who sits in a stand that nobody has moved into yet. Forgotten with the stand. */
const seated = new WeakMap<SeatLayout, { tier: QualityTier; seats: SeatLayout; cast: Public }>();

/**
 * Seat the public ahead, a few hundred people between two pauses. The next `createCrowd` with the same seats and tier finds
 * them there; without this it does the same work in one go.
 */
export function* prepareCrowd(ground: SeatLayout, { tier }: QualitySettings): Generator<void, void> {
  const seats = allot(ground);
  yield;
  const cast = yield* seatPeople(seats, CROWD_BUDGET[tier]);
  spriteBaker(CROWD_BUDGET[tier].cell);
  yield;
  seated.set(ground, { tier, seats, cast });
}

/** The public of a stadium. */
class Crowd implements CrowdView {
  readonly object = new Group();
  private readonly director: CrowdDirector;
  private readonly uniforms: CrowdUniforms;
  private readonly tifo: Mesh;
  private readonly textures: Texture[] = [];
  private readonly baker: SpriteBaker;
  private readonly far: InstancedBufferGeometry;
  private readonly farCount: number;
  private baked = false;

  constructor(ground: SeatLayout, quality: QualitySettings, bus: EventBus) {
    this.object.name = 'crowd';
    const budget = CROWD_BUDGET[quality.tier];
    this.director = new CrowdDirector(bus);
    this.uniforms = crowdUniforms(this.director);
    const early = seated.get(ground);
    seated.delete(ground);
    const seats = early?.seats ?? allot(ground);
    const cast = early?.tier === quality.tier ? early.cast : castPeople(seats, budget);
    const body = bodyMaterial(this.uniforms);
    if (cast.near.count > 0) this.add(bodies(cast.near, nearBody()), body, 'crowd-near');
    if (cast.mid.count > 0) this.add(bodies(cast.mid, midBody()), body, 'crowd-mid');
    this.baker = spriteBaker(budget.cell);
    const { atlas } = this.baker;
    this.textures.push(spriteTexture(atlas, 'masks'), spriteTexture(atlas, 'relief'));
    this.far = sprites(cast.far);
    this.farCount = cast.far.count;
    this.far.instanceCount = 0;
    this.add(this.far, spriteMaterial(this.uniforms, this.textures[0]!, this.textures[1]!, atlas.rows, quality.msaa > 0), 'crowd-far');
    const fine = quality.tier !== 'low';
    this.tifo = createTifo(seats, this.uniforms);
    this.object.add(createFlags(seats, budget.flags, fine, this.uniforms), createSparks(seats, budget.lights, budget.puffs, this.uniforms), this.tifo);
    this.object.traverse((o) => { o.matrixAutoUpdate = false; });
  }

  setTeams(home: { primary: string; secondary: string }, away: { primary: string; secondary: string }): void {
    const kit = this.uniforms.uKit.value;
    [home.primary, home.secondary, away.primary, away.secondary].forEach((hex, i) => {
      const c = kit[i]!.set(hex);
      const top = Math.max(c.r, c.g, c.b);
      if (top > BRIGHTEST) c.multiplyScalar(BRIGHTEST / top);
    });
  }

  update(frame: FrameContext): void {
    const { director, uniforms: u } = this;
    if (!this.baked && this.baker.bake(frame.realDt >= SETTLE ? Infinity : BAKE_PER_FRAME)) {
      this.baked = true;
      this.far.instanceCount = this.farCount;
      for (const t of this.textures) t.needsUpdate = true;
    }
    director.update(frame.dt, frame.time, frame.pressure, frame.snapshot);
    u.uTime.value = frame.time;
    const ball = frame.snapshot?.ball.pos;
    // Without a kick people look around; with one, thousands of heads follow the same ball.
    u.uGaze.value.set(ball ? ball.x : 0, ball ? ball.z : 6, ball ? 1 : 0.55);
    u.uPhones.value = director.levels.phones;
    u.uFlashes.value = director.levels.flashes;
    u.uTifo.value = director.levels.tifo;
    u.uSmoke.value.set(director.smokeAt, director.smokeBy);
    this.tifo.visible = director.levels.tifo > 0;
  }

  dispose(): void {
    this.director.dispose();
    for (const t of this.textures) t.dispose();
    this.object.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as Material).dispose(); } });
    this.object.clear();
  }

  private add(geometry: InstancedBufferGeometry, material: Material, name: string): void {
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    this.object.add(mesh);
  }
}

/** Fill the seats of a stadium. */
export function createCrowd(seats: SeatLayout, quality: QualitySettings, bus: EventBus): CrowdView { return new Crowd(seats, quality, bus); }
