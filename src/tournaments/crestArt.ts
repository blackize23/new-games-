/**
 * Drawings of the sixteen crests. Shared grammar: one silhouette per club that nobody else has, an ink keyline inside a
 * bright rim, flat planes with one shadow facet cut at the 18° of the logo, and never a letter.
 */
import type { TeamDef } from '../core/contracts';
import type { ClubId } from './clubs';
import { mix, toLab } from './color';
import { above, below, disc, east, flip, inside, LEAN, lean, place, poly, radial, ribbon, right, slash, sym, turn } from './vector';

/** One painted path. */
export interface Layer {
  d: string;
  color: string;
  /** Stroke width; without it the path is filled. */
  width?: number;
  /** Left out at small sizes, where it would only be noise. */
  fine?: boolean;
}
/** A crest: silhouette pieces (their union gets rim and keyline) and the painted layers on top. */
export interface CrestArt { outline: string[]; rim: string; layers: Layer[] }

/** Near-black shared by every crest. */
export const INK = '#0B0E12';
const WHITE = '#FFFFFF';
/** Shadow of a flat colour: warm hues fall towards ember, greens towards forest, the rest towards night. Never grey. */
const dark = (c: string, k = 0.3): string => {
  const [, r, y] = toLab(c);
  return mix(c, r < -0.03 && y > 0.02 ? '#06241A' : y > 0.03 || r > 0.12 ? '#5C1204' : r > 0.04 ? '#160A33' : '#04142E', k);
};
const light = (c: string, k = 0.35): string => mix(c, WHITE, k);

const fill = (d: string, color: string): Layer => ({ d, color });
const fine = (d: string, color: string): Layer => ({ d, color, fine: true });
const line = (d: string, color: string, width: number): Layer => ({ d, color, width });
const hair = (d: string, color: string, width: number): Layer => ({ d, color, width, fine: true });
/** A plane with its shadow side. */
const facet = (d: string, lit: string, shadow: string, x = 128): Layer[] => [fill(d, lit), fill(right(d, x), shadow)];

type Draw = (p: string, s: string, a: string) => CrestArt;

/** Volcano in eruption: the mountain is the shield. */
const caldera: Draw = (p, s, a) => {
  const cone = sym(80, 98, 66, 130, 46, 168, 10, 212, 16, 228, 128, 250);
  const flame = 'M86 104L66 78L74 36L98 62L104 32L138 2L143 36L154 50L190 24L186 66L170 104Z';
  const inner = 'M104 104L92 82L98 66L114 78L120 50L135 34L139 62L150 74L168 56L156 104Z';
  const stream = 'M96 96L160 96L152 120L170 144L148 168L162 198L128 236L108 204L118 172L92 146L108 120Z';
  const core = 'M116 96L144 96L136 122L149 145L132 168L143 196L127 216L122 194L127 170L111 146L126 121Z';
  return {
    outline: [cone, flame], rim: a,
    layers: [
      ...facet(flame, p, dark(p, 0.28), 140), fill(inner, a), fine(right(inner, 134), mix(a, p, 0.4)),
      ...facet(cone, light(s, 0.17), s, 118),
      fill('M66 130L79 101L90 122L74 148L80 176L52 214L56 180L45 172Z', p), fill(flip('M66 130L79 101L90 122L74 148L80 176L52 214L56 180L45 172Z'), dark(p, 0.28)),
      ...facet(stream, p, dark(p, 0.28), 128), fill(core, a),
      fill('M74 94L182 94L179 102L77 102Z', INK),
    ],
  };
};

