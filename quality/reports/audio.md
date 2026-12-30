# Audio report — agent 14

**Nobody has listened to any of this.** The department has no ears here: every statement below is a measurement or something seen in a
spectrogram. Realism of the voices, taste of the music and the final balance need a person with headphones, a phone and a laptop
(K-003 stays open). Pending review: agent 21.

## What was measured
- Files after MP3 encoding and decoding (`tools/audio/build.py pack` → `audio-figures.json`), 108 sounds, 5.09 MB in 16 files.
- The running engine: `tools/lab/audio-capture.mjs` plays a real `MatchFlow` (AI against AI) through the real engine in Chromium and
  records its output; `tools/audio/analyse.py TAKE.wav` prints the table.

| Target | Result |
|---|---|
| Music −16 LUFS, stands −22 LUFS | −16.1 … −16.0 for the three music loops; −22.0 for the stands, −20.0 for the victory loop |
| True peak ≤ −1 dBTP in the files | highest -1.2 |
| True peak ≤ −1 dBTP out of the engine | −2.5 with the factory volumes (home goal of a final) · -1.6 with every slider at the top |
| Strike within 5 ms of the file start | 0.17 ms at worst; the engine trims decoder padding to the first real sample |
| Seamless loops | jump at the seam is at most 0.89 of the ordinary 99.9th-percentile step between samples |
| Pressure changes the mix | same kind of kick (away shooter, waiting, effects muted): −23.9 LUFS at 0.12, −18.8 LUFS at match point; 2–8 kHz falls from −12 dB to −30 dB below the voice band (focus filter) |
| The eruption has room | final: −20 LUFS of crowd and music before the strike, −26 while the ball flies, −11 after a home goal, −16 after an away goal |

## Pictures (`quality/captures/audio/`)
`ball.png` strikes, net, metal, gloves · `stands.png` one-shots · `stand-loops.png` · `music-menu.png` · `music.png` ·
`mix.png` recordings of the engine: calm kick, match point, full mix.

