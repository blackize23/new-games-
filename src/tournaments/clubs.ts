/**
 * The sixteen clubs as data: identity, colours, attributes, habits and cast. Pure tables, no logic (see teams.ts).
 * Every place, club and player is invented. Balance notes live next to `overall` in teams.ts.
 */
import type {
  AccessoryId, CharacterLook, FacialHairId, Foot, HairId, KeeperSkill, KitPattern, ShooterSkill, StadiumId, TeamDef,
} from '../core/contracts';

/** Ids of the sixteen clubs. They are stored in save games: never rename one. */
export const CLUB_IDS = [
  'caldera', 'kites', 'aurea', 'isfjell', 'selva', 'neon', 'hammer', 'marea',
  'vrana', 'aqrab', 'baobab', 'cime', 'bruma', 'motu', 'trueno', 'ulivo',
] as const;
/** One of the sixteen clubs. */
export type ClubId = (typeof CLUB_IDS)[number];

/** A shirt design. */
export interface KitData { pattern: KitPattern; primary: string; secondary: string; accent: string; shorts: string; socks: string; number: string }
/** A footballer without the club's clothes. */
export type CastData = Omit<CharacterLook, 'kit' | 'role' | 'gloves'>;
/** Everything that defines a club. */
export interface ClubData {
  name: string; short: string; city: string;
  motto: TeamDef['motto'];
  /** Where its supporters feel at home. */
  ground: StadiumId;
  colors: TeamDef['colors'];
  home: KitData; away: KitData;
  stars: 3 | 4 | 5;
  shooter: ShooterSkill; keeper: KeeperSkill;
  tendencies: TeamDef['tendencies'];
  /** Captain first; they kick in this order. */
  kickers: readonly CastData[];
  goalkeeper: CastData;
  gloves: string;
}

/** Hair colours of the cast. */
const H = {
  black: '#14110f', espresso: '#2b1a12', brown: '#4a2c1a', chestnut: '#6e3f22', auburn: '#8e3b1c', copper: '#c05a22',
  sand: '#a97f4a', blonde: '#d8b068', platinum: '#ece2c6', grey: '#83898f', silver: '#cfd4d8',
  ember: '#dc3514', gold: '#f0b429', pink: '#ff4f9a', mint: '#2fd9b8', crimson: '#b5122c', violet: '#6b3cc0', teal: '#12807c',
} as const;

const kit = (pattern: KitPattern, primary: string, secondary: string, accent: string, shorts: string, socks: string, number: string): KitData =>
  ({ pattern, primary, secondary, accent, shorts, socks, number });
const skills = (power: number, accuracy: number, curve: number, composure: number): ShooterSkill => ({ power, accuracy, curve, composure });
const hands = (reflexes: number, reach: number, reading: number, composure: number): KeeperSkill => ({ reflexes, reach, reading, composure });
const habits = (left: number, center: number, right: number, high: number, panenka: number, feint: number, boldness: number): TeamDef['tendencies'] =>
  ({ left, center, right, high, panenka, feint, boldness });
/** `face`: 0 square hero, 1 sly fox, 2 stern bruiser, 3 cheerful kid, 4 calm veteran, 5 jolly giant, 6 serene, 7 stoic. The six of a club never share one. */
const man = (
  name: string, number: number, foot: Foot, skin: number, hair: HairId, hairColor: string, facialHair: FacialHairId, face: number,
  build: CharacterLook['build'], height: number, boots: string, ...accessories: AccessoryId[]
): CastData => ({ name, number, foot, skin, hair, hairColor, facialHair, face, build, height, boots, accessories });

