# Visual review, iteration 1

Reviewer: Agent 19, Independent Visual Critic. Commit `7758611` (clean export, without the work in progress on effects and gameplay). Captures: `quality/captures/critic/iter1/`.

**Verdict: REJECTED in every department.** The game sits between competent and premium indie (mean 7.6). The menu, the net and the goal celebration come closest to target. What holds it back is the picture during the kick: the reticle can hardly be seen and the background is louder than the goalmouth.

References: missing (`references/original` and `references/visual` hold no images), so no comparison was made. The scale is general knowledge of polished stylised sports games. There is no previous iteration.

Targets for main menu and art identity are not in `quality/status.json`; I used 9.5 (as UI) and 9.0.

| Department | Owner | Score | Target | Verdict |
|---|---|---|---|---|
| characters | 02 | 7.3 | 9.0 | REJECTED |
| animations | 03 | 7.3 | 9.5 | REJECTED |
| lighting | 06 | 7.5 | 9.0 | REJECTED |
| stadium | 04 | 7.6 | 9.0 | REJECTED |
| turf | 04 | 7.5 | 9.0 | REJECTED |
| net | 04 | 7.9 | 9.0 | REJECTED |
| crowd | 05 | 7.3 | 9.0 | REJECTED |
| cameras | 11 | 7.8 | 9.0 | REJECTED |
| ui | 12 | 7.7 | 9.5 | REJECTED |
| main-menu | 12 | 8.2 | 9.5 | REJECTED |
| art-identity | 18 | 7.9 | 9.0 | REJECTED |

Frames named `wide-*`, `side-*`, `faces-*`, `back-views`, `net-deform-turf`, and the run-up, strike, dive and contact sequences use my own free camera in the running game; the others are what a player sees.

Coordinates below are pixels in the 1280 x 720 frame unless a sheet or zoom is named.

## characters: 7.3

**Good.** Readable heroic silhouettes with big heads, tapered waists, boots with studs and laces, separate fingers, folds, crests and names. Skin, hair, beard and kit variety gives each club a face. The open-mouth joy in reaction-own-goal is appealing.

**Defects, by impact on the player**

1. Kit breaks at the armpits when an arm is raised, which is every celebration: the sleeve print tears into yellow and black shreds (reaction-own-goal, about 870,245) and the other side floods to flat white-blue (715,260). Also visible on both backs in back-views and in reaction-rival-goal (735,230).
2. Hair and beards read as modelling clay: smooth lumps with one broad highlight and no strand direction. Beards look like glossy helmets (faces-caldera, player 9; faces-clubs, bottom row second from right). The strand texture exists on the scalp (back-views, Tizon) but not on the volumes.
3. One head repeated: across 12 clubs the brow, scowl, straight mouth and block jaw as wide as the cheekbones are the same. The jaw suits pillar 1; the lack of variation does not.
4. Hard white one-pixel fringe on hair, shorts and arms (zoom-reticle-keeper-face, left and right panels); it looks like a bad cut-out.
5. Tizon, the main Caldera striker, has hair, brows and scalp in nearly the skin hue, so his head reads as one salmon lump beyond 5 m.

**Why this score.** Better than a competent indie (7) in silhouette and variety. Not premium (8): the kit visibly breaks in the reward shot.

**Change that raises it most.** Fix the armpit: UV and weights of sleeve and flank, and clamp the rim there.

Evidence: `faces-clubs.jpg`, `faces-caldera.jpg`, `wardrobe-head-high.jpg`, `back-views.jpg`, `reaction-own-goal.jpg`, `reaction-rival-goal.jpg`

## animations: 7.3

**Good.** The strike has a full backswing, planted foot, counter-swinging arms and a follow-through; the hit-stop lands on the frame before the ball leaves. The low dive has a clear crouch, push and lateral extension and the gloves meet the ball. The keeper recovers, stares and jumps after a save.

**Defects, by impact on the player**

