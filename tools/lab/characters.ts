/**
 * Character lab: renders contact sheets of the footballers under a floodlit night rig.
 *   npx vite --port 5182   →  /tools/lab/characters.html?sheet=turn
 * Sheets are listed in SHEETS; `window.lab.show(name)` switches, `window.lab.info()` reports budgets.
 */
import * as THREE from 'three';
import { loadCharacterFactory, setCharacterRim } from '../../src/characters';
import { EXPRESSIONS, type ExpressionKey } from '../../src/characters/assets';
import { loadCrest } from '../../src/characters/crest';
import { bakeSurfaces } from '../../src/shaders/surface';
import { awayKit, CAPTAIN_OPTIONS, DEFAULT_CAPTAIN, getTeam, TEAMS } from '../../src/tournaments';
import type { CharacterActor, CharacterFactory } from '../../src/engine/viewContracts';
import type { AccessoryId, CharacterLook, CharacterPose, ClipName, FaceExpression, HairId, KitPattern, KitSpec, QualitySettings } from '../../src/core/contracts';

type Cam = readonly [number, number, number, number, number]; // target height, distance, azimuth°, elevation°, target x
type Side = 'L' | 'R';
/** `morphs` sets the shape keys by hand, everything else at zero. `armpit` aims at that armpit from the front, or from behind when the azimuth is above 90, in the frame of the chest. */
interface Cell { look: CharacterLook; pose?: Partial<CharacterPose>; cam: Cam; time?: number; follow?: boolean; ball?: THREE.Vector3Tuple; armpit?: Side; blink?: boolean; morphs?: Partial<Record<ExpressionKey, number>> }
/** `studio` swaps the night of the stadium for a blue wall and soft lamps, as in the art reference. */
interface Sheet { cols: number; w: number; h: number; fov?: number; studio?: boolean; cells: Cell[] }

/** `?fine=0` shows the light model of phones and crowds. */
const FINE = new URLSearchParams(location.search).get('fine') !== '0';
const QUALITY: QualitySettings = {
  tier: 'high', pixelRatioMax: 1, outputRatioMax: 1, minScale: 1, shadowMapSize: 2048, msaa: 4, bloom: false, dof: false, temporal: false, occlusion: 0, reflections: 0, motionBlur: 0, environmentSize: 64, grassBlades: 0,
  netDetail: 1, particles: 0,
};

const KITS: Record<string, KitSpec> = {
  lava: getTeam('caldera').kit, mint: getTeam('marea').kit, royal: getTeam('kites').kit, storm: awayKit('hammer')!,
  keeper: getTeam('caldera').keeperKit, keeperB: getTeam('marea').keeperKit,
};

/** Look with overrides. */
function look(o: Partial<CharacterLook> = {}): CharacterLook {
  return {
    name: o.role === 'keeper' ? getTeam(o.kit === KITS.keeperB ? 'marea' : 'caldera').players.keeper.name : 'Varela', number: 10, role: 'kicker', foot: 'R', skin: 2, hair: 'quiff', hairColor: '#4a2a17', facialHair: 'none', face: 0, build: 'athletic',
    height: 1, kit: KITS.lava!, boots: '#f4f6f8', gloves: '#f2542d', accessories: [], ...o,
  };
}

/** Neutral pose with overrides. */
function pose(o: Partial<CharacterPose> = {}): CharacterPose {
  return {
    layers: [], position: { x: 0, y: 0, z: 0 }, yaw: 0, rootScale: { x: 1, y: 1, z: 1 }, lookAt: null, lookWeight: 0, hands: null, handsWeight: 0,
    hipYaw: 0, chestYaw: 0, armStretch: 0, handsGrip: 1, footTarget: null, footWeight: 0, face: 'neutral', faceWeight: 1, nerves: 0, ...o,
  };
}
const at = (clip: ClipName, time: number): Partial<CharacterPose> => ({ layers: [{ clip, time, weight: 1 }] });

const VARIED: Partial<CharacterLook>[] = [
  { skin: 1, face: 0, hair: 'quiff', hairColor: '#5a3218' },
  { skin: 0, face: 1, hair: 'long', hairColor: '#a8702f' },
  { skin: 5, face: 2, hair: 'fade', hairColor: '#17100c', facialHair: 'beard' },
  { skin: 3, face: 3, hair: 'curly', hairColor: '#2a1710' },
  { skin: 2, face: 4, hair: 'crop', hairColor: '#6d6a66', facialHair: 'stubble' },
];
const HAIRS: HairId[] = ['bald', 'buzz', 'fade', 'crop', 'quiff', 'curly', 'afro', 'mohawk', 'bun', 'long', 'braids', 'spiky'];
const HAIR_COLORS = ['#1b120d', '#1b120d', '#17100c', '#7a4a20', '#4a2a17', '#2a1710', '#150e0a', '#d8b04a', '#5a3218', '#a8702f', '#120c09', '#b5391d'];
const HAIR_SKINS = [2, 3, 5, 1, 2, 3, 6, 4, 1, 0, 7, 0];
const PATTERNS: KitPattern[] = ['solid', 'stripes', 'hoops', 'sash', 'halves', 'chevron', 'pinstripe', 'gradient', 'bolt', 'checker'];
const turn = (l: CharacterLook): Cell[] => [0, 38, 90, 180].map((a) => ({ look: l, cam: [0.98, 5.0, a, 5, 0] as Cam }));

