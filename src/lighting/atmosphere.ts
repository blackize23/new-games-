import {
  AdditiveBlending, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, Vector3, Vector4,
} from 'three';
import { PLINTH } from '../ceremony/marks';
import { NOISE_GLSL } from '../shaders/noise';
import type { LightPreset, RigFrame } from './presets';

/** What an instance is. */
const SHAFT = 0, HALO = 1, MIST = 2, BEAM = 3;

/**
 * Points each tower sends a visible shaft to: x (positive = across the pitch), y, z, half width there and brightness.
 * The towers behind the goal light the box and rake the home stand: their rays cross behind the net in every shot of the
 * kicker. Rays that end under the ground are still alive when they meet it.
 */
const HOME_SHAFTS = [
  [-3, 0, 13, 4.4, 0.32], [9, 0, 8, 4, 0.24],
  [-14, -9, -9.4, 1.5, 0.68], [-3, -7, -9.8, 1.9, 0.38], [8, -8, -9.2, 1.3, 0.72], [24, -9, -9.8, 1.7, 0.55],
] as const;
/** The far ones die over the heads of the far stand: they belong to its sky, in front of the crowd they would be milk. */
const FAR_SHAFTS = [[-6, 7, 92, 6, 0.8], [16, 6, 80, 5, 0.7], [-24, 5, 74, 6, 0.65], [30, 0, 96, 3.4, 0.7]] as const;

/** Curtains of humid air across the ground: z, half width, height, strength. */
const CURTAINS = [[-9.6, 46, 10, 0.22], [58, 60, 6, 0.3], [86, 62, 7, 0.3], [108, 66, 9, 0.34]] as const;

/** Beams of the ceremony from each tower: where on the circle around the plinth, its radius, height, half width there and brightness. */
const BEAMS = [[0.1, 17, 1, 1.5, 0.62], [0.43, 30, 6, 1.7, 0.5], [0.77, 46, 24, 2, 0.5]] as const;
/** The lamp that stays on the cup when everything else is out: where it hangs, m. Almost overhead, so from any lens it falls on him and not beside him. */
const SOLO = [PLINTH.x - 1.4, 24, PLINTH.z + 1.2] as const;

/** Share that a held breath takes from the shafts, which are the night of every shot, and from the mist, which hangs in front of a crowd. */
const HUSH_BEAMS = 0.3, HUSH_MIST = 0.5;

