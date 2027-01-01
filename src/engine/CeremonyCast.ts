import { Matrix4, Quaternion, Vector3 } from 'three';
import type { CeremonyPoint } from '../ceremony/marks';
import { HUG, HUG_OPEN, LINE_BACK, PLINTH } from '../ceremony/marks';
import { BEAT, beat, SONG, span } from '../ceremony/score';
import { PoseBuilder, ease, faceAt, lively, marker, sampleTrack, type CeremonyFace, type MarkerTable } from '../animations';
import type { ClipName, FaceExpression, QualityTier, Vec3 } from '../core/contracts';
import type { CharacterActor } from './viewContracts';

/** Men of the winning side on the pitch, keeper included. */
export const CAST_SIZE: Readonly<Record<QualityTier, number>> = { low: 4, medium: 5, high: 6, ultra: 6 };

/** The cup of the ceremony: nowhere yet, on its plinth, or in the hands of the captain. */
export interface CupState {
  where: 'away' | 'plinth' | 'hands';
  /** World point between the palms, also while it waits on the plinth. */
  position: Vector3;
  /** How it is held: heading of the captain, tilt of his hands. */
  turn: Quaternion;
  /** 0 as it leaves the plinth, 1 once it belongs to the hands. */
  taken: number;
  /** The plinth stands there and the cup does not turn on it: until the lights go out. */
  still: boolean;
}

/** Who wins, and how the one who decided it likes to celebrate. */
export interface Winners {
  men: readonly CharacterActor[];
  /** Places in `men`; the same one when the captain decided it himself. */
  hero: number;
  captain: number;
  /** He scored: he comes from the spot. Otherwise he is the keeper and comes from his goal. */
  scored: boolean;
  celebration: ClipName | null;
}

/** Ground that a runner covers: a bend with the seconds in which it is run. `slow` is how much of the speed is lost along the way. */
interface Track { a: Vec3; b: Vec3; c: Vec3; length: number; at: number; end: number; slow: number }

/** From `at` on a man plays this clip, standing at (x, z) or running along a track. */
interface Cue {
  at: number; clip: ClipName; fade: number; x: number; z: number; yaw: number;
  /** Clip time at `at`; ignored by loops, which are always on the beat, and by gaits, which follow the ground. */
  from: number;
  /** Beats by which a loop is ahead of the song. */
  shift: number;
  track: Track | null;
  /** What his face says instead of the cues of the clip. */
  mood: CeremonyFace | null;
}

/** What a man looks at. */
type Gaze = 'none' | 'hero' | 'cup' | 'lens';

interface Man { actor: CharacterActor; cues: Cue[]; /** Scale of his body, and so of his stride. */ size: number; /** Seconds by which he is late or early, always the same. */ late: number }

/** Beats and frames of the loops as they were made (tools/blender/anim_party.py). */
const CLIP_BEAT = 28 / 60;
/** Distance between the men of the line: the clips reach exactly that far. */
const LINE = 0.64;
/**
 * The embrace, open in front of the hero: degrees from where he looks, metres from him, and degrees that each one turns from him towards the lens;
 * then seconds after the first crash, where he comes from and the corner of his run (from the hero, metres).
 */
