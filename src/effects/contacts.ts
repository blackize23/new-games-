import { Color, type PerspectiveCamera } from 'three';
import type { GoalPart, TouchKind, Vec3 } from '../core/contracts';
import { BRAND, GOAL } from '../core/constants';
import type { Dice } from './ballistics';
import { PIECE, type Piece, type SolidField } from './solids';
import { SPRITE, type SpriteField } from './sprites';
import type { Streamers } from './streamers';
import { CORNER, LAND, NET, PARTY, POST, STRIKE, TINT, TOUCH } from './tuning';

const lerp = (r: readonly [number, number] | readonly number[], k: number): number => r[0]! + (r[1]! - r[0]!) * k;
const colors = (list: readonly string[]): Color[] => list.map((c) => new Color(c));
const SOIL = colors(TINT.soil), GRASS = colors(TINT.grass);
const CHALK = new Color(TINT.chalk), TURF_DUST = new Color(TINT.turfDust), LATEX = new Color(TINT.latex), WATER = new Color(TINT.water);
const SCAR = new Color(TINT.scar), SKID = new Color(TINT.skid), WHITE = new Color(BRAND.white), LIME = new Color(BRAND.lime);

/** Brushes and budget of the contact recipes. */
export interface Studio {
  solids: SolidField;
  sprites: SpriteField;
  streamers: Streamers;
  dice: Dice;
  /** Multiplies every count: tier of the machine and the wish for calm. */
  density: number;
  /** No flashes, no rings bursting towards the eye. */
  calm: boolean;
}

/** Look of every contact in the game. Pure recipes: what is thrown, where, how hard. Numbers live in tuning.ts. */
export class Contacts {
  constructor(private readonly s: Studio) {}

  /** Boot meets ball: a scar in the turf, soil and grass thrown forward, chalk of the spot, a ring in the plane of the boot. */
  strike(at: Vec3, dir: Vec3, power: number, perfect: boolean, chip: boolean): void {
    const { dice } = this.s;
    const S = STRIKE;
    const k = chip ? 0.12 : power;
    const flat = Math.hypot(dir.x, dir.z) || 1;
    const fx = dir.x / flat, fz = dir.z / flat;
    this.scar(at.x, at.z, fx, fz, S.scar.halfWidth * (0.8 + 0.5 * k), lerp(S.scar.halfLength, k), SCAR, SPRITE.scar, 0.95);
    for (let i = this.n(lerp(S.clods.count, k)); i > 0; i--) {
      const v = lerp(S.clods.speed, k) * dice.range(0.35, 1), side = dice.spread(0.55);
      this.piece(PIECE.clod, at.x + dice.spread(0.07), 0.03, at.z + dice.spread(0.12), (fx - fz * side) * v, lerp(S.clods.lift, k) * dice.range(0.4, 1), (fz + fx * side) * v,
        dice.range(S.clods.size[0], S.clods.size[1]), dice.range(1.3, 2.4), SOIL[i % 3]!);
    }
    for (let i = this.n(lerp(S.blades.count, k)); i > 0; i--) {
      const v = lerp(S.blades.speed, k) * dice.range(0.2, 1), side = dice.spread(1.1);
      this.piece(PIECE.blade, at.x + dice.spread(0.1), 0.04, at.z + dice.spread(0.16), (fx - fz * side) * v, lerp(S.blades.lift, k) * dice.range(0.35, 1), (fz + fx * side) * v,
        dice.range(S.blades.size[0], S.blades.size[1]), dice.range(1.2, 2.2), GRASS[i % 3]!, 1.9);
    }
    // The penalty spot is painted: its chalk goes up in a low cloud on both sides, never between the camera and the ball.
    for (let i = this.n(lerp(S.dust.count, k)); i > 0; i--) {
      const side = i % 2 === 0 ? 1 : -1, v = dice.range(0.5, 1.5) * (0.5 + k);
      this.dust(at.x - fz * side * 0.14, 0.07, at.z + fx * side * 0.14, -fz * side * v + fx * v * 0.5, dice.range(0.15, 0.6), fx * side * v + fz * v * 0.5,
        S.dust.radius[0], S.dust.radius[1] * dice.range(0.6, 1.1) * (0.6 + 0.5 * k), dice.range(S.dust.life[0], S.dust.life[1]), S.dust.alpha, i % 3 === 0 ? TURF_DUST : CHALK);
    }
    if (chip) return;
    this.ring(at.x + dir.x * 0.05, at.y + dir.y * 0.05, at.z + dir.z * 0.05, dir.x, dir.y, dir.z, S.ring.from, lerp(S.ring.to, k), S.ring.life, perfect ? LIME : WHITE, 0.9, true);
    this.star(at.x, at.y, at.z, 0.1, lerp(S.star.to, k) * (perfect ? 1.25 : 1), S.star.life, perfect ? LIME : WHITE, 0.35);
    if (power < S.streaks.from || this.s.calm) return;
    for (let i = this.n(S.streaks.count * power); i > 0; i--) {
      const turn = i * 2.4, r = dice.range(0.24, S.streaks.spread), v = dice.range(9, 17);
      const ux = -fz * Math.cos(turn) * r, uy = Math.abs(Math.sin(turn)) * r;
      this.spark(at.x + ux, at.y + uy, at.z + fx * Math.cos(turn) * r, dir.x * v + ux * 2, dir.y * v + uy * 2, dir.z * v, 0.007, 0.055, S.streaks.life * dice.range(0.7, 1.2), i % 3 === 0 && perfect ? LIME : WHITE, 0.65, 0.5, 0);
    }
  }