const VERTEX = /* glsl */ `
#define PLINTH ${PLINTH.x.toFixed(1)}, ${PLINTH.y.toFixed(1)}, ${PLINTH.z.toFixed(1)}
attribute vec4 aFrom, aTo, aKind; varying vec2 vP; varying vec4 vKind; varying float vGain; varying float vLength;
uniform vec4 uTowers, uAir; uniform vec3 uShow;
void main() {
  vP = position.xy; vKind = aKind;
  float tower = aKind.y < 0.0 ? 1.0 : uTowers[int(aKind.y)];
  vec3 world;
  vGain = aKind.z * tower;
  vLength = 1.0;
  if (aKind.x < 0.5 || aKind.x > 2.5) {
    vec3 end = aTo.xyz;
    if (aKind.x > 2.5) {
      bool solo = aKind.y < 0.0;
      // They leave the cup together, open like a fan and go on sweeping, each at its own pace.
      float a = aTo.x * 6.2831853 + uAir.x * (0.16 + 0.07 * aKind.w) * (aKind.w > 0.5 ? 1.0 : -1.0) + 1.5 * sin(uAir.x * 0.21 + aKind.w * 9.0);
      float open = uShow.y;
      end = vec3(PLINTH) + vec3(sin(a) * aTo.y * open, mix(1.0, aTo.z + 2.0 * sin(uAir.x * 0.4 + aKind.w * 20.0), open), cos(a) * aTo.y * open);
      // Past the cup and into the grass: a ray thins out before its end.
      if (solo) end = mix(aFrom.xyz, vec3(PLINTH), 1.06);
      vGain *= solo ? uShow.z : uShow.x;
      if (vGain < 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    }
    // A strip along the shaft that always turns its flat side to the camera.
    vec3 axis = end - aFrom.xyz;
    vLength = length(axis); axis /= vLength;
    float t = position.y * 0.5 + 0.5;
    vec3 on = mix(aFrom.xyz, end, t);
    vec3 view = normalize(cameraPosition - on);
    vec3 side = cross(axis, view);
    float flat01 = length(side);
    world = on + side / max(flat01, 1e-3) * position.x * mix(aFrom.w, aTo.w, t);
    // Looking down the shaft there is no side to show, and next to the lens it would be a wall.
    vGain *= smoothstep(0.12, 0.5, flat01) * smoothstep(5.0, 16.0, distance(cameraPosition, on)) * uAir.z;
    if (aKind.x > 2.5 && aKind.y < 0.0) vGain = aKind.z * uShow.z * smoothstep(0.5, 3.0, distance(cameraPosition, on));
  } else if (aKind.x < 1.5) {
    vec3 view = cameraPosition - aFrom.xyz;
    float away = length(view); view /= away;
    // The glare of a lamp belongs to whoever stands in front of it.
    vGain *= 0.18 + 0.82 * smoothstep(-0.15, 0.75, dot(view, aTo.xyz));
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    world = aFrom.xyz + view * 3.0 + (right * position.x + up * position.y) * aFrom.w * (0.5 + away * 0.009);
  } else {
    world = aFrom.xyz + vec3(position.x * aTo.x, (position.y * 0.5 + 0.5) * aTo.y, 0.0);
    // A curtain dissolves before the camera walks through it.
    vGain *= smoothstep(3.0, 14.0, abs(cameraPosition.z - aFrom.z)) * uAir.w;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uBeam, uMist; uniform vec4 uAir; varying vec2 vP; varying vec4 vKind; varying float vGain; varying float vLength;
${NOISE_GLSL}
void main() {
  if (vGain < 0.0005) discard;
  vec3 c;
  if (vKind.x < 0.5 || vKind.x > 2.5) {
    float t = vP.y * 0.5 + 0.5;
    float body = 1.0 - vP.x * vP.x;
    body *= body;
    // Bright at the lamp, thin over the grass, gone before touching it.
    float along = (0.24 + 0.76 * exp(-t * 3.6)) * smoothstep(0.0, 0.03, t) * smoothstep(1.0, 0.62, t);
    // Dust streaks run along the ray. Round blotches would read as dirty smoke in front of the buildings.
    float smoke = 0.72 + 0.56 * fbm(vec2(vP.x * 2.6 + vKind.w * 9.0, t * vLength * 0.035 - uAir.x * 0.03 + vKind.w * 31.0));
    c = uBeam * 0.24 * body * along * smoke;
  } else if (vKind.x < 1.5) {
    float r = length(vP);
    float edge = smoothstep(1.0, 0.55, r);
    float glow = exp(-r * 8.0) * 1.2 + exp(-r * 3.2) * 0.1;
    // Short horizontal streak of the lens.
    float streak = exp(-abs(vP.y) * 70.0) * exp(-abs(vP.x) * 4.6) * 0.5;
    c = uBeam * uAir.y * (glow + streak) * edge;
  } else {
    float h = vP.y * 0.5 + 0.5;
    float drift = fbm(vec2(vP.x * 5.0 + vKind.w * 13.0 + uAir.x * 0.018, h * 2.2 - uAir.x * 0.01));
    float body = smoothstep(0.0, 0.08, h) * pow(1.0 - h, 1.6) * smoothstep(1.0, 0.7, abs(vP.x));
    c = uMist * 0.07 * body * (0.35 + 1.1 * drift);
  }
  gl_FragColor = vec4(c * vGain, 1.0);
}`;