const ARRIVALS = [
  { angle: 90, out: 0.6, turn: 50, late: 0.14, x: -5.2, z: 7.6, by: [-4.0, 1.0], end: '_L', up: true }, { angle: -90, out: 0.6, turn: -50, late: 0, x: 2.0, z: 8.6, by: [0.8, 3.5], end: '_R', up: false },
  { angle: 145, out: 0.8, turn: 23, late: 0.32, x: -2.4, z: 9.0, by: [-1.2, 0.5], end: '', up: false }, { angle: -145, out: 0.8, turn: -23, late: 0.04, x: 0.8, z: 9.6, by: [-0.4, 1.5], end: '', up: true },
  { angle: 180, out: 1.12, turn: 0, late: 0.4, x: -0.8, z: 9.8, by: [-1.2, 1.5], end: '', up: true },
] as const;
/** Seconds before the end of his own celebration in which he begins to get up from his knees. */
const RISE = 0.86;
/** From the middle of his feet at the end of `celebrate_fistpump` to the same point of `hug_hero`, metres. */
const ROAR_STEP = { x: 0.03, z: 0.42 } as const;
/** Part of the cycle of `party_walk` in which the left foot has just landed: there the captain stops and the right one comes up to it. */
const LAST_STEP = 0.12;
/** Part of the cycle of the run that looks like the first step of `hug_mate`; the mirrored one is half a cycle away. */
const LAST_STRIDE = 0.44;
/** Places around the cup, from the plinth: waiting behind it, around the captain, close to him and beside the cup when he shares it, and for the photograph. */
const WAITING = [[1.25, -1.15], [-1.25, -1.15], [2.05, -0.35], [-2.05, -0.35], [0.95, -2.0]] as const;
const AROUND = [[0.98, -0.5], [-0.98, -0.5], [1.75, -0.02], [-1.75, -0.02], [0.52, -1.3]] as const;
const CLOSE = [[0.66, -0.34], [-0.66, -0.34], [1.3, -0.5], [-1.3, -0.5], [0.1, -0.95]] as const, BESIDE = [[1.06, 0.25], [-1.04, 0.25]] as const;
/** Where the cup is while he shares it, from the plinth: on the side away from the lens, which changes half way. */
const SHARED = { aside: 0.26, ahead: 0.42 } as const;
const PHOTO = [[0.84, -0.25], [-0.84, -0.25], [1.58, -0.6], [-1.58, -0.6], [0.44, -1.05]] as const;
/** Point between the palms on the plinth: height, and how far in front of the captain he takes it. */
const GRIP_Y = 1.225, REACH = 0.68;
/** Seconds around the grip in which his hands are led to the cup, whatever his size. */
const LED = { before: 0.3, after: 0.35 } as const;
/** Loops of somebody who has just won a cup, in the order in which a man goes through them. */
const JOY = ['party_jump', 'party_fist_L', 'party_jump', 'party_fist_R'] as const satisfies readonly ClipName[];
/** After the song the line goes on in rounds of this many beats, from this second. Both ends of a round are the same sway: nothing jumps. */
const ROUND = { at: 58.5, beats: 32, cheer: 12, sway: 20 } as const;
const ROUND_SECONDS = ROUND.beats * BEAT;
/** A lens in front of the champions. */
const LENS: Readonly<Vec3> = { x: 0, y: 1.9, z: PLINTH.z + 7 };
/** Seconds in which the cup goes from its size on the plinth to its size in the hands. */
const TAKEN = 0.45;

const RAD = Math.PI / 180;
const X = new Vector3(), Y = new Vector3(), Z = new Vector3(), L = new Vector3(), R = new Vector3();
const basis = new Matrix4();

/**
 * The winning side from the last replay on. Every man has a written part, and his pose is a function of the second of the song alone:
 * any second can be drawn by itself, in any order, and after the last one they go on celebrating for as long as anybody looks.
 */
export class CeremonyCast {
  readonly cup: CupState = { where: 'away', position: new Vector3(PLINTH.x, GRIP_Y, PLINTH.z), turn: new Quaternion(), taken: 0, still: false };
  private readonly men: Man[] = [];
  private hero = 0;
  private captain = 0;
  private readonly b = new PoseBuilder();
  private readonly place = { x: 0, z: 0, yaw: 0, t: 0 };
  private readonly face: { face: FaceExpression; faceWeight: number } = { face: 'joy', faceWeight: 1 };
  private readonly tmp: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly points: Record<CeremonyPoint, Vector3> = {
    hero: new Vector3(HUG.x, 1.3, HUG.z), hug: new Vector3(HUG.x, 1.3, HUG.z), captain: new Vector3(PLINTH.x, 1.3, PLINTH.z), team: new Vector3(PLINTH.x, 1.3, PLINTH.z - 0.3),
    cup: this.cup.position,
  };
  /** Second of the song at which `cup_take` begins, and at which the cup leaves the plinth. */
  private readonly take: number;
  private readonly off: number;
  private readonly grab: number;

  constructor(private readonly markers: MarkerTable) {
    this.take = SONG.drop - marker(markers, 'cup_take', 'lift');
    this.grab = this.take + marker(markers, 'cup_take', 'grab');
    this.off = this.take + marker(markers, 'cup_take', 'off');
  }

  /** Somebody has a part. */
  get ready(): boolean { return this.men.length > 0; }

  /** Write the parts. */
  assemble(w: Winners): void {
    this.hero = w.hero;
    this.captain = w.captain;
    this.men.length = 0;
    w.men.forEach((actor, i) => this.men.push({ actor, cues: [], size: actor.object.scale.x, late: i === w.captain ? 0 : ((i * 0.618) % 1 - 0.5) * 0.07 }));
    this.writeHero(w);
    let place = 0;
    const mates = this.men.filter((_, i) => i !== w.hero);
    // The keeper, the last of the list and the largest, stands behind the two at the sides.
    if (w.hero !== this.men.length - 1) mates.splice(2, 0, ...mates.splice(-1));
    mates.forEach((m, i) => this.writeArrival(m, i));
    this.men.forEach((m, i) => { if (i === w.captain) this.writeCaptain(m); else this.writeMate(m, place++); });
    this.writeLine();
  }

