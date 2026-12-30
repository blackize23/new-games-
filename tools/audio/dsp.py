"""Signal toolbox of the 11 METERS sound department: oscillators, filters, space, loop building and loudness."""
from __future__ import annotations

import numpy as np
from scipy import signal
from scipy.ndimage import minimum_filter1d

SR = 48_000
TAU = 2 * np.pi


def seconds(n: float) -> int:
    """Whole samples in `n` seconds."""
    return int(round(n * SR))


def timeline(dur: float) -> np.ndarray:
    return np.arange(seconds(dur)) / SR


def db(x: float) -> float:
    """Decibels to linear gain."""
    return 10 ** (x / 20)


# ── Envelopes ──

def decay(dur: float, tau: float, attack: float = 0.0005) -> np.ndarray:
    """Exponential decay with a raised-cosine attack: no click, no late onset."""
    t = timeline(dur)
    env = np.exp(-np.maximum(0, t - attack) / tau)
    n = max(2, seconds(attack))
    env[:n] *= 0.5 - 0.5 * np.cos(np.pi * np.arange(n) / n)
    return env


def points(dur: float, *pairs: tuple[float, float]) -> np.ndarray:
    """Smooth line through (time, value) points."""
    t = timeline(dur)
    xs = np.array([p[0] for p in pairs])
    ys = np.array([p[1] for p in pairs])
    i = np.clip(np.searchsorted(xs, t, side='right') - 1, 0, len(xs) - 2)
    k = np.clip((t - xs[i]) / np.maximum(1e-9, xs[i + 1] - xs[i]), 0, 1)
    return ys[i] + (ys[i + 1] - ys[i]) * (k * k * (3 - 2 * k))


def fade(x: np.ndarray, head: float = 0.0, tail: float = 0.01) -> np.ndarray:
    """Raised-cosine fades at the ends."""
    y = x.copy()
    for n, rev in ((seconds(head), False), (seconds(tail), True)):
        if n < 2:
            continue
        w = 0.5 - 0.5 * np.cos(np.pi * np.arange(n) / n)
        if rev:
            y[..., -n:] *= w[::-1]
        else:
            y[..., :n] *= w
    return y


# ── Filters ──

def lowpass(x: np.ndarray, f: float, order: int = 2) -> np.ndarray:
    return signal.sosfilt(signal.butter(order, min(f, SR * 0.48), 'low', fs=SR, output='sos'), x)


def highpass(x: np.ndarray, f: float, order: int = 2) -> np.ndarray:
    return signal.sosfilt(signal.butter(order, f, 'high', fs=SR, output='sos'), x)


def bandpass(x: np.ndarray, lo: float, hi: float, order: int = 2) -> np.ndarray:
    return signal.sosfilt(signal.butter(order, (lo, min(hi, SR * 0.48)), 'band', fs=SR, output='sos'), x)


def peak_eq(x: np.ndarray, f: float, gain_db: float, q: float = 1.0) -> np.ndarray:
    """RBJ peaking equaliser."""
    a = 10 ** (gain_db / 40)
    w = TAU * f / SR
    alpha = np.sin(w) / (2 * q)
    b = np.array([1 + alpha * a, -2 * np.cos(w), 1 - alpha * a])
    c = np.array([1 + alpha / a, -2 * np.cos(w), 1 - alpha / a])
    return signal.lfilter(b / c[0], c / c[0], x)


def resonator(x: np.ndarray, f: float, bw: float) -> np.ndarray:
    """Two-pole resonance with unit gain at its peak: one formant."""
    r = np.exp(-np.pi * bw / SR)
    w = TAU * f / SR
    a = [1, -2 * r * np.cos(w), r * r]
    g = (1 - r) * np.sqrt(1 - 2 * r * np.cos(2 * w) + r * r)
    return signal.lfilter([g], a, x)


# ── Sources ──

def noise(n: int, rng: np.random.Generator, colour: float = 0.0) -> np.ndarray:
    """Gaussian noise with a spectral slope: 0 white, -3 pink, -6 brown (dB per octave)."""
    x = rng.standard_normal(n)
    if colour == 0:
        return x
    spec = np.fft.rfft(x)
    f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 20)
    y = np.fft.irfft(spec * (f / 1000) ** (colour / 6.02), n)
    return y / (np.std(y) + 1e-12)


def sweep(dur: float, f: np.ndarray | float, phase: float = 0.0) -> np.ndarray:
    """Sine following a frequency curve."""
    n = seconds(dur)
    freq = np.broadcast_to(np.asarray(f, dtype=float), (n,))
    return np.sin(phase + TAU * np.cumsum(freq) / SR)


