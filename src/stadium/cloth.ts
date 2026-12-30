import { DoubleSide, Mesh, MeshStandardMaterial, type BufferGeometry, type CanvasTexture } from 'three';
import { quieten } from '../shaders/hush';
import { Batch, type Baker } from './kit/Batch';
import { slashes } from './kit/marks';
import type { VenueUniforms } from './kit/materials';
import { random } from './kit/random';
import { canvas2d, canvasTexture } from './kit/textures';

/** A painted supporters' banner: words, cloth, ink and how it was made. */
export interface Slogan { words: string; cloth: string; ink: string; second?: string; style: 'brush' | 'stencil' | 'halves' }

/** Where a banner hangs, in the local frame of a side: left end, width, top edge and depth. */
export interface BannerPlace { slogan: number; x: number; width: number; y: number; z: number; height: number }

const LINES = 16, WIDTH = 2048, LINE = 128;

/** Cloth banners painted by the crowd, all in one texture and one mesh. */
export class Banners {
  private readonly batch = new Batch();
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: CanvasTexture;
  private mesh: Mesh<BufferGeometry, MeshStandardMaterial> | null = null;
  private readonly rnd = random(912);

  constructor(private readonly slogans: readonly Slogan[], private readonly uniforms: VenueUniforms) {
    this.ctx = canvas2d(WIDTH, LINE * LINES / 2);
    this.texture = canvasTexture(this.ctx, false, 8);
    this.paint();
  }

  /** Frame of the side the next banners hang on. */
  at(x: number, y: number, z: number, yaw: number): this { this.batch.at(x, y, z, yaw); return this; }

  /** Hang a banner: it sags between its ties and ripples a little. */
  hang(p: BannerPlace): void {
    const { batch: b, rnd } = this;
    const [column, line] = [p.slogan % 2, Math.floor(p.slogan / 2)];
    const u0 = column / 2 + 0.002, u1 = (column + 1) / 2 - 0.002;
    const v1 = 1 - line / (LINES / 2) - 0.004, v0 = 1 - (line + 1) / (LINES / 2) + 0.004;
    const nx = Math.max(6, Math.round(p.width / 0.4)), ny = 3;
    const ties = Math.max(2, Math.round(p.width / 1.5));
    const phase = rnd() * 9;
    const first = b.vertices;
    b.paint('#ffffff', 0, 0.86 + 0.14 * rnd());
    for (let j = 0; j <= ny; j++) {
      const t = j / ny;
      for (let i = 0; i <= nx; i++) {
        const s = i / nx;
        const sag = Math.abs(Math.sin(s * Math.PI * ties)) * 0.05;
        const wave = Math.sin(s * p.width * 2.7 + phase + t * 1.3) * 0.035 * t + Math.sin(s * p.width * 6.1 + phase * 2) * 0.012;
        const slope = Math.cos(s * p.width * 2.7 + phase + t * 1.3) * 0.3 * t;
        b.vertex(p.x + s * p.width, p.y - t * p.height - sag * (1 - t * 0.6), p.z + 0.03 + wave, -slope, 0, 1, u0 + (u1 - u0) * s, v1 + (v0 - v1) * t);
      }
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = first + j * (nx + 1) + i;
      b.tri(k, k + nx + 1, k + nx + 2);
      b.tri(k, k + nx + 2, k + 1);
    }
  }

  /** Finish the mesh. */
  build(bake: Baker): Mesh<BufferGeometry, MeshStandardMaterial> {
    const m = new MeshStandardMaterial({ map: this.texture, roughness: 0.92, side: DoubleSide });
    m.name = 'banners';
    m.onBeforeCompile = (s) => {
      s.uniforms.uHouse = this.uniforms.uHouse;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTint; attribute vec4 aLight; varying vec4 vTint; varying vec4 vBaked;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = aTint; vBaked = vec4(aLight.rgb * 8.0, aLight.a);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHouse; varying vec4 vTint; varying vec4 vBaked;')
        .replace('#include <color_fragment>', 'vec3 cloth = diffuseColor.rgb * vTint.rgb; diffuseColor.rgb = cloth * vBaked.a;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += cloth * vBaked.rgb * uHouse;');
      quieten(s, 1);
    };
    this.mesh = new Mesh(this.batch.build(bake), m);
    this.mesh.name = 'banners';
    return this.mesh;
  }

