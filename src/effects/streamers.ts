import { DoubleSide, Float32BufferAttribute, Mesh, MeshLambertMaterial, type Color } from 'three';
import { GUARD, InstancePool, type Guard } from './pool';

/** Segments of a paper serpentine: 28 triangles each. */
const SEGMENTS = 14;
const LIFE = 6.5;

const HEAD = /* glsl */ `
attribute vec4 aFrom, aVel, aTint, aPhys;
uniform float uTime, uNear;
varying vec3 vPiece;
#define PAPER
${GUARD}
/** Every point of the band flies the same path a little later than the one before: the roll unwinds by itself. */
vec3 placeBand() {
  float age = uTime - aFrom.w, life = aVel.w;
  if (age < 0.0 || age >= life) return vec3(0.0, -50.0, 0.0);
  float s = position.x, seed = aPhys.w, t = max(0.0, age - s * 0.5);
  float drag = aPhys.x, f = (1.0 - exp(-drag * t)) / drag;
  vec3 vel = aVel.xyz * exp(-drag * t);
  vel.y -= aPhys.y * f;
  vec3 at = aFrom.xyz + aVel.xyz * f;
  at.y -= aPhys.y * (t - f) / drag;
  float wind = fract(seed * 7.0), coil = s * (13.0 + 12.0 * wind) + 2.5 * sin(s * 5.0 + seed * 11.0) + seed * 20.0 + age * 1.5;
  float r = (0.06 + 0.1 * (1.0 - wind)) * (0.5 + 0.8 * s) * smoothstep(0.0, 0.6, t);
  at += vec3(cos(coil), 0.35 * sin(coil), sin(coil)) * r + vec3(sin(t * 1.7 + seed * 9.0), 0.0, cos(t * 1.3 + seed * 5.0)) * 0.22 * smoothstep(0.3, 1.5, t);
  vec3 v = (viewMatrix * vec4(at, 1.0)).xyz;
  float seen = guard(v, 0.05) * heroGuard(v, 0.05) * (uNear > 0.0 ? smoothstep(0.6 * uNear, uNear, -v.z) : 1.0);
  vec3 width = seen * normalize(vel + vec3(0.0, 0.001, 0.0)) * position.y * 0.06 * (1.0 - smoothstep(life - 0.5, life, age));
  at += width;
  at.y = max(at.y, 0.02 + 0.03 * fract(s * 7.0 + seed));
  return at;
}`;

/** Paper serpentines for won matches: one draw call, nothing on the CPU after the throw. */
export class Streamers {
  readonly mesh: Mesh;
  private readonly pool: InstancePool;
  private readonly time = { value: 0 };

  /** `near`: metres from the lens under which no roll is drawn. */
  constructor(size: number, guard: Guard, near = 0) {
    const position: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= SEGMENTS; i++) {
      position.push(i / SEGMENTS, -0.5, 0, i / SEGMENTS, 0.5, 0);
      if (i > 0) { const o = (i - 1) * 2; index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
    }
    this.pool = new InstancePool({ position: new Float32BufferAttribute(position, 3), index }, size);
    const material = new MeshLambertMaterial({ flatShading: true, side: DoubleSide });
    material.onBeforeCompile = (s) => {
      s.uniforms.uTime = this.time;
      s.uniforms.uNear = { value: near };
      s.uniforms.uBall = guard.ball;
      s.uniforms.uFace = guard.face;
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`)
        .replace('#include <begin_vertex>', 'vec3 transformed = placeBand(); vPiece = aTint.rgb;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPiece;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = vPiece;')
        .replace('#include <opaque_fragment>', 'outgoingLight += vPiece * 0.16;\n#include <opaque_fragment>');
    };
    this.mesh = new Mesh(this.pool.geometry, material);
    this.mesh.name = 'effects-streamers';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
  }

  /** Throw one roll. */
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, tint: Color, seed: number): void {
    const born = this.time.value;
    const { data } = this.pool;
    const o = this.pool.take(born + LIFE);
    data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = born;
    data[o + 4] = vx; data[o + 5] = vy; data[o + 6] = vz; data[o + 7] = LIFE;
    data[o + 12] = tint.r; data[o + 13] = tint.g; data[o + 14] = tint.b; data[o + 15] = 0;
    data[o + 16] = 1.5; data[o + 17] = 3.4; data[o + 18] = 0; data[o + 19] = seed;
  }

  tick(now: Float64Array): void { this.time.value = now[0]!; }
  commit(now: Float64Array): void { this.pool.commit(now); }
  clear(): void { this.pool.clear(); }
  get capacity(): number { return this.pool.size; }
  dispose(): void { this.pool.geometry.dispose(); (this.mesh.material as MeshLambertMaterial).dispose(); }
}
