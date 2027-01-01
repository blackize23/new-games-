import type { BallState, KeeperSkill, KeeperState, TouchKind, Vec2, Vec3 } from '../core/contracts';
import { BALL, GOAL } from '../core/constants';
import type { BodyHit, BodyResponse, MovingCapsule } from '../physics/BallSim';
import { predictCrossing } from '../physics/ballistics';
import { clamp, damp, lerp, put3, set3, smoothstep } from './math';
import type { Rng } from './rng';
import { scaled } from './skills';
import { TUNING } from './tuning';

/** Knobs a controller profile may change. Never information, only body. */
export interface KeeperModelOptions {
  /** Extra in-flight hand correction in metres (human assistance). */
  adjustBonus: number;
  /** 0..1 share of the arm and launch speed actually used (AI difficulty). */
  reachUse: number;
  /** Longest time the crouch waits for a ball that is still far away, seconds. Default 0: the dive leaves when it is told to. */
  patience?: number;
  /** What a right reading is worth (TUNING.assist.read). Without it the body goes exactly where it was told. */
  read?: Readonly<{ near: number; far: number; height: number; blind: number }>;
}

const K = TUNING.keeper;
const G = 9.81;
/** Index of each capsule inside `KeeperModel.capsules`. */
export const KEEPER_PART = { gloves: 0, forearmL: 1, forearmR: 2, torso: 3, head: 4, legL: 5, legR: 6 } as const;
const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const IGNORE: BodyResponse = { type: 'ignore' };
const HOLD: BodyResponse = { type: 'hold' };

/** Result of a contact, for events and outcome logic. */
export interface KeeperTouch { kind: TouchKind; pos: Vec3; speed: number }

/**
 * The goalkeeper's body: shuffle, crouch, ballistic dive, stretch, landing, and what happens when the ball meets a glove
 * or a limb. A save exists only if one of these capsules meets the simulated ball.
 */
export class KeeperModel {
  /** Capsules swept by the ball simulation. */
  readonly capsules: MovingCapsule[];
  private axis = 0;
  /** Desired glove midpoint at full extension. */
  private readonly goal: Vec2 = { x: 0, y: 0 };
  private readonly armTo: Vec3 = vec();
  private readonly take: Vec3 = vec();
  private readonly adj: Vec2 = { x: 0, y: 0 };
  private readonly gripOffset: Vec3 = vec();
  private readonly bodyUp: Vec2 = { x: 0, y: 1 };
  private side = 0;
  /** 0 = central block, 1 = full lateral dive. */
  private lateral = 0;
  private kick = 0;
  private footX = 0;
  private vx = 0;
  private vy = 0;
  private extTime = 0.3;
  private hold01 = 0;
  /** How far in front of the line a held ball has been taken. */
  private forth = 0;
  /** Seconds the crouch has waited for the ball. */
  private waited = 0;
  /** 0..1: how right the chosen spot was when the ball could be seen. */
  private sure = 1;
  /** Where the ball will cross the line. */
  private readonly comes: Vec2 = { x: 0, y: 0 };
  private sinceHit = 1;
  private readonly arm: number;
  private readonly launch: number;
  private readonly adjustMax: number;
  private readonly adjustSpeed: number;
  private readonly catchSpeed: number;
  /** Strength of the hands around 1. */
  private readonly strength: number;
  private readonly gloveSpan: number;

  constructor(readonly state: KeeperState, skill: KeeperSkill, private readonly rng: Rng, private readonly o: KeeperModelOptions) {
    const S = TUNING.skill;
    const glove = scaled(skill.reach, S.reach.glove);
    this.arm = K.arm * scaled(skill.reach, S.reach.arm) * lerp(0.86, 1, o.reachUse);
    this.launch = K.launch * scaled(skill.reach, S.reach.launch) * lerp(0.8, 1, o.reachUse);
    this.adjustMax = K.adjust * scaled(skill.reach, S.reach.stretch) * scaled(skill.reflexes, S.reflexes.correction) + o.adjustBonus;
    this.adjustSpeed = K.adjustSpeed * scaled(skill.reflexes, S.reflexes.hands);
    this.catchSpeed = K.catchSpeed * scaled(skill.reflexes, S.reflexes.grip);
    this.strength = scaled(skill.reflexes, S.reflexes.strength);
    this.gloveSpan = K.gloveHalfSpan * glove;
    const cap = (radius: number, tag: string): MovingCapsule => ({ a: vec(), b: vec(), prevA: vec(), prevB: vec(), radius, tag });
    this.capsules = [
      cap(K.gloveRadius * glove, 'gloves'), cap(K.forearmRadius, 'forearm'), cap(K.forearmRadius, 'forearm'),
      cap(K.torsoRadius, 'torso'), cap(K.headRadius, 'head'), cap(K.legRadius, 'legs'), cap(K.legRadius, 'legs'),
    ];
    this.placeCapsules();
    this.syncPrevious();
  }

