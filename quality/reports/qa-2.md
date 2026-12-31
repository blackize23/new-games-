# QA 2 — Gameplay (agent 17)

Checked on `dd9609f` (the changes are in `d2f6c05`) in a clean worktree, `src` untouched. No commit since then touches gameplay, ai, tournaments, core, input or animations; the uncommitted camera and UI work in the live tree was **not** tested.
Browser: Chromium with SwiftShader and a manual clock. Every "person" below is a model with assumed reaction, hand and eyesight, not a real player: read the differences, not the third digit. No real person has played this build for me.
Reviewer: agent 21.

## Verdict
The two rules that broke the core gesture (M6, L7) are fixed and hold under attack. A cup tie now resumes correctly, but **leaving still pays in two ways**. In goal, the marker gives nothing for being quick and accurate on rookie, and on a phone the body cannot be read. The emotion figures are healthy.

## 1. Round 1 findings
| | Now | Evidence |
|---|---|---|
| **M1** rival shoots on the whistle | **Closed** | First match of a life, seeds 5 and 11: whistle to run 3.52 s, run to strike 1.2-1.5 s (was 0 and 1.5). His second kick: 2.7-2.8 s. The 2.5 s wait of later matches was read in the code, not timed |
| **M2** skill in goal hardly pays | **Reopened, smaller** | Reading the body now pays at 1280x720 (22 → 32 % on rookie), but not on phones, and the marker does not pay on rookie. See 3 |
| **M3** a cup match can be repeated | **Partly open** | Resume works, and the repeated match has other shots; two ways out still pay. See 2 |
| **M4** skilled shooters fear nothing | **Closed** | Skilled, clean techniques: 72-90 / 63-82 / 53-74 % (was 94-97 and 85-89 on rookie and pro) |
| **M5** training says nothing | **Closed** | Every failed dive names a cause in one line (`lesson.jpg`). "Too late" and "Too early" were seen only in the unit tests. The advice itself has a problem: M7 |
| **M6** quick taps add up to a shot | **Closed** | 9 rhythms x 40 series and 300 irregular taps in the input chain, 4 rhythms in the browser: 0 shots |
| **L2** newer career lost | **Closed** | `m11.progress.bad` keeps the copy, also after a match |
| **L5** versus feeds the rivals' memory | **Closed** | 3 kicks with one person: 2 remembered; with two people: 0 |
| **L6** turning the screen moves the aim | **Closed** | 800x450 ↔ 450x800 in the run: aim stays at (2.60, 1.00), both perfect goals. Not tried with a real finger |
| **L7** press held from the walk-up | **Closed** | Runs at 0.28 s with one person and in versus; pause, short tap and the rival's walk-up spend nothing |

L3 and L4 were not in this round and were not repeated.

## 2. The new rules under attack
**Resume holds** (seed 77, `aurea`, rookie): left at 0-0, after 3 kicks, reloaded straight after resuming, three times in a row, in sudden death (5-5, and 6-5 with the ball in the air), and in every round up to the final. A deciding miss left by the menu eliminates, and still does after a reload. A quick match asked for with a cup kick in the air counts that kick.
**Damaged saves:** old save, null, text, already decided, kicks after the end, 4,000 kicks long: all start at 0-0. 4,000 random damages: 0 bad matches.
**Queued press while he walks back:** held, it starts at the mark and reaches a normal shot; let go, it spends nothing; the same with pause, Enter joining, or the system taking the finger.

**Leaving still pays:**
| | Steps | Result |
|---|---|---|
| Reload or close with the ball in the air | cup kick, miss, reload before the verdict | The kick is offered again with new luck, even the deciding miss |
| Goalkeeper quits by the menu before the strike | rival running, body unclear, Escape → Quit → Resume | Another shot from him, as often as wanted. Average person at 1280x720: saves 26/25/24 → **33/36/40 %** on the kicks he stays for, by leaving about 4 in 10 |

## 3. The goalkeeper with the new camera
Pixels between the same kick aimed 2.6 m left and 2.6 m right, chest / hips:
| | Kicker tall | run 0.1 | 0.25 | 0.4 | 0.5 | 0.6 | 0.75 | 0.9 | strike | contact |
|---|---|---|---|---|---|---|---|---|---|---|
| 1280x720 | 137-165 | 4.1/0.7 | 10.2/1.7 | 13.7/2.6 | 16.1/2.7 | 17.3/2.9 | 16.1/3.4 | 10.0/2.5 | 7.7/1.9 | 18.7/4.2 |
| 844x390 | 74-89 | 1.8/0.1 | 5.2/0.6 | 6.9/1.0 | 8.3/0.9 | 8.9/1.0 | 8.3/1.4 | 5.2/1.0 | 4.1/0.8 | 10.7/2.6 |
| 390x844 | 51-60 | 1.3/0.1 | 3.5/0.3 | 4.8/0.6 | 5.8/0.6 | 6.1/0.6 | 5.4/0.6 | 2.8/0.1 | 1.6/0.2 | 4.2/0.7 |