/** The league. */
export const CLUBS: Record<ClubId, ClubData> = {
  // Full power, always high, always bold. Loses its head when the match gets hot.
  caldera: {
    name: 'Volcán Caldera', short: 'VCA', city: 'Caldera', ground: 'caldera', stars: 5,
    motto: { es: 'Arde o aparta', en: 'Burn or step aside' },
    colors: { primary: '#E5361B', secondary: '#15181C', accent: '#FFB21A' },
    home: kit('chevron', '#E5361B', '#15181C', '#FFB21A', '#15181C', '#E5361B', '#FFFFFF'),
    away: kit('chevron', '#15181C', '#E5361B', '#FFB21A', '#E5361B', '#15181C', '#FFB21A'),
    shooter: skills(97, 84, 64, 60), keeper: hands(92, 86, 74, 82), tendencies: habits(0.32, 0.08, 0.6, 0.72, 0.02, 0.04, 0.95),
    kickers: [
      man('Tizón', 10, 'R', 4, 'mohawk', H.ember, 'stubble', 2, 'power', 1.03, '#FFB21A', 'captain', 'wristbands'),
      man('Lumbral', 9, 'R', 6, 'buzz', H.black, 'beard', 7, 'power', 1.05, '#FFFFFF'),
      man('Veldaño', 11, 'L', 3, 'long', H.espresso, 'goatee', 1, 'lean', 0.98, '#E5361B', 'headband'),
      man('Ocampri', 7, 'R', 5, 'fade', H.black, 'none', 3, 'athletic', 0.97, '#FFB21A', 'nosestrip'),
      man('Quimbra', 8, 'R', 2, 'curly', H.brown, 'moustache', 5, 'athletic', 1, '#15181C'),
    ],
    goalkeeper: man('Ascuero', 1, 'R', 4, 'bald', H.black, 'beard', 4, 'power', 1.05, '#15181C'), gloves: '#FFB21A',
  },
  // Wind and curl: high into the far corner. The keeper is all arms and buys every feint.
  kites: {
    name: 'Harbor Kites', short: 'HKT', city: 'Port Ansel', ground: 'harbor', stars: 5,
    motto: { es: 'El viento tira con nosotros', en: 'The wind shoots with us' },
    colors: { primary: '#1463E0', secondary: '#FFFFFF', accent: '#FFD23F' },
    home: kit('sash', '#1463E0', '#FFFFFF', '#FFD23F', '#FFFFFF', '#1463E0', '#0B2C6B'),
    away: kit('sash', '#FFE27A', '#1463E0', '#FFFFFF', '#1463E0', '#FFE27A', '#0B2C6B'),
    shooter: skills(74, 88, 98, 84), keeper: hands(78, 96, 82, 50), tendencies: habits(0.58, 0.04, 0.38, 0.62, 0.03, 0.16, 0.74),
    kickers: [
      man('Wexcombe', 7, 'L', 1, 'quiff', H.blonde, 'none', 0, 'athletic', 1, '#FFD23F', 'captain', 'headband'),
      man('Okonwe', 9, 'R', 7, 'braids', H.black, 'goatee', 5, 'power', 1.04, '#FFFFFF', 'wristbands'),
      man('Marlby', 10, 'R', 0, 'curly', H.copper, 'stubble', 3, 'lean', 0.97, '#1463E0'),
      man('Tiderow', 11, 'R', 3, 'crop', H.brown, 'none', 6, 'lean', 1.01, '#FFD23F', 'longsleeves'),
      man('Galeson', 4, 'L', 2, 'bun', H.sand, 'beard', 4, 'athletic', 1.03, '#15181C'),
    ],
    goalkeeper: man('Halyard', 1, 'R', 6, 'afro', H.espresso, 'stubble', 1, 'lean', 1.05, '#FFFFFF'), gloves: '#FFD23F',
  },
  // Showmen: feints, chips and a crown of curls. The keeper would rather look good than read you.
  aurea: {
    name: 'Áurea Unida', short: 'AUR', city: 'Áurea', ground: 'caldera', stars: 5,
    motto: { es: 'Si no es bonito, no cuenta', en: 'If it isn’t beautiful, it doesn’t count' },
    colors: { primary: '#F7B515', secondary: '#47207F', accent: '#FFFFFF' },
    home: kit('halves', '#F7B515', '#47207F', '#FFFFFF', '#47207F', '#F7B515', '#FFFFFF'),
    away: kit('pinstripe', '#FFFFFF', '#47207F', '#F7B515', '#FFFFFF', '#47207F', '#47207F'),
    shooter: skills(76, 90, 88, 94), keeper: hands(90, 80, 52, 70), tendencies: habits(0.3, 0.2, 0.5, 0.45, 0.24, 0.34, 0.7),
    kickers: [
      man('Solvera', 10, 'L', 3, 'curly', H.gold, 'goatee', 1, 'lean', 0.98, '#FFFFFF', 'captain', 'headband'),
      man('Quilamor', 7, 'R', 5, 'quiff', H.black, 'moustache', 5, 'athletic', 1.01, '#F7B515'),
      man('Fanfarra', 9, 'R', 2, 'long', H.chestnut, 'stubble', 4, 'athletic', 1.02, '#47207F', 'wristbands'),
      man('Zafrán', 11, 'R', 6, 'fade', H.platinum, 'none', 3, 'lean', 0.96, '#FFFFFF', 'nosestrip'),
      man('Ondoro', 8, 'L', 4, 'bun', H.espresso, 'beard', 6, 'athletic', 1, '#F7B515'),
    ],
    goalkeeper: man('Medallo', 1, 'R', 2, 'quiff', H.gold, 'stubble', 0, 'athletic', 1.03, '#FFFFFF', 'headband'), gloves: '#FFFFFF',
  },
  // Ice: low, hard to read, no pulse. No feints, no chips, slow hands.
  isfjell: {
    name: 'Isfjell Nord', short: 'ISF', city: 'Isfjell', ground: 'harbor', stars: 4,
    motto: { es: 'Sin prisa. Sin pulso.', en: 'No rush. No pulse.' },
    colors: { primary: '#9FE3F6', secondary: '#0F2F4E', accent: '#FFFFFF' },
    home: kit('stripes', '#9FE3F6', '#0F2F4E', '#FFFFFF', '#0F2F4E', '#9FE3F6', '#0F2F4E'),
    away: kit('gradient', '#FFFFFF', '#7FD3EC', '#0F2F4E', '#FFFFFF', '#FFFFFF', '#0F2F4E'),
    shooter: skills(60, 90, 48, 99), keeper: hands(52, 72, 78, 92), tendencies: habits(0.48, 0.03, 0.49, 0.08, 0, 0.02, 0.6),
    kickers: [
      man('Frosvik', 10, 'R', 0, 'bun', H.platinum, 'beard', 7, 'power', 1.04, '#9FE3F6', 'captain', 'longsleeves'),
      man('Njordal', 9, 'R', 0, 'crop', H.blonde, 'none', 6, 'athletic', 1.03, '#FFFFFF'),
      man('Brekkan', 11, 'L', 1, 'spiky', H.copper, 'stubble', 1, 'lean', 0.99, '#0F2F4E'),
      man('Isaksrud', 6, 'R', 5, 'fade', H.black, 'none', 0, 'athletic', 1.01, '#9FE3F6', 'longsleeves'),
      man('Halvgard', 8, 'R', 1, 'long', H.sand, 'goatee', 4, 'athletic', 1.02, '#FFFFFF', 'headband'),
    ],
    goalkeeper: man('Kuldsen', 1, 'L', 0, 'buzz', H.platinum, 'moustache', 2, 'power', 1.05, '#0F2F4E'), gloves: '#9FE3F6',
  },
  // The jaguar: waits, feints, pounces. The fastest hands of the league, on a man who jumps at shadows.
  selva: {
    name: 'Selva Alta', short: 'SEL', city: 'Iguaraí', ground: 'rooftop', stars: 4,
    motto: { es: 'Cuando la ves, ya saltó', en: 'You see it once it has jumped' },
    colors: { primary: '#0B7A43', secondary: '#F6D32D', accent: '#0A1F14' },
    home: kit('hoops', '#0B7A43', '#F6D32D', '#0A1F14', '#0A1F14', '#0B7A43', '#FFFFFF'),
    away: kit('hoops', '#0D2118', '#1C4530', '#F6D32D', '#F6D32D', '#0D2118', '#F6D32D'),
    shooter: skills(68, 74, 84, 62), keeper: hands(98, 80, 72, 44), tendencies: habits(0.24, 0.14, 0.62, 0.35, 0.05, 0.42, 0.58),
    kickers: [
      man('Jaguarí', 9, 'R', 5, 'braids', H.gold, 'none', 1, 'athletic', 1.01, '#F6D32D', 'captain', 'wristbands'),
      man('Tucunã', 10, 'L', 4, 'long', H.black, 'none', 3, 'lean', 0.96, '#0B7A43', 'headband'),
      man('Araçari', 7, 'R', 6, 'afro', H.black, 'goatee', 6, 'lean', 1, '#FFFFFF'),
      man('Cipriel', 11, 'R', 3, 'fade', H.brown, 'stubble', 0, 'athletic', 0.98, '#F6D32D', 'nosestrip'),
      man('Umbuzé', 5, 'R', 7, 'bald', H.black, 'beard', 5, 'power', 1.04, '#0A1F14'),
    ],
    goalkeeper: man('Paçoque', 1, 'R', 6, 'mohawk', H.black, 'none', 4, 'lean', 0.97, '#F6D32D', 'nosestrip'), gloves: '#F6D32D',
  },
  // Speed, tricks and dyed hair on a rooftop. Brilliant until the lights point at them.
  neon: {
    name: 'Neon Hoshi', short: 'HOS', city: 'Hoshi', ground: 'rooftop', stars: 4,
    motto: { es: 'Nunca se apaga', en: 'Never switched off' },
    colors: { primary: '#FF24AE', secondary: '#1A1333', accent: '#35F0CC' },
    home: kit('bolt', '#FF24AE', '#35F0CC', '#1A1333', '#1A1333', '#FF24AE', '#FFFFFF'),
    away: kit('bolt', '#1A1333', '#FF24AE', '#35F0CC', '#FF24AE', '#1A1333', '#35F0CC'),
    shooter: skills(80, 82, 86, 46), keeper: hands(90, 66, 60, 68), tendencies: habits(0.44, 0.1, 0.46, 0.55, 0.1, 0.55, 0.8),
    kickers: [
      man('Denzuki', 11, 'R', 1, 'spiky', H.pink, 'none', 3, 'lean', 0.97, '#35F0CC', 'captain', 'wristbands'),
      man('Hoshigami', 10, 'L', 2, 'bun', H.black, 'goatee', 7, 'athletic', 1, '#FF24AE', 'headband'),
      man('Kurobane', 9, 'R', 1, 'long', H.mint, 'none', 6, 'lean', 1.01, '#FFFFFF'),
      man('Rinzaki', 7, 'R', 3, 'mohawk', H.violet, 'none', 1, 'lean', 0.96, '#35F0CC', 'nosestrip'),
      man('Tsukiharu', 8, 'R', 2, 'crop', H.black, 'stubble', 0, 'athletic', 0.99, '#FF24AE', 'longsleeves'),
    ],
    goalkeeper: man('Amegiri', 1, 'L', 1, 'quiff', H.mint, 'none', 5, 'athletic', 1.01, '#FF24AE', 'headband'), gloves: '#35F0CC',
  },
  // Blunt force, straight on, and a wall between the posts. Subtlety not included.
  hammer: {
    name: 'Eisen Hammerfeld', short: 'EIS', city: 'Hammerfeld', ground: 'caldera', stars: 4,
    motto: { es: 'Golpe a golpe', en: 'Blow by blow' },
    colors: { primary: '#8D959F', secondary: '#22272D', accent: '#FF7417' },
    home: kit('checker', '#AAB2BC', '#89929D', '#FF7417', '#22272D', '#AAB2BC', '#22272D'),
    away: kit('sash', '#22272D', '#FF7417', '#C9CED4', '#FF7417', '#22272D', '#FFFFFF'),
    shooter: skills(95, 70, 40, 80), keeper: hands(72, 98, 60, 78), tendencies: habits(0.36, 0.28, 0.36, 0.3, 0, 0, 0.5),
    kickers: [
      man('Ambossen', 4, 'R', 1, 'buzz', H.sand, 'beard', 2, 'power', 1.05, '#FF7417', 'captain', 'wristbands'),
      man('Funkenau', 9, 'R', 2, 'mohawk', H.auburn, 'stubble', 5, 'power', 1.03, '#22272D'),
      man('Walzner', 8, 'R', 0, 'crop', H.chestnut, 'moustache', 4, 'power', 1.01, '#FF7417'),
      man('Kohlgrün', 11, 'L', 4, 'fade', H.black, 'beard', 1, 'athletic', 1, '#FFFFFF', 'nosestrip'),
      man('Schlackner', 6, 'R', 1, 'bald', H.brown, 'goatee', 7, 'power', 1.04, '#22272D', 'headband'),
    ],
    goalkeeper: man('Riegelmann', 1, 'R', 2, 'crop', H.grey, 'beard', 0, 'power', 1.05, '#22272D'), gloves: '#FF7417',
  },
  // The tide always goes to the same side, and you still do not stop it.
  marea: {
    name: 'Marea Brava', short: 'MAR', city: 'Bahía Honda', ground: 'harbor', stars: 4,
    motto: { es: 'Siempre vuelve', en: 'It always comes back' },
    colors: { primary: '#101418', secondary: '#12BFB0', accent: '#FFFFFF' },
    home: kit('gradient', '#101418', '#12BFB0', '#FFFFFF', '#101418', '#12BFB0', '#FFFFFF'),
    away: kit('gradient', '#EDFBF8', '#12BFB0', '#101418', '#EDFBF8', '#EDFBF8', '#101418'),
    shooter: skills(90, 64, 82, 74), keeper: hands(74, 86, 80, 42), tendencies: habits(0.64, 0.06, 0.3, 0.48, 0.04, 0.16, 0.76),
    kickers: [
      man('Corsante', 10, 'R', 4, 'long', H.teal, 'goatee', 1, 'athletic', 1.02, '#12BFB0', 'captain', 'headband'),
      man('Rompeola', 9, 'R', 6, 'bald', H.black, 'beard', 5, 'power', 1.04, '#FFFFFF'),
      man('Salinor', 7, 'L', 3, 'curly', H.sand, 'stubble', 3, 'lean', 0.99, '#101418', 'wristbands'),
      man('Mareño', 11, 'R', 5, 'afro', H.espresso, 'none', 6, 'lean', 0.97, '#12BFB0'),
      man('Abisal', 5, 'R', 7, 'fade', H.platinum, 'none', 7, 'power', 1.03, '#FFFFFF', 'nosestrip'),
    ],
    goalkeeper: man('Espigón', 1, 'R', 5, 'braids', H.black, 'beard', 2, 'power', 1.05, '#12BFB0'), gloves: '#FFFFFF',
  },
  // Mind games. Their keeper reads bodies like nobody else; their kicks have little bite.
  vrana: {
    name: 'Vrana Gora', short: 'VRA', city: 'Vranagrad', ground: 'caldera', stars: 4,
    motto: { es: 'Ya sabemos adónde tiras', en: 'We already know where you’ll shoot' },
    colors: { primary: '#5E2A94', secondary: '#0E0D14', accent: '#DCE0EA' },
    home: kit('chevron', '#5E2A94', '#0E0D14', '#DCE0EA', '#0E0D14', '#5E2A94', '#FFFFFF'),
    away: kit('chevron', '#DCE0EA', '#5E2A94', '#0E0D14', '#DCE0EA', '#DCE0EA', '#0E0D14'),
    shooter: skills(52, 80, 72, 86), keeper: hands(62, 60, 99, 82), tendencies: habits(0.4, 0.2, 0.4, 0.28, 0.12, 0.3, 0.52),
    kickers: [
      man('Gavranik', 10, 'L', 1, 'long', H.black, 'stubble', 1, 'lean', 1.02, '#DCE0EA', 'captain', 'longsleeves'),
      man('Mrakov', 9, 'R', 0, 'buzz', H.espresso, 'goatee', 2, 'power', 1.03, '#0E0D14'),
      man('Nokturin', 7, 'R', 2, 'quiff', H.violet, 'none', 6, 'athletic', 1, '#5E2A94', 'nosestrip'),
      man('Perunac', 8, 'R', 1, 'spiky', H.silver, 'beard', 0, 'athletic', 1.01, '#DCE0EA'),
      man('Tamnik', 11, 'R', 3, 'fade', H.black, 'moustache', 7, 'lean', 0.98, '#0E0D14', 'wristbands'),
    ],
    goalkeeper: man('Vidovar', 1, 'L', 0, 'long', H.silver, 'goatee', 4, 'lean', 1.04, '#0E0D14'), gloves: '#DCE0EA',
  },
  // One precise low sting to the left. Everybody knows it; nobody arrives.
  aqrab: {
    name: 'Aqrab Tizoura', short: 'AQR', city: 'Tizoura', ground: 'rooftop', stars: 3,
    motto: { es: 'Un aguijón basta', en: 'One sting is enough' },
    colors: { primary: '#E0B06A', secondary: '#7D1A2D', accent: '#FFF6E3' },
    home: kit('sash', '#7D1A2D', '#E8C48A', '#FFF6E3', '#E8C48A', '#7D1A2D', '#FFFFFF'),
    away: kit('gradient', '#F3DDB3', '#E0B06A', '#7D1A2D', '#7D1A2D', '#F3DDB3', '#7D1A2D'),
    shooter: skills(44, 96, 62, 72), keeper: hands(80, 42, 70, 50), tendencies: habits(0.7, 0.03, 0.27, 0.1, 0.03, 0.26, 0.9),
    kickers: [
      man('Benrimal', 7, 'R', 3, 'fade', H.black, 'beard', 7, 'lean', 0.98, '#7D1A2D', 'captain', 'wristbands'),
      man('Zahoun', 10, 'L', 4, 'curly', H.espresso, 'goatee', 1, 'lean', 0.96, '#FFF6E3'),
      man('Idoukal', 9, 'R', 6, 'crop', H.black, 'none', 6, 'athletic', 1.02, '#E0B06A', 'headband'),
      man('Tizrani', 11, 'R', 3, 'quiff', H.brown, 'stubble', 0, 'athletic', 1, '#7D1A2D'),
      man('Ouzgane', 8, 'R', 5, 'buzz', H.black, 'moustache', 2, 'power', 1.01, '#FFF6E3', 'longsleeves'),
    ],
    goalkeeper: man('Qasbari', 1, 'R', 4, 'curly', H.black, 'moustache', 4, 'lean', 0.99, '#7D1A2D'), gloves: '#FFF6E3',
  },
  // Deep roots, long arms: serene kickers without precision, a giant who does not read but reaches.
  baobab: {
    name: 'Baobab Dounara', short: 'BAO', city: 'Dounara', ground: 'harbor', stars: 3,
    motto: { es: 'Raíz honda, brazo largo', en: 'Deep roots, long arms' },
    colors: { primary: '#F47B12', secondary: '#4B2415', accent: '#FFE9C4' },
    home: kit('stripes', '#F47B12', '#4B2415', '#FFE9C4', '#4B2415', '#F47B12', '#FFFFFF'),
    away: kit('solid', '#FFE9C4', '#F47B12', '#4B2415', '#4B2415', '#FFE9C4', '#4B2415'),
    shooter: skills(74, 54, 58, 92), keeper: hands(58, 97, 40, 62), tendencies: habits(0.4, 0.22, 0.38, 0.58, 0.08, 0.08, 0.46),
    kickers: [
      man('Diambra', 10, 'R', 7, 'afro', H.black, 'goatee', 6, 'athletic', 1.03, '#FFE9C4', 'captain', 'wristbands'),
      man('Kossoum', 9, 'R', 6, 'braids', H.copper, 'none', 5, 'power', 1.05, '#F47B12'),
      man('Sangoré', 7, 'L', 7, 'fade', H.black, 'none', 3, 'lean', 0.99, '#FFFFFF', 'headband'),
      man('Ndalou', 11, 'R', 5, 'crop', H.espresso, 'stubble', 0, 'lean', 1, '#4B2415', 'nosestrip'),
      man('Ouattélé', 5, 'R', 7, 'bald', H.black, 'beard', 4, 'power', 1.04, '#FFE9C4'),
    ],
    goalkeeper: man('Koudouma', 1, 'R', 7, 'buzz', H.black, 'beard', 2, 'power', 1.05, '#FFE9C4'), gloves: '#F47B12',
  },
  // Mountain people: everything goes to the top corners, often above them.
  cime: {
    name: 'Haute-Cime', short: 'CIM', city: 'Val-des-Cimes', ground: 'caldera', stars: 3,
    motto: { es: 'Arriba no hay ruido', en: 'It’s quiet at the top' },
    colors: { primary: '#F8F8F4', secondary: '#C8102E', accent: '#1B1F26' },
    home: kit('pinstripe', '#F8F8F4', '#C8102E', '#C8102E', '#C8102E', '#F8F8F4', '#1B1F26'),
    away: kit('hoops', '#C8102E', '#8E0B22', '#F8F8F4', '#F8F8F4', '#C8102E', '#FFFFFF'),
    shooter: skills(66, 60, 50, 90), keeper: hands(68, 78, 58, 50), tendencies: habits(0.4, 0.05, 0.55, 0.94, 0.02, 0.06, 0.66),
    kickers: [
      man('Crêtois', 9, 'R', 0, 'crop', H.crimson, 'beard', 4, 'athletic', 1.02, '#C8102E', 'captain', 'nosestrip', 'headband'),
      man('Arvelin', 10, 'L', 1, 'curly', H.blonde, 'none', 3, 'lean', 0.98, '#1B1F26', 'longsleeves'),
      man('Valtorin', 7, 'R', 5, 'braids', H.black, 'stubble', 1, 'athletic', 1.01, '#C8102E'),
      man('Glaciel', 11, 'R', 2, 'spiky', H.brown, 'goatee', 7, 'lean', 1, '#F8F8F4', 'wristbands'),
      man('Chamoix', 6, 'R', 1, 'bun', H.chestnut, 'moustache', 5, 'power', 1.03, '#1B1F26'),
    ],
    goalkeeper: man('Névérac', 1, 'R', 1, 'spiky', H.silver, 'beard', 0, 'athletic', 1.03, '#C8102E', 'nosestrip'), gloves: '#C8102E',
  },
  // Fog: hesitation runs, curl and a keeper who feels where you are going. Nobody there likes a loud stadium.
  bruma: {
    name: 'Faro Bruma', short: 'BRU', city: 'Costa Bruma', ground: 'harbor', stars: 3,
    motto: { es: 'Lo que no ves, entra', en: 'What you can’t see goes in' },
    colors: { primary: '#14395A', secondary: '#C7D6DE', accent: '#FF6A2B' },
    home: kit('pinstripe', '#143A5C', '#C7D6DE', '#FF6A2B', '#143A5C', '#C7D6DE', '#FFFFFF'),
    away: kit('hoops', '#C7D6DE', '#A9BCC7', '#FF6A2B', '#FF6A2B', '#C7D6DE', '#143A5C'),
    shooter: skills(54, 76, 82, 48), keeper: hands(48, 64, 90, 58), tendencies: habits(0.46, 0.16, 0.38, 0.22, 0.06, 0.5, 0.42),
    kickers: [
      man('Orballo', 10, 'L', 1, 'curly', H.auburn, 'beard', 6, 'lean', 1, '#FF6A2B', 'captain', 'longsleeves'),
      man('Brétemo', 9, 'R', 2, 'crop', H.black, 'stubble', 2, 'athletic', 1.02, '#C7D6DE'),
      man('Néboa', 11, 'R', 0, 'long', H.copper, 'none', 3, 'lean', 0.97, '#FFFFFF', 'headband'),
      man('Lobeiro', 7, 'R', 5, 'buzz', H.espresso, 'goatee', 4, 'athletic', 1, '#FF6A2B', 'wristbands'),
      man('Costarma', 4, 'R', 2, 'quiff', H.grey, 'moustache', 7, 'power', 1.03, '#14395A'),
    ],
    goalkeeper: man('Vixiador', 1, 'R', 1, 'bald', H.grey, 'beard', 1, 'athletic', 1.02, '#FF6A2B'), gloves: '#FF6A2B',
  },
  // They laugh, they chip you, they laugh again. In goal: pure reflex, zero reading.
  motu: {
    name: 'Motu Coral', short: 'MOT', city: 'Motu Arii', ground: 'rooftop', stars: 3,
    motto: { es: 'Se juega sonriendo', en: 'Play it with a smile' },
    colors: { primary: '#FF7F6B', secondary: '#0C5A66', accent: '#FFF1DC' },
    home: kit('checker', '#FF7F6B', '#FFB09A', '#0C5A66', '#0C5A66', '#FF7F6B', '#0C3E47'),
    away: kit('checker', '#08303A', '#0C4754', '#FF7F6B', '#FF7F6B', '#08303A', '#FFF1DC'),
    shooter: skills(58, 70, 94, 76), keeper: hands(88, 60, 38, 40), tendencies: habits(0.3, 0.24, 0.46, 0.5, 0.28, 0.22, 0.62),
    kickers: [
      man('Moanui', 10, 'R', 4, 'bun', H.espresso, 'beard', 5, 'power', 1.03, '#0C5A66', 'captain', 'headband'),
      man('Fetuao', 9, 'R', 5, 'long', H.black, 'none', 3, 'power', 1.05, '#FFF1DC', 'wristbands'),
      man('Kaimoti', 11, 'L', 3, 'curly', H.sand, 'none', 1, 'lean', 0.96, '#FF7F6B'),
      man('Hinatea', 7, 'R', 5, 'afro', H.brown, 'stubble', 0, 'athletic', 0.99, '#0C5A66'),
      man('Lagonui', 8, 'R', 6, 'mohawk', H.teal, 'goatee', 2, 'athletic', 1.01, '#FFF1DC', 'nosestrip'),
    ],
    goalkeeper: man('Toaura', 1, 'L', 5, 'bun', H.black, 'moustache', 4, 'power', 1.02, '#FF7F6B', 'headband'), gloves: '#0C5A66',
  },
  // The hardest shot of the league. Where it goes is another story.
  trueno: {
    name: 'Trueno Llano', short: 'TRU', city: 'San Trueno', ground: 'rooftop', stars: 3,
    motto: { es: 'Primero el golpe, luego el ruido', en: 'First the strike, then the sound' },
    colors: { primary: '#FFE100', secondary: '#17181B', accent: '#FFFFFF' },
    home: kit('bolt', '#FFE100', '#17181B', '#FFFFFF', '#17181B', '#FFE100', '#17181B'),
    away: kit('bolt', '#2B2E34', '#FFE100', '#FFFFFF', '#FFE100', '#2B2E34', '#FFE100'),
    shooter: skills(99, 50, 56, 48), keeper: hands(86, 72, 44, 68), tendencies: habits(0.46, 0.12, 0.42, 0.66, 0.01, 0.03, 0.93),
    kickers: [
      man('Centellas', 9, 'R', 3, 'buzz', H.gold, 'moustache', 5, 'power', 1.04, '#17181B', 'captain', 'wristbands'),
      man('Relampo', 11, 'L', 5, 'spiky', H.black, 'none', 1, 'athletic', 0.98, '#FFE100', 'nosestrip'),
      man('Cimarro', 10, 'R', 2, 'mohawk', H.black, 'beard', 2, 'power', 1.02, '#FFFFFF'),
      man('Bravanel', 8, 'R', 4, 'bald', H.black, 'moustache', 4, 'power', 1, '#17181B', 'headband'),
      man('Tronador', 5, 'R', 6, 'crop', H.espresso, 'goatee', 7, 'power', 1.05, '#FFE100'),
    ],
    goalkeeper: man('Pararayo', 1, 'R', 3, 'fade', H.black, 'goatee', 0, 'athletic', 1.01, '#17181B', 'wristbands'), gloves: '#FFE100',
  },
  // Veterans with grey in the beard: no legs, all head.
  ulivo: {
    name: 'Castel Ulivo', short: 'ULI', city: 'Castel Ulivo', ground: 'harbor', stars: 3,
    motto: { es: 'El tiempo juega con nosotros', en: 'Time plays for us' },
    colors: { primary: '#6F7F28', secondary: '#F3EBD3', accent: '#C4472B' },
    home: kit('halves', '#F3EBD3', '#6F7F28', '#C4472B', '#6F7F28', '#F3EBD3', '#FFFFFF'),
    away: kit('solid', '#B23A20', '#8F2E1B', '#F3EBD3', '#F3EBD3', '#B23A20', '#FFFFFF'),
    shooter: skills(40, 82, 66, 96), keeper: hands(40, 50, 90, 60), tendencies: habits(0.38, 0.26, 0.36, 0.18, 0.14, 0.2, 0.3),
    kickers: [
      man('Frantoio', 10, 'R', 2, 'quiff', H.silver, 'beard', 0, 'athletic', 1, '#C4472B', 'captain', 'longsleeves'),
      man('Olivestri', 7, 'L', 1, 'bald', H.grey, 'goatee', 4, 'lean', 0.99, '#F3EBD3', 'wristbands'),
      man('Nocellari', 9, 'R', 3, 'long', H.grey, 'moustache', 1, 'athletic', 1.01, '#15181C', 'headband'),
      man('Leccino', 11, 'R', 5, 'crop', H.black, 'stubble', 3, 'lean', 0.97, '#C4472B'),
      man('Taggiasco', 6, 'R', 2, 'curly', H.espresso, 'beard', 5, 'power', 1.02, '#F3EBD3'),
    ],
    goalkeeper: man('Potatore', 1, 'R', 2, 'crop', H.silver, 'moustache', 7, 'power', 1.02, '#15181C', 'longsleeves'), gloves: '#F3EBD3',
  },
};
