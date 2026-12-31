/** Big flags on poles and small ones in the hand: one instanced mesh whose cloth lives in the vertex shader. */
import { BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3 } from 'three';
import type { SeatLayout } from '../engine/viewContracts';
import { patched } from './material';
import { isHomeEnd, SECTOR } from './people';
import { random } from './random';
import type { CrowdUniforms } from './uniforms';

/** Length of the cloth of a full-size flag and of its pole, m. */
const CLOTH = { length: 2.3, height: 1.5 } as const;

/** x: along the cloth 0..1, y: down the cloth 0..1, z: 0 cloth, 1 pole. */
function flagGeometry(nx: number, ny: number): BufferGeometry {
  const p: number[] = [], index: number[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) p.push(i / nx, j / ny, 0);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + nx + 1;
    index.push(a, b, b + 1, a, b + 1, a + 1);
  }
  const first = p.length / 3;
  for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]] as const) p.push(x, y, 1);
  index.push(first, first + 1, first + 3, first, first + 3, first + 2);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(Float32Array.from(p), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(p.length).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  g.setIndex(index);
  return g;
}

/** Flags on the other end of the pitch: few, big, never at rest and in the lower rows, the ones seen over the shoulder of the keeper. */
const FAR_END = { flags: 8, onLow: 6, from: 114, below: 7, within: 24, scale: [1.2, 1.5], energy: 0.45, apart: 4.2 } as const;
/** Flags of the home end that are always in the picture of the shooter. */
const BESIDE = { flags: 6, onLow: 4, from: 7.5, to: 15, below: 9.5 } as const;
/** Share of the others that fly in the home end. */
const HOME_SHARE = 0.68;
/** Share for the visitors. */
const AWAY_SHARE = 0.14;

/** Seats looked at per flag before a part of the ground counts as full. */
const PATIENCE = 60;

