import { BEAT, beat as at, SONG, span, type CeremonyScene } from '../ceremony/score';
import { HUG, HUG_OPEN, PLINTH } from '../ceremony/marks';
import { fovOf, frameFigure, lookAt, lookBeside, place, type Frame, type Window } from './lens';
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
/** Height in the picture of their boots over the word CAMPEONES and the name of the club, which take the lower 28 %, and half the width of the team, metres. */
const WORD = -0.38, TEAM_HALF = 2.2;
/** The whole team standing on the word, as large as the picture takes them, from `d` metres in front of them. */
function onWord(f: Frame, i: ShotInput, d: number, y: number): void {
  const { p } = i.lead;
  place(f, p.x, y, p.z + d);
  f.fov = fovOf(Math.max(TEAM_HALF / d / (0.95 * i.aspect), 2.85 / d / 1.2));
  lookBeside(f, p.x, 0, p.z, 0, WORD, i.aspect);
  f.focus = d;
}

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
  place(f, p.x + mix(0.8, 0.3, tall), mix(1.05, 2.1, k), p.z + mix(2.6, 2.3, k) + 0.5 * tall);
  f.fov = mix(mix(44, 62, tall), mix(38, 56, tall), k);
  lookAt(f, p.x - mix(0.5, 3.5, k) * (1 - 0.6 * tall), mix(2.6, 4.6, k), -13);
  glass(f, 0.55, 11, 0.9);
};

/** Fists may come near the edges. */
const ROAR: Window = { left: -0.9, right: 0.9, bottom: -1, top: 0.9 };
/** The second hit is his roar: close, and coming round his face. */
const roar: Shot = (f, i) => {
  const { at: from, end } = span('roar');
  const k = share(i, now(i, 'roar'), from, end);
  const { p } = i.lead;
  // He throws his head back first and bends over after it: from a little above his eyes, with room for hair and fists, both are faces.
  const a = HUG_OPEN - mix(0.3, -0.35, k), d = mix(2.7, 2.35, k), bent = ease(k * 5);
  place(f, HUG.x + Math.sin(a) * d, mix(2.15, 1.55, ease(k * 1.4)), HUG.z + Math.cos(a) * d);
  frameFigure(f, body(mix(HUG.x, p.x, 0.5), mix(HUG.z, p.z, 0.5), mix(0.95, 0.72, bent), mix(2.4, 2.08, bent), 0.55), ROAR, i.aspect, 16, 62);
  glass(f, 0.6, 6, 0.6);
};

/** Long lens on the grass beside him: they are all coming at us and never seem to arrive. */
const mates: Shot = (f, i) => {
  const { at: from, end } = span('mates');
  const k = share(i, now(i, 'mates'), from, end);
  const tall = tallness(i.aspect);
  place(f, HUG.x + mix(mix(2.3, 1.4, k), 0.4, tall), 0.38, HUG.z - 6.4);
  f.fov = mix(mix(23, 25, k), mix(49, 51, k), tall);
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
    const a = HUG_OPEN + mix(0.14, -0.14, k), d = mix(2.5, 2.2, k);
    place(f, p.x + Math.sin(a) * d, mix(1.75, 1.95, k), p.z + Math.cos(a) * d);
    f.fov = mix(52, 64, tallness(i.aspect));
    lookBeside(f, p.x, 1.35, p.z, 0, 0.02, i.aspect);
    glass(f, 0.4, 8, 1);
    return;
  }
  beat(i, 1);
  const k = share(i, t, SONG.lead, end), up = i.calm ? 0.3 : ease((t - SONG.lead - 1) / (end - SONG.lead - 1));
  const a = HUG_OPEN + mix(0.25, -0.65, ease(k)), d = mix(3.7, 4.4, up);
  place(f, p.x + Math.sin(a) * d, mix(1.6, 3, up), p.z + Math.cos(a) * d);
  frameFigure(f, body(p.x, p.z, mix(0.15, 0.4, up), 2.2, 1.25), { left: -0.8, right: 0.8, bottom: -0.78, top: mix(0.62, 0.42, up) }, i.aspect, 24, 64);
  glass(f, 0.35, 9, mix(0.9, 0.35, up));
};

