# Blind comparison 1: round 1 (7758611) against round 2 (e097c0a)

2026-12-30. Eight scenes, the same moment, seed, size (1280x720) and quality (high) in both versions, captured by `tools/compare/scenes.mjs`.
A/B drawn per pair by `tools/compare/compare.mjs`, metadata stripped, mapping sealed until three verdicts were stored. Three judges with a
clean context, only the images and the rubric, each with the pairs in another order.

| Scene | Votes (new / old / tie) | Old | New | Confidence |
|---|---|---|---|---|
| Ball in the net | 3 / 0 / 0 | 5.5 | 7.5 | 0.84 |
| Goal celebration | 3 / 0 / 0 | 6.1 | 7.1 | 0.72 |
| Goalkeeper save | 3 / 0 / 0 | 6.0 | 7.7 | 0.83 |
| Main menu | 2 / 0 / 1 | 7.7 | 7.8 | 0.53 |
| Playing screen | 3 / 0 / 0 | 6.3 | 7.7 | 0.80 |
| Penalty spot, Caldera | 3 / 0 / 0 | 6.3 | 7.7 | 0.79 |
| Penalty spot, Rooftop | 3 / 0 / 0 | 5.7 | 8.1 | 0.89 |
| Penalty spot, Harbor | 3 / 0 / 0 | 6.2 | 7.5 | 0.74 |

Means: 6.2 → 7.6. Composition 6.3 → 8.0, readability 5.9 → 8.0, character 6.3 → 8.0, polish 6.0 → 7.3, lighting 6.1 → 7.3, materials 6.6 → 7.3.

## What this does and does not prove

- It proves that round 2 is better than round 1, in still pictures. It does not prove that any target of the brief (9 to 9.5) is met: no
  scene passes 8.1, and it says nothing of motion, sound or feel.
- **It was not completely blind.** The tool marks three pairs as fully blind because their pictures carry no mark, but all three judges noticed
  that the same two looks return in every pair (blue keeper with a landmark, magenta keeper with a wall of crowd). They could not know which
  was newer; they could vote for "the same one" again. Their role also names the studio, and the boards say T33. Pair by pair the verdicts
  are not independent, and "playing screen" and "Penalty spot, Caldera" are nearly the same picture.
- The new version was B in seven of the eight pairs, by chance. In the eighth it was A, and the three judges chose A.
- The keeper's kit was changed between the rounds (it was lost against a board of the same colour), which explains part of the readability.
- Against external references nothing has been compared: there are no captures of Penalty Fever or of current arcade games here (K-001).

## What the judges still find wrong in the new version

| Defect | Judges | Owner |
|---|---|---|
| Side stands so dark that the crowd merges into one mass (every ground) | 3 of 3 | 06, 05 |
| At the goal the green cast muddies the stands and the furnace | 3 of 3 | 06, 13 |
| The lime burst sits outside the post, away from the ball | 3 of 3 | 13 |
| Celebration: raised arm folds behind the head and merges with the face | 3 of 3 | 03 |
| Background blur bleeds into arms, shirt and confetti; jagged edge of the ball in the menu | 3 of 3 | 06 |
| Save: ring between keeper and ball instead of at the contact, smoke over the face | 3 of 3 | 13 |
| Keeper half hidden behind the kicker while the ball goes in | 3 of 3 | 11 |
| Scowl ambiguous for a celebration | 2 of 3 | 02, 03 |
| Stray bright pixels in the upper left stand (Caldera) | 1 of 3 | 04 |
| Rooftop: neon lights nothing around it, uneven letters, a pink line without a purpose | 3 of 3 | 04, 06 |
| Harbor: wall behind the goal flat and empty; stiff kicker after the shot | 3 of 3, 2 of 3 | 04, 03 |
| Menu: grey empty band behind the goal, bright green block at the right edge | 3 of 3 | 04, 11 |
