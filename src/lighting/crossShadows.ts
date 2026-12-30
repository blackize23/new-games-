import {
  CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, SrcColorFactor, Vector3, Vector4,
  ZeroFactor, type Color, type Object3D, type Scene,
} from 'three';

/** Visible footballers at once, and lights besides the key. */
const ACTORS = 3, LIGHTS = 3;
/** Bones that describe a body, in the order the shader expects. */
const BONES = [
  'head', 'chest', 'hips', 'upperArm_L', 'foreArm_L', 'hand_L', 'upperArm_R', 'foreArm_R', 'hand_R',
  'upperLeg_L', 'lowerLeg_L', 'foot_L', 'toes_L', 'upperLeg_R', 'lowerLeg_R', 'foot_R', 'toes_R',
] as const;
/** Capsules between those bones: from, to, radius in metres. */
const CAPSULES: readonly (readonly [number, number, number])[] = [
  [0, 0, 0.15], [1, 2, 0.17], [3, 4, 0.062], [4, 5, 0.055], [6, 7, 0.062], [7, 8, 0.055],
  [9, 10, 0.095], [10, 11, 0.07], [11, 12, 0.06], [13, 14, 0.095], [14, 15, 0.07], [15, 16, 0.06],
];
/** Height of the sheet: just over the tips of the grass. */
const LIFT = 0.045;
/** Floodlight heads are metres wide: edges soften by this much per metre of height. */
const SOFTNESS = 0.085;
/** Seconds between searches while there are no footballers. */
const RESCAN = 0.4;

interface Body { object: Object3D; bones: Object3D[] }

const VERTEX = /* glsl */ `
attribute vec4 aBox; attribute vec2 aPair; varying vec2 vAt; varying vec2 vPair;
void main() {
  vAt = mix(aBox.xy, aBox.zw, position.xy * 0.5 + 0.5); vPair = aPair;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt.x, ${LIFT.toFixed(3)}, vAt.y, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uJoints[${ACTORS * BONES.length}]; uniform vec4 uLights[${LIGHTS}]; uniform vec3 uTint; varying vec2 vAt; varying vec2 vPair;
/** How much of the lamp a capsule hides from this point: its shadow gets wider and fainter with the height of the limb. */
float hide(int base, int a, int b, float radius, vec2 slope) {
  vec3 p = uJoints[base + a], q = uJoints[base + b];
  vec2 p2 = p.xz + slope * p.y, s = q.xz + slope * q.y - p2;
  float t = clamp(dot(vAt - p2, s) / max(dot(s, s), 1e-5), 0.0, 1.0);
  float blur = 0.02 + ${SOFTNESS.toFixed(2)} * mix(p.y, q.y, t);
  float d = length(vAt - p2 - s * t);
  return smoothstep(radius + blur, radius - blur, d) * min(1.0, radius * 1.5 / blur);
}
void main() {
  int base = int(vPair.x + 0.5) * ${BONES.length};
  vec4 light = uLights[int(vPair.y + 0.5)];
  float open = 1.0;
${CAPSULES.map(([a, b, r]) => `  open *= 1.0 - hide(base, ${a}, ${b}, ${r.toFixed(3)}, light.xy);`).join('\n')}
  gl_FragColor = vec4(mix(vec3(1.0), uTint, (1.0 - open) * light.z), 1.0);
}`;

/**
 * The star of soft shadows under a floodlit footballer. One of them is the real shadow map of the key; the others are
 * worked out from the skeleton with capsules, so arms and legs move in them, and all of them cost a single draw.
 */
export class CrossShadows {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly joints = Array.from({ length: ACTORS * BONES.length }, () => new Vector3());
  /** Ground offset per metre of height (x, z) and darkness of every light. */
  private readonly lights = Array.from({ length: LIGHTS }, () => new Vector4());
  private readonly box = new InstancedBufferAttribute(new Float32Array(ACTORS * LIGHTS * 4), 4).setUsage(DynamicDrawUsage);
  private readonly pair = new InstancedBufferAttribute(new Float32Array(ACTORS * LIGHTS * 2), 2).setUsage(DynamicDrawUsage);
  private bodies: Body[] = [];
  /** Group they live in and how many children it had. */
  private team: Object3D | null = null;
  private size = 0;
  private wait = 0;