  /** -1..1 along +X. Ignored once the dive has started. */
  shuffle(axis: number): void { this.axis = clamp(axis, -1, 1); }

  /** Commit to a dive. Returns false when already committed. */
  dive(target: Vec2): boolean {
    const s = this.state;
    if (s.phase !== 'set') return false;
    this.goal.x = clamp(target.x, -GOAL.halfWidth + 0.08, GOAL.halfWidth - 0.08);
    this.goal.y = clamp(target.y, 0.14, GOAL.height + 0.02);
    s.target = { x: this.goal.x, y: this.goal.y };
    this.shape();
    this.enter('load');
    return true;
  }

  /** Kind of save that the desired spot asks for: side, block or dive, foot. */
  private shape(): void {
    const dx = this.goal.x - this.state.x;
    this.side = dx === 0 ? 0 : Math.sign(dx);
    this.lateral = smoothstep(K.central[0], K.central[1], Math.abs(dx));
    this.kick = this.goal.y < 0.6 ? smoothstep(0.25, 0.6, Math.abs(dx)) * (1 - this.lateral) : 0;
  }

  /** Advance the body. `ball` is what the keeper can see; pass null before the strike. */
  step(dt: number, ball: BallState | null): void {
    const s = this.state;
    this.syncPrevious();
    s.t += dt;
    this.sinceHit += dt;
    if (s.phase === 'set') this.stepSet(dt);
    else if (s.phase === 'load' && s.t >= TUNING.dive.load) {
      if (this.waits(ball)) { this.waited += dt; s.t = TUNING.dive.load; } else { this.look(ball); this.takeOff(); }
    }
    if (s.phase === 'load') this.stepLoad();
    else if (s.phase === 'dive') this.stepDive(dt);
    else if (s.phase !== 'set') this.stepGround(dt);
    this.reachForBall(dt, ball);
    if (s.holding) this.cradle(dt);
    this.placeCapsules();
  }

  /** World position of a held ball. */
  gripPoint(out: Vec3): void {
    const h = this.state.hands;
    out.x = h.x + this.gripOffset.x;
    out.y = Math.max(BALL.radius, h.y + this.gripOffset.y);
    out.z = Math.max(BALL.radius + 0.02, h.z + this.gripOffset.z);
  }

