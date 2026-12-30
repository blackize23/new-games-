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

**The shot goes where the reticle is.** The camera closes in during the run, so the target belongs to the goal and not to the
glass: a pointer that does not move does not move it, and one that moves, moves it by what it moved. The same holds for the
panenka (what the reticle announces is what happens) and for the pointer of the goalkeeper.

**A tap is not a kick.** The second tap of a skip (within 0.3 s) starts nothing; if it turns out to be a hold, the run starts when
the 0.3 s are over. Every other press acts at once. A release before the first foot lands (0.2 s) takes the run back and the kick is
still to be taken; a dive of the other player in that instant waits for the footfall, so a tap never empties the goal.

**A pause never shoots.** If the hand is lost during the run (pause, focus, hidden page, lost picture, a finger or a gamepad taken by
the system) the kick stands still, for both players, until the shooter holds again for 0.2 s with any device of his: same stride,
same meter, same target. The screen says it. All these times live in `TUNING.input`.

| Release (meter) | Result |
|---|---|
| early (< 0.55) | *soft*: slow, precise, the rest of the run is rushed; the keeper gets time |
| 0.55 – sweet | *good*: normal pace, small dispersion |
| **sweet zone** 0.84–0.96 | *perfect*: full pace, almost no dispersion, lime flash |
| late (> 0.96, or run ends) | *overhit*: barely faster, rises 1–3 m, big dispersion: half of them miss |

The ring always shows the real sweet zone of this kicker at this moment: accuracy opens it, pressure narrows it (§4), a feint
leaves 70 %. **A release inside the ring on screen, aimed ≥ 0.25 m inside the frame, is always on target.**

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
  tightens around the real destination while it is in flight. "Focus" slows time from the plant foot to mid-flight in keeper
  mode (× 0.50 rookie, × 0.56 pro, × 0.62 legend).
- Save = the simulated gloves/body capsule meets the ball. Central contact and low speed: *catch*. Otherwise *parry*;
  edge contact: *fingertip* (may still hit the post or go in). Early dives can be punished; late dives do not arrive.

## 3. AI
- Shooter brain: habits per club (sides, height, panenka, feint, boldness), nerves under pressure, natural error through
  the same meter the human uses.
- Keeper brain: sees only `KeeperObservation`. Combines tell reading, club-specific bias, memory of the
  human's previous choices, and reaction to the ball after a human-like delay. Difficulty changes delay, tell noise,
  commit probability and reach usage, never information.
- A repeated corner is remembered (pro, legend): the keeper dives there and **waits a step towards it**, so the player can
  see that they have been read, and use it. A repeated height is remembered too and leaves the other shelf open.
- The corner percentages of the scouting report are what the rival does (a chip counts as centre). A rival only leaves them to
  punish a keeper who dives before the strike.
- Target human conversion rates: rookie ≈ 85 %, pro ≈ 75 %, legend ≈ 65 % for a competent player; human save rate 25–40 %.

### Balance tables
Measured with seeded simulations of the real `KickSim`, 2 000 kicks per cell (±2 points), average squads (72), modelled competent
player (`tests/unit/ai/humanModels.ts`), pressure 0.35 unless noted. Knobs: `TUNING.skill`, `TUNING.nerves`, `src/ai/difficulty.ts`.

| Goals, % | Rookie | Pro | Legend |
|---|---|---|---|
| Human shoots, AI keeps (target 85 / 75 / 65) | 82.8 | 74.6 | 64.6 |
| AI shoots, human keeps: goals / saves / off target | 54 / 34 / 12 | 56 / 33 / 12 | 63 / 31 / 6 |

**What an attribute is worth** — change of the goal rate in points from 45 to 95, everything else equal:

| Attribute | What it does | Human, rookie / pro / legend | AI, rookie / pro / legend |
|---|---|---|---|
| Power | faster ball; bursts through a hand that is not behind it; the keeper must leave earlier | +4 / +7 / +8 | −1 / +3 / +9 |
| Accuracy | wider sweet zone, less dispersion | +9 / +7 / +6 | +3 / +4 / +6 |
| Curve (kicks that change side) | keeps pace and precision in the turn, hips betray it later, more bend | +4 / +9 / +8 | 0 / +1 / +7 (all kicks) |
| Composure (pressure 0.8) | keeps the ring wide (and a rival's hand still), hides the intention | +7 / +5 / +6 | +6 / +9 / +11 |
| Keeper reflexes | hand speed, catches, late corrections, AI reaction | −7 / −6 / −5 | −6 / −5 / −5 |
| Keeper reach | arm, side leap, last stretch, gloves | −9 / −10 / −9 | −4 / −4 / −6 |
| Keeper reading | tighter landing marker (human); fewer reading errors and hunches (AI) | −4 / −5 / −5 | −4 / −7 / −9 |
| Keeper composure (pressure 0.8) | marker and nerves; AI buys fewer feints | −2 / −3 / −3 | −2 / −2 / −2 |

**What to shoot on legend** — goals, % (release spread 38 ms). Bold: best choice against that keeper.

| Shot | Unknown | Knows your side | Knows you turn | Knows you chip | Knows you go high | Weak reach (reads 95) | Slow hands | Nervous (P 0.8) |
|---|---|---|---|---|---|---|---|---|
| Perfect, mid height | 67 | 60 | 73 | 79 | 56 | 67 | 69 | 70 |
| Perfect, low | 64 | 49 | 69 | 78 | **85** | 63 | 63 | 66 |
| Perfect, high | **75** | **73** | 75 | 79 | 49 | **75** | **76** | 76 |
| Good timing (placed), mid / low | 54 / 65 | 40 / 41 | 62 / 70 | 57 / 76 | 44 / **85** | 59 / 67 | 68 / 68 | 60 / 67 |
| Change of side | 71 | 69 | 61 | **90** | 73 | 69 | 72 | 73 |
| Feint, then away from the keeper | 71 | 62 | **75** | 80 | 65 | 70 | 72 | **77** |
| Panenka | 58 | **73** | 72 | 21 | 73 | 55 | 57 | 59 |
| Deliberate overhit | 46 | 42 | 47 | 48 | 43 | 47 | 47 | 46 |

Reading it: perfect timing > good timing > overhit. The top corner pays only with clean timing (good timing up there: 54 %).
A low placed ball is the safe answer to unsure timing and the best one to a keeper who flies high; a chip, to one who has
chosen your side; a change of side, to one who waits; a feint, to a nervous one. Whatever is repeated is learnt: on legend the
same corner falls from 66 to 58 % (500 matches of 12 kicks) and a chip from 57 to 6 % after six kicks, while a varied player stays at 62–66 %.

**Human in goal** — saves, %, with 250 / 320 ms from eye to tap (mouse / touch):

| Policy | Rookie | Pro | Legend |
|---|---|---|---|
| Reads the hips, waits for the marker when unsure | 32 / 32 | 30 / 29 | 27 / 26 |
| Only waits for the marker | 32 / 30 | 30 / 26 | 26 / 23 |
| Guesses a side at the strike | 11 | 13 | 15 |
| Dives anywhere, any time | 4 | 3 | 3 |

**Time to react to the body**, real milliseconds from the moment the hips show the side until the last dive that still saves:

| | Rookie | Pro | Legend |
|---|---|---|---|
| Kicker who keeps the side, median | 1 700 | 1 630 | 1 530 |
| Kicker who changes side, median (worst 10 %), 139–165 kicks each | 970 (720) | 735 (580) | 590 (430) |

## 4. THE PRESSURE SYSTEM
`pressure ∈ [0,1]` from stakes (round of the tournament), kick index, match point, sudden death and streaks. It drives crowd
intensity, protagonist close-ups, breathing, heartbeat, push-in camera, colder/darker grade and visible nerves
(sweat, breathing amplitude).

In the kick it narrows the sweet zone of the ring, for a human and for a rival, scaled by the composure of the player and **on screen
before it matters**. That is all it does to a human: **the reticle is always where the finger is**, with no sway, no added latency and
no hidden dispersion. Emotion rises, the controls stay exact. Training is calm.

| Average accuracy (72) | Composure | P 0 | P 0.35 | P 0.7 | P 1 |
|---|---|---|---|---|---|
| Sweet zone, ms | 45 | 115 | 95 | 75 | 67 (floor) |
| | 72 | 115 | 104 | 94 | 84 |
| | 95 | 115 | 112 | 109 | 107 |
| Sway of a rival's hand, cm (max) | 45 / 72 / 95 | 0 | 0 | 11 / 6 / 2 | 18 / 10 / 3 |
| Perfect releases of a competent player, % | 45 / 72 / 95 | 81 / 81 / 81 | 68 / 77 / 77 | 58 / 68 / 77 | 52 / 64 / 77 |
| Goals of a human on pro, % (1 500 kicks) | 45 / 72 / 95 | 75 / 75 / 75 | 74 / 75 / 75 | 71 / 75 / 75 | 70 / 73 / 75 |

Rivals also aim and time worse (off target on pro, composure 72: 7 % at P 0, 17 % at P 1), and nervous keepers read worse, move
later and buy more feints. A human keeper's landing marker starts up to 75 % wider.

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