const ARMPIT_KITS = ['caldera', 'kites', 'aurea', 'isfjell', 'selva', 'marea'] as const;
const BUILDS = ['lean', 'athletic', 'power'] as const;

/** Both armpits, front and back, at the most raised frame of every clip, across builds and printed kits. */
function armpits(clips: ClipName[], role: 'kicker' | 'keeper'): Sheet {
  const cells: Cell[] = [];
  for (const [r, clip] of clips.entries()) for (let i = 0; i < 8; i++) {
    const side: Side = i % 2 ? 'R' : 'L', team = getTeam(ARMPIT_KITS[(r * 3 + (i >> 1)) % ARMPIT_KITS.length]!);
    const l = look({ kit: role === 'keeper' && i < 4 ? team.keeperKit : team.kit, role, build: BUILDS[(i >> 1) % 3]!, hair: 'buzz', number: 7, skin: 1 + r, accessories: role === 'kicker' && i > 5 ? ['longsleeves'] : [] });
    cells.push({ look: l, pose: { ...at(clip, raised(clip, side)), face: 'joy' }, armpit: side, cam: [0, 1.5, i % 4 < 2 ? 42 : 138, -12, 0] });
  }
  return { cols: 8, w: 240, h: 300, cells };
}

/** Whole squads, keeper last, as they look while they wait for the kick. */
function squads(ids: Parameters<typeof getTeam>[0][], cols: number, w: number, h: number): Sheet {
  return { cols, w, h, cells: ids.flatMap((id) => {
    const { kickers, keeper } = getTeam(id).players;
    return [...kickers, keeper].map((l, i) => ({ look: l, pose: { face: 'focus' as const, faceWeight: 0.55 }, cam: [1.63 * l.height, 1.15, i % 2 ? 24 : -20, 2, 0] as Cam }));
  }) };
}

