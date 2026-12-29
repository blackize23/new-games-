/**
 * The catalogue of things to earn. Every goal is something the player understands without reading twice and most are met
 * by playing normally: a first session of five matches opens about ten of them, a few evenings open everything.
 */
import type { Unlockable } from '../core/AppApi';

/** Everything the career remembers. The first eleven are the public `CareerView`. */
export const STAT_KEYS = [
  'matches', 'wins', 'goals', 'saves', 'perfects', 'topCorners', 'titles', 'streak', 'bestStreak', 'bestSpeedKmh', 'bestTraining',
  'suddenWins', 'flawless', 'ironWins', 'bestSaves', 'giants', 'legendTitles',
] as const;
/** Name of a career counter. */
export type StatKey = (typeof STAT_KEYS)[number];
/** Counters plus the clubs met on the way. */
export interface CareerFacts {
  stats: Readonly<Record<StatKey, number>>;
  /** Clubs the player has won with. */
  wonWith: ReadonlySet<string>;
  /** Clubs the player has beaten. */
  beaten: ReadonlySet<string>;
}

/** A goal: reach `need` of something. */
export interface UnlockRule extends Omit<Unlockable, 'progress'> { need: number; have(facts: CareerFacts): number }

type Text = Unlockable['name'];
const text = (es: string, en: string): Text => ({ es, en });
const rule = (kind: Unlockable['kind'], id: string, value: string, name: Text, goal: Text, need: number, by: StatKey | ((f: CareerFacts) => number)): UnlockRule =>
  ({ id: `${kind}-${id}`, kind, value, name, goal, need, have: typeof by === 'string' ? (f) => f.stats[by] : by });

/**
 * `value` per kind: boots, gloves and hair are `#rrggbb`; celebration is a ClipName; stadium is a StadiumId; ball is three
 * colours `panel,print,accent`; title is a stable key.
 */