  /** A stride of the run-up. */
  step(at: Vec3, strength: number): void {
    const { dice } = this.s;
    if (strength > 0.5) this.dust(at.x, 0.04, at.z, dice.spread(0.25), 0.2, 0.35, 0.05, 0.14 + 0.13 * strength, 0.42, 0.34 * strength, TURF_DUST);
    for (let i = this.n(2 + 5 * strength); i > 0; i--) {
      this.piece(PIECE.blade, at.x + dice.spread(0.06), 0.03, at.z + dice.spread(0.08), dice.spread(0.8), dice.range(0.7, 1.9) * strength, dice.range(0.2, 1.6) * strength, dice.range(0.04, 0.07), dice.range(0.7, 1.3), GRASS[i % 3]!, 1.6);
    }
  }

  /** The keeper pushes off: grass leaves against the dive. */
  pushOff(x: number, side: number): void {
    const { dice } = this.s;
    for (let i = this.n(11); i > 0; i--) {
      this.piece(i % 4 === 0 ? PIECE.clod : PIECE.blade, x + dice.spread(0.12), 0.03, 0.1 + dice.spread(0.12), -side * dice.range(0.4, 2.4), dice.range(0.8, 2.2), dice.range(-0.2, 1.3),
        i % 4 === 0 ? 0.025 : dice.range(0.05, 0.08), dice.range(0.9, 1.6), i % 4 === 0 ? SOIL[0]! : GRASS[i % 3]!, 1.7);
    }
    this.dust(x, 0.06, 0.1, -side * 0.7, 0.25, 0.2, 0.08, 0.34, 0.5, 0.4, TURF_DUST);
  }

