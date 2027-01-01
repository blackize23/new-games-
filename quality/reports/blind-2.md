# Blind comparison 2: round 2 (e097c0a) against round 3 (9f10da7)

2027-01-01. Six scenes at the same moment, seed, size (1280x720) and quality (high), captured by `tools/compare/scenes.mjs`. A/B drawn per
pair by `tools/compare/compare.mjs`, metadata stripped, mapping sealed until three verdicts were stored. Three judges with a clean context:
only the images and the rubric, no repository, no history.

| Scene | Votes (new / old / tie) | Old | New | Confidence |
|---|---|---|---|---|
| Penalty spot, Caldera | 1 / 1 / 1 | 6.4 | 6.3 | 0.53 |
| Penalty spot, Rooftop | 3 / 0 / 0 | 5.8 | 6.5 | 0.72 |
| Ball in the net | 3 / 0 / 0 | 5.7 | 6.8 | 0.70 |
| Goal celebration | 2 / 1 / 0 | 5.9 | 6.4 | 0.88 |
| Goalkeeper save | **0 / 3 / 0** | 6.5 | 6.2 | 0.57 |
| Main menu (carries the logo: not blind) | 3 / 0 / 0 | 6.2 | 6.9 | 0.57 |

Means: 6.1 → 6.5. Readability 6.7 → 7.3, character 5.7 → 6.4, composition 6.3 → 6.8, polish 5.8 → 6.3, lighting 6.1 → 6.5, materials 5.9 → 5.9.

## What was lost, and what was done

- **The save got worse.** Round 3 had cut the rings and the smoke that covered the keeper's face, and cut too much: "no impact cue", "the ball
  hangs near the post". Answered in 27920f5 (wider ring, flash and strokes of light at the glove, a parry louder than a catch). Not judged again.
- **Penalty spot, Caldera is a draw.** The brighter crowd won a vote; the banner behind the net ("competes with the keeper", 3 of 3) lost
  another. The banner is darker since 27920f5. Not judged again.
- Materials did not move. All three judges call the shirts glossy plastic and the edges of the grass stripes hard.

## Limits

- **It was not completely blind.** All three judges noticed that the same two looks return from pair to pair, and the boards say T33.
- **The judges are not those of comparison 1**: a smaller model, chosen to spend less. They are harsher (the same pictures of e097c0a went
  from 7.6 to 6.1), so the two reports can be compared by who wins, never by their scores.
- In "Goal celebration" judge 3 voted A, but describes the winner as the open-armed, smiling run, which is B, as the other two do. It was
  stored as given (2 / 1). Read by its words it would be 3 / 0, and the gap in the scores of that row wider.
- Stills only: nothing here speaks of motion, sound or feel. No external reference has been compared (K-001).