export const UNLOCKABLES: readonly UnlockRule[] = [
  rule('boots', 'ember', '#FF5A1F', text('Botas Brasa', 'Ember boots'), text('Marca 10 goles', 'Score 10 goals'), 10, 'goals'),
  rule('boots', 'ice', '#8FE6FF', text('Botas Hielo', 'Ice boots'), text('Gana una tanda sin fallar', 'Win a shootout without missing'), 1, 'flawless'),
  rule('boots', 'night', '#0B0E12', text('Botas Medianoche', 'Midnight boots'), text('Gana en muerte súbita', 'Win in sudden death'), 1, 'suddenWins'),
  rule('boots', 'fuchsia', '#FF24AE', text('Botas Fucsia', 'Fuchsia boots'), text('Clava 3 tiros en la escuadra', 'Hit 3 top corners'), 3, 'topCorners'),
  rule('boots', 'eleven', '#BEFF00', text('Botas 11 Metros', '11 Meters boots'), text('Logra 25 tiros perfectos', 'Hit 25 perfect shots'), 25, 'perfects'),
  rule('boots', 'gold', '#F4C430', text('Botas de Oro', 'Golden boots'), text('Gana un torneo', 'Win a tournament'), 1, 'titles'),

  rule('gloves', 'mint', '#2FE39A', text('Guantes Menta', 'Mint gloves'), text('Haz 5 paradas', 'Make 5 saves'), 5, 'saves'),
  rule('gloves', 'night', '#14181D', text('Guantes Cerrojo', 'Lockdown gloves'), text('Gana encajando 2 goles o menos', 'Win conceding 2 goals or fewer'), 1, 'ironWins'),
  rule('gloves', 'ember', '#FF7417', text('Guantes Fragua', 'Forge gloves'), text('Haz 15 paradas', 'Make 15 saves'), 15, 'saves'),
  rule('gloves', 'gold', '#F4C430', text('Guantes de Oro', 'Golden gloves'), text('Para 3 penaltis en una tanda', 'Save 3 penalties in one shootout'), 3, 'bestSaves'),

  rule('hair', 'platinum', '#ECE2C6', text('Pelo Platino', 'Platinum hair'), text('Juega 3 partidos', 'Play 3 matches'), 3, 'matches'),
  rule('hair', 'pink', '#FF4F9A', text('Pelo Neón', 'Neon hair'), text('Gana 3 partidos seguidos', 'Win 3 matches in a row'), 3, 'bestStreak'),
  rule('hair', 'mint', '#2FD9B8', text('Pelo Menta', 'Mint hair'), text('Derrota a 5 clubes distintos', 'Beat 5 different clubs'), 5, (f) => f.beaten.size),
  rule('hair', 'violet', '#6B3CC0', text('Pelo Violeta', 'Violet hair'), text('Gana con 3 clubes distintos', 'Win with 3 different clubs'), 3, (f) => f.wonWith.size),
  rule('hair', 'crimson', '#B5122C', text('Pelo Carmesí', 'Crimson hair'), text('Chuta a 90 km/h', 'Strike at 90 km/h'), 90, 'bestSpeedKmh'),
  rule('hair', 'silver', '#CFD4D8', text('Pelo Plata', 'Silver hair'), text('Juega 15 partidos', 'Play 15 matches'), 15, 'matches'),

  rule('celebration', 'plane', 'celebrate_plane', text('El Avión', 'The Plane'), text('Gana tu primer partido', 'Win your first match'), 1, 'wins'),
  rule('celebration', 'shush', 'celebrate_shush', text('Silencio', 'Silence'), text('Derrota a un club de 5 estrellas', 'Beat a 5-star club'), 1, 'giants'),

  rule('ball', 'ember', '#FFB21A,#2A0D05,#FF5A1F', text('Balón Caldera', 'Caldera ball'), text('Gana 5 partidos', 'Win 5 matches'), 5, 'wins'),
  rule('ball', 'ice', '#DDF6FF,#0F2F4E,#5CC8EE', text('Balón Glaciar', 'Glacier ball'), text('Suma 800 puntos en un entrenamiento', 'Score 800 points in one training'), 800, 'bestTraining'),
  rule('ball', 'night', '#1A1333,#0B0E12,#FF24AE', text('Balón Nocturno', 'Night ball'), text('Clava 6 tiros en la escuadra', 'Hit 6 top corners'), 6, 'topCorners'),
  rule('ball', 'gold', '#F4C430,#2B1D06,#FFF4C8', text('Balón de Oro', 'Golden ball'), text('Gana un torneo en Leyenda', 'Win a tournament on Legend'), 1, 'legendTitles'),

  rule('stadium', 'harbor', 'harbor', text('Harbor Yard', 'Harbor Yard'), text('Juega tu primer partido', 'Play your first match'), 1, 'matches'),
  rule('stadium', 'rooftop', 'rooftop', text('Rooftop 11', 'Rooftop 11'), text('Gana 2 partidos', 'Win 2 matches'), 2, 'wins'),

  rule('title', 'cold', 'cold', text('Sangre Fría', 'Cold Blood'), text('Gana 3 veces en muerte súbita', 'Win 3 times in sudden death'), 3, 'suddenWins'),
  rule('title', 'corner', 'corner', text('Rey de la Escuadra', 'Top-Corner King'), text('Clava 10 tiros en la escuadra', 'Hit 10 top corners'), 10, 'topCorners'),
  rule('title', 'wall', 'wall', text('El Muro', 'The Wall'), text('Haz 30 paradas', 'Make 30 saves'), 30, 'saves'),
  rule('title', 'sniper', 'sniper', text('Francotirador', 'Sharpshooter'), text('Suma 1500 puntos en un entrenamiento', 'Score 1500 points in one training'), 1500, 'bestTraining'),
  rule('title', 'unbeaten', 'unbeaten', text('Imparable', 'Unstoppable'), text('Gana 5 partidos seguidos', 'Win 5 matches in a row'), 5, 'bestStreak'),
  rule('title', 'globetrotter', 'globetrotter', text('Trotamundos', 'Globetrotter'), text('Derrota a 10 clubes distintos', 'Beat 10 different clubs'), 10, (f) => f.beaten.size),
  rule('title', 'champion', 'champion', text('Campeón', 'Champion'), text('Gana un torneo', 'Win a tournament'), 1, 'titles'),
  rule('title', 'dynasty', 'dynasty', text('Dinastía', 'Dynasty'), text('Gana 3 torneos', 'Win 3 tournaments'), 3, 'titles'),
];
