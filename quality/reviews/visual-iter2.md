# Visual review, iteration 2

Reviewer: Agent 19, Independent Visual Critic. Commit `e097c0a`. Own captures: `quality/captures/critic/iter2/`. Previous review: `visual-iter1.md`.

**Verdict: REJECTED. No department reaches its target, but all of the 11 scored before went up.** Their mean goes from 7.6 to 8.2; with motion, scored for the first time, it is 8.2. The game is now premium indie in the kicker view, in the faces and in the rewards. It is not yet an outstanding commercial game: the keeper view has hardly changed, the grass and the crowd lack finish near the lens, and the particles look like first versions.

Of the 48 defects of the first review, 32 are solved, 13 partly solved and 3 still there.

| Department | Owner | Before | Now | Target | Verdict |
|---|---|---|---|---|---|
| characters | 02 | 7.3 | 8.1 | 9.0 | REJECTED |
| animations | 03 | 7.3 | 8.1 | 9.5 | REJECTED |
| lighting | 06 | 7.5 | 8.1 | 9.0 | REJECTED |
| stadium | 04 | 7.6 | 8.4 | 9.0 | REJECTED |
| turf | 04 | 7.5 | 7.8 | 9.0 | REJECTED |
| net | 04 | 7.9 | 8.5 | 9.0 | REJECTED |
| crowd | 05 | 7.3 | 8.0 | 9.0 | REJECTED |
| cameras | 11 | 7.8 | 8.4 | 9.0 | REJECTED |
| ui | 12 | 7.7 | 8.2 | 9.5 | REJECTED |
| mainMenu | 12 | 8.2 | 8.3 | 9.5 | REJECTED |
| motion | 13 | not scored | 7.7 | 9.5 | REJECTED |
| artIdentity | 18 | 7.9 | 8.4 | 9.5 | REJECTED |

Scale: 6 works with visible defects, 7 competent indie, 8 premium indie, 9 outstanding commercial. Coordinates are pixels of the 1280 x 720 frame unless a sheet or a zoom is named; file names omit `.jpg`.

## Orders for the three weakest departments

### motion (7.7), agent 13

1. Matter of the strike. Replace the brick clods with 6-8 irregular lumps under 3 cm, in the brown of the penalty spot, that land within 1.5 m and vanish in 0.6 s. Make the smoke that same brown, half the size, at most 35% opaque.
2. Remove the green wash over the whole picture, at a perfect strike and again at a top corner (probably the lime `flash` of `perfect`, `topCorner` and `decisive` in `src/effects/feedback.ts`; I did not test it). Keep the light within half a metre of the ball: the ring and a soft-edged flash, not a wedge stuck to the leg. Test: the stand behind the goal must not change by more than 10% in luminance between the frame before and the frame of the hit.
3. One trail, not three bars: a single tapered ribbon with soft edges, as wide as the ball at most, that thins to nothing and loses opacity within 3 m of the lens. Check it in the replay from beside the ball and from the goal line.

### turf (7.8), agent 04

1. Keeper view first: gather the wear in one worn area at the keeper's feet and a thin strip on the goal line, with soft blade-shaped edges and three tones between green and earth. No patches further than 2.5 m from the centre.
2. Remove the rust-red specks. If the pitch needs marks, use a few darker green divots, never on the lane from the ball to the goal.
3. Give the grass between 2 and 8 m a second scale: clumps 10-20 cm wide with a difference in value of 6-8%, and a long gloss from the lamps along the mowing direction. Bring the goalmouth back to a saturation near 0.70.

### crowd (8.0), agent 05

1. Make the goal explode. Behind the goal the leap starts within 0.3 s (now about 0.7 s) and spreads outwards. For the next 1.5 s seven of ten in the first six rows have straight arms above the head and open mouths, and half of them jump at least one full head (now about half). Keep hands on the head for misses and rival goals.
2. Two more bodies for the first four rows: shoulders wider than hips, a bend at waist and knees, trousers with volume. At rest they lean, talk, or sit forward.
3. At rest, a third of the heads look at the ball or at a neighbour, and the eyes lose half of their brightness. In the far stand of the keeper view, show rows: one light edge per step, 6-8 flags and a slow sway.

## Defects of the first review

