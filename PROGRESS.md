# Progress

Newest first. Facts only; scores live in `quality/status.json`.

## 2027-01-02
- **Vertical trailer for Instagram, asked for by the user**: `node tools/trailer/make.mjs` films the real game frame by frame (1080x1920), cuts it on
  the song of the champions (`tools/trailer/edit.mjs` is the edit: shots, titles, sounds) and writes `dist/trailer/11-METERS-trailer.mp4`. The video is not in the repository.
- **"It looks good and runs well"**: the user, on an iPhone 15 Pro Max, of 1d5e3d1. K-020 is closed.
- **Goalkeepers are drawn 15 % larger, asked for by the user** (`KEEPER_STATURE`, `production/qa/evidence/keeper-size-before-after.jpg`). Only the
  picture grows: reach, saves and difficulty are the same, and the gloves still go to the ball. The clips hold it with
  the hands of an average man, so on a bigger one they opened up to 4 cm: the gloves are now closed on the leather, under 1 cm for every size.
- **"On the phone it still looks very, very pixelated"** (the user, in a comment on the private copy). Three causes: an iPhone that reports few cores
  was sent to the low tier; that tier drew one pixel per point, 0.6 under load, without antialiasing; and the start-up measurement counted the
  frames of a GPU still asleep. Now every tier has a budget of pixels that a small screen spends in sharpness (`pixelRatios`): on a 390 x 844
  phone with 3 dots per point, low goes from 390 to 588 pixels wide (floor 234 to 442, with MSAA) and medium from 488 to 662, rebuilt to 832
  (floor 302 to 478). Laptops pay the same. `production/qa/evidence/phone-sharpness-before-after.jpg`: old floor, new floor, new normal; low above,
  medium below. What it costs on a real phone is **not measured**.
- **The phone of the user is an iPhone 15 Pro Max.** Safari hides its chip, so it started at medium. Screens that only an A16 or later has are now
  taken for a strong phone and start at high, where a phone draws 912 pixels across and finishes at 1288, its native width; the measurement at the
  start and the dynamic resolution can still take it down. Settings say what Auto has chosen (`production/qa/evidence/settings-auto-tier.jpg`).
- **White picture in WebKit, the engine of Safari: fixed.** Since the new render pipeline (a034832) the whole ground was burnt white there. The sky
  raised a hair-thin negative number to a power, which is no number; that pixel went into the picture of the ground that lights everything, and
  the filter spread it. Fixed at its root, and a picture with such a value is now thrown away and the painted surroundings stay. Checked at low and
  medium in the three grounds, and with the one-file game opened from its folder (`tools/capture/webkit.mjs --file`). WebKitGTK is not an iPhone.
- **Dark cloth has no beige stains** (`production/qa/evidence/dark-cloth-and-webkit-before-after.jpg`): the edge light kept a fifth of its own colour
  whatever it fell on, and shone where only the normals turned away, not the surface. A grey thread is left on one seam of the shorts.
- Ceremony at high: 1,170,000 → 996,000 triangles, with the people next to the pitch in the plain body of the rows behind while nobody looks at them.
  At medium, what phones get, 688,000.

## 2027-01-01
- **The game in one file, asked for by the user to play on another computer**: `npm run portable` writes `dist/11-METERS.html` (15 MB), which opens
  with a double click, offline, with nothing installed. The check opens it from its folder in Chromium without a connection and reaches a match
  with the keyboard. Tried later in WebKit (2027-01-02); not in Firefox. Progress is saved by each browser on its own computer.
- **Shirt folds and title screen, asked for by the user** (`production/qa/evidence/shirt-and-menu-before-after.jpg`, same points before and after):
  - Folds are drawn where a kit pulls (armpits, waist, crotch) on one sheet laid over the body, no longer a repeated noise with dark stains. Two
    folds *modelled* in Blender crossed the back under the number: they now die out before the print, as do those of the chest.
  - Title: lens on the grass, captain from the front with the stand behind him, the lawn goes on under the menu, a sign per entry, four doors first
    and settings and credits small below. Seen at 360x640, 390x664, 390x844, 820x1180, 844x390 and 1280x720.
  - Bodies and ball no longer mirror in the grass: a pale ghost under white boots made them float.
