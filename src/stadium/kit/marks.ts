/** Invented sponsors of the game and their marks, drawn as vectors. None of them exists. */
import { BRAND } from '../../core/constants';

type Ctx = CanvasRenderingContext2D;
/** Paints a panel of `w` × `h` pixels at the origin. */
export type Panel = (c: Ctx, w: number, h: number) => void;

/** Display face with safe fallbacks while the web font loads. */
export const display = (px: number, weight = 900): string => `italic ${weight} ${px}px Kanit, 'Arial Narrow', sans-serif`;
/** Information face. */
export const label = (px: number): string => `700 ${px}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;

/** Fill a polygon given as x, y pairs. */
export function polygon(c: Ctx, color: string, ...p: number[]): void {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
  c.closePath();
  c.fill();
}

/** Text with its left edge at x and its middle at y; returns the width. `track` = extra pixels between letters. */
export function text(c: Ctx, s: string, x: number, y: number, font: string, color: string, track = 0): number {
  c.font = font;
  c.fillStyle = color;
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  if (track === 0) {
    c.fillText(s, x, y);
    return c.measureText(s).width;
  }
  let at = x;
  for (const ch of s) { c.fillText(ch, at, y); at += c.measureText(ch).width + track; }
  return at - x - track;
}

const measure = (c: Ctx, s: string, font: string): number => { c.font = font; return c.measureText(s).width; };

/** Diagonal bars at the studio's 18° lean. */
export function slashes(c: Ctx, x: number, h: number, width: number, gap: number, count: number, color: string): void {
  const lean = h * 0.325;
  for (let i = 0; i < count; i++) {
    const a = x + i * (width + gap);
    polygon(c, color, a + lean, 0, a + lean + width, 0, a + width, h, a, h);
  }
}

const bolt = (c: Ctx, x: number, y: number, s: number, color: string): void =>
  polygon(c, color, x + 0.62 * s, y, x, y + 0.58 * s, x + 0.36 * s, y + 0.58 * s, x + 0.16 * s, y + s, x + 0.86 * s, y + 0.36 * s, x + 0.48 * s, y + 0.36 * s, x + 0.78 * s, y);

const hexagon = (c: Ctx, x: number, y: number, r: number, color: string): void => {
  const p: number[] = [];
  for (let i = 0; i < 6; i++) p.push(x + r * Math.cos(Math.PI / 6 + (i * Math.PI) / 3), y + r * Math.sin(Math.PI / 6 + (i * Math.PI) / 3));
  polygon(c, color, ...p);
};

function background(c: Ctx, w: number, h: number, from: string, to: string): void {
  const g = c.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, from);
  g.addColorStop(1, to);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
}

const t33: Panel = (c, w, h) => {
  background(c, w, h, '#0b0f12', '#141b20');
  slashes(c, w * 0.02, h, h * 0.1, h * 0.12, 4, '#47545c');
  slashes(c, w * 0.86, h, h * 0.1, h * 0.12, 4, '#2a343b');
  const x = w * 0.2;
  const a = text(c, 'T33', x, h * 0.54, display(h * 0.98), '#ffffff');
  text(c, 'STUDIOS', x + a + h * 0.28, h * 0.54, display(h * 0.62, 800), '#9aa6ae', h * 0.05);
  c.fillStyle = BRAND.lime;
  c.fillRect(x, h * 0.9, a, h * 0.05);
};

const volta: Panel = (c, w, h) => {
  background(c, w, h, '#1a0f45', '#3a1a8c');
  bolt(c, w * 0.07, h * 0.08, h * 0.84, '#ffd23e');
  const a = text(c, 'VOLTA', w * 0.18, h * 0.55, display(h * 0.96), '#ffffff', h * 0.03);
  text(c, 'ENERGÍA QUE EMPUJA', w * 0.18 + a + h * 0.4, h * 0.56, label(h * 0.4), '#ffd23e', 2);
};

const voltaAlt: Panel = (c, w, h) => {
  background(c, w, h, '#e0a800', '#f6c92b');
  for (let i = 0; i < 6; i++) bolt(c, w * (0.02 + i * 0.045), h * 0.14, h * 0.72, '#24104f');
  text(c, 'VOLTA', w * 0.36, h * 0.55, display(h * 0.96), '#24104f', h * 0.03);
  bolt(c, w * 0.9, h * 0.14, h * 0.72, '#24104f');
};

const kobre: Panel = (c, w, h) => {
  background(c, w, h, '#16110d', '#2c1c12');
  const x = w * 0.13, y = h * 0.5;
  hexagon(c, x, y, h * 0.44, '#e08a4a');
  hexagon(c, x, y, h * 0.33, '#1a130e');
  polygon(c, '#e08a4a', x - h * 0.17, y - h * 0.2, x - h * 0.06, y - h * 0.2, x - h * 0.06, y + h * 0.2, x - h * 0.17, y + h * 0.2);
  polygon(c, '#e08a4a', x - h * 0.04, y, x + h * 0.13, y - h * 0.2, x + h * 0.25, y - h * 0.2, x + h * 0.08, y, x + h * 0.25, y + h * 0.2, x + h * 0.13, y + h * 0.2);
  const a = text(c, 'KOBRE', w * 0.22, h * 0.55, `900 ${h * 0.8}px Kanit, sans-serif`, '#f2c9a4', h * 0.16);
  text(c, 'METAL VIVO', w * 0.22 + a + h * 0.5, h * 0.56, label(h * 0.42), '#e08a4a', 4);
};

const kobreAlt: Panel = (c, w, h) => {
  background(c, w, h, '#8c4317', '#c46a2c');
  for (let i = 0; i < 9; i++) hexagon(c, w * (0.04 + i * 0.05), h * (i % 2 ? 0.75 : 0.25), h * 0.26, i % 3 ? '#a85520' : '#e9a66c');
  text(c, 'KOBRE', w * 0.52, h * 0.55, `900 ${h * 0.82}px Kanit, sans-serif`, '#fff3e6', h * 0.18);
};

const nube: Panel = (c, w, h) => {
  background(c, w, h, '#08304f', '#0f5f8e');
  const x = w * 0.11, y = h * 0.58;
  c.fillStyle = '#ffffff';
  for (const [dx, dy, r] of [[-0.34, 0.1, 0.2], [0, -0.06, 0.32], [0.36, 0.08, 0.23]] as const) { c.beginPath(); c.arc(x + dx * h, y + dy * h, r * h, 0, 7); c.fill(); }
  c.fillRect(x - h * 0.36, y + h * 0.06, h * 0.74, h * 0.25);
  text(c, '9', x - h * 0.13, y + h * 0.02, display(h * 0.5), '#0d4f78');
  const a = text(c, 'NUBE', w * 0.2, h * 0.55, `800 ${h * 0.86}px Kanit, sans-serif`, '#ffffff', 2);
  text(c, '9', w * 0.2 + a + h * 0.22, h * 0.55, display(h * 0.96), '#7fd6ff');
  text(c, 'VUELA BAJO', w * 0.62, h * 0.56, label(h * 0.44), '#bfe9ff', 6);
};

const azotea: Panel = (c, w, h) => {
  background(c, w, h, '#3a0f33', '#7a1f55');
  const x = w * 0.05, y = h * 0.84;
  polygon(c, '#ffb38a', x, y, x, y - h * 0.3, x + h * 0.26, y - h * 0.3, x + h * 0.26, y - h * 0.6, x + h * 0.5, y - h * 0.6, x + h * 0.5, y - h * 0.42,
    x + h * 0.74, y - h * 0.42, x + h * 0.74, y - h * 0.18, x + h, y - h * 0.18, x + h, y);
  c.fillStyle = '#ffb38a';
  c.fillRect(x + h * 0.35, y - h * 0.76, h * 0.05, h * 0.2);
  c.beginPath(); c.arc(x + h * 0.86, h * 0.24, h * 0.12, 0, 7); c.fill();
  const a = text(c, 'AZOTEA', w * 0.2, h * 0.55, display(h * 0.86, 800), '#ffe3d3', h * 0.06);
  text(c, 'RADIO · 99.1', w * 0.2 + a + h * 0.4, h * 0.56, label(h * 0.44), '#ffb38a', 3);
};

const rayo: Panel = (c, w, h) => {
  background(c, w, h, '#a31621', '#d8321f');
  const x = w * 0.1, y = h * 0.5;
  c.fillStyle = '#ffe08a';
  c.beginPath();
  for (let i = 0; i < 32; i++) { const r = h * (i % 2 ? 0.46 : 0.4), q = (i / 32) * Math.PI * 2; c.lineTo(x + Math.cos(q) * r, y + Math.sin(q) * r); }
  c.fill();
  bolt(c, x - h * 0.24, y - h * 0.3, h * 0.58, '#b51b1f');
  const a = text(c, 'RAYO', w * 0.19, h * 0.55, display(h * 0.94), '#ffffff');
  text(c, 'COLA', w * 0.19 + a + h * 0.16, h * 0.55, display(h * 0.94, 800), '#ffe08a');
  text(c, 'SACUDE LA SED', w * 0.785, h * 0.56, label(h * 0.36), '#ffffff', 1);
};

const rayoAlt: Panel = (c, w, h) => {
  background(c, w, h, '#f4b72a', '#ffd766');
  slashes(c, w * 0.6, h, h * 0.2, h * 0.16, 12, '#e24a26');
  text(c, 'RAYO COLA', w * 0.06, h * 0.55, display(h * 0.94), '#a8151d');
};

const eleven: Panel = (c, w, h) => {
  background(c, w, h, '#0b0f12', '#0f1519');
  const s = 'A ONCE METROS NO HAY EXCUSAS';
  const px = Math.min(h * 0.62, ((h * 0.62 * w * 0.9) / measure(c, s, display(h * 0.62, 800))));
  text(c, s, (w - measure(c, s, display(px, 800))) / 2, h * 0.55, display(px, 800), '#dfe5e8');
};

/** Panels that rotate on the LED boards. */
export const SPONSORS: readonly Panel[] = [t33, volta, rayo, kobre, nube, azotea, eleven, voltaAlt, kobreAlt, rayoAlt];

const shout = (words: string): Panel => (c, w, h) => {
  c.fillStyle = '#000000';
  c.fillRect(0, 0, w, h);
  const font = display(h * 1.02);
  const width = measure(c, words, font);
  text(c, words, (w - width) / 2, h * 0.55, font, '#ffffff');
  slashes(c, w * 0.01, h, h * 0.16, h * 0.14, Math.floor((w - width) / 2 / (h * 0.3)) - 1, '#ffffff');
  slashes(c, (w + width) / 2 + h * 0.1, h, h * 0.16, h * 0.14, Math.floor((w - width) / 2 / (h * 0.3)) - 1, '#ffffff');
};

/** White-on-black cues: the board tints them with club colours. */
export const CUES: Record<'goal' | 'save' | 'miss' | 'edge', Panel> = {
  goal: shout('¡GOOOOOL!'), save: shout('PARADÓN'), miss: shout('¡UUUUY!'), edge: shout('AHORA O NUNCA'),
};
