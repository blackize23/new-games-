# Premium characters — shared brief

Goal: footballers with the finish of a premium stylised 3D game (sculpted, soft, athletic, expressive). The art reference is a picture of our own
striker, Tizón (Volcán Caldera, number 10): body on the left, bust on the right. It is the target of quality **and** of design. Work on Tizón first:
`kickers[0]` of `caldera` = face 2, build power, hair `mohawk` ember, stubble, captain + wristbands. Everything you do must keep the other looks working.

## How the model is made
- `tools/blender/build_character.py` sculpts every part as a signed distance field (`char_sdf.py`), retopologises it (`char_remesh.py`) and writes
  `public/models/footballer.glb`. Body space in cm: x = his left, f = forward, z = up. Face space: `char_head.to_face` (scale `HS`).
- Rebuild only your parts: `/opt/bpyenv/bin/python tools/blender/build_character.py --cache <own dir> --only head,eyes` (seconds). Copy `/tmp/m11-character` to your
  own cache first, so the rest is already built. Add `--keep-ao` only when no topology changed.
- Triangle targets in the code are those of the FULL model (close-ups, high tier). `--lite` builds the light one with `LITE` × those targets, so raise targets freely inside your budget
  and make sure nothing breaks at 42 % (use `around`, `along`, `budget` of `char_mesh.py` for grids).
- There are no baked textures on purpose: shape, density and smooth normals do the work. Masks travel in `_mask` (x = occlusion).

## How to look
- `M11_LAB_PORT=<yours> node tools/lab/characters-capture.mjs <out dir> studio,studioface,ten,macro` — `studio` copies the two cameras of the reference, `studioface` is front / three quarters / profile / back,
  `ten` has strike, celebration, back and the game camera at night. Add a cell or sheet of your own while you work if you need a closer look (keep it if it is useful).
- Put the reference crop and your capture side by side and read them as a hostile art director. Write down concrete differences, fix, look again. At least five rounds.

## Budget of the full model (one player ≤ 60 000 triangles)
head 12 000 · eyes 1 600 · brows 900 · mouth 1 000 · hair ≤ 9 000 · shirt 11 000 · shorts 4 500 · socks 3 500 · legs 2 500 · arms 4 000 · hands 5 000 · boots 7 000 · gloves 6 000.

## Never
- Change joint names, hierarchy or joint positions, palm measures (`hp`, finger joints), sole height, the strike point of the boot, or the UV atlas layout: 64 clips, the ball contact and the kits depend on them.
- Touch gameplay, physics, menus, stadiums, club colours or kit patterns. Use paid services or downloaded models.
- Commit, push, or edit files another department owns (see your task). Work only in your own worktree.
- Leave parts poking through each other: check `ten` (strike, celebration) as well as the rest pose.
