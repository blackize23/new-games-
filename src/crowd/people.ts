/** Casting: who sits where, how detailed they are drawn, what they look like and which club they follow. */
import type { SeatLayout } from '../engine/viewContracts';
import { BUILDS, type PhysiqueName } from './body';
import { random } from './random';
import { HAIR_STYLES, HATS } from './rig';

/** Per-person data of one level of detail, ready for instanced attributes. */
export interface Cast {
  count: number;
  /** x, y, z, yaw. */
  seat: Float32Array;
  /** Seed, height, width, passion. */
  traits: Uint8Array;
  /** Own clothes (square-root encoded) and `CLOTH` code. */
  top: Uint8Array;
  /** Skin and side: 0 home, 1 neutral, 2 away. */
  skin: Uint8Array;
  /** Hair colour and index of `HAIR_STYLES`. */
  hair: Uint8Array;
  /** Light that reaches the seat, scarf (1), side of a friend (2 left, 4 right) and every other row (8), `MARK`s in steps of 85, seed shared with the friend. */
  extra: Uint8Array;
  /** Index of `BUILDS`. */
  build: Uint8Array;
}

/** Third byte of `Cast.extra`, in steps of 85: has the barrier of the stand in front, wears club colours. */
export const MARK = { front: 1, fan: 2, step: 85 } as const;

/** How a top is painted. Codes from 2 on use the colours of the club. */
export const CLOTH = { plain: 0, zip: 1, kit: 2, stripes: 3, away: 4, hoops: 5, sash: 6, puffer: 7 } as const;

/** People per level of detail. */
export interface CastBudget { near: number; mid: number }

/** Centre of attention of most cameras: the terrace over the crossbar. The closer to it, the more detail. */
const FOCUS = { x: 0, y: 4, z: 2 } as const;
/** Edge of the stands around the pitch, m. */
const RING = { side: 39, home: -9, away: 114 } as const;
/** The end behind the goal. */
export const isHomeEnd = (z: number): boolean => z < RING.home + 0.2;

const SKINS = ['#f3cdb0', '#eab98f', '#dba27a', '#c68a5c', '#a86c42', '#8f5937', '#784a2e', '#5f3a26'] as const;
const HAIRS = ['#15110f', '#1f1712', '#33231a', '#4e321f', '#6e4426', '#a06a35', '#c79a5b', '#8d3b1c', '#77746f', '#a9a59d'] as const;
const DARKS = ['#1b2029', '#232a38', '#2c2a2e', '#33291f', '#1f2f2a', '#3a2228', '#2a3348', '#3b3f46'] as const;
const ACCENTS = ['#c98f2b', '#4f6f96', '#d9cdb6', '#2f7f78', '#8b939c', '#7f2d3d', '#d9d9d6', '#a7552d', '#5d7a45', '#a34e79'] as const;

const encode = (hex: string, gain: number, out: Uint8Array, at: number): void => {
  const v = parseInt(hex.slice(1), 16);
  // Square root of the linear value: keeps the dark tones in 8 bits.
  for (let i = 0; i < 3; i++) out[at + i] = Math.min(255, Math.round(255 * Math.sqrt(Math.min(1, ((((v >> (16 - 8 * i)) & 255) / 255) ** 2.2) * gain))));
};

/** Index from a list of weights. */
function weighted(weights: readonly number[], r: number): number {
  let x = r * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) { x -= weights[i]!; if (x < 0) return i; }
  return weights.length - 1;
}

const CLOTHES_FAN = [CLOTH.kit, CLOTH.stripes, CLOTH.away, CLOTH.hoops, CLOTH.sash, CLOTH.puffer] as const;
const CLOTHES_FAN_WEIGHT = [30, 22, 16, 11, 10, 11] as const;
const CLOTHES_SCARF_WEIGHT = [50, 0, 28, 0, 0, 22] as const;
/** Order of `HAIR_STYLES`: bare heads, then hats. */
const HAIR_WEIGHT = [8, 30, 6, 6, 0, 0, 0, 16, 16, 5] as const;

/** Chance that a person came with whoever sits next to them. */
const COUPLES = 0.42;
/** Step back from the barrier: knees and boots stay behind the banners that hang from it, m. */
const BARRIER = 0.09;
/** Size of the groups of friends that dress alike, m. */
const CLIQUE = 5;

