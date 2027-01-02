/**
 * Procedural kits: paints every KitPattern, name, numbers and trims on the atlas
 * that tools/blender/build_character.py lays out (see ATLAS there).
 */
import * as THREE from 'three';
import '@fontsource/kanit/800-italic.css';
import type { CharacterLook, KitSpec } from '../core/contracts';

/** Islands in atlas fractions: x0, y0, x1, y1 and the real size they cover in centimetres. */
const ISLANDS = {
  front: [0.0, 0.0, 0.36, 0.5, 48, 68], back: [0.36, 0.0, 0.72, 0.5, 48, 68],
  sleeveL: [0.72, 0.0, 1.0, 0.25, 50, 32], sleeveR: [0.72, 0.25, 1.0, 0.5, 50, 32],
  shortsFL: [0.0, 0.5, 0.25, 0.8, 33, 41], shortsFR: [0.25, 0.5, 0.5, 0.8, 33, 41],
  shortsBL: [0.5, 0.5, 0.75, 0.8, 33, 41], shortsBR: [0.75, 0.5, 1.0, 0.8, 33, 41],
  sock: [0.0, 0.8, 0.5, 1.0, 36, 38], collar: [0.5, 0.8, 1.0, 0.86, 48, 4],
} as const;
type Island = keyof typeof ISLANDS;
const GUTTER = 0.006;
/** Where the valley of a sock rib lies inside its period. */
const RIB_VALLEY = 0.75;
const FONT = "'Kanit', 'Barlow Condensed', 'Arial Narrow', sans-serif";

/** Resolves when the display face is ready, or after a short timeout with the fallback stack. */
export async function loadKitFont(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const load = document.fonts.load("italic 800 64px 'Kanit'", 'ABC0123456789').then(() => undefined, () => undefined);
  await Promise.race([load, new Promise<void>((r) => { setTimeout(r, 2500); })]);
}

function shade(hex: string, k: number): string {
  const c = new THREE.Color(hex);
  const h = { h: 0, s: 0, l: 0 };
  c.getHSL(h);
  c.setHSL(h.h, h.s, THREE.MathUtils.clamp(h.l + k, 0, 1));
  return `#${c.getHexString()}`;
}

function luminance(hex: string): number {
  const c = new THREE.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}

/** Colour with enough contrast against `bg`, preferring `want`. */
function legible(want: string, bg: string): string {
  const a = luminance(want) + 0.05, b = luminance(bg) + 0.05;
  if (Math.max(a, b) / Math.min(a, b) > 2.2) return want;
  return luminance(bg) > 0.3 ? '#0c1014' : '#ffffff';
}

class Painter {
  constructor(private readonly g: CanvasRenderingContext2D, private readonly size: number) {}

  /** Runs `draw` in centimetres with the origin at the island's top centre. */
  island(name: Island, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): void {
    const [x0, y0, x1, y1, w, h] = ISLANDS[name];
    const g = this.g, s = this.size;
    g.save();
    g.beginPath();
    g.rect(x0 * s, y0 * s, (x1 - x0) * s, (y1 - y0) * s);
    g.clip();
    const px = (x0 + GUTTER) * s, py = (y0 + GUTTER) * s;
    const pw = (x1 - x0 - 2 * GUTTER) * s, ph = (y1 - y0 - 2 * GUTTER) * s;
    g.translate(px + pw / 2, py);
    g.scale(pw / w, ph / h);
    draw(g, w, h);
    g.restore();
  }
}