## Do the stands read as people?
Envelope modulation of the voice band at 3–6 Hz (syllables): 0.026 for steady noise, 0.063 for the murmur, 0.05 to 0.06 for the goals,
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
| ui_hover | 3 | 0.09 | -29.6 … -26.7 | -14.4 … -14.3 | 14.9 … 17.4 | 495 … 663 | 0.1 … 0.2 |
| ui_click | 3 | 0.24 | -23.3 … -20.7 | -9.7 … -9.1 | 17.3 … 20.1 | 451 … 456 | 0.1 … 0.2 |
| ui_confirm | 1 | 0.95 | -15.6 | -6.8 | 17.3 | 458 | 0.1 |
| ui_back | 1 | 0.36 | -17.6 | -10.9 | 14.3 | 427 | 0.2 |
| ui_deny | 1 | 0.38 | -14.3 | -9.4 | 9.2 | 165 | 1.1 |
| ui_whoosh | 3 | 0.65 | -16.9 … -15.7 | -9.4 … -9.2 | 18.7 … 19.6 | 3188 … 3281 | 56.3 … 76.3 |
| sting_studio | 1 | 3.12 | -12.3 | -6.0 | 15.6 | 459 | 0.1 |
| sting_logo | 1 | 5.44 | -12.7 | -4.7 | 14.2 | 421 | 0.1 |
| strike_soft | 3 | 1.00 | -13.6 … -12.9 | -5.0 … -4.6 | 20.3 … 20.8 | 861 … 1034 | 0.1 |
| strike_placed | 4 | 1.00 | -10.4 … -9.6 | -3.0 … -2.5 | 18.6 … 19.1 | 491 … 669 | 0.1 |
| strike_power | 4 | 1.25 | -8.2 … -7.4 | -2.3 … -1.8 | 16.1 … 16.9 | 282 … 339 | 0.1 … 0.2 |
| strike_chip | 3 | 1.00 | -13.4 … -12.1 | -5.0 … -4.8 | 19.6 … 20.8 | 845 … 1109 | 0.1 … 0.2 |
| perfect | 2 | 1.60 | -9.8 … -9.5 | -3.8 | 14.9 … 15.2 | 84 … 85 | 0.3 |
| net | 5 | 1.50 | -10.9 … -8.8 | -2.3 … -1.2 | 21.0 … 23.5 | 3393 … 3843 | 0.1 … 1.2 |
| post | 3 | 2.50 | -8.3 … -7.7 | -2.2 … -2.0 | 20.3 … 20.6 | 792 … 895 | 0.1 |
| bar | 3 | 2.50 | -8.8 … -7.4 | -2.2 … -1.9 | 19.8 … 21.0 | 545 … 566 | 0.1 |
| catch | 3 | 0.80 | -9.2 … -8.7 | -3.5 … -3.3 | 15.6 … 16.2 | 209 … 213 | 0.1 |
| parry | 4 | 0.80 | -10.7 … -8.3 | -1.9 … -1.6 | 17.2 … 19.6 | 235 … 250 | 0.1 |
| tip | 3 | 0.80 | -20.1 … -17.7 | -5.9 … -5.7 | 24.1 … 26.3 | 508 … 601 | 0.1 |
| bounce | 4 | 0.50 | -16.2 … -14.5 | -5.1 … -4.9 | 18.4 … 20.0 | 216 … 279 | 0.2 … 0.3 |
| step | 5 | 0.27 | -18.8 … -17.3 | -8.0 … -7.9 | 15.7 … 17.3 | 1684 … 2298 | 0.3 … 0.5 |
| land | 3 | 1.00 | -10.0 … -9.1 | -3.9 | 14.5 … 15.8 | 640 … 768 | 0.5 … 0.6 |
| whistle_short | 3 | 1.24 … 1.34 | -8.9 … -8.2 | -4.9 … -4.8 | 15.3 … 15.4 | 2502 … 2596 | 2.8 … 6.0 |
| whistle_long | 1 | 3.25 | -7.6 | -3.8 | 12.8 | 2568 | 3.3 |
| heart | 3 | 0.72 | -11.9 … -11.5 | -3.0 … -2.9 | 15.5 … 15.8 | 82 … 84 | 1.2 |
| breath | 3 | 1.12 … 1.24 | -16.2 … -15.5 | -8.8 … -8.5 | 16.6 … 17.4 | 1586 … 1668 | 64.7 … 88.8 |
| exhale | 2 | 1.30 | -14.6 … -13.5 | -7.7 … -7.1 | 16.3 … 17.9 | 1459 … 1470 | 30.4 … 33.2 |
| slam | 1 | 1.05 | -11.9 | -4.4 | 16.9 | 95 | 0.1 |
| replay | 1 | 1.20 | -14.2 | -8.2 | 15.0 | 689 | 11.7 |
| sting_goal | 1 | 2.92 | -14.2 | -6.7 | 14.1 | 726 | 0.1 |
| sting_miss | 1 | 2.72 | -17.0 | -10.3 | 12.2 | 229 | 0.5 |
| goal | 3 | 5.60 | -9.1 … -8.5 | -1.4 … -1.3 | 14.7 … 15.3 | 1006 … 1052 | 40.2 … 53.9 |
| groan | 3 | 3.40 | -10.6 … -9.6 | -3.3 … -2.9 | 16.0 … 16.9 | 655 … 753 | 73.9 … 88.1 |
| ooh | 3 | 2.30 | -10.9 … -9.6 | -2.9 … -2.5 | 15.9 … 16.6 | 586 … 632 | 41.0 … 44.4 |
| save | 3 | 4.40 | -10.2 … -8.9 | -2.3 … -2.0 | 14.2 … 15.5 | 999 … 1017 | 36.9 … 51.3 |
| swell | 2 | 3.40 | -10.2 … -10.1 | -3.2 … -3.0 | 14.6 | 694 … 732 | 188.5 … 318.6 |
| applause | 2 | 4.80 | -12.5 … -12.1 | -3.8 … -3.5 | 15.4 … 16.0 | 1436 … 1488 | 84.2 … 132.3 |

## Long pieces
| Piece | Length s | LUFS-I | True peak dBTP | Crest dB | Centroid Hz | L/R corr. | Seam step |
|---|---|---|---|---|---|---|---|
| music_menu | 61.44 | -16.1 | -3.1 | 14.5 | 587 | 0.89 | 0.54 |
| music_victory | 23.04 | -16.1 | -6.1 | 11.7 | 464 | 0.87 | 0.14 |
| music_trophy | 24.00 | -16.0 | -6.3 | 12.0 | 584 | 0.65 | 0.62 |
| music_defeat | 7.20 | -17.9 | -8.2 | 12.5 | 290 | 0.53 | one-shot |
| bed_pulse | 19.20 | -20.0 | -8.4 | 12.5 | 116 | 1.00 | 0.02 |
| bed_drums | 19.20 | -18.2 | -3.1 | 15.5 | 171 | 1.00 | 0.08 |
| bed_riser | 19.20 | -20.0 | -10.0 | 12.7 | 633 | 0.75 | 0.89 |
| crowd_base | 16.00 | -22.0 | -9.3 | 16.0 | 965 | 0.27 | 0.52 |
| crowd_tension | 9.60 | -22.0 | -10.8 | 14.1 | 745 | 0.31 | 0.45 |
| crowd_jeer | 9.60 | -22.0 | -11.2 | 13.5 | 563 | 0.24 | 0.22 |
| crowd_home | 19.20 | -22.0 | -9.2 | 15.5 | 690 | 0.39 | 0.06 |
| crowd_away | 9.60 | -22.0 | -10.3 | 15.1 | 1084 | 0.34 | 0.13 |
| crowd_victory | 9.60 | -20.0 | -8.7 | 14.7 | 1107 | 0.27 | 0.24 |