  /** Everybody goes home. */
  dismiss(): void { this.men.length = 0; this.cup.where = 'away'; }

  /** Live point of the ceremony. The object is always the same one. */
  point(name: CeremonyPoint): Vec3 { return this.points[name]; }

  /** Draw a second of the song. */
  play(song: number): void {
    // From here on the cup stands on the pitch; before, it would stand in the way of the party.
    this.cup.where = song < span('walk').at ? 'away' : song >= this.off && song < SONG.last ? 'hands' : 'plinth';
    this.cup.still = song < SONG.void;
    this.cup.taken = Math.min(1, Math.max(0, (song - this.off) / TAKEN));
    if (this.cup.where !== 'hands') { this.cup.position.set(PLINTH.x, GRIP_Y, PLINTH.z); this.cup.turn.identity(); }
    // Whoever the others look at goes first.
    const leader = song < SONG.push ? this.hero : this.captain;
    this.pose(leader, song);
    for (let i = 0; i < this.men.length; i++) if (i !== leader) this.pose(i, song);
  }

  // ── One man, one instant ──

  private pose(index: number, song: number): void {
    const man = this.men[index];
    if (!man) return;
    const { b } = this, { cues, actor } = man;
    // After the song the same round comes again and again. Loops read the song itself, so they do not notice.
    const t = song < ROUND.at ? song : ROUND.at + ((song - ROUND.at) % ROUND_SECONDS);
    let i = 0;
    while (i + 1 < cues.length && t >= cues[i + 1]!.at) i++;
    const cue = cues[i]!, last = cues[i - 1];
    // Before his entrance nobody sees him.
    const on = index === this.hero || t >= cue.at;
    actor.setVisible(on);
    if (!on) return;
    b.reset();
    const k = last && cue.fade > 0 ? ease(0, cue.fade, t - cue.at) : 1;
    if (last && k < 1) this.layer(last, t, song + man.late, 1 - k, man.size);
    this.layer(cue, t, song + man.late, k, man.size);
    b.finish();
    faceAt(cue.mood ?? cue.clip, this.place.t, 'joy', this.face);
    b.face(this.face.face, this.face.faceWeight);
    this.look(index, t);
    if (index === this.captain) {
      const w = ease(this.grab - LED.before, this.grab - 0.03, song) * (1 - ease(this.off + 0.02, this.off + LED.after, song));
      if (w > 0) { this.tmp.x = PLINTH.x; this.tmp.y = GRIP_Y + 0.12 * ease(this.off, this.off + 0.3, song); this.tmp.z = PLINTH.z; b.hands(this.tmp, w, 0); }
    }
    actor.applyPose(b.pose, song);
    if (index === this.hero) actor.getPoint('chest', this.points.hero);
    if (index === this.captain) {
      actor.getPoint('chest', this.points.captain);
      if (this.cup.where === 'hands') this.holdCup();
    }
  }

  private layer(cue: Cue, t: number, song: number, weight: number, size: number): void {
    const { place, markers } = this, { clip, track } = cue;
    const m = markers[clip];
    place.x = cue.x; place.z = cue.z; place.yaw = cue.yaw;
    if (track) {
      const s = this.follow(track, t);
      place.t = (cue.from + s / (Number(m.stride ?? 1) * size)) * m.duration;
    } else if (m.loop) place.t = ((song - SONG.drop) / BEAT + cue.shift) * CLIP_BEAT + Number(m.beat ?? 0);
    else place.t = lively(cue.from + t - cue.at, m.duration);
    this.b.layer(clip, place.t, weight, place.x, place.z, place.yaw);
    if (m.loop) place.t -= Math.floor(place.t / m.duration) * m.duration;
  }

