# The ceremony of the champions

Plays once, when a person wins the final of the cup: by the deciding goal, by a save or because the rival misses. Never in a quick match, an earlier tie,
training or a defeat (`tests/unit/gameplay/flow.test.ts`, `tests/integration/ui-moments.spec.ts`). The state before it is the local tag `before-champion-ceremony`.

## What the song does
"Champion victory", 57.3 s, given by the user. 130 BPM (beat 0.4616 s). Measured on the master: loudness in short windows, onsets, low end.

| Second | In the music | In the picture |
|---|---|---|
| 0–2.0 | A swell from nothing | The deciding kick again, slowly |
| **2.0** | First hit | Ball in the net, glove on the ball, or ball past the post; the stand explodes |
| 2.5–7.24 | Held chords | He runs, slides and turns to his end |
| **7.24** | Second hit | His roar, close |
| 9.53 | | The team comes running |
| 11.43 / 13.18 | Drums push / lead melody | Embrace / they jump together, paper in the colours of the club |
| 16.88 | Answer of the lead, sharpest attack so far | Flags and camera flashes in the stand |
| 18.77 | | The captain walks to the cup, they wait around it |
| 20.59 | Drum fill, +3 dB | His hands on the cup |
| 22.0 | The bass drops out, −4 dB | Every lamp goes out but one |
| **22.46** | **The drop: biggest step of the recording, +4 dB** | **The cup is at its highest. Light, fire, paper** |
| 23.5–33.5 | Groove | Crane round the team; their backs, and on the beat their faces under the fire |
| 33.5 | | They kiss it and pass it round |
| **37.23** | Lead over the groove: everything plays | CAMPEONES |
| 40.9 | | Crest and name of the club |
| 44.62 | Last phrase | The cup on its plinth, the way to it and the figures of the cup |
| 48.77 | Rest | The results can be touched; nothing moves behind them but the team |
| 52.0 | Loudest bar | Last jump and last burst |
| 57.3 | End | The team goes on for as long as anybody looks; the menu music comes in softly on leaving |

All of it is in `src/ceremony/score.ts`. The song is the clock: a slow frame or a paused tab cannot separate picture and music.
Heard against seen in a browser: mean −0.9 ms, 95 % under 6 ms, worst 21 ms (`node tools/audio/champion.mjs`).

Two presses skip it: the first one offers, the second one goes to the results. The music stays.

## What it costs
| | |
|---|---|
| Draw calls / triangles, high | 128–133 / about 1.0 M |
| Men | 4 on low, 5 on medium, 6 from high on; posing six takes 0.11 ms of CPU |
| Download | song 1.84 MB (MP3 256 kbit/s), requested before the final begins; 25 clips, +170 KB |
| Decoded sound | 79 MB at a match point (phone 68), over the target of 60; 65 / 54 in the ceremony |

**60 FPS is the target and has not been measured**: this machine has no GPU (K-002).

## What the independent reviewer said
He saw pictures only, no code and no history, and was told what the user had asked for. Three looks on 2027-01-01.

| | First | Second |
|---|---|---|
| Direction and rhythm | 6.3 | 7.5 |
| Animation and bodies | 4.8 | 6.5 |
| Cup and effects | 6.7 | 7.3 |
| Light | 6.3 | 7.4 |
| Interface and results | 5.3 | 7.4 |
| Phones | 6.2 | 7.5 |

- First: **changes requested**, eight musts. The head of the captain went through the cup, the lift took 0.1 s in the dark, the beam fell beside him, the results in
  landscape had no cup, the prize covered a button, the embrace was a knot, the hero looked angry, the results held upright lost the team.
- Second: **changes requested**, one must. The fingers of a team-mate came through the cup at 36 s.
- Third, only that close-up and the grip with three other captains: **approved**. No new scores were given.

Still open, his words "polish": hard tan patches of edge light on black shirts, a man half hidden behind the cup at 36 s, backs at 24.3–25.5, the cup over one face in
the results, the embrace nearly still at 12.0–13.1. Ours: planted feet drift up to 14 cm for one runner at 11.3 and 1–6 cm elsewhere in the picture. Nobody has judged
the ceremony moving at full speed on a real device, and the reviewer could not hear the song.

## How to look at it
`node tools/capture/ceremony.mjs --out DIR --cup 1 --at 7.4,22.46 [--end goal|save|miss] [--tier …] [--size WxH] [--club ID]`, or `--every 0.1 --from A --to B`.