- **The render pipeline, rebuilt on the user's request**: environment light photographed in each ground, normal and roughness maps for cloth, skin,
  leather, knit, concrete and metal, occlusion and contact shadows, reflections on damp grass, height haze with light scattered by the lamps, film
  curve, threshold bloom, temporal antialiasing with upsampling, blur by velocity. Costs and limits in `quality/reports/rendering.md`, pictures from
  the same points in `production/qa/evidence/rendering-before-after-{1,2}.jpg`.
  - Three judges with a clean context compared anonymous pairs, with corrections in between. The last one preferred the new picture in five of
    five: goal, dive, rooftop and cup evidently different, the menu slightly. What he found worse in flight (ball and goalkeeper softer) was
    answered afterwards and he has not seen it.
- **The ceremony of the champions**, on the song that the user gave for it: only after a person wins the final, by goal, save or miss. Slow replay, run, embrace, the cup
  lifted on the drop, CAMPEONES, the club and the way to the cup, 57 s, two presses skip it. An independent reviewer refused it twice and approved it at the third look
  (`quality/reports/ceremony.md`). 60 FPS not measured (K-002).
- "Quick victory", given by the user, plays when a quick match is won: from the deciding kick to the end of the results, once, with louder stands.
  Master in `assets/audio/masters/`, figures in `quality/reports/audio.md`, check with `node tools/audio/victory.mjs win`.
- **The user approves the dives** (third look on the phone). The ident and the controls were already fine.
- **The user approves the size of the shooter** in the upright keeper's view.
- **Ninth round: an independent critic and the cheap half of what he asked** (`quality/reviews/visual-iter6-short.md`, pictures in
  `quality/captures/review-6`). He saw pictures only and was not told what had changed: **6.4 keeper's view held upright, 7.8 after a goal (7.1
  before), 7.3 after a save (7.5 before), 7.5 the three grounds; nothing at its target of 9.** Answered afterwards, and he has not seen the
  answers (`quality/captures/round-9/after.jpg`):
  - The hint of the goalkeeper leaves with the strike.
  - Labels shut behind an edge instead of squashing their letters.
  - Save: he rises with the ball straight into the gesture (he used to sink 21 cm) and the leap comes with SAVED still up. A test holds it.
  - Goal: held upright the scorer takes 48 % of the height, from 39; on its side his fist no longer touches the tag of the kick.
  - Each ground colours the outline of the players and the grass along its sides; the lane of the kick stays emerald.
  - Goalkeepers wear shorts a tone deeper than the shirt.
  - Not done: a goalkeeper a quarter larger in the upright view. His size on the screen is how the player reads what he can reach, and the
    user had just approved that view. The sign of the harbour still slides behind the scoreboard.
  - Checked on a clean copy of 1a4cf02: types, lint, build, 1015 unit tests and the 37 browser tests.
- **Eighth round**, same way of working:
  - Celebration of a save: a tall first beat in which the keeper thrusts the ball at the lens with both gloves, before the leap with the fist.
  - Download before the first tap, measured with a browser the size of a phone: 3.21 MB, against 3.75 MB (5.5 MB when the server does not
    compress `.glb`). Models travel packed without losing a byte (`src/engine/pack.ts`), with the plain file as a way out, and ten files of
    Thai, Vietnamese and extended Latin letters that nobody reads are no longer asked for.
  - Shadows: no more looking up of programs, five times per frame before. The picture is the same, pixel for pixel, in four frames of a kick.
  - Memory made per frame, same machine, before and after: 19.2 to 12.2 KB in the reaction (the net no longer calls `Math.hypot` per knot), 99 to
    76 KB with drawing and cold code (shadows; two runs of each). Waiting and kicking are as they were, 5.3 and 10.7 KB: still over the 2 KB.
  - Checked on a clean copy of dfca10c: types, lint, build, 1012 unit tests, the 37 browser tests, and the title in WebKit. No independent
    review this round.
  - Looked at and left alone: the bodies of the crowd read as people in the nearest picture (1900 x 878), and the landing mark of a
    goalkeeper held upright is only cut outside the post.