| Department | Defect | State | Picture |
|---|---|---|---|
| characters | 1. Kit tears at the armpit | PARTLY | Shreds gone; pale strip and white lining left (reaction-own-goal; zoom-keeper-replay-details) |
| characters | 2. Hair and beards like clay | PARTLY | Beards and straight hair solved (faces-clubs); curls not (closeup-decisive) |
| characters | 3. One head repeated | SOLVED | faces-clubs |
| characters | 4. White one-pixel fringe | PARTLY | Gone from shirts; pale cracks on hair (zoom-hair-lens-banner) |
| characters | 5. Tizón: hair in the hue of the skin | SOLVED | Orange crest, dark brows (seq-celebrations) |
| animations | 1. High dive is a plank | SOLVED | seq-dive-high 04-10 |
| animations | 2. Shins in the air after landing | SOLVED | seq-dive-low 10-13 |
| animations | 3. Toe poke | SOLVED | seq-contact-net, first row |
| animations | 4. Knee slide hides the face | SOLVED | seq-celebrations, row 1 |
| animations | 5. Fist pump and shush freeze | PARTLY | Holds cut from about 1 s to about 0.4 s; feet and hips still nailed (seq-holds-dense, row 2) |
| animations | 6. Run-up without lean | PARTLY | Leans from frame 07, stride still short (seq-runup) |
| lighting | 1. Milky far stand | SOLVED | keeper-caldera, sheet-stadiums: 35, 37 and 50 |
| lighting | 2. Rim burnt to white | PARTLY | Capped, a strip remains (reaction-own-goal) |
| lighting | 3. Dot lattice in the blur | SOLVED | menu-desktop-high; new ghosts round sharp edges |
| lighting | 4. Dark chin in the wardrobe | PARTLY | Chin 99 against 158 (wardrobe-head-high) |
| lighting | 5. Dim trophy scene | SOLVED | seq-final-trophy-results; now it burns at the start (trophy-glow) |
| stadium | 1. Boards and banners behind the goal | SOLVED | kicker-ready-caldera |
| stadium | 2. Rooftop does not read as a roof | PARTLY | Solved from the spot (kicker-aim-rooftop); not from above (sheet-stadiums) |
| stadium | 3. Same composition in three grounds | SOLVED | kicker-ready-caldera, kicker-aim-harbor, kicker-aim-rooftop |
| stadium | 4. Keeper view: goal on the crossbar, screen under the HUD | STILL THERE | keeper-caldera |
| turf | 1. No stripes in the kicker view | SOLVED | kicker-ready-caldera |
| turf | 2. Goalmouth too light | SOLVED | Value 0.62; now too grey (kicker-ready-caldera) |
| turf | 3. Lines crumble | SOLVED | reaction-own-goal |
| turf | 4. Hay in the low tier | SOLVED | low-tier |
| net | 1. Flat white cords | SOLVED | kicker-ready-caldera |
| net | 2. Bulge never seen | SOLVED | seq-net-kicker-view 15-29; seq-replays-goal-save |
| net | 3. White dashes on the base bar | SOLVED | zoom-hair-lens-banner, second panel |
| crowd | 1. Toy blocks, one gesture | PARTLY | faces solved, bodies not (zoom-crowd-rest-goal) |
| crowd | 2. Too bright behind the goal | SOLVED | 98th percentile 181 to 71 (kicker-ready-caldera) |
| crowd | 3. Far stand is confetti | PARTLY | No longer pale; still no rows or movement (keeper-caldera) |
| crowd | 4. Dots under the blur | SOLVED | reaction-own-goal |
| cameras | 1. Trophy hides the hero | SOLVED | seq-final-trophy-results |
| cameras | 2. Top-corner replay loses the keeper | SOLVED | seq-replays-goal-save |
| cameras | 3. No face before the kick | SOLVED | Before kicks that matter (closeup-decisive); ordinary walk-ups still show a back |
| cameras | 4. VS strip cuts the players | PARTLY | faces clear and the tag is off the belt; the strip still cuts chest and crest (seq-intro-walkup, intro3-5) |
| ui | 1. Reticle nearly invisible | SOLVED | zoom-hair-reticle |
| ui | 2. Power ring illegible | SOLVED | kicker-charge-desktop |
| ui | 3. Club name over the hero | PARTLY | One line, over the thighs instead of the torso (ui-desktop) |
| ui | 4. Pending marks invisible | STILL THERE | Every HUD frame |
| ui | 5. Hair-colour row out of the panel | SOLVED | ui-portrait-390x844 |
| ui | 6. Speed panel over the giant screen | SOLVED | landscape-844x390 |
| mainMenu | 1. METERS over the ball | SOLVED | ui-portrait-390x844 |
| mainMenu | 2. Stray diagonal line | SOLVED | landscape-844x390 |
| mainMenu | 3. Dot lattice | SOLVED | menu-desktop-high |
| mainMenu | 4. No player on the title | STILL THERE | menu-desktop-high |
| artIdentity | 1. Pink keeper against pink shooter | SOLVED | kicker-aim-rooftop; 0 of 480 pairs |
| artIdentity | 2. Two styles: heroes and toys | PARTLY | zoom-crowd-rest-goal |
| artIdentity | 3. Everything saturated at once | SOLVED | kicker-ready-caldera |

