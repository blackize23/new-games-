"""
Sound of the trailer: the song of the champions, cut on its downbeats, and the sounds of the game on top.
    python tools/trailer/mix.py SONG.wav OUT.wav      (edit.mjs is read through node)
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt

ROOT, RATE = Path(__file__).resolve().parents[2], 48000
EDIT = json.loads(subprocess.run(['node', '--input-type=module', '-e', f"import * as e from '{(ROOT / 'tools/trailer/edit.mjs').as_posix()}'; console.log(JSON.stringify(e))"], capture_output=True, text=True, check=True).stdout)
MANIFEST = json.loads((ROOT / 'src/audio/manifest.json').read_text())
# The game waits this long before every cue (see LEAD in src/audio/library.ts): a fade that long hides the cut.
FADE = 0.012


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)


def ramp(n): return np.linspace(0, 1, n)[:, None]


def main(song_path, out_path):
    total, beat = int(EDIT['END'] * RATE), EDIT['BEAT']
    song, mix = load(song_path), np.zeros((total, 2))
    jump = int(EDIT['FINALE']['beat'] * beat * RATE)
    n = int(0.03 * RATE)
    a = song[int(EDIT['SONG_IN'] * RATE):][:jump + n].copy()
    a[:int(0.01 * RATE)] *= ramp(int(0.01 * RATE))
    a[-n:] *= 1 - ramp(n)
    b = song[int(EDIT['FINALE']['song'] * RATE) - n:][:total - jump + n].copy()
    b[:n] *= ramp(n)
    mix[:len(a)] += a
    mix[jump - n:jump - n + len(b)] += b[:total - jump + n]
    hush, edge = EDIT['HUSH'], int(0.03 * RATE)
    i, j = int(hush['from'] * beat * RATE), int(hush['to'] * beat * RATE)
    dip = np.ones(total); dip[i:j] = 10 ** (hush['db'] / 20)
    mix *= np.convolve(np.pad(dip, edge, mode='edge'), np.ones(edge) / edge, 'same')[edge:-edge, None]
    sheets = {}
    fx = np.zeros_like(mix)
    for at, cue, variant, db in EDIT['SOUNDS']:
        entry = next(e for e in MANIFEST['sprites'].values() if cue in e['cues'])
        sheet = sheets.setdefault(entry['file'], load(ROOT / 'public/audio' / entry['file']))
        start, length = entry['cues'][cue][variant]
        s = sheet[int(start * RATE):int((start + length) * RATE)].copy()
        m = int(FADE * RATE); s[-m:] *= 1 - ramp(m)
        i = int(at * RATE); s = s[:max(0, total - i)]
        fx[i:i + len(s)] += s * 10 ** (db / 20)
    # The song steps back for the sounds of the game and no more than 3 dB.
    env = sosfilt(butter(1, 6, fs=RATE, output='sos'), np.abs(fx).max(axis=1))
    duck = 1 - 0.3 * np.clip(env / 0.12, 0, 1)
    mix = mix * duck[:, None] + fx
    out = int(0.6 * RATE); mix[-out:] *= (1 - ramp(out)) ** 1.5
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    pcm = ['-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-i', '-']
    log = subprocess.run(['ffmpeg', '-hide_banner', *pcm, '-af', 'ebur128', '-f', 'null', '-'], input=mix.astype(np.float32).tobytes(), capture_output=True, check=True).stderr.decode()
    loud = float(log.rsplit('I:', 1)[1].split()[0])
    # One gain for everything: the song keeps its silence before the drop. -14 LUFS is what the phone applications play at, and the limiter leaves room for their encoders.
    gain = -14 - loud
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *pcm, '-af', 'aresample=192000,alimiter=limit=0.8:attack=2:release=60:level=disabled', '-ar', str(RATE), out_path],
                   input=(mix * 10 ** (gain / 20)).astype(np.float32).tobytes(), check=True)
    print(f'{total / RATE:.2f} s, {len(EDIT["SOUNDS"])} sounds, {loud:.1f} LUFS, gain {gain:+.1f} dB')


if __name__ == '__main__':
    main(*sys.argv[1:3])
