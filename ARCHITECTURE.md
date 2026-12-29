# 11 METERS — Architecture

Three.js (WebGL 2) · strict TypeScript · Vite · DOM/CSS UI with GSAP · Web Audio · Blender (bpy) + numpy asset pipelines.

## Principles
1. **Pure simulation, stateless views.** `physics/`, `gameplay/`, `ai/`, `tournaments/` never import three.js.
   They produce a `KickSnapshot`; views (characters, ball, net, camera, HUD) are functions of it.
   Replays simply feed recorded snapshots back to the views.
2. **Contracts first.** `src/core/contracts.ts` and `src/engine/viewContracts.ts` are owned by the
   main agent. Departments talk through those interfaces and the typed `EventBus` only.
3. **Fixed step.** Simulation runs at 120 Hz with an accumulator (`SIM_DT`); swept collisions prevent tunnelling.
4. **The AI cannot cheat.** `KeeperBrain` receives a `KeeperObservation` which has no field for the
   shooter's reticle. Guarded by a unit test.
5. **Tunable data** lives in `gameplay/tuning.ts`, `core/constants.ts`, `engine/quality.ts`.
6. **Deterministic capture.** `window.__M11` drives the clock manually so screenshots and tests are reproducible.

## Data flow
```
input ─► controllers ─► KickSim(120 Hz) ─► KickSnapshot ─► animators ─► CharacterActor
              ▲              │ events                   ├─► BallView / NetView
   brains ────┘              ▼                          ├─► CameraDirector
                 EventBus ─► MatchFlow ─► UI / Audio / Crowd / Effects / Post
```

## Modules and owners
| Path | Owner | Contents |
|---|---|---|
| `src/core/` | 01 + main | contracts, bus, constants, TimeDirector, App state machine, save bridge |
| `src/engine/` | 01 | Renderer, loop, assets, quality/dynamic resolution, World (scene wiring), capture API, asset lab |
| `src/physics/` | 07 | BallSim, collisions, NetSim cloth |
| `src/gameplay/` | 08, 09 | KickSim, shot solver, keeper model, MatchFlow, Shootout rules, tuning, pressure |
| `src/ai/` | 10 | KeeperBrain, ShooterBrain, difficulty, habits |
| `src/input/` | 08 | pointer/touch/keyboard/gamepad → controllers |
| `src/characters/` | 02 | GLB loading, looks (kit/skin/hair), pose application, IK |
| `src/animations/` | 03 | KickerAnimator, KeeperAnimator, reactions |
| `src/stadium/` | 04 | stadium themes, pitch, goal, net view, scoreboards |
| `src/crowd/` | 05 | instanced spectators, flags, tifos |
| `src/lighting/`, `src/shaders/` | 06 | light rig, materials, post pipeline |
| `src/camera/` | 11 | CameraDirector |
| `src/ui/` | 12, 13 | screens, HUD, i18n, motion |
| `src/effects/` | 13 | particles, trails, confetti |
| `src/audio/` | 14 | engine, mix; source in `tools/audio/` |
| `src/tournaments/` | 15 | teams, crests, bracket, save |
| `tests/`, `tools/capture/`, `tools/compare/` | 16, 17, 20 | automation |

## Spaces and units
Metres, Y up, goal line z = 0, spot z = 11, kicker shoots to −Z. See header of `contracts.ts`.

## URL parameters (all builds)
`?manual=1` manual clock · `?quality=low|medium|high|ultra` · `?seed=n` · `?screen=…` · `?skip=1` skip splash ·
`/lab.html` asset lab (characters, clips, stadium parts).

## `window.__M11` (capture/test API)
```ts
ready: Promise<void>
advance(seconds: number, fps?: number): void      // steps sim+views, renders only the last frame
goto(screen: ScreenId, params?: object): Promise<void>
startMatch(partial?: Partial<MatchSetup>): Promise<void>
state(): { screen, stage, snapshot, score, pressure }
stats(): { drawCalls, triangles, textures, geometries, programs, frameMs, simMs }
playKick(script: { aim:[x,y], final?:[x,y], charge?:number, feint?:boolean, panenka?:boolean, keeperDive?:{x,y,at} }): void
```
