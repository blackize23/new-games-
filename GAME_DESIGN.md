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
the 0.3 s are over, and so does a press in the walk-up that is still held then. Every other press acts at once. A release before the
first foot lands (0.2 s) takes the run back and the kick is still to be taken. **What was taken back is gone**: a press while he walks
back waits for the mark, and starts a new run from zero only if it is still held. Taps never add up to a shot. A dive of the other player in that instant waits for the footfall, so a tap never empties the goal.

**A pause never shoots.** If the hand is lost during the run (pause, focus, hidden page, lost picture, a finger or a gamepad taken by
the system) the kick stands still, for both players, until the shooter holds again for 0.2 s with any device of his: same stride,
same meter, same target. The screen says it. A picture that turns or changes size under the finger moves nothing. All these times live in `TUNING.input`.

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
- Reading: the body turns towards the *first aim*, chest first and hips behind it, more in the last strides, and some rivals lie with it. The run speed shows power. After the strike a
  landing marker closes around the real destination while the ball flies: its centre is 0.42 to 0.28 m off all along, so going at once always pays more than waiting for a truer marker. "Focus" slows time from the plant foot to mid-flight in keeper
  mode (× 0.50 rookie, × 0.56 pro, × 0.62 legend).
- **Reading is what saves**, not longer arms. The crouch waits up to 0.2 s for a ball that is still far, so a dive at the strike is not
  lost for being keen. At take-off the chosen spot meets the ball: within 0.2 m (errors of height count 0.4) the body goes for it, from
  0.4 m on he flies where he said, at once, and his hands hardly correct. Data: `TUNING.assist.patience` and `.read`.
- The rival waits for the whistle: at least 2.5 s before the first kick against a person in a match, 3.5 s in the first match of his life.
- Save = the simulated gloves/body capsule meets the ball. Central contact and low speed: *catch*. Otherwise *parry*;
  edge contact: *fingertip* (may still hit the post or go in). Early dives can be punished; late dives do not arrive.
- **Training names the cause** after each kick in goal, in one line: never dived, wrong side, too late, too early, wrong height, wrong spot,
  luck, perfect, or well read and unstoppable (`src/gameplay/lesson.ts`).

## 3. AI
- Shooter brain: habits per club (sides, height, panenka, feint, boldness), nerves under pressure, natural error through
  the same meter the human uses.
- Keeper brain: sees only `KeeperObservation`. Combines tell reading, club-specific bias, memory of the
  human's previous choices, and reaction to the ball after a human-like delay. Difficulty changes delay, tell noise,
  commit probability and reach usage, never information.
- Every kicker has a habit before the run, always the same, so it can be learnt (`src/ai/temper.ts`): *quick* (0.9–1.5 s after the
  whistle, lies little), *patient* (1.7–2.6 s) and *starer* (2.7–3.6 s, lies most). Bold clubs are quick, clubs that feint stare. A tense
  kick takes up to 40 % longer. A lie always ends in time for the shot that it hides.
- A repeated corner is remembered (pro, legend): the keeper dives there and **waits a step towards it**, so the player can
  see that they have been read, and use it. A repeated height is remembered too and leaves the other shelf open.
- The corner percentages of the scouting report are what the rival does (a chip counts as centre). A rival only leaves them to
  punish a keeper who dives before the strike.
- Rivals remember the kicks against them. Those of a local versus teach nobody.
- Target conversion with a clean technique: skilled player ≤ 92 % rookie, 75–85 % pro, 62–75 % legend; a competent one ≈ 78 / 72 / 65 %.
- Target saves in goal: guessing 10–15 %, average 22–28 %, skilled 38–45 / 34–40 / 30–36 %; right spot at the right time ≥ 92 %, except
  the perfect top corner, which stays a goal most of the time.

### Balance tables
Measured with seeded simulations of the real `KickSim`, 2 000 kicks per cell (±2 points), average squads (72), modelled competent
player (`tests/unit/ai/humanModels.ts`), pressure 0.35 unless noted. Knobs: `TUNING.skill`, `TUNING.nerves`, `src/ai/difficulty.ts`.

| Goals, % | Rookie | Pro | Legend |
|---|---|---|---|
| Human shoots, AI keeps (target 78 / 72 / 65) | 78.5 | 71.9 | 64.7 |
| AI shoots, human keeps: goals / saves / off target | 53 / 35 / 11 | 54 / 35 / 11 | 63 / 32 / 6 |

**Skilled and average people** (QA models, 1 000 kicks per cell). Skilled / average: read error 0.45 / 0.9 m, click error 0.15 / 0.3 s.

| | Rookie | Pro | Legend |
|---|---|---|---|
| In goal, saves %: skilled, reads the body / the marker (what 1280x720 shows) | 39 / 41 | 42 / 37 | 40 / 30 |
| average, body / marker | 31 / 33 | 31 / 26 | 28 / 18 |
| newcomer, body / marker | 26 / 25 | 22 / 16 | 20 / 9 |
| accurate tap 0.2 / 0.4 / 0.6 s after the marker | 44 41 29 | 41 33 19 | 40 25 11 |
| guesses a side | 12 | 14 | 15 |
| right spot, right time (saves of shots on target) | 97 | 98 | 98 |
| the same, 0.3 / 0.5 / 0.75 / 1 m off | 87 73 52 23 | 86 73 53 24 | 87 72 53 24 |
| Perfect top corner against the skilled one, saves % | 29 | 38 | 32 |
| Skilled shooter, goals %: perfect low | 79 | 74 | 63 |
| perfect mid height | 88 | 79 | 66 |
| perfect high | 88 | 80 | 74 |
| change of side | 90 | 80 | 67 |
| feint, then away from the keeper | 90 | 82 | 71 |
| panenka | 73 | 51 | 52 |
| late | 36 | 36 | 36 |
| the same mid-height shot twelve times | 87 | 69 | 51 |