  /** The keeper comes down: dust squeezed out along the body, grass, water and a slide mark. */
  land(at: Vec3, side: number, strength: number): void {
    const { dice } = this.s;
    const L = LAND;
    for (let i = this.n(lerp(L.dust, strength)); i > 0; i--) {
      const front = i % 4 === 0 ? -0.5 : 1;
      // The head lies on the side of the dive: in front of the body the dust stays by the hips and the legs.
      const x = front < 0 ? dice.spread(0.85) : -side * dice.range(-0.15, 1);
      this.dust(at.x + x, 0.07, at.z + 0.24 * front, side * dice.range(0.2, 1.5) + x * 0.8, dice.range(0.02, 0.2), front * dice.range(0.8, 2.1), 0.1, dice.range(0.24, 0.42) * (0.6 + 0.5 * strength), dice.range(0.55, 1), 0.66, i % 4 === 0 ? CHALK : TURF_DUST);
    }
    for (let i = this.n(lerp(L.blades, strength)); i > 0; i--) {
      this.piece(PIECE.blade, at.x + dice.spread(0.7), 0.03, at.z + dice.range(-0.1, 0.3), side * dice.range(-0.4, 2.8), dice.range(0.7, 2.6) * (0.5 + 0.5 * strength), dice.range(-0.4, 1.8), dice.range(0.05, 0.09), dice.range(1, 1.9), GRASS[i % 3]!, 1.8);
    }
    for (let i = this.n(lerp(L.clods, strength)); i > 0; i--) {
      this.piece(PIECE.clod, at.x + dice.spread(0.5), 0.03, at.z + dice.range(0, 0.3), side * dice.range(0.3, 2.6), dice.range(0.7, 2), dice.range(0, 1.4), dice.range(0.018, 0.036), dice.range(1.2, 2), SOIL[i % 3]!);
    }
    for (let i = this.n(L.drops * strength); i > 0; i--) this.drop(at.x + dice.spread(0.6), 0.06, at.z + 0.1, side * dice.range(0, 1.8), dice.range(1, 2.6), dice.range(0.2, 1.6), 0.016, dice.range(0.4, 0.7), 0.9);
    this.scar(at.x + side * 0.2, at.z + 0.05, side, 0.12, L.skid.halfWidth, lerp(L.skid.halfLength, strength), SKID, SPRITE.skid, 0.62);
  }

  /** Ball on glove, body or boot of the keeper. `accent` is the colour of his kit. */
  touch(at: Vec3, kind: TouchKind, force: number, accent: Color): void {
    const { dice } = this.s;
    const T = TOUCH[kind];
    const g = 0.7 + 0.45 * force;
    this.ring(at.x, at.y, at.z - 0.04, 0, 0, 1, 0.16, T.ring * g, 0.3, WHITE, 0.85, true);
    if (T.star > 0) {
      this.star(at.x, at.y, at.z, 0.12, T.star * g, 0.12, WHITE, -0.25);
      this.ring(at.x, at.y, at.z - 0.1, 0, 0, 1, 0.12, T.ring * g * 1.3, 0.34, accent, 0.65, true);
    }
    // Latex dust leaves in a crown around the ball.
    for (let i = this.n(T.dust); i > 0; i--) {
      const a = i * 2.4, v = dice.range(0.7, 1.7) * g;
      this.dust(at.x + Math.cos(a) * 0.17, at.y + Math.sin(a) * 0.17, at.z - 0.05, Math.cos(a) * v, Math.sin(a) * v, dice.range(-0.4, 0.3), 0.05, dice.range(0.16, 0.3) * g, dice.range(0.35, 0.65), 0.6, LATEX);
    }
    for (let i = this.n(T.drops); i > 0; i--) {
      const a = dice.range(0, 6.28), v = dice.range(1.4, 4) * g;
      this.drop(at.x + Math.cos(a) * 0.15, at.y + Math.sin(a) * 0.15, at.z, Math.cos(a) * v, Math.sin(a) * v + 0.8, dice.range(-0.8, 1.6), 0.017, dice.range(0.35, 0.65), 1);
    }
    if (kind === 'feet') for (let i = this.n(8); i > 0; i--) this.piece(PIECE.blade, at.x + dice.spread(0.15), 0.03, at.z, dice.spread(1.6), dice.range(0.8, 2), dice.range(0, 1.6), 0.07, 1.4, GRASS[i % 3]!, 1.8);
  }

