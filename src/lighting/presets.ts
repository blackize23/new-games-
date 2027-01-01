/** Every number of the night: one preset per venue, one set of multipliers per mood. */
import type { StadiumId } from '../core/contracts';
import type { LightRig } from '../engine/viewContracts';

/** A light: sRGB colour and intensity. */
export interface Lamp { color: string; intensity: number }

/** Look of a venue at night. */
export interface LightPreset {
  /** The far towers condensed into one lamp over the kicker's shoulder: the only one with a shadow map. */
  key: Lamp;
  /** The two towers behind the goal: front light of whoever faces the kicker's end, rim of whoever faces the goal. */
  left: Lamp;
  right: Lamp;
  /** Everything else that hangs above the pitch: lights the grass, barely grazes the stands. */
  flood: Lamp;
  /** Sky over grass: the lower half is the warm bounce of the turf. */
  bounce: { sky: string; ground: string; intensity: number };
  /** Surroundings until the ground has taken its own picture (colours, and their strength), and how much that picture weighs once it is there. */
  env: { intensity: number; photo: number; zenith: string; horizon: string; stands: string; turf: string };
  /** Humid air: colour far away and exponential-squared density. */
  haze: { color: string; density: number };
  /** The same air for the passes that know the depth: gain of the haze and its density on the grass, 1/m; height it lies at, m; light of the towers on its
   * droplets; and how damp the grass is, 0..1. */
  air: { haze: number; density: number; height: number; glow: number; damp: number };
  sky: { zenith: string; middle: string; horizon: string; clouds: string; cover: number; stars: number };
  /** Shafts, lamp halos and the low mist in front of the stands. */
  beams: Lamp;
  halo: number;
  mist: Lamp;
  dust: Lamp;
  /** What the floodlit grass throws back at the people around it. */
  pitch: Lamp;
  /** Stylised edge on the footballers. */
  rim: Lamp;
  grade: { exposure: number; saturation: number; contrast: number; lift: string; shadows: string; highlights: string };
}

/** Hero ground: hot smoke of the boilers under white lamps. */
const CALDERA: LightPreset = {
  key: { color: '#fff7ec', intensity: 4.3 },
  left: { color: '#dfe9ff', intensity: 2.88 },
  right: { color: '#eaf0ff', intensity: 2.00 },
  flood: { color: '#f3f6ff', intensity: 0.4 },
  bounce: { sky: '#98a2b6', ground: '#6f6a3a', intensity: 0.4 },
  env: { intensity: 0.5, photo: 0.55, zenith: '#0b1424', horizon: '#6b4030', stands: '#2a1d1c', turf: '#2c6a35' },
  haze: { color: '#40303c', density: 0.0056 },
  air: { haze: 0.75, density: 0.004, height: 9, glow: 0.07, damp: 1.3 },
  sky: { zenith: '#070d1c', middle: '#1c1c33', horizon: '#6a3f38', clouds: '#7c4c44', cover: 0.62, stars: 0.5 },
  beams: { color: '#fff4ea', intensity: 0.70 },
  halo: 0.5,
  mist: { color: '#c0704c', intensity: 0.39 },
  dust: { color: '#ffe9cf', intensity: 1 },
  pitch: { color: '#ffd9b4', intensity: 1.45 },
  rim: { color: '#ffc08f', intensity: 5.7 },
  grade: { exposure: 1.3, saturation: 1.05, contrast: 1.24, lift: '#040506', shadows: '#f3f3fb', highlights: '#fff8ee' },
};

/** Sea air: cold, clean and wet, with a teal cast. */
const HARBOR: LightPreset = {
  key: { color: '#fffaf3', intensity: 4.3 },
  left: { color: '#d6e9ff', intensity: 3.00 },
  right: { color: '#e2f1ff', intensity: 2.12 },
  flood: { color: '#e8f5ff', intensity: 0.4 },
  bounce: { sky: '#8ea6b6', ground: '#66693c', intensity: 0.4 },
  env: { intensity: 0.52, photo: 0.55, zenith: '#071826', horizon: '#2f5468', stands: '#16242c', turf: '#2b6a3a' },
  haze: { color: '#1f3a50', density: 0.006 },
  air: { haze: 0.8, density: 0.005, height: 11, glow: 0.085, damp: 1.7 },
  sky: { zenith: '#04101f', middle: '#0d2740', horizon: '#33566c', clouds: '#3d6276', cover: 0.5, stars: 0.8 },
  beams: { color: '#dff2ff', intensity: 0.77 },
  halo: 0.52,
  mist: { color: '#6fa0b4', intensity: 0.55 },
  dust: { color: '#d8efff', intensity: 0.8 },
  pitch: { color: '#ffe6c8', intensity: 1.1 },
  rim: { color: '#7fccff', intensity: 6.0 },
  grade: { exposure: 1.3, saturation: 1.05, contrast: 1.24, lift: '#030608', shadows: '#eef5fa', highlights: '#fffaf2' },
};

