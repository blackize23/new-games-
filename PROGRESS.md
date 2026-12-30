# Progress

Newest first. Facts only; scores live in `quality/status.json`.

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