def grains(dur: float, rate: np.ndarray | float, rng: np.random.Generator, size: tuple[float, float], band: tuple[float, float]) -> np.ndarray:
    """Cloud of tiny resonant ticks: turf, cords, claps from afar. `rate` is grains per second over time."""
    n = seconds(dur)
    r = np.broadcast_to(np.asarray(rate, dtype=float), (n,))
    out = np.zeros(n + seconds(0.05))
    for at in np.flatnonzero(rng.random(n) < r / SR):
        m = seconds(rng.uniform(*size))
        f = np.exp(rng.uniform(np.log(band[0]), np.log(band[1])))
        t = np.arange(m * 4) / SR
        g = np.exp(-t * SR / m) * np.sin(TAU * f * t + rng.uniform(0, TAU)) * rng.lognormal(0, 0.6)
        g[:4] *= np.linspace(0, 1, 4)
        end = min(len(out), at + len(g))
        out[at:end] += g[:end - at]
    return out[:n]


# ── Colour and space ──

def drive(x: np.ndarray, amount: float) -> np.ndarray:
    """Soft saturation that keeps the peak level."""
    return np.tanh(x * amount) / np.tanh(amount)


def stereo(x: np.ndarray, pan: float = 0.0) -> np.ndarray:
    """Mono to equal-power stereo."""
    a = (np.clip(pan, -1, 1) + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)])


def width(x: np.ndarray, amount: float) -> np.ndarray:
    """Scale the side signal: 0 mono, 1 untouched."""
    m, s = (x[0] + x[1]) / 2, (x[0] - x[1]) / 2 * amount
    return np.stack([m + s, m - s])


def mono_bass(x: np.ndarray, f: float = 130) -> np.ndarray:
    """Collapse the low end to the centre."""
    side = (x[0] - x[1]) / 2
    side = highpass(side, f)
    mid = (x[0] + x[1]) / 2
    return np.stack([mid + side, mid - side])


def make_ir(kind: str, seed: int = 11) -> np.ndarray:
    """Synthesised stereo impulse response (no dry signal). `stadium`: slaps from the stands, long dark tail; `room`: tight; `plate`: music."""
    rng = np.random.default_rng(seed)
    spec = {
        'stadium': dict(dur=2.6, rt=(2.3, 1.5, 0.75), pre=0.028, early=[(0.047, .5, -.6), (0.071, .42, .7), (0.118, .34, -.3), (0.163, .3, .5), (0.236, .2, -.8), (0.31, .14, .8)], tail=.55),
        'room': dict(dur=0.7, rt=(0.5, 0.4, 0.25), pre=0.006, early=[(0.009, .6, -.7), (0.014, .5, .6), (0.023, .4, -.2), (0.031, .3, .5)], tail=.5),
        'plate': dict(dur=2.0, rt=(1.4, 1.5, 0.9), pre=0.018, early=[(0.021, .2, -.8), (0.029, .2, .8)], tail=.6),
    }[kind]
    n = seconds(spec['dur'])
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    for ch in range(2):
        for (lo, hi), rt in zip(((90, 500), (500, 2800), (2800, 9000)), spec['rt']):
            env = np.exp(-6.91 * t / rt) * np.clip((t - spec['pre']) / 0.04, 0, 1)
            out[ch] += bandpass(rng.standard_normal(n), lo, hi) * env * (1.0 if lo < 2800 else 0.7)
    out *= spec['tail'] / np.sqrt(np.sum(out ** 2) / 2)
    for at, g, pan in spec['early']:
        # A stand is not a mirror: every slap is a short smear of reflections.
        m = seconds(0.012)
        smear = lowpass(rng.standard_normal(m) * np.exp(-np.arange(m) / (m / 4)), 5200)
        smear *= g / np.sqrt(np.sum(smear ** 2))
        i = seconds(at)
        out[:, i:i + m] += stereo(smear, pan)
    return fade(out, 0, 0.2)


_IRS: dict[str, np.ndarray] = {}


def reverb(x: np.ndarray, kind: str = 'stadium', wet: float = 0.3, dry: float = 1.0, tail: float | None = None) -> np.ndarray:
    """Dry signal plus its room. Mono or stereo in, stereo out; `tail` limits the length added in seconds."""
    ir = _IRS.setdefault(kind, make_ir(kind))
    s = stereo(x) if x.ndim == 1 else x
    n = s.shape[1] + (ir.shape[1] if tail is None else seconds(tail))
    y = np.stack([signal.fftconvolve(s[c], ir[c]) for c in range(2)])[:, :n]
    y = np.pad(y, ((0, 0), (0, max(0, n - y.shape[1])))) * wet
    y[:, :s.shape[1]] += s * dry
    return fade(y, 0, min(0.3, (n - s.shape[1]) / SR * 0.6 + 0.01))


# ── Loops: everything happens on a circle, so the seam does not exist ──

def ring_add(buf: np.ndarray, x: np.ndarray, at: int, gain: float = 1.0) -> None:
    """Add `x` into the circular buffer `buf` starting at sample `at`."""
    n = buf.shape[-1]
    at %= n
    pos = 0
    total = x.shape[-1]
    while pos < total:
        k = min(n - at, total - pos)
        buf[..., at:at + k] += x[..., pos:pos + k] * gain
        pos += k
        at = 0


