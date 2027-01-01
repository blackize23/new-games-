# Roadmap
"Delivered" means it works, is tested and is in the game. "Approved" needs an independent score at its target: see `quality/status.json`.

| Phase | Content | Status |
|---|---|---|
| 1 | Architecture, agents, review tooling | done |
| 2 | Playable shooter/keeper prototype | delivered, balance round 5; gameplay 9.0 of 9.5 before it |
| 3 | Ball, goal, net physics; win conditions | delivered; net 8.6 of 9, ball physics never scored |
| 4 | Final characters and animation | delivered, round 3; 8.4 of 9 and 8.3 of 9.5 |
| 5 | Stadium, lighting, crowd | delivered, round 3; 8.7, 8.4 and 8.3 of 9 |
| 6 | Menus, HUD, cinematic presentation | delivered, round 3; interface 8.6 and menu 8.8 of 9.5, cameras 8.4 of 9 |
| 7 | Tournament and local versus | delivered; 8.5 of 9 before the last fixes |
| 8 | Audio, effects, pressure | delivered; effects 8.3 of 9.5, sound waits for ears (K-003) |
| 9 | Independent and blind visual comparisons | three visual reviews, two blind comparisons, two code reviews, two rounds of QA; comparison with references BLOCKED (K-001) |
| 10 | Optimisation, final tests, polish | tests and build pass; JS and allocation over budget (K-005); FPS and phones PENDING on real hardware (K-002, K-007) |

## What is left
1. On real hardware: FPS on an M1 and on phones, touch, gamepad, iOS. Nothing here can measure it.
2. By ear: the whole mix, and the song inside the menu.
3. With references in `references/`: the comparison against Penalty Fever and current arcade games.
4. New clips: keeper after the catch, start of the run-up (K-010).
5. Weight: 29 KB of JavaScript and the allocation per frame.