/** Smooth 0..1 noise over the stands: supporters gather in patches, which is what the eye sees from far away. */
function gathering(along: number, up: number): number {
  const corner = (i: number, j: number): number => { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); };
  const x = along / CLIQUE, y = (up / CLIQUE) * 2, i = Math.floor(x), j = Math.floor(y);
  const fx = (x - i) ** 2 * (3 - 2 * (x - i)), fy = (y - j) ** 2 * (3 - 2 * (y - j));
  const low = corner(i, j) * (1 - fx) + corner(i + 1, j) * fx, high = corner(i, j + 1) * (1 - fx) + corner(i + 1, j + 1) * fx;
  return low * (1 - fy) + high * fy;
}

function allocate(count: number): Cast {
  const u = (): Uint8Array => new Uint8Array(count * 4);
  return { count, seat: new Float32Array(count * 4), traits: u(), top: u(), skin: u(), hair: u(), extra: u(), build: new Uint8Array(count) };
}

/** Everybody of one build, in the same order. */
export function byBuild(c: Cast, name: PhysiqueName): Cast {
  const who = Array.from(c.build.keys()).filter((i) => c.build[i] === BUILDS.indexOf(name)), out = allocate(who.length);
  who.forEach((from, to) => {
    for (const key of ['seat', 'traits', 'top', 'skin', 'hair', 'extra'] as const) out[key].set(c[key].subarray(from * 4, from * 4 + 4), to * 4);
    out.build[to] = c.build[from]!;
  });
  return out;
}

/** People looked after between two pauses. */
const HANDFUL = 256;

/** What makes two people look the same. */
interface Look { outfit: number; hair: number; tint: number; skin: number }
/** What still looks different two seats away: shades of brown and of skin, and the outline of the hair. Fair, red and grey heads are seen from further than dark ones. */
const SAME_HAIR = [0, 0, 0, 1, 2, 2, 3, 4, 5, 5], SAME_OUTLINE = [0, 1, 2, 3, 4, 5, 6, 1, 3, 2];
const lookOf = (fan: boolean, cloth: number, colour: number, style: number, hair: number, tone: number): Look => {
  const hat = style >= HATS.from && style <= HATS.to;
  return { outfit: fan ? cloth : 100 + colour, hair: hat ? style : SAME_OUTLINE[style]! * 100 + SAME_HAIR[hair]!, tint: hat ? 0 : SAME_HAIR[hair]!, skin: tone >> 1 };
};
/** Side of a cell of `Neighbours` and distance up to which two people are seen side by side, m. */
const CELL = 1.2;
/** Attempts to dress somebody unlike everybody around them. */
const FITTINGS = 6;

/** Points of the stands by neighbourhood. */
class Places {
  private readonly first = new Int32Array(1 << 14).fill(-1);
  private readonly next: Int32Array;
  private readonly at: Float32Array;
  private size = 0;

  constructor(room: number) { this.next = new Int32Array(room); this.at = new Float32Array(room * 3); }

  /** Remember a point; they are numbered from 0. */
  add(x: number, y: number, z: number): void {
    const i = this.size++, k = this.cell(Math.floor(x / CELL), Math.floor(z / CELL));
    this.at.set([x, y, z], i * 3);
    this.next[i] = this.first[k]!;
    this.first[k] = i;
  }

  /** Visit the points closer than a cell: number and offset on the ground. */
  around(x: number, y: number, z: number, visit: (i: number, dx: number, dz: number) => void): void {
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL), { at } = this;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (let k = this.first[this.cell(i, j)]!; k >= 0; k = this.next[k]!) {
      const dx = at[k * 3]! - x, dz = at[k * 3 + 2]! - z;
      if (Math.hypot(dx, at[k * 3 + 1]! - y, dz) < CELL) visit(k, dx, dz);
    }
  }

  private cell(i: number, j: number): number { return ((i * 73856093) ^ (j * 19349663)) & (this.first.length - 1); }
}

/** Who already sits around a place: repetition is what gives a crowd away. */
class Neighbours {
  private readonly places: Places;
  private readonly looks: Look[] = [];
  private readonly beside: Look[] = [];

  constructor(room: number) { this.places = new Places(room); }

