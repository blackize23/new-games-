import type { Foot, ShooterSkill, Vec2 } from '../../../src/core/contracts';
import { SIM_DT } from '../../../src/core/constants';
import { KickSim, type KickSimOptions } from '../../../src/gameplay/KickSim';
import { KEEPER, SHOOTER } from './fixtures';

/** A KickSim with average attributes. */
export function makeSim(patch: Partial<KickSimOptions> = {}): KickSim {
  return new KickSim({ foot: 'R', shooter: SHOOTER, keeper: KEEPER, seed: 1, humanShooter: true, humanKeeper: false, difficulty: 'legend', pressure: 0, ...patch });
}

/** Scripted kick. */
export interface Script {
  seed: number; first: Vec2; final?: Vec2; charge: number; panenka?: boolean; feintAt?: number; switchAt?: number; foot?: Foot; skill?: ShooterSkill;
  /** Keeper dive: target and seconds relative to the strike. */
  dive?: { at: number; target: Vec2 };
}

/** Plays a scripted kick to its outcome. */
export function playKick(sim: KickSim, s: Script, each?: (sim: KickSim) => void): KickSim {
  sim.aim(s.first);
  sim.startRun();
  let contact = -1;
  for (let i = 0; i < 1600 && !sim.done; i++) {
    const k = sim.snapshot;
    if (s.final && k.kicker.run01 >= (s.switchAt ?? 0.5)) sim.aim(s.final);
    if (s.feintAt !== undefined && k.kicker.run01 >= s.feintAt) sim.feint();
    if (k.phase === 'runup' && k.kicker.phase === 'runup' && !k.meter.released && k.meter.value >= s.charge) sim.release({ panenka: s.panenka === true });
    // The strike phase lasts exactly TUNING.strike.lead, so contact is known when it starts.
    if (contact < 0 && k.phase === 'strike') contact = k.time + 0.2 - k.kicker.t;
    if (s.dive && contact > 0 && k.time - contact >= s.dive.at - 1e-6) sim.dive(s.dive.target);
    sim.step(SIM_DT);
    each?.(sim);
  }
  return sim;
}

/** Scripted kick into an empty goal. */
export function freeKick(s: Script, each?: (sim: KickSim) => void): KickSim {
  return playKick(makeSim({ seed: s.seed, foot: s.foot ?? 'R', shooter: s.skill ?? SHOOTER, keeperActive: false }), s, each);
}