1. High dive is a plank: from frame 05 to 10 (about 0.28 s) trunk and both legs keep the same straight line, no drive knee and no trailing-leg scissor (seq-dive-high, middle row).
2. After landing both shins stay in the air in an identical pose for at least four frames (seq-dive-low 09-13); the body shows no bounce or slide, so it has no weight.
3. Contact is a toe poke: boot pointing down, tip just reaching the back of the ball, with the plant foot in the same line (zoom-reticles-farstand-contact, bottom row). A power shot needs the instep through the ball.
4. Knee slide ends with the head thrown so far back that the face vanishes for the last third (seq-celebrations, top row 3-4; zoom-trophy-results-celebration, bottom left).
5. Fist pump and shush hold almost the same pose for four frames, about one second (seq-celebrations, rows 3-4).
6. The run-up has little forward lean or acceleration; upper body stays upright until the last stride (seq-runup 03-10).

**Why this score.** Clear and well timed, above 7. Missing secondary motion and impact weight keep it below 8, and far from 9.5.

**Change that raises it most.** Re-pose the high dive with a drive knee and staggered legs, then a landing with bounce, slide and leg drop.

Evidence: `seq-runup.jpg`, `seq-strike.jpg`, `seq-contact-net.jpg`, `seq-dive-high.jpg`, `seq-dive-low.jpg`, `seq-save-replay.jpg`, `seq-celebrations.jpg`, `seq-intro-walkup.jpg`

## lighting: 7.5

**Good.** A real night: each ground has its own sky colour, lamps with beams and halos, crossed floodlight shadows under the players and a cool rim that lifts them from the pitch.

**Defects, by impact on the player**

1. The far stand is veiled in milky haze in all three grounds: mean luminance 109-122 against 50 for the side stand in the same frame and 84 for the near stand (keeper-caldera, 400-880 x 180-235). It is the palest area of a frame whose pillar is dark stands.
2. The rim saturates to white on flanks, sleeves and hair, erasing kit colour (reaction-own-goal 715,260; back-views).
3. Depth of field shows a regular dot lattice instead of a smooth blur (menu-desktop-high crowd; zoom-dof-crowd-farstand, first panel).
4. Wardrobe face: the forehead matches the skin swatch (luminance 142 against 137) but the chin falls to 81 and the eye sockets to near black. A menu portrait needs a low front fill.
5. Trophy scene is dim and brown: the cup and face are the darkest subjects of the biggest reward (trophy-0, trophy-1).

**Why this score.** Mood is already premium in wide shots; the haze and the rim clipping are visible in nearly every match.

**Change that raises it most.** Cut the haze on the far stand to roughly the side-stand level and cap the rim.

Evidence: `wide-caldera.jpg`, `wide-harbor.jpg`, `wide-rooftop.jpg`, `keeper-caldera.jpg`, `reaction-own-goal.jpg`, `menu-desktop-high.jpg`, `zoom-dof-crowd-farstand.jpg`, `wardrobe-head-high.jpg`

## stadium: 7.6

**Good.** Three recognisable places in wide shots: trusses and brick for La Caldera, containers and cranes for Harbor Yard, neon and towers for Rooftop 11. Original sponsors, bilingual banners, cones, chairs and cameras make them lived in.

**Defects, by impact on the player**

1. Banners and LED boards sit exactly behind the aiming zone: cream letters at crossbar height and a large logo at keeper height (kicker-ready-caldera, 410-920 x 290-405). They compete with keeper, net and reticle.
2. Rooftop 11 does not read as a rooftop or a cage: the same full-size pitch and run-off, no visible edge, only a thin fence behind the stand (wide-rooftop).
3. From the kicker view the three grounds share the same composition: stand, rail, banner row, LED row. Harbor loses its water and cranes, and the containers are cut off behind the HUD (kicker-aim-harbor).
4. Keeper view: the opposite goal and boards are drawn right above the crossbar, and the scoreboard sits under the HUD score and the hint (keeper-caldera, 575-705 x 80-130).

**Why this score.** Wide shots are around 8; the two gameplay cameras, where players spend their time, show much less identity.

**Change that raises it most.** Quiet band behind the goal: while a kick is live, dim boards and lower the contrast of the banners inside the goal frame.

Evidence: `sheet-stadiums.jpg`, `wide-caldera.jpg`, `wide-harbor.jpg`, `wide-rooftop.jpg`, `keeper-harbor.jpg`, `keeper-rooftop.jpg`, `kicker-ready-caldera.jpg`

