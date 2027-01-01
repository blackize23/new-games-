# Animation: how to use it

1. `new KickerAnimator(markers).pose(snapshot, extras)` and `new KeeperAnimator(markers).pose(snapshot, extras)` return a `CharacterPose` for `CharacterActor.applyPose`. Pure functions of the snapshot: replays and slow motion may call them in any time order. The returned object is reused by the next call.
2. `extras` = `{ nerves 0..1, time (idle loops only), reaction }`. `markers` = `clips.json` (`CharacterFactory.markers`).
3. `pose.position` / `pose.yaw` place the actor's origin (clip space), not the pelvis. Root motion lives on the `root` bone; `rootScale` stays 1.
4. `footTarget` is the world position of the kicking **ankle** (`foot_L/R` bone), not of the ball. It only has weight ±0.1 s around contact.
5. `hands` is the midpoint between the **gloves** = `snapshot.keeper.hands`. When the simulated reach is longer than the arms the whole body follows, up to 0.2 m, so the visible chest may leave `keeper.chest` by that much. `pose.armStretch` (0 … 0.22) lengthens both arms from the shoulder out in the flight of a side dive, with arms that are short for the head: the gloves stay on the ball and the body hangs further back. It is 0 on the ground.
6. `hipYaw` / `chestYaw` follow `kicker.tell`: this is the information an attentive goalkeeper reads. Do not damp it.
7. Boot meets ball at the clip marker `contact` = `TUNING.strike.lead` (0.20 s after `strike` begins). Fire impact effects on `kick:strike`, never on a clip time.
8. Dives are time-warped: `launch` = simulated take-off, `extend` = full stretch, `land` = touchdown. `toeOff` (last boot leaves the turf) and `settle` are for sound and dust.
9. After the kick: `reactions.begin(snapshot, { importance, decisive, seed })` once `outcome` is set, then pass `reactions.kicker(t)` / `reactions.keeper(t)` as `extras.reaction`, with `t` = seconds since `begin`. Any length works: the last pose keeps breathing.
10. A caught ball stays in the gloves: `reactions.keeper` returns null and the keeper keeps hugging it. Draw the ball at `snapshot.ball`.
11. Before the kick: `reactions.walkup(t, duration, foot)`; it ends exactly in the idle stance. With 2.9 s or more the shooter also places the ball.
12. Trophy: `reactions.trophy(t, origin, yaw)`; the cup belongs at `getPoint('handMid')` from marker `lift` on. Menus: `reactions.portrait(time, origin, yaw, face)`.
13. Left-footers use mirrored `_L` clips. `k_idle`, `k_place_ball` and `k_walkback` exist once and are turned round the ball by `LEFT_FOOT_TURN`.
14. Rebuild with `/opt/bpyenv/bin/python tools/blender/build_clips.py` (30 s; prints the checks; `--sheets DIR --only TEXT` draws contact sheets). It writes `clips.glb`, `clips.json` and `src/animations/clipTracks.generated.ts` together: commit the three.
15. Look at it in the game's own simulation: `node tools/lab/clips-capture.mjs OUT [scenario]`, or play `tools/lab/clips.html?play=power&cam=kicker` on port 5183.