## characters: 8.1 (before 7.3)

**Good.** The biggest gain of the round. Eight faces, varied with skin, hair and beard, make the twelve players of the line-up look like twelve people (only the two with long black hair are close to each other). Beards have strands and straight hair falls. Quimbra in the close-up has charm and holds the screen alone.

**Defects, by impact on the player**

1. The player's own captain, seen from behind on every kick, wears a smooth brown cap over a speckled, pixelated fade with a black crack in it (zoom-hair-reticle, first panel; kicker-ready-caldera 135-200 x 262-335).
2. Curly hair is still modelling clay: brown lumps with pale blue cracks, and a hairline that looks cut with scissors (closeup-decisive 785-970 x 195-330; zoom-hair-lens-banner, third panel).
3. White rags show through the hair at the nape of the Neon Hoshi keeper: his headband pokes through the locks. In keeper view it is in the centre of the screen all the time (zoom-trophy-keeper-nape, last panel; keeper-caldera 620-655 x 400-428).
4. A pale blue strip remains at the armpit in celebrations (reaction-own-goal, about 735,300) and the lining of a sleeve flashes white (zoom-keeper-replay-details, third panel).

**Why this score.** Premium in the face, which is what sells a character. The two heads the player sees most, his captain and his keeper from behind, are the weakest.

Evidence: `faces-clubs`, `closeup-decisive`, `reaction-own-goal`, `zoom-hair-lens-banner`, `zoom-hair-reticle`, `wardrobe-head-high`

## animations: 8.1 (before 7.3)

**Good.** The instep meets the ball and the freeze lands there. The high dive is driven by the knee with staggered legs; after landing the body slides and the legs drop. The keeper who catches gets up from the knee with the ball in both gloves, shows it and hugs it.

**Defects, by impact on the player**

1. The run-up is a jog: short stride, feet nearly under the body until the last step, lean only from the seventh frame (seq-runup 01-08).
2. The keeper who caught the ball stands up into a wide squat and stays there for about half a second before he acts, and he never straightens his legs, not even to raise the fist (seq-holds-dense, row 1, frames 4-8; seq-catch-getup 04-07).
3. Shush ends in a hold of about 0.4 s with feet and hips nailed; the open arms of the knee slide change little for about 0.5 s before they go up (seq-holds-dense, row 2, frames 7-10, and row 3, frames 2-6).
4. The plane celebration runs away from the lens: the last two of five pictures show a back (seq-celebrations, row 2).
5. In the save replay the dust rises while the body is still about 40 cm above the grass (replay-save-landing 240-860 x 400-520).

**Why this score.** Every key pose asked for in round 1 is there and reads. What separates it from 9 is weight between the poses: hips, follow-through, stride.

Evidence: `seq-holds-dense`, `seq-strike`, `seq-contact-net`, `seq-dive-high`, `seq-dive-low`, `seq-celebrations`, `seq-catch-getup`, `seq-runup`, `replay-save-landing`

## lighting: 8.1 (before 7.5)

**Good.** The night is back. Luminance of the far stand fell from 112 to 35 in La Caldera, 122 to 37 in Harbor Yard and 109 to 50 on the roof. Before the kick everything sinks except the goalmouth, and on the goal the ground lights up again.

