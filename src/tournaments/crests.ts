/** Club crests as inline SVG strings: no DOM, no ids, no external resources. */
import type { TeamDef } from '../core/contracts';
import type { ClubId } from './clubs';
import { drawCrest, INK, type CrestArt } from './crestArt';
import { getTeam, isClub } from './teams';
import { flatten } from './vector';

/** Options of `crestSvg`. */
export interface CrestOptions {
  /** Width and height in CSS pixels. */
  size: number;
  /** Extra class for the `<svg>` element. */
  className?: string;
}

/** At or below this size the crest is drawn with heavier borders and without its finest cuts. */
const SMALL = 48;
/** Border widths in crest units (the box is 256): bright rim and ink keyline. */
const BORDER = { large: { rim: 5, ink: 7 }, small: { rim: 7, ink: 8 } } as const;
/** Longest border spike allowed at sharp corners, as a multiple of the stroke. */
const MITRE = 3.4;

const cache = new Map<string, string>();
const escape = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Square view box around the silhouette and its borders: every crest fills and centres in the space it is given. */
function frame(outline: readonly string[], border: number): string {
  const xs: number[] = [], ys: number[] = [];
  for (const shape of outline.flatMap((d) => flatten(d))) {
    shape.forEach(([x, y], i) => {
      // How far the mitred border reaches beyond this corner.
      const [px, py] = shape[(i + shape.length - 1) % shape.length]!, [nx, ny] = shape[(i + 1) % shape.length]!;
      const p = Math.hypot(x - px, y - py) || 1, n = Math.hypot(nx - x, ny - y) || 1;
      const bx = (x - px) / p - (nx - x) / n, by = (y - py) / p - (ny - y) / n;
      const open = Math.hypot(bx, by), sine = Math.sqrt(Math.max(1e-6, 1 - (open / 2) ** 2));
      const reach = open < 1e-6 ? 0 : (1 / sine <= MITRE ? border / sine : border) / open;
      xs.push(x - border * 0.8, x + border * 0.8, x + bx * reach);
      ys.push(y - border * 0.8, y + border * 0.8, y + by * reach);
    });
  }
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = Math.max(x1 - x0, y1 - y0) + 4;
  return [(x0 + x1 - size) / 2, (y0 + y1 - size) / 2, size, size].map((v) => Math.round(v * 10) / 10).join(' ');
}

function markup(art: CrestArt, small: boolean): string {
  const { rim, ink } = small ? BORDER.small : BORDER.large;
  const shape = art.outline.join('');
  const border = (color: string, width: number): string =>
    `<path d="${shape}" fill="${color}" stroke="${color}" stroke-width="${width * 2}" stroke-linejoin="miter" stroke-miterlimit="${MITRE}"/>`;
  const layers = art.layers.filter((l) => l.d !== '' && !(small && l.fine)).map((l) =>
    (l.width === undefined ? `<path d="${l.d}" fill="${l.color}"/>` : `<path d="${l.d}" fill="none" stroke="${l.color}" stroke-width="${l.width}" stroke-linejoin="miter" stroke-miterlimit="${MITRE}"/>`));
  return `viewBox="${frame(art.outline, rim + ink)}">${border(art.rim, rim + ink)}${border(INK, ink)}${layers.join('')}`;
}

/** Crest of a club as a complete `<svg>` element, sized for the place where it is shown. */
export function crestSvg(team: TeamDef, o: CrestOptions): string {
  const small = o.size <= SMALL;
  const { primary, secondary, accent } = team.colors;
  const key = [team.id, small, primary, secondary, accent].join();
  let body = cache.get(key);
  if (body === undefined) {
    const id = (isClub(team.id) ? team.id : getTeam(team.id).id) as ClubId;
    body = markup(drawCrest(id, team.colors), small);
    cache.set(key, body);
  }
  const cls = o.className ? ` class="${escape(o.className)}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${o.size}" height="${o.size}" role="img" aria-label="${escape(team.name)}"${cls} ${body}</svg>`;
}