**What an attribute is worth** — change of the goal rate in points from 45 to 95, everything else equal:

| Attribute | What it does | Human, rookie / pro / legend | AI, rookie / pro / legend |
|---|---|---|---|
| Power | faster ball; bursts through a hand that is not behind it; the keeper must leave earlier | +3 / +7 / +9 | −1 / +5 / +12 |
| Accuracy | wider sweet zone, less dispersion | +8 / +6 / +5 | +3 / +5 / +7 |
| Curve (all kicks) | keeps pace and precision in the turn, hips betray it later, more bend | +3 / +1 / +1 | +1 / +5 / +11 |
| Composure (pressure 0.35) | keeps the ring wide (and a rival's hand still), hides the intention | +2 / +2 / +1 | +4 / +4 / +4 |
| Keeper reflexes | hand speed, catches, late corrections, AI reaction | −4 / −3 / −2 | −6 / −5 / −5 |
| Keeper reach | arm, side leap, last stretch, gloves | −6 / −5 / −5 | −6 / −5 / −7 |
| Keeper reading | tighter landing marker (human); fewer reading errors and hunches (AI) | −10 / −9 / −7 | −8 / −10 / −13 |
| Keeper composure (pressure 0.35) | marker and nerves; AI buys fewer feints | −3 / −3 / −2 | −1 / −1 / −1 |

**What to shoot on legend** — goals, % (release spread 38 ms). Bold: best choice against that keeper.

| Shot | Unknown | Knows your side | Knows you turn | Knows you chip | Knows you go high | Weak reach (reads 95) | Slow hands | Nervous (P 0.8) |
|---|---|---|---|---|---|---|---|---|
| Perfect, mid height | 64 | 54 | 70 | 79 | 51 | 59 | 64 | 68 |
| Perfect, low | 60 | 42 | 66 | 77 | **84** | 56 | 59 | 63 |
| Perfect, high | **76** | 73 | **76** | 84 | 46 | **74** | **75** | **78** |
| Good timing (placed), mid / low | 51 / 62 | 34 / 38 | 59 / 67 | 57 / 76 | 41 / 82 | 52 / 62 | 63 / 64 | 58 / 64 |
| Change of side | 70 | 66 | 57 | **93** | 70 | 65 | 69 | 72 |
| Feint, then away from the keeper | 68 | 60 | 73 | 81 | 65 | 65 | 67 | 77 |
| Panenka | 62 | **77** | **76** | 23 | 77 | 57 | 60 | 62 |
| Deliberate overhit | 41 | 38 | 42 | 41 | 37 | 42 | 42 | 42 |

Reading it: perfect timing > good timing > overhit. The top corner pays only with clean timing (good timing up there: 52 %).
A low placed ball is the safe answer to unsure timing and the best one to a keeper who flies high; a chip, to one who has
chosen your side; a change of side, to one who waits; a feint, to a nervous one. Whatever is repeated is learnt: on legend the
same corner falls from 62 to 53 % (250 matches of 12 kicks) and a chip from 57 to 6 % after six kicks, while a varied player stays at 60–64 %.

**Human in goal** — saves, %, with 250 / 320 ms from eye to tap (mouse / touch):

| Policy | Rookie | Pro | Legend |
|---|---|---|---|
| Reads the hips, waits for the marker when unsure | 36 / 33 | 32 / 30 | 30 / 27 |
| Only waits for the marker | 35 / 33 | 30 / 28 | 25 / 21 |
| Guesses a side at the strike | 12 | 15 | 18 |
| Dives anywhere, any time | 4 | 4 | 4 |

**Time to react to the body**, real milliseconds from the moment the hips show the side until the last dive that still saves:

| | Rookie | Pro | Legend |
|---|---|---|---|
| Kicker who keeps the side, median | 1 790 | 1 680 | 1 570 |
| Kicker who changes side, median (worst 10 %), 198–478 kicks each | 910 (680) | 750 (480) | 550 (380) |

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
| Goals of a human on pro, % (1 500 kicks) | 45 / 72 / 95 | 71 / 71 / 71 | 70 / 70 / 71 | 68 / 70 / 72 | 67 / 70 / 73 |

Rivals also aim and time worse (off target on pro, composure 72: 7 % at P 0, 17 % at P 1), and nervous keepers read worse, move
later and buy more feints. A human keeper's landing marker starts up to 75 % wider.

## 5. Modes
Quick match · Tournament (16 fictional clubs, last 16 → final, bracket, autosave, trophy) · Local versus
(shooter on pointer/touch, keeper on keyboard/gamepad, or the rotated touch pad on phones) · Training (free
shooting with targets; free keeping) · Customization of your captain (skin, hair, kit, boots, gloves, celebration).

**Winning the cup is the one unique reward.** The final won by a person goes on into a ceremony written on its own song: the deciding moment
again, the run, the embrace, the lift on the drop, CAMPEONES, the club, and the way to the cup with its figures (`src/ceremony/score.ts`,
`quality/reports/ceremony.md`). It never plays anywhere else, and two presses skip it.

**A cup tie cannot be repeated.** It is saved from its start and after every kick: leaving it, reloading or closing the page goes on at
the same score and the same kick, statistics included, and the bracket offers to resume it. What has not been played gets another seed
(match, times resumed, kick), so the rival never repeats himself. A kick that has begun counts: leaving through the menu, reloading or closing
the page plays it to its end as it stands (a rival who is running, or a person after his first step). The pause says so before it offers the door.
Two tabs share one save: the one that is behind never writes over the one that played on.

**Harbor Yard has water behind the goal.** A ball over the bar flies over the dock and sinks in the basin; the quay beside it is solid.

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
