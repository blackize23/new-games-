# QA 1 — Gameplay (agent 17)

Two builds: **`660d34c`** (first pass, 30 December 2026) and **`d8c3b25` / `958f84e`** (check of the control fixes, 31 December; `958f84e` only changes a test).
Clean worktrees, production build, Chromium + SwiftShader. Method: Playwright with real mouse, keyboard and touch events on the manual clock; an independent brute-force
referee; balance on the real `KickSim` with modelled people. Each result says its build when it matters. Reviewer of this report: agent 21.

## Verdict
**The three HIGH bugs of the first pass are closed on `d8c3b25`; no BLOCKER or HIGH is open.** The fix brings one new MEDIUM (M6: long quick taps still shoot).
Open: 6 MEDIUM, 6 LOW. Not at the targets yet: goalkeeping (M1, M2) and the cup that can be repeated (M3) weigh most.

| Area | Verdict |
|---|---|
| 1. Every mode to its end | Pass. 0 console errors in every run |
| 2. Rules | Pass. 4 000 shootouts and every played match agree with the independent referee |
| 3. Nasty input | Failed on `660d34c` (H1, H2, H3). On `d8c3b25`: pass, except M6 and two LOW |
| 4. Fairness | Pass: the keeper does not know the final aim |
| 4. Balance | Pass for shooting (no dominant action); weak for goalkeeping (M2) |
| 4. Aim precision | The three grounds and the decisive view behave alike; a still pointer strikes where the reticle is (H1 closed) |
| 5. Pressure | Pass: controls exact, only the sweet zone narrows, and the dial shows it |
| 6. First minute | Understandable as shooter; too fast as goalkeeper (M1) |

## The control fixes, checked on `d8c3b25`
Same steps as on `660d34c`, same seeds.

| Bug | Before (`660d34c`) | After | State |
|---|---|---|---|
| **H1** a still pointer strikes elsewhere | 0.23-0.26 m inwards and up to 0.44 m low; still finger at (3.10, 0.05) upright: Panenka down the middle | 9 of 9 (finger 390x844 and 844x390, mouse 1280x720): reticle identical from press to release, ball within 0.07 m of it, never a Panenka | **Closed** |
| **H2** the second tap of a skip shoots | soft shot at meter 0; tapping 6 times a second, 5 of 5 | double tap in the walk-up: kick still to be taken; 40 taps, 5 of 5 without a shot; as goalkeeper the dive is not spent | **Closed**, but see M6 |
| **H3** a pause in the run costs the kick | 4 of 4 overhit | Escape with mouse, Escape with Enter, blur, hidden page: 4 of 4 frozen at meter 0.403 and still there 9 s later; a hold goes on | **Closed** |
| **L1** drag from the pause button shoots | started the run | nothing | **Closed** |

Attacks on the new rules:

| Attack | Result |
|---|---|
| Hold that begins 0 to 0.3 s after a skip | The run starts at 0.3 s, never earlier; later presses start in the next frame. The release works |
| Release 1 to 20 frames after the press | Up to 0.20 s the run is taken back and the kick is ready again; from the first foot on, it shoots. No third state |
| `touchcancel` at 12 moments, meter 0.30 to 0.85 | 12 of 12 frozen; 0.15 s of a new finger does nothing, 0.25 s goes on |
| Versus, one finger on the pad and one on the pitch, frozen | Pad and keys move nothing. The shooter goes on and lets go with the pad still held (single lift simulated with a pointer event) |
| Two pauses in one run, Escape again while it waits or during the proving hold | Waits every time |
| Go on with another device (finger, then Enter) | Goes on, same aim, same meter |
| Training, restart and quit while frozen | Right in the three; the next kick starts clean |
| Sudden death, kicks 11 to 14 frozen by the system | 7-6 after 14; order, score and statistics agree with the referee |
| False starts (4 per kick) to fool the AI goalkeeper | Nothing: 79/77/66 against 80/76/66 % goals, 0 early dives (2 shots, 1 000 kicks per cell) |

**Does pausing just before the sweet zone pay?** Real input chain, 1 000 kicks per cell, zone of 108 ms, seeds `mixSeed(300/301, i)`. Perfect releases:

| Person | No pause | One pause | One pause, lets go early on purpose | As many as he likes | As many, early on purpose |
|---|---|---|---|---|---|
| Average (±55 ms) | 66 % | 62 % | 69 % | 67 % (7 pauses) | **85 %** (25 pauses) |
| Skilled (±28 ms) | 91 % | 94 % | 97 % | 98 % (11 pauses) | 96 % (35 pauses) |