  /**
   * Decide what a contact does: catch, parry, fingertips, body or feet, from the simulated offset and speed plus skill.
   * `touch` is filled for the caller; its kind is stored in the state by the caller's rules.
   */
  respond(hit: BodyHit, ballPos: Vec3, touch: KeeperTouch): BodyResponse {
    const s = this.state;
    if (s.holding || this.sinceHit < 0.04) return IGNORE;
    this.sinceHit = 0;
    const n = hit.normal, v = hit.ballVel, b = hit.bodyVel;
    const speed = Math.hypot(v.x - b.x, v.y - b.y, v.z - b.z);
    set3(touch.pos, hit.pos);
    touch.speed = speed;
    const luck = this.rng.gauss();
    const roll = this.rng.next();
    const gloves = hit.tag === 'gloves';
    const stretched = s.extend * this.lateral;
    const catchable = this.catchSpeed * (1 - 0.24 * stretched) + luck * 1.2;
    const chestBlock = hit.tag === 'torso' && stretched < 0.4 && s.phase !== 'land' && s.phase !== 'down';
    if ((gloves && hit.offset < K.catchOffset && speed < catchable) || (chestBlock && hit.offset < 0.55 && speed < catchable * 0.8)) {
      touch.kind = 'catch';
      s.holding = true;
      put3(this.gripOffset, ballPos.x - s.hands.x, ballPos.y - s.hands.y, ballPos.z - s.hands.z);
      return HOLD;
    }
    const into = v.x * n.x + v.y * n.y + v.z * n.z;
    const out: Vec3 = { x: 0, y: 0, z: 0 };
    // Outward = away from the centre of the goal: where a keeper is taught to send it.
    const outward = Math.abs(ballPos.x) > 0.5 ? Math.sign(ballPos.x) : this.side || (roll < 0.5 ? -1 : 1);
    if (gloves && hit.offset > K.fingertipOffset) {
      touch.kind = 'fingertip';
      const graze = clamp((hit.offset - K.fingertipOffset) / (1 - K.fingertipOffset), 0, 1);
      const strength = this.strength + luck * 0.08;
      const keep = clamp(lerp(0.12, 0.86, graze * graze) / strength, 0.05, 0.9);
      const push = lerp(6.5, 3.2, graze) * strength;
      out.x = v.x * keep + n.x * push + outward * 1.6;
      out.y = v.y * keep + Math.max(0, n.y) * push + 1.1;
      out.z = v.z * keep + Math.max(0, n.z) * push * 0.5;
      return { type: 'deflect', velocity: out };
    }
    const legs = hit.tag === 'legs';
    touch.kind = gloves || hit.tag === 'forearm' ? 'parry' : legs ? 'feet' : 'body';
    const bounce = legs ? 0.42 : gloves ? 0.3 : 0.34;
    const j = Math.min(0, into) * (1 + bounce);
    out.x = (v.x - j * n.x) * 0.62 + b.x * 0.25;
    out.y = (v.y - j * n.y) * 0.62 + Math.max(0, b.y) * 0.2;
    out.z = (v.z - j * n.z) * 0.62;
    if (touch.kind === 'parry') {
      out.x += outward * lerp(2.2, 4.4, roll);
      out.y += lerp(0.6, 2.6, 1 - roll);
    }
    // A square contact always kills the shot; the harder the ball, the easier it squirts goalwards off a hand or a leg that is not behind it.
    const [slow, fast] = K.burst.speed;
    const solid = lerp(K.burst.offset[0], K.burst.offset[1], clamp((speed / this.strength - slow) / (fast - slow), 0, 1));
    const glance = hit.offset > solid && speed > slow;
    if (!glance) out.z = Math.max(out.z, lerp(2.6, 5.2, clamp(speed / 30, 0, 1)));
    return { type: 'deflect', velocity: out };
  }

  private enter(phase: KeeperState['phase']): void { this.state.phase = phase; this.state.t = 0; }

  private stepSet(dt: number): void {
    const s = this.state;
    const want = this.axis * K.shuffleSpeed;
    s.vx += clamp(want - s.vx, -K.shuffleAccel * dt, K.shuffleAccel * dt);
    s.x = clamp(s.x + s.vx * dt, -K.shuffleRange, K.shuffleRange);
    if (Math.abs(s.x) >= K.shuffleRange && s.vx * s.x > 0) s.vx = 0;
    this.footX = s.x;
    const lean = s.vx * 0.04;
    put3(s.chest, s.x + lean, K.stance.chestY, K.stance.chestZ);
    put3(s.hands, s.x + lean * 1.6, K.stance.handY, K.stance.handZ);
  }

  private stepLoad(): void {
    const s = this.state;
    const k = smoothstep(0, TUNING.dive.load, s.t);
    s.vx = 0;
    const shift = Math.min(K.loadShift, Math.abs(this.goal.x - this.footX) * 0.5) * this.side;
    put3(s.chest, this.footX + shift * k, K.stance.chestY - 0.12 * k, K.stance.chestZ);
    put3(s.hands, s.chest.x + shift * 0.4 * k, lerp(K.stance.handY, K.stance.handY - 0.04, k), K.stance.handZ - 0.04 * k);
    s.extend = 0.06 * k;
  }

  /** Seconds from take-off to full stretch for the desired spot. */
  get stretch(): number { return TUNING.dive.load + this.flight(); }

  private flight(): number {
    return TUNING.dive.extendTime * lerp(K.nearExtend, 1, clamp(Math.abs(this.goal.x - this.state.chest.x) / K.fullWidth, 0, 1));
  }

  /**
   * Coiled and going nowhere yet: the ball would arrive after the stretch. Patience has an end, and then an early dive is an early
   * dive. Once the ball flies, only who reads it right can hold his legs; who does not goes at once.
   */
  private waits(ball: BallState | null): boolean {
    const patience = this.o.patience ?? 0;
    if (this.waited >= patience) return false;
    if (!ball) return true;
    if (ball.held || ball.vel.z > -1) return false;
    if (this.o.read && this.waited >= patience * this.reading(ball)) return false;
    return (ball.pos.z - K.stance.handZ) / -ball.vel.z > this.flight() + K.early;
  }

