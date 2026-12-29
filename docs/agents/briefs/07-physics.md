# Brief 07 — Ball and net physics
Read also GAME_DESIGN.md §1-2. Pure TypeScript (no three.js) in `src/physics/`, Vitest tests in `tests/unit/physics/`.
The gameplay agent writes `src/gameplay` at the same time against EXACTLY this API:

```ts
// src/physics/ballistics.ts
export interface BallisticRequest { from: Vec3; target: Vec2; flightTime: number; sideSpin: number; topSpin: number }
export interface BallisticResult { velocity: Vec3; spin: Vec3; flightTime: number }
/** Launch velocity so the ball CENTRE crosses z=0 at `target` after ~flightTime, incl. drag+Magnus, by shooting on the same integrator (≤ 2 cm).
 *  Low targets ("raso", y ≈ ball radius) skim/roll sensibly and still arrive. sideSpin > 0 bends the ball towards +X. */
export function solveBallistic(req: BallisticRequest): BallisticResult;
/** Predicted crossing of z=0 from any state (AI, HUD landing marker). */
export function predictCrossing(pos: Vec3, vel: Vec3, spin: Vec3): { at: Vec2; time: number } | null;

// src/physics/BallSim.ts
export interface Capsule { a: Vec3; b: Vec3; radius: number; tag: string }
export interface MovingCapsule extends Capsule { prevA: Vec3; prevB: Vec3 }
export interface BodyHit { index: number; tag: string; pos: Vec3; normal: Vec3; ballVel: Vec3; bodyVel: Vec3; offset: number /* 0 dead centre … 1 grazing */ }
export type BodyResponse = { type: 'hold' } | { type: 'deflect'; velocity: Vec3; spin?: Vec3 } | { type: 'ignore' };
export interface BallListeners { onPost?(part: GoalPart, pos: Vec3, speed: number): void; onBounce?(pos: Vec3, speed: number): void;
  onNet?(pos: Vec3, vel: Vec3): void; onCross?(at: Vec2, insideGoal: boolean): void; onBody?(hit: BodyHit): BodyResponse }
export class BallSim { readonly state: BallState; constructor(listeners?: BallListeners); reset(pos?: Vec3): void; launch(velocity: Vec3, spin: Vec3): void;
  hold(pos: Vec3): void; release(velocity?: Vec3): void; step(dt: number, bodies: readonly MovingCapsule[]): void; readonly settled: boolean }

// src/physics/NetSim.ts — cloth, typed arrays, allocation-free step
export class NetSim { constructor(detail: 1 | 2); readonly positions: Float32Array; readonly threads: Uint16Array /* index pairs to draw */;
  step(dt: number, ballPos: Vec3 | null, ballVel: Vec3 | null, wind?: number): void; reset(): void; readonly energy: number }
```

- SIM_DT 120 Hz; swept/sub-stepped: nothing tunnels at 45 m/s. Gravity, quadratic drag (arcade-tuned: 16–36 m/s feel punchy), Magnus with clearly
  visible curl (up to ~1.8 m lateral on a 0.7 s flight), spin decay, quaternion rotation, bounce friction slide→roll. Inner faces of the frame are at
  ±halfWidth and `height`; post radius 0.06 lies outside of them; postL = −X, postR = +X. Woodwork restitution ~0.65, lively; off-the-post-and-in possible.
- Ball in net: soft drag/penalty consistent with the visual bulge (~0.5–0.9 m for hard shots), drops, rolls to rest inside. Outside of side/top/back net
  handled. Never passes through. Misses fly behind, bounce, and stop against boards at z = −7.5 (height 1.0) or a boundary.
- NetSim: verlet/PBD cloth pinned to frame, ground edge and stanchions; back, two sides, top. Detail 1 ≈ 0.24 m cells, 2 ≈ 0.16 m. Local bulge follows
  the ball, travelling wave, settles; gentle breathing with wind. ≤ 1.2 ms per rendered frame on detail 2 (measure). Satisfying top-corner whip.
- Deterministic, no Math.random, no allocations in step().
- Tests: solver accuracy over a grid; no tunnelling (posts, ground, net, capsules) at 45 m/s from many angles; energy monotonic; each post part; net
  containment; L/R symmetry; net returns to rest; determinism.
- Verify: vitest, tsc, eslint on your files. Plot trajectories (python/PIL) and look: curls, dips and panenka arcs must feel arcade-right.
