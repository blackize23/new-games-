# Brief 04 — Stadium, pitch, goal, net view
Read also ART_DIRECTION.md, `StadiumView/SeatLayout/ScoreboardData/NetView` in viewContracts.ts, `src/core/constants.ts`, `src/physics/NetSim.ts`.
Three.js 0.188 (check node_modules/three/src). Own `src/stadium/`; exports `createStadium(id, quality, bus)` (index.ts) and `createNetView(quality)` (net.ts), replacing any placeholder there. May consume `src/lighting`/`src/shaders` chunks if present, never edit them.

**La Caldera** (hero stadium, finish this one completely): compact, steep, exposed steel trusses, painted concrete, roof with underside trusses and light strips, 2 tiers behind the goal (the wall of ultras) + sides + the end behind the kicker, player tunnel with lit mouth,
dugouts, LED perimeter boards (animated canvas/shader; fictional sponsors with original marks: e.g. T33, VOLTA, KOBRE, NUBE 9, AZOTEA, RAYO COLA), giant screens showing live match data through `setScoreboard`, floodlight towers with visible lamp arrays, broadcast cameras on
tripods/cranes, photographers' benches, corner flags, ball-kids' cones, banners on railings (painted original slogans ES/EN), stairs, vomitories, railings, concrete wear. Seats layout → `seats` (≥ 9 000 slots; behind-goal stand dense from 9 m behind the goal line, sectors for home/away).
**Pitch**: shader turf — mowing stripes with real anisotropic light/dark by view direction, macro colour variation, worn patches at the spot and six-yard box, micro blade normal detail, regulation lines painted into the shader (anti-aliased with fwidth, slightly worn chalk), penalty spot; instanced 3D grass blades near the
spot and goal mouth (quality.grassBlades) with wind and trample, matching the ground colour exactly; low cameras must look lush.
**Goal**: rounded aluminium posts with subtle seams, bolts, base sockets, white with slight AO and specular; rear stanchions, tensioners.
**Net view**: driven by NetSim; ribbons/quads with constant world width and minimum pixel width with coverage fade (no shimmering lines), knots optional, white with depth fade; reads crisp from the kicker and from behind the net without hiding the keeper; allocation-free updates.
**Harbor Yard** and **Rooftop 11**: afterwards, with clearly different silhouettes, skyline, light colour and stands, reusing the kit of parts.
Budgets on high: stadium+pitch+goal+net ≤ 60 draw calls, ≤ 350k triangles; merge/instance; textures generated on canvas ≤ 2048, disposed properly; low tier ≤ 120k triangles.
Verify in your lab page `tools/lab/stadium.html` (port 5184) from the real cameras: kicker (0, 1.7, 16.5)→(0,1.2,0) fov 45; keeper view behind the net (0, 2.6, −5.5)→(0,1,11) fov 50; wide (18, 9, 26); low ball (0.6, 0.25, 12.2); menu orbit; portrait phone. Capture, open, criticise, iterate ≥ 4 rounds. The horizon must never be empty.
Save evidence in `quality/captures/stadium/iter1/`.