  /** Woodwork: a blow that rings. Paint flakes, white sparks and a shiver of light running away along the tube. */
  post(at: Vec3, part: GoalPart, force: number): void {
    const { dice, calm } = this.s;
    const P = POST;
    const bar = part === 'bar';
    const px = bar ? at.x : (part === 'postL' ? -1 : 1) * (GOAL.halfWidth + GOAL.postRadius);
    const py = bar ? GOAL.height + GOAL.postRadius : at.y;
    this.ring(at.x, at.y, at.z + 0.05, 0, 0, 1, P.ring.from, lerp(P.ring.to, force), P.ring.life, WHITE, 0.95, true);
    // The second ring lies across the tube, like the wave inside the metal.
    this.ring(px, py, 0, bar ? 1 : 0, bar ? 0 : 1, 0, P.ring.from, lerp(P.ring.to, force) * 0.8, P.ring.life * 1.25, WHITE, 0.6, true);
    this.star(at.x, at.y, at.z, 0.12, lerp(P.star.to, force), P.star.life, WHITE, 0.6);
    if (!calm) for (const way of [1, -1]) {
      const room = bar ? GOAL.halfWidth - px * way : way > 0 ? GOAL.height - py : py;
      const length = Math.min(P.runner.length, Math.max(0.2, room));
      this.runner(px, py, GOAL.postRadius + 0.012, bar ? way : 0, bar ? 0 : way, P.runner.halfWidth, length, P.runner.life, WHITE, 1.1);
    }
    for (let i = this.n(lerp(P.sparks, force)); i > 0; i--) {
      const a = dice.range(0, 6.28), v = dice.range(2.2, 7) * (0.6 + 0.5 * force);
      this.spark(at.x, at.y, at.z, Math.cos(a) * v, Math.sin(a) * v + 0.8, dice.range(0.2, 4), 0.012, 0.065, dice.range(0.25, 0.6), WHITE, 1.8, 2.5, 9.8);
    }
    for (let i = this.n(lerp(P.flakes, force)); i > 0; i--) {
      this.piece(PIECE.flake, at.x + dice.spread(0.06), at.y + dice.spread(0.06), at.z, dice.spread(2), dice.range(0.2, 2.6), dice.range(0.2, 2.6), dice.range(0.028, 0.06), dice.range(1.2, 2.2), WHITE, 1.4, 0.4);
    }
    // The shake reaches the dew hanging from the bar.
    for (let i = this.n(P.rain * (0.5 + 0.5 * force)); i > 0; i--) {
      const x = bar ? at.x + dice.spread(2.6) * dice.next() : px - Math.sign(px) * dice.range(0, 2);
      if (Math.abs(x) < GOAL.halfWidth) this.drop(x, GOAL.height - 0.02, dice.spread(0.05), dice.spread(0.25), dice.range(-0.4, 0.3), dice.spread(0.3), 0.017, dice.range(0.45, 0.75), 1);
    }
  }

  /** The net swallows the ball: the dew of the night jumps off the mesh around the blow, never over it. */
  net(at: Vec3, vel: Vec3, force: number): void {
    const { dice } = this.s;
    const N = NET;
    const speed = Math.hypot(vel.x, vel.y, vel.z) || 1;
    const nx = vel.x / speed, ny = vel.y / speed, nz = vel.z / speed;
    // Two directions across the blow.
    const flat = Math.hypot(nx, nz) || 1;
    const ux = -nz / flat, uz = nx / flat;
    const wx = -ny * uz, wy = nz * ux - nx * uz, wz = ny * ux;
    const reach = 0.7 + 0.3 * force;
    for (let i = this.n(lerp(N.drops, force)); i > 0; i--) {
      const a = i * 2.39996 + dice.spread(0.3), r = lerp(N.ring, Math.sqrt(dice.next())) * reach, c = Math.cos(a), s = Math.sin(a);
      const x = at.x + (ux * c + wx * s) * r, y = at.y + wy * s * r, z = at.z + (uz * c + wz * s) * r;
      const out = dice.range(0.3, 1.5) * (0.5 + force), on = speed * 0.07 * dice.range(0.3, 1.2);
      if (y < 0.05 || y > GOAL.height + 0.1) continue;
      this.drop(x, y, z, (ux * c + wx * s) * out + nx * on, wy * s * out + ny * on + dice.range(0, 1), (uz * c + wz * s) * out + nz * on, dice.range(N.size[0], N.size[1]), dice.range(0.45, 0.95), 1);
    }
    // A breath of vapour behind the mesh, only for shots that really hurt it.
    if (force > 0.35) for (let i = this.n(N.mist); i > 0; i--) {
      const a = i * 2.4, c = Math.cos(a) * 0.55, s = Math.sin(a) * 0.55;
      this.dust(at.x + nx * 0.3 + ux * c + wx * s, at.y + ny * 0.3 + wy * s, at.z + nz * 0.3 + uz * c + wz * s, nx * 0.8 + ux * c, wy * s, nz * 0.8 + uz * c, 0.16, 0.5, 0.6, 0.3 * force, WATER);
    }
  }

