/** Which club a player belongs to, and that club's crest as an image ready for the kit canvas. */
import type { CharacterLook, KitSpec, TeamDef } from '../core/contracts';
import { awayKit, crestSvg, TEAMS } from '../tournaments';

/** Requested crest size: at 48 the crest is drawn with bold borders and no hairlines, right for a chest badge. */
const DRAWING = 48;

const kitKey = (k: KitSpec): string => [k.pattern, k.primary, k.secondary, k.accent, k.shorts, k.socks, k.number].join().toLowerCase();

/** Null marks a kit or a name shared by several clubs: better no crest than the wrong one. */
type Register = Map<string, TeamDef | null>;
let byKit: Register | null = null;
let byPlayer: Register | null = null;

function note(register: Register, key: string, team: TeamDef): void {
  const known = register.get(key);
  register.set(key, known === undefined || known === team ? team : null);
}

/**
 * Club of a look. The look carries no club id: outfield players are recognised by their shirt (home or away), which also
 * covers the custom captain; everybody else by name, because a keeper may wear a neutral kit. Null for unknown players.
 */
export function clubOf(look: CharacterLook): TeamDef | null {
  if (!byKit || !byPlayer) {
    byKit = new Map();
    byPlayer = new Map();
    for (const t of TEAMS) {
      for (const k of [t.kit, awayKit(t.id), t.keeperKit]) if (k) note(byKit, kitKey(k), t);
      for (const p of [...t.players.kickers, t.players.keeper]) note(byPlayer, p.name.toLowerCase(), t);
    }
  }
  const named = byPlayer.get(look.name.toLowerCase());
  const dressed = byKit.get(kitKey(look.kit));
  return look.role === 'keeper' ? named ?? dressed ?? null : dressed ?? named ?? null;
}

const ready = new Map<string, HTMLImageElement>();
const pending = new Map<string, Promise<HTMLImageElement | null>>();

/** Crest that is already decoded, or null. */
export function crestImage(club: TeamDef): HTMLImageElement | null { return ready.get(club.id) ?? null; }

/** Decode a crest once per club. Resolves to null when the browser cannot rasterise it. */
export function loadCrest(club: TeamDef): Promise<HTMLImageElement | null> {
  let job = pending.get(club.id);
  if (!job) {
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(crestSvg(club, { size: DRAWING }))}`;
    job = img.decode().then(() => { ready.set(club.id, img); return img; }, () => null);
    pending.set(club.id, job);
  }
  return job;
}