One pause gives no real advantage. Abuse exists because letting go before the 0.2 s costs nothing, but it takes about 25 pauses per kick, and its ceiling is small: an average person
with *always* perfect timing would score 85/80/66 % low and 94/85/71 % at mid height, against 80/76/66 and 85/76/67. Model limit: it gives people the same timing error after a pause as before it.
A goalkeeper who pauses at the strike to read the hips saves 30/30/29 % against 28/27/25 %: within the error or near it.

## Open bugs
### MEDIUM
- **M6 (new, from the fix of H2). Long quick taps add up to a shot.** Every press goes on from where the step back had got to, so taps longer than the gaps reach the first foot.
  Steps: `d8c3b25`, seed 60, kick ready, clicks of 120 ms, 90 ms apart. Expected: "a tap is not a kick" (GAME_DESIGN §1). Actual: soft shot at meter 0.15 on the 5th click (6th if they start in the walk-up).
  Input chain, 40 series each: 90/70 ms shoots in 40 of 40 (median 7th tap), 100/60 on the 4th, 150/50 on the 2nd, 80/80 in 8 of 40, 60/100 never. Suspect: `src/gameplay/KickSim.ts` (`startRun` while `retreating`).
  Suggestion: take the run back when *this* press lasted under 0.2 s, or start again only from the mark. Script: `/tmp/claude-0/s/736122030603/scratchpad/a17/sim2/taps.test.ts` (it needs a worktree of the repository at `a17/wt2`).
- **M1. The rival shoots on the whistle.** First kick as goalkeeper: hint and run-up start in the same instant (4.75 s), strike at 6.25 s: a newcomer has 1.5 s to read
  and act (`f4-first-hint.jpg`). `ShooterBrain` waits 0.8-2.2 s, but on `kicker.t`, which has been running since the presentation: by the whistle 4.8 s have gone on
  the first kick (always immediate) and 1.6 s on the others (from the ranges, 57 % immediate). Suspect: `src/ai/ShooterBrain.ts`.
- **M2. Goalkeeping skill hardly pays.** Modelled skilled person 27-31 % saves, average person 22-30 %. A keeper who knows the exact spot and leaves at the best moment saves
  only 71 % (rookie), 77 % (pro) and 83 % (legend) of the shots on target; leaving at the strike, 41 % of the high corners on rookie. On rookie and pro a right answer fails one time in four. Suspect: `src/gameplay/keeperModel.ts`.
- **M3. A cup match can be repeated until it is won, with the same shots.** Seed 77, club `aurea`, rookie, final: at 2-3 leave with Escape → Quit; the bracket still says "Play". Second try: the first three rival
  shots are identical to the centimetre ((-2.89, 1.27), (2.35, 1.75), (-1.86, 1.56)); won 4-3, trophy. A reload does the same. Same seed: `src/tournaments/Tournament.ts` (`nextMatch`).
  Suggestion: save the kicks already taken, or at least change the seed.
- **M4. Skilled shooters have little to fear on rookie and pro**: 94-97 % and 85-89 % with any clean technique except the low corner. Legend holds (66-76 %).
- **M5. Training to save says nothing to somebody who fails**: five plain dives to one side or the other gave 0 points and five times "Gol", with no advice.
### LOW
- L2. A career written by a newer version (`schema` 3 inside `m11.progress` v 1) is replaced by an empty one with no `.bad` copy. The other three slots do keep a copy.
- L3. The path to the trophy breaks its scores in two lines ("4-" / "2") at 960x540 (`trophy.jpg`).
- L4. Upright, with the aim at a post, the dial leaves the screen by about a quarter; the lime zone stays visible (`drift-390.jpg`).
- L5. Kicks of a local versus feed the memory that rivals keep of the player (`MatchFlow.settle`; read in the code, not measured).
- L6 (new). Turning the picture in the run moves the aim. Mouse held at (2.6, 1.0), window from 800x450 to 450x800 at meter 0.4, pointer taken to the same goal point: it struck at (3.42, 2.20); back to 800x450, at (1.09, 0.13) as a Panenka.
  On `660d34c` it kept (2.49, 0.8-0.9). Not tried with a real finger. Suspect: `InputManager.locate` compares the pointer before and after the turn in two different pictures.
- L7 (new). Who presses in the walk-up and keeps holding gets nothing: 10 s later the kick is still waiting; he has to let go and press again (input chain; what the screen says then was not looked at).

The referee (4 000 shootouts), the fairness and the pressure checks were repeated on `958f84e` with the same figures. M1-M5 and L2-L5 were found on `660d34c` and not repeated; the files under suspicion of M1, M2, M3 and L2 have not changed since.

