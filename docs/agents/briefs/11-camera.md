# Brief 11 — Camera director
Read also `CameraDirector/ShotName/FrameContext` in viewContracts.ts, GameEvents, `src/gameplay/MatchFlow.ts`, `src/engine/World.ts`, GAME_DESIGN.md §2, §4, §7. Own `src/camera/`.
- Each ShotName is a small function of (time in shot, snapshot, subject, aspect) → position, target, fov, roll, DOF. Blends are eased and velocity-continuous; hard cuts allowed for replays. Handheld noise (seeded, subtle), trauma shake, FOV punch, spring follow without lag jitter. `reducedMotion` and `cameraShake` respected.
- kickerView: low, behind and slightly to the side of the ball so the run-up never hides the goal or the reticle; goal fills ~55–60 % of the width in 16:9; on portrait adapt distance/fov so the whole goal always fits with margin; gentle push-in with pressure and during the run.
- keeperView: behind the net, keeper from the back in the lower third, kicker and ball clear in the centre, net readable but not annoying.
- Presentation: menuOrbit (slow promotional dolly around the ball on the spot with the goal and stands), splash, stadiumIntro, faceoff (split between kicker eyes and keeper eyes), walkup, goalReaction (follows the scorer's celebration), saveReaction, missReaction (slow retreat), replays (behind the net, side tracking, low ball follow, keeper cam)
  chosen by outcome with slow motion at the exact moment through TimeDirector suggestions (export `suggestReplay(outcome): ReplayPlan`), portrait, trophy.
- Unit tests: goal corners inside the safe NDC area in both roles for aspects 21:9, 16:9, 4:3, 1:1, 9:16, 9:19.5; continuity of blends; camera never below 0.12 m or inside the goal frame.
Verify in the real game with Playwright (port 5187): sequences of frames for each shot. ≥ 3 rounds. Evidence in `quality/captures/camera/iter1/`.