  /** Go to a place: `likeness` compares with whoever sits around it. */
  visit(x: number, y: number, z: number): void {
    this.beside.length = 0;
    this.places.around(x, y, z, (i) => { this.beside.push(this.looks[i]!); });
  }

  /** How much `look` repeats somebody of this place: 0 nothing, 2 and more the same person twice. */
  likeness(look: Look): number {
    let worst = 0;
    for (const o of this.beside) worst = Math.max(worst, (o.outfit === look.outfit ? 1.3 : 0) + (o.hair === look.hair ? 1 : 0) + (o.tint > 0 && o.tint === look.tint ? 0.75 : 0) + (o.skin === look.skin ? 0.6 : 0));
    return worst;
  }

  add(x: number, y: number, z: number, look: Look): void { this.places.add(x, y, z); this.looks.push(look); }
}

/** Every other row of a stand, so the shader can tell one line of heads from the next. */
function evenRows({ data, count }: SeatLayout): Uint8Array {
  const heights = new Map<number, Set<number>>();
  const stand = (i: number): number => Math.round(data[i * 4 + 3]! * 20), level = (i: number): number => Math.round(data[i * 4 + 1]! * 50);
  for (let i = 0; i < count; i++) {
    let rows = heights.get(stand(i));
    if (!rows) heights.set(stand(i), rows = new Set());
    rows.add(level(i));
  }
  const order = new Map([...heights].map(([k, rows]) => [k, new Map([...rows].sort((a, b) => a - b).map((y, n) => [y, n]))]));
  return Uint8Array.from({ length: count }, (_, i) => order.get(stand(i))!.get(level(i))! & 1);
}

/** Marks the places of the first row of every stand: there is no seat ahead of them. */
function* frontRow({ data, count }: SeatLayout): Generator<void, Uint8Array> {
  const places = new Places(count), out = new Uint8Array(count).fill(1);
  for (let i = 0; i < count; i++) places.add(data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!);
  for (let i = 0; i < count; i++) {
    if (i % (HANDFUL * 8) === 0) yield;
    const sin = Math.sin(data[i * 4 + 3]!), cos = Math.cos(data[i * 4 + 3]!);
    places.around(data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!, (_, dx, dz) => { if (dx * sin + dz * cos > 0.4) out[i] = 0; });
  }
  return out;
}

/** Share of the ground for the visitors and width of the empty strip that keeps them apart, m. */
const VISITORS = { share: 0.065, gap: 1.6 } as const;
/** Codes of `SeatLayout.sector` in the hands of the crowd: the stadium knows the first three, nobody sits in `closed`. */
export const SECTOR = { home: 0, away: 1, neutral: 2, closed: 3 } as const;

/**
 * The same seats with a real away end: a full-height block in the far corner behind an empty strip; what else the stadium
 * offers to visitors is for everyone. Grounds without a stand at the far end put them at the end of a long side.
 */
export function allot(seats: SeatLayout): SeatLayout {
  const sector = Uint8Array.from(seats.sector), { data } = seats;
  const guests: number[] = [];
  let lean = 0;
  for (let i = 0; i < seats.count; i++) if (sector[i] === SECTOR.away) { sector[i] = SECTOR.neutral; guests.push(i); lean += data[i * 4]!; }
  const side = lean < 0 ? -1 : 1, end = guests.filter((i) => data[i * 4 + 2]! > RING.away);
  const stand = end.length > 0 ? end : guests.filter((i) => side * data[i * 4]! > 0);
  /** Distance towards the corner. */
  const along = (i: number): number => end.length > 0 ? side * data[i * 4]! : data[i * 4 + 2]!;
  stand.sort((a, b) => along(b) - along(a));
  const block = Math.min(stand.length, Math.round(seats.count * VISITORS.share));
  const edge = block < stand.length ? along(stand[block]!) : -Infinity;
  stand.forEach((s, i) => { if (i < block) sector[s] = SECTOR.away; else if (along(s) > edge - VISITORS.gap) sector[s] = SECTOR.closed; });
  return { data, sector, count: seats.count };
}

/** The public of a ground, by level of detail. */
export interface Public { near: Cast; mid: Cast; far: Cast }

/**
 * Fill the seats, nearest to the goal first. Every `yield` is a place where the page may breathe. The same people sit there
 * whatever the graphics tier: `cut` decides how they are drawn.
 */
