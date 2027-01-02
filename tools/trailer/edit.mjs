/**
 * The vertical trailer, cut on the song of the champions. One list for the camera, the titles and the sound.
 * `beat` counts from the first frame (130 BPM); the song comes in at its beat -20, so its drop falls on beat 20 with the cup.
 */
export const FPS = 30, WIDTH = 1080, HEIGHT = 1920, BEAT = 0.4616;
/** Second of the song at the first frame, and the jump to its last phrase under the logo: both are downbeats. */
export const SONG_IN = 22.46 - 20 * BEAT, FINALE = { beat: 36, song: 52.0 };
export const END = FINALE.beat * BEAT + 5.3;

const caldera = { setup: { home: 'caldera', away: 'neon' }, kick: { aim: [3.2, 2.05], charge: 0.9, keeperDive: { x: 2.6, y: 1.5, at: 0.1 } } };
const harbor = { setup: { stadium: 'harbor', home: 'kites', away: 'trueno' }, kick: { aim: [-3.1, 2.0], charge: 0.9, keeperDive: { x: -2.5, y: 1.5, at: 0.1 } } };
const rooftop = { setup: { stadium: 'rooftop', home: 'trueno', away: 'neon' }, kick: { aim: [2.3, 1.5], charge: 0.75, keeperDive: { x: 2.3, y: 1.5, at: 0.02 } } };
/** Here the rival aims by himself: the seed decides where, and the dive goes there. */
const mine = { setup: { home: 'caldera', away: 'marea', humans: ['away'], seed: 5 }, kick: { aim: [0, 1], keeperDive: { x: 2.82, y: 1.88, at: -0.05 } } };

/** `screen` and `at`: a screen of the game without its interface. `stage` and `at`: where in the kick the shot starts, seconds. `song`: the same for the ceremony. `hud`: with the interface of the game.
 * `zoom` and `towards`: closer in the edit, over soft pictures only. */
export const SHOTS = [
  { name: '01-strike', beat: 0, ...caldera, stage: 'replay', at: 0.12 },
  { name: '02-flight', beat: 2, ...caldera, stage: 'replay', at: 1.05 },
  { name: '03-corner', beat: 4, ...caldera, stage: 'replay', at: 1.98 },
  { name: '04-stand', beat: 6, ...harbor, stage: 'reaction', at: 0.55 },
  { name: '05-fist', beat: 7, ...caldera, stage: 'reaction', at: 1.45 },
  { name: '05-scorer', beat: 8, ...harbor, stage: 'reaction', at: 1.12 },
  { name: '06-boot', beat: 10, ...rooftop, stage: 'replay', at: 0.3, zoom: 1.5, towards: '52% 88%' },
  { name: '06-save', beat: 11, ...rooftop, stage: 'replay', at: 0.9 },
  { name: '07-roar', beat: 14, ...rooftop, stage: 'reaction', at: 1.25 },
  { name: '08-face', beat: 16, ...caldera, stage: 'intro', at: 1.75 },
  { name: '09-face', beat: 17, ...harbor, stage: 'intro', at: 2.6 },
  { name: '10-face', beat: 18, ...harbor, stage: 'intro', at: 1.75 },
  { name: '11-lift', beat: 19, song: 22.46 - BEAT },
  { name: '12-ground', beat: 26, song: 29.95 },
  { name: '13-shoot', beat: 28, ...rooftop, kick: { ...rooftop.kick, aim: [-3.1, 2.0], charge: 0.9, keeperDive: { x: 2.3, y: 1, at: 0.1 } }, stage: 'live', at: 1.0, hud: true },
  { name: '14-keep', beat: 32, ...mine, stage: 'live', at: 1.4, hud: true },
  { name: '15-logo', beat: 36, screen: 'title', at: 3, quality: 'medium' },
];
SHOTS.forEach((s, i) => { s.from = Math.round(s.beat * BEAT * FPS); s.to = Math.round((SHOTS[i + 1] ? SHOTS[i + 1].beat * BEAT : END) * FPS); });

/** Words over the picture: beats, and height of the middle of the line in pixels. They stay out of the bands that the phone application covers. */
export const TITLES = [
  { from: 0.25, to: 1.9, text: '11 METROS', y: 570 },
  { from: 2.1, to: 3.9, text: 'UN DISPARO', y: 570 },
  { from: 4.5, to: 7.8, text: 'O LO CLAVAS', y: 1330, lime: true },
  { from: 11.25, to: 13.9, text: 'O TE LO PARAN', y: 1330, lime: true },
  { from: 16.1, to: 18.9, text: '16 CLUBES', y: 1330 },
  { from: 21.2, to: 25.8, text: 'UNA COPA', y: 1330, lime: true },
];
/** Beats at which the lime blade of the game crosses the picture. */
export const WIPES = [8, 28, 36];

/** Beats in which the song holds its breath before the cup goes up, and how much, in dB. */
export const HUSH = { from: 19, to: 19.95, db: -7 };

/** Sounds of the game over the song: trailer second, cue of `src/audio/manifest.json`, variant, gain in dB. */
const on = (name, frame = 0) => +((SHOTS.find((s) => s.name === name).from + frame) / FPS).toFixed(3);
export const SOUNDS = [
  [on('01-strike', 16), 'strike_power', 0, -1],
  [on('03-corner', 2), 'net_corner', 0, 0],
  [on('03-corner', 3), 'goal', 0, -5],
  [on('05-scorer', -3), 'ui_whoosh', 0, -6],
  [on('06-boot', 11), 'strike_placed', 0, -2],
  [on('06-save', 27), 'catch', 0, 1],
  [on('06-save', 28), 'save', 0, -5],
  [on('08-face'), 'slam', 0, -8],
  [on('11-lift'), 'breath', 0, -10],
  [on('11-lift', 14), 'goal', 1, -7],
  [on('13-shoot', -3), 'ui_whoosh', 1, -6],
  [on('13-shoot', 10), 'strike_power', 1, -1],
  [on('13-shoot', 28), 'net', 0, -1],
  [on('13-shoot', 29), 'goal', 0, -7],
  [on('14-keep', 15), 'strike_placed', 1, -2],
  [on('14-keep', 32), 'parry', 0, 1],
  [on('14-keep', 33), 'save', 1, -5],
  [on('15-logo', -3), 'ui_whoosh', 0, -5],
  [on('15-logo'), 'slam', 0, -3],
];