/** Raise `count` flags over the seats. The centre of the terrace stays clear: the goal is in front of it. */
export function createFlags(seats: SeatLayout, count: number, fine: boolean, uniforms: CrowdUniforms): Mesh<InstancedBufferGeometry> {
  const rnd = random(77 + seats.count);
  const spots: number[][] = [];
  const ends: { home: number[]; other: number[]; away: number[]; far: number[] } = { home: [], other: [], away: [], far: [] };
  for (let i = 0; i < seats.count; i++) {
    const [x, y, z] = [seats.data[i * 4]!, seats.data[i * 4 + 1]!, seats.data[i * 4 + 2]!];
    const sector = seats.sector[i]!;
    if (sector === SECTOR.away) ends.away.push(i); else if (sector !== SECTOR.closed && z > FAR_END.from && y < FAR_END.below && Math.abs(x) < FAR_END.within) ends.far.push(i);
    if (sector >= SECTOR.neutral) continue;
    if (isHomeEnd(z)) { if (Math.abs(x) > 5.5 || y > 6.5) ends.home.push(i); } else if (z < 45) ends.other.push(i);
  }
  // Spread over the width of the far end, wherever there is one.
  const distant = ends.far.length === 0 ? 0 : fine ? FAR_END.flags : FAR_END.onLow;
  for (let tries = 0; spots.length < distant && tries < count * PATIENCE; tries++) {
    const s = ends.far[Math.floor(rnd() * ends.far.length)]!;
    const [x, y, z, yaw] = [seats.data[s * 4]!, seats.data[s * 4 + 1]!, seats.data[s * 4 + 2]!, seats.data[s * 4 + 3]!];
    if (spots.some((q) => Math.abs(q[0]! - x) < FAR_END.apart)) continue;
    spots.push([x, y, z, yaw, rnd(), FAR_END.scale[0] + (FAR_END.scale[1] - FAR_END.scale[0]) * rnd(), Math.floor(rnd() * 7), 0]);
  }
  // Some beside the goal, where the shooter looks when his kick goes in.
  const beside = ends.home.filter((s) => Math.abs(seats.data[s * 4]!) > BESIDE.from && Math.abs(seats.data[s * 4]!) < BESIDE.to && seats.data[s * 4 + 1]! < BESIDE.below);
  const close = distant + (fine ? BESIDE.flags : BESIDE.onLow);
  for (let tries = 0; beside.length > 0 && spots.length < close && tries < count * PATIENCE; tries++) {
    const s = beside[Math.floor(rnd() * beside.length)]!, side = spots.length % 2 === 0 ? 1 : -1;
    const [x, y, z, yaw] = [seats.data[s * 4]!, seats.data[s * 4 + 1]!, seats.data[s * 4 + 2]!, seats.data[s * 4 + 3]!];
    if (x * side < 0 || spots.some((q) => Math.hypot(q[0]! - x, q[1]! - y, q[2]! - z) < 2.4)) continue;
    spots.push([x, y, z, yaw, rnd(), 0.75 + 0.25 * rnd(), Math.floor(rnd() * 7), 0]);
  }
  // Who does not find room for all of his flags, or has no seat at all, leaves them to the next.
  let quota = spots.length;
  for (const [list, share] of [[ends.away, AWAY_SHARE], [ends.home, HOME_SHARE], [ends.other, 1]] as const) {
    quota = Math.min(count, quota + (count - close) * share);
    for (let tries = 0; list.length > 0 && spots.length < quota && tries < count * PATIENCE; tries++) {
      const s = list[Math.floor(rnd() * list.length)]!;
      const [x, y, z, yaw] = [seats.data[s * 4]!, seats.data[s * 4 + 1]!, seats.data[s * 4 + 2]!, seats.data[s * 4 + 3]!];
      const big = rnd() < 0.55;
      // Both halves of the end get the same.
      if (list === ends.home && x > 0 !== (spots.length % 2 === 0)) continue;
      if (spots.some((q) => Math.hypot(q[0]! - x, q[2]! - z) < (big ? 3 : 1.6))) continue;
      spots.push([x, y, z, yaw, rnd(), big ? 0.8 + 0.35 * rnd() : 0.34 + 0.16 * rnd(), Math.floor(rnd() * 7), seats.sector[s] === SECTOR.away ? 2 : 0]);
    }
  }
  const base = fine ? flagGeometry(10, 5) : flagGeometry(6, 3);
  const g = new InstancedBufferGeometry();
  g.index = base.index;
  g.attributes = base.attributes;
  g.instanceCount = spots.length;
  g.setAttribute('aSpot', new InstancedBufferAttribute(Float32Array.from(spots.flatMap((s) => s.slice(0, 4))), 4));
  g.setAttribute('aFlag', new InstancedBufferAttribute(Float32Array.from(spots.flatMap((s) => s.slice(4))), 4));
  g.boundingSphere = new Sphere(new Vector3(0, 8, 52), 95);
  const material = patched('crowd-flags', uniforms, (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
attribute vec4 aSpot, aFlag; uniform float uTime; uniform float uFlags[3]; uniform vec3 uKit[4]; varying vec3 vOne, vTwo; varying vec4 vFlag;
vec3 spun(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s); }`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
float big = aFlag.y;
float energy = max(uFlags[int(aFlag.w + 0.5)], step(1.18, big) * ${FAR_END.energy.toFixed(2)});
float wide = big * ${CLOTH.length.toFixed(2)}, tall = big * ${CLOTH.height.toFixed(2)}, pole = 0.55 + 1.9 * big;
float t = uTime * mix(3.2, 1.7, big) + aFlag.x * 40.0;
// The bearer swings the pole in a figure of eight; at rest it leans back on a shoulder.
float swing = sin(t) * 0.75 * energy + (aFlag.x - 0.5) * 0.35, tip = 0.22 * energy * sin(t * 2.0) + (1.0 - energy) * -0.35;
vec3 up = normalize(vec3(swing, 1.0, tip)), hand = vec3(0.12, 1.25, 0.15);
vec3 wind = normalize(vec3(-cos(t) * energy - 0.35, -0.55 * (1.0 - energy) - 0.1, 0.35 + 0.3 * sin(t * 0.7)));
vec3 across = normalize(cross(wind, up));
// A resting flag is gathered round its pole.
float open = 0.3 + 0.7 * smoothstep(0.05, 0.55, energy);
vec3 person, objectNormal = across;
if (position.z < 0.5) {
  float x = position.x, y = position.y;
  float amp = wide * (0.05 + 0.075 * energy), k = 7.5, w = uTime * (3.0 + 5.0 * energy) + aFlag.x * 20.0;
  float phase = x * k + y * 1.7 - w;
  float droop = (1.0 - energy) * 0.55 + 0.1;
  vec3 along = normalize(mix(wind, vec3(0.0, -1.0, 0.12), droop * smoothstep(0.0, 0.7, x) * 0.9));
  person = hand + up * (pole - y * tall * (1.0 - 0.3 * (1.0 - open) * x)) + along * (x * wide * open) + across * (sin(phase) * amp * smoothstep(0.0, 0.25, x));
  objectNormal = normalize(across - along * (cos(phase) * amp * k / wide) * smoothstep(0.0, 0.25, x));
} else person = hand + up * (position.y * (pole + 0.6) - 0.6) + across * (position.x * 0.014) + vec3(position.x * 0.014, 0.0, 0.0);
person = spun(person, aSpot.w); objectNormal = spun(objectNormal, aSpot.w);
int club = int(aFlag.w + 0.5);
vOne = uKit[club]; vTwo = uKit[club + 1];
vFlag = vec4(position.xy, position.z > 0.5 ? -1.0 : aFlag.z, big);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = person + aSpot.xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOne, vTwo; varying vec4 vFlag;')
      .replace('#include <color_fragment>', /* glsl */ `
vec2 f = vFlag.xy; int design = int(floor(vFlag.z + 0.5));
vec2 q = vec2((f.x - 0.5) * ${(CLOTH.length / CLOTH.height).toFixed(3)}, f.y - 0.5);
float d;
if (design == 0) d = abs(fract(f.y * 2.5) - 0.5) - 0.25;
else if (design == 1) d = abs(q.x * 0.6 + q.y) - 0.16;
else if (design == 2) d = q.x * 0.55 + q.y;
else if (design == 3) d = min(abs(q.x + 0.22), abs(q.y)) - 0.1;
else if (design == 4) d = abs(fract((q.x + q.y * 0.32) * 2.4) - 0.5) - 0.25;
else if (design == 5) d = max(abs(q.x), abs(q.y)) - 0.3 + 0.24 * step(0.12, abs(length(q) - 0.2));
else d = sign(q.x) * sign(q.y) * 0.1;
float edge = fwidth(d) + 1e-4;
vec3 cloth = design < 0 ? vec3(0.12, 0.11, 0.1) : mix(vOne, vTwo, smoothstep(-edge, edge, d));
diffuseColor.rgb = cloth * (design < 0 ? 1.0 : 0.82);`)
      // Light shines through the cloth.
      .replace('#include <emissivemap_fragment>', 'if (vFlag.z > -0.5) totalEmissiveRadiance += diffuseColor.rgb * (vFlag.w > 1.18 ? 0.5 : 0.07);');
  });
  material.side = DoubleSide;
  const mesh = new Mesh(g, material);
  mesh.name = 'crowd-flags';
  return mesh;
}
