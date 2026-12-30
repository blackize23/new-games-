import {
  Color, DirectionalLight, FogExp2, Group, HemisphereLight, MathUtils, SpotLight, Vector3, type Scene, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import { setCharacterRim } from '../characters';
import type { QualitySettings } from '../core/contracts';
import type { FrameContext, LightRig } from '../engine/viewContracts';
import { sceneLook } from '../shaders/look';
import { Atmosphere } from './atmosphere';
import { CrossShadows } from './crossShadows';
import { Dust } from './dust';
import { bakeEnvironment } from './environment';
import { towerOutput } from './power';
import { MOOD_KEYS, MOODS, WARMTH, type LightPreset, type Mood, type MoodLevels } from './presets';
import { Sky } from './sky';

/** The key and what it lights, m. */
const KEY = {
  from: new Vector3(-19, 22, 17), at: new Vector3(0, 0.4, 5.2),
  /** Radius of the pool of light and of the part of it that has a sharp shadow map. */
  pool: 24, shadow: 14, penumbra: 0.7,
} as const;
/** Horizontal distance from the key to what it lights, m. */
const KEY_ARM = Math.hypot(KEY.from.x - KEY.at.x, KEY.from.z - KEY.at.z);
/** Soft share of the cones behind the goal. */
const BACK_PENUMBRA = 0.65;
/** Seconds to settle into a new mood. */
const MOOD_TIME = 0.4;
/** Seconds the swell of light after a goal lasts. A swell, not a strobe: it is safe for photosensitive players. */
const SWELL_TIME = 0.9;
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
  private readonly gold = new Color(WARMTH.gold);
  private readonly ice = new Color(WARMTH.ice);
  private readonly haze: Color;
  private readonly rimColor: Color;
  /** Direction of the stylised edge on the footballers, always from the towers behind them. */
  private readonly rimFrom = new Vector3(0, 0.6, -1);
  private readonly now: MoodLevels = { ...MOODS.menu };
  private target: MoodLevels = MOODS.menu;
  private mood: Mood = 'menu';
  private swell = 0;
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
    this.left = new SpotLight(preset.left.color, 1, 0, 1, BACK_PENUMBRA, 0);
    this.left.position.copy(a);
    this.right = new SpotLight(preset.right.color, 1, 0, 1, BACK_PENUMBRA, 0);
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

  setMood(mood: Mood): void {
    if (mood === 'goal' && this.mood !== 'goal') this.swell = 1;
    this.mood = mood;
    this.target = MOODS[mood];
  }

  setPower(level: number): void { this.power = MathUtils.clamp(level, 0, 1); }

  update(frame: FrameContext): void {
    const k = 1 - Math.exp(-frame.realDt / MOOD_TIME);
    for (const key of MOOD_KEYS) this.now[key] += (this.target[key] - this.now[key]) * k;
    this.swell *= Math.exp(-frame.realDt / (SWELL_TIME / 3));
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
    const rx = camera[0]!, rz = camera[2]!, length = Math.hypot(rx, rz) || 1;
    const side = MathUtils.clamp((-4 * ((KEY.from.x - KEY.at.x) * rx + (KEY.from.z - KEY.at.z) * rz)) / (length * KEY_ARM), -1, 1);
    // The horizontal forward of the camera is its right vector turned a quarter.
    this.rimFrom.set((rx * side * 0.82 + rz * 0.3) / length, 0.46, (rz * side * 0.82 - rx * 0.3) / length).normalize();
  }

  /** Everything that depends on mood and power. */
  private light(time: number): void {
    const { preset, now: m, swell } = this;
    const t = this.atmosphere.towers;
    t.set(towerOutput(0, this.power, time), towerOutput(1, this.power, time), towerOutput(2, this.power, time), towerOutput(3, this.power, time));
    const far = (t.z + t.w) / 2, all = (t.x + t.y + t.z + t.w) / 4;
    const lit = HOUSE_FLOOR + (1 - HOUSE_FLOOR) * all;
    const burst = 1 + 0.35 * swell;

    const tint = m.warmth > 0 ? this.gold : this.ice, lean = Math.abs(m.warmth) * 0.8;
    this.key.color.copy(this.keyColor).lerp(tint, lean);
    this.key.intensity = preset.key.intensity * m.key * far;
    const reach = KEY.from.distanceTo(KEY.at);
    this.key.angle = Math.atan((KEY.pool * m.pool) / reach);
    this.key.shadow.focus = Math.atan(KEY.shadow / reach) / this.key.angle;
    this.left.intensity = preset.left.intensity * m.back * t.x * burst;
    this.right.intensity = preset.right.intensity * m.back * t.y * burst;
    this.left.angle = this.right.angle = Math.atan(m.spread / this.backReach);
    this.flood.intensity = preset.flood.intensity * m.house * all;
    this.bounce.intensity = preset.bounce.intensity * (0.3 + 0.7 * m.house) * lit;

    this.fog.color.copy(this.haze).multiplyScalar((0.5 + 0.5 * m.house) * (0.35 + 0.65 * all));
    if (this.scene) this.scene.environmentIntensity = preset.env.intensity * (0.4 + 0.6 * m.house) * (0.2 + 0.8 * all);
    this.sky.update(time, all * (0.75 + 0.25 * m.house));
    this.atmosphere.update(time, m.air * (1 + 0.7 * swell), m.bloom * (1 + 0.5 * swell), lit, tint, lean);
    this.dust?.update(time, all * m.air);
    setCharacterRim(this.rimColor, preset.rim.intensity * m.rim * (0.15 + 0.85 * all), this.rimFrom);

    this.shadows.setLight(0, this.left.position, CROSS[0] * t.x);
    this.shadows.setLight(1, this.right.position, CROSS[1] * t.y);
    this.shadows.setLight(2, this.fourth, CROSS[2] * t.w);

    const g = preset.grade;
    sceneLook.exposure = g.exposure * m.exposure * (1 + 0.1 * swell);
    sceneLook.saturation = g.saturation * m.saturation;
    sceneLook.contrast = g.contrast * m.contrast;
    sceneLook.vignette = m.vignette;
    sceneLook.bloom = m.bloom * (1 + 0.6 * swell);
  }

  /** The far tower that the key does not stand for. */
  private readonly fourth = new Vector3(20, 22, 21);
}
