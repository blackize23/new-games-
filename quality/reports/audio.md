# Audio report — agent 14

**Heard by a person so far: one point.** On 2026-12-31 the user judged the silence before a deciding kick: it moves, it stays. **Nobody has listened to the rest.** The department has no ears here: every statement below is a measurement or something seen in a
spectrogram. Realism of the voices, taste of the music and the final balance need a person with headphones, a phone and a laptop
(K-003 stays open). Pending review: agent 21.

## Where the music comes from
**The music of a quick victory, "Quick victory", is not synthesised by our tools either.** The user gave it to us and made it with Suno (id
114d6801-9ef9-434d-a44b-809cc6e2a11a). Its master stays as it came in `assets/audio/masters/quick_victory.wav`; the web plays a 256 kbit/s MP3 of it
(0.99 MB) whose last 0.3 s fade, because the recording is cut off while it still sounds. Measured in Chromium with `tools/audio/victory.mjs`:
it enters 9–20 ms after the match is decided, plays once, goes on through replay, ceremony and results, and is silent about 1.0 s after the
results are left (1.35 s after the press on Rematch, whose curtain closes first). It does not play after a defeat, in a cup or in training (also
not in two-player matches). Loudness at the output with default sliders, seconds 4–8 after the win: song alone −18 dB, stands alone −17 to −20 dB.

**The song of the champions, "Champion victory", is not synthesised by our tools either.** The user gave it to us and made it with Suno (id
9d56fede-fbfe-4174-967e-fc379312499c). Its master stays as it came in `assets/audio/masters/champion_victory.wav` (57.32 s); the web plays a 256 kbit/s
MP3 of it (1.84 MB, last 0.3 s faded because the recording is cut). See "The ceremony of the champions" below.

**The song of the menu, "Una más — 11 METERS", is not synthesised by our tools.** The user gave it to us and made it with Suno (id
39e913b3-1875-4621-836e-09124eda9d74, written in the tag of the file). The original WAV (48 kHz, 16 bit, 89.56 s, 17 MB) is not in the repository: the
user keeps it. The repository has the eight MP3 parts that the game plays; title and origin are also in `src/audio/manifest.json` and in `SONGS` of
`tools/audio/build.py`. With the original at hand, `build.py song PATH.wav` cuts it again; without it every other command works and leaves the
parts as they are. Everything else that sounds is made by `tools/audio`. The song that the menu had before is no longer delivered; its recipe
stays (`build.py render music_first_menu`).

## What was measured
- Files after MP3 encoding and decoding (`tools/audio/build.py pack` → `audio-figures.json`), 126 sounds, 5.06 MB in 27 files.
- The running engine: `tools/lab/audio-capture.mjs` plays a real `MatchFlow` (AI against AI) through the real engine in Chromium and
  renders its output offline, sample by sample (rounds 1 and 2: in real time); `tools/audio/analyse.py TAKE.wav` prints the table.

| Target | Result |
|---|---|
| Music −16 LUFS, stands −22 LUFS | −15.9 for the song of the menu, −16.0 for the two music loops of the results; −22.0 for the stands, −20.0 for the victory loop |
| True peak ≤ −1 dBTP in the files | highest −1.3 |
| True peak ≤ −1 dBTP out of the engine | −2.3 with the factory volumes (deciding goal, round 3) · −1.7 with every slider at the top |
| Strike within 5 ms of the file start | 0.17 ms at worst; the engine trims decoder padding to the first real sample |
| Seamless loops | jump at the seam is at most 0.92 of the ordinary 99.9th-percentile step between samples |
| Pressure changes the mix | see the ladder of round 3 |

## Pictures (`quality/captures/audio/`)
`ball.png` strikes, net, metal, gloves · `stands.png` one-shots · `stand-loops.png` · `music-menu.png` · `music.png` ·
`mix.png` recordings of the engine: calm kick, match point, full mix.

## Round 2 (`quality/captures/audio/iter2/`)