/** Paints a body pattern on the shirt; `part` lets sleeves and shorts simplify it. */
function pattern(g: CanvasRenderingContext2D, k: KitSpec, w: number, h: number, part: 'body' | 'back' | 'sleeve'): void {
  const W = w / 2 + 4;
  const fill = (c: string): void => { g.fillStyle = c; g.fillRect(-W, -6, W * 2, h + 12); };
  fill(k.primary);
  const s = k.secondary;
  g.fillStyle = s;
  switch (k.pattern) {
    case 'solid': {
      const lg = g.createLinearGradient(0, 0, 0, h);
      lg.addColorStop(0, shade(k.primary, 0.035)); lg.addColorStop(1, shade(k.primary, -0.05));
      g.fillStyle = lg; g.fillRect(-W, -6, W * 2, h + 12);
      // Tonal diagonal knit so a plain shirt is never flat.
      g.globalAlpha = 0.5; g.fillStyle = shade(k.primary, -0.035);
      for (let x = -W - h; x < W + h; x += 5) { g.beginPath(); g.moveTo(x, h + 6); g.lineTo(x + 2.2, h + 6); g.lineTo(x + 2.2 + h * 0.33, -6); g.lineTo(x + h * 0.33, -6); g.fill(); }
      g.globalAlpha = 1;
      break;
    }
    case 'stripes':
      for (let x = -31.5; x < W; x += 14) g.fillRect(x, -6, 7, h + 12);
      break;
    case 'hoops':
      for (let y = -2; y < h; y += 17) g.fillRect(-W, y, W * 2, 8.5);
      break;
    case 'sash':
      // The sash is sewn into the shoulder and side seams; the back stays plain for the name.
      if (part === 'body') {
        g.beginPath(); g.moveTo(-26, 6); g.lineTo(-13, 2); g.lineTo(26, 54); g.lineTo(26, 72); g.fill();
        g.fillStyle = k.accent;
        g.beginPath(); g.moveTo(-26, 10); g.lineTo(-26, 8); g.lineTo(26, 74.5); g.lineTo(26, 76.5); g.fill();
      }
      break;
    case 'halves':
      if (part === 'body') g.fillRect(0, -6, W, h + 12);
      else if (part === 'back') g.fillRect(-W, -6, W, h + 12);
      break;
    case 'chevron':
      if (part !== 'sleeve') {
        for (let i = 0; i < 2; i++) {
          // Flatter on the back, so the tips stay behind the number plate and the ends still meet the front at the seams.
          const y = 22 + i * 11, tip = part === 'back' ? y + 4 : y + 8;
          g.beginPath(); g.moveTo(-W, y - 14); g.lineTo(0, tip); g.lineTo(W, y - 14); g.lineTo(W, y - 7); g.lineTo(0, tip + 7); g.lineTo(-W, y - 7); g.fill();
        }
      } else { g.fillRect(-W, 17, W * 2, 4); }
      break;
    case 'pinstripe':
      g.globalAlpha = 0.9;
      for (let x = -28; x < W; x += 5.6) g.fillRect(x - 0.35, -6, 0.7, h + 12);
      g.globalAlpha = 1;
      break;
    case 'gradient': {
      const lg = g.createLinearGradient(0, part === 'sleeve' ? 0 : 14, 0, part === 'sleeve' ? h : h * 0.95);
      lg.addColorStop(0, k.primary); lg.addColorStop(0.45, k.primary); lg.addColorStop(1, s);
      g.fillStyle = lg; g.fillRect(-W, -6, W * 2, h + 12);
      break;
    }
    case 'bolt':
      if (part !== 'sleeve') {
        g.save(); g.scale(part === 'back' ? -1 : 1, 1);
        g.beginPath(); g.moveTo(10, -4); g.lineTo(26, -4); g.lineTo(9, 27); g.lineTo(20, 27); g.lineTo(-17, 72); g.lineTo(-6, 38); g.lineTo(-18, 38); g.closePath(); g.fill();
        g.lineWidth = 1; g.strokeStyle = k.accent; g.stroke(); g.restore();
      }
      break;
    case 'checker':
      for (let y = 0, r = 0; y < h; y += 9.6, r++) for (let x = -28.8 - (r % 2 ? 9.6 : 0); x < W; x += 19.2) g.fillRect(x, y, 9.6, 9.6);
      break;
  }
}

