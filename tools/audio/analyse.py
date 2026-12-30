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


if __name__ == '__main__':
    import sys
    recording(sys.argv[1])
