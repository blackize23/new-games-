# Visual review 3 (agent 19)
Commit 9f10da7, 2027-01-01. Previous: `visual-iter2.md` (e097c0a). Ten sheets in `quality/captures/critic/iter3/`; numbers after a sheet name are pictures, left to right, top to bottom.

**Verdict: REJECTED. No department reaches its target.** Mean 8.2 before, 8.5 now. Full defects with coordinates in `visual-iter3.json`.

| Department | Before | Now | Target | State |
|---|---|---|---|---|
| characters | 8.1 | 8.4 | 9.0 | REJECTED |
| animations | 8.1 | 8.3 | 9.5 | REJECTED |
| lighting | 8.1 | 8.4 | 9.0 | REJECTED |
| stadium | 8.4 | 8.7 | 9.0 | REJECTED |
| crowd | 8.0 | 8.3 | 9.0 | REJECTED |
| turf | 7.8 | 8.3 | 9.0 | REJECTED |
| net | 8.5 | 8.6 | 9.0 | REJECTED |
| ui | 8.2 | 8.6 | 9.5 | REJECTED |
| mainMenu | 8.3 | 8.8 | 9.5 | REJECTED |
| motion | 7.7 | 8.3 | 9.5 | REJECTED |
| cameras | 8.4 | 8.4 | 9.0 | REJECTED |
| artIdentity | 8.4 | 8.6 | 9.5 | REJECTED |

Earlier open defects (49): 22 solved, 9 partly, 9 still there, 9 not shown in these sheets.
## The five defects with the most impact
1. **characters.** Cold blue on the heroes: a crescent like a cap on the captain's hair on every kick, a strip at the armpit, pale linings in the shorts and a halo from the blur (grounds 1, phone 1, replay 6, save 11). *Order:* Remove the unshaded blue on back and inner faces: linings take the colour of the cloth darkened, the rim light on hair is at most a thin broken edge that follows the locks. Same pass: close the cut in the Neon Hoshi shirt at the shoulder (decide 2).
2. **cameras.** Keeper's view on a phone: the ball is a speck on the crossbar and the kicker 7% of the height (phone 3). *Order:* Give portrait its own framing: ball clear below or above the bar by at least its own height, kicker at least 110 of 844 pixels, sky and screen no more than a quarter.
3. **animations.** Bodies freeze around the result: the shooter keeps one pose in four pictures, the keeper raises his fist in a squat, and the shot after the goal is empty (save 5-8 and 10-11, goal 1-5). *Order:* Let the shooter react as soon as the outcome is known, in two different ways for goal and save; straighten the keeper's legs on the fist; put the scorer or the ball in the shot of goal 5.
4. **turf.** The pitch, half of every playing frame, is plain: torn borders, no detail from two to ten metres and the same emerald under three skies (grounds, runup 4-12). *Order:* Soften the borders of the mowing bands, add clumps and sheen at middle distance, and tint the grass with each ground's light.
5. **motion.** The strike and the net do not hit: a thin ring at contact, blurred lime blobs in the corner, and a net whose stretch cannot be read in the replay (save 1, dive 1, replay 4-5). *Order:* At contact: soft-edged flash within half a metre, blades and brown dust in the same frame. In the replay from behind keep the net in focus and show the bag.
## By department
**characters 8.4** (target 9.0). decide.jpg, picture 2: the face holds a full-screen close-up, with separate locks of hair, living eyes and stubble; grounds.jpg, picture 1: the captain's nape is now a clean fade. Fixed: Captain from behind: brown cap, speckled fade, black crack; White rags at the nape of the Neon Hoshi keeper.
1. A solid lavender-blue crescent sits on the captain's hair and reads as a blue cap seen from behind, on every kick and on the phone title (grounds 115-152 x 199-225; phone 215-232 x 85-110; also decide, picture 2, left of the hair).
2. In the decisive close-up the turquoise print of the Neon Hoshi shirt ends in a ruler-straight vertical cut at the shoulder, with the crest against it: an unfinished texture in the most intimate shot of the game (decide, picture 2, x 1708, y 392-540).
3. The pale blue strip at the armpit is still there, and the shorts show a pale blue lining (replay, picture 6, 1244-1256 x 1076-1123 and 1296-1314 x 1200-1221; goal, picture 9; save, picture 12).

