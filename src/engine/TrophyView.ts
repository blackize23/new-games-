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
/** How far the normals of a face open towards its edges. */
const CUSHION = 0.5;

/** One stroke of the "11": a blade that leans, tapers and ends in a slanted cut. Its faces are cushions, so that light runs over them. */
function blade(x: number, height: number): BufferGeometry {
  const g = new BoxGeometry(0.075, height, 0.12, 1, 10, 1).translate(0, height / 2, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) / height;
    const waist = 1 - 0.42 * Math.sin(Math.PI * Math.min(1, k * 1.15));
    p.setY(i, p.getY(i) + (k > 0.99 ? p.getX(i) * 1.1 : 0));
    p.setX(i, x + p.getX(i) * (0.75 + 0.35 * k) + k * height * RUN);
    p.setZ(i, p.getZ(i) * waist);
  }
  g.computeVertexNormals();
  const n = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) / height;
    if (Math.abs(n.getY(i)) > 0.8) continue;
    const across = Math.sign(p.getX(i) - x - k * height * RUN) * CUSHION, deep = Math.sign(p.getZ(i)) * CUSHION;
    if (Math.abs(n.getZ(i)) > 0.7) n.setX(i, n.getX(i) + across); else n.setZ(i, n.getZ(i) + deep);
    n.setY(i, n.getY(i) + 0.45 * Math.cos(Math.PI * k));
  }
  g.normalizeNormals();
  return g;
}

/** The 11 METERS cup: the two leaning strokes of the "11" in faceted gold, carrying a golden match ball between them. */
export class TrophyView {
  readonly object = new Group();
  private readonly cup = new Group();
  private readonly plinth: Mesh;
  private readonly meshes: Mesh<BufferGeometry, MeshStandardMaterial>[] = [];

  constructor() {
    const gold = new MeshStandardMaterial({ color: '#ffb52e', emissive: '#2a1500', metalness: 0.7, roughness: 0.26 });
    gold.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
        // What polished gold sees in a ground at night: dark turf, the lit rim of the stands, black sky and two banks of floodlights.
        vec3 mirror = inverseTransformDirection( reflect( -normalize( vViewPosition ), normal ), viewMatrix );
        float turn = atan( mirror.x, mirror.z ), rim = exp( -pow( ( mirror.y - 0.06 ) / 0.1, 2.0 ) );
        float bank = smoothstep( 0.34, 0.42, mirror.y ) * ( 1.0 - smoothstep( 0.66, 0.74, mirror.y ) ) * smoothstep( 0.1, 0.3, sin( turn * 3.0 + 0.6 ) );
        float night = smoothstep( 0.1, 1.0, mirror.y );
        vec3 seen = mix( vec3( 0.13, 0.045, 0.004 ), vec3( 0.42, 0.18, 0.018 ), night );
        seen = mix( seen, vec3( 0.1, 0.05, 0.005 ), smoothstep( -0.02, -0.25, mirror.y ) ) + vec3( 1.0, 0.56, 0.13 ) * rim * 0.8 + vec3( 1.0, 0.86, 0.5 ) * bank * 1.15;
        outgoingLight = outgoingLight * 0.3 + seen * 0.95;
        // The gleam bends before it burns and stays gold.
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
