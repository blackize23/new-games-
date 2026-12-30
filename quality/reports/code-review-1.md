# Code review 1

Reviewer: Agent 21, independent (wrote none of this code). Read-only on source. Baseline `7f0bc15`, line numbers re-checked at `c4de18b`.
Scope: `src/{core,engine,physics,animations,characters,stadium,lighting,shaders,crowd,audio,ui,tournaments,camera}`, `src/main.ts`, `tools/{capture,compare}`, configs.
Not reviewed (being edited): `src/{effects,gameplay,ai,input}`; read only where an in-scope file depends on them.
Every measurement comes from software GL (SwiftShader), 4 cores. "Reproduced" = seen in the running game or in a script; "traced" = read in the code only.

Findings: 3 high, 5 medium, 14 low. No critical. Score: **7.0 / 10** (reasons at the end).

## Findings

### H1 - high - Every first match in a ground starts behind the curtain: no club presentation, and the crowd plays the whole match in training mode
- Where: `src/core/App.ts:181-186`, `src/ui/hud/Hud.ts:56`, `src/crowd/director.ts:96,101,156`.
- Cause: `startMatch` binds the flow and only then awaits `warmUp()`. The loop keeps running, so `match:start` and `stage intro` fire while the old screen is still up. `app:screen match` arrives afterwards: the HUD was asleep and never draws the intro; `CrowdDirector.clear()` sets `setup = null`, which `react()` reads as "training".
- Evidence (reproduced, real clock): `4170ms match:start, stage intro (introVisible=false), 6049ms app:screen match`; then `third.is-intro` absent and `crowd.setup === null`. Same in 3 of 3 matches. In isolation, a goal at pressure 0.8: right order energy 0.90 plus smoke; wrong order energy 0.35, no smoke.
- Extent: happens whenever `compileAsync` has to wait a frame. That is every match without `KHR_parallel_shader_compile` (this container), and by trace of three.js only matches with programs still compiling where the extension exists.
- Player: no "club vs club" presentation, no tifo in the intro, goals celebrated at about 40 % energy.
- Why tests miss it: all e2e tests use `manual=1`, where nothing moves during `warmUp`. `src/audio/director.ts:103` already works around the same order.
- Fix: keep the flow frozen (`world.setPaused(true)`) from `bindFlow` until `show('match')`, or bind it after `warmUp`. Add one e2e test with the real clock asserting `app:screen` before `match:start`.
- Owner: 01 / main (App).

### H2 - high - With a mouse, the club you click is not the club you play with
- Where: `src/ui/screens/teamselect.ts:42,45,65`, `src/ui/focus.ts:61,129`.
- Cause: hovering a tile focuses it, and focus picks it. A click only moves the focus to KICK OFF; it does not lock the choice.
- Evidence (reproduced, 1280x720): click each of the 16 crests, move the pointer in a straight line to KICK OFF: 12 of 16 end on another club (`caldera -> cime`, `kites -> marea`, `aurea -> marea`, `selva -> cime`...).
- Player: desktop players start matches and whole tournaments with a club they did not choose. By trace, versus has the same problem for the rival (`pickRival` on hover).
- Fix: hover previews, click or confirm commits; keep `mine` until the next click. Keyboard and gamepad can go on picking by focus.
- Owner: 12 (UI).

### H3 - high - A won final is not saved until the ceremony ends: leaving early loses the cup
- Where: `src/gameplay/MatchFlow.ts:223-237` (`match:end` only in `finish()`), `src/core/App.ts:217,333`.
- Evidence (reproduced): final won, 2 s into the trophy stage: 14 of 15 results stored, `titles = 0`. Pause + quit: back at the bracket with `status playing, round 3, titles 0, matches 0`; the final has to be played again.
- Extent: reaction 2.2 s + replay up to 3.6 s + final 4 s + trophy 9 s, almost 19 s after the decisive kick. By trace, closing the tab or a phone killing the page in that window does the same. The other side: a lost tie can be undone by quitting in the closing seconds.
- Fix: record the result when the shootout is decided (a `match:decided` event or saving at stage `final`), and use `match:end` only for navigation. `quit()` must also commit a decided match.
- Owner: 08/09 (MatchFlow) with 01 / main (App).

