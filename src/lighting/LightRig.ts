import {
  Color, DirectionalLight, FogExp2, Group, HemisphereLight, MathUtils, SpotLight, Vector3, type Object3D, type Scene, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import { setCharacterRim } from '../characters';
import type { QualitySettings } from '../core/contracts';
import type { FrameContext, LightRig } from '../engine/viewContracts';
import { bounceUniform } from '../shaders/bounce';
import { hushUniform } from '../shaders/hush';
import { sceneAir } from '../shaders/air';
import { sceneLook } from '../shaders/look';
import { bakeSurfaces } from '../shaders/surface';
import { PLINTH } from '../ceremony/marks';
import { skyLight } from '../effects/programme';
import { calm } from '../effects/calm';
import { Atmosphere } from './atmosphere';
import { lightAt, LIT_FROM, party, type Show } from './ceremony';
import { CrossShadows } from './crossShadows';
import { Dust } from './dust';
import { bakeEnvironment, Photographer } from './environment';
import { setTowers } from './power';
import { LEVEL as L, MOODS, packMood, WARMTH, type LightPreset, type Mood, type RigFrame } from './presets';
import { Sky } from './sky';

/** The key and what it lights, m. */
const KEY = {
  from: new Vector3(-19, 22, 17), at: new Vector3(0, 0.4, 5.2),
  /** Where it goes for portraits: low and in front, so that chins, eye sockets and the cup catch it. */
  low: new Vector3(-12, 8, 24),
  /** Distance at which its light is spent there, m. */
  portrait: 46,
  /** Radius of the pool of light and of the part of it that has a sharp shadow map. */
  pool: 24, shadow: 14, penumbra: 0.7,
} as const;
/** Soft share of the cones behind the goal, and distance at which they are spent, m: the far stand is not their business. */
const BACK_PENUMBRA = 0.65, BACK_RANGE = 158;
/** Share of the light of one tower that a portrait takes away. */
const SPLIT = 0.9;
/** What the key looks at during the ceremony of the champions: the cup on its plinth. */
const CUP = new Vector3(PLINTH.x, 1.3, PLINTH.z);
/** Light of the party on the public, as a share of what the pitch sends them, and of an open shell on the stands and on everything. */
const PARTY_BOUNCE = 1.5, SHELL_BOUNCE = 1.5, SHELL_HOUSE = 0.35;
/** How golden the lamps of the ceremony get at most. */
const GILD = 0.6;
/** Seconds to settle into a new mood. */
const MOOD_TIME = 0.4;
/** How much a held breath closes the frame. */
const HUSH_FRAME = 0.18;
/** Share of the light of the pitch that the stands get while the show is on: house lights and roar do the rest, the goal stays first. */
const BOUNCE_SHOW = 0.4;
/** House lights that never go out: walkways, exits, city. */
const HOUSE_FLOOR = 0.3;
/** Share of the total light that each cross shadow takes away at full power. */
const CROSS = [0.5, 0.42, 0.3] as const;

/** Light of a venue: four towers condensed into a shadowed key, two back lights and a soft flood, plus the air they shine through. */
export class NightRig implements LightRig {
  readonly object = new Group();
  private readonly key: SpotLight;
  private readonly left: SpotLight;
  private readonly right: SpotLight;
  private readonly flood: DirectionalLight;
  private readonly bounce: HemisphereLight;
  private readonly fog: FogExp2;
  private readonly sky: Sky;
  private readonly atmosphere: Atmosphere;
  private readonly dust: Dust | null;
  private readonly shadows: CrossShadows;
  /** From the towers behind the goal to the point they aim at, m. */
  private readonly backReach: number;
  private readonly keyColor: Color;
  private readonly leftColor: Color;
  private readonly rightColor: Color;
  /** Colour the air leans towards. */
  private readonly tint = new Color();
  private readonly gold = new Color(WARMTH.gold);
  private readonly ice = new Color(WARMTH.ice);
  private readonly floodColor: Color;
  private readonly haze: Color;
  private readonly pitchColor: Color;
  private readonly rimColor: Color;
  /** Edge light of this frame, strength included. */
  private readonly rimNow = new Color();
  /** Direction of the stylised edge on the footballers, always from the towers behind them. */
  private readonly rimFrom = new Vector3(0, 0.6, -1);
  private readonly now = packMood(MOODS.menu);
  private target = packMood(MOODS.menu);
  private readonly frame: RigFrame = { time: 0, towers: 1, lit: 1, quiet: 0, air: 1, flare: 1, lean: 0, sky: 1, dust: 1, beams: 0, fan: 0, solo: 0 };
  /** Light of the ceremony in this frame. */
  private readonly show: Show = { focus: 0, solo: 0, beams: 0, fan: 0, stands: 0, gild: 0, blackout: false, breath: 0 };
  /** The ceremony is on. */
  private crowned = false;
  /** The lamps are out for the lift of the cup. */
  private out = false;
  /** Light of the shells over the roofs, 0..1. */
  private shells = 0;
  private readonly glow = new Color();
  private power = 1;
  /** Roar of the ground, 0..1. */
  private swell = 0;
  /** Tower that is left alone for a portrait: 1 = the one at the left of the goal, -1 = the other. */
  private lone = 1;
  private scene: Scene | null = null;
  /** Toy surroundings, and the picture that the ground has taken of itself. */
  private env: WebGLRenderTarget | null = null;
  private photo: WebGLRenderTarget | null = null;
  private readonly photoSize: number;
  private photographer: Photographer | null = null;

  constructor(private readonly preset: LightPreset, private readonly floodlights: readonly Vector3[], quality: QualitySettings, private readonly lamps?: (level: number, dark: boolean) => void) {
    this.object.name = 'lights';
    this.photoSize = quality.environmentSize;
    const reach = KEY.from.distanceTo(KEY.at);
    this.key = new SpotLight('#ffffff', 1, 0, Math.atan(KEY.pool / reach), KEY.penumbra, 0);
    this.key.position.copy(KEY.from);
    this.key.target.position.copy(KEY.at);
    this.key.castShadow = quality.shadowMapSize > 0;
    const { shadow } = this.key;
    shadow.mapSize.setScalar(quality.shadowMapSize);
    // The pool changes with the mood, the shadow map does not: its texels never move.
    shadow.camera.near = 8;
    shadow.camera.far = 60;
    // Skin is lit past the terminator, where a thin ear meets the back of itself in the map: the offset has to come from
    // the depth bias (about 3 cm here), and a large normal bias would push those points deeper into their own shadow.
    shadow.bias = -0.0003;
    shadow.normalBias = 0.004;
    shadow.radius = quality.tier === 'low' ? 1.4 : (2.1 * quality.shadowMapSize) / 2048;
    this.keyColor = new Color(preset.key.color);

    const home = floodlights.filter((f) => f.z < 0), a = home[0] ?? new Vector3(-34, 22, -15), b = home[1] ?? new Vector3(34, 22, -15);
    this.left = new SpotLight(preset.left.color, 1, BACK_RANGE, 1, BACK_PENUMBRA, 0);
    this.leftColor = new Color(preset.left.color);
    this.rightColor = new Color(preset.right.color);
    this.left.position.copy(a);
    this.right = new SpotLight(preset.right.color, 1, BACK_RANGE, 1, BACK_PENUMBRA, 0);
    this.right.position.copy(b);
    this.left.target = this.right.target = this.key.target;
    this.backReach = a.distanceTo(KEY.at);
    this.flood = new DirectionalLight(preset.flood.color, 1);
    this.floodColor = new Color(preset.flood.color);
    this.flood.position.set(2, 30, 6);
    this.bounce = new HemisphereLight(preset.bounce.sky, preset.bounce.ground, 1);
    this.object.add(this.key, this.key.target, this.left, this.right, this.flood, this.bounce);

    this.haze = new Color(preset.haze.color);
    this.fog = new FogExp2(this.haze.getHex(), preset.haze.density);
    this.rimColor = new Color(preset.rim.color);
    this.pitchColor = new Color(preset.pitch.color);
    this.sky = new Sky(preset);
    const rich = quality.tier !== 'low';
    this.atmosphere = new Atmosphere(preset, floodlights, rich);
    this.dust = rich ? new Dust(preset, floodlights, Math.round(quality.particles * 0.5)) : null;
    this.shadows = new CrossShadows(new Color('#0a1a26'));
    this.object.add(this.sky.mesh, this.atmosphere.mesh, this.shadows.mesh);
    if (this.dust) this.object.add(this.dust.points);
    sceneLook.lift.set(preset.grade.lift);
    sceneLook.shadows.set(preset.grade.shadows);
    sceneLook.highlights.set(preset.grade.highlights);
  }

  apply(scene: Scene, renderer: WebGLRenderer): void {
    this.scene = scene;
    // The sky dome covers everything that is empty.
    scene.background = null;
    scene.fog = this.fog;
    this.env?.dispose();
    this.photo?.dispose();
    this.photo = null;
    this.photographer?.dispose();
    this.photographer = null;
    bakeSurfaces(renderer);
    this.env = bakeEnvironment(renderer, this.preset, this.floodlights);
    scene.environment = this.env.texture;
    this.light(0);
  }

  capture(scene: Scene, renderer: WebGLRenderer, only: Object3D): boolean {
    if (!this.env) return true;
    this.photographer ??= new Photographer(renderer, this.photoSize);
    const { environment, environmentIntensity } = scene;
    scene.environment = this.env.texture;
    scene.environmentIntensity = this.preset.env.intensity;
    // Halos and dust belong to the lens, not to the place.
    const hidden: Object3D[] = scene.children.filter((o) => o !== only);
    hidden.push(this.atmosphere.mesh, this.shadows.mesh);
    if (this.dust) hidden.push(this.dust.points);
    const next = this.photographer.step(scene, hidden);
    scene.environment = environment;
    scene.environmentIntensity = environmentIntensity;
    if (!next) return false;
    this.photographer.dispose();
    this.photographer = null;
    // The painted surroundings stay.
    if (next === 'spoilt') return true;
    this.photo?.dispose();
    this.photo = next;
    scene.environment = next.texture;
    this.surroundings();
    return true;
  }

  setMood(mood: Mood, cut = false, side: 1 | -1 = 1): void {
    this.lone = side;
    this.target = packMood(MOODS[mood]);
    if (cut) this.now.set(this.target);
  }

  setPower(level: number): void { this.power = MathUtils.clamp(level, 0, 1); }

  update(frame: FrameContext): void {
    const k = 1 - Math.exp(-frame.realDt / MOOD_TIME);
    const { now, target } = this;
    const t = frame.ceremony ?? null;
    if (t !== null && t >= LIT_FROM) this.celebrate(t);
    else {
      if (this.crowned) this.leave();
      for (let i = 0; i < now.length; i++) now[i] = now[i]! + (target[i]! - now[i]!) * k;
    }
    this.aimRim(frame.camera.matrixWorld.elements);
    this.light(frame.time);
    if (this.scene) this.shadows.update(this.scene, frame.realDt);
  }

  dispose(): void {
    party.on = false;
    this.env?.dispose();
    this.photo?.dispose();
    this.photographer?.dispose();
    this.scene = null;
    for (const l of [this.key, this.left, this.right, this.flood, this.bounce]) l.dispose();
    this.sky.dispose();
    this.atmosphere.dispose();
    this.dust?.dispose();
    this.shadows.dispose();
  }

  /** Light of a second of the champions' song. */
  private celebrate(t: number): void {
    const { show } = this;
    this.crowned = true;
    lightAt(t, calm.on, this.now, show);
    this.shells = calm.on ? 0 : skyLight(t);
    party.on = true; party.breath = show.breath; party.calm = calm.on;
    this.switch(show.blackout);
  }

  /** The ceremony is over, at whatever second: back to the mood that is asked for. */
  private leave(): void {
    const { show } = this;
    this.crowned = false;
    this.shells = 0;
    show.focus = show.solo = show.beams = show.fan = show.stands = show.gild = show.breath = 0;
    show.blackout = false;
    party.on = false; party.breath = 0;
    this.switch(false);
  }

  /** Every lamp, board and screen of the ground goes out, or on again. At once: on the way a cold lamp stutters. */
  private switch(out: boolean): void {
    if (out === this.out) return;
    this.out = out;
    this.lamps?.(out ? 0 : this.power, out);
  }

  /**
   * There is a tower in every corner, so whatever the camera looks at has one behind it. The edge goes on the side the key
   * leaves dark: bright grass and stands stay on one side of the body, the cool line on the other.
   */
  private aimRim(camera: readonly number[]): void {
    const rx = camera[0]!, rz = camera[2]!, length = Math.sqrt(rx * rx + rz * rz) || 1;
    const kx = this.key.position.x - KEY.at.x, kz = this.key.position.z - KEY.at.z;
    const side = MathUtils.clamp((-4 * (kx * rx + kz * rz)) / (length * Math.sqrt(kx * kx + kz * kz)), -1, 1);
    // The horizontal forward of the camera is its right vector turned a quarter.
    this.rimFrom.set((rx * side * 0.82 + rz * 0.3) / length, 0.46, (rz * side * 0.82 - rx * 0.3) / length).normalize();
  }

  /** Everything that depends on mood and power, in small steps: numbers travel in `frame`. */
  private light(time: number): void {
    const { frame: f, now: m } = this, t = this.atmosphere.towers;
    setTowers(t, this.out ? 0 : this.power, time);
    const all = (t.x + t.y + t.z + t.w) / 4;
    // The roar is a swell, not a strobe: it is safe for photosensitive players.
    const hush = hushUniform.value, swell = this.swell = Math.max(0, -hush);
    f.time = time;
    f.towers = all;
    f.lit = HOUSE_FLOOR + (1 - HOUSE_FLOOR) * all;
    f.quiet = Math.max(0, hush);
    f.air = m[L.air]! * (1 + 0.7 * swell);
    f.flare = m[L.bloom]! * (1 + 0.5 * swell);
    f.lean = Math.max(Math.abs(m[L.warmth]!) * 0.45, m[L.club]! * 0.4);
    f.sky = all * (0.75 + 0.25 * m[L.house]!) + this.shells * 0.5;
    f.dust = all * m[L.air]!;
    f.beams = this.show.beams * (1 + 0.35 * this.show.breath);
    f.fan = this.show.fan;
    f.solo = this.show.solo;
    this.front();
    this.back();
    this.surroundings();
    this.sky.update(f);
    this.breathe();
    this.atmosphere.update(f, this.tint);
    this.dust?.update(f);
    this.grade();
  }

  /** The key, and what the grass under it sends back to the stands. */
  private front(): void {
    const { key, preset, now: m } = this, t = this.atmosphere.towers;
    this.tint.copy(m[L.warmth]! > 0 ? this.gold : this.ice);
    key.color.copy(this.keyColor).lerp(this.tint, Math.abs(m[L.warmth]!) * 0.6);
    key.intensity = preset.key.intensity * m[L.key]! * Math.max((t.z + t.w) / 2, this.show.solo);
    key.target.position.copy(KEY.at).lerp(CUP, this.show.focus);
    key.position.copy(KEY.from).lerp(KEY.low, m[L.front]!);
    // A lamp in front of the subject must not flatten the stand behind it.
    key.distance = KEY.portrait / Math.max(m[L.front]!, 0.02);
    const reach = key.position.distanceTo(key.target.position);
    key.angle = Math.atan((KEY.pool * m[L.pool]!) / reach);
    key.shadow.focus = Math.atan(KEY.shadow / reach) / key.angle;
    bounceUniform.value.copy(this.pitchColor).multiplyScalar(preset.pitch.intensity * Math.sqrt(m[L.key]! * m[L.pool]!) * ((t.z + t.w) / 2) * (BOUNCE_SHOW + (1 - BOUNCE_SHOW) * this.frame.quiet));
    const glad = this.show.stands * PARTY_BOUNCE * (0.9 + 0.1 * this.show.breath) + this.shells * SHELL_BOUNCE;
    if (glad > 0) bounceUniform.value.add(this.glow.copy(this.gold).lerp(sceneLook.accent, 0.45).multiplyScalar(glad));
  }

  /** The towers behind the goal. During a celebration they and their rays lean towards the colour of whoever has scored. */
  private back(): void {
    const { left, right, preset, now: m } = this, t = this.atmosphere.towers, burst = 1 + 0.35 * this.swell, one = SPLIT * m[L.split]!;
    left.color.copy(this.leftColor).lerp(sceneLook.accent, m[L.club]! * 0.16);
    right.color.copy(this.rightColor).lerp(sceneLook.accent, m[L.club]! * 0.16);
    const { gild } = this.show;
    if (gild > 0) { left.color.lerp(this.gold, GILD * gild); right.color.lerp(this.gold, GILD * gild); }
    this.tint.lerp(sceneLook.accent, m[L.club]!);
    left.intensity = preset.left.intensity * m[L.back]! * t.x * burst * (1 - (this.lone > 0 ? 0 : one));
    right.intensity = preset.right.intensity * m[L.back]! * t.y * burst * (1 - (this.lone > 0 ? one : 0));
    left.angle = right.angle = Math.atan(m[L.spread]! / this.backReach);
    this.shadows.setLight(0, left.position, CROSS[0] * t.x);
    this.shadows.setLight(1, right.position, CROSS[1] * t.y);
    this.shadows.setLight(2, this.fourth, CROSS[2] * t.w);
  }

  /** Soft light without a direction, haze and the edge on the footballers. */
  private surroundings(): void {
    const { preset, now: m, frame: f } = this, all = f.towers, house = m[L.house]!;
    this.flood.color.copy(this.floodColor).lerp(this.gold, GILD * this.show.gild);
    this.flood.intensity = preset.flood.intensity * (house + SHELL_HOUSE * this.shells) * all;
    this.bounce.intensity = preset.bounce.intensity * (0.3 + 0.7 * house) * (1 + 2.4 * m[L.front]!) * f.lit;
    this.fog.color.copy(this.haze).lerp(this.glow.copy(this.gold).multiplyScalar(0.14), 0.35 * this.show.gild).multiplyScalar((0.5 + 0.5 * house) * (0.35 + 0.65 * all));
    if (this.scene) this.scene.environmentIntensity = (this.photo ? preset.env.photo : preset.env.intensity) * (0.4 + 0.6 * house) * (0.2 + 0.8 * all);
    this.rimNow.copy(this.rimColor).multiplyScalar(preset.rim.intensity * m[L.rim]! * (0.15 + 0.85 * all));
    setCharacterRim(this.rimNow, 1, this.rimFrom);
  }

  /** The air and the key as the screen-space passes need them. */
  private breathe(): void {
    const { frame: f, preset: { air } } = this, t = this.atmosphere.towers, a = sceneAir;
    a.key.copy(this.key.position);
    for (let i = 0; i < 4; i++) {
      const at = this.floodlights[i];
      if (at) a.lamps[i]!.set(at.x, at.y, at.z, t.getComponent(i)); else a.lamps[i]!.w = 0;
    }
    a.glow.set(this.preset.beams.color).lerp(this.tint, f.lean).multiplyScalar(air.glow * f.air);
    a.haze.copy(this.fog.color).multiplyScalar(air.haze);
    a.density = air.density * (0.6 + 0.4 * f.air);
    a.height = air.height;
    a.damp = air.damp;
  }

  /** What the post pipeline multiplies into its parameters. */
  private grade(): void {
    const { now: m, swell } = this, g = this.preset.grade;
    sceneLook.exposure = g.exposure * m[L.exposure]! * (1 + 0.1 * swell);
    sceneLook.saturation = g.saturation * m[L.saturation]!;
    sceneLook.contrast = g.contrast * m[L.contrast]!;
    sceneLook.vignette = m[L.vignette]! * (1 + HUSH_FRAME * this.frame.quiet);
    sceneLook.bloom = m[L.bloom]! * (1 + 0.6 * swell);
  }

  /** The far tower that the key does not stand for. */
  private readonly fourth = new Vector3(20, 22, 21);
}
