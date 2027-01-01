# 11 METERS — Architecture

Three.js (WebGL 2) · strict TypeScript · Vite · DOM/CSS UI with its own tween engine (`src/core/tween.ts`) · Web Audio · Blender (bpy) + numpy asset pipelines.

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

### The production build is not the sources
`tools/vite/glsl.ts` takes comments and indents out of every shader template. The CSS goes through lightningcss, which drops `translate`,
`rotate` and `scale` when the same rule sets `transform`: never mix them (`tests/unit/ui/styles.test.ts`). `M11_E2E_BUILT=1 npm run test:e2e`
plays the browser tests on `dist/`, after `npm run build`.

### Starting and ending a match
1. `World.bindFlow(flow, setup)` dresses everybody and **holds** the flow; `warmUp()` compiles; `app:screen` wakes the HUD, the crowd
   and the sound; only then `World.play()` lets the flow say `match:start`. Nobody misses the presentation.
2. `match:decided` fires once, on the kick that settles the shootout: `App` saves cup and career there. `match:end` comes after the
   ceremony and only navigates.
3. Views that can be rebuilt (ground, crowd, lights, effects) listen through a `ViewBus`; `MatchMemory` repeats setup, kick, score,
   pressure, outcome and stage to a view born late (another quality, another ground). An
   outcome told that way is old news: nobody celebrates it again. The settings opened from a pause leave the match as it is.
4. A lost WebGL context pauses the game and says so (`src/ui/contextNotice.ts`); it stays paused when the picture returns.

### The picture of a frame
Two sizes live in `Renderer`: the scene (`sceneWidth`, what the GPU shades) and the output (`width`, what the player sees). With `temporal`
(medium and up) the second is larger and the dynamic resolution only moves the first. Order in `src/shaders/post/index.ts`:
1. Scene in linear HDR with depth, and motion vectors of whatever called `leaveTrace(mesh)` (layer 1; the rest follows the camera).
2. `occlusion`: ambient occlusion and contact shadows towards the key, half size. `reflection`: screen-space reflections on the damp lawn.
3. `shade`: puts them on the picture, with the haze of `sceneAir` and the light that the four lamps scatter in it.
4. `temporal`: sixteen jittered frames become one of the output size. 5. lens blur, `smear` (blur by velocity), bloom.
6. `composite`: exposure, film curve, grade. 7. `overlay(object)`: reticle and landing mark, drawn last, sharp and ungraded.

Low has none of steps 2–4 nor the blur by velocity; it shares light, materials and grade, so the game looks the same place.

`src/lighting/environment.ts` takes the HDR environment **from the ground itself** (six faces, prefiltered). `World` asks for one seventh of the
work per frame after a new ground, team, quality or context. `src/shaders/surface.ts` bakes six tileable surfaces (normal, roughness, height)
on the GPU at the start: nothing to download. A new material reads them with `surfaceAt`, and a new moving mesh calls `leaveTrace`.

### The ceremony of the champions
`src/ceremony` has the score (seconds of the song) and the clock, and imports nothing. `MatchFlow` runs the clock from the replay of a won final
and gives it as `ceremony`; `World` copies it to `FrameContext.ceremony`. Cast, cup, cameras, light, paper, fire, stands and words are **functions of
that second**, never of their own timers, so any second can be drawn by itself. The engine of sound answers `songTime`, and the clock follows it.
Once the results are up the flow stays bound and the clock goes on behind them.

### Changing ground
`World.setStadium(id)` waits for `prepareStadium(id, quality)`, which builds the ground in slices of a few milliseconds while the old one is
still drawn, then swaps and compiles its shaders. The last request wins. `src/stadium/index.ts` gives the prepared ground to `createStadium`.

### Sound in memory
`src/audio/stock.ts` says which files each situation needs (menu, match, last kick, results). Compressed files stay in memory, decoded ones are
released four seconds after they stop being needed. The song of the menu is eight parts of about eleven seconds (`src/audio/song.ts`): only the one
that plays and the next are decoded. `core.mp3` (interface, whistles) is always decoded.

## `window.__M11` (capture/test API)
```ts
ready: Promise<void>
on(type, handler): () => void                     // listen to the events of the game
advance(seconds: number, fps?: number): void      // steps sim+views, renders only the last frame
goto(screen: ScreenId, params?: object): Promise<void>
startMatch(partial?: Partial<MatchSetup>): Promise<void>
state(): { screen, stage, snapshot, score, pressure }
stats(): { drawCalls, triangles, textures, geometries, programs, frameMs, simMs }
playKick(script: { aim:[x,y], final?:[x,y], charge?:number, feint?:boolean, panenka?:boolean, keeperDive?:{x,y,at} }): void
```

Chromium takes the pictures and runs the browser tests. `node tools/capture/webkit.mjs` repeats the main screens in WebKitGTK, the engine of
every browser on an iPhone (needs `webkit2gtk-driver` and `xvfb`). Run it after touching the interface: Safari does not count the SVG
`transform` attribute in computed styles, so nothing that the tween engine moves may be placed with it.