### M1 - medium - Winning a cup on Pro unlocks the "Win a tournament on Legend" ball
- Where: `src/tournaments/progression.ts:77`, `src/tournaments/competition.ts:19`.
- Cause: `legendTitles` looks at the difficulty of the final match, and the Pro ladder ends in a `legend` final.
- Evidence (reproduced): full cup won on each level, progress of `ball-gold`: rookie 0, pro 1, legend 1. `career.test.ts:60` feeds `difficulty: 'legend'` by hand, so it cannot see it.
- Player: the hardest reward of the game is given away one level early. If this is intended, the text is wrong.
- Fix: pass the difficulty of the run to `recordMatch`; test through `createTournament`.
- Owner: 15.

### M2 - medium - Displays that run below about 52 Hz end up at the lowest resolution for no reason
- Where: `src/engine/quality.ts:89` (`targetMs` fixed at 1000/60, `overrun` 0.14).
- Evidence (reproduced, `DynamicResolution` fed perfectly regular frames for 120 s): 30, 48 and 50 Hz fall to scale 0.60 and stay there; 59, 60 and 120 Hz stay at 1.00.
- Player: 50 Hz screens, and browsers that cap animation at 30 fps to save battery, draw 36 % of the pixels even on a fast GPU. Lowering the resolution cannot help: the cap is the display.
- Fix: estimate the refresh interval (lowest stable percentile of the first seconds) and use it as the budget; undo a step down that brought no improvement.
- Owner: 01.

### M3 - medium - Losing the WebGL context freezes the game without a word, and it comes back in the middle of a kick
- Where: `src/main.ts:65-66`.
- Evidence (reproduced): after `loseContext()` the loop stops, `app.paused` is false, no message is shown; calling `pause()` does not open the overlay because the HUD only reacts per frame. After `restoreContext()` the match runs on at once with no pause.
- Good part: the picture after restoring is identical (before/after screenshots compared by eye, medium tier).
- Player: a frozen image if the browser never gives the context back (memory pressure on phones), or a lost kick if it does.
- Fix: on loss, `app.pause()` plus a visible message with a reload button after a few seconds; on restore, stay paused.
- Owner: 01 with 12.

### M4 - medium - Changing graphics quality from the pause menu breaks the mood of the running match
- Where: `src/engine/World.ts:154,425`, `src/crowd/director.ts:96`.
- Cause: the arena is rebuilt, but the new crowd and light rig only learn the state from events that already passed.
- Evidence (reproduced at stage `ready`): lights `match -> menu`; crowd `setup` present -> null.
- Player: menu lighting until the next stage, and a training-level crowd until the end of the match.
- Fix: replay `match:start`, `kickSetup` and the current stage into the new arena, or give `CrowdView`/`LightRig` an explicit `restore(state)`.
- Owner: 01 with 05 and 06.

### M5 - medium - 133 MB of decoded sound while still in the menu
- Where: `src/audio/director.ts` (`unlock()` loads all of `MATCH_FILES`).
- Evidence (computed from ffprobe durations at 48 kHz, 32-bit float): match set 103 MB + interface 6 MB + menu music 24 MB. `game.mp3` alone is 33 MB and `stands.mp3` 25 MB, both stereo. Not measured on a phone.
- Player: higher risk of the page being reloaded on phones with little memory, on top of textures.
- Fix: load the match set when a match starts, split the two sprites, store one-shot effects in mono (they are panned anyway).
- Owner: 14.

### L1 - low - The giant screen mixes languages
`src/stadium/screens.ts:101,119` always writes Spanish (`MUERTE SÚBITA`, `RONDA n`, `NOCHE DE PENALTIS`); `src/tournaments/competition.ts:13` always English (`QUARTER-FINAL`); only GOL/GOAL follows the setting (`src/engine/World.ts:128`). Traced. Fix: pass translated labels in `ScoreboardData`. Owner: 04 with 12.

### L2 - low - The stadium row can name a ground that is not the one on screen
`src/ui/screens/teamselect.ts:87` starts from its own memory. Reproduced: preview a locked Harbor, go back, return: row says `La Caldera`, the world shows `harbor`. The match itself uses the right ground. Fix: call `app.menu.stadium(ground)` on entry. Owner: 12.

