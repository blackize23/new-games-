import { Color, type PerspectiveCamera } from 'three';
import type { GoalPart, TouchKind, Vec3 } from '../core/contracts';
import { BRAND, GOAL } from '../core/constants';
import type { Dice } from './ballistics';
import { PIECE, type Piece, type SolidField } from './solids';
import { SPRITE, type SpriteField } from './sprites';
import type { Streamers } from './streamers';
import { GOAL_HIT, LAND, NET, PARTY, POST, SLIDE, STRIKE, TINT, TOUCH, TOUCH_TIME } from './tuning';

const lerp = (r: readonly [number, number] | readonly number[], k: number): number => r[0]! + (r[1]! - r[0]!) * k;
const colors = (list: readonly string[]): Color[] => list.map((c) => new Color(c));
const SOIL = colors(TINT.soil), GRASS = colors(TINT.grass), DUST = colors(TINT.dust);
const WATER = new Color(TINT.water), SCAR = new Color(TINT.scar), SKID = new Color(TINT.skid), WHITE = new Color(BRAND.white), LIME = new Color(BRAND.lime);

/** What a goal was worth: it sets the size of its light. */
export const GOAL_CLASS = { routine: 0, corner: 1, decisive: 2 } as const;
export type GoalClass = (typeof GOAL_CLASS)[keyof typeof GOAL_CLASS];

/** Brushes and budget of the contact recipes. */
export interface Studio {
  solids: SolidField;
  sprites: SpriteField;
  streamers: Streamers;
  dice: Dice;
  /** Multiplies every count: tier of the machine and the wish for calm. */
  density: number;
  /** No flashes, no light running along the frame, small rings. */
  calm: boolean;
}

/**
 * Look of every contact in the game. Pure recipes: what is thrown, where, how hard. Numbers live in tuning.ts.
 * Light belongs to the ball: it is born at its centre and stays within half a metre of it; only the woodwork carries it further.
 */
export class Contacts {
  constructor(private readonly s: Studio) {}

  /** Boot meets ball: a scar in the turf, a few lumps of soil and blades thrown forward, a breath of dust, light around the ball. */
  strike(at: Vec3, dir: Vec3, power: number, perfect: boolean, chip: boolean): void {
    const { dice } = this.s;
    const S = STRIKE;
    const k = chip ? 0.12 : power;
    const flat = Math.hypot(dir.x, dir.z) || 1;
    const fx = dir.x / flat, fz = dir.z / flat;
    this.scar(at.x, at.z, fx, fz, S.scar.halfWidth * (0.8 + 0.5 * k), lerp(S.scar.halfLength, k), SCAR, SPRITE.scar, 0.95);
    for (let i = this.few(lerp(S.clods.count, k)); i > 0; i--) {
      const v = lerp(S.clods.speed, k) * dice.range(0.35, 1), side = dice.spread(0.6);
      this.piece(PIECE.clod, at.x + dice.spread(0.07), 0.03, at.z + dice.spread(0.1), (fx - fz * side) * v, lerp(S.clods.lift, k) * dice.range(0.5, 1), (fz + fx * side) * v,
        dice.range(S.clods.size[0], S.clods.size[1]), S.clods.life, SOIL[i % 3]!);
    }
    for (let i = this.few(lerp(S.blades.count, k)); i > 0; i--) {
      const v = lerp(S.blades.speed, k) * dice.range(0.3, 1), side = dice.spread(1.1);
      this.piece(PIECE.blade, at.x + dice.spread(0.1), 0.03, at.z + dice.spread(0.12), (fx - fz * side) * v, lerp(S.blades.lift, k) * dice.range(0.4, 1), (fz + fx * side) * v,
        dice.range(S.blades.size[0], S.blades.size[1]), S.blades.life, GRASS[i % 3]!, 1.9);
    }
    // The dust leaves low on both sides, never between the camera and the ball.
    for (let i = this.few(lerp(S.dust.count, k)); i > 0; i--) {
      const side = i % 2 === 0 ? 1 : -1, v = dice.range(0.3, 0.9) * (0.5 + k);
      this.dust(at.x - fz * side * 0.12, 0.05, at.z + fx * side * 0.12, -fz * side * v + fx * v * 0.5, dice.range(0.05, 0.3), fx * side * v + fz * v * 0.5,
        S.dust.radius[0], S.dust.radius[1] * dice.range(0.7, 1.1) * (0.6 + 0.5 * k), dice.range(S.dust.life[0], S.dust.life[1]), S.dust.alpha, i);
    }
    if (chip) return;
    const tint = perfect ? LIME : WHITE, light = S.glow.light * (perfect ? 1 : 0.6);
    this.ring(at.x + dir.x * 0.05, at.y + dir.y * 0.05, at.z + dir.z * 0.05, dir.x, dir.y, dir.z, S.ring.from, lerp(S.ring.to, k), S.ring.life, tint, 0.8);
    this.glow(at.x, at.y, at.z, 0.3, lerp(S.glow.to, k), S.glow.life, tint, light);
    this.pool(at.x, at.z, 0.2, lerp(S.glow.to, k), S.glow.life, tint, light * 0.5);
  }

