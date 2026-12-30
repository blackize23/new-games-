/**
 * Sprites of the far spectators. They are drawn on the CPU from the same body and poses as the close ones, once per size,
 * so they need no renderer, survive a lost GPU context and match what stands next to them. They carry materials and normals
 * instead of colours: every sprite is dressed and lit in the shader like a mesh.
 */
import { spriteBody } from './body';
import { packPoses, POSE_NAMES, POSES } from './poses';
import { BONE, HAIR, poseVertex, SCARF, SKIN, TOP, type PosedVertex } from './rig';

/** Views of a person from the front to the side, and the angle between them, rad. */
export const VIEWS = 4;
export const VIEW_STEP = Math.PI / 6;
/** Looks baked in the atlas: index in `HAIR_STYLES` and whether they wear a scarf. */
export const SPRITE_LOOKS = [{ hair: 1, scarf: false }, { hair: 2, scarf: true }, { hair: 5, scarf: true }] as const;
/** Part of the world a sprite covers, m. */
export const SPRITE_FRAME = { width: 1.3, bottom: 0, top: 2.14 } as const;
/** Cells per line. */
export const COLUMNS = 16;

/** Two RGBA8 layers: skin, top, accent, coverage | normal x, normal y, hair, light that reaches the body. */
export interface SpriteAtlas { width: number; height: number; cell: readonly [number, number]; rows: number; masks: Uint8Array; relief: Uint8Array }

const cache = new Map<number, SpriteAtlas>();
/** Samples per pixel side. */
const SUPER = 2;

/** Cell of a sprite. */
export const spriteCell = (pose: number, view: number, look: number): number => (look * POSE_NAMES.length + pose) * VIEWS + view;

/** Atlas with cells `cellWidth` pixels wide. */
export function spriteAtlas(cellWidth: number): SpriteAtlas {
  const known = cache.get(cellWidth);
  if (known) return known;
  const cw = cellWidth, ch = Math.round((cw * (SPRITE_FRAME.top - SPRITE_FRAME.bottom)) / SPRITE_FRAME.width);
  const cells = POSE_NAMES.length * VIEWS * SPRITE_LOOKS.length;
  const rows = Math.ceil(cells / COLUMNS);
  const width = cw * COLUMNS, height = ch * rows;
  const atlas: SpriteAtlas = { width, height, cell: [cw, ch], rows, masks: new Uint8Array(width * height * 4), relief: new Uint8Array(width * height * 4) };
  for (let i = 0; i < atlas.relief.length; i += 4) { atlas.relief[i] = 128; atlas.relief[i + 1] = 128; atlas.relief[i + 3] = 255; }
  const canvas = new Raster(cw * SUPER, ch * SUPER);
  const poses = packPoses();
  SPRITE_LOOKS.forEach((look, l) => {
    for (let p = 0; p < POSE_NAMES.length; p++) {
      const person = posed(poses, p, look.hair, look.scarf);
      for (let v = 0; v < VIEWS; v++) {
        canvas.draw(person, v * VIEW_STEP);
        const c = spriteCell(p, v, l);
        canvas.resolve(atlas, (c % COLUMNS) * cw, Math.floor(c / COLUMNS) * ch);
      }
    }
  });
  cache.set(cellWidth, atlas);
  return atlas;
}

/** x, y, z, nx, ny, nz per vertex plus materials. */
interface Posed { data: Float32Array; material: Uint8Array; index: Uint16Array }

const body = spriteBody();

function posed(poses: Float32Array, pose: number, hair: number, scarf: boolean): Posed {
  const n = body.position.length / 3;
  const data = new Float32Array(n * 6), material = new Uint8Array(n);
  const rest: PosedVertex = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 }, out = { ...rest };
  const held = POSE_NAMES[pose] === 'scarf';
  for (let i = 0; i < n; i++) {
    const [p, m, r] = [body.position, body.normal, body.rig];
    rest.x = p[i * 3]!; rest.y = p[i * 3 + 1]!; rest.z = p[i * 3 + 2]!;
    rest.nx = m[i * 3]!; rest.ny = m[i * 3 + 1]!; rest.nz = m[i * 3 + 2]!;
    const bone = r[i * 4]!;
    poseVertex(poses, pose, [bone, r[i * 4 + 1]!, r[i * 4 + 2]!, r[i * 4 + 3]!], hair, held || (!scarf && bone === BONE.wornScarf), rest, out);
    data.set([out.x, out.y, out.z, out.nx, out.ny, out.nz], i * 6);
    material[i] = r[i * 4 + 1]!;
  }
  return { data, material, index: body.index };
}


/** Tiny software rasteriser with a depth buffer. */
class Raster {
  private readonly depth: Float32Array;
  /** Material + 1, 0 where empty. */
  private readonly id: Uint8Array;
  private readonly nx: Float32Array;
  private readonly ny: Float32Array;
  private readonly up: Float32Array;
  private screen = new Float32Array(0);

