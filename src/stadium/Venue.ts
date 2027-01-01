import {
  DoubleSide, Group, Mesh, MeshStandardMaterial, NearestFilter, PlaneGeometry,
  type BufferGeometry, type CanvasTexture, type Material, type Texture, type Vector3,
} from 'three';
import type { QualitySettings } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import type { FrameContext, ScoreboardData, SeatLayout, StadiumView } from '../engine/viewContracts';
import { Hush } from '../lighting/hush';
import { LedBoards, type BoardRun } from './boards';
import { Banners, type Slogan } from './cloth';
import { createGoals } from './goal';
import { GrassField } from './grass';
import { airMaterial, fireMaterial, windMaterial } from './kit/air';
import { Batch } from './kit/Batch';
import { fenceMaterial } from './kit/fence';
import { createBaker, type BakedLight, type ShadeZone } from './kit/light';
import { MOSAIC, lampMaterial, practicalMaterial, seatMaterial, structureMaterial, venueUniforms, type VenueUniforms } from './kit/materials';
import { createHorizon, skylineMaterial, type SkylineTheme } from './kit/skyline';
import type { SeatSink } from './kit/stand';
import { canvas2d, canvasTexture, noiseTexture, turfTexture } from './kit/textures';
import { createWater, type WaterSpec } from './kit/water';
import { GiantScreens, type ScreenPlace } from './screens';
import { TURF_AREA, turfMaterial, turfUniforms, type TurfTheme } from './turf';

/** A part of the ground that is drawn (and culled) on its own. */
export interface Chunk { readonly solid: Batch; readonly seats: Batch }

/** What a theme builds with: batches, lamps to bake, seats, and the lists the venue turns into views. */
export interface Workshop {
  /** False on the cheapest tier: leave out what only a close look can see. */
  readonly rich: boolean;
  chunk(name: string): Chunk;
  readonly glow: Batch;
  readonly lamps: Batch;
  readonly glass: Batch;
  /** Chain-link sheets. */
  readonly fence: Batch;
  /** Cloth that flies in the wind. */
  readonly wind: Batch;
  /** Steam, smoke and glowing haze. */
  readonly air: Batch;
  /** Open fires. */
  readonly fire: Batch;
  readonly skyline: Batch;
  readonly banners: Banners;
  readonly sink: SeatSink;
  readonly lights: BakedLight[];
  readonly zones: ShadeZone[];
  readonly floodlights: Vector3[];
  readonly boards: BoardRun[];
  readonly screens: ScreenPlace[];
  /** Set it to flood part of the surroundings. */
  water: WaterSpec | null;
}

/** Identity of a venue. */
export interface VenueTheme {
  name: string;
  turf: TurfTheme;
  skyline: SkylineTheme;
  /** Colour of the floodlights. */
  lamp: string;
  steel: string;
  /** Colour of the rear frame of the goal. */
  goalFrame: string;
  slogans: readonly Slogan[];
  /** Paints the seats: one pixel per seat, one line per row. */
  mosaic(c: CanvasRenderingContext2D): void;
  /** Adds stand after stand; every `yield` is a place where the page may breathe. */
  build(shop: Workshop): Generator<void, void>;
}

type Disposable = { dispose(): void };

/** A ground that stands but does not listen yet: nothing in it knows the match, so it can be prepared ahead. */
export interface Assembly {
  readonly id: string;
  readonly tier: QualitySettings['tier'];
  readonly object: Group;
  readonly uniforms: VenueUniforms;
  readonly boards: LedBoards;
  readonly screens: GiantScreens;
  readonly banners: Banners;
  readonly grass: GrassField | null;
  readonly seats: SeatLayout;
  readonly floodlights: Vector3[];
  readonly trash: Disposable[];
  /** The boards were painted in a stand-in font, because the display faces had not arrived. */
  readonly draft: boolean;
}

/** Display faces of the boards, screens and banners. */
const FACES = ['italic 900 64px Kanit', 'italic 800 64px Kanit', "700 64px 'Barlow Condensed'"] as const;
/** Asked with a letter: an empty request asks for a space, which brings every alphabet of the face. */
const facesReady = (): boolean => FACES.every((f) => document.fonts.check(f, 'A'));

/** Painted once and shared by every ground: noise, and the blades of grass of the current detail level. */
const painted: { noise: Texture | null; turf: Texture | null; size: number } = { noise: null, turf: null, size: 0 };

