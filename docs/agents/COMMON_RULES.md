# 11 METERS — common rules for department agents

1. Read first: `ARCHITECTURE.md`, the sections of `GAME_DESIGN.md` / `ART_DIRECTION.md` that concern you, `src/core/contracts.ts`,
   `src/engine/viewContracts.ts`, `src/core/constants.ts`.
2. Edit only the files you own. Contracts belong to the main agent: if one blocks you, work around it and report the change you need.
3. Do not commit, push, stash, checkout or reset. The main agent integrates. Other agents edit other folders at the same time:
   ignore their temporary type errors.
4. No paid services, no downloaded art/audio/models, no real clubs, brands or players. Everything is original and generated here.
5. `physics`, `gameplay`, `ai` and `tournaments` never import three.js.
6. No `any`, no TODO stubs, no dead code. Doc comment on every exported symbol. No per-frame allocations in hot paths.
7. **Look at your work.** Anything visible is captured with Playwright (or rendered) and inspected as a PNG. Judge it as a hostile art
   director: at least three look → critique → fix rounds. Never claim something you have not seen.
8. Environment: Node 22; Playwright 1.63 with Chromium at its default path, launched with
   `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist` (software GL: prefer 960×540 and few frames; use your own
   dev-server port). Blender 5.3 as a module: `/opt/bpyenv/bin/python script.py` (numpy, scipy, PIL available). ffmpeg present.
   Stop only processes you started.
9. Finish with a report of at most 25 lines: files, public API, how it was verified, evidence paths, honest self-criticism, contract
   changes needed. Nobody approves their own work; an independent reviewer does.