**Defects, by impact on the player**

1. The cup is burnt when the trophy scene starts: its body measures luminance 236, against 140 later, and the gold faces turn cream white with a haze over the shirt (trophy-glow 650-760 x 195-450).
2. The lens blur leaves ghosts round sharp subjects: doubled fingers and a pixelated halo on hands and hair (zoom-hair-lens-banner, fourth panel; zoom-keeper-replay-details, third panel).
3. Lit boards melt into a red ribbon with no letters under the blur (reaction-own-goal 100-1280 x 345-380).
4. Wardrobe: the chin is still at 99 against 158 on the forehead (wardrobe-head-high).
5. The keeper frame is now so dark above the crossbar that the stands are a brown mass (keeper-caldera, y 130-250).

**Why this score.** Direction and mood are premium. The defects left are technical, but they fall on the two biggest rewards: the goal and the cup.

Evidence: `keeper-caldera`, `sheet-stadiums`, `seq-replays-goal-save`, `trophy-glow`, `zoom-hair-lens-banner`, `menu-desktop-high`

## stadium: 8.4 (before 7.6)

**Good.** The best jump together with characters. From the penalty spot you know where you are in half a second: a furnace, a ship with cranes, a neon sign over a city. The goal has a calm background in all three.

**Defects, by impact on the player**

1. Keeper view: the giant screen is squeezed between the HUD score and the hint, two scores on top of each other, and the opposite goal still sits on the crossbar (keeper-caldera 575-705 x 80-130 and 610-670 x 230-250). In Harbor Yard and on the roof the hint covers the neon name or the screen (sheet-stadiums, second row).
2. The three keeper views share one composition, so half of the match does not enjoy the new grounds (sheet-stadiums, second row).
3. The wall behind the goal of La Caldera is a flat grey plane without stains, joints or light from the fire above (kicker-ready-caldera 430-975 x 265-430).
4. Rooftop 11 from above is still a full-size pitch with a car park of run-off (sheet-stadiums, wide-rooftop).

**Why this score.** Above premium indie in the kicker view, ordinary in the keeper view.

Evidence: `kicker-ready-caldera`, `kicker-aim-harbor`, `kicker-aim-rooftop`, `sheet-stadiums`, `keeper-caldera`

## turf: 7.8 (before 7.5)

**Good.** Mowing lanes now lead the eye from the ball to the goal, the painted lines are clean and the low tier no longer looks like hay.

**Defects, by impact on the player**

1. The worn goalmouth in keeper view is a camouflage pattern: olive patches with hard, stepped edges scattered over 500 pixels (keeper-caldera 370-960 x 440-610; zoom-keeper-replay-details, first panel).
2. Rust-red specks lie all over the pitch and read as litter or stains (kicker-ready-caldera, about 870,517 and 730,573; zoom-turf-specks).
3. Between two and eight metres from the lens the grass is a flat green with fine noise: no blades, no clumps, no gloss from the lamps (kicker-ready-caldera, y 500-620).
4. The goalmouth band turned pale and greyish, #459D4C with saturation 0.56, against 0.72 in the palette.

**Why this score.** Better than last time, but it is half of every frame and the part with the least detail.

Evidence: `kicker-ready-caldera`, `keeper-caldera`, `zoom-keeper-replay-details`, `zoom-turf-specks`, `zoom-hair-lens-banner`, `reaction-own-goal`, `low-tier`

## net: 8.5 (before 7.9)

**Good.** The cords are now a quiet grey, the bulge takes the shape of the ball and a wave runs to the posts and back. It is now seen from the penalty spot too: with a ball in the top corner the wave crosses the whole goal and can be read for at least 0.7 s (seq-net-kicker-view 15-29).

**Defects, by impact on the player**

1. White round dots fly off the net at impact. They look like snow, not like water or dust (net-deform-turf, third and fourth pictures; seq-net-kicker-view 13-20).
2. All cords have the same thickness from every distance; near the lens there is no twist or knot (net-deform-turf).
3. In the replay from behind the net the cords go soft just when they stretch (seq-replays-goal-save).

**Why this score.** Premium behaviour that a player really sees, plain material.

