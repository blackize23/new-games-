# Brief 02 — Footballers
Read also ART_DIRECTION.md, `CharacterLook/KitSpec/CharacterPose/ClipMarkers` in contracts.ts, `CharacterFactory/CharacterActor` in viewContracts.ts,
`tools/blender/rig_spec.py` (use `build_armature` unchanged; the animation agent authors clips on it in parallel) and `docs/architecture/clip-spec.md`.

TOP artistic priority of the game. Banned as final: capsule limbs, raw cylinders, sphere heads, mannequins. Level of demand: Mario Strikers energy, Sifu's
stylised planes. Original designs only, no real people.

## A. `tools/blender/build_character.py` (+ `char_*.py`) → `public/models/footballer.glb`
Real sculpted topology: lofted cross-sections with controlled edge loops, or a numpy SDF smooth-union → marching cubes/remesh → smooth → clean decimate, or
analytic brushes; whatever truly looks sculpted. Separate named nodes skinned to `Rig`:
- Skin: head+neck+ears (shape keys), arms/hands with separate fingers and thumb, legs/knees. Deltoid, biceps, forearm taper, calves, kneecaps.
- Eyes (bound to eye_L/eye_R, big sclera, iris, pupil), brows (separate, expressive), teeth/mouth interior for open expressions.
- Kit: shirt with modelled folds (waist bunching, armpit tension, hems, collar, cuffs), shorts, socks with turn-down and shin volume, boots with sole, studs,
  tongue, laces; long-sleeve keeper variant; oversized padded keeper gloves with finger rolls and strap (replace hands).
- Hair: one node per HairId (bald none), chunky sculpted volumes with big locks, not caps; facial hair; accessories (headband, wristbands, captain, nosestrip).
- Shape keys: face_1..face_4 (clearly different people), focus, effort, joy, shock, sad, angry, blink — bold enough to read at 10 m; build_lean, build_power.
- Smooth weights (≤ 4 influences) checked in extreme poses: arms overhead, side dive, high kick (hip 110°), knee 120°, torso twist 60°. No collapse, no
  poke-through (delete hidden skin under cloth).
- ≤ 25k triangles per visible actor; GLB ≤ ~3.5 MB (KHR_mesh_quantization is fine; no Draco/meshopt).
- Shirt UVs with known front/back/sleeve regions so procedural kits put name+number on the back and a small number on chest/shorts.

## B. `src/characters/` → `loadCharacterFactory(baseUrl): Promise<CharacterFactory>` from `index.ts`
Loads footballer.glb once (shared geometry), clips.glb + clips.json (being produced now: tolerate absence with rest pose), SkeletonUtils clones. Looks: 8 warm
skin tones with warm terminator; canvas kit textures (every KitPattern; name+number in 'Kanit' with safe fallback; trims; fold/AO shading); boots, gloves, hair
colours with two-tone gradient. MeshStandard/Physical extended through `onBeforeCompile` with one shared stylised rim+wrap chunk (`src/characters/materials.ts`),
cloth weave detail, baked vertex AO. ≤ 12 draw calls per actor.
`applyPose`: explicit times/weights on an AnimationMixer (stateless, any order), rootScale on root translation, then procedural layers: hip/chest twist, head+eye
look-at with clamps, two-bone IK of both hands to `hands` (≈ ball-width apart, palms to the ball), IK of the kicking foot to `footTarget`, breathing/nerves,
expression morphs, deterministic blinking from `time`. No allocations per call.

## Verify
Own lab page `tools/lab/characters.html` on port 5182 (index.html and lab.html belong to the core agent): front/3-4/side/back, close-up faces, all hair, faces,
expressions, builds, kits, keeper, extreme poses; lit as a floodlit night (key, cool rim, environment). Capture, open the PNGs, be brutal; expect 6+ sculpt
iterations until the face has planes and charm, hands look like hands, hair looks sculpted, the silhouette is heroic and cloth has folds. Save the best sheets in
`quality/captures/characters/iter1/` (≤ 400 KB each). Run tsc/eslint on your files.