def ring_reverb(x: np.ndarray, kind: str, wet: float) -> np.ndarray:
    """Circular convolution: the tail of the end is already sounding at the start."""
    ir = _IRS.setdefault(kind, make_ir(kind))
    n = x.shape[1]
    h = np.zeros((2, n))
    for c in range(2):
        ring_add(h[c], ir[c], 0)
    return np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(h), n) * wet


def ring(fn, x: np.ndarray) -> np.ndarray:
    """Run a stateful process (filter, compressor) as if the loop had been playing for ever."""
    n = x.shape[-1]
    return fn(np.concatenate([x, x], axis=-1))[..., n:]


# ── Dynamics ──

def limiter(x: np.ndarray, ceiling_db: float = -1.5, look: float = 0.004, release: float = 0.09) -> np.ndarray:
    """Look-ahead brick wall. Stereo linked."""
    c = db(ceiling_db)
    peak = np.max(np.abs(x), axis=0) if x.ndim == 2 else np.abs(x)
    need = np.minimum(1, c / np.maximum(peak, 1e-9))
    if need.min() >= 1:
        return x
    n = seconds(look)
    # Smallest gain within ± the look-ahead: whatever is averaged below can never let a peak through.
    held = minimum_filter1d(need, 2 * n + 1, mode='nearest')
    step = 16
    coarse = np.minimum.reduceat(held, np.arange(0, len(held), step))
    k = 1 - np.exp(-step / (release * SR))
    env = np.empty_like(coarse)
    g = 1.0
    for i, v in enumerate(coarse):
        g = v if v < g else g + (v - g) * k
        env[i] = g
    gain = np.minimum(np.interp(np.arange(len(held)), np.arange(len(env)) * step, env), held)
    w = np.hanning(n + 3)[1:-1]
    gain = signal.fftconvolve(np.pad(gain, n, mode='edge'), w / w.sum(), mode='same')[n:-n]
    return np.clip(x * gain, -c, c)


def compress(x: np.ndarray, threshold_db: float, ratio: float, attack: float, release: float) -> np.ndarray:
    """Smooth stereo-linked bus compressor working on 1 ms blocks."""
    step = seconds(0.001)
    m = np.max(np.abs(x), axis=0) if x.ndim == 2 else np.abs(x)
    pad = (-len(m)) % step
    level = 20 * np.log10(np.pad(m, (0, pad)).reshape(-1, step).max(1) + 1e-9)
    over = np.maximum(0, level - threshold_db) * (1 - 1 / ratio)
    a, r = 1 - np.exp(-0.001 / attack), 1 - np.exp(-0.001 / release)
    g = 0.0
    env = np.empty_like(over)
    for i, v in enumerate(over):
        g += (v - g) * (a if v > g else r)
        env[i] = g
    gain = np.interp(np.arange(len(m)), (np.arange(len(env)) + 0.5) * step, 10 ** (-env / 20))
    return x * gain


# ── Measurement (ITU-R BS.1770-4) ──

def _k_weight(x: np.ndarray) -> np.ndarray:
    b1, a1 = [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585]
    b2, a2 = [1.0, -2.0, 1.0], [1, -1.99004745483398, 0.99007225036621]
    return signal.lfilter(b2, a2, signal.lfilter(b1, a1, x))


def lufs(x: np.ndarray, gated: bool = True) -> float:
    """Integrated loudness. Short sounds are measured ungated over their own length."""
    s = np.atleast_2d(x)
    if s.shape[0] == 1:
        s = np.vstack([s, s])
    k = _k_weight(s)
    n, hop = seconds(0.4), seconds(0.1)
    if not gated or s.shape[1] < n * 2:
        return float(-0.691 + 10 * np.log10(np.sum(np.mean(k ** 2, axis=1)) + 1e-12))
    csum = np.concatenate([np.zeros((2, 1)), np.cumsum(k ** 2, axis=1)], axis=1)
    starts = np.arange(0, s.shape[1] - n + 1, hop)
    z = (csum[:, starts + n] - csum[:, starts]).sum(0) / n
    loud = -0.691 + 10 * np.log10(z + 1e-12)
    keep = loud > -70
    if not keep.any():
        return -70.0
    gate = -0.691 + 10 * np.log10(z[keep].mean()) - 10
    keep &= loud > gate
    return float(-0.691 + 10 * np.log10(z[keep].mean()))


def momentary(x: np.ndarray) -> float:
    """Loudest 100 ms, K-weighted: how loud a hit feels."""
    s = np.atleast_2d(x)
    if s.shape[0] == 1:
        s = np.vstack([s, s])
    k = np.pad(_k_weight(s), ((0, 0), (0, seconds(0.1))))
    c = np.concatenate([np.zeros((2, 1)), np.cumsum(k ** 2, axis=1)], axis=1)
    n = seconds(0.1)
    return float(-0.691 + 10 * np.log10(((c[:, n:] - c[:, :-n]).sum(0) / n).max() + 1e-12))


def true_peak(x: np.ndarray) -> float:
    """4× oversampled peak in dBTP."""
    up = signal.resample_poly(np.atleast_2d(x), 4, 1, axis=1)
    return float(20 * np.log10(np.abs(up).max() + 1e-12))
