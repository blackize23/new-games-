# Code review 2 — Agent 21

Commit `9d2180c`, read from a detached worktree (not the live tree, which agents 02 and 03 were editing). I wrote none of this code.

**codeQuality: 8.4 / 10** (review 1: 7.0; target 9.0). Not signed for release yet: N1 and N2 first.

Run here: `tsc --noEmit` clean, `eslint src tests tools` clean, 270/270 unit tests in core, engine, audio, camera and stadium. Not run: the browser suites, the other unit folders, the build, any GPU measurement. "Proved" means that I ran the real code in a scratch test; "traced" means that I only read it.

Since then `570c787` landed. It frees the two textures the grounds shared when the game is disposed, a leak that I had judged sound and missed. I read that change only; N1 is still there (`World.ts:187-189`).

## Findings of review 1

| Id | State | Proof |
|---|---|---|
| H1 flow ran before its screen | fixed | `src/engine/World.ts:248,274,362`, `src/core/App.ts:329`; `app.test.ts:93`, real clock in `realtime.spec.ts:29` |
| H2 a mouse passing over a crest chose it | fixed | `src/ui/screens/teamselect.ts:44`; `ui-screens.spec.ts:160` |
| H3 result lost when leaving the ceremony | fixed | `src/gameplay/MatchFlow.ts:284`, `App.ts:122-125,366-381`; `app.test.ts:152-231` (removing the guard breaks 2 tests) |
| M1 legend titles by the level of the final | fixed | `src/tournaments/progression.ts:75-78`, `App.ts:378` |
| M2 dynamic resolution on slow displays | fixed | `src/engine/quality.ts:231-263`; my feed at 11 rates from 24 to 144 Hz always returns to scale 1.00 (24 Hz needs 41 s) |
| M3 lost WebGL context | fixed | `src/main.ts:67-69`, `App.ts:228-234`; `realtime.spec.ts:40` |
| M4 views rebuilt mid-match forgot the match | fixed | `World.ts:205,502`, `engine/MatchMemory.ts:63`; `matchMemory.test.ts:92`. Side effect: N3 |
| M5 122 MB of decoded sound | fixed | `src/audio/library.ts:115`, `director.ts:151` (removing it breaks a test). The 24 MB figure is theirs, I did not measure it |
| L1 mixed languages on the screen | fixed | `src/stadium/screens.ts:38`, `World.ts:59-62` |
| L2 stadium row and ground differ | fixed | `teamselect.ts:138` |
| L3 `?quality=constructor` | fixed | `main.ts:36`; `realtime.spec.ts:74` |
| L4 misplaced comments | fixed | `App.ts:26-31`, `Staging.ts:10-13`, `AppApi.ts:134-150` |
| L5 no unit tests of App, World, Staging | partly | App and Staging yes, World no: N2 |
| L6 broken pictures when the phone turns | fixed | `src/camera/index.ts:121,144`; my probe gives 0 bad frames in 7 cases; a repo test guards it |
| L7 allocation per frame | partly | Camera, `actor.ts` and `LightRig` clean. Last measure 5.8 / 11.7 / 13.5 KB against 2 KB (K-005) |
| L8 stale performance report | partly | Measured at `f21a7ee`, before this round's 3,367 added lines in `src` |
| L9 net solver never slept | fixed | `src/stadium/net.ts:76-82`; `net.test.ts` |
| L10 building a ground blocks | partly | The stadium is sliced. Crowd, net and lights are not (`engine/Arena.ts:18-25`), and see N1 |
| L11 no CI for the game | fixed | `.github/workflows/ci.yml`: types, lint, unit tests, build. No browser suite: N2 |
| L12 standard ball in the wardrobe | fixed | `src/core/constants.ts:7`, shared by both users |
| L13 interface traps | partly | Escape in the name, same club twice, training record: fixed. A losing cup tie can still be left and replayed: `app.test.ts:212` asserts it, no design document says so |
| L14 shared cache of the tools | fixed | `tools/capture/harness.mjs`, one folder per process |

17 fixed, 5 partly, 0 untouched.

## New findings

### N1 - medium - A ground asked for twice is built in one piece, the freeze the slices exist to avoid (proved)
- Where: `src/engine/World.ts:187-189`, `src/stadium/index.ts:26-40`. Owners: 01 and 04.
- Scenario: in team selection, change the stadium and press KICK OFF before it has appeared. `App.startMatch` asks for the same ground, `prepareStadium` drops the work in progress and starts over. The first call gets `false`, `World` ignores it, sees that the ground is still wanted and builds it synchronously. The second preparation is thrown away. Going to another ground and back while it loads does the same.
- Proof: with the real `World.setStadium` and `prepareStadium` over a six-step fake ground: `h0 h1 h2 h0 h0 h1 h2 h3 h4 h5 BUILT harbor IN ONE PIECE`. The final ground is always right; only the freeze is wrong. I did not measure its length.
- Fix (tried in the scratch copy, all four cases then come from the shelf): `prepareStadium` returns the promise in progress for the same ground and tier, `createStadium` clears it, and `World` repeats the call while it resolves to `false` and the ground is still wanted. Add those four cases as a unit test.