- **Seventh round**, same way of working:
  - Keeper's view held upright: the shooter and the ball on the spot are drawn 1.8 times their size (`stature`, forced perspective). He goes
    from 60 to nearly 100 of 844 pixels. Only the drawing changes: physics, aim and timing do not, and the ball is back to its own size on
    the goal line. The lens also rises as it goes back in the run, so the ball no longer slips behind the crossbar at the moment of the
    strike. The hint stands over the head as it is drawn. Closes the limit K-011.
  - After a home goal the picture of the stand is nearer: the ball coming down the net and people whose arms can be read.
  - The keeper has a second face in his celebration: teeth while the fist comes down.
  - More light on the far stand; patches one or two metres wide in the grass.
  - Download: the camera controls of the workshop (`lab.html`) no longer travel with the game, 4 KB gzip less.
  - First match (K-008) measured: 0.35 s of our own scripts, no shader left to compile in the first picture; the rest is waiting for the
    software renderer. Not asking shaders for their errors was tried, gained nothing, and was undone.
  - **Short review by the visual critic: 6.7 keeper's view, 7.1 after the goal, 7.5 save celebration; nothing at its target**
    (`quality/reviews/visual-iter5-short.md`). The first two were answered afterwards; he has not seen those answers.
  - Checked on a clean copy of 5d820c3: types, lint, build, 1002 unit tests and the 37 browser tests.
- **Open defects, sixth round**, by one pair of hands and one short review (`quality/captures/round-6/before-after.jpg`):
  - Cup: cushioned faces and a reflection of the ground computed in the shader, instead of flat facets.
  - Replay of a goal: the whole dive until the net takes the ball, then the picture closes on ball and bag. Measured on 28 cases with the
    keeper far from the ball, the closing angle is under 0.9 of the one of the flight; before it never closed (1.0 or more).
  - Save: a real leap with the ball under the arm. Run-up: the hips lean 6-8 degrees more in the first strides.
  - Title: on phones held upright captain, ball and distance tag share the picture; on small phones on their side (740 x 360, 667 x 375) the
    panel covered the captain and the button trod on the logo.
  - **Short review by the visual critic: 6.6 to 7.8, nothing at its target** (`quality/reviews/visual-iter4-short.md`). The menu and the replay
    were answered afterwards; he has not seen those answers.
  - Found on the way in WebKit: `zoom` does nothing there, and the small landscape menu hid the logo. Done with `scale` (K-013).
- Checked on clean copies: 577ebb6 with types, lint, build, 998 unit tests and the 37 browser tests; 3001d6a, which only changes styles of the small
  landscape menu, with types, build, the unit tests of the interface and its 12 browser tests.
- **Second look on the phone, by the user**: the ident is right and the controls are fine, but the dives **still look odd**. The first fix
  only took care of the elbows; the gesture itself has been made again (approved by the user later that day):
  - Take-off: each arm swings from its own shoulder in front of the body. The far glove used to pass over the forehead. At 0.18 s the far arm
    showed 43-58 % of its length, now 66-78 %, and from leaving the turf to touchdown the shortest is 82-84 % (it was 51-80 %).
  - Flight: the arms of this character are short for his head, so they grow up to 22 % from the shoulder out, as in a cartoon. The pushing
    leg stays long.
  - Fall: the far arm no longer curls over the head. A caught ball is brought down with long arms and hugged in front of the chest; before,
    the arms folded in mid-air and the ball ended hidden behind the head.
  - `quality/captures/phone-feedback/dives-second-look.jpg`. The clip build now refuses a dive whose arms fold in the air.