/** A kite on a taut line, tail in the wind. */
const kites: Draw = (p, s, a) => {
  const at = (d: string): string => turn(d, LEAN, 128, 104);
  const body = at(poly(128, 0, 208, 80, 128, 212, 48, 80));
  const tail = 'M104 182C92 236 122 256 154 235C176 220 196 217 218 228L226 212C198 198 172 200 146 219C126 232 108 218 114 184Z';
  const bow = (x: number, y: number, r: number): string => turn(poly(x - 24, y - 17, x, y - 6, x + 24, y - 17, x + 24, y + 17, x, y + 6, x - 24, y + 17), r, x, y);
  const bows = [bow(148, 226, -30), bow(212, 212, 28)];
  return {
    outline: [body, tail, ...bows], rim: s,
    layers: [
      fill(tail, a), line(bows[0]!, INK, 10), line(bows[1]!, INK, 10), fill(bows[0]!, light(p, 0.2)), fill(bows[1]!, a), line(body, INK, 14),
      fill(at(poly(128, 0, 128, 80, 48, 80)), light(p, 0.26)), fill(at(poly(128, 0, 208, 80, 128, 80)), s),
      fill(at(poly(48, 80, 128, 80, 128, 212)), s), fill(at(poly(128, 80, 208, 80, 128, 212)), p),
      fill(at(poly(66, 110, 128, 126, 128, 164, 88, 146)), a), fill(at(poly(128, 126, 190, 110, 168, 146, 128, 164)), dark(a, 0.2)),
      fine(at(poly(128, 0, 146, 18, 128, 80)), '#D9E4F5'), fine(at(poly(128, 212, 116, 192, 128, 164)), '#D9E4F5'),
      { ...line(at(poly(128, 0, 128, 212, 128, 211)), INK, 5) }, line(at(poly(48, 80, 208, 80, 207, 80)), INK, 5),
    ],
  };
};

/** Iceberg: the small part anybody sees and the one that matters. */
const isfjell: Draw = (p, s, a) => {
  const hex = radial(128, 128, 6, [112]);
  const peak = 'M66 112L92 72L108 84L140 34L162 74L174 68L196 112Z';
  const mass = 'M54 124L202 124L190 160L166 176L142 226L116 192L92 184L68 158Z';
  const deep = mix(s, p, 0.22);
  return {
    outline: [hex], rim: p,
    layers: [
      fill(hex, s), fill(below(hex, 118), deep),
      fine(slash(above(hex, 104), 20, 32), mix(s, p, 0.45)), fine(slash(above(hex, 104), 42, 60), mix(s, p, 0.3)),
      fill(peak, a), fill('M140 34L162 74L174 68L196 112L150 112L130 88Z', p), fine('M92 72L108 84L112 112L88 112Z', light(p, 0.45)),
      fill(mass, p), fill('M54 124L112 124L104 156L116 192L92 184L68 158Z', light(p, 0.5)),
      fill('M152 124L202 124L190 160L166 176L142 226L146 170Z', mix(p, s, 0.4)), fine('M112 124L152 124L146 170L128 146L104 156Z', light(p, 0.2)),
      fill(inside(poly(0, 113, 256, 113, 256, 123, 0, 123), hex), s), fill(inside(poly(0, 115, 256, 115, 256, 121, 0, 121), hex), a),
    ],
  };
};

/** Two-faced sun: half theatre, half gold. */
const aurea: Draw = (p, s, a) => {
  const rays = radial(128, 128, 32, [118, 84, 104, 84]);
  const face = disc(128, 128, 78);
  const shade = dark(p, 0.24);
  const L = (d: string, c: string): Layer[] => [fill(d, c), fill(flip(d), p)];
  return {
    outline: [rays], rim: a,
    layers: [
      ...facet(rays, p, shade), fill(disc(128, 128, 85), INK), fill(face, p), fill(east(face), s),
      ...L('M72 112C82 88 106 86 122 104L118 114C104 100 88 102 80 116Z', s),
      ...L('M80 128C90 114 106 114 116 128C106 138 90 138 80 128Z', s),
      fill('M128 98L128 158L106 154L118 132Z', s), fill('M128 98L128 158L150 154L138 132Z', p),
      fill(above(east('M88 162C106 176 150 176 168 162C160 194 96 194 88 162Z', 128), 999), p), fill('M88 162C102 173 116 175 128 175L128 190C108 190 92 182 88 162Z', s),
      fill('M128 60L128 92L116 76Z', s), fill('M128 60L128 92L140 76Z', p), fine('M98 70L106 78L98 86L90 78Z', s), fine('M158 70L150 78L158 86L166 78Z', p),
    ],
  };
};