const SHEETS: Record<string, () => Sheet> = {
  turn: () => ({ cols: 4, w: 360, h: 640, cells: turn(look()) }),
  keeper: () => ({ cols: 4, w: 360, h: 640, cells: turn(look({ role: 'keeper', kit: KITS.keeper!, skin: 4, hair: 'buzz', hairColor: '#17100c', facialHair: 'goatee', build: 'power', face: 2, number: 1 })) }),
  hero: () => ({ cols: 3, w: 520, h: 640, fov: 26, cells: [
    { look: look(), cam: [1.45, 2.35, 28, 2, 0], pose: { face: 'focus' } },
    { look: look({ ...VARIED[2], kit: KITS.storm!, build: 'power', name: 'Mbeki', number: 9 }), cam: [1.45, 2.35, -24, 0, 0], pose: { face: 'angry' } },
    { look: look({ ...VARIED[1], kit: KITS.mint!, build: 'lean', name: 'Lindqvist', number: 7, accessories: ['headband', 'wristbands'] }), cam: [1.45, 2.35, 32, 2, 0], pose: { face: 'joy' } }] }),
  face: () => ({ cols: 4, w: 420, h: 520, cells: [0, 32, 90, -38].map((a) => ({ look: look({ skin: 2 }), cam: [1.65, 1.15, a, a === -38 ? 14 : 2, 0] as Cam })) }),
  macro: () => ({ cols: 4, w: 420, h: 420, cells: [
    { look: look(), cam: [1.60, 0.62, 0, 0, 0] }, { look: look(), cam: [1.655, 0.62, 34, 2, 0.02] }, { look: look({ hair: 'buzz' }), cam: [1.63, 0.62, 98, 4, 0] },
    { look: look(), cam: [1.585, 0.62, 12, -16, 0] }, { look: look({ face: 1 }), pose: { face: 'joy' }, cam: [1.60, 0.72, 14, 0, 0] }, { look: look({ face: 2, skin: 5 }), pose: { face: 'angry' }, cam: [1.60, 0.72, -14, 0, 0] },
    { look: look(), pose: { face: 'effort' }, cam: [1.60, 0.72, 20, 0, 0] }, { look: look(), pose: { face: 'shock' }, cam: [1.60, 0.72, -20, 0, 0] }] }),
  bald: () => ({ cols: 4, w: 420, h: 520, cells: [0, 32, 90, 150].map((a) => ({ look: look({ skin: 1, hair: 'bald' }), cam: [1.65, 1.15, a, 2, 0] as Cam })) }),
  faces: () => ({ cols: 5, w: 330, h: 420, cells: [0, 30].flatMap((a) => VARIED.map((v) => ({ look: look(v), cam: [1.65, 1.25, a, 2, 0] as Cam }))) }),
  presets: () => ({ cols: 8, w: 235, h: 300, cells: [0, 40].flatMap((a) => Array.from({ length: 8 }, (_, f) => ({ look: look({ face: f, hair: 'buzz', hairColor: '#24160e' }), cam: [1.64, 1.2, a, 2, 0] as Cam }))) }),
  tempers: () => ({ cols: 8, w: 235, h: 260, cells: (['focus', 'effort', 'joy', 'angry'] as const).flatMap((e) => Array.from({ length: 8 }, (_, f) => ({ look: look({ face: f, hair: 'crop', hairColor: '#24160e', skin: 1 + (f % 4) }), pose: { face: e, faceWeight: e === 'focus' ? 0.55 : 1 }, cam: [1.63, 1.05, 16, 2, 0] as Cam }))) }),
  blinks: () => ({ cols: 8, w: 235, h: 200, cells: Array.from({ length: 8 }, (_, f) => ({ look: look({ face: f, hair: 'crop' }), blink: true, cam: [1.65, 0.75, 12, 0, 0] as Cam })) }),
  hair: () => ({ cols: 6, w: 300, h: 340, cells: HAIRS.map((h, i) => ({ look: look({ hair: h, hairColor: HAIR_COLORS[i]!, skin: HAIR_SKINS[i]!, face: i % 5 }), cam: [1.68, 1.5, 30, 6, 0] as Cam })) }),
  hairback: () => ({ cols: 6, w: 300, h: 340, cells: HAIRS.map((h, i) => ({ look: look({ hair: h, hairColor: HAIR_COLORS[i]!, skin: HAIR_SKINS[i]!, face: i % 5 }), cam: [1.68, 1.5, 145, 14, 0] as Cam })) }),
  nape: () => ({ cols: 6, w: 300, h: 330, cells: HAIRS.map((h, i) => ({ look: i ? look({ hair: h, hairColor: HAIR_COLORS[i]!, skin: HAIR_SKINS[i]! }) : { ...DEFAULT_CAPTAIN, role: 'kicker', kit: getTeam('caldera').kit }, cam: [1.64, 1.45, i % 2 ? 162 : -158, 9, 0] as Cam })) }),
  napefar: () => ({ cols: 12, w: 125, h: 150, fov: 34, cells: HAIRS.map((h, i) => ({ look: i ? look({ hair: h, hairColor: HAIR_COLORS[i]!, skin: HAIR_SKINS[i]! }) : { ...DEFAULT_CAPTAIN, role: 'kicker', kit: getTeam('caldera').kit }, cam: [1.58, 0.98, 162, 9, 0] as Cam })).map((c) => ({ ...c, cam: [1.55, 1.35, c.cam[2], 9, 0] as Cam })) }),
  bands: () => ({ cols: 11, w: 170, h: 200, cells: [162, 28].flatMap((a) => HAIRS.slice(1).map((h, i) => ({ look: look({ hair: h, hairColor: HAIR_COLORS[i + 1]!, skin: HAIR_SKINS[i + 1]!, accessories: ['headband'] }), cam: [1.66, 1.4, a, 8, 0] as Cam }))) }),
  curls: () => ({ cols: 4, w: 460, h: 460, cells: (['curly', 'afro'] as const).flatMap((h) => [18, -52, 100, 165].map((a) => ({ look: look({ hair: h, hairColor: h === 'curly' ? '#4a2c1a' : '#2b1a12', skin: h === 'curly' ? 2 : 5, face: 5, facialHair: h === 'curly' ? 'moustache' : 'none' }), cam: [1.70, 0.95, a, 6, 0] as Cam }))) }),
  /** The striker of the reference at rest and with every shape key alone, front and three quarters: each must read without its name. */
  expressions: () => {
    const l = { ...getTeam('caldera').players.kickers[0]! };
    return { cols: 6, w: 320, h: 330, fov: 20, studio: true, cells: [[null, 'focus', 'effort', 'joy', 'shock', 'sad'], ['angry', 'smile', 'frustrated', 'brows', 'breath', 'blink']].flatMap((row) =>
      [0, 32].flatMap((a) => row.map((e): Cell => ({ look: l, morphs: e ? { [e]: 1 } : {}, cam: [1.63, 1.0, a, 0, 0] })))) };
  },
  /** Nobody acts: a hero of a menu on every head, the striker waiting for 9 seconds, and the same wait out of breath. */
  alive: () => {
    const l = { ...getTeam('caldera').players.kickers[0]! }, still: Cam = [1.63, 1.0, 14, 0, 0];
    return { cols: 8, w: 235, h: 250, fov: 20, studio: true, cells: [
      ...Array.from({ length: 8 }, (_, f): Cell => ({ look: look({ face: f, hair: 'crop', hairColor: '#24160e', skin: 1 + (f % 4) }), pose: { face: 'smile', faceWeight: 0.7 }, cam: still })),
      ...Array.from({ length: 8 }, (_, i): Cell => ({ look: l, time: 0.4 + i * 1.2, cam: still })),
      ...Array.from({ length: 8 }, (_, i): Cell => ({ look: l, time: 0.4 + i * 0.6, pose: { layers: [{ clip: 'celebrate_plane', time: 0, weight: 1 }] }, cam: still }))] };
  },
  /** The new shape keys on every head, and the eyes shut over the expressions that already lower the lids. */
  expressionfit: () => {
    const row = (m: Partial<Record<ExpressionKey, number>>, a = 16): Cell[] => Array.from({ length: 8 }, (_, f) => ({ look: look({ face: f, hair: 'crop', hairColor: '#24160e', skin: 1 + (f % 4), facialHair: f === 5 ? 'beard' : f === 6 ? 'moustache' : 'none' }), morphs: m, cam: [1.63, 1.05, a, 2, 0] as Cam }));
    return { cols: 8, w: 235, h: 235, cells: [...row({}), ...row({ smile: 1 }), ...row({ frustrated: 1 }), ...row({ breath: 1 }), ...row({ brows: 0.5, smile: 0.3, breath: 0.3, focus: 0.5 })] };
  },
  beards: () => ({ cols: 5, w: 330, h: 380, cells: (['none', 'stubble', 'goatee', 'beard', 'moustache'] as const).map((f, i) => ({ look: look({ facialHair: f, hair: 'crop', skin: i, hairColor: '#3a2012', face: i }), cam: [1.65, 1.2, 28, 0, 0] as Cam })) }),
  builds: () => ({ cols: 3, w: 380, h: 640, cells: (['lean', 'athletic', 'power'] as const).map((b, i) => ({ look: look({ build: b, height: 0.97 + i * 0.035, kit: [KITS.mint!, KITS.lava!, KITS.storm!][i]!, face: [3, 0, 2][i]!, skin: [0, 2, 6][i]!, hair: (['curly', 'quiff', 'fade'] as const)[i]! }), cam: [0.98, 5, 22, 4, 0] as Cam })) }),
  skins: () => ({ cols: 8, w: 200, h: 260, cells: [0, 1, 2, 3, 4, 5, 6, 7].map((s) => ({ look: look({ skin: s, face: s % 5, hair: 'crop', hairColor: '#20140d' }), cam: [1.65, 1.25, 26, 2, 0] as Cam })) }),
  kits: () => ({ cols: 5, w: 300, h: 380, cells: PATTERNS.map((p, i) => ({ look: look({ kit: { ...Object.values(KITS)[i % 4]!, pattern: p }, number: i + 2 }), cam: [1.2, 2.6, i % 2 ? 180 : 18, 4, 0] as Cam })) }),
  kitback: () => ({ cols: 5, w: 300, h: 380, cells: PATTERNS.map((p, i) => ({ look: look({ kit: { ...Object.values(KITS)[i % 4]!, pattern: p }, number: i * 7 + 2 }), cam: [1.2, 2.6, i % 2 ? 14 : 168, 4, 0] as Cam })) }),
  hands: () => ({ cols: 4, w: 420, h: 420, cells: [
    { look: look({ accessories: ['wristbands'] }), cam: [0.93, 0.95, 80, 4, 0.55] }, { look: look(), cam: [0.93, 0.95, -60, 4, 0.55] },
    { look: look({ role: 'keeper', kit: KITS.keeperB! }), cam: [0.93, 1.05, 80, 4, 0.57] }, { look: look({ role: 'keeper', kit: KITS.keeperB! }), cam: [0.93, 1.05, -60, 4, 0.57] }] }),
  boots: () => ({ cols: 4, w: 420, h: 420, cells: [[90, 8], [40, 24], [-70, 12], [160, 14]].map(([a, e], i) => ({ look: look({ boots: ['#f4f6f8', '#beff00', '#15181c', '#ff4d2e'][i]! }), cam: [0.12, 1.25, a!, e!, 0.08] as Cam })) }),
  clubs: () => ({ cols: 8, w: 230, h: 300, cells: TEAMS.map((t, i) => ({ look: t.players.kickers[i % t.players.kickers.length]!, cam: [1.38, 1.75, 14, 3, 0] as Cam })) }),
  squads: () => squads(['caldera', 'kites', 'aurea', 'isfjell', 'selva', 'neon', 'hammer', 'marea'], 12, 160, 190),
  squads2: () => squads(['vrana', 'aqrab', 'baobab', 'cime', 'bruma', 'motu', 'trueno', 'ulivo'], 12, 160, 190),
  /** The seven views the premium characters are judged by: face, profile, three quarters, whole body, strike, celebration and back. */
  ten: () => {
    const l = { ...getTeam('caldera').players.kickers[0]! };
    return { cols: 4, w: 480, h: 600, fov: 22, cells: [
      { look: l, cam: [1.63, 1.45, 0, 0, 0] }, { look: l, cam: [1.63, 1.45, 90, 0, 0] }, { look: l, cam: [1.5, 2.0, 32, 2, 0], pose: { face: 'focus', faceWeight: 0.5 } }, { look: l, cam: [0.97, 5.6, 14, 3, 0] },
      { look: l, pose: { ...at('k_strike_power_R', 0.36), face: 'effort' }, cam: [0.95, 5.6, 50, 4, 0], follow: true }, { look: l, pose: { ...at('celebrate_fistpump', 0.9), face: 'joy' }, cam: [1.3, 3.4, 20, 2, 0], follow: true },
      { look: l, cam: [1.55, 1.6, 148, 6, 0] }, { look: l, pose: at('k_idle', 0.4), cam: [0.9, 9, 180, 9, 0], follow: true }] };
  },
  /** The two pictures of the art reference with its studio light: whole body and bust, side by side with `ten`. */
  studio: () => {
    const l = { ...getTeam('caldera').players.kickers[0]! };
    return { cols: 2, w: 768, h: 1024, fov: 20, studio: true, cells: [
      { look: l, pose: at('portrait_idle', 0.5), cam: [0.99, 5.9, 0, 1, 0] }, { look: l, cam: [1.50, 2.35, 24, 0, 0.02] }] };
  },
  studioface: () => {
    const l = { ...getTeam('caldera').players.kickers[0]! };
    return { cols: 4, w: 480, h: 560, fov: 20, studio: true, cells: [0, 32, 90, 160].map((a) => ({ look: l, cam: [1.66, 1.42, a, 0, 0] as Cam })) };
  },
  /** The crest of our striker from every side, large enough to judge each lock. */
  crest: () => {
    const l = { ...getTeam('caldera').players.kickers[0]! };
    return { cols: 3, w: 640, h: 560, fov: 20, studio: true, cells: ([[14, 0], [-40, 8], [0, 0], [90, 4], [-100, 10], [175, 14]] as const).map(([a, e]) => ({ look: l, cam: [1.765, 1.12, a, e, 0] as Cam })) };
  },
  /** The face of the reference from close by, both halves, with its resting temper. */
  facezoom: () => {
    const l = { ...getTeam('caldera').players.kickers[0]! };
    const cell = (y: number, d: number, a: number, x = 0): Cell => ({ look: l, cam: [y, d, a, 0, x] });
    return { cols: 4, w: 480, h: 480, fov: 20, studio: true, cells: [cell(1.615, 0.78, 0), cell(1.615, 0.78, 32), cell(1.615, 0.78, -40), cell(1.615, 0.78, 78, 0.03),
      cell(1.64, 0.52, 0, 0.03), cell(1.64, 0.52, 34, 0.03), cell(1.583, 0.52, 0), cell(1.583, 0.52, 34)] };
  },
  /** Body, clothes and boots of the reference player in the studio: at rest with the arms down, from three sides, and close. */
  studiobody: () => {
    const l = { ...getTeam('caldera').players.kickers[0]! }, rest = at('portrait_idle', 0.5);
    return { cols: 4, w: 480, h: 720, fov: 20, studio: true, cells: [
      { look: l, pose: rest, cam: [0.93, 5.4, 0, 1, 0] }, { look: l, pose: rest, cam: [0.93, 5.4, 90, 1, 0] }, { look: l, pose: rest, cam: [0.93, 5.4, 180, 1, 0] }, { look: l, pose: rest, cam: [1.22, 2.6, 28, 2, 0] },
      { look: l, cam: [0.97, 1.5, 62, 3, 0.45] }, { look: l, cam: [0.95, 1.5, -60, 3, 0.45] }, { look: l, cam: [0.30, 2.0, 28, 4, 0] }, { look: l, cam: [0.10, 1.25, 38, 20, 0.08] },
      { look: l, pose: rest, cam: [1.32, 1.7, -24, 4, 0] }, { look: l, pose: rest, cam: [1.25, 2.1, 150, 6, 0] }, { look: l, cam: [0.85, 0.72, 100, 10, 0.58] }, { look: l, cam: [0.08, 1.1, 100, 5, 0.1] }] };
  },
  captain: () => ({ cols: 5, w: 340, h: 380, cells: [0, 38].flatMap((a) => Array.from({ length: CAPTAIN_OPTIONS.faces }, (_, f) => ({
    look: { ...DEFAULT_CAPTAIN, role: 'kicker' as const, kit: getTeam('caldera').kit, face: f }, pose: { face: 'focus' as const, faceWeight: 0.5 }, cam: [1.64, 1.15, a, 2, 0] as Cam }))) }),
  wear: () => {
    const c = (clip: ClipName, t: number, az: number, l = look(), d = 2.4): Cell => ({ look: l, pose: { ...at(clip, t), face: 'joy' }, cam: [1.3, d, az, 4, 0], follow: true });
    const kp = look({ role: 'keeper', kit: KITS.keeper! });
    return { cols: 5, w: 380, h: 380, cells: [c('celebrate_fistpump', 0.75, 10), c('celebrate_fistpump', 1.0, -35), c('celebrate_fistpump', 1.4, 60), c('celebrate_shush', 2.2, 10), c('celebrate_shush', 2.2, -60),
      c('react_headhands', 1.2, 10), c('react_headhands', 1.2, 75), c('gk_dive_high_L', 0.44, 0, kp, 3.4), c('gk_dive_high_L', 0.44, 150, kp, 3.4), c('gk_dive_high_R', 0.5, 30, kp, 3)] };
  },
  heads: () => ({ cols: 4, w: 420, h: 420, cells: [
    { look: look({ hair: 'long', hairColor: '#b9772c' }), cam: [1.52, 0.75, 145, 10, 0] }, { look: look({ hair: 'crop', hairColor: '#b9772c' }), cam: [1.72, 0.8, 160, 30, 0] }, { look: look({ hair: 'fade' }), cam: [1.72, 0.8, 160, 30, 0] }, { look: look({ hair: 'quiff' }), cam: [1.72, 0.8, 200, 30, 0] },
    { look: look(), cam: [1.64, 0.45, 40, 4, 0.06] }, { look: look({ hair: 'buzz' }), cam: [1.62, 0.45, 75, 4, 0] }, { look: look({ build: 'lean' }), cam: [0.86, 0.9, 20, -6, 0.06] }, { look: look({ build: 'power' }), cam: [0.86, 0.9, -160, -6, 0] }] }),
  clothes: () => ({ cols: 3, w: 520, h: 560, cells: [20, 180, -70].map((a) => ({ look: look(), cam: [1.12, 2.0, a, 4, 0] as Cam })) }),
  distance: () => ({ cols: 4, w: 300, h: 260, fov: 34, cells: [
    { look: look(), cam: [0.9, 10, 180, 9, 0], pose: at('k_idle', 0.4), follow: true }, { look: look({ role: 'keeper', kit: KITS.keeper! }), cam: [0.9, 10, 0, 9, 0], pose: at('gk_idle', 0.2), follow: true },
    { look: look({ ...VARIED[2], kit: KITS.storm! }), cam: [0.9, 10, 30, 9, 0], pose: { ...at('celebrate_fistpump', 0.9), face: 'joy' }, follow: true }, { look: look({ ...VARIED[1], kit: KITS.royal! }), cam: [0.9, 10, -40, 9, 0], pose: { ...at('react_headhands', 1.2), face: 'sad' }, follow: true }] }),
  extreme: () => {
    const kp = look({ role: 'keeper', kit: KITS.keeper!, skin: 4, hair: 'mohawk', hairColor: '#d8b04a' });
    const k = look();
    const c = (l: CharacterLook, clip: ClipName, t: number, az: number, face: FaceExpression = 'effort', d = 4.6): Cell => ({ look: l, pose: { ...at(clip, t), face }, cam: [0.95, d, az, 6, 0], follow: true });
    return { cols: 5, w: 380, h: 380, cells: [
      c(k, 'k_strike_power_R', 0.2, 60), c(k, 'k_strike_power_R', 0.42, 40), c(k, 'k_strike_placed_R', 0.35, -40), c(k, 'k_run_R', 0.66, 90), c(k, 'celebrate_kneeslide', 1.2, 30, 'joy'),
      c(kp, 'gk_idle', 0.4, 20, 'focus'), c(kp, 'gk_dive_high_L', 0.42, 0), c(kp, 'gk_dive_low_R', 0.5, 20), c(kp, 'gk_jump_center', 0.4, 25), c(kp, 'gk_block_center', 0.8, 40)] };
  },
  extreme2: () => {
    const k = look({ ...VARIED[2], kit: KITS.royal! });
    const c = (clip: ClipName, t: number, az: number, face: FaceExpression = 'joy'): Cell => ({ look: k, pose: { ...at(clip, t), face }, cam: [0.95, 4.6, az, 6, 0], follow: true });
    return { cols: 5, w: 380, h: 380, cells: [c('trophy_lift', 1.6, 15), c('react_headhands', 1.2, 20, 'sad'), c('celebrate_fistpump', 0.9, 30, 'effort'), c('celebrate_plane', 1.4, 20), c('celebrate_shush', 2.2, 10, 'focus'),
      c('react_kneel', 1.6, 40, 'sad'), c('k_place_ball', 0.9, 60, 'focus'), c('portrait_idle', 0.5, 15, 'neutral'), c('trophy_lift', 1.6, 180), c('k_strike_power_L', 0.3, -60, 'effort')] };
  },
  armpit: () => armpits(['celebrate_kneeslide', 'celebrate_plane', 'celebrate_fistpump', 'trophy_lift'], 'kicker'),
  armpitkeeper: () => armpits(['gk_dive_high_L', 'gk_dive_high_R', 'gk_jump_center', 'gk_celebrate'], 'keeper'),
  armpitzoom: () => {
    const c = (clip: ClipName, side: Side, club: Parameters<typeof getTeam>[0], az: number, build: CharacterLook['build'], o: Partial<CharacterLook> = {}): Cell =>
      ({ look: look({ kit: getTeam(club).kit, hair: 'crop', build, ...o }), pose: { ...at(clip, raised(clip, side)), face: 'joy' }, armpit: side, cam: [0, 1.7, az, -8, 0] });
    return { cols: 4, w: 460, h: 460, cells: [
      c('celebrate_kneeslide', 'L', 'caldera', 40, 'power'), c('celebrate_fistpump', 'R', 'aurea', 35, 'athletic'), c('trophy_lift', 'L', 'isfjell', 30, 'lean'), c('celebrate_plane', 'R', 'kites', 45, 'power', { accessories: ['longsleeves'] }),
      c('celebrate_kneeslide', 'L', 'selva', 145, 'athletic'), c('trophy_lift', 'R', 'caldera', 150, 'power'), c('gk_dive_high_L', 'L', 'aurea', 75, 'athletic', { role: 'keeper', kit: KITS.keeper! }), c('gk_jump_center', 'R', 'isfjell', 60, 'power', { role: 'keeper', kit: getTeam('isfjell').kit })] };
  },
  ik: () => {
    const kp = look({ role: 'keeper', kit: KITS.keeperB!, skin: 5, hair: 'fade', hairColor: '#17100c' });
    const h = (x: number, y: number, z: number, w = 1): Cell => ({ look: kp, pose: { ...at('gk_idle', 0.3), hands: { x, y, z }, handsWeight: w, lookAt: { x, y, z }, lookWeight: 1, face: 'focus' }, ball: [x, y, z], cam: [1.2, 3.4, 25, 6, 0] });
    return { cols: 5, w: 380, h: 420, cells: [h(0, 1.15, 0.5), h(0.35, 1.7, 0.45), h(-0.6, 0.6, 0.45), h(0, 2.1, 0.25),
      { look: look(), pose: { ...at('k_strike_power_R', 0.2), footTarget: { x: 0, y: 0.13, z: 0 }, footWeight: 1, hipYaw: 0.35, chestYaw: -0.3, lookAt: { x: 0, y: 0.13, z: 0 }, lookWeight: 1, face: 'effort' }, ball: [0, 0.13, 0], cam: [0.9, 3.8, 70, 6, 0], follow: true }] };
  },
};