  /**
   * The eyes meet the ball at take-off. Whoever chose nearly the right spot has it in front of him and the whole body goes for it;
   * whoever is looking elsewhere flies where he said, and his hands hardly find it.
   */
  private look(ball: BallState | null): void {
    if (!this.o.read) return;
    this.sure = this.reading(ball);
    if (this.sure === 0) return;
    this.goal.x = lerp(this.goal.x, this.comes.x, this.sure);
    this.goal.y = lerp(this.goal.y, this.comes.y, this.sure);
    this.shape();
  }

  /** How right the chosen spot is, 0..1, for the ball that is flying. Leaves in `comes` where it will cross. */
  private reading(ball: BallState | null): number {
    const R = this.o.read;
    const seen = R && ball && !ball.held ? predictCrossing(ball.pos, ball.vel, ball.spin) : null;
    if (!R || !seen) return 0;
    this.comes.x = clamp(seen.at.x, -GOAL.halfWidth + 0.08, GOAL.halfWidth - 0.08);
    this.comes.y = clamp(seen.at.y, BALL.radius, GOAL.height + 0.02);
    return 1 - smoothstep(R.near, R.far, Math.hypot(this.comes.x - this.goal.x, (this.comes.y - this.goal.y) * R.height));
  }

  private takeOff(): void {
    const s = this.state;
    this.extTime = this.flight();
    this.enter('dive');
    set3(this.take, s.chest);
    const dx = this.goal.x - s.chest.x;
    const far = Math.abs(dx);
    const T = this.extTime;
    const h = this.goal.y;
    // Lateral dive: chest under and inside the hands. Central save: chest stays home, hands go to the ball.
    const latY = 0.24 + 0.6 * h;
    const latX = Math.max(0, far - Math.sqrt(Math.max(0.05, this.arm * this.arm - (h - latY) * (h - latY))));
    const cenY = h > 1.5 ? Math.max(1.0, h - 0.74) : lerp(0.6, 1.0, clamp(h / 1.2, 0, 1));
    const cenX = far * 0.66;
    const cy = lerp(cenY, latY, this.lateral);
    const cx = lerp(cenX, latX, this.lateral);
    const speed = Math.min(cx / (T + 0.6 * K.drift * this.lateral), this.launch);
    this.vx = this.side * speed;
    this.vy = Math.min((cy - s.chest.y) / T + 0.5 * G * T, K.launchUpMax);
    const endX = s.chest.x + this.side * speed * (T + 0.6 * K.drift * this.lateral);
    const endY = s.chest.y + this.vy * T - 0.5 * G * T * T;
    // When the body falls short the arms stretch towards the target, never beyond their length.
    let ax = this.goal.x - endX;
    let ay = h - endY;
    const l = Math.hypot(ax, ay);
    if (l > this.arm) { ax *= this.arm / l; ay *= this.arm / l; }
    put3(this.armTo, ax, ay, lerp(0.34, 0.16, this.lateral));
  }

  private stepDive(dt: number): void {
    const s = this.state;
    const T = this.extTime;
    const t = s.t;
    const over = Math.max(0, t - T);
    const travel = this.vx * (Math.min(t, T) + K.drift * (1 - Math.exp(-over / K.drift)));
    const limit = GOAL.halfWidth - 0.22;
    const cy = this.take.y + this.vy * t - 0.5 * G * t * t;
    const floor = lerp(Math.min(0.92, this.take.y + this.vy * T - 0.5 * G * T * T), 0.28, this.lateral);
    const u = clamp(t / T, 0, 1);
    s.extend = 0.06 + 0.94 * (1 - Math.pow(1 - u, 1.7));
    s.chest.x = clamp(this.take.x + travel, -limit, limit);
    s.chest.y = t > T ? Math.max(cy, floor) : Math.max(cy, 0.28);
    // With the ball in his gloves the arms come down with the body.
    if (s.holding) this.lowerArms(damp(dt, K.hold.lower) * this.lateral);
    this.handsFromChest(s.extend);
    this.bodyLine(dt, s.extend);
    if (t >= T && s.chest.y <= floor + 1e-6) this.enter('land');
  }