### L3 - low - `?quality=constructor` stops the game from loading
`src/main.ts:35` uses `in` on an object. Reproduced: "Loading failed. Check your connection and reload." Fix: `Object.hasOwn`. Owner: 01.

### L4 - low - Doc comments attached to the wrong thing
`src/core/App.ts:26-29`, `src/core/AppApi.ts:136-139`, `src/engine/Staging.ts:9-12`: a new constant or type was inserted between a comment and what it described. Owner: main, 11.

### L5 - low - `App`, `World` and `Staging` have no unit test, and no e2e test uses the real clock
H1, H3 and M4 live there. Every e2e and visual test runs with `manual=1`, where time stops during an `await`. Owner: 01 with 20.

### L6 - low - Rotating the phone in the same frame as a camera blend turns the picture inside out for up to half a second
- Where: `src/camera/index.ts` `measure()` and `move()`: the change of field of view caused by a new aspect is read as camera speed, divided by one frame, and carried into the next blend.
- Evidence (reproduced in a script): aspect 0.46 -> 2.16 in one frame, then `kickerView` with a 0.7 s blend: field of view reaches -107 degrees, 30 bad frames. The other way: 203 degrees, 23 bad frames. With one frame of margin between both events: no bad frame.
- Player: needs both events within one frame, so very rare; ugly when it happens. The blend times of the script are not those of the game (0.3-0.55 s).
- Fix: mark the frame as a cut in `setAspect` when the value changes, and limit `carry.fov`. Add the case to `camera.test.ts`.
- Owner: 11.

### L7 - low - Allocation per frame is above the project's own budget
- Budget: 2048 bytes per frame while waiting (`tools/capture/performance.mjs:19`). Measured after 7 warm-up kicks, high tier, no drawing: waiting 5.6 KB, kick 11.8 KB, celebration and replay 17.2 KB (sampled, approximate).
- Main sources: `lookAt` in `characters/actor.ts` (1.3 KB), `LightRig.update` (0.7 KB); in the celebration the camera costs 9.1 KB (`goalInSight`, `postBeside`, `spoiled`).
- Player: about 1 MB per second in the worst phase. No pause was observed, so this is a debt, not a fault.
- The tool only samples the wait, so it cannot see the phases that allocate most. Fix: also sample kick and reaction. Owners: 02, 06, 11, 16.

### L8 - low - The stored performance report is out of date
`quality/reports/performance.json` belongs to `0fffca4`, before crowd, lighting and cameras (it says 16.4 KB per frame while waiting; today 5.6). It must not be quoted. Owner: 16.

### L9 - low - The net is simulated in every menu frame
`src/stadium/net.ts:16,67-71`: the constant breeze never lets the mesh sleep. 0.29 ms per step at detail 1 (low, medium) and 0.63 ms at detail 2 (high, ultra) on this machine; `stats().simMs` does not include it. Player: battery and heat on phones. Fix: half the rate, or a shader breeze, when there is no kick. Owner: 04 with 07.

### L10 - low - Building or changing a stadium blocks the main thread
331-475 ms per change in this container (under load, so pessimistic): stepping through the stadium row stutters. The crowd atlas adds 108-185 ms once per tier (`src/crowd/atlas.ts:31`). Fix: change after a short pause on the row; build the atlas in slices. Owner: 01, 05.

### L11 - low - There is no automatic gate
`.github/` has no workflow, although the coding standards require the suite on every push. Nothing stops a broken build. Fix: one workflow with typecheck, lint and unit tests. Owner: 17 / main.

### L12 - low - The standard ball in the captain's wardrobe is not the standard ball
`src/ui/screens/customize.ts:14` (`#FFFFFF,#15181C,#BEFF00`) repeats by hand what `src/engine/BallView.ts:115` defines as `#f4f6f3,#14191e` and the brand lime. Fix: export one constant. Owner: 12.

### L13 - low - Small interface traps (traced, not run)
- `customize.ts:90`: Escape in the name field blurs it, which fires `change` and saves; people expect it to cancel.
- `teamselect.ts:45,66`: in versus the second player can pick the club of the first one.
- `App.ts:217`: the training record is only stored when leaving the screen; closing the tab loses it.
- Quitting a cup tie that goes badly costs nothing: it is replayed with the same seed. Decide whether that is wanted.
Owner: 12, 15.

