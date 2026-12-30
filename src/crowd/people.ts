/** Casting: who sits where, how detailed they are drawn, what they look like and which club they follow. */
import type { SeatLayout } from '../engine/viewContracts';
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
  /** Light that reaches the seat, scarf (1) and side of a friend (2 left, 4 right), wears club colours, seed shared with the friend. */
  extra: Uint8Array;
}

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

function pick<T>(list: readonly T[], r: number): T { return list[Math.min(list.length - 1, Math.floor(r * list.length))]!; }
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
  return { count, seat: new Float32Array(count * 4), traits: u(), top: u(), skin: u(), hair: u(), extra: u() };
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

/** People looked after between two pauses. */
const HANDFUL = 256;

/**
 * Fill the seats. The nearest places to the goal get meshes and all the others sprites, so the whole ground is always full.
 * Every `yield` is a place where the page may breathe.
 */
export function* seatPeople(seats: SeatLayout, budget: CastBudget): Generator<void, Public> {
  const rnd = random(1111 + seats.count);
  const taken: { seat: number; reach: number }[] = [];
  const bond = new Uint8Array(seats.count), couple = new Uint8Array(seats.count);
  let last = -1;
  for (let i = 0; i < seats.count; i++) {
    if (i % (HANDFUL * 8) === 0) yield;
    const [x, y, z] = [seats.data[i * 4]!, seats.data[i * 4 + 1]!, seats.data[i * 4 + 2]!];
    if (seats.sector[i] === SECTOR.closed || rnd() > (isHomeEnd(z) ? 0.985 : 0.94)) continue;
    taken.push({ seat: i, reach: Math.hypot(x - FOCUS.x, y - FOCUS.y, z - FOCUS.z) });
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
  taken.sort((a, b) => a.reach - b.reach);
  const near = Math.min(budget.near, taken.length), mid = Math.min(budget.mid, taken.length - near);
  const out = { near: allocate(near), mid: allocate(mid), far: allocate(taken.length - near - mid) };
  for (let i = 0; i < taken.length; i++) {
    if (i % HANDFUL === 0) yield;
    const { seat } = taken[i]!;
    const [cast, at] = i < near ? [out.near, i] : i < near + mid ? [out.mid, i - near] : [out.far, i - near - mid];
    dress(cast, at, seats, seat, rnd, bond[seat]!, couple[seat]!);
  }
  return out;
}

/** `seatPeople` in one go. */
export function castPeople(seats: SeatLayout, budget: CastBudget): Public {
  const work = seatPeople(seats, budget);
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}

function dress(c: Cast, i: number, seats: SeatLayout, s: number, rnd: () => number, bond: number, couple: number): void {
  const [x, y, z, yaw] = [seats.data[s * 4]!, seats.data[s * 4 + 1]!, seats.data[s * 4 + 2]!, seats.data[s * 4 + 3]!];
  const sector = seats.sector[s]!;
  const side = sector === SECTOR.home ? 0 : sector === SECTOR.away ? 2 : 1;
  const ultra = isHomeEnd(z);
  const cos = Math.cos(yaw), sin = Math.sin(yaw), dx = bond === 0 ? (rnd() - 0.5) * 0.16 : bond === 2 ? 0.05 : -0.05, dz = (rnd() - 0.5) * 0.1;
  const o = i * 4;
  c.seat.set([x + dx * cos + dz * sin, y, z - dx * sin + dz * cos, yaw + (rnd() - 0.5) * 0.24], o);
  const long = rnd() < 0.42;
  const child = !ultra && rnd() < 0.06;
  c.traits[o] = rnd() * 255;
  c.traits[o + 1] = 255 * (child ? rnd() * 0.12 : 0.36 + 0.64 * rnd() - (long ? 0.12 : 0));
  c.traits[o + 2] = 255 * rnd();
  c.traits[o + 3] = 255 * (ultra ? (rnd() < 0.12 ? 0.6 : 0.76 + 0.24 * rnd()) : (side === 2 ? 0.35 : 0.1) + 0.6 * rnd());

  const patch = gathering(x + z + side * 40, y + yaw * 9);
  const fan = rnd() < (ultra ? 0.66 + 0.2 * patch : side === 1 ? 0.12 + 0.7 * patch : 0.7 + 0.25 * patch);
  const scarf = fan && rnd() < (ultra ? 0.5 : 0.35);
  // A barred scarf over a barred shirt reads as noise.
  const cloth = fan ? CLOTHES_FAN[weighted(scarf ? CLOTHES_SCARF_WEIGHT : CLOTHES_FAN_WEIGHT, rnd())]! : rnd() < 0.55 ? CLOTH.zip : CLOTH.plain;
  encode(rnd() < 0.62 ? pick(DARKS, rnd()) : pick(ACCENTS, rnd()), 0.75 + 0.5 * rnd(), c.top, o);
  c.top[o + 3] = cloth;
  // Floodlit pale skin would be the brightest thing in the stand.
  const tone = rnd() ** 1.25;
  encode(pick(SKINS, tone), (0.62 + 0.38 * tone) * (0.85 + 0.3 * rnd()), c.skin, o);
  c.skin[o + 3] = side;
  const hat = rnd() < (fan ? 0.36 : 0.16);
  const style = hat ? HATS.from + Math.floor(rnd() * (HATS.to - HATS.from + 1)) : long && rnd() < 0.8 ? (rnd() < 0.55 ? 2 : 9) : weighted(HAIR_WEIGHT, rnd());
  encode(pick(HAIRS, rnd() ** 1.75), 0.8 + 0.5 * rnd(), c.hair, o);
  c.hair[o + 3] = Math.min(HAIR_STYLES.length - 1, style);
  const depth = Math.max(Math.abs(x) - RING.side, RING.home - z, z - RING.away, 0);
  c.extra[o] = 255 * Math.min(1, Math.max(0.5, 1 - depth * 0.03) * (0.86 + 0.14 * rnd()) * (ultra ? 1 : 0.72 + 0.28 * patch));
  c.extra[o + 1] = bond + (scarf ? 1 : 0);
  c.extra[o + 2] = fan ? 255 : 0;
  c.extra[o + 3] = bond === 0 ? 255 * rnd() : couple;
}
