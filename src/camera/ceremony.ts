import { BEAT, beat as at, SONG, span, type CeremonyScene } from '../ceremony/score';
import { HUG, HUG_OPEN, PLINTH } from '../ceremony/marks';
import { frameFigure, lookAt, lookBeside, place, type Window } from './lens';
import { clamp, ease, mix } from './motion';
import { beat, body, glass, tallness, type Shot, type ShotInput } from './rig';

/**
 * The ceremony of the champions. One idea and one move per picture, and every one of them is a function of the second of the song, so it can
 * be entered half way (another quality, a skipped replay) and never drifts away from the music. In front of the champions is +Z;
 * behind them are the goal and their own stand.
 */
export type CeremonyShot = `ceremony:${Exclude<CeremonyScene, 'impact'>}`;

/** True for the shots of this file. */
export const isCeremony = (name: string): name is CeremonyShot => name.startsWith('ceremony:');

/** Second of the song for a shot of `scene`: the song itself, or the clock of the shot while there is none. */
const now = (i: ShotInput, scene: CeremonyScene): number => i.song ?? span(scene).at + i.t;
/** How much of a stretch of the song is over, 0..1. Half of it, and still, for whoever wants no movement. */
function share(i: ShotInput, t: number, from: number, to: number): number { return i.calm ? 0.5 : clamp((t - from) / (to - from), 0, 1); }
const WHOLE: Window = { left: -0.86, right: 0.86, bottom: -0.8, top: 0.72 };
/** Above the word CAMPEONES and the name of the club, which take the lower third. */
const WORD: Window = { left: -0.88, right: 0.88, bottom: -0.35, top: 0.84 };
/** The same on a picture held upright, where they are as wide as the picture and far from filling its height: they stand on the word. */
const WORD_TALL: Window = { left: -0.88, right: 0.88, bottom: -0.33, top: 0.34 };

/** Low and ahead of him while he runs: the lens retreats at his speed and the ground goes by. */
const hero: Shot = (f, i) => {
  const { at: from, end } = span('hero');
  const k = share(i, now(i, 'hero'), from, end);
  const { p } = i.lead;
  // He makes for the place where they will catch him; the lens goes ahead on the side from which the goal and his own stand are behind him.
  if (i.first) i.rig.angle = Math.atan2(HUG.x - p.x, HUG.z - p.z);
  const a = i.rig.angle + mix(0.75, 0.95, k), d = mix(3.9, 3.1, k);
  place(f, p.x + Math.sin(a) * d, mix(0.42, 0.7, k), p.z + Math.cos(a) * d);
  frameFigure(f, body(p.x, p.z, mix(0, 0.35, k), 2.05, 0.75), WHOLE, i.aspect, 20, 64);
  glass(f, 0.45, 9, 1);
};

/** What he sees: from behind his shoulder the lens rises over him into his own people. */
const stand: Shot = (f, i) => {
  const { at: from, end } = span('stand');
  const k = ease(0.1 + 0.9 * share(i, now(i, 'stand'), from, end));
  const { p } = i.lead;
  const tall = tallness(i.aspect);
  place(f, p.x + 0.8, mix(1.05, 2.1, k), p.z + mix(2.6, 2.3, k));
  f.fov = mix(mix(44, 62, tall), mix(38, 56, tall), k);
  lookAt(f, p.x - mix(0.5, 3.5, k), mix(2.6, 4.6, k), -13);
  glass(f, 0.55, 11, 0.9);
};

/** The second hit is his roar: close, and coming round his face. */
const roar: Shot = (f, i) => {
  const { at: from, end } = span('roar');
  const k = share(i, now(i, 'roar'), from, end);
  const { p } = i.lead;
  const a = HUG_OPEN + mix(0.4, -0.5, k), d = mix(2.5, 2.05, k);
  place(f, p.x + Math.sin(a) * d, mix(1.12, 1.4, k), p.z + Math.cos(a) * d);
  frameFigure(f, body(p.x, p.z, 1.08, 2.08, 0.42), WHOLE, i.aspect, 16, 54);
  glass(f, 0.75, 5, 0.9);
};

