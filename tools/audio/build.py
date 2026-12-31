"""Build every sound of 11 METERS from nothing.

    /opt/bpyenv/bin/python tools/audio/build.py                 render what is missing, then pack
    /opt/bpyenv/bin/python tools/audio/build.py render NAME…    render some assets again (see `list`)
    /opt/bpyenv/bin/python tools/audio/build.py pack            encode to public/audio, write src/audio/manifest.json, measure

Rendered WAVs live in $M11_AUDIO_WORK (default: <tmp>/11m-audio), so changing one sound does not cost a full build.
Format: MP3 for everybody. It is the one codec every browser with Web Audio decodes, Safari and codec-free Chromium included.
Its usual flaw, padding of unknown length at the start, is designed out: loops are periodic beyond both ends, so any window of
the right length is seamless, and one-shots keep silence before each attack that the game trims to the first real sample.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io import wavfile

sys.path.insert(0, str(Path(__file__).parent))
import analyse  # noqa: E402
import crowd  # noqa: E402
import music  # noqa: E402
import sfx  # noqa: E402
from dsp import SR, seconds  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public' / 'audio'
MANIFEST = ROOT / 'src' / 'audio' / 'manifest.json'
PICTURES = ROOT / 'quality' / 'captures' / 'audio'
FIGURES = ROOT / 'quality' / 'reports' / 'audio-figures.json'
WORK = Path(os.environ.get('M11_AUDIO_WORK', Path(tempfile.gettempdir()) / '11m-audio'))

#: Format of every file: (kbit/s, or below 10 the VBR quality; samples per second; channels). The rate is also the one the game
#: decodes at, so it decides the memory. Hits keep everything; the stands keep less than a thousandth of their energy above 11 kHz; the pulse is bass.
FORMATS: dict[str, tuple[int, int, int]] = {
    'core': (5, 44100, 1), 'ball': (5, 44100, 1), 'stings': (112, 44100, 2), 'moments': (112, 44100, 2), 'stands': (72, 24000, 2), 'hands': (88, 32000, 2),
    'music_menu': (124, 44100, 2), 'music_victory': (120, 44100, 2), 'music_trophy': (120, 44100, 2), 'music_defeat': (96, 32000, 2),
    'bed_pulse': (48, 24000, 1), 'bed_drums': (56, 32000, 1), 'bed_riser': (64, 24000, 2), 'air_wind': (48, 24000, 2),
    'crowd_base': (80, 24000, 2), 'crowd_tension': (72, 24000, 2), 'crowd_jeer': (72, 24000, 2),
    'crowd_home': (80, 24000, 2), 'crowd_away': (64, 24000, 2), 'crowd_victory': (80, 24000, 2),
}
#: Silence around every sprite entry: room for the codec to smear without touching the neighbour.
GAP = 0.12
#: How much of itself a loop repeats beyond each end.
WRAP = 0.25


def several(name: str, count: int, fn, *args) -> dict:
    return {f'{name}/{i}': (fn, (*args, i)) for i in range(count)}


#: Sprites: many short sounds in one file, `name/variant`, grouped by the moment that needs them in memory.
SPRITES: dict[str, dict] = {
    # Always at hand: the interface, and the whistle that must never be late.
    'core': {
        **several('ui_hover', 3, sfx.ui, 'hover'), **several('ui_click', 3, sfx.ui, 'click'), 'ui_confirm/0': (sfx.ui, ('confirm',)), 'ui_back/0': (sfx.ui, ('back',)),
        'ui_deny/0': (sfx.ui, ('deny',)), **several('ui_whoosh', 3, sfx.ui, 'whoosh'), **several('whistle_short', 3, sfx.whistle, 'short'), 'whistle_long/0': (sfx.whistle, ('long',)),
    },
    'stings': {'sting_logo/0': (music.sting, ('logo',)), 'sting_studio/0': (music.sting, ('studio',))},
    'ball': {
        **several('strike_soft', 3, sfx.strike, 'soft'), **several('strike_placed', 4, sfx.strike, 'placed'), **several('strike_power', 4, sfx.strike, 'power'), **several('strike_chip', 3, sfx.strike, 'chip'),
        **several('perfect', 2, sfx.perfect), **several('net', 5, sfx.net), **several('post', 2, sfx.metal, 'post'), **several('bar', 2, sfx.metal, 'bar'),
        **several('catch', 3, sfx.glove, 'catch'), **several('parry', 4, sfx.glove, 'parry'), **several('tip', 3, sfx.glove, 'tip'), **several('bounce', 4, sfx.bounce),
        **several('step', 5, sfx.footstep), **several('land', 3, sfx.landing), **several('skid', 2, sfx.skid), **several('slide', 2, sfx.slide),
        **several('net_corner', 2, sfx.net_corner), **several('whiff', 2, sfx.whiff), **several('board', 2, sfx.board), 'seats/0': (sfx.seats, (0,)),
        **several('heart', 3, sfx.heartbeat), **several('breath', 3, sfx.breath, 'nervous'), **several('exhale', 2, sfx.breath, 'exhale'),
    },
    'moments': {'slam/0': (sfx.slam, ()), 'verdict/0': (sfx.verdict, ()), 'replay/0': (sfx.replay_in, ()), 'sting_goal/0': (music.sting, ('goal',)), 'sting_miss/0': (music.sting, ('miss',))},
    'stands': {
        **several('goal', 3, crowd.goal), **several('groan', 3, crowd.groan), **several('ooh', 3, crowd.ooh), **several('save', 3, crowd.save),
        **several('swell', 2, crowd.swell), **several('gasp', 2, crowd.gasp), **several('sigh', 2, crowd.sigh), **several('relief', 2, crowd.relief), 'wow/0': (crowd.wow, (0,)),
    },
    # Claps live above the voices: they keep a higher rate and a file of their own.
    'hands': {**several('applause', 2, crowd.applause)},
}

#: Long pieces, one file each: (function, loops).
TRACKS: dict[str, tuple[object, bool]] = {
    'music_menu': (music.menu, True), 'music_victory': (music.victory, True), 'music_trophy': (music.trophy, True), 'music_defeat': (music.defeat, False),
    'bed_pulse': (music.bed_pulse, True), 'bed_drums': (music.bed_drums, True), 'bed_riser': (music.bed_riser, True),
    'air_wind': (crowd.wind_loop, True),
    'crowd_base': (crowd.base_loop, True), 'crowd_tension': (crowd.tension_loop, True), 'crowd_jeer': (crowd.jeer_loop, True),
    'crowd_home': (crowd.chant_home, True), 'crowd_away': (crowd.chant_away, True), 'crowd_victory': (crowd.victory_loop, True),
}


def wav_of(name: str) -> Path:
    return WORK / (name.replace('/', '-') + '.wav')


def render(name: str) -> str:
    """Synthesise one asset into the work folder."""
    t0 = time.time()
    if name in TRACKS:
        x = TRACKS[name][0]()
    else:
        fn, args = next(items[name] for items in SPRITES.values() if name in items)
        x = fn(*args)
    wavfile.write(wav_of(name), SR, np.float32(x.T))
    return f'{name:18s} {x.shape[1] / SR:6.2f} s   rendered in {time.time() - t0:5.1f} s'


def load(name: str) -> np.ndarray:
    return wavfile.read(wav_of(name))[1].T.astype(float)


def brighten(x: np.ndarray, rate: int) -> np.ndarray:
    """Undo in advance what browsers do to a file slower than the device: they draw straight lines between samples, which darkens it by sinc²."""
    f = np.fft.rfftfreq(x.shape[1], 1 / SR)
    lift = np.sinc(np.minimum(f, 0.36 * rate) / rate) ** -2
    return np.fft.irfft(np.fft.rfft(x, axis=1) * lift, x.shape[1], axis=1)


def encode(x: np.ndarray, name: str) -> np.ndarray:
    """WAV → MP3, and back again: what is measured is what the player hears."""
    kbps, rate, channels = FORMATS[name]
    raw, target = WORK / 'encode.wav', OUT / f'{name}.mp3'
    if channels == 1:
        x = x.mean(axis=0, keepdims=True)
    if rate != SR:
        shared = math.gcd(rate, SR)
        x = signal.resample_poly(brighten(x, rate), rate // shared, SR // shared, axis=1, window=('kaiser', 9.0))
    wavfile.write(raw, rate, np.float32(x.T))
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', raw, '-map_metadata', '-1', '-c:a', 'libmp3lame', *(['-abr', '1', '-b:a', f'{kbps}k'] if kbps > 9 else ['-q:a', str(kbps)]), '-compression_level', '0', target], check=True)
    out = subprocess.run(['ffmpeg', '-v', 'error', '-i', target, '-f', 'f32le', '-ac', str(channels), '-ar', str(SR), '-'], check=True, capture_output=True).stdout
    heard = np.frombuffer(out, dtype=np.float32).reshape(-1, channels).T.astype(float)
    return np.repeat(heard, 2, axis=0) if channels == 1 else heard


def pack() -> None:
    """Assemble, encode, describe and measure."""
    OUT.mkdir(parents=True, exist_ok=True)
    PICTURES.mkdir(parents=True, exist_ok=True)
    manifest: dict = {'sprites': {}, 'tracks': {}}
    table: dict = {}
    for sprite, items in SPRITES.items():
        parts, at, cues = [np.zeros((2, seconds(GAP)))], GAP, {}
        for name in items:
            x = load(name)
            base = name.split('/')[0]
            cues.setdefault(base, []).append([round(at, 4), round(x.shape[1] / SR, 4)])
            pad = seconds(np.ceil((x.shape[1] / SR + GAP) * 100) / 100) - x.shape[1]
            parts += [x, np.zeros((2, pad))]
            at += (x.shape[1] + pad) / SR
        heard = encode(np.concatenate(parts, axis=1), sprite)
        manifest['sprites'][sprite] = {'file': f'{sprite}.mp3', 'rate': FORMATS[sprite][1], 'cues': cues}
        for base, list_ in cues.items():
            for i, (start, dur) in enumerate(list_):
                table[f'{base}/{i}'] = analyse.figures(heard[:, seconds(start):seconds(start + dur)], False)
    for name, (_, loops) in TRACKS.items():
        x = load(name)
        w = seconds(WRAP)
        y = np.concatenate([x[:, -w:], x, x[:, :w]], axis=1) if loops else np.concatenate([np.zeros((2, w)), x], axis=1)
        # LAME turns the level down by 0.45 dB in this mode; long pieces are delivered at their nominal loudness.
        heard = encode(y * 10 ** (0.45 / 20), name)
        manifest['tracks'][name] = {'file': f'{name}.mp3', 'rate': FORMATS[name][1], 'start': WRAP, 'length': round(x.shape[1] / SR, 6), 'loop': loops}
        table[name] = analyse.figures(heard[:, w:w + x.shape[1]], loops)
    for group in manifest.values():
        for entry in group.values():
            entry['version'] = hashlib.sha256((OUT / entry['file']).read_bytes()).hexdigest()[:8]
    MANIFEST.write_text(json.dumps(manifest, separators=(',', ':')) + '\n')
    FIGURES.write_text(json.dumps({k: {a: round(b, 2) for a, b in v.items()} for k, v in table.items()}, indent=1) + '\n')
    for old in OUT.glob('*.mp3'):
        if old.stem not in FORMATS:
            old.unlink()
    sizes = {p.name: p.stat().st_size for p in sorted(OUT.glob('*.mp3'))}
    for file, size in sizes.items():
        print(f'{file:22s}{size / 1024:8.0f} KB')
    print(f"{'total':22s}{sum(sizes.values()) / 1024:8.0f} KB")


def pictures() -> None:
    """Spectrogram sheets of what was shipped (evidence for the reviewer)."""
    def sheet(target: str, names: list[str], columns: int, w: int, h: int) -> None:
        img = analyse.sheet([analyse.spectrogram(load(n), n, w, h) for n in names], columns)
        img.convert('P', palette=1, colors=96).save(PICTURES / f'{target}.png', optimize=True)
    sheet('ball', ['strike_soft/0', 'strike_placed/0', 'strike_power/0', 'strike_chip/0', 'perfect/0', 'net/0', 'net/1', 'post/0', 'bar/0', 'catch/0', 'parry/0', 'land/0'], 4, 250, 120)
    sheet('stands', ['goal/0', 'groan/0', 'ooh/0', 'save/0', 'swell/0', 'applause/0'], 3, 330, 150)
    sheet('stand-loops', ['crowd_base', 'crowd_tension', 'crowd_jeer', 'crowd_home', 'crowd_away', 'crowd_victory'], 2, 460, 130)
    sheet('music-menu', ['music_menu'], 1, 1000, 260)
    sheet('music', ['bed_pulse', 'bed_drums', 'bed_riser', 'music_victory', 'music_trophy', 'music_defeat', 'sting_goal/0', 'sting_logo/0'], 2, 460, 110)


def main() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    names = [n for items in SPRITES.values() for n in items] + list(TRACKS)
    command, rest = (sys.argv[1] if len(sys.argv) > 1 else 'all'), sys.argv[2:]
    if command == 'list':
        print('\n'.join(names))
        return
    if command in ('render', 'all'):
        wanted = [n for n in names if (any(n == r or n.split('/')[0] == r for r in rest) if rest else not wav_of(n).exists())]
        # Longest first: two workers finish together.
        wanted.sort(key=lambda n: n not in TRACKS)
        with ProcessPoolExecutor(int(os.environ.get('M11_AUDIO_JOBS', '2'))) as pool:
            for line in pool.map(render, wanted):
                print(line, flush=True)
    if command in ('pack', 'all'):
        pack()
        pictures()


if __name__ == '__main__':
    main()
