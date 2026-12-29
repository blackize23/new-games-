# Brief 03 — Animation
Read also `docs/architecture/clip-spec.md` (your spec), `tools/blender/rig_spec.py` (use `build_armature` unchanged), `src/gameplay/tuning.ts` (times you must match),
GAME_DESIGN.md §1-4, KickSnapshot/KickerState/KeeperState/CharacterPose/PoseLayer/ClipName in contracts.ts. The character artist models the mesh in parallel; author on
the rig with your own simple proxy body for visualisation (never ship it), then re-check on `public/models/footballer.glb` when it appears.

## A. `tools/blender/build_clips.py` (+ `anim_*.py`) → `public/models/clips.glb`, `public/models/clips.json`
Every ClipName of contracts.ts. Work like a senior animator with code: a small authoring layer (IK targets for feet/hands/pelvis, pole vectors, FK overlays, per-key easing,
overlap offsets for spine/chest/head/arms), dense sampling at 30 fps, pinned feet in contact phases, root motion baked on `root`. Mirror `_R`→`_L` exactly (swap sides, negate X).
Real football mechanics: run-up with accelerating strides, arms counter-swinging and lean; last long stride; plant foot beside the ball; opposite arm thrown out; hip-knee-ankle whip;
trunk over the ball for power, leaning back for chip; follow-through hop. Dives: crossover/power step, coil, push from the near leg, body rotating sideways in the air, both hands
leading (top hand slightly behind for high balls), impact absorbed by forearm-shoulder-hip, slide, settle. Celebrations with personality.
Numerically verify and print: planted-foot drift < 1 cm; boot instep/side to a 0.13 m ball centred (0, 0.13, 0) at `contact` < 2 cm from touching; run end pose = strike start pose;
loop seams; glove midpoint at `extend` = canonical reach (±5 cm); nothing below the ground by > 1.5 cm; no knee/elbow inversion. Clips file ≤ ~2 MB (optimise keys: rotation tracks +
translation only on root/hips).

## B. `src/animations/` (TypeScript, no three.js needed)
- `KickerAnimator`, `KeeperAnimator`: pure functions of snapshot state → `CharacterPose` (reuse one mutable pose object). `new KickerAnimator(markers)`, `.pose(snapshot, extras): CharacterPose`,
  extras = `{ nerves, time, reaction: { clip, t, origin, yaw } | null }`. Constructor takes clip markers (from `clips.json`).
- Kicker: actor at (0,0,11), yaw π. `k_idle`→run (time = run01 × run duration)→stutter blend→strike clip chosen by style (panenka→chip, placed/low/soft→placed, power/high→power),
  short crossfades (≤ 0.12 s) where poses match; look at keeper in idle, then ball in the last strides; hips/chest open towards `tell`; foot IK to the ball around contact.
- Keeper: `gk_idle`/shuffle weight by vx; load+dive: pick and blend high/mid/low by target.y and side by target.x, centre clips for |x| < 0.8 (jump, block, feet), time-warp markers launch/extend/land
  to the simulated phases (`TUNING.dive`), scale root travel so the body matches `keeper.chest`, hands IK to `keeper.hands`, look at the ball; hold the ball when `holding`.
- `ReactionDirector`: chooses celebrations/frustrations for scorer/keeper by outcome, importance and a seed; also portrait/menu pose helper and trophy lift.
- `docs/architecture/anim-contact.md`: 15 lines on how to use them. Unit tests in `tests/unit/animations/` for phase mapping, continuity (no pose jump at phase borders: compare layer weights/times).

## Verify
Own lab page `tools/lab/clips.html` on port 5183 or Blender workbench/cycles-CPU renders: contact sheets of 8–12 frames for every clip from side and front/kicker camera. Open and judge: weight, arcs,
balance, silhouettes, timing. If it looks like a robot, a puppet or a slide, redo it. At least three full rounds. Save sheets in `quality/captures/animations/iter1/` (≤ 400 KB each).