/** Long lens on the grass beside him: they are all coming at us and never seem to arrive. */
const mates: Shot = (f, i) => {
  const { at: from, end } = span('mates');
  const k = share(i, now(i, 'mates'), from, end);
  const tall = tallness(i.aspect);
  place(f, HUG.x + mix(mix(2.3, 1.4, k), 1, tall), 0.38, HUG.z - 6.4);
  f.fov = mix(mix(23, 25, k), mix(43, 45, k), tall);
  lookBeside(f, HUG.x + 0.4, 1.1, HUG.z + 9, 0, mix(-0.1, -0.3, tall), i.aspect);
  f.focus = mix(15, 7, k);
  glass(f, 0.6, 12, 1);
};

/** In the middle of it when they crash into him; then, as the lead comes in, round the embrace and up out of it. */
const hug: Shot = (f, i) => {
  const { at: from, end } = span('hug');
  const t = now(i, 'hug');
  const { p } = i.lead;
  if (t < SONG.lead) {
    beat(i, 0);
    const k = share(i, t, from, SONG.lead);
    // The ring of the embrace is open on this side.
    const a = HUG_OPEN - mix(0.75, 0.25, k), d = mix(2.3, 2.05, k);
    place(f, p.x + Math.sin(a) * d, mix(1.0, 1.25, k), p.z + Math.cos(a) * d);
    f.fov = mix(52, 66, tallness(i.aspect));
    lookBeside(f, p.x, 1.35, p.z, 0, -0.05, i.aspect);
    glass(f, 0.5, 6, 1.3);
    return;
  }
  beat(i, 1);
  const k = share(i, t, SONG.lead, end), up = i.calm ? 0.3 : ease((t - SONG.lead - 1) / (end - SONG.lead - 1));
  const a = mix(2.3, 0.15, k), d = mix(3.9, 5.2, up);
  place(f, p.x + Math.sin(a) * d, mix(0.9, 3, up), p.z + Math.cos(a) * d);
  frameFigure(f, body(p.x, p.z, mix(0.15, 0.4, up), 2.2, 1.25), { left: -0.8, right: 0.8, bottom: -0.78, top: mix(0.62, 0.42, up) }, i.aspect, 24, 64);
  glass(f, 0.35, 9, mix(0.9, 0.35, up));
};

/** A long lens along the stand, over flags, flashes and paper. */
const flags: Shot = (f, i) => {
  const { at: from, end } = span('flags');
  const k = share(i, now(i, 'flags'), from, end);
  const tall = tallness(i.aspect);
  // Over the net, past the gate in the middle: one bank of people from its first row to its last.
  place(f, mix(3.4, 1.2, k), mix(2.9, 3.4, k), -3.1);
  f.fov = mix(33, 48, tall);
  lookAt(f, mix(-9, -12.5, k), mix(4.3, 5.1, k), -13);
  glass(f, 0.35, 14, 0.5);
};

/** The gold fills the front of the picture, out of focus; the man who comes for it is found behind it. */
const walk: Shot = (f, i) => {
  const { at: from, end } = span('walk');
  const t = now(i, 'walk'), k = share(i, t, from, end);
  const { p } = i.lead;
  const tall = tallness(i.aspect);
  const dx = p.x - PLINTH.x, dz = p.z - PLINTH.z, away = Math.hypot(dx, dz);
  // On the far side of the cup from him; once he is there, where he came from no longer matters.
  if (away > 1.2 || i.first) i.rig.angle = away > 0.3 ? Math.atan2(dx, dz) + Math.PI : 0.5;
  // A step to the side: the gold never hides him.
  const a = i.rig.angle + mix(0.5, 0.66, k), d = mix(2.3, 2, k);
  place(f, PLINTH.x + Math.sin(a) * d, 1.32, PLINTH.z + Math.cos(a) * d);
  f.fov = mix(38, 54, tall);
  lookBeside(f, mix(PLINTH.x, p.x, 0.5), 1.42, mix(PLINTH.z, p.z, 0.5), 0.05, 0, i.aspect);
  const rack = i.calm ? 1 : ease((t - from - BEAT) / (2 * BEAT));
  f.focus = mix(d, d + away, rack);
  glass(f, 0.9, 3, 0.35);
};

