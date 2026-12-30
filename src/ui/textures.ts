/** Print textures of the interface, drawn once at start-up and published as CSS variables. No image downloads. */

const CARBON = '#090B0D';

/** Small deterministic generator so the texture is the same in every run. */
function noise(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function paint(w: number, height: number, draw: (g: CanvasRenderingContext2D) => void): string {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = height;
  draw(c.getContext('2d')!);
  return `url(${c.toDataURL('image/png')})`;
}

/** Halftone ramp from solid (left) to nothing (right). Tiles vertically. */
function halftone(color: string): string {
  const pitch = 20;
  const cols = 14;
  return paint(pitch * cols, pitch * 2, (g) => {
    g.fillStyle = color;
    for (let row = -1; row <= 4; row++) {
      for (let col = -1; col <= cols; col++) {
        const x = (col + (row % 2 === 0 ? 0 : 0.5)) * pitch;
        const k = 1 - x / (pitch * (cols - 0.5));
        const r = pitch * 0.76 * Math.max(0, k) ** 0.8;
        g.beginPath();
        g.arc(x, row * pitch, r, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
}

/** The same ramp turned: solid below, nothing above. Tiles sideways. Used where panels stand on the bottom edge (phones). */
function halftoneUp(color: string): string {
  const pitch = 20;
  const rows = 12;
  return paint(pitch * 2, pitch * rows, (g) => {
    g.fillStyle = color;
    for (let row = -1; row <= rows; row++) {
      for (let col = -1; col <= 2; col++) {
        const y = (row + (col % 2 === 0 ? 0 : 0.5)) * pitch;
        g.beginPath();
        g.arc(col * pitch, y, pitch * 0.76 * Math.max(0, Math.min(1, y / (pitch * (rows - 0.5)))) ** 0.8, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
}

/** Fine grain that keeps the flat slabs from looking like a web page. */
function grain(): string {
  const rnd = noise(33);
  return paint(160, 160, (g) => {
    const img = g.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = rnd();
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v > 0.5 ? 255 : 0;
      img.data[i + 3] = Math.abs(v - 0.5) * 11;
    }
    g.putImageData(img, 0, 0);
  });
}

/** Mask of a line painted with chalk: broken edges, worn middle. */
function chalk(): string {
  const rnd = noise(11);
  return paint(640, 24, (g) => {
    g.fillStyle = '#fff';
    for (let x = 0; x < 640; x += 2) {
      const top = 4 + rnd() * 4;
      g.fillRect(x, top, 2, 24 - top - 4 - rnd() * 4);
    }
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 520; i++) { const r = rnd() * 1.7; g.beginPath(); g.arc(rnd() * 640, rnd() * 24, r, 0, Math.PI * 2); g.fill(); }
  });
}

/** Publish `--tone`, `--tone-up`, `--grain`, `--chalk` and `--logo` on an element. */
export function installTextures(root: HTMLElement): void {
  root.style.setProperty('--tone', halftone(CARBON));
  root.style.setProperty('--tone-up', halftoneUp(CARBON));
  root.style.setProperty('--grain', grain());
  root.style.setProperty('--chalk', chalk());
  // Light may only fall on the shape of the logo: the sheen of the reveal is masked with the official file.
  root.style.setProperty('--logo', `url(${new URL('./logos/11meters.webp', document.baseURI).href})`);
}