### Memory: decoded audio alive after a forced garbage collection, in the real game (`tools/audio/memory.mjs`)
| Scene | before, computer | after, computer | before, phone | after, phone | target |
|---|---|---|---|---|---|
| menu | 121.7 MB | 24.3 | 121.7 | 17.6 | 25 |
| match | 99.8 | 56.5 | 99.8 | 51.6 | 60 |
| results | 124.3 | 31.0 | 124.3 | 24.3 | – |
| menu again | 121.7 | 24.3 | 121.7 | 17.6 | 25 |

Contexts ran at 44.1 kHz; at 48 kHz the old engine weighed 9 % more. For about four seconds after a change of scene the old set and the
new one coexist (menu and match together: up to 80 MB on a computer). Download 4.43 MB in 19 files (was 5.09).
First whistle heard at 50 and at 10 KB/s when the match starts the moment the menu appears; at 50 KB/s the ball itself needs about 13 s from the title, so
a player who shoots before that shoots in silence.

### The four moments, LUFS (`moments-loudness.png`, `goals-before-after.png`, `deciding-before-after.png`)
| | ball in the air | first second | 1–2 s | 2–4 s |
|---|---|---|---|---|
| home goal, before → after | −24.1 → −25.5 | −12.6 → −12.2 | −13.5 → −12.3 | −17.3 → −16.7 |
| rival goal | −28.5 → −28.6 | −15.8 → −18.8 | −19.6 → −28.9 | −20.8 → −27.0 |
| deciding kick, won | −25.2 → −25.5 | −12.0 → −11.2 | −12.1 → −9.9 | −16.4 → −10.9 |
| deciding kick, lost | −30.9 → −34.6 | −13.5 → −17.8 | −17.7 → −27.3 | −20.4 → −27.7 |

### Sound against picture (`tests/unit/audio/sync.test.ts`)
Footsteps: 8 ms, then 0, against the `step` marks of the clip; strike 0 ms against `contact`; high and middle dives 0 ms against `land`. Low dives were
42 ms and leg saves 83 ms early: the thump now waits 40 and 80 ms. From the event to the first sample at the output of the engine: 6 to 11 ms.

### Murmur (`murmur.png`)
Syllable modulation 0.063 → 0.092 (steady noise 0.02, home song 0.115), with visible voice harmonics; the image is narrower (correlation 0.28 → 0.66).

## The song of the menu (`iter3/menu.mp3`, `iter3/menu-vuelta.mp3`, `iter3/menu-song.png`)
| | |
|---|---|
| Tempo and key | 133.8 BPM on average (bars of 1.798 s at the start, 1.789 s at the end), C minor (correlation 0.91, the next key 0.60), A = 440 Hz |
| Form | 48 bars, 8 + 16 + 16 + 8 between the drops at 14.39, 43.12, 71.79 s; a last hit at 86.10 s that rings for two bars |
| Loudness | original −14.7 LUFS; delivered at −15.9, as the song before it (−1.24 dB). Out of the engine with the factory volumes −20.3, as before |
| True peak | −4.5 dBTP in the files, −8.9 out of the engine |
| Codec | MP3, 128 kbit/s constant, 44.1 kHz, 1.51 MB in eight parts. Of the settings tried up to 1.5 MB it had the least noise over a simple masking model (mean −7.6 dB; 124 ABR −6.9; 192 kbit/s would give −12.3 and weigh 2 MB). Clean, not proven transparent |

Done to the recording: volume, and a fade of its last 0.3 s, because the file is cut while the last chord still sounds at −27 dB. Nothing else.

**The way back.** The ending is a real one, so it is left to end: the hit rings its two bars and the first bar returns on the next beat, at 89.67 s. Before it
there is about 0.1 s of silence. Level in steps of 0.25 s: −25, −25, −26, −28, −33, −51, then −26, −27 with the first bar. No click: the largest step between two
samples within 0.3 s of the return is 0.021, against 0.091 at the 99.9th percentile of the take.

