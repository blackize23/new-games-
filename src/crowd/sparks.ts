/** Everything that glows or drifts over the stands in one draw call: phone torches, camera flashes and coloured smoke. */
import {
  BufferAttribute, CustomBlending, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Sphere, UniformsLib, UniformsUtils, Vector3,
} from 'three';
import type { SeatLayout } from '../engine/viewContracts';
import { HUSH_VERTEX, hushUniform } from '../shaders/hush';
import { isHomeEnd, SECTOR } from './people';
import { random } from './random';
import type { CrowdUniforms } from './uniforms';

/** Seconds a flare burns. */
const SMOKE_TIME = 9;
/** Lights behind the goal that only the champions' ceremony sees, as a share of the others. */
const CLOSE = 0.5;

const VERTEX = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute vec4 aSpot, aSpark;
uniform float uTime, uPhones, uFlashes; uniform vec2 uSmoke; uniform vec3 uKit[4];
varying vec2 vPoint; varying vec4 vGlow; varying vec3 vPuff;
${HUSH_VERTEX}
void main() {
  vPoint = position.xy; vPuff = vec3(aSpark.y * 50.0, aSpark.x * 30.0, 0.0);
  vec3 at = aSpot.xyz; vec2 size = vec2(0.0); vec4 glow = vec4(0.0);
  if (aSpot.w < 0.5) {
    // A torch held up high, or a flash that lasts an instant.
    at += vec3(0.09 * sin(uTime * 0.9 + aSpark.x * 6.28), 1.98 + 0.05 * sin(uTime * 1.3 + aSpark.y * 40.0), 0.0);
    // In the great moments everybody takes the picture, also those behind the goal, and the flashes are large enough to be seen over a whole stand.
    float great = smoothstep(1.5, 4.0, uFlashes), here = mix(1.0, great, aSpark.z);
    float torch = here * smoothstep(aSpark.x, aSpark.x + 0.12, uPhones) * step(0.001, uPhones) * (0.75 + 0.25 * sin(uTime * 2.0 + aSpark.y * 50.0));
    float tick = uTime * 3.3 + aSpark.y * 91.0, shot = fract(sin(floor(tick) * 12.9898 + aSpark.x * 78.233) * 43758.5453);
    float flash = here * step(1.0 - 0.035 * uFlashes, shot) * exp(-mix(9.0, 3.6, great) * fract(tick));
    float light = torch * 1.5 + flash * 5.0;
    size = vec2(0.13 * torch + mix(0.4, 0.9, great) * flash);
    // Never thinner than a pixel and a half: far lights must not flicker.
    float dist = length((viewMatrix * vec4(at, 1.0)).xyz);
    size = light > 0.01 ? max(size, vec2(dist * 0.0016)) : vec2(0.0);
    glow = vec4(mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 0.86, 0.66), step(0.75, aSpark.y)) * light, 0.0);
  } else {
    float age = uTime - uSmoke.x - aSpark.x * ${(SMOKE_TIME * 0.45).toFixed(2)};
    float life = age / (${(SMOKE_TIME * 0.55).toFixed(2)});
    if (life > 0.0 && life < 1.0 && uSmoke.y > -0.5 && abs(aSpot.w - 1.0 - uSmoke.y) < 0.5) {
      float grow = sqrt(life);
      at += vec3(sin(aSpark.y * 60.0 + life * 2.0) * 1.6 * life + life * 1.4, 1.5 + 5.0 * grow, cos(aSpark.y * 37.0) * 1.0 * life);
      size = vec2(0.7 + 3.1 * grow);
      int club = int(uSmoke.y + 0.5);
      float heat = exp(-life * 7.0);
      float dense = 0.62 * smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.35, 1.0, life));
      vec3 dye = mix(uKit[club], vec3(dot(uKit[club], vec3(0.33))), 0.12) * 0.42 + 0.03;
      vPuff.z = life;
      glow = vec4(dye * dense * (1.0 + 1.6 * heat), dense);
    }
  }
  vHush = quietAt(at);
  glow.rgb *= 1.0 - 0.65 * max(vHush, 0.0);
  vGlow = glow;
  vec4 mvPosition = viewMatrix * vec4(at, 1.0);
  mvPosition.xy += position.xy * size;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAGMENT = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec2 vPoint; varying vec4 vGlow; varying vec3 vPuff;
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(grain(i), grain(i + vec2(1.0, 0.0)), f.x), mix(grain(i + vec2(0.0, 1.0)), grain(i + 1.0), f.x), f.y);
}
void main() {
  float r = dot(vPoint, vPoint);
  if (r > 1.0) discard;
  float soft = pow(max(1.0 - r, 0.0), 3.0);
  if (vGlow.a > 0.0) {
    // Torn edges: a billboard must never look like a ball.
    vec2 q = vPoint * 2.1 + vPuff.xy + vec2(0.0, -1.5 * vPuff.z);
    float n = 0.6 * cloud(q) + 0.28 * cloud(q * 2.3) + 0.12 * cloud(q * 4.9);
    soft = smoothstep(0.12, 0.75, (1.0 - r) * (0.35 + 1.1 * n) - 0.55 * r * (1.0 - n)) * (0.65 + 0.5 * n);
  }
  gl_FragColor = vGlow * soft;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #ifdef USE_FOG
  gl_FragColor.rgb *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  #endif
}`;

/** Lights and smoke over the seats. */
export function createSparks(seats: SeatLayout, lights: number, puffs: number, uniforms: CrowdUniforms): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const rnd = random(4242 + seats.count);
  const spot: number[] = [], spark: number[] = [];
  for (let n = 0, tries = 0; n < lights && tries < lights * 8; tries++) {
    const s = Math.floor(rnd() * seats.count);
    const [x, y, z] = [seats.data[s * 4]!, seats.data[s * 4 + 1]!, seats.data[s * 4 + 2]!];
    // Nothing twinkles right behind the goal: the eye belongs to the ball.
    if (isHomeEnd(z) && Math.abs(x) < 7 && y < 6) continue;
    spot.push(x, y, z, 0);
    spark.push(rnd() * 0.88, rnd(), 0, 0);
    n++;
  }
  // More of them in the end behind the goal, for the ceremony of the champions only.
  const close: number[] = [];
  for (let i = 0; i < seats.count; i++) if (isHomeEnd(seats.data[i * 4 + 2]!) && seats.sector[i] !== SECTOR.closed) close.push(i);
  for (let n = Math.round(lights * CLOSE); n > 0 && close.length > 0; n--) {
    const s = close[Math.floor(rnd() * close.length)]!;
    spot.push(seats.data[s * 4]!, seats.data[s * 4 + 1]!, seats.data[s * 4 + 2]!, 0);
    spark.push(rnd() * 0.88, rnd(), 1, 0);
  }
  const flare = (ends: number[], group: number, count: number): void => {
    const nests = [0.12, 0.88, 0.7].map((k) => ends[Math.floor(k * ends.length)]).filter((s): s is number => s !== undefined);
    for (let i = 0; i < count && nests.length > 0; i++) {
      const s = nests[i % nests.length]!;
      spot.push(seats.data[s * 4]! + (rnd() - 0.5), seats.data[s * 4 + 1]!, seats.data[s * 4 + 2]! + (rnd() - 0.5), 1 + group);
      spark.push(i / count, rnd(), 0, 0);
    }
  };
  const home: number[] = [], away: number[] = [];
  for (let i = 0; i < seats.count; i++) {
    const x = seats.data[i * 4]!, z = seats.data[i * 4 + 2]!;
    if (isHomeEnd(z)) { if (Math.abs(x) > 9 && Math.abs(x) < 19 && seats.data[i * 4 + 1]! < 7) home.push(i); } else if (seats.sector[i] === SECTOR.away) away.push(i);
  }
  home.sort((a, b) => seats.data[a * 4]! - seats.data[b * 4]!);
  flare(home, 0, puffs);
  flare(away, 2, Math.floor(puffs / 2));

  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aSpot', new InstancedBufferAttribute(Float32Array.from(spot), 4));
  g.setAttribute('aSpark', new InstancedBufferAttribute(Float32Array.from(spark), 4));
  g.instanceCount = spot.length / 4;
  g.boundingSphere = new Sphere(new Vector3(0, 8, 52), 95);
  const m = new ShaderMaterial({
    name: 'crowd-sparks', vertexShader: VERTEX, fragmentShader: FRAGMENT, fog: true, transparent: true, depthWrite: false,
    // Premultiplied colours: zero alpha adds light, anything else covers.
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
    uniforms: UniformsUtils.merge([UniformsLib.fog]),
  });
  for (const k of ['uTime', 'uPhones', 'uFlashes', 'uSmoke', 'uKit']) m.uniforms[k] = uniforms[k]!;
  m.uniforms.uHush = hushUniform;
  const mesh = new Mesh(g, m);
  mesh.name = 'crowd-sparks';
  mesh.renderOrder = 2;
  return mesh;
}