/** Jaguar parting the leaves. */
const selva: Draw = (p, s, a) => {
  const leaf1 = 'M96 236C44 238 14 206 10 150C52 158 88 186 96 236Z';
  const leaf2 = 'M64 188C22 164 10 116 24 70C56 92 76 136 64 188Z';
  const head = sym(128, 50, 108, 46, 98, 28, 76, 18, 56, 26, 48, 60, 44, 96, 44, 138, 62, 176, 82, 194, 100, 226, 128, 238);
  const gold = dark(s, 0.22);
  const both = (d: string, c: string): Layer[] => [fill(d, c), fill(flip(d), c)];
  const spot = (...n: number[]): Layer[] => [fine(poly(...n), a), fine(flip(poly(...n)), a)];
  return {
    outline: [leaf1, leaf2, flip(leaf1), flip(leaf2), head], rim: WHITE,
    layers: [
      fill(leaf1, dark(p, 0.18)), fill(flip(leaf1), dark(p, 0.35)), fill(leaf2, light(p, 0.18)), fill(flip(leaf2), p),
      ...[leaf1, leaf2, flip(leaf1), flip(leaf2)].map((d) => line(d, a, 4)),
      line(head, a, 12), ...facet(head, s, gold, 140),
      ...both('M90 40L74 32L64 38L60 62L78 58Z', a),
      ...both('M58 104L108 126L104 146L78 142Z', a), ...both('M72 118L98 129L92 138L80 135Z', light(mix(p, s, 0.55), 0.3)),
      fill(sym(128, 60, 116, 78, 128, 104), a), ...spot(104, 62, 92, 76, 104, 92, 110, 78), ...spot(76, 74, 62, 92, 76, 96, 88, 84),
      ...spot(50, 124, 60, 152, 66, 144, 60, 126), ...spot(62, 160, 78, 172, 82, 160, 72, 154),
      fill(sym(128, 122, 114, 126, 108, 164, 128, 168), light(s, 0.4)),
      fill(sym(128, 176, 108, 168, 88, 178, 92, 200, 108, 222, 128, 230), WHITE), fill(right(sym(128, 176, 108, 168, 88, 178, 92, 200, 108, 222, 128, 230), 146), '#D5DCD6'),
      fill(sym(104, 160, 112, 178, 128, 188), a), fill('M124 184L132 184L132 200L150 208L146 214L128 207L110 214L106 208L124 200Z', a),
    ],
  };
};

/** Shooting star bent out of neon tube on a leaning sign. */
const neon: Draw = (p, s, a) => {
  const sign = lean(poly(76, 14, 218, 14, 218, 208, 184, 242, 38, 242, 38, 52));
  const star = turn(radial(136, 112, 10, [55, 24.5]), LEAN, 136, 112);
  const tube = (x0: number, x1: number, y: number): string => lean(poly(x0, y - 6, x1, y - 6, x1, y + 6, x0, y + 6));
  const frame = lean('M150 32L88 32L54 66L54 230L186 230').replace('Z', '');
  return {
    outline: [sign], rim: a,
    layers: [
      ...facet(sign, light(s, 0.13), s), line(frame, mix(p, s, 0.3), 6),
      fill(tube(68, 156, 184), a), fill(tube(68, 118, 201), a), fill(tube(68, 180, 218), a),
      line(star, mix(p, s, 0.62), 26), fill(star, mix(p, s, 0.72)), line(star, p, 14), hair(star, light(p, 0.8), 4.5),
    ],
  };
};