export function* seatPeople(seats: SeatLayout): Generator<void, Cast> {
  const rnd = random(1111 + seats.count);
  const taken: { seat: number; reach: number; place: number }[] = [];
  const bond = new Uint8Array(seats.count), couple = new Uint8Array(seats.count);
  let last = -1;
  for (let i = 0; i < seats.count; i++) {
    if (i % (HANDFUL * 8) === 0) yield;
    const [x, y, z] = [seats.data[i * 4]!, seats.data[i * 4 + 1]!, seats.data[i * 4 + 2]!];
    if (seats.sector[i] === SECTOR.closed || rnd() > (isHomeEnd(z) ? 0.985 : 0.94)) continue;
    taken.push({ seat: i, reach: Math.hypot(x - FOCUS.x, y - FOCUS.y, z - FOCUS.z), place: 0 });
    // People come in pairs: they stand close, act together and hold each other when it matters.
    if (last === i - 1 && bond[last] === 0 && rnd() < COUPLES) {
      const dx = x - seats.data[last * 4]!, dz = z - seats.data[last * 4 + 2]!, yaw = seats.data[i * 4 + 3]!;
      if (Math.abs(y - seats.data[last * 4 + 1]!) < 0.05 && Math.hypot(dx, dz) < 0.8) {
        const left = dx * Math.cos(yaw) - dz * Math.sin(yaw) > 0;
        bond[last] = left ? 2 : 4; bond[i] = left ? 4 : 2;
        couple[last] = couple[i] = rnd() * 255;
      }
    }
    last = i;
  }
  // Nearest first: detail goes where the cameras look and hidden pixels are rejected early.
  [...taken].sort((a, b) => a.reach - b.reach).forEach((t, i) => { t.place = i; });
  yield;
  const front = yield* frontRow(seats);
  yield;
  const even = evenRows(seats);
  yield;
  const out = allocate(taken.length);
  // Dressed seat by seat, so everybody can be told apart from whoever already sits next to them.
  const around = new Neighbours(taken.length);
  for (let n = 0; n < taken.length; n++) {
    if (n % HANDFUL === 0) yield;
    const { seat, place } = taken[n]!;
    dress(out, place, seats, seat, rnd, bond[seat]!, couple[seat]!, front[seat] === 1, even[seat] === 1, around);
  }
  return out;
}

/** The levels of detail of a public, as views of it: the nearest places get meshes and all the others sprites, so the ground is always full. */
export function cut(all: Cast, budget: CastBudget): Public {
  const near = Math.min(budget.near, all.count), mid = Math.min(budget.mid, all.count - near);
  const part = (from: number, count: number): Cast => {
    const view = <T extends Uint8Array | Float32Array>(a: T): T => a.subarray(from * 4, (from + count) * 4) as T;
    return { count, seat: view(all.seat), traits: view(all.traits), top: view(all.top), skin: view(all.skin), hair: view(all.hair), extra: view(all.extra), build: all.build.subarray(from, from + count) };
  };
  return { near: part(0, near), mid: part(near, mid), far: part(near + mid, all.count - near - mid) };
}

/** Seat and cut in one go. */
export function castPeople(seats: SeatLayout, budget: CastBudget): Public {
  const work = seatPeople(seats);
  let step = work.next();
  while (!step.done) step = work.next();
  return cut(step.value, budget);
}

