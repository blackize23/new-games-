# Known issues and limits
| ID | Area | Issue | State |
|---|---|---|---|
| K-001 | References | No Penalty Fever or contemporary reference images were supplied (only the logo) and the build environment cannot download them. Comparisons against them are **pending**. Drop images in `references/original/` and `references/visual/` | BLOCKED on input |
| K-002 | Performance | The build container has no GPU (SwiftShader). FPS on an M1/phones cannot be measured here; only CPU time, draw calls, triangles and memory are real | OPEN |
| K-003 | Audio | Sound is verified by signal analysis (loudness, spectra), not by human ears | OPEN |
