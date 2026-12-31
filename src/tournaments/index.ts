/**
 * Clubs, crests, tournament and career: the public façade of `src/tournaments`. Nothing here knows about three.js or the
 * DOM. The app consumes these names; keep them stable.
 */
export { getTeam, isClub, overall, TEAMS } from './teams';
export { awayKit, kitDistance, resolveKits } from './kits';
export { crestSvg, type CrestOptions } from './crests';
export { COMPETITION, type RoundIndex } from './competition';
export { createTournament, restoreTournament, type TournamentState, type TournamentTie } from './Tournament';
export { createProgression, isNewerCareer } from './progression';
export { CAPTAIN_OPTIONS, captainChoices, DEFAULT_CAPTAIN, parseCaptain, type CaptainChoice } from './captain';