/** Photo studio: a mid-blue wall, one broad warm lamp, a cool one behind and a soft ceiling. */
function studioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: '#5b76a8' })));
  for (const [x, y, z, w, h, k, c] of [[-16, 15, 16, 16, 14, 7, '#fff1de'], [18, 9, -14, 8, 16, 9, '#cfe0ff'], [0, 24, 0, 18, 18, 3, '#ffffff'], [18, 4, 14, 10, 12, 1.6, '#dfe8ff']] as const) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 1, 0); s.add(m);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(s, 0.03).texture;
  pm.dispose();
  return t;
}

/** Night environment: dark dome, bright lamp banks, green bounce. */
function nightEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const s = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: '#141c2c' }));
  s.add(dome);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(38, 24), new THREE.MeshBasicMaterial({ color: '#1c4a2c' }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -1.5; s.add(ground);
  for (const [x, z, k] of [[-22, 18, 26], [22, 18, 18], [-24, -20, 22], [24, -20, 22]] as const) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.98, 0.94).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, 20, z); m.lookAt(0, 0, 0); s.add(m);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(s, 0.02).texture;
  pm.dispose();
  return t;
}

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);
bakeSurfaces(renderer);
const scene = new THREE.Scene();
const NIGHT = { background: new THREE.Color('#101722'), environment: nightEnvironment(renderer), ground: new THREE.Color('#1f5a34') };
const STUDIO = { background: new THREE.Color('#46639a'), environment: studioEnvironment(renderer), ground: new THREE.Color('#3c5687') };
scene.environmentIntensity = 0.55;
const key = new THREE.DirectionalLight('#fff6e8', 3.4);
key.position.set(-3.5, 6.5, 5);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = key.shadow.camera.bottom = -2.6; key.shadow.camera.right = key.shadow.camera.top = 2.6; key.shadow.camera.far = 20;
key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03;
const rim = new THREE.DirectionalLight('#9cc4ff', 2.4); rim.position.set(3, 4.5, -5);
const fill = new THREE.DirectionalLight('#bcd2ff', 0.5); fill.position.set(5, 2, 4);
scene.add(key, key.target, rim, rim.target, fill, fill.target);
const pitch = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshStandardMaterial({ color: '#1f5a34', roughness: 1 }));
pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true; scene.add(pitch);
const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 4), new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.5 }));
ball.castShadow = true; scene.add(ball);
const camera = new THREE.PerspectiveCamera(24, 1, 0.05, 80);
let factory: CharacterFactory;
let actors: CharacterActor[] = [];
const last = { triangles: 0, calls: 0 };

