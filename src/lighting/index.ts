import {
  BackSide, BoxGeometry, Color, DirectionalLight, DoubleSide, Fog, Group, HemisphereLight, Mesh, MeshBasicMaterial, PMREMGenerator, Scene, SphereGeometry,
  type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import type { QualitySettings } from '../core/contracts';
import type { FrameContext, LightRig, StadiumView } from '../engine/viewContracts';

type Mood = Parameters<LightRig['setMood']>[0];
/** Key, fill and rim multipliers per mood. */
const MOODS: Record<Mood, [number, number, number]> = {
  menu: [0.95, 0.9, 1.3], match: [1, 1, 1], decisive: [1.05, 0.55, 1.35], goal: [1.15, 1.25, 1.2], trophy: [1.1, 0.8, 1.2],
};

/** Placeholder rig (agent 06 replaces this folder): shadow key, cool rim, hemisphere and a small baked environment. */
class BasicRig implements LightRig {
  readonly object = new Group();
  private readonly key = new DirectionalLight('#fff8ec', 3.1);
  private readonly rim = new DirectionalLight('#9cc8ff', 1.6);
  private readonly fill = new HemisphereLight('#a9c4e6', '#1d5b30', 0.75);
  private readonly mood = [1, 1, 1];
  private target = MOODS.match;
  private power = 1;
  private env: WebGLRenderTarget | null = null;
  private readonly fog = new Fog('#0a1018', 55, 150);

  constructor(quality: QualitySettings) {
    this.key.position.set(-13, 24, 21);
    this.key.target.position.set(0, 0, 5);
    this.key.castShadow = true;
    this.key.shadow.mapSize.setScalar(quality.shadowMapSize);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.02;
    const cam = this.key.shadow.camera;
    cam.left = -9; cam.right = 9; cam.top = 11; cam.bottom = -11; cam.near = 5; cam.far = 55;
    this.rim.position.set(10, 14, -16);
    this.object.add(this.key, this.key.target, this.rim, this.rim.target, this.fill);
  }

  apply(scene: Scene, renderer: WebGLRenderer): void {
    scene.background = new Color('#070b11');
    scene.fog = this.fog;
    this.env?.dispose();
    const room = new Scene();
    const sky = new Mesh(new SphereGeometry(40, 16, 12), new MeshBasicMaterial({ color: '#0d1620', side: BackSide }));
    const lamp = new Mesh(new BoxGeometry(9, 5, 1), new MeshBasicMaterial({ color: new Color(16, 17, 19), side: DoubleSide }));
    const turf = new Mesh(new BoxGeometry(80, 0.1, 80), new MeshBasicMaterial({ color: '#0f4a22' }));
    turf.position.y = -3;
    room.add(sky, turf);
    for (const [x, z] of [[-20, -20], [20, -20], [-20, 22], [20, 22]] as const) {
      const l = lamp.clone();
      l.position.set(x, 16, z);
      l.lookAt(0, 0, 0);
      room.add(l);
    }
    const pmrem = new PMREMGenerator(renderer);
    this.env = pmrem.fromScene(room, 0.03);
    pmrem.dispose();
    for (const m of [sky, lamp, turf]) { m.geometry.dispose(); m.material.dispose(); }
    scene.environment = this.env.texture;
    scene.environmentIntensity = 0.55;
  }

  setMood(mood: Mood): void { this.target = MOODS[mood]; }
  setPower(level: number): void { this.power = level; }

  update(frame: FrameContext): void {
    const k = 1 - Math.exp(-frame.realDt / 0.35);
    for (let i = 0; i < 3; i++) this.mood[i]! += (this.target[i]! - this.mood[i]!) * k;
    this.key.intensity = 3.1 * this.mood[0]! * this.power;
    this.fill.intensity = 0.75 * this.mood[1]! * (0.25 + 0.75 * this.power);
    this.rim.intensity = 1.6 * this.mood[2]! * this.power;
  }

  dispose(): void { this.env?.dispose(); this.key.dispose(); this.rim.dispose(); this.fill.dispose(); }
}

/** Light a stadium. */
export function createLightRig(_stadium: StadiumView, quality: QualitySettings): LightRig { return new BasicRig(quality); }
