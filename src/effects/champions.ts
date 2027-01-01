import { Color, Vector3, type Mesh, type PerspectiveCamera } from 'three';
import { HUG, PLINTH } from '../ceremony/marks';
import { ENTRY, SONG, span } from '../ceremony/score';
import { Dice } from './ballistics';
import { festive, luminous } from './celebration';
import { Paper } from './paper';
import type { Guard } from './pool';
import { along, FALLEN, GILT, lastOf, RAIN, ROLL_LIFE, ROLLS, SLOW, VOLLEYS } from './programme';
import { Shells } from './shells';
import { Streamers } from './streamers';
import { CALM } from './tuning';

/** What it costs for each particle of the tier. */
const COST = { paper: 5, sparks: 0.1, leastSparks: 12, rolls: 1 / 14, leastRolls: 8 } as const;
/** No roll of paper passes closer to the lens than this, m. */
const NEAR = 4.5;
const MATES = span('mates').at, WALK = span('walk').at;
/** Circle from which the rolls are thrown, m, and how fast they leave, m/s. */
const THROW = { radius: 8.5, speed: 15 } as const;

/**
 * Paper, rolls and shells of the ceremony of the champions. It is shown at a second of the song and has no memory of the ones before, so
 * somebody who skips, or a view that is born in the middle of it, sees exactly what the others see. Three draw calls.
 */
export class Champions {
  readonly meshes: readonly Mesh[];
  private readonly paper: Paper;
  private readonly shells: Shells;
  private readonly rolls: Streamers;
  private readonly dice = new Dice();
  private readonly clock = new Float64Array(2);
  /** Colours in use, as they are written on the shirts. */
  private primary = '';
  private secondary = '';
  /** Throw of rolls that is in the air, -1 for none. */
  private thrown = -1;
  private showing = false;
  private readonly look = new Vector3();
  private readonly tint = new Color();

  constructor(particles: number, guard: Guard) {
    this.paper = new Paper(Math.round(particles * COST.paper));
    this.shells = new Shells(Math.round(COST.leastSparks + particles * COST.sparks));
    this.rolls = new Streamers(Math.round(COST.leastRolls + particles * COST.rolls), guard, NEAR);
    this.rolls.mesh.name = 'ceremony-rolls';
    this.meshes = [this.paper.mesh, this.rolls.mesh, this.shells.mesh];
  }

  /** The picture of second `t`, in the colours of the winners. */
  show(t: number, camera: PerspectiveCamera, club: { primary: string; secondary: string }, calm: boolean): void {
    if (club.primary !== this.primary || club.secondary !== this.secondary) this.dye(club.primary, club.secondary);
    this.showing = true;
    const { paper } = this, share = calm ? CALM : 1;
    paper.fall.set(along(RAIN, t) * share, along(SLOW, t), along(GILT, t), along(FALLEN, t) * share);
    const last = lastOf(VOLLEYS, t);
    // Each half of the shot paper belongs to every second volley: what lies on the grass stays until its half is needed again.
    for (let half = 0; half < 2; half++) {
      const i = last - ((last - half) & 1), v = VOLLEYS[i];
      if (last < 0 || !v) { paper.shot[half]!.set(1e6, 0, 0, 0); continue; }
      paper.from[half]!.set(v.x, v.z, v.radius, 0);
      paper.shot[half]!.set(v.at, v.strength * share, v.gold, 0);
    }
    const hero = t < WALK && t >= MATES ? HUG : PLINTH;
    this.look.set(hero.x, 1.4, hero.z);
    paper.tick(t, camera.position, this.look, t >= SONG.anthem ? 1 : 0);
    paper.mesh.visible = t >= ENTRY;
    this.shells.tick(t, calm);
    this.unroll(t, share);
  }

  /** Nothing in the air and nothing on the grass. */
  clear(): void {
    if (!this.showing) return;
    this.showing = false;
    this.thrown = -1;
    this.paper.mesh.visible = false;
    this.shells.clear();
    this.rolls.clear();
    this.rolls.commit(this.clock);
  }

  dispose(): void { this.paper.dispose(); this.shells.dispose(); this.rolls.dispose(); }

  private dye(primary: string, secondary: string): void {
    this.primary = primary; this.secondary = secondary;
    const { paper, shells } = this;
    festive(paper.inks[0].set(primary));
    festive(paper.inks[1].set(secondary));
    luminous(shells.inks[0].set(primary));
    luminous(shells.inks[1].set(secondary));
    this.thrown = -1;
  }

  /** Rolls of paper from all around. They are thrown at their second even if somebody arrives later. */
  private unroll(t: number, share: number): void {
    const { clock, rolls, dice } = this;
    let i = ROLLS.length - 1;
    while (i >= 0 && ROLLS[i]! > t) i--;
    if (i >= 0 && t > ROLLS[i]! + ROLL_LIFE) i = -1;
    if (i !== this.thrown) {
      this.thrown = i;
      rolls.clear();
      if (i >= 0) {
        clock[0] = ROLLS[i]!;
        rolls.tick(clock);
        dice.seed(71 + i);
        for (let n = Math.round(rolls.capacity * share); n > 0; n--) {
          const a = n * 2.39996, x = Math.sin(a), z = Math.cos(a), v = THROW.speed * dice.range(0.8, 1.25), { inks } = this.paper;
          this.tint.copy(inks[n % 3 === 0 ? 2 : n % 3 === 1 ? 0 : 1]);
          rolls.add(PLINTH.x + x * THROW.radius, 0.5, PLINTH.z + z * THROW.radius, (-x * 0.35 + dice.spread(0.25)) * v, v, (-z * 0.35 + dice.spread(0.25)) * v, this.tint, dice.next());
        }
      }
    }
    clock[0] = t;
    rolls.tick(clock);
    rolls.commit(clock);
  }
}