### L14 - low - The comment about private servers is not true
`tools/capture/harness.mjs:4-5` promises "own dependency cache" for every run, but `cacheDir` is the fixed `node_modules/.vite-tools`, so two tools at once share it. Traced. Fix: one directory per process, or say so. Owner: 20.

## Checked and found sound
- Ball physics, 6 000 random shots at 5-55 m/s with heavy spin and steps from 1/120 to 1/30 s: no NaN, no energy gain, never inside a post, always settles (12.5 s at most).
- Net cloth, 120 shots with irregular steps (1 microsecond to 0.1 s): no NaN, largest displacement 1.0 m.
- Saves: 20 000 rounds of damaged data through tournament, career, captain and settings readers: nothing throws. `SaveStore` survives blocked storage and keeps unreadable data aside.
- `innerHTML` (`h({ html })` in `src/ui/dom.ts:21`): every caller passes icons, crests or constant SVG. The captain's name is a text node or attribute and is filtered in `shirtName`. No injection path found.
- GPU memory: 46 matches between the same clubs stay at 31 textures / 64 geometries. Rotating clubs grows to 52 / 137 and stops: a bounded cache. Stadium changes are stable at 14 / 27.
- Navigation races: `Shell.go` blocks input while a screen changes, so the unguarded awaits of `startMatch` cannot be overtaken from the interface.
- Layering: `physics`, `gameplay`, `ai` and `tournaments` do not import three.js, and ESLint enforces it. `observeKeeper()` copies no aim.
- Audio unlock retries on `pointerup`/`touchend`, handles an interrupted context and suspends when hidden (traced, not tried on iOS).
- `tools/compare`: ids are validated before building paths, no shell commands, sealed mapping checked by hash.
- Camera: 360 000 frames with random shots, stages, aspects 0.42-3.56, pauses, jumps and missing snapshots: no NaN, never inside the goal or the scenery. 15 microseconds per frame in the most expensive shot. Blends start at the speed of the previous picture. `camera.test.ts` tests real framing, not implementation. Only L6 found.
- Shot solver: 6 000 random requests: no NaN, always arrives, error within the promised 2 cm (worst 0.020), on time; 0.08 ms typical, 1.2 ms at the 99th percentile.
- 4 000 hard shots into the net: 3 871 goals, none escapes through the panels.
- Audio one-shots: every node is disconnected when it ends, voices are limited, stolen voices fade.
- Animations: stateless samplers, no accumulated error, a single pose object per actor. Clip blending guards zero weights and quaternion signs.
- Post-processing: targets, depth textures and materials are released on quality change and dispose; no per-frame target creation. A guard against a NaN pixel spreading through the bloom is missing, but I could not produce one, so it is not a finding.
- Draw calls and triangles today, high tier: menu 36 / 455 k, ready 69 / 546 k, after the kick 73 / 569 k; budgets are 150 / 900 k. The working tree had uncommitted edits in effects, gameplay and AI.
- At `7f0bc15`: 463 of 463 unit tests, typecheck and lint without errors.

## Not covered
- Real devices: iOS audio, real GPUs, frame rate, touch. Nothing here proves frame rate.
- Read only in part: stadium themes, props and turf; captain wardrobe; crowd behaviour shader.
- To check when 08-10 finish: `MatchFlow` hands the keeper brain the `KickSim` itself typed as `KeeperCommands`. The observation carries no aim, but only the type stops a brain from reading it.
- `ultra` tier: not measured.

## Score: 7.0 / 10
- For: physics, shot solver, saves, cleanup of GPU and listeners, and separation of departments are above what is usual; I tried hard to break them and could not. Types are strict, comments mostly explain why, there is little duplication.
- Against: three high defects sit in the paths every player takes (choosing a club, starting a match, winning a cup), and the suite cannot see them because it only runs on the manual clock. State that lives in events is lost whenever a view is born late (H1 and M4 are the same mistake). No automatic gate.
- To reach 8: fix H1-H3 with a real-clock test each, M1 to M4, and add the workflow. For more, evidence from real phones is needed.

Limits of this review: single reviewer, software GL, a machine shared with other agents (times are pessimistic). The "traced" items have not been run.