/** Hammer and anvil inside a gear. */
const hammer: Draw = (p, s, a) => {
  const teeth: number[] = [];
  for (let i = 0; i < 9; i++) for (const [r, o] of [[92, -13], [116, -9], [116, 9], [92, 13]] as const) {
    const t = ((i * 40 + o) * Math.PI) / 180;
    teeth.push(128 + r * Math.sin(t), 128 - r * Math.cos(t));
  }
  const gear = poly(...teeth);
  const hole = disc(128, 128, 78);
  const anvil = 'M44 148L92 142L196 142L196 158L164 166L154 180L172 194L172 206L88 206L88 194L106 180L96 166L74 164Z';
  const at = (d: string): string => place(turn(d, LEAN, 118, 116), 0, 13);
  const head = at(poly(74, 78, 158, 78, 166, 86, 166, 110, 158, 118, 74, 118, 66, 110, 66, 86));
  const grip = at(poly(103, -14, 129, -14, 127, 84, 105, 84));
  return {
    outline: [gear, grip], rim: WHITE,
    layers: [
      ...facet(gear, light(p, 0.25), p), fill(disc(128, 128, 86), INK), ...facet(hole, light(s, 0.1), s),
      fill(inside(anvil, disc(128, 128, 84)), WHITE), fill(inside(below(anvil, 158), disc(128, 128, 84)), light(p, 0.15)), fill(inside(right(below(anvil, 158), 134), disc(128, 128, 84)), p),
      line(grip, INK, 12), fill(grip, WHITE), fill(at(poly(116, -14, 129, -14, 127, 84, 116, 84)), light(p, 0.2)),
      line(head, INK, 10), fill(head, a), fill(at(poly(66, 98, 166, 98, 166, 110, 158, 118, 74, 118, 66, 110)), dark(a, 0.28)), fine(at(poly(80, 84, 148, 84, 152, 89, 76, 89)), light(a, 0.45)),
      ...['M176 134L188 96L188 134Z', 'M190 136L212 104L200 140Z'].map((d) => fill(d, light(a, 0.5))),
    ],
  };
};

/** The wave that comes back, breaking out of its disc. */
const marea: Draw = (p, s, a) => {
  const sea = disc(128, 140, 98);
  const wave = 'M226 140C226 78 176 20 100 22L78 8L80 30L46 26L58 48L24 58L46 72L18 98L46 98L42 124L64 108C72 94 92 88 106 100C120 112 108 132 98 146C84 168 92 196 122 208C160 222 208 200 226 140Z';
  const lip = 'M206 96C186 58 148 40 108 44C84 46 66 60 58 82C76 70 104 68 122 86C140 106 128 130 118 148C108 168 116 184 132 190C112 164 160 150 158 114C156 88 134 70 112 66C150 58 188 72 206 96Z';
  return {
    outline: [sea, wave], rim: a,
    layers: [
      fill(sea, p), fill(wave, a), fill('M226 152C228 92 180 36 104 38C78 40 60 58 58 86C74 76 98 74 114 90C130 108 118 134 108 150C98 172 108 192 132 200C166 208 204 190 226 152Z', s),
      fill(right('M226 152C228 92 180 36 104 38C78 40 60 58 58 86C74 76 98 74 114 90C130 108 118 134 108 150C98 172 108 192 132 200C166 208 204 190 226 152Z', 172), dark(s, 0.28)),
      fine(lip, light(s, 0.45)),
      fill(right(inside(poly(120, 149, 250, 149, 250, 210, 120, 210), sea), 172), dark(s, 0.28)),
      fill(inside('M20 186L62 172L92 190L128 178L164 194L200 178L240 192L240 250L20 250Z', sea), dark(s, 0.45)),
      fill(inside('M20 186L62 172L92 190L128 178L164 194L200 178L240 192L240 202L200 188L164 204L128 188L92 200L62 182L20 196Z', sea), a),
      fine(inside('M20 214L70 202L104 216L140 206L176 218L240 204L240 212L176 226L140 214L104 224L70 210L20 222Z', sea), s),
    ],
  };
};