/** A long lens along the stand, over flags, flashes and paper. */
const flags: Shot = (f, i) => {
  const { at: from, end } = span('flags');
  const k = share(i, now(i, 'flags'), from, end);
  const tall = tallness(i.aspect);
  // Over the net, and the gate in the middle already behind the lens: one bank of people from edge to edge.
  place(f, mix(-1.2, -3.2, k), mix(3, 3.4, k), -3);
  f.fov = mix(31, 48, tall);
  lookAt(f, mix(-12, -14.5, k), mix(4.6, 5.2, k), -13);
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

/** Gold, hands, and how he looks at it. */
const grip: Shot = (f, i) => {
  const { at: from, end } = span('grip');
  const k = share(i, now(i, 'grip'), from, end);
  const { p } = i.lead;
  const a = mix(-1.1, -0.72, k), tall = tallness(i.aspect), d = mix(1.5, 1.25, k) + 0.75 * tall;
  place(f, p.x + Math.sin(a) * d, p.y + mix(0.05, 0.3, k), p.z + Math.cos(a) * d);
  f.fov = mix(37, 46, tall);
  // Held upright there is no room beside the cup: it gives way to his face.
  lookBeside(f, p.x, p.y + 0.22, p.z, 0.4 * tall, 0, i.aspect);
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
  const a = mix(0.14, -0.12, on), d = mix(mix(3.5, 3.05, rush), 2.8, on * rush);
  place(f, PLINTH.x + Math.sin(a) * d, mix(0.5, 0.34, rush), PLINTH.z + Math.cos(a) * d);
  // In the dark there is only him, and the cup on its way up; with the light the lens opens to all of them.
  f.fov = mix(mix(44, 58, rush), mix(56, 72, rush), tall);
  // The eyes follow the cup; its blades end 0.6 m over the hands, and above them stays room for the sky to burn.
  lookBeside(f, p.x, Math.max(1.5, p.y), p.z, 0, mix(0.08, 0.06, rush), i.aspect);
  glass(f, mix(0.5, 0.2, rush), 10, 0.7);
};

/** Round the team: the crane swings past their backs while the drop still rings, and slows down along their faces with the stand behind them. */
const orbit: Shot = (f, i) => {
  const { at: from, end } = span('orbit');
  const k = share(i, now(i, 'orbit'), from, end), swing = 1 - Math.pow(1 - k, 1.7);
  const { p } = i.lead;
  const a = i.calm ? 0.2 : mix(-2.75, 0.85, swing), d = 5.8;
  place(f, p.x + Math.sin(a) * d, mix(2.6, 1.1, ease(k)), p.z + Math.cos(a) * d);
  frameFigure(f, body(p.x, p.z, 0.1, 2.85, 2.3), { left: -0.84, right: 0.84, bottom: -0.78, top: 0.56 }, i.aspect, 34, 64);
  glass(f, 0.15, 14, 0.25);
};

/** Over their shoulders: everything that they have won; and, on the beat, what it sees: them, from the grass, under a sky on fire. */
const ground: Shot = (f, i) => {
  const { at: from, end } = span('ground');
  const t = now(i, 'ground'), turn = at(20);
  const { p } = i.lead;
  const tall = tallness(i.aspect);
  if (t < turn) {
    beat(i, 0);
    const k = share(i, t, from, turn);
    place(f, p.x - mix(1.3, 0.7, k), mix(0.8, 1.9, k), p.z - mix(3.4, 4.1, k));
    f.fov = mix(60, 74, tall);
    lookBeside(f, p.x, 1.9, p.z, 0, mix(-0.28, -0.36, k), i.aspect);
  } else {
    beat(i, 1);
    const k = share(i, t, turn, end), d = mix(5.6, 4.8, k);
    place(f, p.x + mix(0.9, 0.2, k), 0.32, p.z + d);
    f.fov = mix(56, 74, tall);
    lookBeside(f, p.x, 1.5, p.z, 0, -0.36, i.aspect);
  }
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

/** The picture that goes on the wall: square to them, cup in the middle, their stand behind, and the lower part for the word. */
const champions: Shot = (f, i) => {
  const { at: from, end } = span('champions');
  const k = share(i, now(i, 'champions'), from, end);
  onWord(f, i, mix(7.2, 6.3, k), mix(1.1, 1.25, k));
  glass(f, 0, 14, 0.15);
};

/** The crane goes back and up: they stay who they are, and the ground is theirs. */
const club: Shot = (f, i) => {
  const { at: from, end } = span('club');
  const k = ease(0.06 + 0.94 * share(i, now(i, 'club'), from, end));
  // The angle of view is that of the nearest point: going back really leaves them behind, but never far.
  onWord(f, i, 6.3, 1.25);
  const { fov } = f, { p } = i.lead;
  place(f, p.x, mix(1.25, 3.1, k), p.z + mix(6.3, 7.9, k));
  f.fov = fov;
  lookBeside(f, p.x, 0, p.z, 0, WORD, i.aspect);
  glass(f, 0, 20, 0.15);
};

/**
 * The cup, and behind it the line of the men who won it. It is the background of the results for as long as anybody reads them. The numbers
 * leave a narrow strip, so the lens hardly turns: from here the gold stands in the gap between two faces, whether they are four, five
 * or six, and both are as sharp as the cup.
 */
const cup: Shot = (f, i) => {
  const t = now(i, 'cup') - SONG.last;
  const { p } = i.lead;
  const tall = tallness(i.aspect);
  const a = 0.095 + (i.calm ? 0 : 0.04 * Math.sin(t * 0.35));
  const d = mix(3.5, 3.25, i.calm ? 1 : ease(t / 8)) + (i.calm ? 0 : 0.1 * Math.sin(t * 0.21));
  place(f, p.x + Math.sin(a) * d, p.y + 0.3, p.z + Math.cos(a) * d);
  f.fov = mix(38, 42, tall);
  lookBeside(f, p.x, p.y + 0.24, p.z, 0, 0, i.aspect);
  f.focus = d + 0.8;
  glass(f, 0.55, 10, 0.25);
};

/** Shots of the ceremony by name: one for each of its pictures. */
export const CEREMONY: Record<CeremonyShot, Shot> = {
  'ceremony:hero': hero, 'ceremony:stand': stand, 'ceremony:roar': roar, 'ceremony:mates': mates, 'ceremony:hug': hug, 'ceremony:flags': flags, 'ceremony:walk': walk,
  'ceremony:grip': grip, 'ceremony:lift': lift, 'ceremony:orbit': orbit, 'ceremony:ground': ground, 'ceremony:team': team, 'ceremony:champions': champions, 'ceremony:club': club, 'ceremony:cup': cup,
};