  private stepGround(dt: number): void {
    const s = this.state;
    if (s.phase === 'land' && s.t >= TUNING.dive.landTime) this.enter('down');
    this.vx *= Math.exp(-dt / 0.09);
    const limit = GOAL.halfWidth - 0.22;
    s.chest.x = clamp(s.chest.x + this.vx * 0.12 * dt, -limit, limit);
    // A central save never leaves the keeper sitting: they stay up as a wall. A side dive ends on the turf.
    const rest = lerp(this.goal.y < 0.5 ? 0.7 : 0.95, 0.25, this.lateral);
    s.chest.y += (rest - s.chest.y) * damp(dt, 0.1);
    // Arms fall along the turf after a side dive, or fold in front of the body after a central save.
    this.lowerArms(damp(dt, 0.12));
    this.handsFromChest(1);
    this.bodyLine(dt, 1);
  }

  private lowerArms(k: number): void {
    this.armTo.x += (this.side * this.lateral * this.arm * 0.9 - this.armTo.x) * k;
    this.armTo.y += (lerp(-0.08, -0.06, this.lateral) - this.armTo.y) * k;
  }

  private handsFromChest(e: number): void {
    const s = this.state;
    const S = K.stance;
    s.hands.x = s.chest.x + this.armTo.x * e;
    s.hands.y = Math.max(0.1, s.chest.y + lerp(S.handY - S.chestY, this.armTo.y, e));
    s.hands.z = s.chest.z + lerp(S.handZ - S.chestZ, this.armTo.z, e);
  }

  private bodyLine(dt: number, e: number): void {
    // Direction pelvis → shoulders: upright at take-off, along the stretch when flying.
    const l = Math.hypot(this.armTo.x, this.armTo.y) || 1;
    const k = e * this.lateral;
    const wx = lerp(0, this.armTo.x / l, k);
    const wy = Math.max(0.04, lerp(1, this.armTo.y / l, k));
    const f = damp(dt, 0.05);
    this.bodyUp.x += (wx - this.bodyUp.x) * f;
    this.bodyUp.y += (wy - this.bodyUp.y) * f;
  }

  /** Last-moment hand correction towards the ball the keeper sees, limited in size, speed and arm length. */
  private reachForBall(dt: number, ball: BallState | null): void {
    const s = this.state;
    let wx = 0;
    let wy = 0;
    if (s.holding) { this.adj.x *= 1 - damp(dt, 0.2); this.adj.y *= 1 - damp(dt, 0.2); }
    else {
      if (ball && !ball.held && ball.vel.z < -2 && ball.pos.z > s.hands.z - 0.1) {
        const eta = (ball.pos.z - s.hands.z) / -ball.vel.z;
        if (eta < K.adjustWindow) {
          const bx = ball.pos.x + ball.vel.x * eta - s.hands.x;
          const by = Math.max(BALL.radius, ball.pos.y + ball.vel.y * eta - 0.5 * G * eta * eta) - s.hands.y;
          const max = this.adjustMax * lerp(this.o.read?.blind ?? 1, 1, this.sure) * (s.phase === 'set' ? K.adjustSet : s.phase === 'down' ? lerp(K.adjustSet, 0.4, this.lateral) : 1);
          const d = Math.hypot(bx, by);
          // Out of reach: the arm still goes for it, it just does not get there.
          const k = d > max ? max / d : 1;
          wx = bx * k;
          wy = by * k;
        }
      }
      const dx = wx - this.adj.x;
      const dy = wy - this.adj.y;
      const d = Math.hypot(dx, dy);
      const step = this.adjustSpeed * dt;
      const k = d > step ? step / d : 1;
      this.adj.x += dx * k;
      this.adj.y += dy * k;
    }
    let hx = s.hands.x + this.adj.x - s.chest.x;
    let hy = s.hands.y + this.adj.y - s.chest.y;
    const l = Math.hypot(hx, hy);
    const max = this.arm + 0.03;
    if (l > max) { hx *= max / l; hy *= max / l; }
    s.hands.x = clamp(s.chest.x + hx, -GOAL.halfWidth - 0.05, GOAL.halfWidth + 0.05);
    s.hands.y = clamp(s.chest.y + hy, 0.1, GOAL.height + 0.12);
  }

  /** Bring a caught ball into the chest. */
  private cradle(dt: number): void {
    const s = this.state, H = K.hold;
    // In the air the arms stay long: a side dive only folds round the ball once he is down.
    const flying = s.phase === 'dive' ? this.lateral : 0;
    this.hold01 = Math.min(1, this.hold01 + (dt / H.fold) * (1 - flying));
    this.forth += (H.forth * this.lateral - this.forth) * damp(dt, H.forthTime);
    const e = smoothstep(0, 1, this.hold01);
    s.hands.x = lerp(s.hands.x, s.chest.x + this.bodyUp.x * 0.12, e);
    s.hands.y = Math.max(0.16, lerp(s.hands.y, s.chest.y + 0.02, e));
    s.hands.z = lerp(s.hands.z, s.chest.z + H.front, e) + this.forth;
    const k = damp(dt, 0.07);
    this.gripOffset.x += (0 - this.gripOffset.x) * k;
    this.gripOffset.y += (0 - this.gripOffset.y) * k;
    this.gripOffset.z += (0.1 - this.gripOffset.z) * k;
  }