  /** A stride of the run-up. */
  step(at: Vec3, strength: number): void {
    const { dice } = this.s;
    if (strength > 0.5) this.dust(at.x, 0.04, at.z, dice.spread(0.2), 0.12, 0.25, 0.04, 0.08 + 0.09 * strength, 0.34, 0.16 * strength, 0);
    for (let i = this.few(1 + 3 * strength); i > 0; i--) {
      this.piece(PIECE.blade, at.x + dice.spread(0.06), 0.03, at.z + dice.spread(0.08), dice.spread(0.8), dice.range(0.7, 1.7) * strength, dice.range(0.2, 1.4) * strength, dice.range(0.03, 0.05), 0.5, GRASS[i % 3]!, 1.6);
    }
  }

  /** The keeper pushes off: grass leaves against the dive. */
  pushOff(x: number, side: number): void {
    const { dice } = this.s;
    for (let i = this.few(8); i > 0; i--) {
      const soil = i % 4 === 0;
      this.piece(soil ? PIECE.clod : PIECE.blade, x + dice.spread(0.12), 0.03, 0.1 + dice.spread(0.12), -side * dice.range(0.4, 2.2), dice.range(0.8, 1.9), dice.range(-0.2, 1.1),
        soil ? 0.02 : dice.range(0.035, 0.06), 0.55, soil ? SOIL[0]! : GRASS[i % 3]!, 1.7);
    }
    this.dust(x, 0.05, 0.1, -side * 0.6, 0.12, 0.2, 0.06, 0.2, 0.42, 0.2, 0);
  }

  /** The keeper comes down: dust squeezed out along the body, grass, dew and a slide mark. */
  land(at: Vec3, side: number, strength: number): void {
    const { dice } = this.s;
    const L = LAND;
    for (let i = this.few(lerp(L.dust, strength)); i > 0; i--) {
      // The head lies on the side of the dive: the dust comes out by the hips and the legs, low and in front of them.
      const x = -side * dice.range(0.1, 1.1);
      this.dust(at.x + x, 0.05, at.z + 0.22, -side * dice.range(0, 0.5), dice.range(0.02, 0.12), dice.range(0.5, 1.4), 0.06, dice.range(0.14, 0.24) * (0.7 + 0.4 * strength), dice.range(0.4, 0.7), L.alpha, i);
    }
    for (let i = this.few(lerp(L.blades, strength)); i > 0; i--) {
      this.piece(PIECE.blade, at.x + dice.spread(0.7), 0.03, at.z + dice.range(-0.1, 0.3), side * dice.range(-0.4, 2.2), dice.range(0.7, 2) * (0.5 + 0.5 * strength), dice.range(-0.4, 1.5), dice.range(0.035, 0.06), 0.6, GRASS[i % 3]!, 1.8);
    }
    for (let i = this.few(lerp(L.clods, strength)); i > 0; i--) {
      this.piece(PIECE.clod, at.x + dice.spread(0.5), 0.03, at.z + dice.range(0, 0.3), side * dice.range(0.3, 2), dice.range(0.7, 1.6), dice.range(0, 1.2), dice.range(0.012, 0.024), 0.55, SOIL[i % 3]!);
    }
    for (let i = this.few(L.dew * strength); i > 0; i--) this.dew(at.x + dice.spread(0.6), 0.05, at.z + 0.1, side * dice.range(0, 1.6), dice.range(0.8, 2), dice.range(0.2, 1.4), 0.6);
    this.scar(at.x + side * 0.2, at.z + 0.05, side, 0.12, L.skid.halfWidth, lerp(L.skid.halfLength, strength), SKID, SPRITE.skid, 0.62);
  }