  constructor(tint: Color) {
    const quad = new PlaneGeometry(2, 2);
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', quad.getAttribute('position'));
    g.setIndex(quad.getIndex());
    g.setAttribute('aBox', this.box);
    g.setAttribute('aPair', this.pair);
    g.instanceCount = 0;
    this.mesh = new Mesh(g, new ShaderMaterial({
      name: 'cross-shadows', uniforms: { uJoints: { value: this.joints }, uLights: { value: this.lights }, uTint: { value: tint } },
      vertexShader: VERTEX, fragmentShader: FRAGMENT, depthWrite: false,
      blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor,
    }));
    this.mesh.name = 'cross-shadows';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    // Last of the solids: it darkens grass that is already painted, and players hide it.
    this.mesh.renderOrder = 1;
  }

  /** A light that casts one arm of the star. `toLight` points at the lamp; darkness 0..1. */
  setLight(index: number, toLight: Vector3, darkness: number): void {
    this.lights[index]!.set(-toLight.x / toLight.y, -toLight.z / toLight.y, darkness, 0);
  }

  /** Follow the footballers of the scene. */
  update(scene: Scene, realDt: number): void {
    this.wait -= realDt;
    if (this.wait <= 0 && this.changed(scene)) { this.wait = RESCAN; this.find(scene); }
    let n = 0, slot = 0;
    for (const { object, bones } of this.bodies) {
      if (!object.visible) continue;
      if (slot === ACTORS) break;
      const base = slot * BONES.length;
      for (let j = 0; j < bones.length; j++) this.joints[base + j]!.setFromMatrixPosition(bones[j]!.matrixWorld);
      // The bone of the head is its hinge: the skull sits above it.
      this.joints[base]!.y += 0.13;
      for (let k = 0; k < LIGHTS; k++) if (this.lights[k]!.z > 0.004) this.write(n++, slot, k);
      slot++;
    }
    this.mesh.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n > 0) { this.box.needsUpdate = true; this.pair.needsUpdate = true; }
  }

  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.bodies = []; }

  /** Bounds of one shadow on the ground. */
  private write(n: number, body: number, light: number): void {
    const { x: sx, y: sz } = this.lights[light]!;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let j = 0; j < BONES.length; j++) {
      const p = this.joints[body * BONES.length + j]!;
      const pad = 0.19 + SOFTNESS * p.y, x = p.x + sx * p.y, z = p.z + sz * p.y;
      x0 = Math.min(x0, x - pad); x1 = Math.max(x1, x + pad); z0 = Math.min(z0, z - pad); z1 = Math.max(z1, z + pad);
    }
    // Written from far to near: the winding that faces up.
    this.box.setXYZW(n, x0, z1, x1, z0);
    this.pair.setXY(n, body, light);
  }

  /** Have footballers come or gone? They are rebuilt with the match and with the quality. */
  private changed(scene: Scene): boolean {
    if (this.team?.parent !== scene || this.team.children.length !== this.size) return true;
    for (let i = 0; i < this.bodies.length; i++) if (this.bodies[i]!.object.parent !== this.team) return true;
    return false;
  }

  private find(scene: Scene): void {
    this.bodies.length = 0;
    this.team = null;
    for (const group of scene.children) {
      for (const object of group.children) {
        if (!object.name.startsWith('footballer:')) continue;
        const bones = BONES.map((name) => object.getObjectByName(name));
        if (bones.every((b) => b !== undefined)) { this.bodies.push({ object, bones }); this.team = group; this.size = group.children.length; }
      }
    }
  }
}