/** Raven with raised wings. */
const vrana: Draw = (p, s, a) => {
  const feathers = [
    poly(116, 92, 74, 62, 26, 4, 23, 38, 92, 118), poly(100, 116, 20, 42, 6, 62, 7, 70, 92, 136), poly(96, 138, 8, 78, 10, 102, 94, 156),
    poly(96, 158, 12, 111, 23, 138, 96, 175), poly(98, 177, 27, 146, 50, 174, 104, 196),
  ];
  const body = 'M104 84L92 116L94 168L78 222L104 216L128 254L152 216L178 222L162 168L164 116L152 84Z';
  const head = 'M96 108L94 78L102 56L122 42L146 42L164 52L200 56L246 78L204 82L172 84L176 98L160 96L160 110L144 104L134 120L122 108L108 120Z';
  const wing = poly(116, 92, 74, 62, 26, 4, 22, 40, 6, 62, 10, 104, 24, 140, 50, 174, 104, 196);
  const bib = (y: number): string => sym(128, y, 108, y - 12, 108, y, 128, y + 14);
  return {
    outline: [wing, flip(wing), body, head], rim: a,
    layers: [
      fill(sym(128, 90, 100, 84, 70, 60, 40, 60, 40, 130, 96, 196, 128, 196), INK),
      ...feathers.flatMap((d, i) => [line(d, INK, 6), fill(d, light(p, 0.34 - i * 0.07)), line(flip(d), INK, 6), fill(flip(d), dark(p, 0.08 + i * 0.08))]),
      line(body, INK, 10), ...facet(body, light(p, 0.2), dark(p, 0.14), 124), ...[142, 164, 186].map((y) => fill(bib(y), s)),
      line(head, INK, 10), ...facet(head, light(p, 0.36), p, 118),
      fill('M160 52L164 52L200 56L246 78L204 82L172 84L156 72Z', a), fill('M156 72L200 72L246 78L204 82L172 84Z', dark(a, 0.5)),
      fill('M114 60L152 64L142 79L124 75Z', INK), fill('M126 66L143 68L138 74L129 73Z', a),
    ],
  };
};

/** Scorpion under a desert arch. */
const aqrab: Draw = (p, s, a) => {
  const arch = 'M34 226L34 118C34 62 104 58 128 4C152 58 222 62 222 118L222 226L206 244L50 244Z';
  const deep = dark(p, 0.24), gap = dark(s, 0.6);
  const at = (d: string): string => place(d, 14, 26, 0.89);
  const claw = at('M106 120L84 122L64 104L56 80C56 60 68 46 90 42C80 54 78 62 82 72L98 54C108 68 106 86 92 98L108 108Z');
  const legs = ['M108 128L72 132L52 158', 'M108 146L74 158L60 190', 'M110 160L88 178L82 210'].map((d) => at(d).replace('Z', ''));
  const mirrored = legs.map((d) => flip(d).replace('Z', ''));
  const plate = (y: number, w: number, h: number): Layer[] => facet(at(sym(128, y + 5, 128 - w, y, 128 - w + 5, y + h - 5, 128, y + h)), p, deep);
  const sting = at('M187 186L212 186L212 164L190 134L194 162Z');
  const chain = [0, 1, 2, 3, 4].map((i) => at(ribbon([126, 182, 116, 238, 200, 250, 200, 184], 19, 10, i / 5 + 0.012, (i + 1) / 5 - 0.012)));
  const skull = at(sym(128, 78, 106, 88, 98, 112, 128, 124));
  return {
    outline: [arch], rim: p,
    layers: [
      ...facet(arch, light(s, 0.08), dark(s, 0.24)), fine('M46 214L46 120C46 74 108 68 128 32C148 68 210 74 210 120L210 214', dark(s, 0.42)),
      ...legs.map((d) => line(d, p, 9)), ...mirrored.map((d) => line(d, deep, 9)),
      ...[claw, flip(claw), sting, ...chain].map((d) => line(d, gap, 7)),
      fill(claw, p), fill(flip(claw), deep), ...chain.map((d, i) => fill(d, i > 1 ? deep : p)), fill(sting, a),
      ...plate(118, 27, 18), ...plate(138, 24, 17), ...plate(157, 20, 16), ...plate(174, 16, 14),
      line(skull, gap, 6), ...facet(skull, a, p), fill(at('M110 98L124 105L122 112L108 107Z'), INK), fill(at('M146 98L132 105L134 112L148 107Z'), INK),
    ],
  };
};