## What was played
| Mode | Input, language, ground, seed | Result |
|---|---|---|
| Quick, home, from the menu | mouse, es, La Caldera, pro, 5 | 2-4 after 9 kicks |
| Quick, away | keyboard only, es, Rooftop 11, legend, 6 | 0-3, right early end after 6 |
| Quick, home | touch 390x844, en, Harbor Yard, rookie, 7 | 2-4 after 9 |
| Quick, home | mouse, Harbor Yard, rookie, 12 | 5-3 after 9 |
| Versus, from the menu | mouse + keyboard, 9 | 3-4; the rematch gives the first kick to the other side |
| Versus | two thumbs 390x844, Rooftop 11, 9 | 5-4 |
| Versus, sudden death | touch 844x390, Harbor Yard, 3 | 7-6 after 16; another reached 30-30 after 60 without a disagreement |
| Cup lost, from the menu, reloads | mouse, en, pro, 31 | 5-3, 5-4, out in the semi-final 5-6 in sudden death |
| Cup to the trophy | es, rookie, 77, scripted commands (fast-forward) | champions, 4-3 in the final |
| Cup final lost | mouse, es, 77 | 4-5 |
| Training | mouse | 7 shots (one with goalkeeper) and 5 saves; quits home |

- Score bug compared with the state before every kick; result, statistics and order of kicks recomputed from the raw outcomes; bracket (nodes, scores, who advances) compared with the state after every round: 0 differences.
- Reload of the cup at the draw, in the middle of a match and at the results: same bracket. The giant screen was only checked by eye in a few pictures.
- Pause in intro, walk-up, ready, live, reaction, replay, between and final: frozen and resumed. Release outside the window, mouse and Enter at once: correct. Repeated on `d8c3b25` with the new rule of the run.
- Double click on the seven menu entries, kick off, pause, resume, restart and quit: one action each. 15 changes of quality and language in a kick, 5 matches asked at once in different grounds: the last one wins.
- Storage full, blocked, garbage, newer version: the game starts, plays and says nothing wrong. An older cup save (schema 1) was not run.

## Balance
Goals, %, 1 000 kicks per cell, seeds `mixSeed(170, i)`, pressure 0.35, average squads, aim assist on. ±3 points.
Average person: release ±55 ms, aim ±0.22 m. Skilled: ±28 ms, ±0.10 m. "Repeated": the same shot 12 times to the same side with memory.
Measured on `660d34c`; two rows repeated on `d8c3b25` gave the same figures; average high corner and Panenka measured on `958f84e`.

| Shot | Average R / P / L | repeated P / L | Skilled R / P / L | repeated P / L |
|---|---|---|---|---|
| Placed (0.70), low corner | 82 / 69 / 53 | 59 / 40 | 80 / 70 / 56 | 58 / 36 |
| Perfect, low corner | 80 / 76 / 66 | 67 / 56 | 82 / 79 / 66 | 67 / 50 |
| Perfect, mid height | 85 / 76 / 67 | 71 / 56 | 94 / 85 / 72 | 77 / 56 |
| Perfect, high corner | 82 / 73 / 64 | 63 / 46 | 95 / 87 / 76 | 75 / 53 |
| Power (late on purpose) | 37 / 36 / 35 | 36 / 35 | 37 / 36 / 36 | 35 / 34 |
| Soft (0.40), low corner | 58 / 39 / 10 | 32 / 9 | 57 / 39 / 9 | 32 / 9 |
| Change of side | 85 / 77 / 65 | 76 / 61 | 97 / 88 / 72 | 82 / 64 |
| Panenka | 63 / 51 / 54 | 26 / 17 | 65 / 52 / 55 | 27 / 17 |
| Feint, then away from the keeper | 83 / 78 / 67 | 73 / 60 | 95 / 89 / 74 | 82 / 64 |
| Centre, high | 60 / 43 / 47 | 21 / 13 | 69 / 50 / 52 | 24 / 15 |
| Tap (let go at once) | 54 / 39 / 8 | 33 / 8 | 54 / 39 / 8 | 34 / 8 |

No action dominates: five techniques are within 3 points for an average person on legend. Repeating costs 9-20 points on a low corner and up to 38 on a Panenka; a change of side resists best (1-8). Late power misses 61 %: never worth it.

| In goal, saves %, seeds `mixSeed(270, i)` | Rookie | Pro | Legend |
|---|---|---|---|
| Average, waits for the marker / reads the hips | 30 / 28 | 27 / 27 | 22 / 25 |
| Skilled, waits for the marker / reads the hips | 30 / 31 | 28 / 31 | 27 / 30 |
| Guesses at the strike / always the same corner / always the centre | 11 / 12 / 5 | 12 / 12 / 5 | 12 / 14 / 6 |
| Knows the exact spot; dives at -0.15 / 0 / +0.05 / +0.1 / +0.2 s (shots on target, seeds `mixSeed(271, i)`) | 45 / 65 / 71 / 70 / 61 | 49 / 71 / 77 / 71 / 57 | 51 / 81 / 83 / 67 / 48 |