/** Gold and hands, nothing else. */
const grip: Shot = (f, i) => {
  const { at: from, end } = span('grip');
  const k = share(i, now(i, 'grip'), from, end);
  const { p } = i.lead;
  const a = mix(-1.1, -0.72, k), d = mix(1.5, 1.25, k);
  place(f, p.x + Math.sin(a) * d, p.y + mix(0.05, 0.3, k), p.z + Math.cos(a) * d);
  f.fov = mix(37, 46, tallness(i.aspect));
  lookBeside(f, p.x, p.y + 0.22, p.z, 0, 0, i.aspect);
  glass(f, 0.95, 1.4, 0.35);
};

/** Seconds in which the lens goes in under the cup when the beat comes back. */
const RUSH = 0.42;
/** From the grass: in the dark he has it in his hands; on the drop it goes up against the roof and the lens goes in under it. */
const lift: Shot = (f, i) => {
  const t = now(i, 'lift');
  const { p } = i.lead;
  const tall = tallness(i.aspect);
  const rush = i.calm ? 1 : 1 - Math.exp(-Math.max(0, t - SONG.drop) / (RUSH / 2.5));
  const on = share(i, t, SONG.void, span('lift').end);
  const a = mix(0.3, -0.16, on), d = mix(mix(4.1, 3.05, rush), 2.8, on * rush);
  place(f, PLINTH.x + Math.sin(a) * d, 0.34, PLINTH.z + Math.cos(a) * d);
  f.fov = mix(mix(50, 58, rush), mix(64, 72, rush), tall);
  // The eyes follow the cup; its blades end 0.6 m over the hands, and above them stays room for the sky to burn.
  lookBeside(f, p.x, Math.max(1.5, p.y), p.z, 0, mix(0.02, 0.06, rush), i.aspect);
  glass(f, mix(0.5, 0.2, rush), 10, 0.7);
};

/** All the way round the team at a steady walk of the crane: from one side, along the front with the stand behind them, to their backs, where the next picture takes over. */
const orbit: Shot = (f, i) => {
  const { at: from, end } = span('orbit');
  const k = share(i, now(i, 'orbit'), from, end);
  const { p } = i.lead;
  const a = mix(-1.05, 2.5, i.calm ? 0.3 : k), d = 5.8;
  place(f, p.x + Math.sin(a) * d, mix(2.3, 1, ease(k)), p.z + Math.cos(a) * d);
  frameFigure(f, body(p.x, p.z, 0.1, 2.85, 2.3), { left: -0.84, right: 0.84, bottom: -0.78, top: 0.56 }, i.aspect, 34, 64);
  glass(f, 0.15, 14, 0.25);
};

/** Over their shoulders: everything that they have won. The lens rises until the sky is bigger than they are. */
const ground: Shot = (f, i) => {
  const { at: from, end } = span('ground');
  const k = ease(0.08 + 0.92 * share(i, now(i, 'ground'), from, end));
  const { p } = i.lead;
  const tall = tallness(i.aspect);
  place(f, p.x + mix(-1.5, 0.2, k), mix(0.8, 2.3, k), p.z - mix(3.6, 5, k));
  f.fov = mix(mix(58, 64, k), 74, tall);
  lookBeside(f, p.x, 1.9, p.z, 0, mix(-0.3, -0.42, k), i.aspect);
  glass(f, 0, 20, 0.4);
};