function sharedNoise(): Texture { return (painted.noise ??= noiseTexture()); }

function sharedTurf(size: number): Texture {
  if (!painted.turf || painted.size !== size) {
    painted.turf?.dispose();
    painted.turf = turfTexture(size);
    painted.size = size;
  }
  return painted.turf;
}

/** The game is over: let go of what the grounds shared. */
export function releasePainted(): void {
  painted.noise?.dispose();
  painted.turf?.dispose();
  painted.noise = painted.turf = null;
  painted.size = 0;
}

/**
 * Build a ground from a theme: static architecture, pitch, goals, boards and screens. Runs in small steps, so that whoever
 * drives it decides how long the page may be busy at a time.
 */
export function* assemble(id: string, theme: VenueTheme, quality: QualitySettings): Generator<void, Assembly> {
  const object = new Group(), trash: Disposable[] = [];
  // Asked before the first letter: a face that arrives half way leaves some of them in the stand-in font.
  const draft = !facesReady();
  const own = <T extends Disposable>(x: T): T => { trash.push(x); return x; };
  const add = (geometry: BufferGeometry, material: Material, name: string): Mesh => {
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    object.add(mesh);
    return mesh;
  };
  object.name = `stadium-${id}`;
  const rich = quality.tier !== 'low';
  const uniforms = venueUniforms(sharedNoise());
  yield;
  const banners = own(new Banners(theme.slogans, uniforms));
  yield;

  const chunks = new Map<string, Chunk>();
  const shop: Workshop = {
    rich, glow: new Batch(), lamps: new Batch(), glass: new Batch(), fence: new Batch(), wind: new Batch(), air: new Batch(), fire: new Batch(), skyline: new Batch(), banners,
    sink: { data: [], sector: [] }, lights: [], zones: [], floodlights: [], boards: [], screens: [], water: null,
    chunk: (name) => {
      let c = chunks.get(name);
      if (!c) chunks.set(name, (c = { solid: new Batch(), seats: new Batch() }));
      return c;
    },
  };
  yield* theme.build(shop);
  const furniture = shop.chunk('furniture').solid;
  const boards = own(new LedBoards(furniture, shop.boards, uniforms));
  yield;
  const screens = own(new GiantScreens(furniture, shop.screens, uniforms, theme.name, theme.steel));

  const bake = createBaker(shop.lights, shop.zones);
  const structure = own(structureMaterial(uniforms, quality.tier === 'high' || quality.tier === 'ultra'));
  const chairs = own(seatMaterial(uniforms, own(paintMosaic(theme))));
  for (const [name, c] of chunks) {
    if (c.solid.vertices > 0) add(c.solid.build(bake), structure, `structure-${name}`).receiveShadow = true;
    yield;
    if (c.seats.vertices > 0) add(c.seats.build(bake), chairs, `seats-${name}`);
    yield;
  }
  add(shop.glow.build(), own(practicalMaterial(uniforms)), 'practicals');
  add(shop.lamps.build(), own(lampMaterial(uniforms, theme.lamp)), 'lamps');
  add(shop.skyline.build(), own(skylineMaterial(uniforms, theme.skyline)), 'skyline');
  const horizon = createHorizon(uniforms, theme.skyline);
  trash.push(horizon.material);
  object.add(horizon);
  if (shop.water) {
    const water = createWater(uniforms, shop.water);
    trash.push(water.material);
    object.add(water);
  }
  if (shop.glass.vertices > 0) {
    const glass = own(new MeshStandardMaterial({ color: '#a8c6d6', transparent: true, opacity: 0.2, roughness: 0.08, metalness: 0, side: DoubleSide, depthWrite: false }));
    add(shop.glass.build(), glass, 'glass').renderOrder = 1;
  }
  if (shop.fence.vertices > 0) add(shop.fence.build(bake), own(fenceMaterial(uniforms)), 'fence').renderOrder = 1;
  if (shop.wind.vertices > 0) add(shop.wind.build(bake), own(windMaterial(uniforms)), 'wind');
  if (shop.fire.vertices > 0) add(shop.fire.build(), own(fireMaterial(uniforms)), 'fire');
  if (shop.air.vertices > 0) {
    const air = add(shop.air.build(), own(airMaterial(uniforms)), 'air');
    // The cards turn in the shader, so their bounds say nothing.
    air.frustumCulled = false;
    air.renderOrder = 1;
  }
  yield;
  object.add(banners.build(bake), boards.mesh, screens.mesh);
  yield;

  const blades = sharedTurf(rich ? 1024 : 512);
  yield;
  const turf = turfUniforms(uniforms, blades, theme.turf, quality.grassBlades > 0);
  const { halfWidth, near, far } = TURF_AREA;
  const field = new PlaneGeometry(halfWidth * 2, far - near).rotateX(-Math.PI / 2).translate(0, 0, (near + far) / 2);
  add(field, own(turfMaterial(turf)), 'pitch').receiveShadow = true;
  const grass = quality.grassBlades > 0 ? own(new GrassField(quality.grassBlades, turf)) : null;
  if (grass) object.add(grass.mesh);
  yield;
  const goals = createGoals(uniforms, rich ? 28 : 14, theme.goalFrame);
  trash.push(goals.geometry, goals.material);
  object.add(goals);

  const seats: SeatLayout = { data: Float32Array.from(shop.sink.data), sector: Uint8Array.from(shop.sink.sector), count: shop.sink.sector.length };
  // Nothing here moves: spare the renderer from rebuilding matrices.
  object.traverse((o) => { o.matrixAutoUpdate = false; });
  return { id, tier: quality.tier, object, uniforms, boards, screens, banners, grass, seats, floodlights: shop.floodlights, trash, draft };
}