/** Baobab against the sun. */
const baobab: Draw = (p, s, a) => {
  const sun = disc(128, 126, 92);
  const trunk = 'M52 240L52 230L94 208L102 168L88 130L70 104L84 96L104 116L108 76L124 74L128 108L138 70L154 74L148 114L170 92L184 100L166 130L154 168L162 208L204 230L204 240Z';
  const tuft = (x: number, y: number, k: number): string => place(poly(-36, 6, -34, -6, -22, -8, -18, -20, -2, -18, 6, -26, 20, -18, 24, -8, 36, -4, 34, 10, 16, 8, 8, 16, -8, 9, -20, 15), x, y, k);
  const tufts = [tuft(50, 96, 1), tuft(88, 60, 1.05), tuft(142, 42, 1.15), tuft(186, 66, 1), tuft(210, 102, 0.95)];
  const bark = light(s, 0.12);
  return {
    outline: [sun, trunk, ...tufts], rim: a,
    layers: [
      fill(sun, p), fill(right(sun, 128), dark(p, 0.14)), fine(disc(128, 126, 62), light(p, 0.32)), fine(right(disc(128, 126, 62), 128), light(p, 0.14)),
      fill(inside(poly(0, 206, 256, 206, 256, 256, 0, 256), sun), dark(s, 0.2)),
      ...tufts.map((t) => line(t, dark(s, 0.45), 6)), line(trunk, dark(s, 0.45), 6),
      ...facet(trunk, bark, dark(s, 0.25), 132),
      fine('M112 128L118 170L108 214L102 214L110 170Z', dark(s, 0.25)), fine('M138 126L136 172L146 216L140 216L128 172Z', light(s, 0.18)),
      ...tufts.flatMap((t, i) => { const y = [96, 60, 42, 66, 102][i]!; return [fill(t, s), fill(above(t, y - 1), a), fine(right(above(t, y - 1), [40, 74, 140, 200, 226][i]!), mix(a, p, 0.35))]; }),
    ],
  };
};

/** Ibex over a crimson pennant. */
const cime: Draw = (p, s, a) => {
  const flag = 'M30 70L226 70L226 156L128 246L30 156Z';
  const horn = 'M120 108C116 66 90 30 44 12L30 18L28 34C58 48 78 80 88 122Z';
  const skull = sym(128, 92, 104, 98, 92, 116, 58, 118, 46, 134, 72, 146, 92, 142, 100, 172, 110, 204, 128, 214);
  const beard = sym(112, 204, 128, 238);
  const ridges = ['M97 88L78 98L74 90L92 79Z', 'M88 66L68 78L63 70L82 58Z', 'M74 46L56 60L49 53L67 38Z'];
  return {
    outline: [flag, horn, flip(horn), skull], rim: p,
    layers: [
      ...facet(flag, s, dark(s, 0.25)), fine('M30 156L70 112L98 142L128 104L158 142L186 112L226 156L128 246Z', dark(s, 0.42)),
      line(horn, INK, 10), line(flip(horn), INK, 10), line(skull, INK, 10),
      fill(horn, light(a, 0.32)), fill(flip(horn), light(a, 0.12)),
      ...ridges.flatMap((d) => [fill(d, p), fill(flip(d), light(a, 0.55))]),
      fill(beard, '#B9BFC6'), ...facet(skull, p, '#CBD0D6', 134),
      fill('M64 126L88 122L84 134Z', s), fill('M192 126L168 122L172 134Z', dark(s, 0.2)),
      fill('M98 126L120 138L114 148L102 142Z', INK), fill('M158 126L136 138L142 148L154 142Z', INK),
      fill(sym(128, 190, 112, 182, 117, 198, 128, 206), INK), fine(sym(128, 100, 118, 112, 128, 150), s),
    ],
  };
};