**animations 8.3** (target 9.5). runup.jpg, pictures 8-12: a long last stride, open arm and full backswing; goal.jpg, pictures 7-8: a jump into a knee slide with two clear silhouettes. Fixed: none confirmed in these sheets.
1. The shooter freezes after the strike: the same open-arm pose in four pictures in a row while the ball is caught and the keeper lands (save 5-8), and nearly the same after his own top corner (goal 1-3).
2. The keeper raises his fist without leaving the squat: same feet, same bent knees as when he only held the ball (save 10-11).
3. The first seven run-up pictures keep the trunk upright and the feet under the body; speed shows only from the eighth (runup 1-7).

**lighting 8.4** (target 9.0). trophy.jpg, picture 1, 0.02 s after the cut: the cup is amber at luminance 187 (it was 236), no longer cream white; the furnace gives La Caldera a real light source (grounds.jpg). Fixed: Burnt cup at the start of the trophy scene; Dark chin in the wardrobe.
1. The grass takes no light from the place: RGB 46,158,71 in La Caldera, 45,162,74 in the harbour, 48,159,75 on the roof, under orange, blue and purple skies (grounds, left column).
2. The lens blur still leaves a bluish halo round sharp subjects (save, picture 11, arm and chest 1075-1115 x 1160-1290; replay, picture 4, crossbar and ball).
3. Under the blur the lit boards are a red ribbon with no letters during the celebration (goal 7-8; replay, picture 6).

**stadium 8.7** (target 9.0). grounds.jpg: three places recognised at a glance from both ends (furnace gate, ship and cranes, neon roof), each with its name in neon behind the shooter. Fixed: Flat grey wall behind the goal.
1. The three keeper views are the same picture with another backdrop: same goal, screen, boards and far goal at the same pixels (grounds, right column).
2. The far goal stands in front of the focus of each ground: furnace mouth, lit container, door of PLANTA 11 (grounds, 1650-1783, right column).
3. On the roof the hint cuts the CINE sign (grounds, picture 6, 1508-1550 x 1165-1190), and in Harbor Yard the striped hull behind the net competes with the keeper (grounds, picture 3).

**crowd 8.3** (target 9.0). goal.jpg, pictures 3-4: the stand behind the goal is up with arms and scarves in the air and a big flag crossing; nobody holds his head. Fixed: The goal does not explode, heads in hands.
1. From the keeper's side the far stand is rows of grey dots with white specks: no club colour, no arms; after the rival's goal it only gets lighter, with a few pink figures at the right edge (dive 1-6).
2. The bodies are still tubes with the same shoulders and egg heads, all facing front; in the corner stands of Harbor Yard they look like stacked toys (grounds, pictures 1 and 3).
3. In the celebration and the cup the people are only a red blur: no scarf, flag or arm is big enough to read (goal 6-8; trophy 4-6).

**turf 8.3** (target 9.0). save.jpg, picture 9, and replay.jpg, picture 1: real blades near the lens and a believable worn penalty spot; dive.jpg: the goalmouth is a soft worn patch, not camouflage. Fixed: Camouflage in the goalmouth; Rust-red specks; Pale greyish goalmouth band.
1. The pale mowing patches end in torn, dotted borders that read as a texture edge, at both sides of the ball in every shooter's view (runup 4-12; grounds, picture 1, 650-750 x 380-500).
2. From two to ten metres the grass is flat green with fine noise; in the keeper's view that is most of the picture (grounds, right column; phone, picture 3).
3. Same mowing, same green and same wear in three very different grounds, a roof included (grounds).

**net 8.6** (target 9.0). goal.jpg, pictures 3-4: the cords bend round the ball in the top corner and no white dots fly off. Fixed: White dots at impact.
1. In the replay from behind, the moment of stretching is not readable: soft cords, ball in front of the stanchion, no visible bag (replay 4-5; goal, picture 12).
2. All cords have one hair-thin width from any distance, with no twist or knot near the lens (dive 1-6).
3. In the shooter's view the ball is still held in the corner in three pictures in a row while the keeper has already landed (goal 2-4); stills cannot say whether that is too long.