  /** Top corner: the angle of the goal lights up in lime and throws leaning shards outwards. The net side stays clean. */
  corner(side: number): void {
    const { dice, calm } = this.s;
    const C = CORNER;
    const x = side * (GOAL.halfWidth + GOAL.postRadius), y = GOAL.height + GOAL.postRadius, z = GOAL.postRadius + 0.015;
    this.runner(x, y, z, 0, -1, C.runner.halfWidth, C.runner.post, C.runner.life, LIME, 1.7);
    this.runner(x, y, z, -side, 0, C.runner.halfWidth, C.runner.bar, C.runner.life, LIME, 1.7);
    if (!calm) this.star(x + side * C.outside, y + C.outside, z, 0.25, C.star.to, C.star.life, LIME, side * 0.95);
    for (let i = this.n(C.shards); i > 0; i--) {
      // A fan between straight up and straight out.
      const a = dice.range(-0.35, 1.75), v = dice.range(C.speed[0], C.speed[1]);
      this.piece(PIECE.shard, x + side * dice.range(0.05, 0.2), y + dice.range(0.05, 0.2), z + 0.05, side * Math.cos(a) * v, Math.sin(a) * v, dice.range(0.2, 2.4), dice.range(C.size[0], C.size[1]), dice.range(C.life[0], C.life[1]), i % 5 === 0 ? WHITE : LIME, 2.2, 2.2, 5.5);
    }
  }

  /** The ball bounces on the grass. */
  bounce(at: Vec3, force: number): void {
    const { dice } = this.s;
    for (let i = this.n(3 + 9 * force); i > 0; i--) this.piece(PIECE.blade, at.x + dice.spread(0.08), 0.03, at.z + dice.spread(0.08), dice.spread(1.4), dice.range(0.6, 1.9), dice.spread(1.4), dice.range(0.04, 0.07), dice.range(0.7, 1.3), GRASS[i % 3]!, 1.8);
    if (force > 0.35) this.dust(at.x, 0.05, at.z, 0, 0.25, 0, 0.07, 0.3, 0.45, 0.2, TURF_DUST);
  }

  /** Strokes of paper from one point, leaning like the logo. `share` is a part of the paper budget. */
  cannon(x: number, y: number, z: number, dx: number, dy: number, dz: number, share: number, speed: number, a: Color, b: Color): void {
    const { dice, solids } = this.s;
    for (let i = Math.round(solids.capacity * share * (this.s.calm ? 0.4 : 1)); i > 0; i--) {
      const v = speed * dice.range(0.35, 1);
      this.paper(x + dice.spread(0.12), y + dice.spread(0.12), z + dice.spread(0.12), (dx + dice.spread(0.34)) * v, (dy + dice.spread(0.3)) * v, (dz + dice.spread(0.34)) * v, dice.range(2, 2.8), i % 7 === 0 ? WHITE : i % 3 === 0 ? b : a);
    }
  }

  /** One roll of paper. */
  serpentine(x: number, y: number, z: number, dx: number, dy: number, dz: number, speed: number, tint: Color): void {
    const { dice } = this.s;
    const v = speed * dice.range(0.7, 1.15);
    this.s.streamers.add(x, y, z, (dx + dice.spread(0.3)) * v, (dy + dice.spread(0.2)) * v, (dz + dice.spread(0.3)) * v, tint, dice.next());
  }

