import type { Difficulty, KeeperBrain, KickOutcome, ShooterBrain } from '../../../src/core/contracts';
import { SIM_DT } from '../../../src/core/constants';
import { AIKeeperBrain, AIShooterBrain, ShooterHistory } from '../../../src/ai';
import { KickSim } from '../../../src/gameplay/KickSim';
import { mixSeed } from '../../../src/gameplay/rng';
import { KEEPER, SHOOTER, TENDENCIES } from '../gameplay/fixtures';
import { ModelKeeper, ModelShooter } from './humanModels';

/** Who controls each role in a batch. */
export interface BatchOptions { shooter: 'human' | 'ai'; keeper: 'human' | 'ai'; difficulty: Difficulty; kicks: number; seed?: number; pressure?: number; memory?: boolean }
/** Aggregated results of a batch. */
export interface BatchResult {
  goals: number; saves: number; misses: number; kicks: number;
  byTiming: Record<string, { n: number; goals: number }>; byKind: Record<string, number>; byTouch: Record<string, number>; byMode: Record<string, { n: number; goals: number }>;
}

/** Runs one kick to its outcome with two controllers. */
export function runKick(sim: KickSim, shooter: ShooterBrain, keeper: KeeperBrain): KickOutcome {
  for (let i = 0; i < 1600 && !sim.done; i++) {
    shooter.update(SIM_DT, sim.snapshot, sim);
    keeper.update(SIM_DT, sim.observeKeeper(), sim);
    sim.step(SIM_DT);
  }
  if (!sim.snapshot.outcome) throw new Error('kick without outcome');
  return sim.snapshot.outcome;
}

/** Many independent kicks between two kinds of controllers. */
export function runBatch(o: BatchOptions): BatchResult {
  const r: BatchResult = { goals: 0, saves: 0, misses: 0, kicks: o.kicks, byTiming: {}, byKind: {}, byTouch: {}, byMode: {} };
  let history = new ShooterHistory();
  for (let i = 0; i < o.kicks; i++) {
    const seed = mixSeed(o.seed ?? 2026, i);
    const sim = new KickSim({
      foot: i % 3 === 0 ? 'L' : 'R', shooter: SHOOTER, keeper: KEEPER, seed, humanShooter: o.shooter === 'human', humanKeeper: o.keeper === 'human', difficulty: o.difficulty, pressure: o.pressure ?? 0.35,
    });
    // A player meets one rival for about five kicks, and rivals remember the last matches.
    if (i % 40 === 0) history = new ShooterHistory();
    const shooter = o.shooter === 'human' ? new ModelShooter(mixSeed(seed, 21))
      : new AIShooterBrain({ skill: SHOOTER, tendencies: TENDENCIES, difficulty: o.difficulty, pressure: o.pressure ?? 0.35, seed: mixSeed(seed, 22) });
    const keeper = o.keeper === 'human' ? new ModelKeeper(mixSeed(seed, 23), () => sim.landing)
      : new AIKeeperBrain({ skill: KEEPER, difficulty: o.difficulty, seed: mixSeed(seed, 24), pressure: o.pressure ?? 0.35, history: o.memory === false ? undefined : history });
    const out = runKick(sim, shooter, keeper);
    const intent = sim.intent;
    if (intent) history.add({ initial: intent.initialAim, final: intent.finalAim, style: out.style, feinted: intent.feinted, scored: out.scored });
    if (out.scored) r.goals++; else if (out.kind === 'save') r.saves++; else r.misses++;
    r.byKind[out.kind] = (r.byKind[out.kind] ?? 0) + 1;
    if (out.touch) r.byTouch[out.touch] = (r.byTouch[out.touch] ?? 0) + 1;
    const t = (r.byTiming[out.timing] ??= { n: 0, goals: 0 });
    t.n++; if (out.scored) t.goals++;
    const turned = intent && Math.sign(intent.initialAim.x) !== Math.sign(intent.finalAim.x) && Math.abs(intent.initialAim.x - intent.finalAim.x) > 1.5;
    const m = (r.byMode[out.style === 'panenka' ? 'panenka' : turned ? 'switch' : 'plain'] ??= { n: 0, goals: 0 });
    m.n++; if (out.scored) m.goals++;
  }
  return r;
}

const pct = (a: number, b: number): string => `${((100 * a) / Math.max(1, b)).toFixed(1).padStart(5)}%`;
/** One table row for the report. */
export function describeBatch(name: string, r: BatchResult): string {
  const group = (g: Record<string, { n: number; goals: number }>): string => Object.entries(g).map(([k, v]) => `${k} ${pct(v.goals, v.n)} (${v.n})`).join(', ');
  return `${name.padEnd(26)} goal ${pct(r.goals, r.kicks)}  save ${pct(r.saves, r.kicks)}  off ${pct(r.misses, r.kicks)} | ${group(r.byTiming)} | ${group(r.byMode)} | ${JSON.stringify(r.byTouch)}`;
}