/** Air made visible: light shafts, lamp halos and curtains of mist, all in one additive draw. */
export class Atmosphere {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  /** Output of each tower, 0..1. */
  readonly towers = new Vector4(1, 1, 1, 1);
  /** Seconds, strength of the halos, share of the shafts and share of the mist that are left. */
  private readonly air = new Vector4(0, 1, 1, 1);
  /** Ceremony: strength of the beams, opening of their fan, and the lone lamp. */
  private readonly show = new Vector3();
  private readonly uniforms;
  private readonly beam: Color;
  private readonly mist: Color;
  private readonly halo: number;

  constructor(preset: LightPreset, floodlights: readonly Vector3[], rich: boolean) {
    this.beam = new Color(preset.beams.color).multiplyScalar(preset.beams.intensity);
    this.mist = new Color(preset.mist.color).multiplyScalar(preset.mist.intensity);
    this.halo = preset.halo;
    const from: number[] = [], to: number[] = [], kind: number[] = [];
    floodlights.forEach((f, i) => {
      const home = f.z < 0, side = Math.sign(f.x) || 1;
      for (const [x, y, z, width, share] of home ? HOME_SHAFTS : FAR_SHAFTS) {
        from.push(f.x, f.y, f.z, Math.min(1.7, width * 0.6));
        to.push(-side * x, y, z, width);
        kind.push(SHAFT, i, share, (i * 0.37 + x * 0.113 + 5) % 1);
      }
      const aim = new Vector3(0, 1, home ? 9 : 88).sub(f).normalize();
      from.push(f.x, f.y, f.z, 13);
      to.push(aim.x, aim.y, aim.z, 0);
      kind.push(HALO, i, 1, 0);
      for (const [turn, radius, y, width, share] of BEAMS) {
        from.push(f.x, f.y, f.z, 0.5);
        to.push(turn + i * 0.29, radius, y, width);
        kind.push(BEAM, i, share, (i * 0.37 + turn) % 1);
      }
    });
    from.push(...SOLO, 0.35);
    to.push(0, 0, 0, 0.95);
    kind.push(BEAM, -1, 2.3, 0);
    // The cheapest tier keeps shafts and halos: they are what sells the night.
    if (rich) for (const [z, half, height, strength] of CURTAINS) {
      from.push(0, 0.2, z, 0);
      to.push(half, height, 0, 0);
      kind.push(MIST, -1, strength, (z * 0.171 + 9) % 1);
    }
    const quad = new PlaneGeometry(2, 2, 1, 6);
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', quad.getAttribute('position'));
    g.setIndex(quad.getIndex());
    g.instanceCount = kind.length / 4;
    g.setAttribute('aFrom', new InstancedBufferAttribute(new Float32Array(from), 4));
    g.setAttribute('aTo', new InstancedBufferAttribute(new Float32Array(to), 4));
    g.setAttribute('aKind', new InstancedBufferAttribute(new Float32Array(kind), 4));
    this.uniforms = { uTowers: { value: this.towers }, uBeam: { value: new Color() }, uMist: { value: new Color() }, uAir: { value: this.air }, uShow: { value: this.show } };
    this.mesh = new Mesh(g, new ShaderMaterial({
      name: 'atmosphere', uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    }));
    this.mesh.name = 'atmosphere';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 3;
  }

  /** Shafts lean towards `tint`. */
  update(f: RigFrame, tint: Color): void {
    const u = this.uniforms, thick = f.air, calm = f.quiet;
    u.uBeam.value.copy(this.beam).lerp(tint, f.lean).multiplyScalar(thick);
    u.uMist.value.copy(this.mist).multiplyScalar(thick * f.lit);
    this.show.set(f.beams, f.fan, f.solo);
    this.air.set(f.time, (this.halo * f.flare) / Math.max(thick, 0.01), 1 - HUSH_BEAMS * calm, 1 - HUSH_MIST * calm);
  }

  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