  /** Paper falling in front of the lens: `fill` spreads it over the whole height, otherwise it enters from above. */
  rain(camera: PerspectiveCamera, count: number, fill: boolean, a: Color, b: Color): void {
    const { dice } = this.s;
    const e = camera.matrixWorld.elements;
    // Level heading of the camera; looking straight down there would be none, and nobody does.
    const l = Math.hypot(e[8]!, e[10]!) || 1, fx = -e[8]! / l, fz = -e[10]! / l;
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const rise = -e[9]! / l;
    for (let i = 0; i < count; i++) {
      const d = 3 + 13 * Math.pow(dice.next(), 0.8);
      // Close to the lens paper stays in the outer thirds: the face of the hero is in the middle.
      const across = d < 8.5 ? (i % 2 === 0 ? 1 : -1) * dice.range(0.6, 1.1) : dice.spread(1), side = across * (0.4 + d * half * camera.aspect * 1.1);
      const mid = camera.position.y + rise * d, top = mid + d * half;
      const y = fill ? dice.range(Math.max(0.3, mid - d * half * 0.6), top + 1) : top + dice.range(0.1, 1.4);
      this.paper(camera.position.x + fx * d - fz * side, Math.max(0.3, y), camera.position.z + fz * d + fx * side, dice.spread(0.6), dice.range(-1.2, 0), dice.spread(0.6), dice.range(2.6, 4), i % 7 === 0 ? WHITE : i % 3 === 0 ? b : a);
    }
  }

  /** A shell opens in the sky. */
  shell(x: number, y: number, z: number, tint: Color): void {
    const { dice, sprites, calm } = this.s;
    const count = Math.max(18, Math.round(sprites.capacity * PARTY.shells.share));
    const speed = dice.range(5.5, 8);
    if (!calm) this.star(x, y, z, 0.2, 0.9, 0.09, WHITE, 0.2);
    for (let i = 0; i < count; i++) {
      // Even directions over a sphere; every fourth spark is white and flies further, like a heart.
      const h = 1 - (2 * (i + 0.5)) / count, r = Math.sqrt(1 - h * h), a = i * 2.39996, v = speed * (i % 4 === 0 ? 1.12 : dice.range(0.8, 1));
      this.spark(x, y, z, r * Math.cos(a) * v, h * v, r * Math.sin(a) * v, 0.03, 0.17, dice.range(PARTY.shells.life[0], PARTY.shells.life[1]), i % 4 === 0 ? WHITE : tint, 3.4, 1.7, 2.6);
    }
  }

  // ── Brushes ──

  private n(count: number): number { return Math.max(1, Math.round(count * this.s.density)); }

  private piece(kind: Piece, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, tint: Color, drag = 0.6, foil = 0, gravity = 9.8): void {
    const { solids, dice } = this.s;
    const p = solids.spec;
    p.piece = kind; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.size = size; p.life = life;
    p.drag = drag; p.gravity = gravity; p.foil = foil; p.flutter = 0; p.spin = dice.spread(16); p.seed = dice.next();
    p.tint.copy(tint).multiplyScalar(dice.range(0.8, 1.15));
    solids.add();
  }

  private paper(x: number, y: number, z: number, vx: number, vy: number, vz: number, drag: number, tint: Color): void {
    const { solids, dice } = this.s;
    const p = solids.spec;
    p.piece = PIECE.stroke; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.size = dice.range(0.1, 0.17); p.life = dice.range(4.2, 6.2);
    // Terminal speed is gravity / drag: paper sinks at 1.2 to 2 m/s.
    p.drag = drag; p.gravity = drag * dice.range(1.2, 2); p.foil = 1; p.flutter = dice.range(0.05, 0.3); p.spin = dice.spread(7); p.seed = dice.next();
    p.tint.copy(tint);
    solids.add();
  }

