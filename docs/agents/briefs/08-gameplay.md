# Brief 08/09/10 — Simulation gameplay: shooting, goalkeeper, AI, match flow
Read also GAME_DESIGN.md (all), `docs/agents/briefs/07-physics.md` (physics API being written in parallel; code against it exactly), `src/gameplay/tuning.ts` (yours to extend; the animation agent
relies on run.time, strike.lead, dive.* and stutterTime: do not change those values). No three.js, no DOM in `src/gameplay` and `src/ai`. DOM input only in `src/input`.

```ts
// src/gameplay/KickSim.ts — one penalty
export interface KickSimOptions { foot: Foot; shooter: ShooterSkill; keeper: KeeperSkill; seed: number; bus?: EventBus; humanShooter: boolean; humanKeeper: boolean; difficulty: Difficulty; pressure: number }
export class KickSim implements ShooterCommands, KeeperCommands { constructor(o: KickSimOptions); step(dt: number): void; /** reused object, updated in place */ readonly snapshot: KickSnapshot;
  observeKeeper(): KeeperObservation; readonly done: boolean; /* + ShooterCommands & KeeperCommands methods */ }
// src/gameplay/Shootout.ts — pure rules: 5 kicks each, early decision, sudden death, matchPoint computation
// src/gameplay/MatchFlow.ts — drives a whole match with stages, pressure, brains and replay
export class MatchFlow { constructor(o: { setup: MatchSetup; bus: EventBus; replays: () => boolean; history?: ShooterHistory });
  update(dt: number): void; /* scaled dt; internal 120 Hz accumulator */
  readonly stage: MatchStage; readonly stageTime: number; readonly kick: KickSetup; readonly score: ScoreState; readonly pressure: number;
  readonly view: KickSnapshot;            /* live or interpolated replay snapshot: what must be drawn */
  readonly shooterCommands: ShooterCommands; readonly keeperCommands: KeeperCommands;
  readonly humanRole: 'shooter' | 'keeper' | 'both' | 'none';
  skip(): void; readonly finished: boolean; result(): MatchResult; dispose(): void }
// src/gameplay/Training.ts — endless kicks, moving targets with score/combo, keeper on/off, shoot or save practice
// src/gameplay/Replay.ts — ring recorder of snapshots at 60 Hz with interpolation
// src/gameplay/pressure.ts — THE PRESSURE SYSTEM formula
// src/input/InputManager.ts — pointer/touch/keyboard/gamepad → semantic input: aim in NDC, press/hold/release, secondary (feint), panenka, dive tap, axis, confirm/back/menu navigation.
//   The world layer converts NDC → goal plane through a `projectToGoalPlane(ndcX, ndcY): Vec2 | null` callback injected at construction.
// src/input/HumanControllers.ts — HumanShooter, HumanKeeper (single player) and a versus mapping (shooter pointer; keeper keyboard/gamepad/touch pad), each driving the command interfaces.
// src/ai/KeeperBrain.ts, src/ai/ShooterBrain.ts, src/ai/difficulty.ts, src/ai/memory.ts (adapts to the human's previous kicks)
```

Shot solver (`src/gameplay/shotSolver.ts`): ShotIntent → ShotSolution using `solveBallistic`: power from charge, dispersion from timing/aim switch/height/skill (seeded RNG), curve from initial→final aim, style classification,
panenka lob (~1.05 s flight, apex ~3 m, lands centrally under the bar), overhit rises. Flight times: soft ~0.95 s, good ~0.72, perfect ~0.55, overhit ~0.46 to a corner. A perfect shot aimed ≥ 0.25 m inside the frame is always on target.
Keeper model (`src/gameplay/keeperModel.ts`): shuffle ±1.1 m, load, ballistic dive; glove midpoint/chest/legs trajectories producing `MovingCapsule`s (gloves, forearms, torso, head, legs) for BallSim; reach reaches the post at ground/mid height only with an early
enough, full dive and the top corner only at full stretch; contact response: catch/parry/fingertip/body/feet by offset, speed, skill (deterministic + seeded). `extend`, `hands`, `chest` continuous. Dives cannot be cancelled. After a catch the ball stays in the gloves.
Rebounds after a save are live physics but the kick ends (real rule: only the momentum of the original kick counts; a parried ball can still cross the line).
Outcome detection: goal only when the whole ball crosses z = −(radius) inside the frame. No kick lasts more than 3.5 s after the strike.
Human keeper assistance: "focus" and landing marker data exposed as `snapshot`-independent getter `KickSim.landing: { at: Vec2; radius: number } | null` (radius shrinks during flight, never exact at first).
AI fairness: brains receive only KeeperObservation. `tell` = initial aim low-passed + noise by shooter composure; when the shooter switches late, the tell follows with a lag. Unit-test that observation objects never contain the final aim and that two shots
that differ only in final aim give identical observations until the strike (apart from the legitimate lagged tell).
Shooter AI uses the same meter/commands as a human (no direct solution access) with natural timing error by difficulty and pressure; club tendencies.
Stage timing (skippable): intro 3.2 s (first kick only), walkup 1.6, ready (waits for the human; AI shooter waits 0.8–2.2 s), live, reaction 2.2, replay ≤ 3.6 (only goals to the top corner, post hits, great saves, decisive kicks), between 0.7, final 4.
Emit every relevant GameEvents entry with correct payloads (footsteps at clip step markers approx, runStart, release, strike, dive, touch, land, post, bounce, net, outcome, score, stage, pressure, whistle).

Tests (`tests/unit/gameplay`, `tests/unit/ai`): rules (exhaustive early-finish, sudden death), timing windows, perfect-on-target over 2 000 seeds, keeper reach map (print an ASCII heat map of savable zones vs dive delay), determinism, full AI-vs-AI
matches always terminate, fairness test, 2 000-kick conversion tables per difficulty with a modelled competent human (aim switch 30 %, timing sigma): shooter conversion rookie ≈ 85 %, pro ≈ 75 %, legend ≈ 65 %; human keeper save rate 25–40 % with a modelled
250 ms reaction + tell reading. Tune until inside the bands. Until physics lands in `src/physics`, write a tiny local fake inside tests only; at the end everything must run on the real physics.
Verify with vitest, tsc, eslint. Report the tables.