  private syncPrevious(): void {
    for (const c of this.capsules) { set3(c.prevA, c.a); set3(c.prevB, c.b); }
  }

  private placeCapsules(): void {
    const s = this.state;
    const c = this.capsules;
    const ux = this.bodyUp.x, uy = this.bodyUp.y;
    const ul = Math.hypot(ux, uy) || 1;
    const bx = ux / ul, by = uy / ul;
    const h = s.hands, ch = s.chest;
    // Gloves side by side across the arm direction: stacked in a side dive, level overhead.
    let ax = h.x - ch.x, ay = h.y - ch.y;
    const al = Math.hypot(ax, ay);
    const flat = al < 0.3 ? 1 - al / 0.3 : 0;
    ax = al > 1e-6 ? ax / al : 0;
    ay = al > 1e-6 ? ay / al : 1;
    const gx = lerp(ay, 1, flat), gy = lerp(-ax, 0, flat);
    const span = this.gloveSpan;
    const glove = c[KEEPER_PART.gloves]!;
    put3(glove.a, h.x - gx * span, Math.max(0.09, h.y - gy * span), h.z);
    put3(glove.b, h.x + gx * span, Math.max(0.09, h.y + gy * span), h.z);
    // Forearms: from each glove half-way back to its shoulder.
    const sx = ch.x + bx * 0.2, sy = ch.y + by * 0.2;
    for (let i = 0; i < 2; i++) {
      const arm = c[i === 0 ? KEEPER_PART.forearmL : KEEPER_PART.forearmR]!;
      const g = i === 0 ? glove.b : glove.a;
      const sgn = i === 0 ? 1 : -1;
      set3(arm.a, g);
      put3(arm.b, lerp(g.x, sx + by * 0.18 * sgn, 0.6), Math.max(0.07, lerp(g.y, sy - bx * 0.18 * sgn, 0.6)), lerp(g.z, ch.z, 0.5));
    }
    const torso = c[KEEPER_PART.torso]!;
    const px = ch.x - bx * 0.3, py = Math.max(K.torsoRadius, ch.y - by * 0.3);
    put3(torso.a, ch.x + bx * 0.14, Math.max(K.torsoRadius, ch.y + by * 0.14), ch.z);
    put3(torso.b, px, py, ch.z - 0.02);
    const head = c[KEEPER_PART.head]!;
    put3(head.a, ch.x + bx * 0.42, Math.max(K.headRadius, ch.y + by * 0.42), ch.z + 0.05);
    put3(head.b, ch.x + bx * 0.5, Math.max(K.headRadius, ch.y + by * 0.5), ch.z + 0.05);
    // Legs: standing they reach the feet; flying they trail behind the pelvis.
    const fly = s.extend * this.lateral;
    for (let i = 0; i < 2; i++) {
      const leg = c[i === 0 ? KEEPER_PART.legL : KEEPER_PART.legR]!;
      const sgn = i === 0 ? 1 : -1;
      const standX = s.phase === 'set' ? s.x : lerp(this.footX, ch.x, 0.35 * s.extend);
      let fx = lerp(standX + sgn * 0.26, px - bx * 0.8 + sgn * by * 0.1, fly);
      // Legs have a length: a keeper who jumps lifts the feet and leaves the grass open.
      let fy = lerp(Math.max(0.1, py - K.legLength), py - by * 0.8 - sgn * bx * 0.1, fly);
      let fz = lerp(0.04, 0, fly);
      if (this.kick > 0 && sgn === this.side) {
        const k = this.kick * s.extend;
        fx = lerp(fx, this.footX + this.side * clamp(Math.abs(this.goal.x - this.footX) + 0.1, 0.5, 1.05), k);
        fy = lerp(fy, clamp(this.goal.y, 0.1, 0.35), k);
        fz = lerp(fz, 0.22, k);
      }
      fy = Math.max(0.09, fy);
      put3(leg.a, px + sgn * by * 0.1, Math.max(0.09, py - sgn * bx * 0.1), ch.z - 0.02);
      put3(leg.b, fx, fy, fz);
    }
  }
}