  private dust(x: number, y: number, z: number, vx: number, vy: number, vz: number, a: number, b: number, life: number, alpha: number, tint: Color): void {
    const p = this.s.sprites.spec;
    p.kind = SPRITE.puff; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.a = a; p.b = b; p.life = life; p.alpha = alpha;
    p.drag = 3.4; p.gravity = -0.12; p.glow = 0; p.impact = false; p.angle = this.s.dice.next(); p.tint.copy(tint).multiplyScalar(0.92);
    this.s.sprites.add();
  }

  private spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, halfWidth: number, seconds: number, life: number, tint: Color, light: number, drag: number, gravity: number): void {
    const p = this.s.sprites.spec;
    p.kind = SPRITE.spark; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.a = halfWidth; p.b = seconds; p.life = life; p.alpha = Math.min(1, light);
    p.drag = drag; p.gravity = gravity; p.glow = 1; p.impact = false; p.angle = 0; p.tint.copy(tint).multiplyScalar(Math.max(1, light));
    this.s.sprites.add();
  }

  private drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, radius: number, life: number, light: number): void {
    const p = this.s.sprites.spec;
    p.kind = SPRITE.drop; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.a = radius; p.b = 0; p.life = life; p.alpha = light;
    p.drag = 0.9; p.gravity = 8; p.glow = 0.7; p.impact = false; p.angle = this.s.dice.next(); p.tint.copy(WATER).multiplyScalar(1.5);
    this.s.sprites.add();
  }

  private ring(x: number, y: number, z: number, nx: number, ny: number, nz: number, a: number, b: number, life: number, tint: Color, alpha: number, impact: boolean): void {
    if (this.s.calm) { alpha *= 0.5; b = a + (b - a) * 0.6; }
    const p = this.s.sprites.spec;
    p.kind = SPRITE.ring; p.x = x; p.y = y; p.z = z; p.vx = nx; p.vy = ny; p.vz = nz; p.a = a; p.b = b; p.life = life; p.alpha = alpha;
    p.drag = 1; p.gravity = 0; p.glow = 0.5; p.impact = impact; p.angle = this.s.dice.next(); p.tint.copy(tint).multiplyScalar(1.25);
    this.s.sprites.add();
  }

  private star(x: number, y: number, z: number, a: number, b: number, life: number, tint: Color, angle: number): void {
    if (this.s.calm) return;
    const p = this.s.sprites.spec;
    p.kind = SPRITE.star; p.x = x; p.y = y; p.z = z; p.vx = 0; p.vy = 0; p.vz = 0; p.a = a; p.b = b; p.life = life; p.alpha = 1;
    p.drag = 1; p.gravity = 0; p.glow = 0.85; p.impact = true; p.angle = angle; p.tint.copy(tint).multiplyScalar(2);
    this.s.sprites.add();
  }

  private runner(x: number, y: number, z: number, dx: number, dy: number, halfWidth: number, length: number, life: number, tint: Color, light: number): void {
    const p = this.s.sprites.spec;
    p.kind = SPRITE.runner; p.x = x; p.y = y; p.z = z; p.vx = dx; p.vy = dy; p.vz = 0; p.a = halfWidth; p.b = length; p.life = life; p.alpha = 1;
    p.drag = 1; p.gravity = 0; p.glow = 0.9; p.impact = false; p.angle = 0; p.tint.copy(tint).multiplyScalar(light);
    this.s.sprites.add();
  }

  /** Mark on the grass, long side along (fx, fz). */
  private scar(x: number, z: number, fx: number, fz: number, halfWidth: number, halfLength: number, tint: Color, kind: typeof SPRITE.scar | typeof SPRITE.skid, alpha: number): void {
    const p = this.s.sprites.spec;
    p.kind = kind; p.x = x + fx * halfLength * 0.35; p.y = 0.013; p.z = z + fz * halfLength * 0.35; p.vx = 0; p.vy = 0; p.vz = 0; p.a = halfWidth; p.b = halfLength;
    p.life = 1e4; p.alpha = alpha; p.drag = 1; p.gravity = 0; p.glow = 0; p.impact = false; p.angle = Math.atan2(fx, fz); p.tint.copy(tint);
    this.s.sprites.mark();
  }
}