**The parts.** Eight of about 11.2 s, 20 ms of cross-fade between the same music. Compared with the original, the output of the engine keeps one
constant delay (6.0 ms, the limiter) at 17 points of the first lap and 3 of the second. At the seven joints the difference with the original is −35 to −43 dB,
at most 2 dB over what it is beside them and 11 dB or more under the music.

**The entrance.** The logo sting moved from E to C minor and from 125 to 133.5 BPM; it ends on the fifth and the song answers on its third bar: 3.595 s
later, measured to 1 ms. The first two bars of the song are 3.8 dB softer than the last bar of the sting, which has already given up 2 dB for them. The studio monogram moved to C as
well, and the notes of the buttons to G, C and D, which belong to the key of the menu and to that of the match.

**Memory.** At most two parts are needed, plus the first one, which stays ready. Decoded sound alive after a forced collection in the real game (`tools/audio/memory.mjs`):
| | menu, just opened | menu after a match | results | match |
|---|---|---|---|---|
| computer | 10.7 MB (was 24.3) | 10.7 | 17.4 (was 31.0) | 59.0 (same) |
| phone | 7.8 (was 17.6) | 10.8 | 14.5 (was 24.3) | 53.5 (same) |

After some twenty seconds in the menu a computer holds three parts: about 14.7 MB, calculated.

**In the real game.** With sound already allowed when the logo falls, the song was placed 3.5955 s after the sting, on a machine so busy that pictures took more than a
second. When the first press itself allows the sound, that same machine decoded too late: the sting was heard in one of four starts, 0.6 s after the press,
and without it the song enters as soon as it can. The rule (0.6 s of patience) is the one it had
before; how often it happens on an ordinary computer or phone was not measured.

**Slow line, 50 KB/s, only the audio throttled.** Order: `core`, `ball`, `stings`, first part of the song, match. The first part arrives 30.6 s after the start of the test,
and the first crowd at 36.3 (with the old song: 42.6 and 48.2). The other parts are asked for one by one while the song sounds.

## Round 3 (`quality/captures/audio/iter3/`)
Before = the engine of round 2 on the same simulation and the same matches. After = this round. One take per row unless it says otherwise.

### The pressure ladder, LUFS short term (3 s), `analyse.py ladder`
Rest = the walk to the spot. Hush = the last 3 s before the run, 4.5 s or more after the whistle. Answer = the loudest 3 s of the next five.
| Kick | rest | hush | hush under its own rest | answer | loudest 0.4 s | true peak |
|---|---|---|---|---|---|---|
| ordinary home goal, before | −23.0 | −25.2 | 2.2 dB | −14.0 | −11.9 | −3.4 |
| ordinary home goal, after | −22.9 | −28.4 | 5.5 | −16.1 | −13.7 | −4.9 |
| rival goal, after | −24.9 | −29.6 | 4.7 | −22.8 | −16.0 | −6.6 |
| deciding goal, before | −22.3 | −21.3 | −1.0 (louder than rest) | −9.9 | −9.5 | −1.8 |
| deciding goal, after | −23.3 | −33.8 | 10.5 | −10.2 | −9.6 | −2.3 |
| deciding miss, before | −22.3 | −21.3 | −1.0 (louder than rest) | −17.4 | −13.1 | −4.3 |
| deciding miss, after | −23.3 | −35.8 | 12.5 | −20.0 | −14.9 | −3.3 |

Deciding goal over ordinary goal: 5.9 dB in 3 s, 4.1 dB in 0.4 s (before: 4.1 and 2.4). The takes of the listening kit give 13.7 and 14.2 dB of
hush. The hush depends on how long the shooter waits: with 2.5 s between whistle and run the window still holds the whistle and the fall is
smaller. With effects muted the crowd is at about −47 in the deciding hush; what is left is wind, breath, heart and steps.