function text(g: CanvasRenderingContext2D, str: string, x: number, y: number, size: number, maxWidth: number, color: string, outline: string, squash = 1): void {
  g.save();
  g.translate(x, y);
  g.font = `italic 800 ${size}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const w = g.measureText(str).width;
  const k = Math.min(1, maxWidth / Math.max(w, 0.01));
  g.scale(k * squash, 1);
  g.lineJoin = 'round';
  g.lineWidth = size * 0.13;
  g.strokeStyle = outline;
  g.strokeText(str, 0, 0);
  g.fillStyle = color;
  g.fillText(str, 0, 0);
  g.restore();
}

/** Stitching: a dark groove with a light thread. */
function seam(g: CanvasRenderingContext2D, pts: readonly (readonly [number, number])[], dark = 0.22): void {
  g.save();
  g.lineCap = 'round';
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = `rgba(4,8,18,${dark})`; g.lineWidth = 0.38; g.stroke();
  g.translate(0.28, 0.28);
  g.strokeStyle = 'rgba(255,255,255,0.13)'; g.lineWidth = 0.2; g.setLineDash([0.7, 0.5]); g.stroke();
  g.restore();
}

/** Club crest, centred and never clipped. Nothing is drawn until the image has arrived. */
function badge(g: CanvasRenderingContext2D, x: number, y: number, size: number, crest: CanvasImageSource | null): void {
  if (crest) g.drawImage(crest, x - size / 2, y - size / 2, size, size);
}

/** Paints a complete kit. The canvas is reused when the look changes; paint again once `crest` is available. */
export function paintKit(canvas: HTMLCanvasElement, look: CharacterLook, long: boolean, crest: CanvasImageSource | null): void {
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas is not available for kit textures');
  const k = look.kit;
  const size = canvas.width;
  const p = new Painter(g, size);
  g.fillStyle = k.primary; g.fillRect(0, 0, size, size);
  const numberBg = k.pattern === 'halves' || k.pattern === 'stripes' || k.pattern === 'checker' || k.pattern === 'hoops' ? k.secondary : k.primary;
  const num = legible(k.number, k.primary);
  const outline = luminance(num) > 0.35 ? shade(luminance(numberBg) < luminance(k.primary) ? numberBg : k.primary, -0.28) : '#f4f6f8';
  const sideTone = 'rgba(6,10,22,0.16)';

  p.island('front', (c, w, h) => {
    pattern(c, k, w, h, 'body');
    // Side mesh panels and hem.
    c.fillStyle = sideTone; c.fillRect(-w / 2 - 4, 22, 7.2, h); c.fillRect(w / 2 - 3.2, 22, 8, h);
    seam(c, [[-w / 2 + 3.4, 22], [-w / 2 + 3.4, h]]); seam(c, [[w / 2 - 3.4, 22], [w / 2 - 3.4, h]]);
    c.fillStyle = k.accent; c.fillRect(-w / 2 - 4, 59.9, w + 8, 1.0);
    seam(c, [[-w / 2 - 2, 59.4], [w / 2 + 2, 59.4]], 0.3);
    badge(c, 6.6, 19.0, 7.6, crest);
    text(c, String(look.number), -6.4, 21.6, 6.4, 7, num, outline, 0.86);
  });
  p.island('back', (c, w, h) => {
    pattern(c, k, w, h, 'back');
    if (k.pattern !== 'solid' && k.pattern !== 'gradient' && k.pattern !== 'pinstripe') {
      // Quiet plate behind name and number keeps them readable on busy patterns.
      c.save(); c.globalAlpha = 0.94; c.fillStyle = k.primary;
      c.beginPath(); c.moveTo(-13.4, 12); c.lineTo(14.6, 12); c.lineTo(13.2, 47); c.lineTo(-14.8, 47); c.closePath(); c.fill(); c.restore();
    }
    c.fillStyle = sideTone; c.fillRect(-w / 2 - 4, 22, 7.2, h); c.fillRect(w / 2 - 3.2, 22, 8, h);
    c.fillStyle = k.accent; c.fillRect(-w / 2 - 4, 59.9, w + 8, 1.0);
    seam(c, [[-w / 2 - 2, 59.4], [w / 2 + 2, 59.4]], 0.3);
    seam(c, [[-w / 2, 10.6], [w / 2, 10.6]], 0.2);
    text(c, look.name.toUpperCase(), 0, 17.4, 5.2, 25, num, outline, 0.82);
    text(c, String(look.number), 0, 43.0, 31, 26, num, outline, 0.80);
  });
  for (const s of ['sleeveL', 'sleeveR'] as const) p.island(s, (c, w) => {
    const h = long ? 62 : 32;
    c.scale(1, 32 / h);
    pattern(c, k, w, h, 'sleeve');
    const end = long ? 59.4 : 28.2;
    // The keeper's cuff disappears under the glove strap, so it takes the strap colour.
    c.fillStyle = look.role === 'keeper' ? '#15191f' : k.accent; c.fillRect(-w / 2 - 4, end - (long ? 3.4 : 5.3), w + 8, long ? 10 : 9);
    c.fillStyle = k.secondary; c.fillRect(-w / 2 - 4, end - (long ? 4.4 : 5.9), w + 8, 0.6);
    if (long) {   // Elbow pads: tone-on-tone quilted panels on the keeper shirt.
      c.fillStyle = 'rgba(6,10,22,0.24)'; c.beginPath(); c.ellipse(s === 'sleeveL' ? 12 : -12, 35, 6.4, 8.4, 0, 0, Math.PI * 2); c.fill();
      for (let i = -2; i <= 2; i++) seam(c, [[(s === 'sleeveL' ? 12 : -12) - 5, 35 + i * 3], [(s === 'sleeveL' ? 12 : -12) + 5, 35 + i * 3]], 0.34);
    }
    if (long) seam(c, [[-w / 2, end - 4.8], [w / 2, end - 4.8]], 0.3);
  });

  const sc = k.shorts;
  const trim = legible(k.accent, sc);
  for (const s of ['shortsFL', 'shortsFR', 'shortsBL', 'shortsBR'] as const) p.island(s, (c, w, h) => {
    const lg = c.createLinearGradient(0, 0, 0, h);
    lg.addColorStop(0, shade(sc, -0.03)); lg.addColorStop(1, shade(sc, 0.02));
    c.fillStyle = lg; c.fillRect(-w / 2 - 4, -4, w + 8, h + 8);
    // Outer side is +x on FL/BR and -x on FR/BL.
    const o = s === 'shortsFL' || s === 'shortsBR' ? 1 : -1;
    c.fillStyle = trim;
    c.beginPath(); c.moveTo(o * 17, 4); c.lineTo(o * 14.6, 4); c.lineTo(o * 13.2, 38); c.lineTo(o * 17, 38); c.fill();
    c.fillStyle = shade(sc, luminance(sc) > 0.5 ? -0.12 : 0.1);
    c.beginPath(); c.moveTo(o * 13.7, 4); c.lineTo(o * 13.0, 4); c.lineTo(o * 11.6, 38); c.lineTo(o * 12.3, 38); c.fill();
    seam(c, [[o * 14.4, 0], [o * 13.0, 38]], 0.3);
    seam(c, [[-w / 2, 37.6], [w / 2, 37.6]], 0.36);
    if (s === 'shortsFR') text(c, String(look.number), 2.4, 33.6, 7, 9, legible(k.number, sc), luminance(sc) > 0.4 ? '#ffffff' : shade(sc, -0.12), 0.9);
    if (s === 'shortsFL') badge(c, -2.6, 31.0, 5.6, crest);
  });

  p.island('collar', (c, w, h) => {
    // Ribbed band: fine valleys, and the seam that sews it to the shirt.
    c.fillStyle = k.primary; c.fillRect(-w / 2 - 3, -3, w + 6, h + 6);
    c.fillStyle = 'rgba(6,10,22,0.16)';
    for (let i = 0; i < 72; i++) c.fillRect(-w / 2 + (i + 0.5) * (w / 72) - 0.09, -3, 0.18, h + 6);
    c.fillStyle = 'rgba(6,10,22,0.28)'; c.fillRect(-w / 2 - 3, -3, w + 6, 3.55);
  });

  p.island('sock', (c, w, h) => {
    c.fillStyle = k.socks; c.fillRect(-w / 2 - 3, -3, w + 6, h + 6);
    // Ribbed knit: the valleys of the 24 ribs that SOCK_SEGMENTS in build_character.py models.
    c.fillStyle = 'rgba(0,0,0,0.10)';
    for (let i = 0; i < 24; i++) c.fillRect(-w / 2 + (i + RIB_VALLEY) * (w / 24) - 0.16, -3, 0.32, h + 6);
    const band = legible(k.accent, k.socks);
    c.fillStyle = band; c.fillRect(-w / 2 - 3, 1.4, w + 6, 1.15); c.fillRect(-w / 2 - 3, 3.4, w + 6, 1.15);
  });
}

/** Creates the texture that wraps a painted kit canvas. */
export function createKitTexture(size: number): { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return { canvas, texture };
}