- **The hips never move more than 4 px, and under 1 px on an upright phone.** The chest carries the message, and it fades between 0.75 and the strike, when the body is most honest (`body-left-right.jpg`).
- The marker's circle shrinks from 183 to 42 px at 1280x720 (99 → 23, 61 → 14 on the phones); its centre can start 0.8 m off (114 / 62 / 38 px).
- The body tells the truth 0.25 s before the strike in 72-75 / 63-65 / 52-53 % of the kicks, and always at the strike.
- Real time from the marker to the last useful dive, median: 0.59 / 0.42 / 0.28 s.

Saves %, rookie / pro / legend, 1,000 kicks (about ±3). Design: guess 10-15, average 22-28, skilled 38-45 / 34-40 / 30-36.
| | Newcomer | Average | Skilled |
|---|---|---|---|
| Follows the marker, any screen | 22/16/10 | 28/23/17 | 27/24/21 |
| Reads the body, 1280x720 | 22/20/19 | 26/25/24 | 32/32/31 |
| Reads the body, 844x390 | 19/17/17 | 23/21/22 | 28/29/28 |
| Reads the body, 390x844 | 16/14/16 | 17/19/20 | 22/23/25 |
| Pauses at the strike to look, 1280x720 | | 29/29/30 | |

Guessing gives 12/12/14. Whoever knows the exact spot saves 86/90/93 % of the shots on target with the best single moment for all kicks (was 71/77/83); the design asks for 92.

**Does a skilled person who waits for the marker save less than an average one on rookie (24 against 27)?** The figure reproduces with my round 1 model. With eyesight in pixels and 2,600 kicks they are **equal**: 27.5 against 27.2 (pro 25.2 against 21.8, legend 19.4 against 14.7). So "less" is not proven; "no more" is.
**Is it fair? No.** An accurate finger that taps 0.2 s after the marker saves 23-25 % on rookie; at 0.4-0.5 s, 30-32 %. The first marker is too far off, so being quick is punished.

**Proposal** (marker followers, newcomer / average / skilled on each level):
| `TUNING.assist` | rookie | pro | legend |
|---|---|---|---|
| now | 23 / 28 / 27 | 16 / 23 / 23 | 9 / 17 / 21 |
| **`landingBias` .62 → .40** | 26 / 35 / 42 | 17 / 29 / 38 | 9 / 20 / 33 |
| also `landingDelay` .05 → 0 | 32 / 39 / 44 | 23 / 33 / 43 | 15 / 27 / 39 |
| `landingRadius` .8 → .2 instead | 25 / 35 / 43 | 16 / 28 / 38 | 8 / 20 / 32 |

1. `landingBias` .40. Skilled lands inside its band on all three levels and nobody loses. Cost: the average person on rookie goes to 35 %, above the 22-28 of the design, on a level he already wins 76 % of the time. Agent 08 has to choose: accept it, or use about .50 (not measured).
2. `landingDelay` 0 **on rookie only**: it is what helps the newcomer.
3. Turn the body 1.6 times more. At 1280x720 it gives +2 to +4 points. On an upright phone +1 to +5, mostly 2, and nobody passes 27 %: there the marker has to do the work.

## 4. The test numbers
- **Nothing dominates for people.** Best techniques, average: change of side and feint 79/72/62-66, mid height 80/73/62. Skilled: 90/80-82/67-71 against 88/80/74 for the high corner. Repeated 12 times on pro and legend, these fall to 50-78 %.
- **Good equals perfect on low shots on legend: real, not noise.** Same places, 4,000 kicks, ±1.5: 55.7 against 54.7. Over all heights perfect wins clearly, 57.8 against 42.4.
- **The margin of the test is not a measure.** It compares good timing at any height (42.4) with an overhit that is always low (39.9). With 4,000 kicks the margin is **2.5 ± 2.2**; the 4.7 comes from 700 kicks and one seed. In the same low places good timing wins by 15 points, so the game is right. Compare equal heights, with 4,000 kicks.
- **New, L8: on rookie, mid height, perfect timing is worse than an early release.** 3,000 kicks: 91.9 % at charge 0.62, 89.3 at 0.74, **84.8 at 0.90**. On pro it is the right way round (55.9 / 67.3 / 73.6). Cause not found.

