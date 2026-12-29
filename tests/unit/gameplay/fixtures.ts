import type { CharacterLook, KeeperSkill, KitSpec, MatchSetup, ShooterSkill, TeamDef } from '../../../src/core/contracts';

/** Average squad attributes used by the balance models. */
export const SHOOTER: ShooterSkill = { power: 72, accuracy: 72, curve: 70, composure: 70 };
export const KEEPER: KeeperSkill = { reflexes: 72, reach: 72, reading: 70, composure: 70 };
export const TENDENCIES: TeamDef['tendencies'] = { left: 0.42, center: 0.14, right: 0.44, high: 0.35, panenka: 0.04, feint: 0.12, boldness: 0.55 };

const kit: KitSpec = { pattern: 'solid', primary: '#111111', secondary: '#ffffff', accent: '#beff00', shorts: '#111111', socks: '#111111', number: '#ffffff' };
const look = (role: 'kicker' | 'keeper', number: number, foot: 'L' | 'R' = 'R'): CharacterLook => ({
  name: `P${number}`, number, role, foot, skin: 3, hair: 'fade', hairColor: '#111111', facialHair: 'none', face: 0, build: 'athletic', height: 1,
  kit, boots: '#ffffff', gloves: '#ffffff', accessories: [],
});

/** A complete fictional team. */
export function makeTeam(id: string, patch: Partial<TeamDef> = {}): TeamDef {
  return {
    id, name: id.toUpperCase(), short: id.slice(0, 3).toUpperCase(), city: 'Testville', motto: { es: '-', en: '-' },
    colors: { primary: '#111111', secondary: '#ffffff', accent: '#beff00' }, kit, keeperKit: kit, stars: 3,
    shooter: SHOOTER, keeper: KEEPER, tendencies: TENDENCIES,
    players: { kickers: [look('kicker', 9), look('kicker', 10, 'L'), look('kicker', 7), look('kicker', 11), look('kicker', 8)], keeper: look('keeper', 1) },
    ...patch,
  };
}

/** A quick match setup. */
export function makeSetup(patch: Partial<MatchSetup> = {}): MatchSetup {
  return {
    mode: 'quick', home: makeTeam('home'), away: makeTeam('away'), humans: [], difficulty: 'pro', stadium: 'caldera', firstShooter: 'home', seed: 1, stakes: 0.3, ...patch,
  };
}
