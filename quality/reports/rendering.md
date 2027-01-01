# The render pipeline of 2027-01-01

Asked by the user: HDRI light, physically based materials with normal and roughness maps, contact shadows, depth in the air, reflections, film
tone mapping, subtle bloom, temporal antialiasing, blur by velocity, on every object, with the gameplay untouched and the cost under control.

## What each tier draws
| | low | medium | high | ultra |
|---|---|---|---|---|
| Environment photographed in the ground (face, px) | 64 | 128 | 128 | 256 |
| Maps on players, ball, cup, grass | yes | yes | yes | yes |
| Relief on concrete and metal of the stands | no | no | yes | yes |
| Occlusion and contact shadows (samples) | no | 8 | 12 | 18 |
| Reflections on the damp lawn (steps) | no | no | 12 | 18 |
| Temporal antialiasing and upsampling, output up to | no | 1.5 x | 2 x | 2.5 x |
| Blur by velocity (samples) | no | 6 | 8 | 12 |
| Film curve, bloom over a threshold, grade | yes | yes | yes | yes |

## Gameplay
- Reticle and landing mark are drawn over the finished picture: no blur, no accumulation, no grade.
- A judge found the ball and the goalkeeper harder to read in flight. The shutter is now almost shut while a kick is live; the blur belongs to
  replays, slow motion and celebrations. `reducedMotion` turns it off.
- Found on the way: what the goalkeeper uncovered kept his shape for ten pictures, as crumbs on the goal line and the net. Every point now knows
  for how long it has been seen and starts again when a body leaves it.
- Physics, input, AI and rules were not touched.

## Cost
One picture of the shooter's view at the size of a phone (390 x 844 CSS px), one version at a time on the same machine:

| Tier | ms before | ms after | Draw calls | Triangles | Finished picture |
|---|---|---|---|---|---|
| high | 1162 | 1608 (+38 %) | 77 -> 103 | 814 k -> 865 k | 586 x 1266 -> 780 x 1688 (1.8 times the pixels) |
| medium | 666 | 752 (+13 %) | 74 -> 99 | 402 k -> 453 k | 488 x 1056 -> 586 x 1266 (1.4 times) |
| low | 322 | 340 (+6 %) | 65 | 219 k | 390 x 844 |

These are milliseconds of a **software** renderer on four cores: they compare versions, they are not frame rates. Nobody has timed the game on a
real GPU (K-002, K-016). Dynamic resolution lowers only the size of the scene; the output and the interface keep theirs.

## Same points, before and after
`node tools/capture/viewpoints.mjs --out DIR [--root OTHER_CHECKOUT]` takes the same ten pictures of any version at the size of a phone.
Pictures: `production/qa/evidence/rendering-before-after-1.jpg`, `-2.jpg` (left before, right after).

Three judges with a clean context saw anonymous pairs at phone size, with the sides shuffled. None was fully blind: the name of the game can be
read on the cup and in the menu. None could tell which version was the new one.

| Look | New preferred | Difference |
|---|---|---|
| 1, six pairs | 6 of 6 | 4 evident (aim, keeper, harbour, strike), 2 slight (goal, cup) |
| 2, four pairs, corrected | 3 of 4, lost the goal | cup evident, goal between slight and evident, rooftop slight, menu none |
| 3, five pairs, corrected again | 5 of 5 | goal, dive, rooftop and cup evident, menu slight |

Still open from the third look: no visible contact under a scorer who is in the air, reds close to neon under the song. The folds that
read as blotches on a shirt and the menu that changed little were answered afterwards (`production/qa/evidence/shirt-and-menu-before-after.jpg`);
no judge has seen the answer.
