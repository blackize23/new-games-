import { Color, DoubleSide, Float32BufferAttribute, Mesh, MeshLambertMaterial, type Vector4 } from 'three';
import { landingTime } from './ballistics';
import { BALL_GUARD, InstancePool } from './pool';

/** Pieces with a body: the shape is bent out of one box by the vertex shader. */
export const PIECE = { stroke: 0, clod: 1, blade: 2, shard: 3, flake: 4 } as const;
export type Piece = (typeof PIECE)[keyof typeof PIECE];

/** Everything about one piece. One instance is reused by the recipes: set the fields, then `add()`. */
export class PieceSpec {
  x = 0; y = 0; z = 0; vx = 0; vy = 0; vz = 0;
  life = 1; size = 0.05; piece: Piece = PIECE.clod; spin = 8;
  gravity = 9.8; drag = 0.8;
  /** Sideways swing of falling paper, metres. */
  flutter = 0;
  /** Extra glint when a face catches the floodlights, 0..1. */
  foil = 0;
  seed = 0;
  /** Seconds spent lying on the grass before it is gone; `life` still rules. */
  readonly tint = new Color();
}

const GROUND = 0.012;

const HEAD = /* glsl */ `
attribute vec4 aFrom, aVel, aForm, aTint, aPhys;
uniform float uTime;
varying vec3 vPiece; varying float vFoil;
${BALL_GUARD}
vec3 turnAbout(vec3 v, vec3 axis, float a) { float c = cos(a), s = sin(a); return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c); }
float dent(vec3 b, float seed) { return fract(sin(dot(b, vec3(12.9898, 78.233, 37.719)) + seed * 91.7) * 43758.5453); }
/** The five pieces, bent out of a unit box. y is the long axis, z the thin one. */
vec3 pieceShape(vec3 b, float kind, float seed) {
  if (kind < 0.5) return vec3(b.x * 0.36 + b.y * 0.325, b.y, b.z * 0.012 + 0.12 * (b.y * b.y - 0.08));   // a stroke of the "11"
  if (kind < 1.5) return b * vec3(0.95, 1.0, 0.7) * (0.55 + 0.75 * dent(b, seed));                       // clod of soil
  if (kind < 2.5) return vec3(b.x * 0.15 * (1.0 - 0.85 * (b.y + 0.5)), b.y, b.z * 0.03 + 0.35 * (b.y + 0.5) * (b.y + 0.5)); // blade of grass
  if (kind < 3.5) return vec3(b.x * (0.30 - 0.26 * (b.y + 0.5)) + b.y * 0.325, b.y, b.z * 0.10);         // shard of light
  return b * vec3(0.8, 1.0, 0.06) * (0.6 + 0.6 * dent(b, seed));                                         // flake of paint
}
vec3 placePiece() {
  float age = uTime - aFrom.w, life = aVel.w;
  if (age < 0.0 || age >= life) return vec3(0.0, -50.0, 0.0);
  float land = aForm.w, drag = aPhys.x, seed = aPhys.w;
  float t = min(age, land), f = (1.0 - exp(-drag * t)) / drag;
  vec3 at = aFrom.xyz + aVel.xyz * f;
  at.y -= aPhys.y * (t - f) / drag;
  float swing = aPhys.z * smoothstep(0.1, 0.8, t);
  at.xz += swing * vec2(sin(t * 2.6 + seed * 40.0), cos(t * 2.1 + seed * 70.0));
  float size = aForm.x * (1.0 - smoothstep(max(0.0, life - 0.4), life, age));
  size *= ballGuard((viewMatrix * vec4(at, 1.0)).xyz, aForm.x * 0.5);
  vec3 b = pieceShape(position, aForm.y, seed) * size;
  vec3 axis = normalize(vec3(sin(seed * 50.0), 0.6 * cos(seed * 80.0), cos(seed * 50.0)) + vec3(0.0, 0.0, 0.01));
  vec3 air = turnAbout(turnAbout(b, axis, seed * 60.0 + aForm.z * t), vec3(0.0, 1.0, 0.0), seed * 30.0);
  float c = cos(seed * 47.0), s = sin(seed * 47.0);
  vec3 flat_ = vec3(b.x * c - b.y * s, b.z + ${GROUND} * seed, b.x * s + b.y * c);
  return at + mix(air, flat_, land > 50.0 ? 0.0 : smoothstep(land - 0.02, land + 0.06, age));
}`;

/** Unit box on eight corners: the lit faces come from flat shading, so corners can be shared. */
function box(): { position: Float32BufferAttribute; index: number[] } {
  const p: number[] = [];
  for (let i = 0; i < 8; i++) p.push((i & 1) - 0.5, ((i >> 1) & 1) - 0.5, ((i >> 2) & 1) - 0.5);
  return { position: new Float32BufferAttribute(p, 3), index: [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5] };
}

/** Turf, paper, shards and flakes: opaque, lit by the real lamps of the venue, one draw call. */
export class SolidField {
  readonly mesh: Mesh;
  readonly spec = new PieceSpec();
  private readonly pool: InstancePool;
  private readonly time = { value: 0 };

  constructor(size: number, ball: { value: Vector4 }) {
    this.pool = new InstancePool(box(), size);
    const material = new MeshLambertMaterial({ flatShading: true, side: DoubleSide });
    material.onBeforeCompile = (s) => {
      s.uniforms.uTime = this.time;
      s.uniforms.uBall = ball;
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`)
        .replace('#include <begin_vertex>', 'vec3 transformed = placePiece(); vPiece = aTint.rgb; vFoil = aTint.w;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPiece; varying float vFoil;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = vPiece;')
        // Thin things let some light through, and a face that turns to the lamps flashes.
        .replace('#include <opaque_fragment>', `outgoingLight += vPiece * (0.10 + vFoil * (0.12 + 2.6 * pow(abs(dot(normal, vec3(0.21, 0.88, 0.42))), 18.0)));
#include <opaque_fragment>`);
    };
    this.mesh = new Mesh(this.pool.geometry, material);
    this.mesh.name = 'effects-solids';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
  }

  /** Throw the piece described by `spec`. */
  add(): void {
    const s = this.spec;
    const born = this.time.value;
    const { data } = this.pool;
    let o = this.pool.take(born + s.life);
    data[o++] = s.x; data[o++] = s.y; data[o++] = s.z; data[o++] = born;
    data[o++] = s.vx; data[o++] = s.vy; data[o++] = s.vz; data[o++] = s.life;
    data[o++] = s.size; data[o++] = s.piece; data[o++] = s.spin; data[o++] = landingTime(s.y, s.vy, s.gravity, s.drag, GROUND);
    data[o++] = s.tint.r; data[o++] = s.tint.g; data[o++] = s.tint.b; data[o++] = s.foil;
    data[o++] = s.drag; data[o++] = s.gravity; data[o++] = s.flutter; data[o] = s.seed;
  }

  /** Move the clock before spawning. */
  tick(now: Float64Array): void { this.time.value = now[0]!; }
  /** Publish what was spawned. */
  commit(now: Float64Array): void { this.pool.commit(now); }
  clear(): void { this.pool.clear(); }
  get capacity(): number { return this.pool.size; }
  dispose(): void { this.pool.geometry.dispose(); (this.mesh.material as MeshLambertMaterial).dispose(); }
}