  /** The knees of the scorer reach the turf: blades, dew and a little dust open like a fan. */
  slide(at: Vec3): void {
    const { dice } = this.s;
    for (let i = this.few(SLIDE.blades); i > 0; i--) {
      const a = dice.range(0, 6.28), v = dice.range(0.8, 2.6);
      this.piece(PIECE.blade, at.x + dice.spread(0.25), 0.03, at.z + dice.spread(0.25), Math.cos(a) * v, dice.range(0.8, 2), Math.sin(a) * v, dice.range(0.035, 0.06), 0.6, GRASS[i % 3]!, 1.8);
    }
    for (let i = this.few(SLIDE.dew); i > 0; i--) { const a = i * 2.4, v = dice.range(1, 2.8); this.dew(at.x, 0.05, at.z, Math.cos(a) * v, dice.range(0.8, 2.2), Math.sin(a) * v, 0.8); }
    for (let i = this.few(SLIDE.dust); i > 0; i--) { const a = i * 1.7; this.dust(at.x, 0.05, at.z, Math.cos(a) * 0.9, 0.06, Math.sin(a) * 0.9, 0.06, 0.2, 0.5, 0.16, i); }
  }

  /** Ball on glove, body or boot of the keeper. `at` is the centre of the ball at that instant. */
  touch(at: Vec3, kind: TouchKind, force: number): void {
    const { dice } = this.s;
    const T = TOUCH[kind];
    const g = 0.75 + 0.35 * force;
    this.ring(at.x, at.y, at.z, 0, 0, 1, 0.16, T.ring * g, TOUCH_TIME.ring, WHITE, 0.9);
    this.glow(at.x, at.y, at.z, 0.26, T.glow * g, TOUCH_TIME.glow, WHITE, 1);
    for (let i = this.n(T.sparks * g); i > 0; i--) {
      const a = dice.range(0, 6.28), v = dice.range(...TOUCH_TIME.speed) * g;
      this.spark(at.x + Math.cos(a) * 0.14, at.y + Math.sin(a) * 0.14, at.z, Math.cos(a) * v, Math.sin(a) * v, dice.range(0.2, 2), 0.011, 0.06, dice.range(...TOUCH_TIME.sparks), WHITE, 1.5, 3.5, 4);
    }
    for (let i = this.few(T.drops); i > 0; i--) {
      const a = dice.range(0, 6.28), v = dice.range(1.2, 3.2) * g;
      this.dew(at.x + Math.cos(a) * 0.15, at.y + Math.sin(a) * 0.15, at.z, Math.cos(a) * v, Math.sin(a) * v + 0.6, dice.range(-0.4, 1.4), 0.8);
    }
    if (kind === 'feet') for (let i = this.few(6); i > 0; i--) this.piece(PIECE.blade, at.x + dice.spread(0.15), 0.03, at.z, dice.spread(1.5), dice.range(0.8, 1.8), dice.range(0, 1.5), 0.05, 0.6, GRASS[i % 3]!, 1.8);
  }

