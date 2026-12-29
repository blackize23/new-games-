# Quality loops

Persistent register: `quality/status.json` (print it with `npm run quality`).
Evidence: `quality/captures/<iteration>/`, reviews: `quality/reviews/`, reports: `quality/reports/`.

## The ten steps (every department, every iteration)
1. **ANALYZE** state, last defects and references → write one hypothesis per change.
2. **IMPLEMENT** it.
3. **EXECUTE** the game (`npm run dev`).
4. **CAPTURE** real frames (`npm run capture -- --set <name> --out quality/captures/<iteration>`).
5. **INSPECT** — an independent agent (19, 17 or 21) reviews.
6. **COMPARE** with the previous iteration and references (`npm run compare`).
7. **CRITIQUE** — concrete defects, ordered by impact.
8. **IMPROVE**.
9. **TEST** — typecheck, lint, unit, e2e and performance.
10. **APPROVE OR REPEAT** — only the reviewer changes the state to `APPROVED`, and only when score ≥ target.

States: `NOT_STARTED → IN_PROGRESS → VISUAL_REVIEW → APPROVED | REJECTED → IMPROVING → VISUAL_REVIEW …`, or `BLOCKED` with a cause.
Working is not a reason to approve. After three iterations without a visible gain, change the technique, not the parameters.
Best versions are recoverable: every approved or best-so-far iteration is a commit; captures keep its short hash.

## Rubric
0–4 unacceptable · 5 basic prototype · 6 works, visible defects · 7 competent indie · 8 premium indie · 9 outstanding commercial ·
9.5 exceptional · 10 genre reference. Every score needs evidence, captures, defects, justification, pending work and a comparison
with the previous iteration. Scores are internal targets, not an objective certification.

## Blind A/B protocol
`npm run compare -- --a <image> --b <image> --topic <name>` creates `quality/comparisons/<id>/` with `A.png`, `B.png` (random order,
same size, metadata stripped), `sheet.png` and `rubric.md`. The mapping goes to `quality/sealed/<id>.json`, which judges are never
told about.
1. Launch **three new** blind-judge agents with only the image paths and the rubric text.
2. Save each verdict with `npm run compare -- --verdict <id> --judge n --file verdict.json` **before** revealing.
3. `npm run compare -- --reveal <id>` refuses to run with fewer than three verdicts, then writes `result.json`.

If the images carry a logo, HUD or anything recognisable, the record is flagged `fullyBlind: false`.
Without references the comparison is recorded as `PENDING`, never invented.

## Loops to run in Claude Code
```
/loop Run one quality iteration on the lowest-scoring department in quality/status.json following QUALITY_LOOPS.md
/loop 30m Run typecheck, lint, unit, e2e and performance tests; fix regressions; update PROGRESS.md
/loop Run the blind comparison protocol for the last visual milestone and record the result
```
