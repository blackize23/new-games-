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
  slogans: readonly Slogan[];
  /** Paints the seats: one pixel per seat, one line per row. */
  mosaic(c: CanvasRenderingContext2D): void;
  build(shop: Workshop): void;
}

type Disposable = { dispose(): void };

/** A complete ground built from a theme: static architecture, pitch, goals, boards, screens and power. */
export class Venue implements StadiumView {
  readonly object = new Group();
  readonly seats: SeatLayout;
  readonly floodlights: Vector3[];
  private readonly uniforms: VenueUniforms;
  private readonly trash: Disposable[] = [];
  private readonly boards: LedBoards;
  private readonly screens: GiantScreens;
  private readonly banners: Banners;
  private readonly grass: GrassField | null;
  /** The venue hears the bus, so it steps the hush that crowd and lights share. */
  private readonly hush: Hush;
  private gone = false;

  constructor(id: string, theme: VenueTheme, quality: QualitySettings, bus: EventBus) {
    this.object.name = `stadium-${id}`;
    const rich = quality.tier !== 'low';
    this.hush = this.own(new Hush(bus));
    const noise = this.own(noiseTexture());
    this.uniforms = venueUniforms(noise);
    this.banners = this.own(new Banners(theme.slogans, this.uniforms));

    const chunks = new Map<string, Chunk>();
    const shop: Workshop = {
      rich, glow: new Batch(), lamps: new Batch(), glass: new Batch(), fence: new Batch(), skyline: new Batch(), banners: this.banners,
      sink: { data: [], sector: [] }, lights: [], zones: [], floodlights: [], boards: [], screens: [], water: null,
      chunk: (name) => {
        let c = chunks.get(name);
        if (!c) chunks.set(name, (c = { solid: new Batch(), seats: new Batch() }));
        return c;
      },
    };
    theme.build(shop);
    const furniture = shop.chunk('furniture').solid;
    this.boards = this.own(new LedBoards(furniture, shop.boards, this.uniforms, bus));
    this.screens = this.own(new GiantScreens(furniture, shop.screens, this.uniforms, theme.name, theme.steel));

    const bake = createBaker(shop.lights, shop.zones);
    const structure = this.own(structureMaterial(this.uniforms));
    const chairs = this.own(seatMaterial(this.uniforms, this.own(paintMosaic(theme))));
    for (const [name, c] of chunks) {
      if (c.solid.vertices > 0) this.add(c.solid.build(bake), structure, `structure-${name}`).receiveShadow = true;
      if (c.seats.vertices > 0) this.add(c.seats.build(bake), chairs, `seats-${name}`);
    }
    this.add(shop.glow.build(), this.own(practicalMaterial(this.uniforms)), 'practicals');
    this.add(shop.lamps.build(), this.own(lampMaterial(this.uniforms, theme.lamp)), 'lamps');
    this.add(shop.skyline.build(), this.own(skylineMaterial(this.uniforms, theme.skyline)), 'skyline');
    const horizon = createHorizon(this.uniforms, theme.skyline);
    this.trash.push(horizon.material);
    this.object.add(horizon);
    if (shop.water) {
      const water = createWater(this.uniforms, shop.water);
      this.trash.push(water.material);
      this.object.add(water);
    }
    if (shop.glass.vertices > 0) {
      const glass = this.own(new MeshStandardMaterial({ color: '#a8c6d6', transparent: true, opacity: 0.2, roughness: 0.08, metalness: 0, side: DoubleSide, depthWrite: false }));
      this.add(shop.glass.build(), glass, 'glass').renderOrder = 1;
    }
    if (shop.fence.vertices > 0) this.add(shop.fence.build(bake), this.own(fenceMaterial(this.uniforms)), 'fence').renderOrder = 1;
    this.object.add(this.banners.build(bake), this.boards.mesh, this.screens.mesh);

    const blades = this.own(turfTexture(rich ? 1024 : 512));
    const turf = turfUniforms(this.uniforms, blades, theme.turf, quality.grassBlades > 0);
    const { halfWidth, near, far } = TURF_AREA;
    const field = new PlaneGeometry(halfWidth * 2, far - near).rotateX(-Math.PI / 2).translate(0, 0, (near + far) / 2);
    this.add(field, this.own(turfMaterial(turf)), 'pitch').receiveShadow = true;
    this.grass = quality.grassBlades > 0 ? this.own(new GrassField(quality.grassBlades, turf)) : null;
    if (this.grass) this.object.add(this.grass.mesh);
    const goals = createGoals(this.uniforms, rich ? 28 : 14);
    this.trash.push(goals.geometry, goals.material);
    this.object.add(goals);

    this.floodlights = shop.floodlights;
    this.seats = { data: Float32Array.from(shop.sink.data), sector: Uint8Array.from(shop.sink.sector), count: shop.sink.sector.length };
    // Nothing here moves: spare the renderer from rebuilding matrices.
    this.object.traverse((o) => { o.matrixAutoUpdate = false; });
    void this.refreshFonts();
  }

  setScoreboard(data: ScoreboardData): void {
    this.boards.setData(data);
    this.screens.setData(data);
  }

  setPower(level: number): void {
    this.uniforms.uLamp.value = level;
    // The house lights are on before the floods: a ground is never pitch black.
    this.uniforms.uHouse.value = 0.4 + 0.6 * level;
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

  private own<T extends Disposable>(x: T): T { this.trash.push(x); return x; }

  private add(geometry: BufferGeometry, material: Material, name: string): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    this.object.add(mesh);
    return mesh;
  }

  /** Canvases are painted at once with whatever font exists and again when the display face has loaded. */
  private async refreshFonts(): Promise<void> {
    const faces = ["italic 900 64px Kanit", "italic 800 64px Kanit", "700 64px 'Barlow Condensed'"];
    if (faces.every((f) => document.fonts.check(f))) return;
    await Promise.allSettled(faces.map((f) => document.fonts.load(f)));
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