  constructor(private readonly w: number, private readonly h: number) {
    const n = w * h;
    this.depth = new Float32Array(n);
    this.id = new Uint8Array(n);
    this.nx = new Float32Array(n);
    this.ny = new Float32Array(n);
    this.up = new Float32Array(n);
  }

  /** Orthographic view from `angle` around the person. */
  draw(person: Posed, angle: number): void {
    const { w, h, depth, id, nx, ny, up } = this;
    depth.fill(-1e9);
    id.fill(0);
    const c = Math.cos(angle), s = Math.sin(angle);
    const sx = w / SPRITE_FRAME.width, sy = h / (SPRITE_FRAME.top - SPRITE_FRAME.bottom);
    const { data, index, material } = person;
    // Screen x, y, depth and normal of every vertex.
    const v = this.screen.length >= data.length ? this.screen : (this.screen = new Float32Array(data.length));
    for (let i = 0; i < data.length; i += 6) {
      const x = data[i]!, y = data[i + 1]!, z = data[i + 2]!, gx = data[i + 3]!, gz = data[i + 5]!;
      v[i] = (x * c - z * s) * sx + w / 2; v[i + 1] = (y - SPRITE_FRAME.bottom) * sy; v[i + 2] = x * s + z * c;
      v[i + 3] = gx * c - gz * s; v[i + 4] = data[i + 4]!; v[i + 5] = y;
    }
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t]! * 6, b = index[t + 1]! * 6, d = index[t + 2]! * 6;
      const ax = v[a]!, ay = v[a + 1]!, bx = v[b]!, by = v[b + 1]!, dx = v[d]!, dy = v[d + 1]!;
      const area = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
      if (area <= 1e-6) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, dx))), x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx, dx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, dy))), y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by, dy)));
      const mat = material[index[t]!]! + 1;
      for (let y = y0; y <= y1; y++) {
        const py = y + 0.5 - ay;
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5 - ax;
          const wb = (px * (dy - ay) - py * (dx - ax)) / area, wd = ((bx - ax) * py - (by - ay) * px) / area, wa = 1 - wb - wd;
          if (wa < 0 || wb < 0 || wd < 0) continue;
          const z = v[a + 2]! * wa + v[b + 2]! * wb + v[d + 2]! * wd, o = y * w + x;
          if (z <= depth[o]!) continue;
          depth[o] = z;
          id[o] = mat;
          nx[o] = v[a + 3]! * wa + v[b + 3]! * wb + v[d + 3]! * wd;
          ny[o] = v[a + 4]! * wa + v[b + 4]! * wb + v[d + 4]! * wd;
          up[o] = v[a + 5]! * wa + v[b + 5]! * wb + v[d + 5]! * wd;
        }
      }
    }
  }

  /** Average the samples into the atlas. */
  resolve(atlas: SpriteAtlas, x0: number, y0: number): void {
    const [cw, ch] = atlas.cell;
    const { masks, relief } = atlas;
    const n = SUPER * SUPER, share = 255 / n;
    const count = new Uint8Array(6);
    // One-pixel margin: neighbours never bleed into each other.
    for (let y = 1; y < ch - 1; y++) for (let x = 1; x < cw - 1; x++) {
      let cover = 0, nx = 0, ny = 0, up = 0;
      for (let k = 0; k < n; k++) {
        const o = (y * SUPER + (k >> 1)) * this.w + x * SUPER + (k & 1);
        const id = this.id[o]!;
        if (id === 0) continue;
        if (cover++ === 0) count.fill(0);
        count[id]!++;
        nx += this.nx[o]!; ny += this.ny[o]!; up += this.up[o]!;
      }
      if (cover === 0) continue;
      const o = ((y0 + y) * atlas.width + x0 + x) * 4;
      masks[o] = count[SKIN + 1]! * share; masks[o + 1] = count[TOP + 1]! * share; masks[o + 2] = count[SCARF + 1]! * share; masks[o + 3] = cover * share;
      relief[o] = 127.5 + (127.5 * nx) / n; relief[o + 1] = 127.5 + (127.5 * ny) / n; relief[o + 2] = count[HAIR + 1]! * share;
      relief[o + 3] = 255 * Math.min(1, Math.max(0, (up / cover - 0.5) / 0.9));
    }
  }
}

/** Highest point of each pose in the atlas, m: sprites are cut there to save pixels. */
export function spriteTops(): Float32Array {
  return Float32Array.from(POSE_NAMES, (n) => {
    const p = POSES[n];
    const reach = Math.max(p.right[1], p.left[1]) + 1.36 + 0.16;
    return Math.min(SPRITE_FRAME.top, Math.max(reach, 1.9) - (1 - p.stand) * 0.38);
  });
}
