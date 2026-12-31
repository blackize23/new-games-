import { Color, Float32BufferAttribute, Mesh, MeshLambertMaterial } from 'three';
import { landingTime } from './ballistics';
import { GUARD, InstancePool, type Guard } from './pool';

/** Pieces with a body: the shape is bent out of one box by the vertex shader. */
export const PIECE = { stroke: 0, clod: 1, blade: 2, flake: 3 } as const;
export type Piece = (typeof PIECE)[keyof typeof PIECE];

/** Everything about one piece. One instance is reused by the recipes: set the fields, then `add()`. */
export class PieceSpec {
  x = 0; y = 0; z = 0; vx = 0; vy = 0; vz = 0;
  life = 1; size = 0.05; piece: Piece = PIECE.clod; spin = 8;
  gravity = 9.8; drag = 0.8;
  /** Sideways swing of falling paper, metres. */
  flutter = 0;
  /** Paper: glint when a face catches the floodlights and a darker back, 0..1. */
  foil = 0;
  seed = 0;
  readonly tint = new Color();
}

const GROUND = 0.012;

const HEAD = /* glsl */ `
attribute vec4 aFrom, aVel, aForm, aTint, aPhys;
uniform float uTime;
varying vec3 vPiece, vFront; varying float vFoil, vNear;
#define PAPER
${GUARD}
vec3 turnAbout(vec3 v, vec3 axis, float a) { float c = cos(a), s = sin(a); return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c); }
float dent(vec3 b, float seed) { return fract(sin(dot(b, vec3(12.9898, 78.233, 37.719)) + seed * 91.7) * 43758.5453); }
/** The four pieces, bent out of a unit box. y is the long axis, z the thin one. */
vec3 pieceShape(vec3 b, float kind, float seed) {
  if (kind < 0.5) {
    // A stroke of the "11", folded once across: two corners of the box meet on the crease, so both halves have a face on each side.
    float y = -0.5 * (b.y + b.z), crease = 1.0 - 2.0 * abs(y);
    return vec3(b.x * 0.4 + y * 0.325, y, (crease - 0.5) * (0.12 + 0.16 * seed));
  }
  if (kind < 1.5) {
    // A lump of soil: the box is twisted, drawn to a point and dented, and no two faces stay parallel.
    float turn = (b.y + 0.5) * 0.8 + seed * 2.0, c = cos(turn), s = sin(turn);
    vec3 q = vec3(b.x * c - b.z * s, b.y * 0.8, b.x * s + b.z * c) * vec3(1.0 - 0.45 * (b.y + 0.5), 1.0, 0.85 - 0.3 * (b.y + 0.5));
    return q * (0.6 + 0.6 * dent(b, seed));
  }
  if (kind < 2.5) return vec3(b.x * 0.13 * (1.0 - 0.85 * (b.y + 0.5)), b.y, b.z * 0.03 + 0.35 * (b.y + 0.5) * (b.y + 0.5)); // blade of grass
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
  float size = aForm.x * (1.0 - smoothstep(life - min(0.4, life * 0.3), life, age));
  vec3 seen = (viewMatrix * vec4(at, 1.0)).xyz;
  size *= guard(seen, aForm.x * 0.5) * (aForm.y < 0.5 ? heroGuard(seen, aForm.x * 0.5) : 1.0);
  vNear = smoothstep(0.6, 1.5, -seen.z);
  vec3 b = pieceShape(position, aForm.y, seed) * size;
  vec3 axis = normalize(vec3(sin(seed * 50.0), 0.6 * cos(seed * 80.0), cos(seed * 50.0)) + vec3(0.0, 0.0, 0.01));
  vec3 air = turnAbout(turnAbout(b, axis, seed * 60.0 + aForm.z * t), vec3(0.0, 1.0, 0.0), seed * 30.0);
  vec3 front = turnAbout(turnAbout(vec3(0.0, 0.0, 1.0), axis, seed * 60.0 + aForm.z * t), vec3(0.0, 1.0, 0.0), seed * 30.0);
  float c = cos(seed * 47.0), s = sin(seed * 47.0), down = land > 50.0 ? 0.0 : smoothstep(land - 0.02, land + 0.06, age);
  vec3 flat_ = vec3(b.x * c - b.y * s, b.z + ${GROUND} * seed, b.x * s + b.y * c);
  vFront = (viewMatrix * vec4(mix(front, vec3(0.0, 1.0, 0.0), down), 0.0)).xyz;
  return at + mix(air, flat_, down);
}`;

/** Unit box on eight corners: the lit faces come from flat shading, so corners can be shared. */
function box(): { position: Float32BufferAttribute; index: number[] } {
  const p: number[] = [];
  for (let i = 0; i < 8; i++) p.push((i & 1) - 0.5, ((i >> 1) & 1) - 0.5, ((i >> 2) & 1) - 0.5);
  return { position: new Float32BufferAttribute(p, 3), index: [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5] };
}

/** Turf, paper and flakes: lit by the real lamps of the venue, solid except close to the lens, one draw call. */
export class SolidField {
  readonly mesh: Mesh;
  readonly spec = new PieceSpec();
  private readonly pool: InstancePool;
  private readonly time = { value: 0 };

  constructor(size: number, guard: Guard) {
    this.pool = new InstancePool(box(), size);
    const material = new MeshLambertMaterial({ flatShading: true, transparent: true });
    material.onBeforeCompile = (s) => {
      s.uniforms.uTime = this.time;
      s.uniforms.uBall = guard.ball;
      s.uniforms.uFace = guard.face;
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`)
        .replace('#include <begin_vertex>', 'vec3 transformed = placePiece(); vPiece = aTint.rgb; vFoil = aTint.w;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPiece, vFront; varying float vFoil, vNear;')
        // It dissolves before it touches the lens.
        .replace('#include <color_fragment>', 'diffuseColor = vec4(vPiece, vNear);')
        // Thin things let some light through, a face that turns to the lamps flashes and the back of the paper is matt and darker.
        .replace('#include <opaque_fragment>', `outgoingLight += vPiece * (0.10 + vFoil * (0.12 + 2.2 * pow(abs(dot(normal, vec3(0.21, 0.88, 0.42))), 18.0)));
outgoingLight *= 1.0 - 0.58 * vFoil * step(dot(normal, vFront), 0.0);
#include <opaque_fragment>`);
    };
    this.mesh = new Mesh(this.pool.geometry, material);
    this.mesh.name = 'effects-solids';
    // Before the net and everything else that lets light through: it writes depth like any solid thing.
    this.mesh.renderOrder = 0.5;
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
