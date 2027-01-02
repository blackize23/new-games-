import {
  BackSide, BoxGeometry, CircleGeometry, Color, CubeCamera, CylinderGeometry, DoubleSide, HalfFloatType, Mesh, MeshBasicMaterial, PMREMGenerator, Scene, SphereGeometry,
  Vector3, WebGLCubeRenderTarget, type BufferGeometry, type ColorRepresentation, type Object3D, type PerspectiveCamera, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import type { LightPreset } from './presets';

/** Radiance of the lamp panels: bright enough to leave a crisp glint on boots, eyes and the ball. */
const PANEL = 26;

/** Half floats with every bit of the exponent set are infinite or no number at all. */
export const broken = (texels: Uint16Array): boolean => texels.some((v) => (v & 0x7c00) === 0x7c00);

/** Where the ground takes its picture: in the air over the penalty area, between the spot and the goal. */
const TRIPOD = new Vector3(0, 1.7, 7);

/**
 * The HDRI of a ground: six half-float pictures of the real thing, with its stands, its people, its boards and its lamps at their true strength,
 * filtered for every roughness. Gold mirrors the very stand that roars, and the grass lights a chin from below because it is there. One picture
 * per call of `step`, so a game that is running never waits for all of them.
 */
export class Photographer {
  private readonly faces: WebGLCubeRenderTarget;
  private readonly eye: CubeCamera;
  private readonly texels: Uint16Array;
  private face = 0;

  constructor(private readonly renderer: WebGLRenderer, size: number) {
    this.faces = new WebGLCubeRenderTarget(size, { type: HalfFloatType });
    this.texels = new Uint16Array(size * size * 4);
    this.eye = new CubeCamera(0.4, 250, this.faces);
    this.eye.coordinateSystem = renderer.coordinateSystem;
    this.eye.updateCoordinateSystem();
    this.eye.position.copy(TRIPOD);
    this.eye.updateMatrixWorld();
  }

  /**
   * Take the next picture without what is `hidden`. Returns the filtered surroundings after the last one, null until then, and 'spoilt' at the
   * first picture with a value that is no number: the filter would spread a single one over everything that is lit.
   */
  step(scene: Scene, hidden: readonly Object3D[]): WebGLRenderTarget | 'spoilt' | null {
    const { renderer, faces } = this, before = renderer.getRenderTarget(), { shadowMap } = renderer, shadows = shadowMap.autoUpdate;
    if (this.face < 6) {
      const gone = hidden.filter((o) => o.visible);
      for (const o of gone) o.visible = false;
      shadowMap.autoUpdate = false;
      renderer.setRenderTarget(faces, this.face);
      renderer.clear();
      renderer.render(scene, this.eye.children[this.face] as PerspectiveCamera);
      renderer.readRenderTargetPixels(faces, 0, 0, faces.width, faces.width, this.texels, this.face++);
      shadowMap.autoUpdate = shadows;
      for (const o of gone) o.visible = true;
      renderer.setRenderTarget(before);
      return broken(this.texels) ? 'spoilt' : null;
    }
    const pmrem = new PMREMGenerator(renderer), target = pmrem.fromCubemap(faces.texture);
    renderer.setRenderTarget(before);
    pmrem.dispose();
    return target;
  }

  dispose(): void { this.faces.dispose(); }
}

/**
 * Reflections of the venue until it can take its own picture, baked from a toy version of it: dark stands under a glowing horizon, strips under the
 * roofs, a green floor and a lamp panel in the direction of every tower. It is also the light in which that picture is taken.
 */
export function bakeEnvironment(renderer: WebGLRenderer, preset: LightPreset, floodlights: readonly Vector3[]): WebGLRenderTarget {
  const room = new Scene();
  const trash: { dispose(): void }[] = [];
  const add = (geometry: BufferGeometry, color: ColorRepresentation, gain = 1): Mesh => {
    const material = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(gain), side: geometry instanceof SphereGeometry ? BackSide : DoubleSide });
    const mesh = new Mesh(geometry, material);
    trash.push(geometry, material);
    room.add(mesh);
    return mesh;
  };
  const { env } = preset;
  add(new SphereGeometry(60, 24, 16), env.zenith);
  add(new CylinderGeometry(52, 52, 16, 32, 1, true), env.horizon).position.y = 10;
  add(new CylinderGeometry(36, 24, 13, 24, 1, true), env.stands).position.y = 4;
  add(new CylinderGeometry(33, 33, 0.35, 24, 1, true), '#fff0dc', 2.2).position.y = 10.4;
  add(new CylinderGeometry(23.6, 23.6, 0.9, 24, 1, true), '#e8f0ff', 0.8).position.y = -1.2;
  const turf = add(new CircleGeometry(24, 24), env.turf);
  turf.rotation.x = -Math.PI / 2;
  turf.position.y = -1.7;
  const lamp = new BoxGeometry(5.4, 3.6, 0.4);
  const at = new Vector3();
  for (const f of floodlights) {
    // Seen from the penalty area. Real distances would shrink the panels to a dot.
    at.set(f.x, f.y, f.z - 6).normalize().multiplyScalar(30);
    at.y = Math.max(at.y, 11);
    const panel = add(lamp, f.z < 0 ? preset.left.color : preset.key.color, PANEL);
    panel.position.copy(at);
    panel.lookAt(0, 0, 0);
  }
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0.02);
  pmrem.dispose();
  for (const t of trash) t.dispose();
  return target;
}
