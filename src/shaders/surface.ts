/**
 * The materials under a magnifying glass: six tileable surfaces in one array texture, each with its normal, its roughness and its height. They are
 * worked out on the GPU when the game starts, so they weigh nothing to download, and their mipmaps make every weave and every pore melt away with
 * distance instead of shimmering. Whoever wants one includes `SURFACE_GLSL` and passes `surfaceUniform`.
 */
import {
  DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, WebGLArrayRenderTarget, type IUniform, type WebGLRenderer,
} from 'three';
import { FullScreen, passMaterial } from './post/fullscreen';

/** Layers of the array. */
export const SURFACE = { folds: 0, mesh: 1, skin: 2, leather: 3, concrete: 4, metal: 5 } as const;
const COUNT = Object.keys(SURFACE).length, SIZE = 512;

/** What nobody has worked out yet is flat, half rough and level. */
const flat = new DataArrayTexture(new Uint8Array(4 * COUNT).fill(128), 1, 1, COUNT);
flat.format = RGBAFormat;
flat.needsUpdate = true;

/** The array in use: RG = slope, B = roughness around 0.5, A = height. Shared by all materials. */
export const surfaceUniform: IUniform = { value: flat };

/** `surfaceAt` reads a layer (slope, roughness -0.5..0.5, height 0..1); `carve` tilts a view-space normal by a slope given on `uv`. */
export const SURFACE_GLSL = /* glsl */ `
uniform sampler2DArray uSurface;
vec4 surfaceAt(vec2 uv, int layer) { vec4 s = texture(uSurface, vec3(uv, float(layer))); return vec4(s.rg * 2.0 - 1.0, s.b - 0.5, s.a); }
/** Cotangent frame from the screen (Mikkelsen): works on any mesh, skinned or not, without tangents. at = position in view space. */
vec3 carve(vec3 n, vec3 at, vec2 uv, vec2 slope) {
  vec3 px = dFdx(at), py = dFdy(at);
  vec2 ux = dFdx(uv), uy = dFdy(uv);
  vec3 a = cross(py, n), b = cross(n, px), t = a * ux.x + b * uy.x, s = a * ux.y + b * uy.y;
  float size = max(dot(t, t), dot(s, s));
  return size < 1e-20 ? n : normalize(n - (t * slope.x + s * slope.y) * inversesqrt(size));
}`;