## turf: 7.5

**Good.** Blades in the foreground are convincing at high tier; the worn penalty spot and goalmouth, grass over the painted lines and the soft mowing bands are good touches.

**Defects, by impact on the player**

1. Mowing stripes almost vanish in the kicker view: one wide edge between flat areas (kicker-ready-caldera, y about 575). It reads as felt.
2. The goalmouth band is lighter than the palette allows: #3BB854, value 0.72, against 0.66 for the light stripe (kicker-ready-caldera, y 455-480).
3. Painted lines crumble into white specks near the camera (reaction-own-goal, 390-980 x 520-555).
4. Low tier menu: the grass becomes stretched pale hay (low-tier, first frame, bottom).

**Why this score.** Solid and in palette. Little mid-distance structure where the player looks most.

**Change that raises it most.** Give the kicker view visible perspective stripes using the two palette greens.

Evidence: `net-deform-turf.jpg`, `menu-desktop-high.jpg`, `reaction-own-goal.jpg`, `kicker-ready-caldera.jpg`, `keeper-caldera.jpg`, `low-tier.jpg`

## net: 7.9

**Good.** The strongest simulation in the game: a local bulge around the ball, a wave that spreads, wrinkles at the roof and a slow return while the ball drops (net-deform-turf, second row). Side panels, stanchions and base bar are right.

**Defects, by impact on the player**

1. Cords are uniform flat white, as bright as the reticle and banner letters; no depth difference between near, back and side panels.
2. In a match the bulge is small and far away, and the behind-net replay shows the ball against a blurred net (seq-save-replay, last two frames), so the best effect is barely seen.
3. White dashes flicker along the base bar in the kicker view (zoom-dof-crowd-farstand, last panel, y about 555 of the zoom).

**Why this score.** Close to premium. It loses points on readability, not on behaviour.

**Change that raises it most.** Tint back and side panels 25-35 percent darker than the frame.

Evidence: `net-deform-turf.jpg`, `seq-contact-net.jpg`, `seq-save-replay.jpg`, `sheet-stadiums.jpg`

## crowd: 7.3

**Good.** Dense, dressed in club colours, with hats, flags, varied skin and hair, and different moods. It fills the ground and changes sides with the clubs.

**Defects, by impact on the player**

1. Near fans are toy blocks with wide round eyes and mostly the same hands-to-face gesture (kicker-ready-caldera, 380-930 x 90-240): another art style from the modelled players.
2. It is too bright and saturated behind the goal: luminance reaches 181 at the 98th percentile, above the turf, and pulls the eye from the keeper.
3. The far stand is pale confetti, with no rows, silhouettes or movement readable (keeper-harbor, 400-880 x 170-235).
4. Under depth of field the crowd shows a lattice of dots. The pattern belongs to the blur, not to the crowd (owner 06).

**Why this score.** Impressive amount and colour, but the figures would not pass as premium at the size they have in the kicker view.

**Change that raises it most.** Darken and desaturate the rows behind the goal during ready and live, then release them on the goal.

Evidence: `kicker-ready-caldera.jpg`, `kicker-aim-harbor.jpg`, `keeper-harbor.jpg`, `seq-celebrations.jpg`, `zoom-dof-crowd-farstand.jpg`

## cameras: 7.8

**Good.** Broadcast grammar: beside the shooter, behind the net for the keeper, a low heroic angle for goals, sensible replays, and portrait framing that was designed rather than cropped.

**Defects, by impact on the player**

1. Trophy shots hide the hero: the cup covers almost the whole face in trophy-0, and in trophy-1 it is in shadow between the arms with only the mouth readable, while the CAMPEONES panel takes the lower third and cuts him at the thighs.
2. The top-corner replay ends with the ball already falling and only the boots of the keeper in frame (seq-save-replay, last two frames, right edge).
3. The walk-up shows only the back of the shooter: no face before the kick that matters (seq-intro-walkup, walk0-walk5).
4. In the intro the VS strip cuts the shooter and the keeper at the waist and the ground tag covers the belt (seq-intro-walkup, intro4-intro5).