  /** Woodwork: a blow that rings. Paint flakes, white sparks and a shiver of light running away along the tube. */
  post(at: Vec3, part: GoalPart, force: number): void {
    const { dice } = this.s;
    const P = POST;
    const bar = part === 'bar';
    const px = bar ? at.x : (part === 'postL' ? -1 : 1) * (GOAL.halfWidth + GOAL.postRadius);
    const py = bar ? GOAL.height + GOAL.postRadius : at.y;
    this.ring(at.x, at.y, at.z + 0.05, 0, 0, 1, P.ring.from, lerp(P.ring.to, force), P.ring.life, WHITE, 0.85);
    this.glow(at.x, at.y, at.z, 0.28, lerp(P.glow.to, force), P.glow.life, WHITE, 1.4);
    for (const way of [1, -1]) this.runner(px, py, bar ? way : 0, bar ? 0 : way, P.runner.halfWidth, P.runner.length, P.runner.life, WHITE, P.runner.light);
    for (let i = this.n(lerp(P.sparks, force)); i > 0; i--) {
      const a = dice.range(0, 6.28), v = dice.range(1.8, 6) * (0.6 + 0.5 * force);
      this.spark(at.x, at.y, at.z, Math.cos(a) * v, Math.sin(a) * v + 0.8, dice.range(0.2, 3.4), 0.01, 0.055, dice.range(0.2, 0.45), WHITE, 1.7, 2.5, 9.8);
    }
    for (let i = this.few(lerp(P.flakes, force)); i > 0; i--) {
      this.piece(PIECE.flake, at.x + dice.spread(0.06), at.y + dice.spread(0.06), at.z, dice.spread(1.6), dice.range(0.2, 2), dice.range(0.2, 2.2), dice.range(0.014, 0.03), dice.range(0.6, 0.9), WHITE, 1.4);
    }
    // The shake reaches the dew hanging from the bar.
    for (let i = this.few(P.dew * (0.5 + 0.5 * force)); i > 0; i--) {
      const x = bar ? at.x + dice.spread(1.2) : px - Math.sign(px) * dice.range(0, 0.9);
      if (Math.abs(x) < GOAL.halfWidth) this.dew(x, GOAL.height - 0.02, dice.spread(0.04), dice.spread(0.12), -0.1, dice.spread(0.12), 0.6);
    }
  }

  /** The net swallows the ball: the cords it hits let go of their dew, which falls. */
  net(at: Vec3, force: number): void {
    const { dice } = this.s;
    for (let i = this.few(lerp(NET.dew, force)); i > 0; i--) {
      const a = i * 2.39996 + dice.spread(0.3), r = lerp(NET.reach, Math.sqrt(dice.next()));
      const y = at.y + Math.sin(a) * r * 0.7;
      if (y > 0.1) this.dew(at.x + Math.cos(a) * r, Math.min(y, GOAL.height), at.z + dice.spread(0.08), Math.cos(a) * 0.3, dice.range(-0.6, 0.1), dice.range(-0.3, 0.2), NET.light);
    }
  }

  /**
   * The whole ball is over the line at `at`. The light opens at its centre and jumps to the woodwork, which carries it away: along
   * the bar above the ball in a routine goal, down the post too in a top corner, around the whole frame when it wins the match.
   */
  goal(at: Vec3, worth: GoalClass, perfect: boolean): void {
    const { dice } = this.s;
    const G = GOAL_HIT, F = G.frame;
    const tint = worth > 0 ? LIME : WHITE, side = at.x >= 0 ? 1 : -1;
    this.ring(at.x, at.y, at.z, 0, 0, 1, 0.17, G.ring[worth], G.life[worth], WHITE, 0.85);
    this.glow(at.x, at.y, at.z, 0.32, G.glow[worth], G.life[worth], tint, G.light[worth] * (perfect || worth > 0 ? 1 : 0.8));
    const post = GOAL.halfWidth + GOAL.postRadius, bar = GOAL.height + GOAL.postRadius;
    const run = (x: number, y: number, dx: number, dy: number, length: number): void => this.runner(x, y, dx, dy, F.halfWidth, length, F.life[worth], tint, F.light[worth]);
    for (const way of [1, -1]) run(worth > 0 ? side * post : at.x, bar, way, 0, F.length[worth]);
    if (worth > 0) run(side * post, bar, 0, -1, bar);
    else run(side * post, at.y, 0, 1, F.length[0]);
    if (worth === GOAL_CLASS.decisive) run(-side * post, bar, 0, -1, bar);
    for (let i = this.n(G.sparks[worth]); i > 0 && G.sparks[worth] > 0; i--) {
      const a = i * 2.39996, v = dice.range(G.speed[0], G.speed[1]);
      this.spark(at.x, at.y, at.z, Math.cos(a) * v, Math.sin(a) * v + 0.6, dice.range(0.3, 2.6), 0.011, 0.06, dice.range(0.22, 0.5), i % 3 === 0 ? WHITE : LIME, 1.7, 3, 7);
    }
  }