/** Lighthouse cutting the fog. */
const bruma: Draw = (p, s, a) => {
  const stone = 'M38 226L38 106C38 54 78 10 128 10C178 10 218 54 218 106L218 226L202 244L54 244Z';
  const beam = (d: string): string => inside(d, stone);
  const cap = (x0: number, x1: number, y: number, r: number): string =>
    `M${x0} ${y - r}L${x1} ${y - r}C${x1 + r * 1.33} ${y - r} ${x1 + r * 1.33} ${y + r} ${x1} ${y + r}L${x0} ${y + r}C${x0 - r * 1.33} ${y + r} ${x0 - r * 1.33} ${y - r} ${x0} ${y - r}Z`;
  const fogs = [[cap(20, 126, 178, 10), cap(66, 146, 197, 10)], [cap(134, 238, 200, 10), cap(92, 206, 219, 10)]] as const;
  const tower = 'M110 98L146 98L160 230L96 230Z';
  return {
    outline: [stone, ...fogs.flat()], rim: s,
    layers: [
      ...facet(stone, light(p, 0.1), dark(p, 0.35)),
      fill(beam('M128 72L128 88L-20 150L-20 100Z'), mix(p, s, 0.45)), fill(beam('M128 72L128 88L280 40L280 -10Z'), light(s, 0.3)),
      line(tower, INK, 9), ...facet(tower, WHITE, s, 122),
      fill(inside('M80 146L176 115L176 143L80 174Z', tower), a), fill(inside(right('M80 146L176 115L176 143L80 174Z', 122), tower), dark(a, 0.25)),
      line('M94 90L162 90L162 102L94 102Z', INK, 9), fill('M94 90L162 90L162 102L94 102Z', WHITE),
      line('M108 62L148 62L148 90L108 90Z', INK, 7), fill('M108 62L148 62L148 90L108 90Z', a), fill('M121 62L135 62L135 90L121 90Z', light(a, 0.75)),
      line('M98 64L128 32L158 64Z', INK, 7), ...facet('M98 64L128 32L158 64Z', WHITE, s),
      ...fogs.flatMap((f, i) => [...f.map((d) => line(d, INK, 9)), ...f.map((d) => fill(d, i ? light(s, 0.55) : s))]),
    ],
  };
};

/** Turtle swimming up the page. */
const motu: Draw = (p, s, a) => {
  const at = (d: string): string => turn(d, LEAN, 128, 136);
  const shell = sym(128, 62, 92, 74, 66, 108, 62, 150, 82, 192, 128, 222);
  const fin = 'M88 96L50 70L16 76L4 108L18 146L34 118L70 128Z';
  const paddle = 'M78 182L44 200L38 236L62 232L98 206Z';
  const head = sym(128, 6, 108, 14, 102, 40, 112, 70, 128, 74);
  const parts = [fin, flip(fin), paddle, flip(paddle), head];
  const scute = (d: string, lit: string, shadow: string): Layer[] => [fill(at(d), lit), fill(at(flip(d)), shadow)];
  const deep = dark(p, 0.18);
  return {
    outline: [...parts, shell].map(at), rim: a,
    layers: [
      ...parts.map((d, i) => fill(at(d), i % 2 ? dark(s, 0.12) : light(s, 0.16))),
      fine(at('M50 82L24 88L20 108L44 100Z'), a), fine(at(flip('M50 82L24 88L20 108L44 100Z')), a), fill(at('M106 36L118 32L116 44L107 46Z'), a), fill(at('M150 36L138 32L140 44L149 46Z'), a),
      fill(at(shell), INK),
      ...scute('M125 70L96 80L104 100L125 100Z', light(p, 0.28), p), ...scute('M90 84L72 110L84 128L100 104Z', p, deep),
      ...scute('M70 118L67 148L82 156L92 138L82 134Z', light(p, 0.28), p), ...scute('M70 156L86 188L98 176L86 162Z', p, deep), ...scute('M92 192L124 214L124 188L104 180Z', light(p, 0.28), p),
      fill(at(sym(128, 104, 106, 106, 92, 134, 104, 172, 128, 182)), a), fill(at(sym(128, 118, 114, 120, 106, 138, 114, 162, 128, 168)), p), fill(right(at(sym(128, 118, 114, 120, 106, 138, 114, 162, 128, 168)), 128), deep),
    ],
  };
};