const BAKE = /* glsl */ `
uniform int uLayer;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 71.7)); }
/** Gradient noise that repeats every n cells, -0.7..0.7. */
float noise(vec2 p, vec2 n) {
  vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 a = mod(i, n), b = mod(i + 1.0, n);
#define G(c) (hash2(c) * 2.0 - 1.0)
  return mix(mix(dot(G(a), f), dot(G(vec2(b.x, a.y)), f - vec2(1, 0)), u.x), mix(dot(G(vec2(a.x, b.y)), f - vec2(0, 1)), dot(G(b), f - 1.0), u.x), u.y);
}
float cloud(vec2 uv, vec2 n) { return noise(uv * n, n) + 0.5 * noise(uv * n * 2.0, n * 2.0) + 0.25 * noise(uv * n * 4.0, n * 4.0) + 0.125 * noise(uv * n * 8.0, n * 8.0); }
/** Distances to the two nearest points of a scattered set, n per side. */
vec3 cells(vec2 uv, float n) {
  vec2 p = uv * n, i = floor(p), f = fract(p);
  float a = 9.0, b = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(x, y), c = mod(i + o, n), d = o + 0.15 + 0.7 * hash2(c) - f;
    float l = length(d);
    if (l < a) { b = a; a = l; id = hash(c + 5.0); } else b = min(b, l);
  }
  return vec3(a, b, id);
}
/** Height (x) and roughness (y) of a layer. */
vec2 shape(vec2 uv) {
  if (uLayer == ${SURFACE.folds}) {
    // Cloth hangs: creases start in one place, run slantwise and fork. Ridges of a warped noise do exactly that.
    vec2 w = vec2(cloud(uv + 0.31, vec2(3.0)), cloud(uv + 0.77, vec2(3.0)));
    vec2 q = uv + w * 0.14;
    float broad = cloud(q, vec2(2.0, 3.0));
    float a = noise(q * vec2(2.0, 4.0), vec2(2.0, 4.0)), b = noise(q * vec2(4.0, 7.0) + 3.0, vec2(4.0, 7.0));
    // Round backs: cloth is soft, only paper has edges.
    float crease = 1.0 - sqrt(a * a + 0.012) * 2.4, fine = 1.0 - sqrt(b * b + 0.02) * 2.4;
    return vec2(0.38 + 0.4 * broad + 0.42 * pow(max(crease, 0.0), 2.0) * clamp(0.55 + broad, 0.0, 1.0) + 0.1 * pow(max(fine, 0.0), 2.0), 0.5);
  }
  if (uLayer == ${SURFACE.mesh}) {
    // Sports jersey: staggered eyelets in a fine knit.
    vec2 p = uv * vec2(12.0, 14.0); p.x += 0.5 * mod(floor(p.y), 2.0);
    vec2 f = fract(p) - 0.5;
    float eye = smoothstep(0.34, 0.16, length(f * vec2(1.0, 0.86)));
    vec2 k = uv * vec2(72.0, 56.0);
    float loop = abs(sin(k.x * 3.14159)) * (0.7 + 0.3 * sin((k.y + abs(fract(k.x) - 0.5) * 1.6) * 6.28318));
    return vec2(0.62 - 0.55 * eye + 0.24 * loop * (1.0 - eye), 0.5 + 0.3 * eye - 0.12 * loop);
  }
  if (uLayer == ${SURFACE.skin}) {
    vec3 c = cells(uv, 26.0), d = cells(uv + 0.37, 47.0);
    float pore = smoothstep(0.3, 0.06, c.x) * (0.4 + 0.6 * c.z), crease = smoothstep(0.1, 0.0, d.y - d.x);
    float lump = cloud(uv, vec2(7.0));
    return vec2(0.62 + 0.24 * lump - 0.42 * pore - 0.13 * crease, 0.5 + 0.3 * pore + 0.5 * cloud(uv + 0.5, vec2(4.0)));
  }
  if (uLayer == ${SURFACE.leather}) {
    vec3 c = cells(uv, 22.0);
    float bead = smoothstep(0.0, 0.34, c.y - c.x);
    return vec2(0.25 + 0.6 * bead * (0.75 + 0.25 * c.z) + 0.05 * cloud(uv, vec2(8.0)), 0.62 - 0.24 * bead + 0.3 * cloud(uv + 0.2, vec2(3.0)));
  }
  if (uLayer == ${SURFACE.concrete}) {
    vec3 pit = cells(uv, 19.0), big = cells(uv + 0.6, 7.0);
    float grain = cloud(uv, vec2(24.0)), broad = cloud(uv, vec2(3.0));
    float hole = smoothstep(0.2, 0.05, pit.x) * step(0.55, pit.z) + smoothstep(0.1, 0.03, big.x) * step(0.6, big.z);
    float crack = smoothstep(0.035, 0.0, abs(noise(uv * 3.0 + cloud(uv, vec2(6.0)) * 0.5, vec2(3.0)))) * smoothstep(0.05, 0.3, broad + 0.1);
    float board = smoothstep(0.014, 0.0, abs(fract(uv.y * 4.0) - 0.5) * 0.25);
    return vec2(0.6 + 0.16 * grain + 0.22 * broad - 0.34 * hole - 0.34 * crack - 0.22 * board, 0.56 + 0.4 * broad + 0.22 * grain - 0.1 * hole);
  }
  // Metal: turned and brushed, with dents that the light finds.
  float brush = noise(uv * vec2(4.0, 190.0), vec2(4.0, 190.0)) + 0.7 * noise(uv * vec2(9.0, 90.0) + 9.0, vec2(9.0, 90.0)), dent = cloud(uv, vec2(5.0));
  return vec2(0.5 + 0.1 * brush + 0.2 * dent, 0.5 + 0.35 * brush + 0.35 * dent);
}
void main() {
  const float E = 1.0 / ${SIZE}.0;
  vec2 m = shape(vUv);
  // How steep a full step of height is: what makes cloth cloth and concrete concrete.
  float depth = uLayer == 0 ? 0.075 : uLayer == 1 ? 0.03 : uLayer == 2 ? 0.02 : uLayer == 3 ? 0.03 : uLayer == 4 ? 0.035 : 0.02;
  vec2 slope = vec2(shape(vUv + vec2(E, 0.0)).x - shape(vUv - vec2(E, 0.0)).x, shape(vUv + vec2(0.0, E)).x - shape(vUv - vec2(0.0, E)).x) / (2.0 * E) * depth;
  slope /= max(1.0, length(slope));
  outColor = vec4(slope * 0.5 + 0.5, clamp(m.y, 0.0, 1.0), clamp(m.x, 0.0, 1.0));
}`;

let target: WebGLArrayRenderTarget | null = null;

/** Work the surfaces out. Call it again when the GPU has forgotten them. */
export function bakeSurfaces(renderer: WebGLRenderer): void {
  target ??= new WebGLArrayRenderTarget(SIZE, SIZE, COUNT, {
    depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: 4,
  });
  const layer = { value: 0 }, material = passMaterial('surfaces', { uLayer: layer }, BAKE), screen = new FullScreen(material);
  const before = renderer.getRenderTarget();
  for (let i = 0; i < COUNT; i++) { layer.value = i; material.uniformsNeedUpdate = true; screen.draw(renderer, material, target, i); }
  renderer.setRenderTarget(before);
  screen.dispose();
  material.dispose();
  surfaceUniform.value = target.texture;
}

/** Free them. */
export function disposeSurfaces(): void {
  target?.dispose();
  target = null;
  surfaceUniform.value = flat;
}