Evidence: `seq-net-kicker-view`, `net-deform-turf`, `seq-contact-net`, `seq-replays-goal-save`, `kicker-ready-caldera`

## crowd: 8.0 (before 7.3)

**Good.** Real faces with noses, brows and beards, padded jackets, scarves, flags, couples. It broods before the kick, lights up on the goal and stays dark after a rival one: the difference can be seen in the same frame.

**Defects, by impact on the player**

1. The goal does not explode. The people behind it start to stand up about 0.7 s after a top-corner goal, and until about 1 s many still hold their heads, which reads as disbelief. Then fists go up, but the bounce is about half a head and the front row keeps bent arms (seq-crowd-leap 05-19; zoom-crowd-leap).
2. Bodies are still straight tubes with two sticks for legs and the same shoulders; the front row stands like skittles (zoom-crowd-rest-goal, second panel, bottom).
3. At rest the pale eyes all look at the camera from a dark mass (zoom-crowd-rest-goal, first panel).
4. The far stand is no longer pale, but it has no rows, flags or movement either (keeper-caldera 400-880 x 180-240).

**Why this score.** The faces crossed the line to premium; bodies and the goal gesture did not.

Evidence: `seq-crowd-leap`, `zoom-crowd-leap`, `crowd-rest-goal-rival`, `zoom-crowd-rest-goal`, `kicker-ready-caldera`, `keeper-caldera`

## cameras: 8.4 (before 7.8)

**Good.** Now it tells a story: the face before the decisive kick, the low lens beside the ball, the corner from behind the net, the glove that stops it, the cup over a smiling face.

**Defects, by impact on the player**

1. The decisive close-up lasts only about 0.8 s and little happens in it: one blink at the start and a small turn of the head, with the same calm mouth and brows. The panel also cuts his number (seq-face-decisive 10-16; closeup-decisive 820-865 x 573-610).
2. At the end of the save replay the ball hides behind the shoulder and both gloves are out of sight (replay-save-landing 900-1035 x 165-310).
3. Keeper view: shooter and ball are 70 and 15 pixels high while a third of the frame is empty grass or dark stand (keeper-caldera); worse in portrait, where the lower quarter is plain grass (game-portrait-390x844, third picture).
4. Plane celebration filmed from behind (seq-celebrations, row 2).

**Why this score.** Broadcast quality in the rewards. The keeper view is the same as in round 1.

Evidence: `closeup-decisive`, `seq-face-decisive`, `seq-decisive-kick`, `seq-replays-goal-save`, `seq-final-trophy-results`, `seq-catch-getup`, `seq-celebrations`, `game-portrait-390x844`

## ui: 8.2 (before 7.7)

**Good.** The worst defect of round 1 is now a strong point: reticle and power dial read at a glance over any background, with lime for the zone and red for too much. The winner's panel is clear and the club name fits on one line.

**Defects, by impact on the player**

1. The banner of a miss carries the club that benefits: Volcán Caldera hits the post and the screen says NEON HOSHI, AL PALO (seq-keeper-view, fifth and sixth pictures). A player will read it the wrong way round.
2. The outcome banner covers the player's own keeper when he dives to the left (seq-keeper-view, fifth picture, 800-905 x 600-625).
3. Results after a win: the biggest word is FINAL, the sentence that says who wins is small and grey (only the white row helps), and the hero scowls as if he had lost (ui-desktop, fourth picture).
4. Pending score marks are still dark grey on black (every HUD frame).
5. Portrait cup: the box with the rival's habits is cut by the JUGAR button (ui-portrait-390x844, fourth picture, y 690-740).

**Why this score.** Premium in play and in the menus. One message that misinforms and a flat results screen keep it from 8.5.

Evidence: `kicker-charge-desktop`, `zoom-hair-reticle`, `seq-keeper-view`, `ui-desktop`, `ui-portrait-390x844`, `landscape-844x390`, `seq-final-trophy-results`

## mainMenu: 8.3 (before 8.2)

**Good.** Still the best poster of the game, and the fire behind the goal gives it a place. The logo is free of the ball in portrait and the stray line is gone.

**Defects, by impact on the player**

