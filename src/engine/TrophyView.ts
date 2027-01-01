import { Color, Group, Mesh, MeshStandardMaterial, type Quaternion, type Vector3, type BufferGeometry, type IUniform } from 'three';
import { BRAND } from '../core/constants';
import { leaveTrace } from '../shaders/post/velocity';
import { cupGeometry, plinthGeometry } from './trophyShape';

/** Height of the point where the captain's hands hold the cup. */
const GRIP = 0.14;
/** Height of the plinth, and size of the cup on it and in somebody's hands. */
const PLINTH = 1.05, ON_PLINTH = 1.25, IN_HANDS = 1.1;
/** Turn on the plinth, rad/s. */
const TURN = 0.5;
/** Seconds between two gleams that run up the gold. */
const GLEAM = 3.2;

/** Polished and satin gold, black enamel and a line of light, in one material: `aFinish` says which. The gold mirrors a painted ground, so it is gold in every light. */
function goldsmith(time: IUniform<number>): MeshStandardMaterial {
  const gold = new MeshStandardMaterial({ color: '#ffb52e', emissive: '#2a1500', metalness: 1, roughness: 0.2 });
  gold.onBeforeCompile = (shader) => {
    shader.uniforms.uGleam = time;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aFinish; varying vec4 vFinish; varying vec3 vOwn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = aFinish; vOwn = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFinish; varying vec3 vOwn; uniform float uGleam;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.015, 0.018), vFinish.y);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.5, vFinish.x);')
      .replace('#include <opaque_fragment>', /* glsl */ `
// Gold mirrors the picture that the ground took of itself. A third of an ideal night is laid over it: dark turf, the lit rim of the stands, black sky and
// banks of floodlights, so the cup keeps its drawing wherever it is carried. Satin sees the same out of focus.
vec3 mirror = inverseTransformDirection( reflect( -normalize( vViewPosition ), normal ), viewMatrix );
float satin = vFinish.x, turn = atan( mirror.x, mirror.z ), rim = exp( -pow( ( mirror.y - 0.06 ) / mix( 0.085, 0.3, satin ), 2.0 ) );
float bank = smoothstep( mix( 0.34, 0.05, satin ), mix( 0.4, 0.6, satin ), mirror.y ) * ( 1.0 - smoothstep( mix( 0.66, 0.6, satin ), mix( 0.72, 1.2, satin ), mirror.y ) ) * smoothstep( mix( 0.12, -1.0, satin ), mix( 0.26, 1.0, satin ), sin( turn * 3.0 + 0.6 ) );
float night = smoothstep( 0.1, 1.0, mirror.y );
vec3 seen = mix( vec3( 0.13, 0.045, 0.004 ), vec3( 0.42, 0.18, 0.018 ), night );
seen = mix( seen, mix( vec3( 0.07, 0.03, 0.003 ), vec3( 0.13, 0.055, 0.007 ), satin ), smoothstep( -0.02, -0.25, mirror.y ) );
seen += vec3( 1.0, 0.56, 0.13 ) * rim * mix( 0.85, 0.24, satin ) + vec3( 1.0, 0.86, 0.5 ) * bank * mix( 1.25, 0.42, satin );
// A gleam runs up the cup now and then, along the lean of the strokes.
float run = ( vOwn.y - 0.325 * 0.5 * vOwn.x ) - ( fract( uGleam / ${GLEAM.toFixed(1)} ) * 2.4 - 0.5 );
float gleaming = exp( -run * run * 900.0 ) + 0.35 * exp( -run * run * 90.0 );
seen += vec3( 1.0, 0.82, 0.45 ) * gleaming * ( 0.25 + 0.75 * max( rim, night ) ) * mix( 0.9, 0.5, satin );
vec3 metal = ( outgoingLight * mix( 1.15, 0.9, satin ) + seen * 0.66 ) * vFinish.z;
vec3 enamel = outgoingLight * 0.45 + dot( seen, vec3( 0.06 ) ) * vec3( 0.75, 0.9, 1.1 ) + vec3( 0.004, 0.005, 0.007 );
outgoingLight = mix( metal, enamel, vFinish.y ) + vec3( ${LIME} ) * vFinish.w * 1.1;
// The gleam bends before it burns and stays gold.
float glare = max( outgoingLight.r, max( outgoingLight.g, outgoingLight.b ) ), over = max( glare - 0.8, 0.0 );
outgoingLight *= ( min( glare, 0.8 ) + over / ( 1.0 + 1.6 * over ) ) / max( glare, 1e-4 );
#include <opaque_fragment>`);
  };
  return gold;
}
/** The lime of the brand as linear GLSL numbers. */
const LIME = new Color(BRAND.lime).toArray().map((v) => v.toFixed(4)).join(', ');

/** The cup of 11 METERS and its plinth: one draw call each. */
export class TrophyView {
  readonly object = new Group();
  private readonly cup: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly plinth: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly time: IUniform<number> = { value: 0 };
  /** In somebody's hands. */
  private held = false;
  /** On the plinth without turning: somebody is about to take it. */
  private still = false;

  constructor() {
    const gold = goldsmith(this.time);
    this.cup = new Mesh(cupGeometry(), gold);
    this.plinth = new Mesh(plinthGeometry(PLINTH), gold);
    for (const m of [this.cup, this.plinth]) { m.castShadow = true; leaveTrace(m); this.object.add(m); }
    this.object.name = 'trophy';
    this.object.visible = false;
  }

  /** Show the cup on its plinth at a point of the pitch. It turns, unless it is `still`. */
  display(at: { x: number; z: number }, still = false): void {
    this.still = still;
    if (this.held || still) this.cup.quaternion.identity();
    this.held = false;
    this.object.visible = true;
    this.plinth.visible = true;
    this.object.position.set(at.x, 0, at.z);
    this.plinth.position.set(0, 0, 0);
    this.cup.position.set(0, PLINTH, 0);
    this.cup.scale.setScalar(ON_PLINTH);
  }

  /**
   * Put the cup in somebody's hands: `hands` is the point between them, `turn` how they hold it (upright without it). `taken` goes from 0 as it
   * leaves the plinth to 1, and `plinth` is where that one still stands.
   */
  hold(hands: Vector3, turn?: Quaternion, taken = 1, plinth?: { x: number; z: number }): void {
    this.held = true;
    this.object.visible = true;
    this.plinth.visible = plinth !== undefined;
    if (plinth) this.plinth.position.set(plinth.x, 0, plinth.z);
    const size = ON_PLINTH + (IN_HANDS - ON_PLINTH) * taken;
    this.object.position.set(0, 0, 0);
    if (turn) this.cup.quaternion.copy(turn); else this.cup.quaternion.identity();
    this.cup.scale.setScalar(size);
    this.cup.position.set(0, -GRIP * size, 0).applyQuaternion(this.cup.quaternion).add(hands);
  }

  hide(): void { this.object.visible = false; }

  /** Slow turn while on the plinth, and the gleam. */
  update(dt: number): void {
    if (!this.object.visible) return;
    this.time.value += dt;
    if (!this.held && !this.still) this.cup.rotateY(dt * TURN);
  }

  dispose(): void { this.cup.geometry.dispose(); this.plinth.geometry.dispose(); this.cup.material.dispose(); }
}