**ui 8.6** (target 9.5). menus.jpg, picture 4: VICTORY in lime, winner on a white row and a laughing hero; dive.jpg, picture 6: the GOAL banner went up and the beaten keeper is in sight. Fixed: Banner covers the keeper who dives left; Results after a win: FINAL and a scowl; Dark pending score marks.
1. At 390x844 the hints show a mouse and say CLICK (phone, pictures 2-3). If the capture had no touch this is only the capture; if not, it is a fault on every phone. To be checked.
2. In the first run-up picture the hint RELEASE ON LIME lies over the edge of the shooter's card (runup, picture 1, 285-305 x 315-338).
3. Labels cover what they should frame: the GOAL banner lies on the giant screen that also says GOAL (dive, picture 6, 812-925 x 960-1000), and the prize chips touch the winner's head (menus, picture 4, 1685 x 625-670).

**mainMenu 8.8** (target 9.5). menus.jpg, picture 1: the captain with his 11, the whole ball with its 11.00 m label and the furnace behind; this is a cover, not a menu over a background. Fixed: Grey void behind the goal; No player on the title.
1. The hero turns his back: the face, the best asset of the game, is a sliver of profile (menus, picture 1; phone, picture 1).
2. Portrait: the ball is a dim shape at the edge of the dark fade and the 11.00 m label is missing (phone, picture 1, 340-385 x 385-432).
3. Portrait: the logo cuts the hero at the thighs and the lavender crescent on his hair is at its largest (phone, picture 1).

**motion 8.3** (target 9.5). goal.jpg, pictures 1-4: the stand stays red through a top corner (RGB 59,33,31, then 90,39,30), with one tapered trail and a lime glint on the frame; save.jpg, picture 3: brown crumbs, no flour. Fixed: Brown blocks for clods; Green wash over the picture; Lime wedge at the boot; Trail of three bars; White smoke like flour.
1. The contact has no force: a thin broken white ring round the ball, like a HUD mark, with no dust, blades or deformation in the picture of the hit (save, picture 1; dive, picture 1).
2. In the replay the top-corner burst is a few blurred lime blobs like leaves, at a distance from the ball that caused them (replay, picture 4, 1064-1139 x 576-647).
3. The trail has no core or detail and looks like a flat translucent strip near the lens (replay, picture 2).

**cameras 8.4** (target 9.0). grounds.jpg, right column, and dive.jpg: shooter, ball and keeper are now read together on desktop, the kicker about a fifth of the height; but phone.jpg, picture 3, still fails. Fixed: none confirmed in these sheets.
1. Portrait keeper's view: the ball is a speck touching the crossbar and the kicker is 58 of 844 pixels high, while the upper half is sky, screen and stand: the player cannot read what he must stop (phone, picture 3, 995,640).
2. Between the top corner and the celebration there is a shot with nobody in it: no scorer, no ball, and the keeper under the banner (goal, picture 5).
3. The second replay shot gives half the picture to the roof and leaves the shooter as a cut foot at the edge (replay, picture 2); the decisive close-up still cuts number and crest and the expression does not change (decide 1-2).

**artIdentity 8.6** (target 9.5). menus.jpg, grounds.jpg and decide.jpg share one voice: slanted black and lime plates, neon names, sculpted heroes; the results screen and the keeper's view now belong to it. Fixed: Particles in another language; Keeper view and results without identity.
1. Two degrees of finish: modelled heroes in front of a crowd of tubes and grey dots (grounds, pictures 1 and 2).
2. The cup, the prize of the whole game, is flat amber with no reflection: painted card more than gold (trophy, pictures 1 and 6).
3. The one constant surface, the pitch, has no identity: same green and same wear in the three grounds (grounds).

**Not judged.** Frame rate, stutter, smoothness and load time: still pictures from a software renderer. Sound, latency and the feel of the strike. Exact times: the spacing of the pictures is approximate, so holds and crowd delay are described as pictures in a row, not seconds. Flicker of net, grass and crowd is not judged. Comparison with other games: references missing, none invented.  
**Limits.** Only ten sheets of commit 9f10da7, high tier. The game was not run. dive.jpg shows a goal let in, not the catch announced in the brief: a save from the keeper's own view was not seen. Not in the sheets: shush and plane celebrations, end of the save replay, a miss or a post, cup on a phone, landscape phone, Harbor Yard and Rooftop 11 on a phone, rooftop from above, other tiers, other clubs as the player's own. Scores use the scale of visual-iter1 and visual-iter2. The blind comparison files were not opened.
