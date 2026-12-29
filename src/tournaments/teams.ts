/** Builds the public `TeamDef` of every club from its data. */
import type { CharacterLook, KitSpec, TeamDef } from '../core/contracts';
import { CLUB_IDS, CLUBS, type CastData, type ClubId } from './clubs';
import { KEEPER_KITS } from './kits';

/** Usual goalkeeper kit of each club: always far from its own shirt. */
const KEEPERS: Record<ClubId, keyof typeof KEEPER_KITS> = {
  caldera: 'sky', kites: 'orchid', aurea: 'sky', isfjell: 'orchid', selva: 'orchid', neon: 'indigo', hammer: 'plum', marea: 'orchid',
  vrana: 'sky', aqrab: 'indigo', baobab: 'sky', cime: 'plum', bruma: 'plum', motu: 'sky', trueno: 'indigo', ulivo: 'orchid',
};

/** Mean of the eight attributes. Tiers: 5★ ≥ 78, 4★ 70–77, 3★ below 70. */
export function overall(team: Pick<TeamDef, 'shooter' | 'keeper'>): number {
  const values = [...Object.values(team.shooter), ...Object.values(team.keeper)] as number[];
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function build(id: ClubId): TeamDef {
  const c = CLUBS[id];
  const kit: KitSpec = c.home;
  const keeperKit: KitSpec = KEEPER_KITS[KEEPERS[id]];
  const player = (p: CastData, role: CharacterLook['role']): CharacterLook =>
    ({ ...p, role, kit: role === 'keeper' ? keeperKit : kit, gloves: c.gloves });
  return {
    id, name: c.name, short: c.short, city: c.city, motto: c.motto, colors: c.colors, kit, keeperKit, stars: c.stars,
    shooter: c.shooter, keeper: c.keeper, tendencies: c.tendencies,
    players: { kickers: c.kickers.map((p) => player(p, 'kicker')), keeper: player(c.goalkeeper, 'keeper') },
  };
}

/** Every club of the game, strongest tier first. Treat as read-only: views and matches share these objects. */
export const TEAMS: readonly TeamDef[] = CLUB_IDS.map(build);
const BY_ID = new Map(TEAMS.map((t) => [t.id, t]));

/** Whether an id belongs to one of the sixteen clubs. */
export const isClub = (id: unknown): id is ClubId => typeof id === 'string' && BY_ID.has(id);

/** Club by id; unknown ids give the first club. */
export function getTeam(id: string): TeamDef { return BY_ID.get(id) ?? TEAMS[0]!; }
