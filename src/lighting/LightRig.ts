import {
  Color, DirectionalLight, FogExp2, Group, HemisphereLight, MathUtils, SpotLight, Vector3, type Scene, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import { setCharacterRim } from '../characters';
import type { QualitySettings } from '../core/contracts';
import type { FrameContext, LightRig } from '../engine/viewContracts';
import { hushUniform } from '../shaders/hush';
import { sceneLook } from '../shaders/look';
import { Atmosphere } from './atmosphere';
import { CrossShadows } from './crossShadows';
import { Dust } from './dust';
import { bakeEnvironment } from './environment';
import { towerOutput } from './power';
import { LEVEL as L, MOODS, packMood, WARMTH, type LightPreset, type Mood } from './presets';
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
/** Seconds to settle into a new mood. */
const MOOD_TIME = 0.4;
/** Share of the shafts and the mist that a held breath takes away, and how much it closes the frame. */
const HUSH_AIR = 0.5, HUSH_FRAME = 0.18;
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
  private readonly haze: Color;
  private readonly rimColor: Color;
  /** Direction of the stylised edge on the footballers, always from the towers behind them. */
  private readonly rimFrom = new Vector3(0, 0.6, -1);
  private readonly now = packMood(MOODS.menu);
  private target = packMood(MOODS.menu);
  private power = 1;
  private scene: Scene | null = null;
  private env: WebGLRenderTarget | null = null;

  constructor(private readonly preset: LightPreset, private readonly floodlights: readonly Vector3[], quality: QualitySettings) {
    this.object.name = 'lights';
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
    this.flood.position.set(2, 30, 6);
    this.bounce = new HemisphereLight(preset.bounce.sky, preset.bounce.ground, 1);
    this.object.add(this.key, this.key.target, this.left, this.right, this.flood, this.bounce);

    this.haze = new Color(preset.haze.color);
    this.fog = new FogExp2(this.haze.getHex(), preset.haze.density);
    this.rimColor = new Color(preset.rim.color);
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
    this.env = bakeEnvironment(renderer, this.preset, this.floodlights);
    scene.environment = this.env.texture;
    this.light(0);
  }

  setMood(mood: Mood): void { this.target = packMood(MOODS[mood]); }

  setPower(level: number): void { this.power = MathUtils.clamp(level, 0, 1); }

  update(frame: FrameContext): void {
    const k = 1 - Math.exp(-frame.realDt / MOOD_TIME);
    const { now, target } = this;
    for (let i = 0; i < now.length; i++) now[i] = now[i]! + (target[i]! - now[i]!) * k;
    this.aimRim(frame.camera.matrixWorld.elements);
    this.light(frame.time);
    if (this.scene) this.shadows.update(this.scene, frame.realDt);
  }

  dispose(): void {
    this.env?.dispose();
    this.scene = null;
    for (const l of [this.key, this.left, this.right, this.flood, this.bounce]) l.dispose();
    this.sky.dispose();
    this.atmosphere.dispose();
    this.dust?.dispose();
    this.shadows.dispose();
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

  /** Everything that depends on mood and power. */
  private light(time: number): void {
    const { preset, now: m } = this;
    // The roar is a swell, not a strobe: it is safe for photosensitive players.
    const quiet = Math.max(0, hushUniform.value), swell = Math.max(0, -hushUniform.value);
    const t = this.atmosphere.towers;
    t.set(towerOutput(0, this.power, time), towerOutput(1, this.power, time), towerOutput(2, this.power, time), towerOutput(3, this.power, time));
    const far = (t.z + t.w) / 2, all = (t.x + t.y + t.z + t.w) / 4;
    const lit = HOUSE_FLOOR + (1 - HOUSE_FLOOR) * all;
    const burst = 1 + 0.35 * swell;

    const lean = Math.abs(m[L.warmth]!);
    this.tint.copy(m[L.warmth]! > 0 ? this.gold : this.ice);
    this.key.color.copy(this.keyColor).lerp(this.tint, lean * 0.6);
    this.key.intensity = preset.key.intensity * m[L.key]! * far;
    this.key.position.copy(KEY.from).lerp(KEY.low, m[L.front]!);
    // A lamp in front of the subject must not flatten the stand behind it.
    this.key.distance = KEY.portrait / Math.max(m[L.front]!, 0.02);
    const reach = this.key.position.distanceTo(KEY.at);
    this.key.angle = Math.atan((KEY.pool * m[L.pool]!) / reach);
    this.key.shadow.focus = Math.atan(KEY.shadow / reach) / this.key.angle;
    // Behind the celebration the towers and their rays wear the colours of whoever has scored.
    this.left.color.copy(this.leftColor).lerp(sceneLook.accent, m[L.club]! * 0.16);
    this.right.color.copy(this.rightColor).lerp(sceneLook.accent, m[L.club]! * 0.16);
    this.tint.lerp(sceneLook.accent, m[L.club]!);
    this.left.intensity = preset.left.intensity * m[L.back]! * t.x * burst;
    this.right.intensity = preset.right.intensity * m[L.back]! * t.y * burst;
    this.left.angle = this.right.angle = Math.atan(m[L.spread]! / this.backReach);
    this.flood.intensity = preset.flood.intensity * m[L.house]! * all;
    this.bounce.intensity = preset.bounce.intensity * (0.3 + 0.7 * m[L.house]!) * (1 + 2.4 * m[L.front]!) * lit;

    this.fog.color.copy(this.haze).multiplyScalar((0.5 + 0.5 * m[L.house]!) * (0.35 + 0.65 * all));
    if (this.scene) this.scene.environmentIntensity = preset.env.intensity * (0.4 + 0.6 * m[L.house]!) * (0.2 + 0.8 * all);
    this.sky.update(time, all * (0.75 + 0.25 * m[L.house]!));
    this.atmosphere.update(time, m[L.air]! * (1 + 0.7 * swell) * (1 - HUSH_AIR * quiet), m[L.bloom]! * (1 + 0.5 * swell), lit, this.tint, Math.max(lean * 0.45, m[L.club]! * 0.4));
    this.dust?.update(time, all * m[L.air]!);
    setCharacterRim(this.rimColor, preset.rim.intensity * m[L.rim]! * (0.15 + 0.85 * all), this.rimFrom);

    this.shadows.setLight(0, this.left.position, CROSS[0] * t.x);
    this.shadows.setLight(1, this.right.position, CROSS[1] * t.y);
    this.shadows.setLight(2, this.fourth, CROSS[2] * t.w);

    const g = preset.grade;
    sceneLook.exposure = g.exposure * m[L.exposure]! * (1 + 0.1 * swell);
    sceneLook.saturation = g.saturation * m[L.saturation]!;
    sceneLook.contrast = g.contrast * m[L.contrast]!;
    sceneLook.vignette = m[L.vignette]! * (1 + HUSH_FRAME * quiet);
    sceneLook.bloom = m[L.bloom]! * (1 + 0.6 * swell);
  }

  /** The far tower that the key does not stand for. */
  private readonly fourth = new Vector3(20, 22, 21);
}