/** City roof: violet smog, neon on the edges. */
const ROOFTOP: LightPreset = {
  key: { color: '#fff7f0', intensity: 4.3 },
  left: { color: '#e4e2ff', intensity: 3.00 },
  right: { color: '#ffecf6', intensity: 2.00 },
  flood: { color: '#f2f1ff', intensity: 0.4 },
  bounce: { sky: '#9c9cba', ground: '#6c6540', intensity: 0.4 },
  env: { intensity: 0.44, photo: 0.55, zenith: '#0b0a1c', horizon: '#443a66', stands: '#221b30', turf: '#2b6a42' },
  haze: { color: '#332a5a', density: 0.0044 },
  air: { haze: 0.75, density: 0.0035, height: 8, glow: 0.065, damp: 1.2 },
  sky: { zenith: '#080818', middle: '#1c1740', horizon: '#583a76', clouds: '#664488', cover: 0.55, stars: 0.35 },
  beams: { color: '#efe9ff', intensity: 0.70 },
  halo: 0.48,
  mist: { color: '#7a64b8', intensity: 0.39 },
  dust: { color: '#eee4ff', intensity: 0.9 },
  pitch: { color: '#ffdccc', intensity: 0.9 },
  rim: { color: '#e3a2ff', intensity: 6.0 },
  grade: { exposure: 1.38, saturation: 1.05, contrast: 1.24, lift: '#050408', shadows: '#f4f1fb', highlights: '#fff7f0' },
};

/** Presets by venue. */
export const PRESETS: Readonly<Record<StadiumId, LightPreset>> = { caldera: CALDERA, harbor: HARBOR, rooftop: ROOFTOP };

/** Moment of the show. */
export type Mood = Parameters<LightRig['setMood']>[0];

/** Multipliers over the preset. Every value moves continuously from one mood to the next. */
export interface MoodLevels {
  key: number;
  /** Half-width of the pool of light, as a share of the normal one. */
  pool: number;
  /** Towers behind the goal, and how far from the box their light still reaches, m. */
  back: number;
  spread: number;
  /** 0 = both of them alike, 1 = only one: a face turned to the goal gets a lit side and a dark one. */
  split: number;
  /** 0 = the key hangs from its tower, 1 = it stands low in front of the subject, like the lamp of a portrait. */
  front: number;
  /** General light: grass away from the goal and stands. */
  house: number;
  air: number;
  rim: number;
  exposure: number;
  saturation: number;
  contrast: number;
  vignette: number;
  bloom: number;
  /** -1 = cold, +1 = trophy gold. */
  warmth: number;
  /** Share of the colour of the scoring club in the back lights and their rays. */
  club: number;
}

/** Moods. `match` is the reference. */
export const MOODS: Readonly<Record<Mood, MoodLevels>> = {
  menu: { key: 0.75, pool: 1, back: 2.6, spread: 110, split: 0, front: 0.42, house: 0.3, air: 1.15, rim: 3, exposure: 1, saturation: 1.02, contrast: 1.14, vignette: 1.35, bloom: 1.9, warmth: 0.05, club: 0 },
  match: { key: 1, pool: 1, back: 1, spread: 170, split: 0, front: 0, house: 0.9, air: 1, rim: 1.55, exposure: 1, saturation: 1, contrast: 1, vignette: 1.2, bloom: 1, warmth: 0, club: 0 },
  decisive: { key: 1.18, pool: 0.66, back: 1.15, spread: 27, split: 0, front: 0, house: 0.42, air: 1.5, rim: 1.8, exposure: 1.02, saturation: 0.97, contrast: 1.06, vignette: 1.5, bloom: 1.25, warmth: -0.6, club: 0 },
  /** The face of whoever takes a deciding kick, seen from the goal: one tower lights it from the side, the ground behind it glows. */
  face: { key: 1.2, pool: 0.66, back: 1.7, spread: 40, split: 1, front: 0, house: 0.2, air: 1.5, rim: 1.9, exposure: 1.02, saturation: 1, contrast: 1.08, vignette: 1.5, bloom: 1.25, warmth: -0.25, club: 0 },
  goal: { key: 1.3, pool: 0.78, back: 1.15, spread: 42, split: 0, front: 0, house: 0.25, air: 0.4, rim: 1.5, exposure: 0.78, saturation: 1.05, contrast: 1.24, vignette: 1.2, bloom: 0.9, warmth: 0.18, club: 1 },
  trophy: { key: 0.95, pool: 0.62, back: 1.9, spread: 26, split: 0, front: 0.55, house: 0.5, air: 1.3, rim: 2.2, exposure: 1.1, saturation: 1.02, contrast: 1.14, vignette: 1.2, bloom: 1.1, warmth: 1, club: 0 },
};

const NAMES = Object.keys(MOODS.match) as readonly (keyof MoodLevels)[];

/** Place of every level in a packed mood. */
export const LEVEL = Object.fromEntries(NAMES.map((name, i) => [name, i])) as Readonly<Record<keyof MoodLevels, number>>;

/** A mood as plain numbers: all of them move in one loop, and moving them allocates nothing. */
export const packMood = (mood: MoodLevels): Float64Array => Float64Array.from(NAMES, (name) => mood[name]);

/** What the parts of the rig read of the current frame: one object that lives as long as the rig, so no number is boxed on the way. */
export interface RigFrame {
  time: number;
  /** Mean output of the towers, and the same with the lights that never go out. */
  towers: number;
  lit: number;
  /** The hush, 0..1. */
  quiet: number;
  /** Thickness of the air, strength of the halos and share of the tint in the shafts. */
  air: number;
  flare: number;
  lean: number;
  /** Light that reaches the clouds and the dust. */
  sky: number;
  dust: number;
  /** Ceremony of the champions: strength of its beams, how open their fan is, and of the lone lamp on the cup. 0 the rest of the time. */
  beams: number;
  fan: number;
  solo: number;
}

/** Colours the key leans towards at warmth ±1. */
export const WARMTH = { gold: '#ffc46e', ice: '#cfe2ff' } as const;

/** Moment (share of the power-on) at which each tower strikes. Same order and values as the masts of every venue. */
export const STRIKES = [0.05, 0.3, 0.55, 0.75] as const;
