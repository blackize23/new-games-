# Known issues and limits
| ID | Area | Issue | State |
|---|---|---|---|
| K-001 | References | No Penalty Fever or contemporary reference images were supplied (only the logo) and the build environment cannot download them. Comparisons against them are **pending**. Drop images in `references/original/` and `references/visual/` | BLOCKED on input |
| K-002 | Performance | The build container has no GPU (SwiftShader). FPS on an M1/phones cannot be measured here; only CPU time, draw calls, triangles and memory are real | OPEN |
| K-004 | Audio | Decoded sound measured in Chromium: 24.3 MB in the menu (was 121.7), 59.0 MB in a match on desktop (budget 60) and 53.5 on the phone profile. Never measured on a real phone; about 80 MB for four seconds at a change of scene | FIXED, phone pending |
| K-005 | Performance | Per-frame allocation 5.8 / 11.7 / 13.5 KB (wait / kick / reaction) against a budget of 2 KB, measured before the camera stopped allocating (now about 0.1–0.4 KB of it); JS 432 KB gzip against 420, 462 KB on 21280a6. Both to be measured again | OPEN, agents 02, 16 |
| K-006 | Balance | Every human figure comes from a modelled player, not from people | OPEN |
| K-007 | Input | Never played on a real phone, gamepad or iOS browser | OPEN |
| K-003 | Audio | Sound is verified by signal analysis (loudness, spectra). First human verdict, 2026-12-31: asked whether the silence before a deciding kick is moving or sounds broken, the user answered that it moves, so **that silence stays**. Nothing else has been judged by ear yet: voices, heart, loudness of the deciding goal, the eight endings, the menu song (`production/qa/listening-guide.md`) | OPEN, one point settled |
| K-008 | Performance | The first match blocks the main thread for up to 4.6 s on the software renderer. How much is building and how much is software drawing is not known | OPEN, agent 16 |
| K-009 | Audio | On a slow line the ball sounds used to arrive 13 s after the title. They are requested first now, with synthetic stand-ins until they arrive: at 50 KB/s the first strike is the recording, at 8 KB/s the stand-in, on time. Only the sound was slowed down; a real slow line shares it with the models | FIXED, real line pending |