**Does the keeper know the final aim?** No. Body language frozen, final aim moved among three far places: 506 / 381 / 458 decisions before the strike (of 1 000 per level), 0 changed.

**Pressure.** 12 000 kicks, composure 45 / 72 / 95, P 0 / 0.35 / 0.7 / 1: reticle error 0.0000 m, no lost release, dial and verdict always agree, a perfect ball ends ≤ 0.08 m from the commanded aim, none off target.
Zone 115 → 67 / 84 / 107 ms, as documented.

**Framing.** Width of the goal in pixels, normal / decisive kick:

| | 1280x720 | 390x844 | 844x390 |
|---|---|---|---|
| La Caldera | 569 / 640 | 309 / 305 | 308 / 345 |
| Harbor Yard | 535 / 601 | 309 / 305 | 290 / 325 |
| Rooftop 11 | 529 / 594 | (bad sample) / 305 | 287 / 322 |

The pointer is absolute, so a narrower goal does not move the target: 10 px are 0.13 m in La Caldera and 0.14 m in the other two. The error of a still pointer (H1) was the same everywhere and is gone.

## First minute (es, 1280x720, seed 5, nobody has read anything)
Splash → "Jugar ya" → "A jugar" → match: four clicks and no dead end. Shooter: "Mantén para tomar carrera" and "Suelta en la zona lima" are enough, and "Flojo / Perfecto" teaches. Confusing on `660d34c`: a plain click
shot (now the run is taken back); as goalkeeper there is no time to read (M1); nothing says that the hips give the side away, nor what the marker is; feint and Panenka are never introduced.

## Scores
| | Score | Target | Why |
|---|---|---|---|
| gameplay | **8.6** (7.4 on `660d34c`) | 9.5 | Rules, modes and pressure flawless; H1-H3 closed with proof; M6 is still in the one gesture of the game, and M1, M3, M5 are open |
| gameFeel | **8.3** (7.8 on `660d34c`) | 9.5 | From pictures and numbers only: clear dial, verdicts and boards; the reticle now tells the truth and the pause says what to do (`waiting-844.jpg`). Weight, latency, smoothness and sound not judged, so no more than this |
| goalkeeper | **7.5** | 9.5 | Save rates near the design (22-31 against 25-40 %) but skill hardly pays (M2) and the rival leaves on the whistle (M1) |
| ai | **8.6** | 9 | Proven fair, learns repetition, three real levels; M1, and identical shots when a match is repeated |
| tournament | **8.1** | 9 | Bracket, saves and ceremony right in every check; M3 takes the risk out of the cup; L3 |

## Not tested
Real phones, iOS, gamepad, GPU, frame rate, sound, vibration, real people (every person here is a model). A reload during the trophy ceremony, an older cup save, the real clock beyond the existing suite,
saves by a real person. A finger lifted while another one stays down is a simulated event: the browser tool cannot lift one alone.

## Tests added
- `tests/unit/gameplay/matchPoint.test.ts`, `tests/unit/ai/frozenTell.test.ts`: about 2 s together. Seen failing with a broken sudden death and with a leaked aim.
- `tests/integration/qa-play.spec.ts`: sudden death on every board, Escape in every stage (with the run that waits for a hold), release outside the window. A page each, 28-37 s in total.
  The second one failed when the rule of the pause changed; the other two were not seen failing on broken code.
- H1-H3 were not added again: `tests/unit/gameplay/control.test.ts` covers them with the real camera and input chain. The browser versions fail on `660d34c` and pass on `958f84e`:
  `/tmp/claude-0/s/736122030603/scratchpad/a17/bugs.spec.ts`.

## Whole suite on `958f84e`
Unit: 61 files, 830 tests, all pass, 28 s. Playwright: 33 tests, **32 pass, 0 fail, 1 not finished**; 473 s of tests, one worker, in slices under 60 s (load 5-10, not an empty machine).
Not finished: "settings persist, quality changes on the fly and nothing piles up on the GPU" builds eleven sets of shaders in software and does not fit in 60 s; in the best of three tries it
had passed the checks on tiers and memory and was cut at the final reload. Slowest others: full match 39 s, start of a match 36 s, lost picture 27 s, cup 25 s, dynamic resolution 24 s.

Evidence: `quality/captures/qa/iter1/` (15 JPEG).