/** Lightning through a horseshoe: hooves on the plain. */
const trueno: Draw = (p, s, a) => {
  const shoe = 'M70 22L34 42C-4 92 0 162 44 210C90 258 166 258 212 210C256 162 260 92 222 42L186 22L164 60C194 96 198 140 174 168C150 196 106 196 82 168C58 140 62 96 92 60Z';
  const bolt = 'M146 -10L80 126L118 126L80 258L90 262L190 98L146 98L184 -10Z';
  const nail = (deg: number): string => turn(poly(121, 214, 135, 214, 135, 233, 121, 233), deg);
  return {
    outline: [shoe, bolt, disc(128, 122, 60)], rim: WHITE,
    layers: [
      ...facet(shoe, p, mix(p, '#E88A00', 0.6)),
      line('M53 58C22 100 24 156 58 194C96 232 160 232 198 194C232 156 234 100 203 58', s, 7), ...[52, 82, 112, -52, -82, -112].map((g) => fill(nail(g), s)),
      line(bolt, INK, 14), fill(bolt, a), fill('M160 98L190 98L90 262L80 258L107 160L134 126Z', '#D4D8DC'),
    ],
  };
};

/** Olive branch on a castle wall. */
const ulivo: Draw = (p, s, a) => {
  const wall = 'M26 12L49 32L72 12L72 58L106 58L106 12L128 32L150 12L150 58L184 58L184 12L207 32L230 12L230 140C230 194 182 226 128 252C74 226 26 194 26 140Z';
  const leaf = (x: number, y: number, deg: number, k = 1): Layer[] => {
    const at = (d: string): string => turn(place(d, x, y, k), deg, x, y);
    return [fill(at('M0 0C17 -16 19 -46 0 -72C-19 -46 -17 -16 0 0Z'), s), fill(at('M0 0C17 -16 19 -46 0 -72Z'), mix(s, p, 0.42))];
  };
  const olive = (x: number, y: number, deg: number): Layer[] => {
    const at = (d: string): string => turn(place(d, x, y), deg, x, y);
    return [line(at(place(disc(0, 0, 20), 0, 0, 0.75, 1)), dark(p, 0.45), 6), fill(at(place(disc(0, 0, 20), 0, 0, 0.75, 1)), a), fill(at('M-8 -10C-4 -16 2 -17 5 -15C0 -12 -4 -8 -6 -2Z'), light(a, 0.6))];
  };
  return {
    outline: [wall], rim: s,
    layers: [
      ...facet(wall, p, dark(p, 0.32)), fine('M26 70L230 70L230 78L26 78Z', dark(p, 0.45)),
      line('M82 226C108 190 128 156 170 104', s, 8),
      ...leaf(168, 108, 32, 0.95), ...leaf(150, 130, -30, 0.95), ...leaf(146, 134, 84, 0.98), ...leaf(124, 164, -62, 1.05), ...leaf(100, 200, -74, 0.62),
      ...olive(158, 176, 20), ...olive(122, 206, 30),
    ],
  };
};

const DRAWINGS: Record<ClubId, Draw> = { caldera, kites, aurea, isfjell, selva, neon, hammer, marea, vrana, aqrab, baobab, cime, bruma, motu, trueno, ulivo };

/** The drawing of a club in its own colours. */
export function drawCrest(id: ClubId, colors: TeamDef['colors']): CrestArt { return DRAWINGS[id](colors.primary, colors.secondary, colors.accent); }
