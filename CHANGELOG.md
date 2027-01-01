# Changelog — 11 METERS

Format: Keep a Changelog. The studio template changelog moved to `docs/STUDIO-TEMPLATE-CHANGELOG.md`.

## [Unreleased]
### Added
- Penalty shootout with two-gesture shots (placed, power, low, high, panenka, change of side, feint) and an active goalkeeper.
- 16 original clubs, 16-team cup with bracket, trophy and autosave, quick match, local versus and training.
- Three night grounds: La Caldera, Harbor Yard and Rooftop 11, with a crowd that reacts to the match.
- Captain editor with a career that unlocks boots, balls, titles, celebrations and grounds.
- THE PRESSURE SYSTEM: crowd, light, camera, sound and a narrower sweet zone. The controls stay exact.
- Broadcast cameras, replays, impact effects, original synthesised music and sound, Spanish and English.
- Quality tiers, dynamic resolution, capture API, blind comparison tool, CI workflow.
- "Una más", the song of the menu, given by the user (made with Suno) and cut in eight parts that load as they are needed.
- A win by two goals, or two wins in a row, offers the next level from the results.
- The dock of Harbor Yard has water: a ball over the wall ends in it, with its splash.

### Changed
- The cup is polished gold that mirrors the ground. It was flat amber.
- The replay of a goal closes on the net when it takes the ball, with the scorer behind; the first replay slides away from the back of the shooter.
- After a catch the keeper leaps with his fist in the sky. The shooter leans forward from the first step of the run-up.
- The title held upright shows captain, ball and the 11.00 m. On small phones on their side the menu no longer covers the captain.
- The far stand wears the colours of the club when it is seen from the goal.
- The goalkeeper flies with long arms and open hands, from the take-off to the turf. With the ball in his gloves he falls stretched and folds round it in front of his chest.
- A save is seen from the penalty spot: ring, flash and strokes of light at the glove.
- Each ground has its own green. On phones held upright the ball no longer hides behind the crossbar.
- The goal is told in three shots: net, stand and scorer. A deciding kick lights the face of the shooter from one side and clears the screen.
- The title opens with the captain; the caption of a kick is signed by whoever earned it.
- Curls, painted fades and a headband that ties every haircut. Winners smile on the results.
- The body of the kicker tells more, and a quick accurate save beats a late one.
- The interface moves with an own tween engine instead of GSAP: about 16 KB gzip less to download, same curves.
- Every ground can be told from the penalty spot: the boiler of La Caldera, the red ship of Harbor Yard, the sign and city of Rooftop 11.
- The crowd has faces, couples, dockers and an away block; it leaps at a goal and goes silent after a rival one.
- Replays show ball and keeper from behind the net; the decisive kick and the trophy have their own close-ups.
- Sound holds its breath between strike and outcome, and needs a fifth of the memory in the menu.
- The background goes quiet while a kick is live and surges with the goal.
- Goalkeepers always wear a colour that cannot be mistaken for the shooter's.
- Deliberate overhits are no longer the best shot on Legend; keepers learn repeated corners and chips.

### Fixed
- Safari and iPhone: the letters of T33 STUDIOS no longer fall on top of each other, and the logo of the menu is always there.
- The studio ident is not cut short when the phone is busy loading.
- The label of the round is centred in the production build; the minifier had moved it.
- The hair of the shooter no longer looks like a blue cap from behind.
- Leaving a cup tie never pays: a kick that has begun counts, also after a reload, and a second tab cannot undo an elimination.
- The cup is no longer burnt by the light of the goal when the trophy scene starts.
- The giant screen no longer shouts GOAL during the trophy; long club names fit the winner's panel.
- The club clicked with the mouse is the club played with.
- The presentation of the clubs is always shown; a won cup is saved at the decisive kick.
- Displays under 52 Hz keep full resolution. A lost WebGL context pauses the game with a message.
- Legend rewards need a Legend cup. The giant screen follows the language of the player.
