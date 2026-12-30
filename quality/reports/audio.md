# Audio report — agent 14

**Nobody has listened to any of this.** The department has no ears here: every statement below is a measurement or something seen in a
spectrogram. Realism of the voices, taste of the music and the final balance need a person with headphones, a phone and a laptop
(K-003 stays open). Pending review: agent 21.

## What was measured
- Files after MP3 encoding and decoding (`tools/audio/build.py pack` → `audio-figures.json`), 112 sounds, 4.43 MB in 19 files.
- The running engine: `tools/lab/audio-capture.mjs` plays a real `MatchFlow` (AI against AI) through the real engine in Chromium and
  records its output; `tools/audio/analyse.py TAKE.wav` prints the table.

| Target | Result |
|---|---|
| Music −16 LUFS, stands −22 LUFS | −16.1 … −16.0 for the three music loops; −22.0 for the stands, −20.0 for the victory loop |
| True peak ≤ −1 dBTP in the files | highest −1.1 |
| True peak ≤ −1 dBTP out of the engine | −2.5 with the factory volumes (home goal of a final) · -1.6 with every slider at the top |
| Strike within 5 ms of the file start | 0.17 ms at worst; the engine trims decoder padding to the first real sample |
| Seamless loops | jump at the seam is at most 0.92 of the ordinary 99.9th-percentile step between samples |
| Pressure changes the mix | same kind of kick (away shooter, waiting, effects muted): −23.9 LUFS at 0.12, −18.8 LUFS at match point; 2–8 kHz falls from −12 dB to −30 dB below the voice band (focus filter) |
| The eruption has room | final: −20 LUFS of crowd and music before the strike, −26 while the ball flies, −11 after a home goal, −16 after an away goal |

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
| ui_hover | 3 | 0.09 | -29.2 … -26.3 | -13.7 … -13.3 | 15.3 … 17.9 | 496 … 663 | 0.1 |
| ui_click | 3 | 0.24 | -22.9 … -20.3 | -9.0 … -8.2 | 18.3 … 21.0 | 448 … 458 | 0.1 … 0.2 |
| ui_confirm | 1 | 0.95 | -15.1 | -5.4 | 18.1 | 463 | 0.1 |
| ui_back | 1 | 0.36 | -17.2 | -9.6 | 15.3 | 427 | 0.2 |
| ui_deny | 1 | 0.38 | -13.8 | -9.0 | 9.3 | 166 | 1.1 |
| ui_whoosh | 3 | 0.65 | -16.5 … -15.3 | -10.1 … -9.6 | 17.6 … 18.5 | 3370 … 3469 | 56.3 … 76.3 |
| whistle_short | 3 | 1.24 … 1.34 | -8.9 … -8.2 | -4.8 … -4.6 | 15.6 … 15.8 | 2514 … 2614 | 3.0 … 6.0 |
| whistle_long | 1 | 3.25 | -7.6 | -3.8 | 12.9 | 2583 | 3.3 |
| sting_logo | 1 | 5.44 | -12.8 | -4.7 | 14.2 | 431 | 0.1 |
| sting_studio | 1 | 2.92 | -13.7 | -6.2 | 13.8 | 442 | 0.1 |
| strike_soft | 3 | 1.00 | -13.7 … -12.9 | -4.8 … -4.5 | 20.8 … 21.3 | 909 … 1069 | 0.1 |
| strike_placed | 4 | 1.00 | -10.5 … -9.7 | -2.9 … -2.4 | 18.9 … 20.0 | 503 … 696 | 0.1 |
| strike_power | 4 | 1.25 | -8.3 … -7.6 | -1.9 … -1.7 | 16.9 … 17.6 | 286 … 351 | 0.1 |
| strike_chip | 3 | 1.00 | -13.4 … -12.1 | -4.9 … -4.7 | 20.0 … 21.0 | 874 … 1160 | 0.1 |
| perfect | 2 | 1.60 | -9.9 … -9.6 | -4.1 … -3.6 | 15.1 … 15.2 | 88 | 0.3 |
| net | 5 | 1.50 | -10.6 … -8.6 | -2.8 … -1.2 | 20.9 … 23.6 | 3599 … 4016 | 0.1 … 1.2 |
| post | 2 | 2.50 | -8.5 … -8.0 | -1.9 … -1.6 | 21.1 … 21.3 | 842 … 902 | 0.1 |
| bar | 2 | 2.50 | -7.8 … -7.6 | -2.1 | 20.3 … 20.6 | 551 … 570 | 0.1 |
| catch | 3 | 0.80 | -9.3 … -8.8 | -3.7 … -3.2 | 16.2 … 16.5 | 210 … 215 | 0.1 |
| parry | 4 | 0.80 | -10.8 … -8.3 | -1.8 … -1.2 | 17.7 … 19.9 | 237 … 252 | 0.1 |
| tip | 3 | 0.80 | -20.0 … -17.5 | -5.7 … -5.4 | 24.6 … 26.8 | 528 … 635 | 0.1 |
| bounce | 4 | 0.50 | -16.2 … -14.6 | -5.0 | 18.5 … 20.2 | 220 … 288 | 0.2 … 0.3 |
| step | 5 | 0.27 | -18.9 … -17.3 | -7.9 … -7.8 | 15.8 … 17.5 | 1787 … 2306 | 0.3 … 0.5 |
| land | 3 | 1.00 | -10.0 … -9.0 | -4.0 … -3.8 | 14.4 … 15.9 | 657 … 789 | 0.5 … 0.6 |
| skid | 2 | 0.77 … 0.83 | -16.9 … -16.4 | -9.0 … -7.8 | 19.4 … 19.9 | 2676 … 2866 | 9.9 … 13.2 |
| heart | 3 | 0.72 | -10.7 … -10.3 | -3.0 | 14.7 … 15.0 | 106 … 112 | 1.0 |
| breath | 3 | 1.12 … 1.24 | -16.1 … -15.6 | -8.9 … -8.8 | 16.7 … 17.2 | 1633 … 1728 | 64.7 … 88.8 |
| exhale | 2 | 1.30 | -14.5 … -13.6 | -8.0 | 16.0 … 16.9 | 1511 … 1526 | 30.4 … 33.2 |
| slam | 1 | 1.05 | -12.1 | -3.8 | 18.1 | 97 | 0.1 |
| verdict | 1 | 1.40 | -10.9 | -5.5 | 13.6 | 87 | 0.2 |
| replay | 1 | 1.20 | -14.5 | -8.1 | 15.6 | 724 | 11.7 |
| sting_goal | 1 | 2.92 | -14.5 | -7.3 | 14.0 | 740 | 0.1 |
| sting_miss | 1 | 2.72 | -17.5 | -10.8 | 12.1 | 229 | 0.5 |
| goal | 3 | 5.60 | -9.2 … -8.4 | -1.4 … -1.1 | 14.7 … 15.2 | 1013 … 1057 | 40.0 … 53.9 |
| groan | 3 | 3.40 | -10.5 … -9.6 | -3.3 … -2.7 | 16.2 … 17.2 | 664 … 767 | 73.9 … 88.1 |
| ooh | 3 | 2.30 | -10.9 … -9.4 | -2.7 | 15.7 … 16.5 | 590 … 636 | 41.4 … 42.1 |
| save | 3 | 4.40 | -10.1 … -8.9 | -2.0 … -1.4 | 14.5 … 16.0 | 1012 … 1033 | 36.9 … 51.3 |
| swell | 2 | 3.40 | -10.3 … -10.1 | -3.0 … -2.8 | 14.6 … 14.9 | 706 … 740 | 188.5 … 318.6 |
| gasp | 2 | 0.50 | -13.3 … -13.1 | -6.7 … -5.5 | 14.2 … 15.2 | 1096 … 1185 | 68.6 … 69.2 |
| applause | 2 | 4.80 | -12.4 … -11.9 | -3.6 … -3.0 | 15.6 … 15.9 | 1561 … 1623 | 84.2 … 134.3 |