### Eight endings (`outcomes.png`, `outcomes-before.png`), median of four takes each, home shooter
| | first 0.15 s, Hz | attack ms | loudest 50 ms | at s | length s | centroid Hz | level |
|---|---|---|---|---|---|---|---|
| goal | 4363 | 81 | −12.1 | 0.35 | 2.90 | 2406 | −15.7 |
| top corner | 5630 | 68 | −10.8 | 0.59 | 2.88 | 2662 | −13.6 |
| glove | 2527 | 6 | −14.4 | 0.45 | 2.03 | 2037 | −19.6 |
| catch | 2271 | 6 | −13.4 | 0.05 | 1.18 | 2070 | −20.8 |
| post, in | 2361 | 6 | −10.5 | 0.64 | 2.94 | 2160 | −13.9 |
| post, out | 1963 | 6 | −12.1 | 0.05 | 1.19 | 1998 | −18.8 |
| wide | 2309 | 70 | −14.7 | 0.37 | 0.94 | 3541 | −21.4 |
| over | 2537 | 43 | −13.9 | 0.36 | 1.14 | 2198 | −20.4 |

Machine guess of every take from the most similar other one: 31 of 32, and 29 of 32 before, which is too small a difference to prove anything. The clearer
figure is the distance of the closest pair in units of the spread inside one ending: 1.14 → 1.42 (wide/over 1.14 → 1.48, goal/top corner 1.20 → 1.42).
The attack window starts at the plane of the goal or at the first touch. A machine that tells them apart does not prove that a person does.

### Where the ear stands (`tests/unit/audio/ear.test.ts`, the real camera director)
| Loss on a 16:9 screen | shooter: ball | shooter: post | goalkeeper: strike | goalkeeper: gloves | goalkeeper: post |
|---|---|---|---|---|---|
| after | −0.1 dB | −1.5 | −1.1 | −0.3 (+1.6 for your own) | −0.3 |

With the old rule, which used the metres to the camera, the goalkeeper lost 3.5 to 4.3 dB of the strike and 1.9 dB of the gloves (calculated).

### Slow line, phone profile, only the audio throttled (`tools/audio/memory.mjs`)
At 50 KB/s the ball is complete 16.7 s after the start of the test, before the match screen (20.3 s): the first strike is the recording. At 8 KB/s it is not
there, and the first strike is the stand-in, heard on time. On a real slow line the models share the line; that was not measured.

### Memory, MB (`tools/audio/memory.mjs`)
| | menu | match | results |
|---|---|---|---|
| computer | 24.3 | 59.0 (was 56.5, budget 60) | 31.0 |
| phone | 17.6 | 53.5 (was 51.6) | 24.3 |

### Slide on the knees, deciding goal, against the roar
Measured 3 dB below its final level: equal to the roar in 3–6 kHz and 7 dB over it in 6–12 kHz for the first 0.4 s; 14 to 20 dB under it in the voice band.

## The ceremony of the champions (`tools/audio/champion.mjs`, `tests/unit/audio/champion.test.ts`)
Measured in Chromium with software graphics at 480×270 and real time. Nobody has listened to it yet.

| | |
|---|---|
| Copy against master | 0.00 ms at the beginning, in the middle and at the end (correlation; ffmpeg, and Chromium at 32, 44.1 and 48 kHz). Decoders that leave the padding of the codec are corrected by 23 ms; no such browser was at hand |
| Song heard against `ceremony`, after the first second | mean −0.9 ms, 95 % under 6 ms, worst 21 ms, 3531 frames. "Heard" is the clock of the engine less the latency that the browser reports (32 ms here) |
| Beginning | 0.14 s into the song: the slow motion leaves 1.92 s before the first hit, and 20 ms of margin and the latency are added |
| Skip, pause, early exit | one change of place with an 80 ms crossfade · out in 0.12 s and back on the same second · goes on over the results |
| Out to the menu | the song falls to 30 % in 1.2 s, there the menu song begins, and the rest goes under it until 2.5 s. Half seconds at the output: −20.6, −21.6, −23.9, −25.6, −27.5, −28.4 dB. E flat major into C minor: the same notes |
| Mix, dB RMS: song / cries / stands | slow motion −31 / −34 / −29 · celebration −18 / −18 to −25 / −24 · void −19 / −26 / −49 · lift −15 / −13 / −21 · groove −15 / −17 to −33 / −23 · results −17 / −24 / −29 |
| Memory | final 59 MB (phone 54), at a match point 79 (68), ceremony 65 (54), results 45 (38). **The match point is over the target of 60** |
| Where it does not play | lost final, earlier round: seen in the browser. Quick, versus, training, machines only: unit tests |