- Checked on a clean copy (37a3ec5): types, lint, build, 997 unit tests and the 37 browser tests on the sources.
- **First session on a real phone, by the user** (private link, build 27920f5; model not known). Verdict: the arms of the keeper look very
  unnatural in the dives, and the T33 ident breaks. Both fixed the same day, **both approved by the user later that day**:
  - Arms: the code that puts the gloves on the ball posed the arms again on every frame and bent the elbows over the head. Now the clip keeps
    its long arms and open hands, and the arms are thrown earlier. `quality/captures/phone-feedback/dives-*.jpg`.
  - Ident: reproduced in WebKit, the engine of Safari. The three blocks of T33 fell on one spot. `…/ident-webkit-before-after.jpg`. The heavy
    part of the loading now waits for it: with the processor slowed four times, its longest stops went from 4.2 s to 2.5 s, all of them
    before the first block lands, and a late frame delays the ident instead of eating it.
  - Found in the same tour of WebKit: the logo of the menu could stay blank. Fixed.
- Checked on a clean copy (ffb32c2): types, lint, build, 995 unit tests and the 37 browser tests on the sources.
- `tools/capture/webkit.mjs` takes pictures of the production build in WebKit. Until today every picture and test came from Chromium.
- **Third visual review: 8.2 → 8.5 on average, and no department at its target** (`quality/reviews/visual-iter3.md`). Best: menu 8.8, stadium 8.7.
- **Blind comparison 2**: round 3 wins four scenes, draws one and **loses the save** (`quality/reports/blind-2.md`).
- Answered the same day, not reviewed yet: the contact of a save, the blue cap on the hair, a green of its own for each ground, the ball over the
  crossbar on phones held upright, a shooter who reacts at once.
- Found while checking the production build against the sources: the label of the round stood 43 px off its place for every player (K-012).
- One defect of the critic discarded: the mouse hint on a phone. His picture was taken without touch; with touch the game says "Tap where to dive".
- Checked on a clean copy (27920f5): types, lint, 991 unit tests, and the 37 browser tests twice, on the sources and on the production build.
- Measured: JS 449 KB gzip (budget 420), 4.9–18.4 KB allocated per frame (budget 2), 59–77 draw calls, no growth on the GPU between matches.

## 2026-12-31
- Round 3 of characters, lighting, cameras, interface, motion, stadium, crowd and effects; round 5 of gameplay. GSAP replaced by an own engine.
- "Una más", the song given by the user, plays in the menu. The silence before a deciding kick stays: the user finds that it moves.
- Gameplay QA 2 found two ways in which leaving a cup tie paid. Closed, with tests.

## 2026-12-30
- **Round 2 delivered and committed** for interface, animation, crowd, cameras, stadium/turf/net and sound. None has its second score yet: the
  critic looks again when characters and animation are in. Evidence: `quality/captures/{ui,animations,crowd,camera,stadium,audio}/iter2/`.
- Grounds are recognisable from the penalty spot; they are built in slices while the old one stays on screen.
- Goal replays look from behind the net, save replays end on the glove, the giant screen celebrates the winner.
- Decoded sound measured in Chromium: menu 121.7 → 24.3 MB, match 99.8 → 56.5 MB. Nobody has listened to the mix yet (K-003).
- Closed from the code review: M5, L6, L7, L9, L10. Gameplay QA (agent 17) started its first round.
- **Independent reviews, first round.** Code 7.0 (`quality/reports/code-review-1.md`: 3 high, 5 medium, 14 low). Visual mean 7.6, every
  department rejected (`quality/reviews/visual-iter1.md`). Improvement round 2 started from both rankings.
- Fixed from the code review: H1 match starting behind the curtain, H2 mouse changing the chosen club, H3 cup lost when leaving the
  ceremony, M1–M4, L1–L6 except L6 and L7, L11–L14. Open: M5 (decoded sound), L6 and L7 (camera), L9, L10.
- Lighting R2: the hush before the shot, dark far stand, clean lens blur, capped rim, mowing lanes.
- Gameplay R2: attributes matter, no dominant shot on Legend, keepers learn visibly (tables in `GAME_DESIGN.md` §3). Pressure never touches
  the reticle of a person.
- Effects R1; goalkeeper kits can no longer be mistaken for the shooter's.
- Departments with a first round delivered: 01–15. Audio, effects, physics, gameplay, AI, tournament and performance have **no independent
  score yet**.

## 2026-12-29
- Phase 1 started: contracts, rig spec, clip spec, design documents, 21 agent definitions.
- Playable shootout: physics, shot system, keeper, AI, rules, engine, characters, clips.