**Why this score.** Gameplay and goal cameras are at 8 or above; the final reward is badly framed.

**Change that raises it most.** Reframe the trophy: camera lower and to the side, cup above the head, face clear, panel narrower.

Evidence: `kicker-ready-caldera.jpg`, `keeper-caldera.jpg`, `reaction-own-goal.jpg`, `seq-save-replay.jpg`, `seq-intro-walkup.jpg`, `trophy-0.jpg`, `trophy-1.jpg`, `game-portrait-390x844.jpg`, `landscape-844x390.jpg`

## ui: 7.7

**Good.** A consistent slanted system, strong type hierarchy, excellent crests, large touch targets and layouts made for each orientation. A rival goal is announced in black and yours in lime, so lime stays a reward.

**Defects, by impact on the player**

1. The aiming reticle is nearly invisible: four thin white corners and a dot over white net, cream banner letters and the crowd. At rest it covers the face of the keeper and looks like stray marks (kicker-ready-caldera 610-680 x 340-405; kicker-aim-kitclash-caldera 838-906 x 262-314). In keeper view it sits on the shirt number.
2. The power ring has the same problem: white dashes on white net, and the lime zone the hint asks for is a small arc on the far side (kicker-charge-desktop, ring 780-905 x 278-390, lime zone 885-905 x 312-345).
3. Club name printed over the torso and legs of the hero (ui-teamselect-desktop, 550-1030 x 340-530; also portrait).
4. Pending score pips are dark grey on black, barely visible (every HUD frame).
5. Portrait wardrobe: the hair-colour row is wider than the others and its right arrow leaves the panel (zoom-meter-portrait-ui, third panel).
6. The speed panel covers the in-world scoreboard and the two texts mix (landscape-844x390, last frame; low-tier, fifth frame).

**Why this score.** Menus are around 8.3; the reticle, the control the player looks at on every kick, is around 5.

**Change that raises it most.** Reticle and ring with a dark outline and backing, drawn over the net, with a heavier stroke.

Evidence: `zoom-reticle-keeper-face.jpg`, `zoom-reticles-farstand-contact.jpg`, `zoom-meter-portrait-ui.jpg`, `kicker-aim-kitclash-caldera.jpg`, `kicker-charge-desktop.jpg`, `ui-teamselect-desktop.jpg`, `ui-cup-desktop.jpg`, `ui-portrait-390x844.jpg`, `landscape-844x390.jpg`, `reaction-rival-goal.jpg`

## main-menu: 8.2

**Good.** The best single image of the game: logo, one obvious lime action, the ball on the spot at 11.00 m with the goal waiting. It states the premise at once and works in all formats.

**Defects, by impact on the player**

1. Portrait: the white word METERS crosses the white ball and the pale goal, so the logo loses its lower edge (ui-portrait-390x844, first screen; zoom-meter-portrait-ui, fourth panel).
2. Landscape phone: a stray one-pixel black diagonal crosses the picture left of the ball (zoom-dof-crowd-farstand, fifth panel).
3. Dot lattice in the blurred stand at high tier (menu-desktop-high, 700-1200 x 30-210).
4. No player on the title: the heroes, the most distinctive asset, are absent.

**Why this score.** Premium indie. Defects are small but sit on the first screen anybody sees.

**Change that raises it most.** Separate logo and ball in portrait, and fix the blur kernel.

Evidence: `menu-desktop-high.jpg`, `ui-portrait-390x844.jpg`, `landscape-844x390.jpg`, `low-tier.jpg`

## art-identity: 7.9

**Good.** A coherent world of its own: carbon and lime, 18 degree diagonals, original clubs, crests, sponsors and chants. A cropped frame would still be recognisable.

**Defects, by impact on the player**