The stands do not clap on the beat: no recording of the crowd is made at 130 BPM. The old music of the trophy is no longer delivered (`build.py render music_trophy`).

## Do the stands read as people?
Envelope modulation of the voice band at 3–6 Hz (syllables): 0.026 for steady noise, 0.092 for the murmur (0.063 in round 1), 0.05 to 0.06 for the goals,
0.115 for the home song. Voice harmonics and formants are visible in the songs, the groans and the front rows of the eruptions; the far
layers of murmur and tension are close to coloured noise, as the average of thousands of voices is. This is the weakest claim of the report.

## Changes made after looking
1. Strikes rang like a drum and power hardly beat soft: noise inside the body, shorter low end, saturation. Loudest 100 ms now −13 / −10 / −7.5 LUFS for soft / placed / power.
2. The post was a flat plateau of its lowest mode: shorter first mode, the clank moved to modes two to four.
3. The murmur measured like noise: fewer and closer talkers, sections that breathe.
4. Menu: dull and nearly mono (correlation 0.94, 4 kHz at −24 dB), then a constant low end: brighter and wider stabs, claps and hats, shorter kick, deeper side-chain; two bass notes outside the key removed; the loop now opens on the drop.
5. A power strike overshot to +0.8 dBTP after encoding: hits use VBR and lower peaks.
6. In the engine: 7 dB more distance between tension and eruption; the focus filter needed 1.5 s to close and now takes half a second.

