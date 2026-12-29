# 11 METERS — Agent roster

The **main agent** directs, architects, integrates, resolves conflicts and owns the contracts. It does not approve art.
Definitions: `.claude/agents/11m-*.md`. Common rules: `docs/agents/COMMON_RULES.md`.

| # | Agent | Role | Owns | Reviewer |
|---|---|---|---|---|
| 01 | `11m-01-core-engine` | Core Engine | src/core/ (except contracts.ts); src/engine/ (except viewContracts.ts); src/main.ts; index.html; lab.html | 21 |
| 02 | `11m-02-character-artist` | Character Artist | tools/blender/build_character.py, char_*.py; public/models/footballer.glb; src/characters/ | 19 |
| 03 | `11m-03-animation-director` | Animation Director | tools/blender/build_clips.py, anim_*.py; public/models/clips.glb, clips.json; src/animations/ | 19 |
| 04 | `11m-04-stadium-artist` | Stadium Artist | src/stadium/ | 19 |
| 05 | `11m-05-crowd-system` | Crowd System | src/crowd/ | 19 |
| 06 | `11m-06-lighting-shaders` | Lighting and Shaders | src/lighting/; src/shaders/ | 19 |
| 07 | `11m-07-ball-physics` | Ball Physics | src/physics/; tests/unit/physics/ | 21 |
| 08 | `11m-08-shooting-gameplay` | Shooting Gameplay | src/gameplay/ (except keeper*); src/input/; tests/unit/gameplay/ | 17 |
| 09 | `11m-09-goalkeeper-gameplay` | Goalkeeper Gameplay | src/gameplay/keeper*.ts | 17 |
| 10 | `11m-10-artificial-intelligence` | Artificial Intelligence | src/ai/; tests/unit/ai/ | 17 |
| 11 | `11m-11-camera-director` | Camera Director | src/camera/ | 19 |
| 12 | `11m-12-ui-ux-director` | UI/UX Director | src/ui/ (except motion/) | 19 |
| 13 | `11m-13-motion-designer` | Motion Designer | src/ui/motion/; src/effects/ | 19 |
| 14 | `11m-14-sound-director` | Sound Director | tools/audio/; public/audio/; src/audio/ | 21 |
| 15 | `11m-15-tournament-designer` | Tournament Designer | src/tournaments/; tests/unit/tournaments/ | 21 |
| 16 | `11m-16-performance-engineer` | Performance Engineer | tests/performance/; tools/capture/performance.mjs | 21 |
| 17 | `11m-17-gameplay-qa` | Gameplay QA | tests/integration/; quality/reports/ | 21 |
| 18 | `11m-18-art-director` | Art Director | ART_DIRECTION.md; quality/reviews/art-*.md | 19 |
| 19 | `11m-19-visual-critic` | Independent Visual Critic | quality/reviews/critic-*.md | main |
| 20 | `11m-20-blind-judge` | Blind Comparison Judge | nothing in the repository | main |
| 21 | `11m-21-code-reviewer` | Senior Code Reviewer | quality/reviews/code-*.md | main |

## Working agreement
- At most 3–4 agents run at the same time. Two agents never own the same file.
- Handover happens through contracts (`contracts.ts`, `viewContracts.ts`, `clip-spec.md`, `rig_spec.py`).
- Rejected work returns to its owner with the critic's defects as the brief.
- Blind judges are always **new** agents with a clean context and only two images.
