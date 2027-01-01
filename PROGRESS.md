# Progress

Newest first. Facts only; scores live in `quality/status.json`.

## 2027-01-01
- **Third visual review: 8.2 → 8.5 on average, and no department at its target** (`quality/reviews/visual-iter3.md`). Best: menu 8.8, stadium 8.7.
- **Blind comparison 2**: round 3 wins four scenes, draws one and **loses the save** (`quality/reports/blind-2.md`).
- Answered the same day, not reviewed yet: the contact of a save, the blue cap on the hair, a green of its own for each ground, the ball over the
  crossbar on phones held upright, a shooter who reacts at once.
- Found while checking the production build against the sources: the label of the round stood 43 px off its place for every player (K-012).
- One defect of the critic discarded: the mouse hint on a phone. His picture was taken without touch; with touch the game says "Tap where to dive".
- Checked on a clean copy: types, lint, 991 unit tests, and the 37 browser tests twice, on the sources and on the production build.
- Measured: JS 449 KB gzip (budget 420), 4.9–18.4 KB allocated per frame (budget 2), 59–77 draw calls, no growth on the GPU between matches.

## 2026-12-31
- Round 3 of characters, lighting, cameras, interface, motion, stadium, crowd and effects; round 5 of gameplay. GSAP replaced by an own engine.
- "Una más", the song given by the user, plays in the menu. The silence before a deciding kick stays: the user finds that it moves.
- Gameplay QA 2 found two ways in which leaving a cup tie paid. Closed, with tests.

## 2026-12-30
- **Round 2 delivered and committed** for interface, animation, crowd, cameras, stadium/turf/net and sound. None has its second score yet: the
  critic looks again when characters and animation are in. Evidence: `quality/captures/{ui,animations,crowd,camera,stadium,audio}/iter2/`.
- Grounds are recognisable from the penalty spot; they are built in slices while the old one stays on screen.
- Goal replays look from behind the net, save replays end on the glove, the giant screen celebrates the winner.
- Decoded sound measured in Chromium: menu 121.7 → 24.3 MB, match 99.8 → 56.5 MB. Nobody has listened to the mix yet (K-003).
- Closed from the code review: M5, L6, L7, L9, L10. Gameplay QA (agent 17) started its first round.
- **Independent reviews, first round.** Code 7.0 (`quality/reports/code-review-1.md`: 3 high, 5 medium, 14 low). Visual mean 7.6, every
  department rejected (`quality/reviews/visual-iter1.md`). Improvement round 2 started from both rankings.
- Fixed from the code review: H1 match starting behind the curtain, H2 mouse changing the chosen club, H3 cup lost when leaving the
  ceremony, M1–M4, L1–L6 except L6 and L7, L11–L14. Open: M5 (decoded sound), L6 and L7 (camera), L9, L10.
- Lighting R2: the hush before the shot, dark far stand, clean lens blur, capped rim, mowing lanes.
- Gameplay R2: attributes matter, no dominant shot on Legend, keepers learn visibly (tables in `GAME_DESIGN.md` §3). Pressure never touches
  the reticle of a person.
- Effects R1; goalkeeper kits can no longer be mistaken for the shooter's.
- Departments with a first round delivered: 01–15. Audio, effects, physics, gameplay, AI, tournament and performance have **no independent
  score yet**.

## 2026-12-29
- Phase 1 started: contracts, rig spec, clip spec, design documents, 21 agent definitions.
- Playable shootout: physics, shot system, keeper, AI, rules, engine, characters, clips.