## Short sounds
| Cue | n | Length s | Loudest 100 ms, LUFS | True peak dBTP | Crest dB | Centroid Hz | Onset ms |
|---|---|---|---|---|---|---|---|
| ui_hover | 3 | 0.09 | -28.2 … -25.7 | -13.6 … -13.1 | 14.8 … 17.0 | 590 … 787 | 0.1 |
| ui_click | 3 | 0.24 | -21.8 … -20.4 | -8.8 … -8.3 | 18.3 … 19.8 | 492 … 494 | 0.1 … 0.2 |
| ui_confirm | 1 | 0.95 | -14.2 | -5.6 | 16.9 | 554 | 0.1 |
| ui_back | 1 | 0.36 | -16.2 | -9.8 | 14.4 | 544 | 0.2 |
| ui_deny | 1 | 0.38 | -13.8 | -9.0 | 9.3 | 166 | 1.1 |
| ui_whoosh | 3 | 0.65 | -16.5 … -15.3 | -10.1 … -9.6 | 17.6 … 18.5 | 3370 … 3469 | 56.3 … 76.3 |
| whistle_short | 3 | 1.24 … 1.34 | -8.9 … -8.2 | -4.8 … -4.6 | 15.6 … 15.8 | 2514 … 2614 | 3.0 … 6.0 |
| whistle_long | 1 | 3.25 | -7.6 | -3.8 | 12.9 | 2583 | 3.3 |
| sting_logo | 1 | 5.20 | -12.7 | -4.5 | 14.6 | 377 | 0.1 |
| sting_studio | 1 | 2.92 | -14.0 | -5.7 | 14.6 | 347 | 0.1 |
| strike_soft | 3 | 1.00 | -13.7 … -12.9 | -4.8 … -4.4 | 20.7 … 21.3 | 897 … 1078 | 0.1 |
| strike_placed | 4 | 1.00 | -10.4 … -9.6 | -2.9 … -2.4 | 18.9 … 20.0 | 511 … 706 | 0.1 |
| strike_power | 4 | 1.25 | -8.3 … -7.5 | -2.1 … -1.3 | 16.9 … 17.7 | 292 … 349 | 0.1 |
| strike_chip | 3 | 1.00 | -13.4 … -12.1 | -5.0 … -4.7 | 20.0 … 21.1 | 876 … 1151 | 0.1 |
| perfect | 2 | 1.60 | -10.0 … -9.6 | -4.3 … -3.6 | 14.9 … 15.4 | 87 … 88 | 0.3 … 0.4 |
| net | 5 | 1.50 | -10.6 … -8.5 | -2.2 … -1.4 | 21.2 … 23.2 | 3668 … 4079 | 0.1 … 1.2 |
| post | 2 | 2.50 | -8.5 … -7.9 | -1.9 … -1.7 | 21.1 … 21.2 | 843 … 904 | 0.1 |
| bar | 2 | 2.50 | -7.9 … -7.6 | -2.1 … -2.0 | 20.3 … 20.7 | 550 … 576 | 0.1 |
| catch | 3 | 0.80 | -9.2 … -8.8 | -3.3 … -3.2 | 16.1 … 16.6 | 211 … 216 | 0.1 |
| parry | 4 | 0.80 | -11.1 … -8.8 | -2.3 … -1.6 | 17.9 … 19.8 | 237 … 251 | 0.1 |
| tip | 3 | 0.80 | -20.0 … -17.4 | -5.7 … -4.7 | 25.3 … 26.8 | 532 … 632 | 0.1 |
| bounce | 4 | 0.50 | -16.3 … -14.5 | -5.0 … -4.9 | 18.5 … 20.3 | 220 … 289 | 0.2 … 0.3 |
| step | 5 | 0.27 | -18.9 … -17.3 | -7.9 … -7.8 | 15.8 … 17.6 | 1831 … 2332 | 0.3 … 0.5 |
| land | 3 | 1.00 | -10.0 … -9.1 | -4.0 … -3.9 | 14.5 … 15.9 | 659 … 793 | 0.5 … 0.6 |
| skid | 2 | 0.77 … 0.83 | -16.9 … -16.4 | -9.2 … -8.5 | 19.2 | 2701 … 2849 | 9.9 … 13.2 |
| slide | 2 | 1.45 | -10.9 … -10.6 | -4.9 … -4.4 | 16.5 … 16.8 | 3110 … 3126 | 0.1 … 0.3 |
| net_corner | 2 | 1.55 | -11.1 … -9.9 | -3.0 … -1.9 | 24.1 | 6118 … 6599 | 0.1 … 0.2 |
| whiff | 2 | 0.74 | -14.6 … -14.4 | -6.9 … -6.5 | 17.5 … 17.9 | 826 … 901 | 0.5 … 0.7 |
| board | 2 | 1.15 | -12.3 … -11.0 | -4.0 | 17.6 … 18.2 | 221 … 237 | 0.1 … 0.2 |
| seats | 1 | 1.60 | -16.1 | -5.9 | 19.9 | 524 | 0.1 |
| heart | 3 | 0.72 | -10.7 … -10.3 | -3.0 | 14.7 … 15.0 | 106 … 111 | 1.0 |
| breath | 3 | 1.12 … 1.24 | -16.0 … -15.5 | -8.8 … -8.7 | 16.6 … 17.2 | 1651 … 1745 | 64.7 … 83.6 |
| exhale | 2 | 1.30 | -14.7 … -13.6 | -8.0 … -7.8 | 16.1 … 16.9 | 1529 … 1535 | 30.4 … 34.2 |
| slam | 1 | 1.05 | -12.1 | -3.8 | 18.1 | 97 | 0.1 |
| verdict | 1 | 1.40 | -10.9 | -5.5 | 13.6 | 87 | 0.2 |
| replay | 1 | 1.20 | -14.5 | -8.1 | 15.6 | 724 | 11.7 |
| sting_goal | 1 | 2.92 | -14.5 | -7.3 | 14.0 | 740 | 0.1 |
| sting_miss | 1 | 2.72 | -17.5 | -10.8 | 12.1 | 229 | 0.5 |
| goal | 3 | 5.60 | -9.7 … -9.1 | -2.3 … -1.6 | 15.0 … 15.3 | 1017 … 1065 | 40.0 … 53.9 |
| groan | 3 | 3.40 | -10.3 … -9.4 | -2.9 … -2.6 | 16.3 … 17.6 | 666 … 773 | 83.8 … 88.1 |
| ooh | 3 | 2.30 | -10.8 … -9.6 | -2.8 … -2.3 | 15.7 … 16.8 | 589 … 641 | 41.3 … 44.4 |
| save | 3 | 4.40 | -10.2 … -8.9 | -2.0 … -1.3 | 14.6 … 15.4 | 1025 … 1046 | 36.9 … 51.3 |
| swell | 2 | 3.40 | -10.1 … -9.9 | -2.5 … -2.1 | 15.2 … 15.4 | 717 … 755 | 187.8 … 318.6 |
| gasp | 2 | 0.50 | -13.1 … -13.0 | -5.8 | 14.7 … 15.1 | 1094 … 1209 | 69.2 … 77.1 |
| sigh | 2 | 1.70 | -9.3 … -7.8 | -2.9 … -2.5 | 16.1 … 16.2 | 2182 … 2621 | 20.9 … 22.8 |
| relief | 2 | 3.00 | -8.4 … -8.1 | -2.4 … -2.2 | 16.8 … 17.0 | 1985 … 2027 | 106.2 … 119.3 |
| wow | 1 | 2.60 | -10.4 | -3.8 | 13.0 | 1042 | 51.0 |
| applause | 2 | 4.80 | -12.4 … -11.8 | -3.7 … -3.4 | 15.3 … 16.0 | 1561 … 1622 | 84.2 … 132.3 |

