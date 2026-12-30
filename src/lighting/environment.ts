import {
  BackSide, BoxGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, Mesh, MeshBasicMaterial, PMREMGenerator, Scene, SphereGeometry, Vector3,
  type BufferGeometry, type ColorRepresentation, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import type { LightPreset } from './presets';

/** Radiance of the lamp panels: bright enough to leave a crisp glint on boots, eyes and the ball. */
const PANEL = 26;

/**
 * Reflections of the venue, baked once from a toy version of it: dark stands under a glowing horizon, strips under the
 * roofs, a green floor and a lamp panel in the direction of every tower.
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