1. Portrait: the dot pattern eats the lower half of the ball and the lime button cuts the rest; the 11.00 m label, the wit of the desktop version, is missing (ui-portrait-390x844, first picture, 100-300 x 250-390).
2. Behind the goal there is now a grey void where the crowd used to be (menu-desktop-high 600-1190 x 220-350).
3. No player on the title, although the faces are now the best asset of the game.

**Why this score.** Two defects solved, two small new ones. A small step.

Evidence: `menu-desktop-high`, `ui-portrait-390x844`, `landscape-844x390`, `low-tier`

## motion: 7.7 (first score)

**Good.** First score: effects were excluded last time. The strike has a real hit, the word PERFECTO slams with the freeze, a top corner sends a lime light running along the frame, and paper falls in club colours. Panels enter with weight.

**Defects, by impact on the player**

1. Clods of earth are angular brown blocks that stay on the grass into the celebration (zoom-clods-trail, first and third panels; reaction-own-goal 1130-1280 x 440-475).
2. With a perfect strike the whole picture is washed in green, and with a top corner it happens again when the ball goes in: the dark red stand turns olive, luminance 27 to 47 and 27 to 51, and needs about 0.25 s to recover (seq-net-kicker-view 00-04 and 10-12; seq-kick-game-view, second picture). Contrast falls at the two moments that should have the most.
3. The flash at the boot is a flat lime wedge with hard edges, stuck to the leg (seq-strike 07-08; seq-contact-net 08-09).
4. The trail is three flat parallel bars, one lime and two white, like tape. It shows in normal play, not only in replays (seq-net-kicker-view 03-09; net-deform-turf, second picture; seq-dive-high 03-06).
5. White smoke at the penalty spot looks like flour: a pitch gives brown dust and blades (seq-contact-net 10-11).

**Why this score.** Good timing, cheap matter. The moments are right and the particles look like first versions.

Evidence: `seq-net-kicker-view`, `seq-kick-game-view`, `seq-strike`, `seq-contact-net`, `zoom-clods-trail`, `seq-replays-goal-save`, `seq-final-trophy-results`, `reaction-own-goal`

## artIdentity: 8.4 (before 7.9)

**Good.** One world with three places. During the kick the picture has a clear order: goal, players, the rest. The keeper never shares the colour of the shooter: 0 clashes in 480 pairs, 84 before.

**Defects, by impact on the player**

1. Players and crowd still belong to two degrees of finish: modelled heroes in front of tubes (zoom-crowd-rest-goal).
2. Particles speak another language: bricks, flour and tape next to sculpted hair (zoom-clods-trail).
3. Keeper view and results screen do not carry the identity of the rest (keeper-caldera; ui-desktop, fourth picture).

**Why this score.** Clearly premium indie. Unity of finish is what is missing.

Evidence: `kicker-aim-harbor`, `kicker-aim-rooftop`, `kicker-ready-caldera`, `closeup-decisive`, `reaction-own-goal`, `faces-clubs`

## What cannot be judged here

- Frame rate, stutter and smoothness on real hardware: software rendering only.
- Feel on a real phone: thumb reach, haptics, heat, sunlight.
- Sound: not heard by anybody here.
- Movement as a player sees it: I judged consecutive stills, not video. Flicker of net, crowd and grass is not judged.
- Comparison with other games: references missing, none invented.

## Limits of this review

- Commit e097c0a in a detached worktree, now removed. Later commits are not judged.
- Run-up, strike, dive, contact, celebration, intro and walk-up sequences: medium tier. Landscape phone: medium. The rest: high, plus five desktop frames in low.
- Five dense sequences (one picture every 0.05 to 0.14 s) were added at the end to time the crowd, the close-up, the holds, the net and the green wash. They come from one top-corner goal, one catch and two celebrations in La Caldera; an ordinary strike and a low goal were not timed.
- Harbor Yard and Rooftop 11 were not captured on phones. Splash, credits, training and versus guide were not captured.
- Wide and side views of the grounds, face line-up, dive, strike, contact, net-deform, crowd-leap and near-crowd pictures use my own free camera in the running game. The others are what a player sees.
- While writing I saw in the commit list that a blind comparison gave 7.6 to this round. I did not open it; my scores use the scale of my first review, so the two numbers are not the same measure.
