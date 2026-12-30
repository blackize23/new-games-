import {
  CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace, UnsignedByteType, type Texture,
} from 'three';
import { random } from './random';

/** A canvas and its context. */
export function canvas2d(width: number, height: number, readback = false): CanvasRenderingContext2D {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d', { willReadFrequently: readback });
  if (!ctx) throw new Error('2D canvas is not available');
  return ctx;
}

/** Colour texture that shows a canvas. */
export function canvasTexture(ctx: CanvasRenderingContext2D, repeat = false, anisotropy = 4): CanvasTexture {
  const t = new CanvasTexture(ctx.canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = anisotropy;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

function dataTexture(data: Uint8Array, size: number, anisotropy: number): Texture {
  const t = new DataTexture(data as Uint8Array<ArrayBuffer>, size, size, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}

/** Tileable value-noise field with `octaves` octaves starting at `cells` cells per tile, stretched to 0..1. */
function field(size: number, cells: number, octaves: number, gain: number, seed: number): Float32Array {
  const out = new Float32Array(size * size);
  const rnd = random(seed);
  let amplitude = 1;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o;
    const grid = Float32Array.from({ length: n * n }, rnd);
    for (let y = 0; y < size; y++) {
      const v = (y / size) * n;
      const y0 = Math.floor(v), fy = v - y0, sy = fy * fy * (3 - 2 * fy);
      const row0 = (y0 % n) * n, row1 = ((y0 + 1) % n) * n;
      for (let x = 0; x < size; x++) {
        const u = (x / size) * n;
        const x0 = Math.floor(u), fx = u - x0, sx = fx * fx * (3 - 2 * fx);
        const a = x0 % n, b = (x0 + 1) % n;
        const top = grid[row0 + a]! * (1 - sx) + grid[row0 + b]! * sx;
        const low = grid[row1 + a]! * (1 - sx) + grid[row1 + b]! * sx;
        out[y * size + x]! += amplitude * (top * (1 - sy) + low * sy);
      }
    }
    amplitude *= gain;
  }
  let min = Infinity, max = -Infinity;
  for (const v of out) { min = Math.min(min, v); max = Math.max(max, v); }
  for (let i = 0; i < out.length; i++) out[i] = (out[i]! - min) / (max - min);
  return out;
}

/**
 * Shared tileable noise, 256²: R broad clouds, G independent clouds, B fine grain clouds, A white noise. One texture feeds
 * grass, concrete wear, cloth and LEDs.
 */
export function noiseTexture(): Texture {
  const size = 256;
  const r = field(size, 4, 5, 0.52, 11), g = field(size, 5, 5, 0.55, 23), b = field(size, 32, 3, 0.6, 37);
  const rnd = random(5);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = r[i]! * 255;
    data[i * 4 + 1] = g[i]! * 255;
    data[i * 4 + 2] = b[i]! * 255;
    data[i * 4 + 3] = rnd() * 255;
  }
  return dataTexture(data, size, 4);
}

/**
 * Tile of grass seen from above: thousands of painted blades. R = brightness (mean 0.5), GB = surface normal XZ,
 * A = hue of each blade. `size` pixels cover about one metre.
 */
export function turfTexture(size: number): Texture {
  const ctx = canvas2d(size, size, true);
  const rnd = random(77);
  const k = size / 1024;
  ctx.fillStyle = 'rgb(26,128,0)';
  ctx.fillRect(0, 0, size, size);
  ctx.lineCap = 'round';
  const blades = 8200;
  for (let i = 0; i < blades; i++) {
    const depth = i / blades;
    const x = rnd() * size, y = rnd() * size;
    // Mown grass leans mostly one way; the rest criss-crosses.
    const angle = -Math.PI / 2 + (rnd() - 0.5) * (rnd() < 0.7 ? 1.5 : 5);
    const length = (26 + 46 * rnd()) * k, bend = (rnd() - 0.5) * 0.9;
    const hue = Math.round(70 + 116 * rnd());
    const light = 38 + 150 * depth * (0.7 + 0.5 * rnd());
    const width = (3.4 + 3 * rnd()) * k;
    const dx = Math.cos(angle) * length, dy = Math.sin(angle) * length;
    const ex = Math.cos(angle + bend) * length, ey = Math.sin(angle + bend) * length;
    for (const ox of [-size, 0, size]) {
      if (x + ox < -80 * k || x + ox > size + 80 * k) continue;
      for (const oy of [-size, 0, size]) {
        if (y + oy < -80 * k || y + oy > size + 80 * k) continue;
        for (let s = 0; s < 3; s++) {
          const t0 = s / 3, t1 = (s + 1) / 3;
          ctx.strokeStyle = `rgb(${Math.round(light * (0.5 + 0.28 * s))},${hue},0)`;
          ctx.lineWidth = width * (1 - 0.27 * s);
          ctx.beginPath();
          ctx.moveTo(x + ox + dx * t0 + (ex - dx) * t0 * t0, y + oy + dy * t0 + (ey - dy) * t0 * t0);
          ctx.lineTo(x + ox + dx * t1 + (ex - dx) * t1 * t1, y + oy + dy * t1 + (ey - dy) * t1 * t1);
          ctx.stroke();
        }
      }
    }
  }
  const src = ctx.getImageData(0, 0, size, size).data;
  const data = new Uint8Array(size * size * 4);
  let sum = 0;
  for (let i = 0; i < size * size; i++) sum += src[i * 4]!;
  const gain = 127.5 / (sum / (size * size));
  const at = (x: number, y: number): number => src[(((y + size) % size) * size + ((x + size) % size)) * 4]!;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const dx = (at(x - 1, y) - at(x + 1, y)) / 255, dy = (at(x, y - 1) - at(x, y + 1)) / 255;
      const l = 1 / Math.hypot(dx * 2.2, dy * 2.2, 1);
      data[i] = Math.min(255, src[i]! * gain);
      data[i + 1] = 127.5 + 127.5 * dx * 2.2 * l;
      data[i + 2] = 127.5 + 127.5 * dy * 2.2 * l;
      data[i + 3] = src[i + 1]!;
    }
  }
  return dataTexture(data, size, 8);
}