function dress(c: Cast, i: number, seats: SeatLayout, s: number, rnd: () => number, bond: number, couple: number, front: boolean, even: boolean, around: Neighbours): void {
  const [x, y, z, yaw] = [seats.data[s * 4]!, seats.data[s * 4 + 1]!, seats.data[s * 4 + 2]!, seats.data[s * 4 + 3]!];
  const sector = seats.sector[s]!;
  const side = sector === SECTOR.home ? 0 : sector === SECTOR.away ? 2 : 1;
  const ultra = isHomeEnd(z);
  // Behind the goals people stand; along the sides many sit.
  const upright = ultra || z > RING.away;
  const cos = Math.cos(yaw), sin = Math.sin(yaw), dx = bond === 0 ? (rnd() - 0.5) * 0.16 : bond === 2 ? 0.05 : -0.05, dz = (rnd() - 0.5) * 0.1 - (front ? BARRIER : 0);
  const o = i * 4;
  c.seat.set([x + dx * cos + dz * sin, y, z - dx * sin + dz * cos, yaw + (rnd() - 0.5) * 0.24], o);
  const child = !ultra && rnd() < 0.06;
  const patch = gathering(x + z + side * 40, y + yaw * 9);
  const fan = rnd() < (ultra ? 0.66 + 0.2 * patch : side === 1 ? 0.12 + 0.7 * patch : 0.7 + 0.25 * patch);
  const scarf = fan && rnd() < (ultra ? 0.5 : 0.35);

  around.visit(x, y, z);
  let best = Infinity, long = false, cloth = 0, colour = 0, style = 0, tone = 0, hair = 0;
  for (let n = 0; n < FITTINGS && best > 0.7; n++) {
    const long2 = rnd() < 0.42;
    // A barred scarf over a barred shirt reads as noise.
    const cloth2 = fan ? CLOTHES_FAN[weighted(scarf ? CLOTHES_SCARF_WEIGHT : CLOTHES_FAN_WEIGHT, rnd())]! : rnd() < 0.55 ? CLOTH.zip : CLOTH.plain;
    const colour2 = rnd() < (ultra ? 0.86 : 0.62) ? Math.floor(rnd() * DARKS.length) : DARKS.length + Math.floor(rnd() * ACCENTS.length);
    const hat = rnd() < (fan ? 0.36 : 0.16);
    const style2 = hat ? HATS.from + Math.floor(rnd() * (HATS.to - HATS.from + 1)) : long2 && rnd() < 0.8 ? (rnd() < 0.55 ? 2 : 9) : weighted(HAIR_WEIGHT, rnd());
    const tone2 = Math.floor(rnd() ** 1.25 * SKINS.length), hair2 = Math.floor(rnd() ** 1.75 * HAIRS.length);
    const like = around.likeness(lookOf(fan, cloth2, colour2, style2, hair2, tone2));
    if (like < best) { best = like; long = long2; cloth = cloth2; colour = colour2; style = style2; tone = tone2; hair = hair2; }
  }
  around.add(x, y, z, lookOf(fan, cloth, colour, style, hair, tone));

  // Big frames in big jackets, slim ones with a waist, and everybody else.
  const width = rnd(), name: PhysiqueName = child || (long && rnd() < 0.75) || width < 0.12 ? 'reed' : width > 0.62 || cloth === CLOTH.puffer ? 'bear' : 'lad';
  c.build[i] = BUILDS.indexOf(name);
  c.traits[o] = rnd() * 255;
  c.traits[o + 1] = 255 * (child ? rnd() * 0.12 : 0.36 + 0.64 * rnd() - (long ? 0.12 : 0));
  // The build of a mesh already carries most of the width.
  c.traits[o + 2] = 255 * (name === 'bear' ? 0.25 + width * 0.5 : width);
  c.traits[o + 3] = 255 * (upright ? (rnd() < 0.12 ? 0.6 : 0.76 + 0.24 * rnd()) : (side === 2 ? 0.35 : 0.1) + 0.6 * rnd());
  encode(colour < DARKS.length ? DARKS[colour]! : ACCENTS[colour - DARKS.length]!, 0.75 + 0.5 * rnd(), c.top, o);
  c.top[o + 3] = cloth;
  // Floodlit pale skin would be the brightest thing in the stand.
  encode(SKINS[tone]!, (0.62 + (0.38 * tone) / SKINS.length) * (0.85 + 0.3 * rnd()), c.skin, o);
  c.skin[o + 3] = side;
  encode(HAIRS[hair]!, 0.8 + 0.5 * rnd(), c.hair, o);
  c.hair[o + 3] = Math.min(HAIR_STYLES.length - 1, style);
  const depth = Math.max(Math.abs(x) - RING.side, RING.home - z, z - RING.away, 0);
  c.extra[o] = 255 * Math.min(1, Math.max(0.5, 1 - depth * 0.03) * (0.86 + 0.14 * rnd()) * (ultra ? 1 : 0.72 + 0.28 * patch));
  c.extra[o + 1] = bond + (scarf ? 1 : 0) + (even ? 8 : 0);
  c.extra[o + 2] = MARK.step * ((front ? MARK.front : 0) + (fan ? MARK.fan : 0));
  c.extra[o + 3] = bond === 0 ? 255 * rnd() : couple;
}