/** The view of a finished assembly: listens to the match and moves what moves. */
export class Venue implements StadiumView {
  readonly object: Group;
  readonly seats: SeatLayout;
  readonly floodlights: Vector3[];
  private readonly uniforms: VenueUniforms;
  private readonly trash: Disposable[];
  private readonly boards: LedBoards;
  private readonly screens: GiantScreens;
  private readonly banners: Banners;
  private readonly grass: GrassField | null;
  /** The venue hears the bus, so it steps the hush that crowd and lights share. */
  private readonly hush: Hush;
  private gone = false;

  constructor(built: Assembly, bus: EventBus) {
    this.object = built.object;
    this.seats = built.seats;
    this.floodlights = built.floodlights;
    this.uniforms = built.uniforms;
    this.boards = built.boards;
    this.screens = built.screens;
    this.banners = built.banners;
    this.grass = built.grass;
    this.trash = built.trash;
    this.boards.listen(bus);
    this.hush = new Hush(bus);
    this.trash.push(this.hush);
    if (built.draft) void this.refreshFonts();
  }

  setScoreboard(data: ScoreboardData): void {
    this.boards.setData(data);
    this.screens.setData(data);
  }

  /** Output of the floods, 0..1. `dark` puts out the house too: only the ceremony of the champions asks for it. */
  setPower(level: number, dark = false): void {
    this.uniforms.uLamp.value = level;
    // The house lights are on before the floods: a ground is never pitch black.
    this.uniforms.uHouse.value = dark ? 0.06 : 0.4 + 0.6 * level;
    this.uniforms.uLed.value = Math.min(1, Math.max(0, level * 1.6 - 0.3));
  }

  update(frame: FrameContext): void {
    this.uniforms.uTime.value = frame.time;
    this.hush.update(frame);
    this.boards.update(frame.realDt);
    this.grass?.update(frame);
  }

  dispose(): void {
    this.gone = true;
    for (const t of this.trash) t.dispose();
    this.object.traverse((o) => { if (o instanceof Mesh) (o.geometry as BufferGeometry).dispose(); });
    this.object.clear();
  }

  /** Canvases are painted at once with whatever font exists and again when the display faces have loaded. */
  private async refreshFonts(): Promise<void> {
    await Promise.allSettled(FACES.map((f) => document.fonts.load(f, 'A')));
    if (this.gone) return;
    this.boards.paint();
    this.screens.paint();
    this.banners.paint();
  }
}

/** Seat colours as a tiny texture: one texel per seat. */
function paintMosaic(theme: VenueTheme): Texture {
  const c = canvas2d(MOSAIC.width, MOSAIC.height);
  theme.mosaic(c);
  const t: CanvasTexture = canvasTexture(c);
  t.magFilter = t.minFilter = NearestFilter;
  t.generateMipmaps = false;
  // Row 0 of the canvas is row 0 of the ground.
  t.flipY = false;
  return t;
}
