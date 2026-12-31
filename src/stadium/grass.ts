import {
  BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, Vector4, type IUniform,
} from 'three';
import type { FrameContext } from '../engine/viewContracts';
import { random } from './kit/random';
import { MATTE_GLSL, TURF_AREA, TURF_GLSL } from './turf';

/** Sides of the two squares of grass carried in front of the camera, m, and the share of tufts in the small one. */
const PATCH = { near: 3.4, far: 9.5, share: 0.4 } as const;
/** Tufts kept back to stand around a resting ball. */
const COLLAR = 280;
/** Height of a mown blade, m. */
const HEIGHT = 0.042;
const BLADES_PER_TUFT = 4;

/**
 * Real blades around whatever the camera is looking at. The instances live on an endless grid that wraps around the
 * view, so any low shot anywhere on the pitch is lush for a fixed cost; blades shrink into the painted turf at the edge
 * of the patch. Colour, lines and wear come from the same function as the ground.
 */
export class GrassField {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshStandardMaterial>;
  private readonly collar = { value: 0 };
  private readonly pushers = [new Vector4(), new Vector4(), new Vector4()];

  constructor(count: number, turf: Record<string, IUniform>) {
    const geometry = new InstancedBufferGeometry();
    // position = (side -1..1, height 0..1, blade index)
    const shape = [[-1, 0], [1, 0], [-0.8, 0.52], [0.8, 0.52], [0, 1]] as const;
    const position = new Float32Array(BLADES_PER_TUFT * shape.length * 3);
    const index: number[] = [];
    for (let b = 0; b < BLADES_PER_TUFT; b++) {
      shape.forEach(([x, y], i) => position.set([x, y, b], (b * shape.length + i) * 3));
      const o = b * shape.length;
      index.push(o, o + 1, o + 3, o, o + 3, o + 2, o + 2, o + 3, o + 4);
    }
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    // three.js would switch to flat shading without normals; the shader computes its own.
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(position.length), 3));
    geometry.setIndex(index);
    const spot = new Float32Array(count * 4);
    const rnd = random(4242);
    for (let i = 0; i < count; i++) spot.set([rnd(), rnd(), rnd(), i < COLLAR ? 2 : rnd() < PATCH.share ? 0 : 1], i * 4);
    geometry.setAttribute('aSpot', new InstancedBufferAttribute(spot, 4));
    geometry.instanceCount = count;
    const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: DoubleSide });
    material.name = 'grass';
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, turf, { uPusher: { value: this.pushers }, uCollar: this.collar });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aSpot; uniform vec4 uPusher[3]; uniform float uCollar; varying vec3 vBlade; varying float vUp;\n${TURF_GLSL}`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', /* glsl */ `
vec3 ahead = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
vec3 low = ahead - vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) / projectionMatrix[1][1];
float reach = low.y < -0.01 ? cameraPosition.y / -low.y * length(low.xz) : 1e3;
float size = mix(${PATCH.near.toFixed(1)}, ${PATCH.far.toFixed(1)}, min(aSpot.w, 1.0));
// A few tufts leave the grid and stand around the resting ball, so it lies in the grass and not on it.
float ring = step(1.5, aSpot.w);
vec2 centre = cameraPosition.xz + normalize(ahead.xz + 1e-5) * (min(reach, 30.0) + size * 0.43);
vec2 offset = fract(aSpot.xy - centre / size + 0.5) - 0.5;
vec2 root = centre + offset * size;
root = mix(root, uPusher[0].xy + vec2(cos(aSpot.x * 6.2832), sin(aSpot.x * 6.2832)) * mix(0.06, 0.2, aSpot.y), ring);
offset *= 1.0 - ring;
vec2 toEye = cameraPosition.xz - root;
float away = length(vec3(toEye.x, cameraPosition.y, toEye.y));
toEye /= max(length(toEye), 1e-3);
float worn, lay;
vec3 colour = turfColor(root, toEye, worn, lay);
// Wide filter: a blade is painted as much as the ground it stands on, so edges stay edges.
float chalk = chalkAt(root, vec2(0.05), worn);
vec2 rim = smoothstep(vec2(0.5), vec2(0.34), abs(offset));
float grow = rim.x * rim.y * smoothstep(0.1, 0.26, projectionMatrix[1][1] / away) * step(reach, 29.0);
grow *= step(abs(root.x), ${TURF_AREA.halfWidth.toFixed(2)}) * step(${TURF_AREA.near.toFixed(2)}, root.y) * step(root.y, ${TURF_AREA.far.toFixed(2)});
grow *= (1.0 - (0.8 - 0.35 * ring) * smoothstep(0.25, 0.85, worn)) * (1.0 - 0.7 * chalk) * mix(1.0, uCollar, ring);
float id = position.z;
vec4 dice = fract(vec4(aSpot.z) * vec4(91.17, 47.31, 13.77, 71.93) + id * vec4(0.37, 0.61, 0.23, 0.83));
// Every blade is either green, straw or gone to earth: the border of a worn place is made of whole blades.
colour = earthen(colour, worn, dice.y, dice.x);
float t = position.y;
float turn = dice.x * 6.2832;
vec2 side = vec2(cos(turn), sin(turn));
vec2 lean = vec2(-side.y, side.x) * (0.25 + 0.6 * dice.y);
vec2 gust = texture2D(uNoise, root * 0.05 + vec2(uTime * 0.045, uTime * 0.031)).rg - 0.5;
lean += gust * 0.9 + vec2(sin(uTime * 2.1 + dice.w * 6.0 + root.x), cos(uTime * 1.7 + dice.w * 5.0)) * 0.05;
float flat01 = 0.0;
for (int i = 0; i < 3; i++) {
  vec2 d = root - uPusher[i].xy;
  float k = uPusher[i].w * smoothstep(uPusher[i].z, uPusher[i].z * 0.35, length(d)) * (1.0 - ring);
  lean += normalize(d + 1e-4) * k * 1.6;
  flat01 = max(flat01, k);
}
float tall = ${HEIGHT.toFixed(3)} * (0.6 + 0.7 * dice.z) * (1.0 + 0.4 * clumpAt(root)) * grow * (1.0 - 0.55 * flat01);
float broad = 0.0021 * (0.8 + 0.5 * dice.w) * (0.4 + 0.6 * grow) * max(1.0, away * 0.42 / projectionMatrix[1][1] * 0.9);
vec2 spread = side.yx * (dice.w - 0.5) * 0.05;
vec3 transformed = vec3(root.x + spread.x, 0.0, root.y + spread.y);
transformed.xz += side * position.x * broad * step(0.001, grow) + lean * tall * t * t;
transformed.y = tall * t * (1.0 - 0.18 * dot(lean, lean) * t);
// Dark roots, bright tips; blades that are fading out melt into the colour of the ground.
float close = smoothstep(0.14, 0.55, projectionMatrix[1][1] / away);
colour *= mix(1.0, 0.46 + 0.86 * t + 0.2 * (dice.y - 0.5), grow * mix(0.15, 1.0, close));
colour = mix(colour, colour * vec3(1.3, 1.04, 0.84), dice.x * 0.4 * close);
vBlade = mix(colour, uChalk * (0.62 + 0.5 * t), chalk * smoothstep(0.1, 0.6, t));
vBlade *= mix(0.97, 0.86, cameraPosition.y / away);
vUp = mix(1.0, t, close);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBlade; varying float vUp;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = vBlade;')
        // Lit like the ground it grows from, whichever way the blade is turned.
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_physical_fragment>', MATTE_GLSL)
        .replace('#include <aomap_fragment>', 'reflectedLight.directSpecular *= vUp; reflectedLight.indirectSpecular *= vUp;');
    };
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = 'grass';
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
  }

  /** Flatten the grass under the ball and the keeper; skip the work for high cameras. */
  update(frame: FrameContext): void {
    const [ball, feet, body] = this.pushers as [Vector4, Vector4, Vector4];
    const s = frame.snapshot;
    if (s) {
      const { pos } = s.ball;
      ball.set(pos.x, pos.z, 0.2, Math.max(0, 1 - Math.max(0, pos.y - 0.13) * 8));
      const { vel } = s.ball;
      this.collar.value = pos.y < 0.16 && vel.x * vel.x + vel.y * vel.y + vel.z * vel.z < 0.02 ? 1 : 0;
      // Boots part the grass, they do not mow it: blades still cross the soles.
      feet.set(s.keeper.x, 0.1, 0.42, 0.3);
      const { chest } = s.keeper;
      body.set(chest.x, chest.z, 0.95, Math.max(0, 1 - Math.max(0, chest.y - 0.25) * 2.5));
    } else {
      ball.w = 0; feet.w = 0; body.w = 0;
      this.collar.value = 0;
    }
    this.mesh.visible = frame.camera.position.y < 5;
  }

  /** Free GPU memory. */
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