  /** Writes place and heading on a track at a second of the song; returns the metres run. */
  private follow(k: Track, t: number): number {
    const u = Math.min(1, Math.max(0, (t - k.at) / (k.end - k.at)));
    const s = u * (1 + k.slow) - k.slow * u * u;
    // Metres become a parameter of the bend with its lengths by Newton's method. The bends are uneven, so it takes five steps to be within a centimetre on all of them.
    let v = s;
    for (let i = 0; i < 5; i++) v = Math.min(1, Math.max(0, v - (arc(k, v) - s * k.length) / Math.max(0.2, speed(k, v))));
    const w = 1 - v;
    this.place.x = w * w * k.a.x + 2 * w * v * k.b.x + v * v * k.c.x;
    this.place.z = w * w * k.a.z + 2 * w * v * k.b.z + v * v * k.c.z;
    this.place.yaw = Math.atan2(w * (k.b.x - k.a.x) + v * (k.c.x - k.b.x), w * (k.b.z - k.a.z) + v * (k.c.z - k.b.z));
    return s * k.length;
  }

  private look(index: number, t: number): void {
    const gaze = this.gaze(index, t), { b } = this;
    if (gaze === 'hero') { const h = this.points.hero; b.lookAt(h.x, h.y + 0.3, h.z, 0.6); }
    else if (gaze === 'cup') { const c = this.cup.position; b.lookAt(c.x, c.y + 0.2, c.z, 0.55); }
    else if (gaze === 'lens') b.lookAt(LENS.x, LENS.y, LENS.z, 0.45);
  }

  private gaze(index: number, t: number): Gaze {
    if (t < SONG.push) return index === this.hero ? 'none' : 'hero';
    if (t < span('walk').at) return 'none';
    if (index === this.captain) return t < this.grab - 0.2 ? 'cup' : t < SONG.last ? 'none' : 'lens';
    if (t < span('ground').at) return 'cup';
    if (t < span('team').at) return 'none';
    return t < SONG.anthem ? 'cup' : 'lens';
  }

  /** The cup hangs between the two palms of the captain, as level as they are. */
  private holdCup(): void {
    const { actor } = this.men[this.captain]!, { cup } = this;
    actor.getPoint('handL', L);
    actor.getPoint('handR', R);
    cup.position.addVectors(L, R).multiplyScalar(0.5);
    X.subVectors(L, R).normalize();
    Z.crossVectors(X, Y.set(0, 1, 0)).normalize();
    Y.crossVectors(Z, X);
    cup.turn.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
  }

  // ── The parts ──

  /** What he does alone: away from the kick, to his own stand with his arms up, the roar on the second hit, and the embrace. */
  private writeHero({ hero, scored, celebration }: Winners): void {
    const { cues } = this.men[hero]!;
    const start = scored ? { x: 0.2, z: 10.3 } : { x: 0.9, z: 1.2 };
    const act: ClipName = celebration ?? (scored ? 'celebrate_kneeslide' : 'celebrate_plane');
    // The clip ends on the line to the place of the embrace, whatever bend it runs.
    const end = sampleTrack('root', act, marker(this.markers, act, 'duration'), { x: 0, y: 0, z: 0 });
    const heading = Math.atan2(HUG.x - start.x, HUG.z - start.z) - Math.atan2(end.x, Math.max(end.z, 0.01));
    cues.push(cue(span('hero').at, act, { ...start, yaw: heading, from: 0.12 }));
    const stand = span('stand');
    if (act === 'celebrate_kneeslide') {
      // He is getting up when the picture changes, and already runs in the next one.
      const size = this.men[hero]!.size, up = stand.at - RISE, slid = sampleTrack('root', act, up - span('hero').at + 0.12, { x: 0, y: 0, z: 0 }), sin = Math.sin(heading) * size, cos = Math.cos(heading) * size;
      cues.push(cue(up, 'party_rise', { x: start.x + slid.x * cos + slid.z * sin, z: start.z - slid.x * sin + slid.z * cos, yaw: heading, fade: 0.16 }));
    }
    cues.push(cue(stand.at, 'party_run_up', { track: bend({ x: -5.9, y: 0, z: 8.6 }, { x: -5.6, y: 0, z: 6 }, { x: -4.9, y: 0, z: 2.9 }, stand.at, stand.end + 0.1, 0.35) }));
    const punch = marker(this.markers, 'celebrate_fistpump', 'punch'), home = { x: HUG.x, z: HUG.z, yaw: HUG_OPEN };
    // The roar takes a step forward: it begins so far back that the step ends where they catch him, and his feet stay there.
    const { x: aside, z: ahead } = ROAR_STEP, size = this.men[hero]!.size, sin = Math.sin(HUG_OPEN) * size, cos = Math.cos(HUG_OPEN) * size;
    cues.push(cue(stand.end, 'celebrate_fistpump', { x: HUG.x - aside * cos - ahead * sin, z: HUG.z + aside * sin - ahead * cos, yaw: HUG_OPEN, from: punch - 0.09, mood: 'roar' }));
    cues.push(cue(SONG.push - marker(this.markers, 'hug_hero', 'hit'), 'hug_hero', { ...home, fade: 0.3 }));
    cues.push(cue(beat(-19), 'huddle_hero', { ...home, fade: 0.35 }));
  }