  /** Repaint (the web fonts have arrived). */
  paint(): void {
    this.slogans.forEach((s, i) => {
      const c = this.ctx;
      c.save();
      c.translate((i % 2) * (WIDTH / 2), Math.floor(i / 2) * LINE);
      c.beginPath();
      c.rect(0, 0, WIDTH / 2, LINE);
      c.clip();
      paintSlogan(c, s, WIDTH / 2, LINE, i + 1);
      c.restore();
    });
    this.texture.needsUpdate = true;
  }

  /** Free GPU memory. */
  dispose(): void {
    this.texture.dispose();
    this.mesh?.geometry.dispose();
    this.mesh?.material.dispose();
  }
}

function paintSlogan(c: CanvasRenderingContext2D, s: Slogan, w: number, h: number, seed: number): void {
  const rnd = random(seed * 977);
  c.fillStyle = s.cloth;
  c.fillRect(0, 0, w, h);
  if (s.style === 'halves') {
    c.fillStyle = s.second ?? s.ink;
    c.fillRect(0, h * 0.86, w, h * 0.14);
    c.fillRect(0, 0, w, h * 0.1);
  }
  if (s.style === 'stencil') slashes(c, w - h * 1.6, h, h * 0.16, h * 0.16, 5, s.second ?? s.ink);
  // Sheets sewn together, creases and stains.
  c.globalAlpha = 0.14;
  c.fillStyle = '#000';
  for (let x = w / 5; x < w - 10; x += w / 5) c.fillRect(x + rnd() * 20, 0, 2, h);
  for (let i = 0; i < 26; i++) { c.globalAlpha = 0.03 + rnd() * 0.06; c.fillRect(rnd() * w, rnd() * h, 60 + rnd() * 200, 1 + rnd() * 5); }
  c.globalAlpha = 1;
  // Fit the words, then wobble every letter: nobody owns a plotter in the stands.
  let px = h * 0.92;
  const face = (): string => (s.style === 'stencil' ? `800 ${px}px Kanit, 'Arial Narrow', sans-serif` : `italic 900 ${px}px Kanit, 'Arial Narrow', sans-serif`);
  c.font = face();
  const room = w * (s.style === 'stencil' ? 0.84 : 0.94);
  const width = c.measureText(s.words).width;
  const squeeze = Math.min(1, room / width);
  if (squeeze < 0.72) { px *= squeeze / 0.72; c.font = face(); }
  const total = c.measureText(s.words).width;
  const k = Math.min(1, room / total);
  let x = (w * (s.style === 'stencil' ? 0.45 : 0.5)) - (total * k) / 2;
  c.textBaseline = 'middle';
  c.fillStyle = s.ink;
  for (const ch of s.words) {
    c.save();
    c.translate(x, h * 0.54 + (rnd() - 0.5) * h * 0.07);
    c.rotate((rnd() - 0.5) * 0.05);
    c.scale(k, 1);
    c.fillText(ch, 0, 0);
    if (s.style === 'brush') {
      // A second, thinner coat that misses the first one, and drips.
      c.globalAlpha = 0.45;
      c.fillText(ch, 1.5 + rnd() * 2, 1 + rnd() * 2);
      c.globalAlpha = 0.8;
      if (ch !== ' ' && rnd() < 0.3) c.fillRect(px * (0.15 + 0.3 * rnd()), px * 0.2, 2.5, px * (0.12 + 0.25 * rnd()));
      c.globalAlpha = 1;
    }
    c.restore();
    x += c.measureText(ch).width * k;
  }
}