/** One of them with a camera: faces and gold, first from one side and, on the beat, from the other. */
const team: Shot = (f, i) => {
  const { at: from, end } = span('team');
  const t = now(i, 'team'), turn = at(28);
  const second = t >= turn;
  beat(i, second ? 1 : 0);
  const k = second ? share(i, t, turn, end) : share(i, t, from, turn);
  const { p } = i.lead;
  const a = second ? mix(-0.62, -0.3, k) : mix(0.78, 0.42, k), d = second ? 3 : 3.5;
  place(f, p.x + Math.sin(a) * d, second ? 1.3 : 0.85, p.z + Math.cos(a) * d);
  frameFigure(f, body(p.x, p.z, second ? 1.15 : 0.75, 2.72, second ? 0.85 : 1.1), { left: -0.85, right: 0.85, bottom: -0.85, top: 0.82 }, i.aspect, 24, 64);
  glass(f, 0.4, 7, 1.2);
};

/** The picture that goes on the wall: square to them, cup in the middle, their stand behind, and the lower third for the word. */
const champions: Shot = (f, i) => {
  const { at: from, end } = span('champions');
  const k = share(i, now(i, 'champions'), from, end);
  const { p } = i.lead;
  // Held upright they stand side by side in a narrow picture: from further away.
  place(f, p.x, mix(1.15, 1.3, k), p.z + mix(7.6, 6.7, k) + 1.6 * tallness(i.aspect));
  frameFigure(f, body(p.x, p.z, 0, 2.8, 2.6), i.aspect < 1 ? WORD_TALL : WORD, i.aspect, 40, 62);
  glass(f, 0, 14, 0.15);
};

/** The crane goes back and up: the team gets small and the ground is theirs. */
const club: Shot = (f, i) => {
  const { at: from, end } = span('club');
  const k = ease(0.06 + 0.94 * share(i, now(i, 'club'), from, end));
  const { p } = i.lead;
  place(f, p.x, mix(1.4, 4.4, k), p.z + mix(6.8, 11, k) + 1.6 * tallness(i.aspect));
  f.fov = mix(50, 62, tallness(i.aspect));
  lookBeside(f, p.x, 0, p.z, 0, mix(-0.34, -0.3, k), i.aspect);
  f.focus = mix(8, 12, k);
  glass(f, 0, 20, 0.15);
};

/** The cup alone. It is the background of the results, for as long as anybody reads them: the turn never ends. */
const cup: Shot = (f, i) => {
  const t = now(i, 'cup') - SONG.last;
  const { p } = i.lead;
  // On this side of the middle the men behind it stay in the half of the picture that the numbers leave free.
  const a = 0.22 + (i.calm ? 0 : 0.3 * Math.sin(t * 0.3));
  const d = mix(2.9, 2.6, i.calm ? 1 : ease(t / 6));
  place(f, p.x + Math.sin(a) * d, p.y + 0.12, p.z + Math.cos(a) * d);
  frameFigure(f, body(p.x, p.z, p.y - 0.3, p.y + 0.72, 0.34), { left: -0.5, right: 0.5, bottom: -0.62, top: 0.62 }, i.aspect, 18, 50);
  glass(f, 0.8, 3.5, 0.3);
};

/** Shots of the ceremony by name: one for each of its pictures. */
export const CEREMONY: Record<CeremonyShot, Shot> = {
  'ceremony:hero': hero, 'ceremony:stand': stand, 'ceremony:roar': roar, 'ceremony:mates': mates, 'ceremony:hug': hug, 'ceremony:flags': flags, 'ceremony:walk': walk,
  'ceremony:grip': grip, 'ceremony:lift': lift, 'ceremony:orbit': orbit, 'ceremony:ground': ground, 'ceremony:team': team, 'ceremony:champions': champions, 'ceremony:club': club, 'ceremony:cup': cup,
};