  /** The ball bounces on the grass. */
  bounce(at: Vec3, force: number): void {
    const { dice } = this.s;
    for (let i = this.few(2 + 5 * force); i > 0; i--) this.piece(PIECE.blade, at.x + dice.spread(0.08), 0.03, at.z + dice.spread(0.08), dice.spread(1.3), dice.range(0.6, 1.7), dice.spread(1.3), dice.range(0.03, 0.05), 0.55, GRASS[i % 3]!, 1.8);
    if (force > 0.35) this.dust(at.x, 0.05, at.z, 0, 0.12, 0, 0.05, 0.18, 0.4, 0.14, 1);
  }

  /** The ball is gone into the dock: a crown of water, and two rings that open on the surface. */
  splash(at: Vec3, force: number): void {
    const { dice } = this.s;
    const y = at.y + 0.04;
    for (let i = this.few(14 + 22 * force); i > 0; i--) {
      const a = dice.next() * Math.PI * 2, out = dice.range(0.4, 1.7);
      this.spark(at.x, y, at.z, Math.cos(a) * out, dice.range(2.2, 4.6) * (0.6 + 0.4 * force), Math.sin(a) * out, 0.02, 0.045, dice.range(0.5, 0.9), WATER, 0.9, 0.7, 9.8);
    }
    this.ring(at.x, y, at.z, 0, 1, 0, 0.1, 1.1, 0.7, WATER, 0.7);
    this.ring(at.x, y, at.z, 0, 1, 0, 0.05, 1.9, 1.2, WATER, 0.4);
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
      const d = lerp(PARTY.rain.depth, Math.pow(dice.next(), 0.6));
      // Close to the lens paper stays in the outer thirds: the face of the hero is in the middle.
      const across = d < 8.5 ? (i % 2 === 0 ? 1 : -1) * dice.range(0.6, 1.1) : dice.spread(1), side = across * (0.4 + d * half * camera.aspect * 1.1);
      const mid = camera.position.y + rise * d, top = mid + d * half;
      const y = fill ? dice.range(Math.max(0.3, mid - d * half * 0.6), top + 1) : top + dice.range(0.1, 1.4);
      this.paper(camera.position.x + fx * d - fz * side, Math.max(0.3, y), camera.position.z + fz * d + fx * side, dice.spread(0.6), dice.range(-1.2, 0), dice.spread(0.6), dice.range(2.6, 4), i % 7 === 0 ? WHITE : i % 3 === 0 ? b : a);
    }
  }

  /** A shell opens in the sky. */
  shell(x: number, y: number, z: number, tint: Color): void {
    const { dice, sprites } = this.s;
    const count = Math.max(18, Math.round(sprites.capacity * PARTY.shells.share));
    const speed = dice.range(5.5, 8);
    this.glow(x, y, z, 0.2, 0.9, 0.12, WHITE, 1.6);
    for (let i = 0; i < count; i++) {
      // Even directions over a sphere; every fourth spark is white and flies further, like a heart.
      const h = 1 - (2 * (i + 0.5)) / count, r = Math.sqrt(1 - h * h), a = i * 2.39996, v = speed * (i % 4 === 0 ? 1.12 : dice.range(0.8, 1));
      this.spark(x, y, z, r * Math.cos(a) * v, h * v, r * Math.sin(a) * v, 0.03, 0.17, dice.range(PARTY.shells.life[0], PARTY.shells.life[1]), i % 4 === 0 ? WHITE : tint, 3.4, 1.7, 2.6);
    }
  }

  // ── Brushes ──

  /** Many: follows the tier of the machine. */
  private n(count: number): number { return Math.max(1, Math.round(count * this.s.density)); }
  /** Matter that is counted, not poured: a strong machine throws no more of it. */
  private few(count: number): number { return Math.max(1, Math.round(count * Math.min(1, this.s.density))); }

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
    p.piece = PIECE.stroke; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.size = dice.range(PARTY.paper[0], PARTY.paper[1]); p.life = dice.range(4.2, 6.2);
    // Terminal speed is gravity / drag: paper sinks at 1.2 to 2 m/s.
    p.drag = drag; p.gravity = drag * dice.range(1.2, 2); p.foil = 1; p.flutter = dice.range(0.05, 0.3); p.spin = dice.spread(7); p.seed = dice.next();
    p.tint.copy(tint);
    solids.add();
  }

  private dust(x: number, y: number, z: number, vx: number, vy: number, vz: number, a: number, b: number, life: number, alpha: number, shade: number): void {
    const p = this.s.sprites.spec;
    p.kind = SPRITE.puff; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.a = a; p.b = b; p.life = life; p.alpha = alpha;
    p.drag = 3.4; p.gravity = -0.06; p.glow = 0; p.impact = false; p.angle = this.s.dice.next(); p.tint.copy(DUST[shade % 2]!);
    this.s.sprites.add();
  }

  private spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, halfWidth: number, seconds: number, life: number, tint: Color, light: number, drag: number, gravity: number): void {
    const p = this.s.sprites.spec;
    p.kind = SPRITE.spark; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.a = halfWidth; p.b = seconds; p.life = life; p.alpha = Math.min(1, light);
    p.drag = drag; p.gravity = gravity; p.glow = 1; p.impact = false; p.angle = 0; p.tint.copy(tint).multiplyScalar(Math.max(1, light));
    this.s.sprites.add();
  }

  /** Water: a fine thread that follows its fall, never a dot. */
  private dew(x: number, y: number, z: number, vx: number, vy: number, vz: number, light: number): void {
    this.spark(x, y, z, vx, vy, vz, 0.0045, 0.035, this.s.dice.range(0.3, 0.5), WATER, light, 0.7, 9.8);
  }

  private ring(x: number, y: number, z: number, nx: number, ny: number, nz: number, a: number, b: number, life: number, tint: Color, alpha: number): void {
    if (this.s.calm) { alpha *= 0.4; b = a + (b - a) * 0.5; }
    const p = this.s.sprites.spec;
    p.kind = SPRITE.ring; p.x = x; p.y = y; p.z = z; p.vx = nx; p.vy = ny; p.vz = nz; p.a = a; p.b = b; p.life = life; p.alpha = alpha;
    p.drag = 1; p.gravity = 0; p.glow = 0.5; p.impact = true; p.angle = this.s.dice.next(); p.tint.copy(tint).multiplyScalar(1.15);
    this.s.sprites.add();
  }

  /** Soft light around a point, facing the lens. */
  private glow(x: number, y: number, z: number, a: number, b: number, life: number, tint: Color, light: number): void { this.lamp(x, y, z, 0, a, b, life, tint, light); }
  /** The same light lying on the grass. */
  private pool(x: number, z: number, a: number, b: number, life: number, tint: Color, light: number): void { this.lamp(x, 0.02, z, 1, a, b, life, tint, light); }
  private lamp(x: number, y: number, z: number, up: number, a: number, b: number, life: number, tint: Color, light: number): void {
    if (this.s.calm) return;
    const p = this.s.sprites.spec;
    p.kind = SPRITE.glow; p.x = x; p.y = y; p.z = z; p.vx = 0; p.vy = up; p.vz = 0; p.a = a; p.b = b; p.life = life; p.alpha = 1;
    p.drag = 1; p.gravity = 0; p.glow = 0.9; p.impact = true; p.angle = this.s.dice.next(); p.tint.copy(tint).multiplyScalar(light);
    this.s.sprites.add();
  }

  /** Light on the woodwork, from a point of a tube in the direction (dx, dy). It stops where the tube ends. */
  private runner(x: number, y: number, dx: number, dy: number, halfWidth: number, length: number, life: number, tint: Color, light: number): void {
    if (this.s.calm) return;
    const room = dx !== 0 ? GOAL.halfWidth + GOAL.postRadius - x * dx : dy > 0 ? GOAL.height + GOAL.postRadius - y : y;
    if (room < 0.15) return;
    const p = this.s.sprites.spec;
    p.kind = SPRITE.runner; p.x = x; p.y = y; p.z = GOAL.postRadius + 0.012; p.vx = dx; p.vy = dy; p.vz = 0; p.a = halfWidth; p.b = Math.min(length, room); p.life = life; p.alpha = 1;
    p.drag = 1; p.gravity = 0; p.glow = 0.9; p.impact = true; p.angle = 0; p.tint.copy(tint).multiplyScalar(light);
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