## 5. Emotion
600 whole matches per cell at 1280x720, person against machine; ±4 points. Length assumes 1.2-2.5 s of thinking per kick.
| | Wins | Reaches the 5th round | Decided by the 10th kick or later | Sudden death | Over in 6-7 kicks | By 3 or more |
|---|---|---|---|---|---|---|
| Newcomer rookie | 58 % | 76 | 54 | 27 | 8 | 6 |
| Newcomer pro | 29 % | 70 | 48 | 24 | 12 | 8 |
| Newcomer legend | **7 %** | 55 | 30 | 12 | **25** | 17 |
| Average rookie | 76 % | 71 | 48 | 26 | 11 | 7 |
| Average pro | 58 % | 74 | 48 | 24 | 10 | 7 |
| Average legend | 26 % | 71 | 50 | 23 | 13 | 9 |
| Skilled rookie | **89 %** | 61 | 38 | 16 | 19 | 14 |
| Skilled pro | 80 % | 66 | 45 | 22 | 16 | 11 |
| Skilled legend | 52 % | 77 | 55 | 27 | 10 | 7 |

- **Length is right:** 0.9-1.1 minutes skipping, 1.5-1.7 watching everything, 9 in 10 under 1.6. The longest of 5,400 had 34 kicks; more than 20 kicks is about 1-2 % in theory.
- **Tension is right:** the format alone, with equal sides at 72 %, gives 77 / 54 / 28 %. The game reaches that wherever level and person match.
- **Too one-sided at two ends:** a newcomer on legend, and a skilled person on rookie. The first is what legend is for. For the second, suggest the next level after two easy wins; do not touch the kicks. The proposal in 3 would raise the wins on rookie further.

## Open bugs
### MEDIUM
- **M3a. Reload or close with the ball in the air throws the kick away.** `src/main.ts` (`pagehide` → `App.keep()`) saves only the training score. Suggestion: conclude the kick there, as the menu does.
- **M3b. The goalkeeper can refuse a shot by quitting before the strike.** `MatchFlow.conclude`. Suggestion: once the rival has started his run, leaving counts it, or keep his shot fixed when the tie resumes.
- **M2. The marker punishes the quick tap** on rookie and pro. `src/gameplay/tuning.ts`, `assist`.
- **M7 (new). The game advises watching something that cannot be seen.** "Otro lado, mira su cadera" (`lesson_side`), while the hips move 0.1-0.7 px on an upright phone and at most 4 px on a desktop. Name the chest or the shoulders, or turn the hips more (`KickerAnimator.bodyLanguage`).
### LOW
- L8. Rookie, mid height: see 4.
- L9. A second tab opened before the elimination goes on playing and overwrites the save with a win. No `storage` listener.
- L10. The chevron of "SEGUIR 6-5" falls outside its button at 960x540 (`resume-sudden-death.jpg`).
- L11. `tests/unit/physics/netsim.test.ts` "cost" measures wall time: it failed once with the machine at load 15 and passed alone.

## Scores
| | Score | Round 1 | Target | Why |
|---|---|---|---|---|
| gameplay | **9.0** | 8.6 | 9.5 | The gesture survived every attack, nothing dominates, tension and length are right. L8 and the two exits remain |
| gameFeel | **8.4** | 8.3 | 9.5 | Training explains itself and the first kick can be read. Weight, latency, smoothness and sound not judged, so no more than this |
| goalkeeper | **8.0** | 7.5 | 9.5 | Reading pays on a desktop and the exact spot is rewarded; the marker is unfair to the quick, the phone hides the body (M2, M7) |
| ai | **8.8** | 8.6 | 9 | Waits for the person, lies more on higher levels, no repeated shots. Rookie at mid height is odd (L8) |
| tournament | **8.5** | 8.1 | 9 | Resume and damaged saves are solid; M3a and M3b still take risk out of the cup |

## Tests
- Added `tests/unit/tournaments/resume.test.ts` (2 tests): a tie resumes in every round up to the final, and no damaged save opens a decided match. Each test fails when I break the rule it guards.
- Unit suite on `dd9609f`, in parts because of the load: all pass except L11, which passes alone. `qa-play.spec.ts`: 3 of 3. **The rest of the Playwright suite was not run in this round.**
- M3a, M3b and L9 have no committed test, because it would fail today. Scripts: `/tmp/claude-0/s/736122030603/scratchpad/a17/jobs/cr.cjs`, `cr2.cjs`, `cr3.cjs`.

## Not tested
Real people, real phones and fingers, frame rate, sound, the uncommitted camera and UI work, `landingBias` .50, the proposals combined with whole matches, versus with two modelled people.

Evidence: `quality/captures/qa/iter2/`.
