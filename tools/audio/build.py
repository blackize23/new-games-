"""Build every sound of 11 METERS. All of them are synthesised here from nothing, except the three recordings that the user gave (see SONGS and GIVEN).

    /opt/bpyenv/bin/python tools/audio/build.py                 render what is missing, then pack
    /opt/bpyenv/bin/python tools/audio/build.py render NAME…    render some assets again (see `list`)
    /opt/bpyenv/bin/python tools/audio/build.py pack            encode to public/audio, write src/audio/manifest.json, measure
    /opt/bpyenv/bin/python tools/audio/build.py song WAV        cut and encode the song of the menu from its original recording
    /opt/bpyenv/bin/python tools/audio/build.py given NAME [WAV]   encode a given piece from its master; with WAV, that file becomes the master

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
from dsp import SR, lufs, seconds  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public' / 'audio'
MANIFEST = ROOT / 'src' / 'audio' / 'manifest.json'
PICTURES = ROOT / 'quality' / 'captures' / 'audio'
FIGURES = ROOT / 'quality' / 'reports' / 'audio-figures.json'
WORK = Path(os.environ.get('M11_AUDIO_WORK', Path(tempfile.gettempdir()) / '11m-audio'))

#: Format of every file: (kbit/s, or below 10 the VBR quality; samples per second; channels). The rate is also the one the game
#: decodes at, so it decides the memory. Songs have a constant bit rate: the cleanest of the settings that stay under 1.5 MB. Hits keep everything; the stands keep less than a thousandth of their energy above 11 kHz; the pulse is bass.
FORMATS: dict[str, tuple[int, int, int]] = {
    'core': (5, 44100, 1), 'ball': (5, 44100, 1), 'stings': (112, 44100, 2), 'moments': (112, 44100, 2), 'stands': (72, 24000, 2), 'hands': (88, 32000, 2),
    'music_menu': (128, 44100, 2), 'music_victory': (120, 44100, 2), 'music_defeat': (96, 32000, 2),
    'bed_pulse': (48, 24000, 1), 'bed_drums': (56, 32000, 1), 'bed_riser': (64, 24000, 2), 'air_wind': (48, 24000, 2),
    'crowd_base': (80, 24000, 2), 'crowd_tension': (72, 24000, 2), 'crowd_jeer': (72, 24000, 2),
    'crowd_home': (80, 24000, 2), 'crowd_away': (64, 24000, 2), 'crowd_victory': (80, 24000, 2),
}
#: Songs that were given to us. Their recordings are not in the repository: `song WAV` seats one, and every other command leaves what is
#: in public/audio and in the manifest as it is. The song is longer than a scene should keep in memory, so it travels in parts.
SONGS: dict[str, dict] = {
    'music_menu': {
        'title': 'Una más — 11 METERS',
        'origin': 'Given by the user, who made it with Suno (id 39e913b3-1875-4621-836e-09124eda9d74). Not synthesised by tools/audio.',
        # Measured: 48 bars at about 133.8 BPM from 0.01 s, and a last hit at 86.10 s that rings for two bars. The first bar comes back on the
        # beat after them. Seconds, on whole samples at every rate of the game.
        'length': 89.67, 'parts': 8,
        # Loudness of the song it took the place of, LUFS.
        'level': -15.9,
        # The recording is cut off while its last chord still sounds: these last seconds go to silence.
        'ending': 0.3,
    },
}
#: Short pieces that were given to us, one file each. Their masters stay in the repository, byte for byte, outside of what the web downloads.
MASTERS = ROOT / 'assets' / 'audio' / 'masters'
GIVEN: dict[str, dict] = {
    'music_quick_victory': {
        'master': 'quick_victory.wav', 'kbps': 256, 'loop': False,
        # Seconds of its straight fade when the player walks out.
        'fade': 1,
        # The recording is cut off while it still sounds: in the copy for the web these last seconds go to silence.
        'ending': 0.3,
        'title': 'Quick victory', 'origin': 'Given by the user, who made it with Suno (id 114d6801-9ef9-434d-a44b-809cc6e2a11a). Not synthesised by tools/audio.',
    },
    'music_champion': {
        'master': 'champion_victory.wav', 'kbps': 256, 'loop': False,
        # Seconds of its straight fade when the player walks out, long enough for the song of the menu to come in under it.
        'fade': 2.5,
        'ending': 0.3,
        # The pictures are written on the seconds of the master (src/ceremony/score.ts): `start` is where second 0 is, not the first audible sample.
        'clock': True,
        'title': 'Champion victory', 'origin': 'Given by the user, who made it with Suno (id 9d56fede-fbfe-4174-967e-fc379312499c). Not synthesised by tools/audio.',
    },
}
#: Rendered on request, never delivered: the song that the menu had before, and the one of the ceremony.
SHELVED = {'music_first_menu': music.menu, 'music_trophy': music.trophy}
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
    'music_victory': (music.victory, True), 'music_defeat': (music.defeat, False),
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
    if name in TRACKS or name in SHELVED:
        x = TRACKS[name][0]() if name in TRACKS else SHELVED[name]()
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


def encode(x: np.ndarray, name: str, file: str | None = None) -> np.ndarray:
    """WAV → MP3, and back again: what is measured is what the player hears."""
    kbps, rate, channels = FORMATS[name]
    raw, target = WORK / 'encode.wav', OUT / f'{file or name}.mp3'
    if channels == 1:
        x = x.mean(axis=0, keepdims=True)
    if rate != SR:
        shared = math.gcd(rate, SR)
        x = signal.resample_poly(brighten(x, rate), rate // shared, SR // shared, axis=1, window=('kaiser', 9.0))
    wavfile.write(raw, rate, np.float32(x.T))
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', raw, '-map_metadata', '-1', '-c:a', 'libmp3lame', *(['-q:a', str(kbps)] if kbps < 10 else ['-b:a', f'{kbps}k'] if name in SONGS else ['-abr', '1', '-b:a', f'{kbps}k']), '-compression_level', '0', target], check=True)
    out = subprocess.run(['ffmpeg', '-v', 'error', '-i', target, '-f', 'f32le', '-ac', str(channels), '-ar', str(SR), '-'], check=True, capture_output=True).stdout
    heard = np.frombuffer(out, dtype=np.float32).reshape(-1, channels).T.astype(float)
    return np.repeat(heard, 2, axis=0) if channels == 1 else heard


def version_of(file: str) -> str:
    return hashlib.sha256((OUT / file).read_bytes()).hexdigest()[:8]


def seat(name: str, source: Path) -> None:
    """Give a song its place: loudness, the way back to its first bar, parts. Nothing else is done to the sound."""
    song = SONGS[name]
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', source, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], check=True, capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).T.astype(float)
    gain = song['level'] - lufs(x)
    n, total = x.shape[1], seconds(song['length'])
    if n > total:
        raise SystemExit(f'{source} lasts {n / SR:.2f} s, longer than the way back at {song["length"]} s: measure the song again')
    x = x * 10 ** (gain / 20)
    x[:, -seconds(song['ending']):] *= np.cos(np.linspace(0, np.pi / 2, seconds(song['ending']))) ** 2
    whole = np.concatenate([x, np.zeros((2, total - n))], axis=1)
    w, step = seconds(WRAP), math.ceil(song['length'] / song['parts'] * 100) / 100
    parts, heard = [], []
    for i in range(song['parts']):
        a, b = seconds(i * step), min(total, seconds((i + 1) * step))
        piece = np.take(whole, np.arange(a - w, b + w), axis=1, mode='wrap')
        # LAME turns the level down a little in this mode as well.
        out = encode(piece * 10 ** (0.25 / 20), name, f'{name}-{i}')
        heard.append(out[:, w:w + b - a])
        parts.append({'file': f'{name}-{i}.mp3', 'version': version_of(f'{name}-{i}.mp3'), 'at': round(i * step, 2), 'length': round((b - a) / SR, 2)})
    y = np.concatenate(heard, axis=1)
    manifest = json.loads(MANIFEST.read_text())
    manifest['songs'][name] = {'title': song['title'], 'origin': song['origin'], 'rate': FORMATS[name][1], 'start': WRAP, 'length': song['length'], 'parts': parts}
    MANIFEST.write_text(json.dumps(manifest, separators=(',', ':'), ensure_ascii=False) + '\n')
    table = json.loads(FIGURES.read_text())
    table[name] = {k: round(v, 2) for k, v in analyse.figures(y, True).items()}
    FIGURES.write_text(json.dumps(table, indent=1) + '\n')
    PICTURES.mkdir(parents=True, exist_ok=True)
    analyse.sheet([analyse.spectrogram(y, name, 1000, 260)], 1).convert('P', palette=1, colors=96).save(PICTURES / 'music-menu.png', optimize=True)
    size = sum((OUT / p['file']).stat().st_size for p in parts)
    print(f'{song["title"]}: {gain:+.2f} dB, {len(parts)} parts, {size / 1e6:.2f} MB, {table[name]}')
    lost = y - whole
    for lo, hi in ((60, 250), (250, 1000), (1000, 4000), (4000, 8000), (8000, 12000), (12000, 16000), (16000, 20000)):
        f, p = signal.welch(whole.mean(0), SR, nperseg=4096)
        _, q = signal.welch(lost.mean(0), SR, nperseg=4096)
        s = (f >= lo) & (f < hi)
        print(f'  {lo:5d}–{hi} Hz: what the codec changed is {10 * np.log10(q[s].sum() / p[s].sum()):6.1f} dB under the song')


def late(master: np.ndarray, copy: np.ndarray, at: float, span: float = 4) -> float:
    """Seconds by which a copy comes after its master around a second of it."""
    a, n = seconds(at), seconds(span)
    x = signal.correlate(copy[:, a:a + n].mean(0), master[:, a:a + n].mean(0), 'full', 'fft')
    return float(np.argmax(x) - n + 1) / SR


def give(name: str, source: Path | None) -> None:
    """Encode a given piece. Nothing but its end is touched: it is measured, and the game starts it at its first audible sample, or at second 0 of the master."""
    piece = GIVEN[name]
    master, target = MASTERS / piece['master'], OUT / f'{name}.mp3'
    if source and source.resolve() != master.resolve():
        MASTERS.mkdir(parents=True, exist_ok=True)
        master.write_bytes(source.read_bytes())
    asked = ['ffprobe', '-v', 'error', '-show_entries', 'stream=sample_rate,duration', '-of', 'csv=p=0', master]
    rate, lasts = subprocess.run(asked, check=True, capture_output=True, text=True).stdout.strip().split(',')
    rate, end = int(rate), f"afade=t=out:st={float(lasts) - piece['ending']}:d={piece['ending']}:curve=qsin"
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', master, '-map_metadata', '-1', '-af', end, '-c:a', 'libmp3lame', '-b:a', f"{piece['kbps']}k", '-compression_level', '0', target], check=True)
    out = subprocess.run(['ffmpeg', '-v', 'error', '-i', target, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], check=True, capture_output=True).stdout
    y = np.frombuffer(out, dtype=np.float32).reshape(-1, 2).T.astype(float)
    start = max(0.0, np.argmax(np.abs(y).max(axis=0) > 0.01) / SR - 0.005)
    if piece.get('clock'):
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', master, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], check=True, capture_output=True).stdout
        x = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).T.astype(float)
        lags = [late(x, y, at) for at in (2, float(lasts) / 2, float(lasts) - 6)]
        print('the copy comes after the master by', ', '.join(f'{lag * 1000:.2f}' for lag in lags), 'ms at the beginning, in the middle and at the end')
        start = max(0.0, float(np.median(lags)))
    manifest = json.loads(MANIFEST.read_text())
    manifest['tracks'][name] = {
        'file': target.name, 'rate': rate, 'start': round(float(start), 3), 'length': round(float(y.shape[1] / SR - start), 3), 'loop': piece['loop'], 'fade': piece['fade'],
        'title': piece['title'], 'origin': piece['origin'], 'version': version_of(target.name),
    }
    MANIFEST.write_text(json.dumps(manifest, separators=(',', ':'), ensure_ascii=False) + '\n')
    table = json.loads(FIGURES.read_text())
    table[name] = {k: round(v, 2) for k, v in analyse.figures(y, False).items()}
    FIGURES.write_text(json.dumps(table, indent=1) + '\n')
    print(f"{piece['title']}: {target.stat().st_size / 1e6:.2f} MB at {piece['kbps']} kbit/s, {manifest['tracks'][name]}, {table[name]}")


def pack() -> None:
    """Assemble, encode, describe and measure."""
    OUT.mkdir(parents=True, exist_ok=True)
    PICTURES.mkdir(parents=True, exist_ok=True)
    before = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    manifest: dict = {'songs': before.get('songs', {}), 'sprites': {}, 'tracks': {k: v for k, v in before.get('tracks', {}).items() if k in GIVEN}}
    known = json.loads(FIGURES.read_text()) if FIGURES.exists() else {}
    table: dict = {name: known[name] for name in (*SONGS, *GIVEN) if name in known}
    for name in SONGS:
        if any(not (OUT / p['file']).exists() for p in manifest['songs'].get(name, {'parts': [{'file': name}]})['parts']):
            print(f'{name}: no parts here. The game is silent in their place until `song WAV` is run with the original recording.')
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
    for group in (manifest['sprites'], manifest['tracks']):
        for entry in group.values():
            entry['version'] = version_of(entry['file'])
    MANIFEST.write_text(json.dumps(manifest, separators=(',', ':'), ensure_ascii=False) + '\n')
    FIGURES.write_text(json.dumps({k: {a: round(b, 2) for a, b in v.items()} for k, v in table.items()}, indent=1) + '\n')
    for old in OUT.glob('*.mp3'):
        if old.stem not in {*SPRITES, *TRACKS, *GIVEN} and old.name not in {p['file'] for s in manifest['songs'].values() for p in s['parts']}:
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
    sheet('music', ['bed_pulse', 'bed_drums', 'bed_riser', 'music_victory', 'music_defeat', 'sting_goal/0', 'sting_logo/0'], 2, 460, 110)


def main() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    names = [n for items in SPRITES.values() for n in items] + list(TRACKS)
    command, rest = (sys.argv[1] if len(sys.argv) > 1 else 'all'), sys.argv[2:]
    if command == 'song':
        if len(rest) != 1:
            raise SystemExit('usage: build.py song WAV')
        seat('music_menu', Path(rest[0]))
        return
    if command == 'given':
        if not rest or rest[0] not in GIVEN:
            raise SystemExit(f"usage: build.py given NAME [WAV], one of {', '.join(GIVEN)}")
        give(rest[0], Path(rest[1]) if len(rest) > 1 else None)
        return
    if command == 'list':
        print('\n'.join(names))
        return
    if command in ('render', 'all'):
        wanted = [n for n in [*names, *(rest and SHELVED)] if (any(n == r or n.split('/')[0] == r for r in rest) if rest else not wav_of(n).exists())]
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