  /** The others come running from the pitch and close the ring around him, the nearest first. */
  private writeArrival({ cues, size }: Man, index: number): void {
    const { angle, out, turn, late, x, z, by, end: side, up } = ARRIVALS[index]!;
    const r = angle * RAD + HUG_OPEN, yaw = r + Math.PI + turn * RAD;
    const at = { x: HUG.x + Math.sin(r) * out, z: HUG.z + Math.cos(r) * out, yaw };
    const hit = SONG.push + late, join = hit - marker(this.markers, 'hug_mate', 'hit'), fade = 0.16;
    const corner = { x: HUG.x + by[0], y: 0, z: HUG.z + by[1] }, stop = { x: at.x - Math.sin(yaw) * 0.16, y: 0, z: at.z - Math.cos(yaw) * 0.16 };
    const run: ClipName = up ? 'party_run_up' : 'party_run', track = bend({ x: HUG.x + x, y: 0, z: HUG.z + z }, corner, stop, span('mates').at, join + fade, 0.25);
    // His last stride is the one with which the embrace begins, or his feet would have to fly there.
    const from = (side === '_R' ? LAST_STRIDE + 0.5 : LAST_STRIDE) - this.follow(track, join) / (marker(this.markers, run, 'stride') * size);
    cues.push(cue(span('mates').at, run, { track, from }));
    cues.push(cue(join, `hug_mate${side}`, { ...at, fade }));
    cues.push(cue(beat(-19), `huddle_mate${side}`, { ...at, fade: 0.35 }));
  }

  private writeCaptain({ cues, size }: Man): void {
    const walk = span('walk').at, { x, z } = PLINTH, take = this.take, lift = this.markers.cup_take;
    const way = bend({ x, y: 0, z: z - REACH - 3.1 }, { x, y: 0, z: z - REACH - 1.5 }, { x, y: 0, z: z - REACH }, walk - 0.45, take + 0.12, 0.45);
    cues.push(cue(walk, 'party_walk', { track: way, from: LAST_STEP - way.length / (marker(this.markers, 'party_walk', 'stride') * size) }));
    cues.push(cue(take, 'cup_take', { x, z: z - REACH, fade: 0.28 }));
    // The picture cuts with the silence: now he stands where the plinth was.
    cues.push(cue(SONG.void, 'cup_take', { x, z, from: SONG.void - take }));
    cues.push(cue(take + lift.duration - 0.3, 'cup_high', { x, z, fade: 0.3 }));
    const share = span('team').at, down = SONG.anthem - marker(this.markers, 'cup_share', 'lift');
    cues.push(cue(share, 'cup_share', { x, z, from: share - down }));
    cues.push(cue(down + this.markers.cup_share.duration - 0.3, 'cup_high', { x, z, fade: 0.3 }));
  }

  /** One of those who wait behind the cup, go up with it, jump around it, lay a hand on it, and go up with it again. */
  private writeMate({ cues }: Man, n: number): void {
    const spot = ([x, z]: readonly [number, number], yaw: number): { x: number; z: number; yaw: number } => ({ x: PLINTH.x + x, z: PLINTH.z + z, yaw });
    const facing = ([x, z]: readonly [number, number], ahead: number): number => Math.atan2(-x, ahead - z);
    const burst = marker(this.markers, 'party_burst', 'burst'), length = this.markers.party_burst.duration;
    cues.push(cue(span('walk').at, 'party_clap', spot(WAITING[n]!, facing(WAITING[n]!, 0.3))));
    const near = spot(AROUND[n]!, facing(AROUND[n]!, 1.2));
    cues.push(cue(SONG.void, 'party_burst', { ...near, from: SONG.void - SONG.drop + burst }));
    this.rejoice(cues, n, near, SONG.drop + length - burst - 0.15, span('team').at);
    this.share(cues, n, spot);
    const photo = spot(PHOTO[n]!, PHOTO[n]![0] * -0.12);
    cues.push(cue(SONG.anthem, 'party_burst', { ...photo, from: burst }));
    this.rejoice(cues, n + 1, photo, SONG.anthem + length - burst - 0.15, SONG.last);
  }

