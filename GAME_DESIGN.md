# 11 METERS — Game Design

> Easy to learn. Hard to master. Impossible to resist one more match.

Penalty shootouts and nothing else. Two roles, alternating every kick: **shooter** and **keeper**.
Five kicks each, early finish when decided, then sudden death. A match lasts 2–4 minutes and the
rematch is one tap away. A new player must understand the game in under 15 seconds.

## 1. Shooting — "TWO TOUCH"
One gesture, two interactions.

1. **PRESS** on the goal → the kicker starts the run. Where you press is the *first aim*: the body opens
   towards it and the keeper can read it.
2. **HOLD & DRAG** → change your mind. The meter ring fills with the run-up.
3. **RELEASE** → strike. Where you release is the *real aim*. When you release is power and precision.

| Release (meter) | Result |
|---|---|
| early (< 0.55) | *soft*: slow, precise, the rest of the run is rushed; the keeper gets time |
| 0.55 – sweet | *good*: normal pace, small dispersion |
| **sweet zone** 0.84–0.96 | *perfect*: full pace, almost no dispersion, lime flash |
| late (> 0.96, or run ends) | *overhit*: fastest, rises, big dispersion |

Emergent techniques (never a menu):
- **Colocado / Potente**: release early / late.
- **Raso / Elevado**: vertical aim.
- **Cambio de dirección**: first aim ≠ final aim. The bigger the switch, the more curve and the more dispersion;
  the ball bends from the first side towards the final one.
- **Amago (feint)**: tap second button / second finger / `Space` / gamepad `X` during the run: 0.42 s stutter. May make the
  keeper commit early; shrinks the sweet zone to 70 %. Once per kick.
- **Panenka**: drag down below the goal line onto the pitch and release: chip down the middle. Humiliating if it works,
  humiliating if it does not.

Aiming very close to the frame is allowed: risk lives in the player's hands. Default dispersion is small
enough that a perfect shot aimed inside the posts is always on target.

## 2. Goalkeeping — "READ & FLY"
Camera behind the net, looking at the kicker.
- **Move** pointer/stick: small shuffle and lean.
- **CLICK / TAP a point of the goal** → dive there: side, height and moment in one action.
- Reading: hips, chest and eyes show the *first aim*. The run speed shows power. After the strike a landing marker
  tightens around the real destination while it is in flight ("focus" slows time briefly in keeper mode).
- Save = the simulated gloves/body capsule meets the ball. Central contact and low speed: *catch*. Otherwise *parry*;
  edge contact: *fingertip* (may still hit the post or go in). Early dives can be punished; late dives do not arrive.

## 3. AI
- Shooter brain: habits per club (sides, height, panenka, feint, boldness), nerves under pressure, natural error through
  the same meter the human uses.
- Keeper brain: sees only `KeeperObservation`. Combines tell reading, club-specific bias, memory of the
  human's previous choices, and reaction to the ball after a human-like delay. Difficulty changes delay, tell noise,
  commit probability and reach usage, never information.
- Target human conversion rates: rookie ≈ 85 %, pro ≈ 75 %, legend ≈ 65 % for a competent player; human save rate 25–40 %.

## 4. THE PRESSURE SYSTEM
`pressure ∈ [0,1]` from stakes (round of the tournament), kick index, match point, sudden death and streaks. It drives crowd
intensity, protagonist close-ups, breathing, heartbeat, push-in camera, colder/darker grade and visible nerves
(sweat, breathing amplitude). **It never touches input latency, the reticle or dispersion of the human player.**

## 5. Modes
Quick match · Tournament (16 fictional clubs, last 16 → final, bracket, autosave, trophy) · Local versus
(shooter on pointer/touch, keeper on keyboard/gamepad, or the rotated touch pad on phones) · Training (free
shooting with targets; free keeping) · Customization of your captain (skin, hair, kit, boots, gloves, celebration).

## 6. Controls
| Action | Mouse / touch | Keyboard | Gamepad |
|---|---|---|---|
| Aim | move / drag | arrows / WASD | left stick |
| Run + strike | press … release | hold … release `Enter` | hold … release `A` |
| Feint | right click / 2nd finger | `Space` | `X` |
| Panenka | release below the goal | hold `Shift` on release | hold `LB` on release |
| Dive | click / tap goal | arrows + `Enter` | stick + `A` |
| Pause | button | `Esc` | `Start` |

## 7. Feel targets
Input → visible feedback ≤ 1 frame. Release → boot contact ≤ 0.45 s. Hit-stop 40–70 ms on strike, 90 ms on
woodwork and saves. Goal → next kick in ≤ 6 s, skippable at any time with a tap.