const Q0 = new THREE.Quaternion(), V0 = new THREE.Vector3(), V1 = new THREE.Vector3();
const raisedAt = new Map<string, number>();

/** Time at which an arm is furthest above the horizontal of the chest in a clip. */
function raised(clip: ClipName, side: Side): number {
  const id = `${clip}${side}`;
  let t = raisedAt.get(id);
  if (t !== undefined) return t;
  const a = factory.create(look(), QUALITY);
  a.setFine(FINE);
  const [chest, arm, elbow] = ['chest', `upperArm_${side}`, `foreArm_${side}`].map((n) => a.object.getObjectByName(n)!);
  let best = -2;
  t = 0;
  for (let s = 0; s <= factory.markers[clip].duration; s += 0.05) {
    a.applyPose(pose(at(clip, s)), s);
    a.object.updateMatrixWorld(true);
    V0.set(0, 1, 0).applyQuaternion(chest!.getWorldQuaternion(Q0));
    const up = V0.dot(elbow!.getWorldPosition(V1).sub(arm!.getWorldPosition(new THREE.Vector3())).normalize());
    if (up > best) { best = up; t = s; }
  }
  a.dispose();
  raisedAt.set(id, t);
  return t;
}

/** Renders a named sheet. */
function show(name: string): void {
  const make = SHEETS[name] ?? SHEETS.turn!;
  const s = make();
  for (const a of actors) { scene.remove(a.object); a.dispose(); }
  actors = [];
  const room = s.studio ? STUDIO : NIGHT;
  scene.background = room.background; scene.environment = room.environment; pitch.material.color.copy(room.ground);
  // As strong as the presets of the stadiums ask for (src/lighting/presets.ts).
  setCharacterRim(s.studio ? '#c9d6ff' : '#7fccff', s.studio ? 5 : 9);
  key.intensity = s.studio ? 2.5 : 3.4; rim.intensity = s.studio ? 2.0 : 2.4;
  const rows = Math.ceil(s.cells.length / s.cols);
  renderer.setPixelRatio(1);
  renderer.setSize(s.cols * s.w, rows * s.h);
  renderer.setScissorTest(true);
  const c = new THREE.Vector3();
  s.cells.forEach((cell, i) => {
    const a = factory.create(cell.look, QUALITY);
    a.setFine(FINE);
    scene.add(a.object);
    a.applyPose(pose(cell.pose), cell.time ?? 0.9);
    if (cell.morphs) a.object.traverse((o) => { const inf = (o as THREE.SkinnedMesh).morphTargetInfluences; if (inf) EXPRESSIONS.forEach((e, k) => { inf[k] = cell.morphs![e] ?? 0; }); });
    if (cell.blink) a.object.traverse((o) => { const inf = (o as THREE.SkinnedMesh).morphTargetInfluences; if (inf) inf[inf.length - 1] = 1; });
    const [ty, d, az, el, tx] = cell.cam;
    c.set(tx, ty, 0);
    if (cell.follow) { a.getPoint('chest', c); c.y = Math.max(0.75, c.y * 0.82); }
    const ra = THREE.MathUtils.degToRad(az), re = THREE.MathUtils.degToRad(el);
    camera.fov = s.fov ?? 24; camera.aspect = s.w / s.h; camera.updateProjectionMatrix();
    camera.position.set(c.x + Math.sin(ra) * Math.cos(re) * d, Math.max(0.06, c.y + Math.sin(re) * d), c.z + Math.cos(ra) * Math.cos(re) * d);
    if (cell.armpit) {
      const k = cell.armpit === 'L' ? 1 : -1, chest = a.object.getObjectByName('chest')!;
      a.object.updateMatrixWorld(true);
      chest.getWorldQuaternion(Q0);
      a.object.getObjectByName(`upperArm_${cell.armpit}`)!.getWorldPosition(c).add(V0.set(k * 0.02, -0.06, 0).applyQuaternion(Q0));
      camera.position.set(k * Math.sin(ra) * Math.cos(re), Math.sin(re), Math.cos(ra) * Math.cos(re)).applyQuaternion(Q0).multiplyScalar(d).add(c);
      camera.position.y = Math.max(0.1, camera.position.y);
    }
    camera.lookAt(c);
    ball.visible = !!cell.ball; if (cell.ball) ball.position.set(...cell.ball);
    key.target.position.set(c.x, 0.9, c.z); key.position.set(c.x - 3.5, 6.5, c.z + 5);
    // Keep the key on the camera side so every angle reads.
    key.position.set(c.x + Math.sin(ra - 0.65) * 6, 6.2, c.z + Math.cos(ra - 0.65) * 6);
    rim.target.position.copy(key.target.position); rim.position.set(c.x + Math.sin(ra + 2.6) * 6, 4.6, c.z + Math.cos(ra + 2.6) * 6);
    fill.target.position.copy(key.target.position); fill.position.set(c.x + Math.sin(ra + 1.1) * 6, 2, c.z + Math.cos(ra + 1.1) * 6);
    const x = (i % s.cols) * s.w, y = (rows - 1 - Math.floor(i / s.cols)) * s.h;
    renderer.setViewport(x, y, s.w, s.h); renderer.setScissor(x, y, s.w, s.h);
    renderer.render(scene, camera);
    last.triangles = renderer.info.render.triangles; last.calls = renderer.info.render.calls;
    scene.remove(a.object);
    a.dispose();
  });
  actors = [];
}

/** Triangles and draw calls of one look, without shadows or ground. */
function info(role: 'kicker' | 'keeper', hair: HairId = 'quiff', accessories: AccessoryId[] = []): { meshes: number; triangles: number; perPart: Record<string, number> } {
  const a = factory.create(look({ role, hair, accessories, facialHair: 'beard' }), QUALITY);
  a.setFine(FINE);
  const perPart: Record<string, number> = {};
  let meshes = 0, triangles = 0;
  a.object.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const t = (m.geometry.getIndex()?.count ?? 0) / 3;
    perPart[m.name] = t; meshes++; triangles += t;
  });
  a.dispose();
  return { meshes, triangles, perPart };
}

declare global { interface Window { lab: { ready: Promise<void>; show: typeof show; info: typeof info; sheets: string[]; last: typeof last } } }
window.lab = {
  ready: Promise.all([loadCharacterFactory('/', FINE), ...TEAMS.map(loadCrest)]).then(([f]) => { factory = f; show(new URLSearchParams(location.search).get('sheet') ?? 'turn'); }),
  show, info, sheets: Object.keys(SHEETS), last,
};
