# Clip specification

Source: `tools/blender/build_clips.py` → `public/models/clips.glb` + `public/models/clips.json`.
Skeleton: `tools/blender/rig_spec.py`. 30 fps keys, sampled/baked, no scale tracks. Clips are
pure bone animation on the `Rig` armature (no mesh in the shipped file).

`clips.json` maps every `ClipName` (see `src/core/contracts.ts`) to
`{ "duration": s, "loop": bool, "<marker>": s, … }`.

Clip space is glTF: character faces **+Z**, its left is **+X**, Y up. Root motion is **baked on the
`root` bone**; feet are pinned with IK while authoring, so there is no foot sliding.

## Kicker clips — "kick space"
Origin = the ball on the penalty spot (ground level), +Z = towards goal. At runtime the actor sits at
(0,0,11) with yaw π. A right-footed kicker (`_R`) starts at about (+1.55, 0, −3.1) (his back-left),
runs diagonally, plants the LEFT foot beside the ball at ≈(+0.27, 0, −0.02) and strikes with the right.
`_L` clips are exact mirrors.

| Clip | Length | Markers / notes |
|---|---|---|
| `k_idle` | loop ~3.2 s | at the start position of `_R` (runtime mirrors X offset for `_L`): breathing, weight shift, glance |
| `k_run_*` | exactly `TUNING.run.time` = 1.2 s | first pose = `k_idle`; ends at plant-foot landing with the kicking leg cocked. Markers `step1..n` for footfalls, `plant` = end |
| `k_stutter_*` | `TUNING.run.stutterTime` = 0.42 s | a hop-hesitation usable at any point of the run between 25 % and 80 %; starts/ends in a neutral mid-run support pose |
| `k_strike_power_*` | ≥1.1 s | t=0 equals the last pose of `k_run`; marker `contact` = 0.20 s: the instep touches a 0.13 m ball at the origin. Big follow-through, hop onto the kicking foot |
| `k_strike_placed_*` | ≥1.1 s | same start; `contact` = 0.20; side-foot, open hip, controlled follow-through |
| `k_strike_chip_*` | ≥1.1 s | same start; `contact` = 0.20; stabbing toe-under chip, leaning back, short follow-through |
| `k_place_ball` | ~2 s | kneels/bends, sets the ball on the spot, stands. Marker `release` |
| `k_walkback` | ~2 s | backs away from the spot to the start position of `_R`, eyes on goal |

## Keeper clips — "keeper space"
Origin = feet on the goal line at the keeper's current x, facing the kicker (+Z), yaw 0.

| Clip | Notes |
|---|---|
| `gk_idle` | loop ~1.6 s, deep athletic stance, bouncing, gloves alive |
| `gk_shuffle_L/R` | loop, in place (runtime moves the actor), legs side-step |
| `gk_dive_{high,mid,low}_{L,R}` | markers `launch` (simulated take-off, 0.10 s), `toeOff` (toes leave the ground), `extend` (glove midpoint at the canonical reach), `land`, `settle`, `hold`. Canonical glove midpoint at `extend`: high (±2.95, 2.10), mid (±2.95, 1.15), low (±2.95, 0.22), z ≈ +0.25. `_L` dives towards +X. The body rotates into a real side dive; lands on side/hip/shoulder, slides slightly, settles |
| `gk_jump_center` | both hands to (0, 2.35); markers as above |
| `gk_block_center` | gathers the ball into the chest at (0, 1.1), folds over it |
| `gk_feet_L/R` | leg kick-save: foot reaches (±1.0, 0.25) |
| `gk_getup_L/R` | from the settled dive pose to a crouch |
| `gk_celebrate`, `gk_frustrated` | roar + fists; slams the turf/looks down |

## Shared reactions — "local space" (origin at the feet)
`celebrate_kneeslide` (markers `slideStart`, `slideEnd`; root travels +Z), `celebrate_fistpump`,
`celebrate_plane` (arms out, curved run; root travels), `celebrate_shush`, `react_headhands`,
`react_kneel`, `react_kickground`, `trophy_lift` (marker `lift`), `portrait_idle` (loop, menu hero pose).

## Quality bar
Anticipation → action → overshoot → settle on every action; overlapping chest/arms/head; no
symmetrical or linearly interpolated poses; no joint inversions; feet never slide or sink.