### N2 - medium - The riskiest class has no automatic guard
- Where: `src/engine/World.ts` (no unit test creates it or calls it), `.github/workflows/ci.yml` (no Playwright). Owners: 17 and 01.
- Proof: I broke three behaviours one at a time and the related unit folders stayed green: `World` ignores `held` (H1 again, 84/84), `setQuality` stops telling the new views about the match (M4 again, 70/70), an abandoned preparation never stops (77/77). `app.test.ts` uses a `FakeWorld` that copies the `held` rule, so it cannot see the real one break. `realtime.spec.ts` should catch the first, but nobody runs it automatically.
- Fix: run `realtime.spec.ts` and `flows.spec.ts` in CI; unit tests for `setStadium` (N1), `setQuality` in the middle of a match and `play()` called on the prototype with a small fake, as I did here.

### N3 - low - Coming back from the settings makes the stands celebrate the same goal again (proved)
- Where: `src/engine/World.ts:275`, `src/engine/MatchMemory.ts:63`. Owners: 01 and 05.
- Scenario: pause seconds after a goal, open the settings, return. `play()` repeats `kick:outcome`, which is an event and not a state. In my run the crowd went from `spur/idle/chant` back to `erupt/roar/groan` and the smoke started again. `Hush` has the same handler (traced). A change of quality there repeats it twice (traced).
- Fix: only repeat `kick:outcome` to views that were just born, or mark it as repeated so that views adopt the mood without the burst.

### N4 - low - Keys still work on the hidden menu under the "no picture" notice (traced)
- Where: `src/ui/index.ts:72-74`, `src/main.ts:94`. Owner: 12.
- Scenario: the context is lost during a cup tie. The opaque notice covers the pause menu, but arrows and Enter still move and press it: the player can leave the match blind. After 4 s the same Enter both reloads and presses the hidden button.
- Fix: open the notice as a focus scope, or ignore nav, confirm and back while it is shown.

### N5 - low - The same knowledge in two places
| What | Where | Owner |
|---|---|---|
| Who is playing a cup final (`tournament && stakes >= 1`) | `gameplay/MatchFlow.ts:246`, `audio/director.ts:197` | 14 |
| Keeper crouch 0.1 s | `gameplay/tuning.ts:145`, `audio/director.ts:24` | 14 |
| Run-up of 1.4 s | the clip, `audio/director.ts:20` | 14 |
| Volume of the goal and its margins | `camera/volumes.ts:42-45`, `camera/orbit.ts:18,50,61` | 11 |
| "This kick decides": 0.58, 0.62, 0.6, 0.62 | `Staging.ts:32,124`, `crowd/director.ts:25`, `ReactionDirector.ts:128` | 01, 05, 03 |
| Corner of the visitors 0.065 / 1.6 / 114 | `crowd/people.ts:32,81`, `stadium/kit/visitors.ts:5-7` (a test compares them, so it cannot drift) | 04, 05 |

Scenario: somebody retunes the dive or the final and the sound is late or missing, with every test green. Fix: export them once from `src/gameplay` or `src/core/constants.ts`.

### N6 - low - One empty visitor block would take down every flag (proved in a made-up ground)
- Where: `src/crowd/flags.ts:48-50`. Owner: 05. The away quota is filled first; with no away seats the loop spends all its tries there and raises 0 of 14, 34 or 64 flags. The three present grounds do offer seats, so it only waits for a fourth. Fix: skip the quota when `ends.away` is empty, as is done for the home end.

### N7 - low - Leftovers of a prepared ground (traced)
- Where: `src/stadium/index.ts:17`, `src/stadium/Venue.ts:254-256`. Owner: 04. If the player returns to the ground on screen after a preparation has finished, its canvases and geometry stay in memory until the next build. And a ground painted before the web fonts arrive keeps the fallback font if they load before moving in, because `refreshFonts` then finds them ready and returns. Fix: drop `ready` when the ground is not wanted; remember whether the fonts were there when painting.

### N8 - low - Small things
- `src/engine/viewContracts.ts:175` `EngineServices` is not used anywhere. Owner 01.
- `src/camera/performers.ts`: `faceoff` divides by `duration / 2`; an explicit duration of 0 gives NaN. Not reachable today. Owner 11.

## Reviewed and found sound
Tickets of `App` in every start and exit; replacing one ground by another; `ViewBus` letting go of both sides; load and release races of the sound library; clean-up of audio nodes and timers; the context notice; storage behind try/catch; `html:` receives only the game's own icons and crests, never typed text; no `three` import in physics, gameplay, ai, tournaments or core; `Math.random` never reaches the simulation; no skipped or focused test.

## Behaviour without a test
Same ground asked twice (N1) - contents of the views after changing quality mid-match (the browser test only counts geometries and textures) - return from the settings after an outcome (N3) - keys under the notice (N4) - an error while a ground is built (the old one has already been thrown away, `World.ts:496-498`).

## Why 8.4
Up: every high and medium finding is really fixed, with a cause removed and not a patch, and the three behaviours I broke in `App`, the sound library and the camera were caught by unit tests at once. Down: N1 sits on the most natural path of the menu (-0.5); the class that joins everything has no automatic guard (-0.5); the project's own budgets are still exceeded and unmeasured since (allocation up to 6.7 times, JS 432 KB against 420) (-0.4); duplicated knowledge and small traps (-0.2). With N1, N2 and a new performance report inside budget I would give 9.