## Long pieces
| Piece | Length s | LUFS-I | True peak dBTP | Crest dB | Centroid Hz | L/R corr. | Seam step |
|---|---|---|---|---|---|---|---|
| music_menu | 61.44 | -15.9 | -2.4 | 15.0 | 755 | 0.89 | 0.25 |
| music_victory | 23.04 | -16.0 | -5.8 | 11.9 | 529 | 0.87 | 0.14 |
| music_trophy | 24.00 | -16.0 | -5.8 | 12.5 | 615 | 0.65 | 0.34 |
| music_defeat | 7.20 | -17.9 | -8.2 | 12.6 | 290 | 0.53 | one-shot |
| bed_pulse | 19.20 | -20.0 | -8.4 | 12.4 | 117 | 1.00 | 0.08 |
| bed_drums | 19.20 | -18.1 | -3.0 | 15.7 | 197 | 1.00 | 0.05 |
| bed_riser | 19.20 | -19.9 | -10.0 | 12.7 | 642 | 0.75 | 0.92 |
| bed_void | 9.60 | -24.0 | -13.2 | 10.7 | 110 | 1.00 | 0.12 |
| crowd_base | 14.40 | -21.9 | -8.4 | 16.6 | 934 | 0.67 | 0.11 |
| crowd_tension | 9.60 | -21.9 | -11.1 | 13.7 | 763 | 0.31 | 0.56 |
| crowd_jeer | 9.60 | -21.9 | -10.7 | 13.9 | 578 | 0.24 | 0.16 |
| crowd_home | 19.20 | -21.9 | -9.1 | 15.6 | 720 | 0.39 | 0.09 |
| crowd_away | 9.60 | -21.9 | -10.2 | 15.1 | 1121 | 0.34 | 0.07 |
| crowd_victory | 9.60 | -19.8 | -9.2 | 14.1 | 1135 | 0.27 | 0.20 |
