"""Eyes for a department without ears: spectrogram pictures and per-sound figures."""
from __future__ import annotations

import numpy as np
from PIL import Image, ImageDraw
from scipy import signal

from dsp import SR, lufs, momentary, true_peak

_STOPS = np.array([(9, 11, 13), (24, 44, 60), (30, 110, 90), (110, 190, 30), (190, 255, 0), (255, 255, 255)], dtype=float)


def spectrogram(x: np.ndarray, title: str, w: int = 560, h: int = 230, fmin: float = 40, fmax: float = 18000, floor: float = -78) -> Image.Image:
    """Log-frequency spectrogram with the waveform on top."""
    mono = np.atleast_2d(x).mean(0)
    # Short sounds need time resolution, long ones frequency resolution.
    nfft = 1024 if len(mono) < SR * 1.6 else 4096
    pad = np.pad(mono, (nfft // 2, nfft))
    hop = max(1, len(mono) // w)
    starts = np.minimum(np.arange(w) * len(mono) // w, len(pad) - nfft)
    frames = np.lib.stride_tricks.sliding_window_view(pad, nfft)[starts] * np.hanning(nfft)
    mag = np.abs(np.fft.rfft(frames, nfft * 2, axis=1))
    freqs = np.geomspace(fmin, fmax, h)
    bins = np.clip(freqs / (SR / 2) * (mag.shape[1] - 1), 0, mag.shape[1] - 1).astype(int)
    level = 20 * np.log10(mag[:, bins] + 1e-9)
    # Tilt of 3 dB per octave: equal ink for equal importance.
    level += 3 * np.log2(freqs / 1000)
    v = np.clip((level - level.max() - floor) / -floor, 0, 1) * (len(_STOPS) - 1)
    i = np.minimum(v.astype(int), len(_STOPS) - 2)
    rgb = _STOPS[i] + (_STOPS[i + 1] - _STOPS[i]) * (v - i)[..., None]
    img = Image.new('RGB', (w + 44, h + 64), (9, 11, 13))
    img.paste(Image.fromarray(np.uint8(rgb.transpose(1, 0, 2)[::-1])), (44, 64))
    d = ImageDraw.Draw(img)
    d.text((44, 3), f'{title}   {len(mono) / SR:.2f} s', fill=(190, 255, 0))
    peak = np.abs(mono).max() + 1e-9
    for c in range(w):
        seg = mono[c * len(mono) // w:max(c * len(mono) // w + 1, (c + 1) * len(mono) // w)] / peak
        d.line((44 + c, 40 - seg.max() * 21, 44 + c, 40 - seg.min() * 21), fill=(220, 226, 230))
    for f in (100, 300, 1000, 3000, 10000):
        y = 64 + h - np.log(f / fmin) / np.log(fmax / fmin) * h
        d.text((4, y - 6), f'{f / 1000:g}k' if f >= 1000 else str(f), fill=(138, 148, 158))
        d.line((40, y, 44, y), fill=(138, 148, 158))
    return img


def sheet(images: list[Image.Image], columns: int) -> Image.Image:
    """Contact sheet."""
    w, h = max(i.width for i in images), max(i.height for i in images)
    rows = -(-len(images) // columns)
    out = Image.new('RGB', (w * columns, h * rows), (9, 11, 13))
    for k, im in enumerate(images):
        out.paste(im, (k % columns * w, k // columns * h))
    return out


def figures(x: np.ndarray, loop: bool) -> dict[str, float]:
    """The numbers of the report table."""
    s = np.atleast_2d(x)
    mono = s.mean(0)
    f, p = signal.welch(mono, SR, nperseg=min(8192, len(mono)))
    peak = np.abs(s).max()
    out = {
        'dur': len(mono) / SR,
        'lufs': lufs(np.concatenate([s, s], axis=1) if loop else s),
        'mom': momentary(s),
        'tp': true_peak(np.concatenate([s, s[:, :SR // 10]], axis=1) if loop else s),
        'crest': float(20 * np.log10(peak / (np.sqrt(np.mean(s ** 2)) + 1e-12))),
        'centroid': float((f * p).sum() / p.sum()),
        'corr': float(np.corrcoef(s[0], s[1])[0, 1]) if s.shape[0] == 2 else 1.0,
    }
    if loop:
        # Jump across the seam against the ordinary sample-to-sample steps of the same material.
        step = np.abs(np.diff(s, axis=1))
        out['seam'] = float(np.abs(s[:, 0] - s[:, -1]).max() / (np.percentile(step, 99.9) + 1e-12))
        n = SR // 5
        a, b = np.sqrt(np.mean(s[:, -n:] ** 2)), np.sqrt(np.mean(s[:, :n] ** 2))
        out['seam_db'] = float(20 * np.log10(b / a))
    else:
        env = np.abs(mono)
        out['onset'] = float(np.argmax(env > 0.1 * env.max()) / SR * 1000)
        out['peak_ms'] = float(np.argmax(env) / SR * 1000)
    return out


def modulation(x: np.ndarray) -> tuple[float, float]:
    """How much the envelope of the voice band moves at syllable speed (3–6 Hz) and what share of the modulation that is.
    A single talker scores high, thousands blur towards the value of steady noise."""
    y = signal.sosfiltfilt(signal.butter(2, (300, 3000), 'band', fs=SR, output='sos'), np.atleast_2d(x).mean(0))
    env = signal.resample_poly(np.sqrt(signal.sosfiltfilt(signal.butter(2, 30, 'low', fs=SR, output='sos'), y ** 2).clip(1e-12)), 1, 480)
    env = env / env.mean() - 1
    f, p = signal.welch(env, 100, nperseg=min(256, len(env)))
    band = (f >= 3) & (f <= 6)
    return float(np.sqrt(p[band].sum() * (f[1] - f[0]))), float(p[band].sum() / p[(f > 0.5) & (f < 25)].sum())


def balance(x: np.ndarray) -> list[float]:
    """Level of the nine octaves from 63 Hz to 16 kHz in dB relative to the loudest."""
    f, p = signal.welch(np.atleast_2d(x), SR, nperseg=16384)
    p = p.mean(0)
    bands = np.array([10 * np.log10(p[(f >= c / 2 ** 0.5) & (f < c * 2 ** 0.5)].sum() + 1e-15) for c in (62.5, 125, 250, 500, 1000, 2000, 4000, 8000, 16000)])
    return [float(v) for v in bands - bands.max()]


def openness(x: np.ndarray) -> float:
    """Correlation of left and right above 300 Hz: 1 is mono, below 0 falls apart on a phone."""
    y = signal.sosfilt(signal.butter(2, 300, 'high', fs=SR, output='sos'), x)
    return float(np.corrcoef(y[0], y[1])[0, 1])


def recording(path: str) -> None:
    """Table of a take of `tools/lab/audio-capture.mjs`: loudness, peak and brightness (2–8 kHz against 150–800 Hz) per moment."""
    import json
    from dsp import _k_weight
    from scipy.io import wavfile
    rate, raw = wavfile.read(path)
    x = raw.T / 32768
    if rate != SR:
        x = signal.resample_poly(x, SR, rate, axis=1)
    print(f'integrated {lufs(x):.1f} LUFS, true peak {true_peak(x):.1f} dBTP')
    with open(path.replace('.wav', '.json'), encoding='utf-8') as f:
        marks = [(e['t'], f"{e['event']} {e['note']}") for e in json.load(f) if e['event'] in ('match:stage', 'kick:strike', 'kick:outcome')]
    for (a, name), (b, _) in zip(marks, marks[1:] + [(x.shape[1] / SR, '')]):
        y = x[:, int(a * SR):int(b * SR)]
        if b - a < 0.15:
            continue
        f, p = signal.welch(y.mean(0), SR, nperseg=min(4096, y.shape[1]))
        bright = 10 * np.log10(p[(f > 2000) & (f < 8000)].sum() / p[(f > 150) & (f < 800)].sum())
        level = -0.691 + 10 * np.log10((_k_weight(y) ** 2).mean(1).sum() + 1e-12)
        print(f'{a:7.2f} s  {name:28s}{b - a:6.2f} s {level:7.1f} LUFS  peak {20 * np.log10(np.abs(y).max() + 1e-9):6.1f}  bright {bright:6.1f} dB')


#: Stretches of a kick, in seconds from the strike (S) or from the outcome (O), that `moments` compares.
STRETCHES = (('walk', 'S', -2.9, -1.6), ('run-up', 'S', -0.9, -0.25), ('breath', 'S', -0.18, -0.01), ('flight', 'O', -0.14, -0.02), ('answer', 'O', 0.1, 1.1), ('1-2 s', 'O', 1.1, 2.1), ('2-4 s', 'O', 2.1, 4.1))


def moments(target: str, *takes: str) -> None:
    """Loudness of several takes around their first kick: a table, and curves over each other. A take is `label=file.wav`."""
    import json
    from PIL import ImageDraw
    from dsp import _k_weight
    from scipy.io import wavfile
    w, h, left, top, before, after = 1100, 420, 46, 30, 4.0, 6.0
    img = Image.new('RGB', (w, h), (10, 11, 13))
    pen = ImageDraw.Draw(img)
    at_x = lambda t: left + (t + before) / (before + after) * (w - left - 10)  # noqa: E731
    at_y = lambda v: top + (-5 - max(-60.0, v)) / 55 * (h - top - 24)  # noqa: E731
    for v in range(-60, 0, 10):
        pen.line((left, at_y(v), w - 10, at_y(v)), fill=(38, 42, 48))
        pen.text((6, at_y(v) - 6), f'{v}', fill=(150, 156, 164))
    for t in range(-4, 7):
        pen.line((at_x(t), top, at_x(t), h - 20), fill=(90, 96, 104) if t == 0 else (28, 31, 36))
        pen.text((at_x(t) - 6, h - 16), f'{t} s', fill=(150, 156, 164))
    print(f"{'LUFS':22s}" + ''.join(f'{name:>10s}' for name, *_ in STRETCHES))
    for i, take in enumerate(takes):
        label, path = take.split('=', 1)
        rate, raw = wavfile.read(path)
        with open(path.replace('.wav', '.json'), encoding='utf-8') as f:
            log = json.load(f)
        strike = next(e['t'] for e in log if e['event'] == 'kick:strike')
        outcome = next(e['t'] for e in log if e['event'] == 'kick:outcome' and e['t'] > strike)
        power = (_k_weight(signal.resample_poly(raw.T / 32768, SR, rate, axis=1)) ** 2).sum(0)
        level = lambda a, b: -0.691 + 10 * np.log10(power[max(0, int(a * SR)):int(b * SR)].mean() + 1e-9)  # noqa: B023, E731
        print(f'{label:22s}' + ''.join(f"{level((strike if mark == 'S' else outcome) + a, (strike if mark == 'S' else outcome) + b):10.1f}" for _, mark, a, b in STRETCHES))
        colour = ((190, 255, 40), (255, 96, 72), (90, 190, 255), (240, 240, 240), (255, 200, 60), (190, 120, 255))[i % 6]
        curve = [(at_x(t), at_y(level(strike + t - 0.05, strike + t + 0.05))) for t in np.arange(-before, after, 0.05) if 0.05 < strike + t < len(power) / SR - 0.05]
        pen.line(curve, fill=colour, width=2)
        pen.text((left + 6 + i * 170, 8), label, fill=colour)
    img.convert('P', palette=1, colors=64).save(target, optimize=True)


def take(path: str) -> tuple[np.ndarray, list[dict]]:
    """A render of the audio lab at 44.1 kHz and what happened in it."""
    import json
    from scipy.io import wavfile
    rate, raw = wavfile.read(path)
    with open(path.replace('.wav', '.json'), encoding='utf-8') as f:
        return signal.resample_poly(raw.T / 32768, SR, rate, axis=1) if rate != SR else raw.T / 32768, json.load(f)


def when(log: list[dict], event: str, note: str = '', after: float = -1e9) -> float:
    """Time of the first event of a kind."""
    return next((e['t'] for e in log if e['event'] == event and note in e['note'] and e['t'] >= after), float('nan'))


def ladder(*takes: str) -> None:
    """The pressure ladder in LUFS short term (3 s): the ground at rest, the hush before the run, the loudest of the answer. `label=file.wav`."""
    from dsp import _k_weight
    print(f"{'':22s}{'rest':>8s}{'hush':>8s}{'run':>8s}{'flight':>8s}{'answer':>8s}{'moment':>8s}{'5 s on':>8s}{'peak':>8s}")
    for one in takes:
        label, path = one.split('=', 1)
        x, log = take(path)
        run = max(e['t'] for e in log if e['event'] == 'kick:runStart' and e['t'] < when(log, 'kick:strike'))
        strike, fate = when(log, 'kick:strike'), when(log, 'kick:outcome')
        power = np.concatenate([[0], np.cumsum((_k_weight(x) ** 2).sum(0))]) / SR
        level = lambda a, b: -0.691 + 10 * np.log10(max(1e-9, (power[min(len(power) - 1, int(b * SR))] - power[min(len(power) - 1, int(a * SR))]) / (b - a)))  # noqa: B023, E731
        most = lambda w: max(level(t, t + w) for t in np.arange(fate, min(fate + 5, len(power) / SR) - w, 0.05))  # noqa: B023, E731
        row = (level(0.8, 3.8), level(run - 3.05, run - 0.05), level(run, strike - 0.03), level(max(strike + 0.05, fate - 0.12), fate - 0.01), most(3), most(0.4), level(fate + 4.5, fate + 5.5), true_peak(x))
        print(f'{label:22s}' + ''.join(f'{v:8.1f}' for v in row))


def fingerprint(x: np.ndarray, at: float, slices: int = 24, step: float = 0.1) -> np.ndarray:
    """What the ear gets from `at` on: energy in 20 mel bands every tenth of a second, in dB."""
    y = x.mean(0)[max(0, int((at - 0.03) * SR)):int((at + slices * step) * SR)]
    f, _, s = signal.stft(y, SR, nperseg=2048, noverlap=2048 - 441)
    mel = np.linspace(0, 2595 * np.log10(1 + 14000 / 700), 22)
    edge = 700 * (10 ** (mel / 2595) - 1)
    power = np.stack([(np.abs(s[(f >= edge[i]) & (f < edge[i + 2])]) ** 2).sum(0) for i in range(20)])
    n = int(step * SR / 441)
    return np.stack([10 * np.log10(power[:, i * n:(i + 1) * n].mean(1) + 1e-9) for i in range(slices)])


def outcomes(target: str, pattern: str) -> None:
    """Can the eight endings of a kick be told apart? A table of each, one spectrogram beside the other, and a blind test: every take is
    guessed from the most similar one of the others. `pattern` has {} for the name of the ending and * for the take."""
    import glob
    from dsp import _k_weight
    names = ('goal', 'top', 'glove', 'catch', 'postin', 'postout', 'wide', 'over')
    prints, owner, pictures = [], [], []
    print(f"{'':10s}{'first 0.15 s':>14s}{'attack ms':>11s}{'loudest':>9s}{'at s':>7s}{'length s':>10s}{'centroid':>10s}{'level':>8s}")
    for name in names:
        rows = []
        for path in sorted(glob.glob(pattern.format(name))):
            x, log = take(path)
            strike = when(log, 'kick:strike')
            fate = min(t for t in (when(log, e, after=strike) for e in ('kick:outcome', 'ball:post', 'keeper:touch')) if t == t)
            y = x[:, int((fate - 0.02) * SR):int((fate + 3) * SR)]
            env = np.sqrt(signal.fftconvolve((_k_weight(y) ** 2).sum(0), np.ones(2205) / 2205, mode='same').clip(1e-12))
            first = np.sqrt((_k_weight(y)[:, :int(0.17 * SR)] ** 2).sum(0))
            head, whole = (signal.welch(z.mean(0), SR, nperseg=min(4096, z.shape[1])) for z in (y[:, :int(0.17 * SR)], y))
            centroid = lambda w: float((w[0] * np.sqrt(w[1])).sum() / np.sqrt(w[1]).sum())  # noqa: E731
            top = int(env.argmax())
            rows.append((centroid(head), (np.argmax(first > 0.5 * first.max()) / SR - 0.02) * 1000, 20 * np.log10(env.max()) - 0.7, top / SR, np.count_nonzero(env > env.max() * 0.4) / SR, centroid(whole), -0.691 + 10 * np.log10((_k_weight(y) ** 2).mean(1).sum())))
            prints.append(fingerprint(x, fate))
            owner.append(name)
            if len(rows) == 1:
                pictures.append(spectrogram(x[:, int((fate - 0.7) * SR):int((fate + 2.6) * SR)], name, 300, 170))
        m = np.median(rows, axis=0)
        print(f'{name:10s}{m[0]:11.0f} Hz{m[1]:11.0f}{m[2]:9.1f}{m[3]:7.2f}{m[4]:10.2f}{m[5]:7.0f} Hz{m[6]:8.1f}')
    data = np.stack([p.ravel() for p in prints])
    data = (data - data.mean(0)) / (data.std(0) + 1)
    far = np.linalg.norm(data[:, None] - data[None], axis=2)
    np.fill_diagonal(far, np.inf)
    guess = [owner[i] for i in far.argmin(1)]
    wrong = [f'{a} heard as {b}' for a, b in zip(owner, guess) if a != b]
    print(f"blind test: {len(owner) - len(wrong)} of {len(owner)} right{'; ' + ', '.join(sorted(wrong)) if wrong else ''}")
    # Distance between endings against the distance between takes of the same ending: 1 means that they are the same sound.
    same = np.median([far[i, j] for i in range(len(owner)) for j in range(i) if owner[i] == owner[j]])
    pairs = sorted((float(np.median([far[i, j] for i in range(len(owner)) for j in range(len(owner)) if owner[i] == a and owner[j] == b]) / same), a, b) for k, a in enumerate(names) for b in names[:k])
    print('closest pairs: ' + ', '.join(f'{a}/{b} {d:.2f}' for d, a, b in pairs[:5]))
    sheet(pictures, 4).convert('P', palette=1, colors=48).save(target, optimize=True)


if __name__ == '__main__':
    import sys
    commands = {'moments': moments, 'ladder': ladder, 'outcomes': outcomes}
    if sys.argv[1] in commands:
        commands[sys.argv[1]](*sys.argv[2:])
    else:
        recording(sys.argv[1])