  /** The captain brings the cup down among them. Of the two beside it one comes close, hand on heart, in each half of the picture, and never the one in front of the lens. */
  private share(cues: Cue[], n: number, spot: (at: readonly [number, number], yaw: number) => { x: number; z: number; yaw: number }): void {
    const { at: from } = span('team'), turn = beat(28);
    for (const [at, hands] of [[from, n === 1], [turn, n === 0]] as const) {
      const where = hands ? BESIDE[n]! : CLOSE[n]!;
      cues.push(cue(at, hands ? (n === 0 ? 'cup_touch_R' : 'cup_touch_L') : n === 4 ? 'party_jump' : 'party_clap', { ...spot(where, hands ? Math.atan2((n === 0 ? SHARED.aside : -SHARED.aside) - where[0], SHARED.ahead - where[1]) : Math.atan2(-where[0], 1.4 - where[1])), shift: n }));
    }
  }

  /** Jumping, each in his own way, and another way every eight beats. */
  private rejoice(cues: Cue[], n: number, where: { x: number; z: number; yaw: number }, from: number, until: number): void {
    for (let t = from, k = 0; t < until; k++, t += 8 * BEAT) cues.push(cue(t, JOY[(n + k) % JOY.length]!, { ...where, shift: (n + k) % 2, fade: 0.24 }));
  }

  /** From the last phrase on, the line behind the cup: it sways, goes up once more with the last bar, and then sways for ever. */
  private writeLine(): void {
    const n = this.men.length, middle = Math.floor(n / 2);
    // The captain in the middle, the one who decided it beside him.
    const order = this.men.map((_, i) => i).filter((i) => i !== this.captain && i !== this.hero);
    order.splice(middle, 0, ...(this.hero === this.captain ? [this.captain] : [this.captain, this.hero]));
    const burst = marker(this.markers, 'party_burst', 'burst'), length = this.markers.party_burst.duration;
    order.forEach((who, i) => {
      const { cues } = this.men[who]!;
      const at = { x: PLINTH.x + (i - (n - 1) / 2) * LINE, z: PLINTH.z - LINE_BACK, yaw: 0 };
      // Seen from the front the first of the line has nobody on his right, the last one nobody on his left. The mirrored clip leans the other way: two beats put it in step.
      const sway: ClipName = i === 0 ? 'party_sway_R' : i === n - 1 ? 'party_sway_L' : 'party_sway', step = { ...at, shift: i === 0 ? 2 : 0 };
      cues.push(cue(SONG.last, sway, step));
      cues.push(cue(SONG.finale - burst, 'party_burst', { ...at, fade: 0.25 }));
      this.rejoice(cues, i, at, SONG.finale + length - burst - 0.15, SONG.close - 1);
      cues.push(cue(SONG.close, 'party_clap', { ...at, fade: 0.4 }));
      cues.push(cue(SONG.close + 4 * BEAT, sway, { ...step, fade: 0.5 }));
      cues.push(cue(ROUND.at + ROUND.cheer * BEAT, 'party_jump', { ...at, shift: i % 2, fade: 0.6 }));
      cues.push(cue(ROUND.at + ROUND.sway * BEAT, sway, { ...step, fade: 0.5 }));
    });
  }
}

/** A cue: standing at the origin and without a fade unless told otherwise. */
function cue(at: number, clip: ClipName, more: Partial<Cue>): Cue {
  return { at, clip, fade: 0, x: 0, z: 0, yaw: 0, from: 0, shift: 0, track: null, mood: null, ...more };
}

function bend(a: Vec3, b: Vec3, c: Vec3, at: number, end: number, slow: number): Track {
  const k: Track = { a, b, c, length: 0, at, end, slow };
  k.length = arc(k, 1);
  return k;
}

/** Metres per unit of the parameter of a bend. */
function speed(k: Track, v: number): number {
  const w = 1 - v, x = 2 * (w * (k.b.x - k.a.x) + v * (k.c.x - k.b.x)), z = 2 * (w * (k.b.z - k.a.z) + v * (k.c.z - k.b.z));
  return Math.sqrt(x * x + z * z);
}

/** Metres from the start of a bend to a parameter, by Simpson's rule. */
function arc(k: Track, v: number): number {
  const steps = 16, h = v / steps;
  let sum = speed(k, 0) + speed(k, v);
  for (let i = 1; i < steps; i++) sum += speed(k, i * h) * (i % 2 ? 4 : 2);
  return (sum * h) / 3;
}
