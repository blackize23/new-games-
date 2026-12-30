# Known issues and limits
| ID | Area | Issue | State |
|---|---|---|---|
| K-001 | References | No Penalty Fever or contemporary reference images were supplied (only the logo) and the build environment cannot download them. Comparisons against them are **pending**. Drop images in `references/original/` and `references/visual/` | BLOCKED on input |
| K-002 | Performance | The build container has no GPU (SwiftShader). FPS on an M1/phones cannot be measured here; only CPU time, draw calls, triangles and memory are real | OPEN |
| K-004 | Audio | About 133 MB of decoded sound while in the menu (calculated from durations, not measured on a phone) | OPEN, agent 14 |
| K-005 | Performance | Per-frame allocation 5.8 / 11.7 / 13.5 KB (wait / kick / reaction) against a budget of 2 KB; JS 432 KB gzip against 420 | OPEN, agents 02, 11, 16 |
| K-006 | Balance | Every human figure comes from a modelled player, not from people | OPEN |
| K-007 | Input | Never played on a real phone, gamepad or iOS browser | OPEN |
| K-003 | Audio | Sound is verified by signal analysis (loudness, spectra), not by human ears | OPEN |