## Long pieces
| Piece | Length s | LUFS-I | True peak dBTP | Crest dB | Centroid Hz | L/R corr. | Seam step |
|---|---|---|---|---|---|---|---|
| music_menu (the song of the user) | 89.67 | -15.9 | -4.5 | 14.0 | 1060 | 0.79 | 0.23 |
| music_champion (given by the user) | 57.32 | -14.6 | -4.2 | 12.9 | 766 | 0.59 | one-shot |
| music_victory | 23.04 | -16.0 | -5.8 | 11.9 | 529 | 0.87 | 0.14 |
| music_defeat | 7.20 | -17.9 | -8.2 | 12.6 | 290 | 0.53 | one-shot |
| bed_pulse | 19.20 | -20.0 | -8.4 | 12.4 | 117 | 1.00 | 0.08 |
| bed_drums | 19.20 | -18.1 | -3.0 | 15.7 | 197 | 1.00 | 0.05 |
| bed_riser | 19.20 | -19.9 | -10.0 | 12.7 | 642 | 0.75 | 0.92 |
| air_wind | 12.00 | -29.9 | -10.9 | 21.7 | 428 | 0.07 | 0.25 |
| crowd_base | 14.40 | -21.9 | -8.4 | 16.6 | 934 | 0.67 | 0.11 |
| crowd_tension | 9.60 | -21.9 | -11.1 | 13.7 | 763 | 0.31 | 0.56 |
| crowd_jeer | 9.60 | -21.9 | -10.7 | 13.9 | 578 | 0.24 | 0.16 |
| crowd_home | 19.20 | -21.9 | -9.1 | 15.6 | 720 | 0.39 | 0.09 |
| crowd_away | 9.60 | -21.9 | -10.2 | 15.1 | 1121 | 0.34 | 0.07 |
| crowd_victory | 9.60 | -19.8 | -9.2 | 14.1 | 1135 | 0.27 | 0.20 |
