/** Card mosaic of the home end: every supporter lifts one card and the stand becomes a picture. */
import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3 } from 'three';
import type { SeatLayout } from '../engine/viewContracts';
import { patched } from './material';
import { isHomeEnd } from './people';
import { random } from './random';
import type { CrowdUniforms } from './uniforms';

/** Colour of a card. */
const FIRST = 0, SECOND = 1, PAPER = 2;

/** Rows a tier needs before figures can be read on it. */
const FIGURE_ROWS = 10;
/** Floors further apart than this belong to different tiers, m. */
const TIER_GAP = 1;

/**
 * The picture, as cards: `x` metres along the stand from its middle, `v` 0..1 up the tier, `height` of the tier in metres.
 * Two big leaning ones over rays that open from the goal; low stands only have the rays.
 */
export function cardAt(x: number, v: number, height: number, rows: number): number {
  const y = v - 0.5, s = x / (height * 1.5) - y * 0.22;
  const one = (cx: number): boolean => {
    const d = s - cx;
    // A falling flag: with a level one the figure would be a seven.
    const flag = d < 0 && d > -0.23 && y < 0.5 + d * 1.5 && y > 0.3 + d * 1.5;
    return (Math.abs(d) < 0.09 && Math.abs(y) < 0.44) || flag;
  };
  if (rows >= FIGURE_ROWS) {
    if (one(-0.24) || one(0.36)) return PAPER;
    if (Math.abs(s) < 0.85) return FIRST;
  }
  const ray = Math.atan2(x, 7 + v * height) * 5.2;
  return Math.abs(ray - Math.round(ray)) < 0.25 ? SECOND : FIRST;
}

/** One card per seat of the home end. */
export function createTifo(seats: SeatLayout, uniforms: CrowdUniforms): Mesh<InstancedBufferGeometry> {
  const rnd = random(9 + seats.count);
  const own: number[] = [];
  for (let i = 0; i < seats.count; i++) if (isHomeEnd(seats.data[i * 4 + 2]!)) own.push(i);
  // Floors of the rows, grouped in tiers: each tier shows the whole picture.
  const floors = [...new Set(own.map((s) => seats.data[s * 4 + 1]!))].sort((a, b) => a - b);
  const tiers: number[][] = [];
  floors.forEach((y, i) => { if (i === 0 || y - floors[i - 1]! > TIER_GAP) tiers.push([y]); else tiers[tiers.length - 1]!.push(y); });
  const spot = new Float32Array(own.length * 4), card = new Float32Array(own.length * 4);
  own.forEach((s, i) => {
    const [x, y, z, yaw] = [seats.data[s * 4]!, seats.data[s * 4 + 1]!, seats.data[s * 4 + 2]!, seats.data[s * 4 + 3]!];
    const tier = tiers.find((t) => y >= t[0]! && y <= t[t.length - 1]!)!;
    const height = Math.max(1, tier[tier.length - 1]! - tier[0]!);
    // A few people hold the card late or not at all.
    spot.set([x, y, z, yaw], i * 4);
    card.set([rnd(), rnd() < 0.03 ? -1 : cardAt(x, (y - tier[0]!) / height, height, tier.length), Math.min(0.6, Math.abs(x) * 0.02) + rnd() * 0.25, rnd()], i * 4);
  });
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aSpot', new InstancedBufferAttribute(spot, 4));
  g.setAttribute('aCard', new InstancedBufferAttribute(card, 4));
  g.instanceCount = own.length;
  g.boundingSphere = new Sphere(new Vector3(0, 8, -16), 45);
  const material = patched('crowd-tifo', uniforms, (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSpot, aCard; uniform float uTime, uTifo; uniform vec3 uKit[4]; varying vec3 vCard;')
      .replace('#include <beginnormal_vertex>', /* glsl */ `
float lifted = smoothstep(aCard.z, aCard.z + 0.15, uTifo * 1.02) * step(-0.5, aCard.y);
float tilt = (1.0 - lifted) * 1.5 + 0.1 + 0.07 * sin(uTime * 1.9 + aCard.x * 30.0 + aSpot.x * 0.5);
vec3 objectNormal = vec3(0.0, sin(tilt), cos(tilt));
vec3 person = vec3(position.x * 0.27, 1.72 + lifted * 0.32 + position.y * 0.3 * cos(tilt), 0.28 - position.y * 0.3 * sin(tilt)) * vec3(lifted > 0.0 ? 1.0 : 0.0);
person.x += (aCard.w - 0.5) * 0.04; person.y += (aCard.x - 0.5) * 0.06 * lifted;
float c = cos(aSpot.w), sn = sin(aSpot.w);
person = vec3(person.x * c + person.z * sn, person.y, person.z * c - person.x * sn);
objectNormal = vec3(objectNormal.z * sn, objectNormal.y, objectNormal.z * c);
// White figures, unless the club is pale: then its second colour.
vec3 figure = dot(uKit[0], vec3(0.3, 0.55, 0.15)) > 0.28 ? uKit[1] : vec3(0.62, 0.6, 0.55);
vCard = (aCard.y < 0.5 ? uKit[0] : aCard.y < 1.5 ? uKit[1] : figure) * (0.72 + 0.16 * aCard.w);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = person + aSpot.xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCard;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vCard;');
  });
  const mesh = new Mesh(g, material);
  mesh.name = 'crowd-tifo';
  mesh.visible = false;
  return mesh;
}
