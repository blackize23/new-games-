# Blind comparison: view from the penalty spot, three

Two images of a stylised night football game, `A.png` and `B.png` (side by side in `sheet.png`). You do not know where they come from and must
not guess. Judge only what is visible.

Score both images on each criterion from 0 to 10: 0-4 unacceptable, 5 basic prototype, 6 works with visible defects, 7 competent indie,
8 premium indie, 9 outstanding commercial, 10 genre reference.

- composition
- readability
- materials
- lighting
- character
- polish

Answer with this JSON and nothing else:

```json
{
  "winner": "A | B | tie",
  "confidence": 0.0,
  "scores": { "A": { "composition": 0, "readability": 0, "materials": 0, "lighting": 0, "character": 0, "polish": 0 }, "B": { "composition": 0, "readability": 0, "materials": 0, "lighting": 0, "character": 0, "polish": 0 } },
  "defects": { "A": ["concrete defect"], "B": ["concrete defect"] },
  "reason": "one or two sentences"
}
```