1. Kit clash: Neon Hoshi (#FF24AE) shoots at a Selva Alta keeper in magenta #C01AA0, before a magenta crowd (kicker-aim-kitclash-caldera). The keeper of Selva Alta normally wears violet; the resolver changes him to the pool colour nearest in hue to the shooter. In 84 of 480 shooter-keeper pairs the two shirts are within 25 degrees of hue, for example HKT blue against sky blue.
2. Players are modelled and crowd figures are block toys: two styles in the same frame.
3. Everything is saturated at once: turf, crowd, boards and kits. Pillar 2 asks for dark stands and the goalmouth as the clearest place.

**Why this score.** Identity is nearly premium; value control in the gameplay frame is what is missing.

**Change that raises it most.** A value hierarchy for the live kick: goalmouth first, players second, everything else pushed down.

Evidence: `menu-desktop-high.jpg`, `reaction-own-goal.jpg`, `sheet-stadiums.jpg`, `ui-teamselect-desktop.jpg`, `kicker-aim-kitclash-caldera.jpg`

## Points the main agent asked about

| Suspicion | Verdict | Finding |
|---|---|---|
| Captain face too dark in the wardrobe close-up | PARTLY CONFIRMED | Forehead equals the swatch (142 against 137); chin at 81 and eye sockets near black. The problem is the lower half and missing front fill, not exposure. |
| Foreground turf too vivid | REJECTED for the foreground, small issue elsewhere | Measured in the kicker and menu frames: saturation 0.70-0.72 and value 0.52-0.67, inside or next to the palette (0.72/0.66 and 0.77/0.53). Only the goalmouth band exceeds it (value 0.72). It feels vivid because it is a large area without stripes. |
| Square jaws | PARTLY CONFIRMED | The jaw fits the direction; the defect is that nearly everybody has the same one, with the same scowl. |
| Hair like plastic clay | CONFIRMED | Worst on fade, curly, quiff and beards. Braids and the keeper mohawk hold up. |
| Milky far stand in keeper view | CONFIRMED | In all three grounds: 109-122 against 50 for the side stand. |
| Far crowd breaking into dots under depth of field | CONFIRMED, different cause | A regular lattice that also covers the net and the crossbar: undersampled blur in the post pipeline, not the crowd. |
| Banner and board text competing with the goal | CONFIRMED | Two rows of large letters within the goal frame, one the same cream as net and reticle. |
| Reticle legibility over banners | CONFIRMED, worst defect of the build | Not only over banners: also over the net, the crowd, the keeper face and the shirt number. |

## Top 10 improvements

Gains are my estimates. Effort: S is a local change, M touches several files or an asset, L needs new asset work.

| # | Change | Owner | Expected gain | Effort |
|---|---|---|---|---|
| 1 | Reticle and power ring: dark outline and backing, thicker stroke, always over the net, larger lime zone | 01 (markers) with 12 | ui +0.7 | S |
| 2 | Quiet the goal background while a kick is live: dim boards, banners and crowd rows inside the goal frame, release on the goal | 04 with 05 and 06 | stadium +0.4, crowd +0.4, identity +0.3 | S-M |
| 3 | Armpit kit tearing and white rim flood | 02 with 06 | characters +0.5, lighting +0.2 | M |
| 4 | Keeper kit resolver: reject close hues and take the most distant shirt instead of the first that passes | 15 | identity +0.3 | S |
| 5 | Trophy shot with the face visible, brighter key, narrower panel | 11 with 06 and 12 | cameras +0.4, lighting +0.1 | S-M |
| 6 | High dive pose and landing weight for all dives | 03 | animations +0.6 | M-L |
| 7 | Far-stand haze down to side-stand level | 06 with 05 | lighting +0.4, crowd +0.2 | S |
| 8 | Depth-of-field kernel without lattice | 06 | lighting +0.2, main menu +0.2 | S-M |
| 9 | Hair and beards with strand direction and broken highlights; two more jaw and brow presets | 02 | characters +0.5 | L |
| 10 | Strike with the instep through the ball; knee slide and holds that keep the face and stay alive | 03 | animations +0.4 | M |

## Not covered

- Effects (src/effects) and balance: excluded by the brief.
- No human saw it in motion on a GPU: software rendering, frame sequences only. Flicker and smoothness are not judged.
- Animation sequences were captured at medium tier (save and replay at high); close-ups, stadiums, menus and portrait at high; landscape at medium; low tier on five desktop frames only.
- Credits, training, versus guide and splash were not captured.
- The second and third grounds were not captured on phones.
