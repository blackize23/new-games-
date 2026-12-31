import type { BufferGeometry, Vector3 } from 'three';
import {
  BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BRAND } from '../core/constants';
import { ballGeometry } from './BallView';

/** Height of the point where the captain's hands hold the cup. */
const GRIP = 0.14;
/** Sideways run of a blade over its height: the 18° of the logo. */
const RUN = 0.325;

/** One stroke of the "11": a faceted blade that leans, tapers and ends in a slanted cut. */
function blade(x: number, height: number): BufferGeometry {
  const g = new BoxGeometry(0.075, height, 0.12, 1, 5, 1).translate(0, height / 2, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) / height;
    const waist = 1 - 0.42 * Math.sin(Math.PI * Math.min(1, k * 1.15));
    p.setY(i, p.getY(i) + (k > 0.99 ? p.getX(i) * 1.1 : 0));
    p.setX(i, x + p.getX(i) * (0.75 + 0.35 * k) + k * height * RUN);
    p.setZ(i, p.getZ(i) * waist);
  }
  g.computeVertexNormals();
  return g;
}

/** The 11 METERS cup: the two leaning strokes of the "11" in faceted gold, carrying a golden match ball between them. */
export class TrophyView {
  readonly object = new Group();
  private readonly cup = new Group();
  private readonly plinth: Mesh;
  private readonly meshes: Mesh<BufferGeometry, MeshStandardMaterial>[] = [];

  constructor() {
    // A touch of emission keeps the metal alive when it only has a dark stand to reflect.
    const gold = new MeshStandardMaterial({ color: '#ffc04a', emissive: '#3b2100', metalness: 0.62, roughness: 0.3, flatShading: true });
    // Its faces are flat: when one mirrors the floodlights it does so all at once. The gleam bends before it burns and stays gold.
    gold.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
        float gleam = max( outgoingLight.r, max( outgoingLight.g, outgoingLight.b ) ), over = max( gleam - 0.8, 0.0 );
        outgoingLight *= ( min( gleam, 0.8 ) + over / ( 1.0 + 1.6 * over ) ) / max( gleam, 1e-4 );
        #include <opaque_fragment>`);
    };
    const dark = new MeshStandardMaterial({ color: '#171c21', metalness: 0.35, roughness: 0.42, flatShading: true });
    const lime = new MeshStandardMaterial({ color: BRAND.lime, emissive: BRAND.lime, emissiveIntensity: 0.9 });
    const strokes = [blade(-0.1, 0.44), blade(0.07, 0.52)];
    this.add(this.cup, mergeGeometries(strokes).translate(-0.035, 0.09, 0), gold);
    for (const b of strokes) b.dispose();
    this.add(this.cup, ballGeometry().scale(0.62, 0.62, 0.62).translate(0.073, 0.42, 0), gold);
    this.add(this.cup, new CylinderGeometry(0.15, 0.19, 0.1, 6).translate(0, 0.05, 0), dark);
    this.add(this.cup, new CylinderGeometry(0.162, 0.162, 0.012, 6).translate(0, 0.074, 0), lime);
    this.plinth = this.add(this.object, new CylinderGeometry(0.3, 0.42, 1.05, 6).translate(0, 0.525, 0), dark);
    this.object.add(this.cup);
    this.object.name = 'trophy';
    this.object.visible = false;
  }

  /** Show the cup on its plinth at a point of the pitch. */
  display(at: { x: number; z: number }): void {
    this.object.visible = true;
    this.plinth.visible = true;
    this.object.position.set(at.x, 0, at.z);
    this.cup.position.set(0, 1.05, 0);
    this.cup.scale.setScalar(1.25);
  }

  /** Put the cup in somebody's hands. */
  hold(hands: Vector3): void {
    this.object.visible = true;
    this.plinth.visible = false;
    this.object.position.set(0, 0, 0);
    this.cup.position.set(hands.x, hands.y - GRIP * 1.1, hands.z);
    this.cup.scale.setScalar(1.1);
  }

  hide(): void { this.object.visible = false; }

  /** Slow turn while on the plinth. */
  update(dt: number): void { if (this.object.visible && this.plinth.visible) this.cup.rotation.y += dt * 0.5; else this.cup.rotation.y = 0; }

  dispose(): void { for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); } }

  private add(parent: Group, geometry: BufferGeometry, material: MeshStandardMaterial): Mesh<BufferGeometry, MeshStandardMaterial> {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    parent.add(mesh);
    this.meshes.push(mesh);
    return mesh;
  }
}
