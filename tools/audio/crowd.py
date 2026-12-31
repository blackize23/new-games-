"""The stands: thousands of synthetic people. Every sound starts from single voices (glottal pulses through vowel formants),
then a mid layer of dozens and finally a far layer of thousands made by scattering that mid layer in time and space."""
from __future__ import annotations

import numpy as np
from scipy import signal

from dsp import (SR, TAU, bandpass, compress, db, decay, fade, highpass, limiter, lowpass, noise, peak_eq, points, resonator, reverb, ring,
                 ring_add, ring_reverb, seconds, stereo, timeline)

# Formants (Hz) of an adult male calling out; other voices scale them.
VOWELS = {
    'a': (790, 1220, 2600, 3500, 4500), 'o': (520, 900, 2500, 3400, 4400), 'u': (360, 760, 2300, 3300, 4300),
    'e': (570, 1850, 2560, 3500, 4500), 'i': (330, 2240, 2950, 3600, 4600), 'x': (610, 1380, 2500, 3500, 4500),
}
BANDWIDTHS = (95, 110, 160, 230, 320)
E3 = 164.81


def tract(src: np.ndarray, vowel: str, size: float, bright: float) -> np.ndarray:
    """Vocal tract as a cascade of formants. `size` below 1 is a longer tract, above 1 a shorter one."""
    y = src
    for f, bw in zip(VOWELS[vowel], BANDWIDTHS):
        r = np.exp(-np.pi * bw * (1.15 if f < 1000 else 1.0) / SR)
        w = TAU * min(f * size, 11000) / SR
        a = [1, -2 * r * np.cos(w), r * r]
        y = signal.lfilter([sum(a)], a, y)
    # The mouth of somebody shouting radiates the high end far better than the cascade predicts.
    return y + highpass(y, 1900, 2) * bright


def wander(n: int, step: int, rng: np.random.Generator) -> np.ndarray:
    """Random line with a new value every `step` samples."""
    return np.interp(np.arange(n) / step, np.arange(n // step + 2), rng.standard_normal(n // step + 2))


def voice(f0: np.ndarray, mouth: dict[str, np.ndarray], rng: np.random.Generator, size: float = 1.0, effort: float = 0.7, breath: float = 0.12) -> np.ndarray:
    """One person. `f0` is the pitch curve in Hz, `mouth` the weight of each vowel over time (or a scalar)."""
    n = len(f0)
    # Micro-instability of real vocal folds: slow drift plus fast jitter, stronger when shouting.
    drift = wander(n, 4800, rng) * 0.012
    jitter = wander(n, 240, rng) * (0.004 + 0.012 * effort)
    phase = (np.cumsum(f0 * (1 + drift + jitter)) / SR + rng.random()) % 1.0
    tp, tn = 0.42 - 0.12 * effort, 0.18 - 0.09 * effort
    flow = np.where(phase < tp, 0.5 - 0.5 * np.cos(np.pi * phase / tp), np.where(phase < tp + tn, np.cos(0.5 * np.pi * (phase - tp) / tn), 0.0))
    src = np.diff(flow, prepend=flow[0]) * SR / 6000
    src += rng.standard_normal(n) * (0.25 + flow) * breath
    out = np.zeros(n)
    for v, w in mouth.items():
        out += tract(src, v, size, 1.2 + 5.5 * effort) * w
    # Spit and air of a forced voice, chopped by the folds: what makes it a throat and not an organ pipe.
    out += bandpass(rng.standard_normal(n), 2600, 9500) * (0.15 + flow) * np.sqrt(np.mean(out ** 2)) * breath * 1.3
    return out / (np.sqrt(np.mean(out ** 2)) + 1e-9) * 0.1


def person(rng: np.random.Generator, women: float = 0.3) -> tuple[bool, float]:
    """Sex and tract size of a random supporter."""
    f = rng.random() < women
    return f, float(rng.normal(1.17 if f else 1.0, 0.045))


def shout(kind: str, rng: np.random.Generator, dur: float) -> np.ndarray:
    """A single call with its own contour. Kinds: yeah, gol, woo, wey, ooh, aww, boo."""
    f, size = person(rng)
    t = timeline(dur)
    k = t / dur
    if kind == 'woo':
        base = rng.uniform(430, 640) * (1.15 if f else 1)
        f0 = base * (1 + 0.32 * np.sin(np.pi * np.clip(k * 1.1, 0, 1)) ** 0.7)
        mouth = {'u': 1.0}
        env = points(dur, (0, 0), (0.06, 1), (dur * 0.7, 0.8), (dur, 0))
        return voice(f0, mouth, rng, size, 0.35, 0.05) * env
    if kind == 'wey':
        # The cheer for somebody else's bad luck: up, held on an open E, and thrown away.
        base = 290 * rng.lognormal(0, 0.12) * (1.5 if f else 1)
        f0 = base * points(dur, (0, 0.7), (0.16, 1.12), (dur * 0.7, 1.18), (dur, 0.72))
        m = points(dur, (0, 0), (0.14, 1), (dur, 1))
        i = points(dur, (0, 0), (dur * 0.55, 0), (dur * 0.85, 0.8), (dur, 1))
        env = points(dur, (0, 0), (0.06, 1), (dur * 0.75, 0.9), (dur, 0))
        return voice(f0, {'u': 1 - m, 'e': m * (1 - i), 'i': i * 0.8}, rng, size, 0.8, 0.12) * env
    top = {'yeah': 330, 'gol': 300, 'ooh': 270, 'aww': 235, 'boo': 150}[kind] * rng.lognormal(0, 0.13) * (1.5 if f else 1)
    if kind in ('yeah', 'gol'):
        rise = rng.uniform(0.07, 0.2)
        f0 = top * points(dur, (0, 0.62), (rise, 1), (dur * rng.uniform(0.45, 0.7), rng.uniform(0.93, 1.02)), (dur, 0.66))
        env = points(dur, (0, 0), (rng.uniform(0.03, 0.09), 1), (dur * 0.6, 0.85), (dur, 0))
        if kind == 'yeah':
            m = points(dur, (0, 0), (0.05 + rise, 1), (dur, 1))
            mouth = {'e': 1 - m, 'a': m}
        else:
            m = points(dur, (0, 0.2), (rise, 1), (dur, 0.85))
            mouth = {'u': 1 - m, 'o': m * 0.75, 'a': m * 0.25}
        # Slow vibrato of a throat at its limit.
        f0 = f0 * (1 + 0.012 * np.sin(TAU * rng.uniform(4.5, 6.5) * t + rng.uniform(0, 6)) * np.clip(t / 0.5, 0, 1))
        return voice(f0, mouth, rng, size, rng.uniform(0.75, 1), 0.16) * env
    if kind == 'ooh':
        f0 = top * points(dur, (0, 0.85), (0.14, 1.12), (dur * 0.5, 0.92), (dur, 0.6))
        m = points(dur, (0, 0.2), (0.12, 1), (dur * 0.45, 0.7), (dur, 0))
        env = points(dur, (0, 0), (0.05, 1), (dur * 0.4, 0.8), (dur, 0))
        return voice(f0, {'u': 1 - m, 'o': m}, rng, size, 0.6, 0.14) * env
    if kind == 'aww':
        f0 = top * points(dur, (0, 0.95), (0.18, 1.1), (dur * 0.55, 0.74), (dur, 0.5))
        m = points(dur, (0, 0.8), (0.2, 1), (dur * 0.6, 0.25), (dur, 0))
        env = points(dur, (0, 0), (0.09, 1), (dur * 0.45, 0.72), (dur, 0))
        return voice(f0, {'o': m * 0.6 + 0.15, 'a': m * 0.4, 'u': 1 - m}, rng, size, 0.45, 0.22) * env
    f0 = top * points(dur, (0, 0.9), (0.2, 1.05), (dur * 0.7, 0.98), (dur, 0.72))
    env = points(dur, (0, 0), (0.15, 1), (dur * 0.7, 0.9), (dur, 0))
    return voice(f0, {'u': 0.75, 'o': 0.25}, rng, size, 0.62, 0.12) * env


def finger_whistle(rng: np.random.Generator) -> np.ndarray:
    """Two fingers in the mouth: a narrow tone that slides, with spit in it."""
    dur = rng.uniform(0.45, 1.3)
    f = rng.uniform(1700, 3100)
    shape = [(0, 0.8), (0.08, 1.0), (dur * 0.55, rng.uniform(1.0, 1.22)), (dur, rng.uniform(0.62, 0.95))]
    curve = f * points(dur, *shape) * (1 + 0.006 * np.sin(TAU * rng.uniform(6, 11) * timeline(dur)))
    tone = np.sin(TAU * np.cumsum(curve) / SR)
    tone += 0.12 * np.sin(2 * TAU * np.cumsum(curve) / SR)
    air = bandpass(rng.standard_normal(len(tone)), f * 0.8, f * 1.4) * 0.22
    return (tone + air) * points(dur, (0, 0), (0.05, 1), (dur * 0.75, 0.75), (dur, 0)) * 0.1


def clap(rng: np.random.Generator) -> np.ndarray:
    """Two hands: cupped or flat."""
    f = rng.uniform(850, 2100)
    x = rng.standard_normal(seconds(0.045)) * decay(0.045, rng.uniform(0.0035, 0.008), 0.0004)
    return (resonator(x, f, 420) * 2.4 + bandpass(x, 1800, 7000) * 0.35) * 0.5


# ── From a few to thousands ──

def shift(x: np.ndarray, ratio: float) -> np.ndarray:
    """Another body from the same recording: resample by a few percent."""
    n = int(len(x) / ratio)
    return np.interp(np.arange(n) * ratio, np.arange(len(x)), x)


def place(out: np.ndarray, bank: list[np.ndarray], count: int, at, rng: np.random.Generator, spread: float = 1.0, near: float = 1.0, far: float = 0.25, wrap: bool = False) -> None:
    """Drop `count` people from the bank into the stereo buffer. `at()` returns a start time in seconds."""
    for _ in range(count):
        x = shift(bank[rng.integers(len(bank))], rng.uniform(0.93, 1.08))
        g = np.exp(rng.uniform(np.log(far), np.log(near)))
        s = stereo(x, float(np.clip(rng.normal(0, 0.55) * spread, -1, 1))) * g
        i = seconds(max(0.0, at()))
        if wrap:
            ring_add(out, s, i)
        elif i < out.shape[1]:
            e = min(out.shape[1], i + s.shape[1])
            out[:, i:e] += s[:, :e - i]


def multiply(x: np.ndarray, copies: int, spread: float, rng: np.random.Generator, wrap: bool = False) -> np.ndarray:
    """Thousands from dozens: convolve with sparse impulses, different in each ear, so no two seats sound together."""
    n = x.shape[1]
    m = seconds(spread)
    mono = x.mean(0)
    out = np.zeros((2, n))
    for c in range(2):
        h = np.zeros(m)
        idx = (rng.beta(1.3, 2.6, copies) * (m - 1)).astype(int)
        np.add.at(h, idx, rng.choice((-1.0, 1.0), copies) * rng.lognormal(0, 0.4, copies))
        h /= np.sqrt(np.sum(h ** 2))
        if wrap:
            H = np.zeros(n)
            ring_add(H, h, 0)
            out[c] = np.fft.irfft(np.fft.rfft(mono) * np.fft.rfft(H), n)
        else:
            out[c] = signal.fftconvolve(mono, h)[:n]
    # Distance eats the top.
    return np.stack([lowpass(out[c], 4200, 1) for c in range(2)]) if not wrap else ring(lambda y: np.stack([lowpass(y[c], 4200, 1) for c in range(2)]), out)


def breathing(n: int, rng: np.random.Generator) -> np.ndarray:
    """Slow periodic excitement of the two sides of the ground, about -1..1, 0.1 to 1 Hz."""
    t = np.arange(n) / n
    return np.stack([sum(np.sin(TAU * (k * t + rng.random())) / np.sqrt(k) for k in range(2, 14)) / 4 for _ in range(2)])


def rumble(n: int, rng: np.random.Generator) -> np.ndarray:
    """Feet on a terrace and the air of a full bowl."""
    return np.stack([bandpass(noise(n, rng, -6), 38, 150) for _ in range(2)])


def rms(x: np.ndarray) -> float:
    return float(np.sqrt(np.mean(x ** 2)) + 1e-12)


def layer(x: np.ndarray, level: float) -> np.ndarray:
    """Scale to an RMS level so layers are balanced by intent, not by accident."""
    return x / rms(x) * level


def finish_hit(x: np.ndarray, target_db: float, tail: float = 0.8) -> np.ndarray:
    y = np.stack([highpass(x[c], 45) for c in range(2)])
    y = compress(y / np.abs(y).max(), -9, 2.2, 0.02, 0.18)
    return fade(limiter(y / np.abs(y).max() * db(target_db + 3), target_db, release=0.12), 0.002, tail)


# ── One-shots ──

def goal(variant: int) -> np.ndarray:
    """The eruption: a wall in a tenth of a second, two waves, applause rising while it settles."""
    rng = np.random.default_rng(100 + variant)
    dur = 5.6
    n = seconds(dur)
    kinds = ['yeah'] * 15 + ['gol'] * 15 + ['woo'] * 6
    bank = [shout(k, rng, rng.uniform(1.1, 2.9)) for k in kinds]
    mid = np.zeros((2, n))
    # First wave: everybody at once, the fastest already on their feet.
    place(mid, bank, 150, lambda: rng.gamma(1.6, 0.055), rng, far=0.3)
    place(mid, bank, 110, lambda: 0.7 + rng.gamma(2.0, 0.55), rng, near=0.8, far=0.2)
    place(mid, bank[30:], 14, lambda: rng.uniform(0.5, 3.2), rng, near=0.7, far=0.25)
    crowd = multiply(mid, 420, 0.24, rng)
    near = np.zeros((2, n))
    place(near, bank, 13, lambda: rng.uniform(0.0, 0.16), rng, spread=1.5, near=1.0, far=0.5)
    place(near, bank, 12, lambda: rng.uniform(0.6, 3.0), rng, spread=1.6, near=0.7, far=0.3)
    whistles = np.zeros((2, n))
    place(whistles, [finger_whistle(rng) for _ in range(8)], 16, lambda: 0.3 + rng.gamma(2, 0.7), rng, near=0.8, far=0.15)
    hands = np.zeros((2, n))
    place(hands, [clap(rng) for _ in range(24)], 900, lambda: 0.8 + rng.beta(1.8, 1.6) * 4.6, rng, near=1, far=0.2)
    swell = points(dur, (0, 0.0), (0.05, 0.75), (0.22, 1.0), (0.9, 0.86), (1.5, 0.98), (2.6, 0.7), (4.2, 0.34), (dur, 0.12))
    low = rumble(n, rng) * points(dur, (0, 0), (0.12, 1), (0.8, 0.6), (3, 0.22), (dur, 0.03))
    x = (layer(mid, 0.8) + layer(crowd, 0.8) * swell * 1.15 + layer(near, 0.98)) * swell ** 0.35
    x += layer(whistles, 0.09) + layer(hands, 0.17) * points(dur, (0, 0), (1.2, 0.25), (3, 1), (dur, 0.5)) + layer(low, 0.5)
    x = np.stack([peak_eq(peak_eq(x[c], 1150, 2.5, 0.8), 260, -2.0, 0.9) for c in range(2)])
    return finish_hit(reverb(x, 'stadium', 0.5)[:, :n], -2.2, 1.6)


def groan(variant: int) -> np.ndarray:
    """Ohhh… : pitch and mouths falling together, then a sigh."""
    rng = np.random.default_rng(200 + variant)
    dur = 3.4
    n = seconds(dur)
    bank = [shout('aww', rng, rng.uniform(1.1, 2.2)) for _ in range(30)]
    mid = np.zeros((2, n))
    place(mid, bank, 130, lambda: 0.02 + rng.gamma(2.2, 0.06), rng, far=0.3)
    place(mid, bank, 24, lambda: rng.uniform(0.7, 1.6), rng, near=0.35, far=0.12)
    near = np.zeros((2, n))
    place(near, bank, 9, lambda: rng.uniform(0.02, 0.3), rng, spread=1.6, near=1, far=0.45)
    crowd = multiply(mid, 360, 0.22, rng)
    swell = points(dur, (0, 0), (0.18, 1), (0.8, 0.85), (1.9, 0.35), (dur, 0.05))
    x = layer(mid, 0.7) + layer(crowd, 0.75) * swell + layer(near, 0.42)
    return finish_hit(reverb(x, 'stadium', 0.5)[:, :n], -3, 1.2)


def ooh(variant: int) -> np.ndarray:
    """Near miss or woodwork: a sharp collective intake turned into an OOOH."""
    rng = np.random.default_rng(300 + variant)
    dur = 2.3
    n = seconds(dur)
    bank = [shout('ooh', rng, rng.uniform(0.7, 1.4)) for _ in range(30)]
    mid = np.zeros((2, n))
    place(mid, bank, 150, lambda: rng.gamma(1.8, 0.035), rng, far=0.3)
    near = np.zeros((2, n))
    place(near, bank, 9, lambda: rng.uniform(0.0, 0.14), rng, spread=1.6, near=1, far=0.4)
    x = layer(mid, 0.7) + layer(multiply(mid, 360, 0.16, rng), 0.75) + layer(near, 0.42)
    return finish_hit(reverb(x, 'stadium', 0.5)[:, :n], -2.5, 0.9)


def save(variant: int) -> np.ndarray:
    """OOOH that finds out it was a save and turns into a roar with applause."""
    rng = np.random.default_rng(400 + variant)
    dur = 4.4
    n = seconds(dur)
    first = [shout('ooh', rng, rng.uniform(0.6, 1.0)) for _ in range(22)]
    then = [shout(k, rng, rng.uniform(0.9, 2.1)) for k in ['yeah'] * 18 + ['gol'] * 4 + ['woo'] * 4]
    a, b, near = np.zeros((2, n)), np.zeros((2, n)), np.zeros((2, n))
    place(a, first, 120, lambda: rng.gamma(1.7, 0.035), rng, far=0.3)
    place(b, then, 150, lambda: 0.28 + rng.gamma(2.2, 0.11), rng, far=0.3)
    place(b, then, 50, lambda: 1.2 + rng.gamma(2, 0.4), rng, near=0.6, far=0.2)
    place(near, first, 6, lambda: rng.uniform(0, 0.12), rng, spread=1.6, near=1, far=0.4)
    place(near, then, 11, lambda: rng.uniform(0.35, 1.7), rng, spread=1.6, near=1, far=0.4)
    hands = np.zeros((2, n))
    place(hands, [clap(rng) for _ in range(24)], 1000, lambda: 0.6 + rng.beta(1.5, 1.8) * 3.8, rng, near=1, far=0.2)
    swell = points(dur, (0, 0), (0.1, 0.7), (0.35, 0.72), (0.75, 1), (1.9, 0.75), (3.2, 0.32), (dur, 0.08))
    x = layer(a, 0.38) + layer(b, 0.62) + layer(multiply(a + b, 400, 0.2, rng), 0.75) * swell + layer(near, 0.45)
    x += layer(hands, 0.24) * points(dur, (0, 0), (0.8, 0.4), (2, 1), (dur, 0.5))
    return finish_hit(reverb(x, 'stadium', 0.5)[:, :n], -2, 1.4)


def sigh(variant: int) -> np.ndarray:
    """Wide: tss… ah. Air through teeth, a short low syllable, hands falling on knees. It is over before a groan has begun."""
    rng = np.random.default_rng(440 + variant)
    dur = 1.7
    n = seconds(dur)
    teeth = np.zeros((2, n))
    for _ in range(60):
        d = rng.uniform(0.22, 0.42)
        x = bandpass(noise(seconds(d), rng, -1), 2600, 7600) * points(d, (0, 0), (0.05, 1), (d * 0.6, 0.5), (d, 0))
        i = seconds(rng.gamma(1.6, 0.03))
        teeth[:, i:i + len(x)] += stereo(x, float(np.clip(rng.normal(0, 0.6), -1, 1))) * rng.uniform(0.2, 1)
    bank = [shout('aww', rng, rng.uniform(0.5, 0.85)) for _ in range(26)]
    mid, near = np.zeros((2, n)), np.zeros((2, n))
    place(mid, bank, 110, lambda: 0.14 + rng.gamma(2, 0.045), rng, far=0.3)
    place(near, bank, 6, lambda: rng.uniform(0.12, 0.3), rng, spread=1.6, near=1, far=0.45)
    slap = np.zeros((2, n))
    place(slap, [clap(rng) for _ in range(10)], 60, lambda: 0.5 + rng.gamma(2, 0.09), rng, near=0.8, far=0.15)
    x = layer(teeth, 0.5) * points(dur, (0, 1), (0.6, 0.6), (dur, 0)) + layer(mid, 0.55) + layer(multiply(mid, 300, 0.16, rng), 0.45) + layer(near, 0.36) + layer(slap, 0.1)
    return finish_hit(reverb(x, 'stadium', 0.4)[:, :n], -4, 0.7)


def relief(variant: int) -> np.ndarray:
    """The visitors miss: WEEEY! Bright, together, amused; whistles and hands, and gone. Nobody could take it for a goal."""
    rng = np.random.default_rng(460 + variant)
    dur = 3.0
    n = seconds(dur)
    bank = [shout('wey', rng, rng.uniform(0.75, 1.25)) for _ in range(30)]
    mid, near = np.zeros((2, n)), np.zeros((2, n))
    place(mid, bank, 170, lambda: 0.05 + rng.gamma(1.8, 0.05), rng, far=0.3)
    place(near, bank, 10, lambda: rng.uniform(0.02, 0.22), rng, spread=1.6, near=1, far=0.45)
    whistles = np.zeros((2, n))
    place(whistles, [finger_whistle(rng) for _ in range(10)], 24, lambda: 0.35 + rng.gamma(2, 0.35), rng, near=0.9, far=0.2)
    hands = np.zeros((2, n))
    place(hands, [clap(rng) for _ in range(24)], 620, lambda: 0.7 + rng.beta(1.4, 1.8) * 2.2, rng, near=1, far=0.2)
    env = points(dur, (0, 0), (0.12, 1), (1.0, 0.8), (1.6, 0.25), (dur, 0.03))
    x = (layer(mid, 0.7) + layer(multiply(mid, 320, 0.16, rng), 0.5) + layer(near, 0.5)) * env ** 0.4 + layer(whistles, 0.2) + layer(hands, 0.26) * points(dur, (0, 0), (1, 0.7), (1.8, 1), (dur, 0.1))
    return finish_hit(reverb(x, 'stadium', 0.4)[:, :n], -3, 1.0)


def wow(variant: int) -> np.ndarray:
    """On top of the roar for a ball in the top corner: high voices and fingers that cannot believe it."""
    rng = np.random.default_rng(480 + variant)
    dur = 2.6
    n = seconds(dur)
    bank = [shout('woo', rng, rng.uniform(0.9, 1.9)) for _ in range(26)]
    mid, near, whistles = np.zeros((2, n)), np.zeros((2, n)), np.zeros((2, n))
    place(mid, bank, 90, lambda: rng.gamma(2, 0.09), rng, far=0.3)
    place(near, bank, 9, lambda: rng.uniform(0, 0.7), rng, spread=1.7, near=1, far=0.45)
    place(whistles, [finger_whistle(rng) for _ in range(12)], 34, lambda: 0.1 + rng.gamma(2, 0.4), rng, near=1, far=0.2)
    x = layer(mid, 0.6) + layer(near, 0.55) + layer(whistles, 0.42)
    return finish_hit(reverb(x * points(dur, (0, 0.6), (0.2, 1), (1.4, 0.7), (dur, 0)), 'stadium', 0.4)[:, :n], -4, 0.9)


def swell(variant: int) -> np.ndarray:
    """The run-up: ooooOOOOH, pitch and mouths opening until the strike cuts it."""
    rng = np.random.default_rng(500 + variant)
    dur = 3.4
    n = seconds(dur)
    bank = []
    for _ in range(34):
        f, size = person(rng)
        top = rng.normal(262, 26) * (1.45 if f else 1)
        m = points(dur, (0, 0), (1.5, 0.35), (2.6, 1), (dur, 1))
        f0 = top * points(dur, (0, 0.52), (1.4, 0.72), (2.6, 1), (dur, 1.03))
        env = points(dur, (0, 0), (0.5, 0.35), (1.6, 0.6), (2.6, 1), (3.0, 0.95), (dur, 0))
        bank.append(voice(f0, {'u': 1 - m, 'o': m * 0.7, 'a': m * 0.3}, rng, size, 0.6, 0.14) * env)
    mid = np.zeros((2, n))
    place(mid, bank, 110, lambda: rng.gamma(1.6, 0.05), rng, far=0.35)
    hands = np.zeros((2, n))
    place(hands, [clap(rng) for _ in range(16)], 700, lambda: rng.beta(2.4, 1.1) * dur, rng, near=0.9, far=0.2)
    low = rumble(n, rng) * points(dur, (0, 0), (2.6, 1), (dur, 0.6))
    x = layer(mid, 0.6) + layer(multiply(mid, 340, 0.2, rng), 0.7) + layer(hands, 0.13) + layer(low, 0.25)
    return finish_hit(reverb(x, 'stadium', 0.45)[:, :n], -3, 0.5)


def gasp(variant: int) -> np.ndarray:
    """The whole ground breathes in while the boot comes down, and keeps the air. It ends where the strike begins."""
    rng = np.random.default_rng(560 + variant)
    dur = 0.5
    n = seconds(dur)
    x = np.zeros((2, n))
    for _ in range(90):
        d = rng.uniform(0.2, 0.34)
        src = noise(seconds(d), rng, -1)
        size = rng.normal(1.06, 0.08)
        k = points(d, (0, 0), (d, 1))
        # Air drawn in over an open mouth: "hhha", formants rising as the throat closes.
        y = sum((resonator(src, a * size, 150 + a * 0.07) * (1 - k) + resonator(src, b * size, 150 + b * 0.07) * k) * g for a, b, g in ((560, 830, 1), (1250, 1720, 0.9), (2500, 3000, 0.5)))
        y = y * points(d, (0, 0), (d * 0.72, 1), (d, 0)) ** 1.5
        s = stereo(y, float(np.clip(rng.normal(0, 0.55), -1, 1))) * np.exp(rng.uniform(np.log(0.25), 0))
        i = seconds(max(0.0, rng.normal(0.05, 0.03)))
        e = min(n, i + s.shape[1])
        x[:, i:e] += s[:, :e - i]
    return finish_hit(reverb(x, 'stadium', 0.2)[:, :n], -6, 0.12)


def applause(variant: int) -> np.ndarray:
    """Clappers with their own tempo, near ones first, and a few cheers."""
    rng = np.random.default_rng(600 + variant)
    dur = 4.8
    n = seconds(dur)
    near, mid = np.zeros((2, n)), np.zeros((2, n))
    for i in range(60):
        rate, hand = rng.uniform(3.3, 5.2), clap(rng)
        pan, g = float(np.clip(rng.normal(0, 0.6), -1, 1)), float(np.exp(rng.uniform(np.log(0.2), 0)))
        t = rng.gamma(2, 0.18)
        stop = dur - rng.gamma(2, 0.55)
        while t < stop:
            j = seconds(t)
            s = stereo(hand, pan) * g * rng.uniform(0.7, 1.1)
            e = min(n, j + s.shape[1])
            (near if i < 14 else mid)[:, j:e] += s[:, :e - j]
            t += rng.normal(1, 0.05) / rate
    cheers = np.zeros((2, n))
    place(cheers, [shout(k, rng, rng.uniform(0.6, 1.4)) for k in ['yeah'] * 5 + ['woo'] * 4], 26, lambda: rng.uniform(0.1, 3), rng, near=0.8, far=0.15)
    x = layer(near, 0.4) + layer(mid, 0.45) + layer(multiply(mid, 260, 0.18, rng), 0.65) + layer(cheers, 0.3) + layer(multiply(cheers, 200, 0.2, rng), 0.25)
    env = points(dur, (0, 0.2), (0.6, 1), (2.6, 0.85), (dur, 0.0))
    return finish_hit(reverb(x * env, 'stadium', 0.4)[:, :n], -4, 1.4)


# ── Loops ──

# Notes of the chants, E minor pentatonic. The home call opens with the 1-1-11 motif of the game: E, E, and the leap to A.
_E, _G, _A, _B, _D = 164.81, 196.0, 220.0, 246.94, 293.66


def finish_loop(x: np.ndarray, target_lufs: float) -> np.ndarray:
    from dsp import lufs
    y = ring(lambda s: np.stack([highpass(s[c], 45) for c in range(2)]), x)
    y = ring(lambda s: compress(s / np.abs(s).max(), -14, 1.8, 0.03, 0.25), y)
    y *= db(target_lufs - lufs(np.concatenate([y, y], axis=1)))
    return ring(lambda s: limiter(s, -3), y)


def talker(rng: np.random.Generator, dur: float, rate: tuple[float, float], effort: float) -> np.ndarray:
    """Somebody talking: syllables at 3–6 Hz, sentence melody, pauses for breath."""
    f, size = person(rng, 0.35)
    n = seconds(dur)
    base = rng.normal(205, 18) if f else rng.normal(122, 14)
    base *= 1 + 0.35 * effort
    kinds = list('aoeix')
    weights = {v: np.zeros(n) for v in kinds}
    env, hiss, tune = np.zeros(n), np.zeros(n), np.ones(n)
    speed = rng.uniform(*rate)
    t = rng.uniform(-0.6, 0.3)
    while t < dur:
        syllables = rng.integers(4, 14)
        for s in range(syllables):
            d = rng.lognormal(np.log(1 / speed), 0.22)
            i, j = max(0, seconds(t)), min(n, seconds(t + d))
            if j - i > 200:
                k = np.linspace(0, 1, j - i)
                env[i:j] = np.sin(np.pi * k ** 0.7) ** 0.8 * rng.uniform(0.55, 1)
                weights[kinds[rng.integers(5)]][i:j] = 1
                tune[i:j] = 1 + 0.16 * (1 - s / syllables) + rng.normal(0, 0.06) + 0.08 * np.sin(np.pi * k)
                if rng.random() < 0.45:
                    c = min(j, i + seconds(rng.uniform(0.03, 0.08)))
                    hiss[i:c] = rng.uniform(0.4, 1) * np.hanning(c - i)
            t += d
        t += rng.gamma(1.6, 0.35 * (1.4 - effort))
    w = np.hanning(960)
    w /= w.sum()
    smooth = {v: signal.fftconvolve(x, w, mode='same') for v, x in weights.items()}
    x = voice(base * signal.fftconvolve(tune, w, mode='same'), smooth, rng, size, 0.35 + 0.4 * effort, 0.08) * env
    return x + bandpass(rng.standard_normal(n), 2800, 7500) * hiss * 0.018


def seats(x: np.ndarray, rng: np.random.Generator, copies: int = 7) -> np.ndarray:
    """A few rows further back: the same people again, later, darker and in other places. Unlike `multiply` it keeps syllables
    and vowels: every copy arrives whole, where five hundred random echoes only leave the colour of a voice."""
    n = x.shape[1]
    out = np.zeros((2, n))
    for _ in range(copies):
        side = rng.permutation(2)
        i = int(rng.integers(n))
        out += np.roll(x[side], i, axis=1) * rng.uniform(0.6, 1)
    return ring(lambda y: np.stack([lowpass(y[c], 2900, 1) for c in range(2)]), out)


def far_song(dur: float, rng: np.random.Generator) -> np.ndarray:
    """A section on the other side of the ground that starts a song, claps to it, and lets it go: vowels on a tune, no words."""
    n = seconds(dur)
    tune = [(0, 1.4, _B), (1.5, .4, _A), (2, 1.8, _G), (4, 1.4, _A), (5.5, .4, _G), (6, 1.8, _E),
            (12, 1.4, _B), (13.5, .4, _D), (14, 1.8, _B), (16, 1.4, _A), (17.5, .4, _G), (18, 1.8, _E)]
    x = np.zeros((2, n))
    for _ in range(40):
        who = sing(tune, dur, rng, {'o': 0.75, 'a': 0.25}, 0.55)
        ring_add(x, stereo(who, float(np.clip(rng.normal(-0.45, 0.25), -1, 1))) * rng.uniform(0.3, 1), seconds(rng.gamma(2, 0.02)))
    for beat in (1, 3, 5, 7, 7.5, 13, 15, 17, 19, 19.5):
        for _ in range(26):
            ring_add(x, stereo(clap(rng), float(np.clip(rng.normal(-0.4, 0.3), -1, 1))) * rng.uniform(0.1, 0.5) * rms(x) * 9, seconds(max(0, beat * 0.6 + rng.normal(0.03, 0.02))))
    return ring(lambda y: np.stack([lowpass(y[c], 2100, 1) for c in range(2)]), x)


def base_loop() -> np.ndarray:
    """A full ground waiting: conversations near, rows of them behind, a song that starts far away, shouts, claps and a whistle. Six bars."""
    rng = np.random.default_rng(700)
    dur = 14.4
    n = seconds(dur)
    bank = [talker(rng, dur, (3.4, 5.2), rng.uniform(0.2, 0.8)) for _ in range(30)]
    mid, near = np.zeros((2, n)), np.zeros((2, n))
    place(mid, bank, 34, lambda: rng.uniform(0, dur), rng, wrap=True, far=0.15)
    place(near, bank, 6, lambda: rng.uniform(0, dur), rng, wrap=True, spread=1.6, near=1, far=0.55)
    sea = seats(mid, rng)
    calls = np.zeros((2, n))
    place(calls, [shout(k, rng, rng.uniform(0.35, 0.9)) for k in ['yeah'] * 5 + ['woo'] * 2 + ['ooh'] * 3], 30, lambda: rng.uniform(0, dur), rng, wrap=True, spread=1.4, near=0.9, far=0.15)
    place(calls, [finger_whistle(rng) for _ in range(3)], 3, lambda: rng.uniform(0, dur), rng, wrap=True, near=0.12, far=0.05)
    place(calls, [clap(rng) for _ in range(12)], 160, lambda: rng.uniform(0, dur), rng, wrap=True, near=0.8, far=0.1)
    air = ring(lambda y: np.stack([bandpass(y[c], 60, 260) for c in range(2)]), np.stack([noise(n, rng, -4) for _ in range(2)]))
    # The sea breathes: sections light up and calm down, otherwise thousands of voices average into plain noise.
    sea *= 1 + 0.3 * breathing(n, rng)
    song = far_song(dur, rng)
    # Half a dozen people carry the sound and the rest stand behind them: with everybody equally loud, voices average into noise.
    x = layer(mid, 0.28) + layer(sea, 0.16) + layer(near, 1.0) + layer(calls, 0.6) + layer(air, 0.06) + layer(song, 0.7)
    return finish_loop(x + ring_reverb(x, 'stadium', 0.14), -22)


def tension_loop() -> np.ndarray:
    """Nobody sits: a held low vowel around E, quicker murmur, slow stamping that never resolves. Four bars at 100 BPM."""
    rng = np.random.default_rng(710)
    dur = 9.6
    n = seconds(dur)
    bank = [talker(rng, dur, (4.6, 6.2), rng.uniform(0.5, 1)) for _ in range(26)]
    mid = np.zeros((2, n))
    place(mid, bank, 60, lambda: rng.uniform(0, dur), rng, wrap=True, far=0.15)
    calls = np.zeros((2, n))
    place(calls, [shout(k, rng, rng.uniform(0.3, 0.7)) for k in ['yeah'] * 6 + ['ooh'] * 3], 20, lambda: rng.uniform(0, dur), rng, wrap=True, spread=1.4, near=0.9, far=0.15)
    hums = []
    for i in range(24):
        f, size = person(rng, 0.25)
        d = rng.uniform(3.2, 5.4)
        note = E3 / 2 * [1, 1.5, 2, 2, 2.119][i % 5] * (1.5 if f else 1) * 2 ** (rng.normal(0, 25) / 1200)
        hums.append(voice(np.full(seconds(d), note), {'u': 0.8, 'o': 0.2}, rng, size, 0.25, 0.16) * points(d, (0, 0), (d * 0.45, 1), (d, 0)))
    hum = np.zeros((2, n))
    place(hum, hums, 90, lambda: rng.uniform(0, dur), rng, wrap=True, far=0.4)
    feet = np.zeros((2, n))
    for beat in range(16):
        for _ in range(26):
            t = timeline(0.3)
            thud = np.sin(TAU * rng.uniform(52, 88) * t) * np.exp(-t / 0.05) + bandpass(rng.standard_normal(len(t)), 120, 700) * np.exp(-t / 0.018) * 0.5
            ring_add(feet, stereo(thud, rng.uniform(-0.9, 0.9)) * rng.uniform(0.3, 1) * (1 if beat % 2 == 0 else 0.55), seconds(beat * 0.6 + rng.normal(0.02, 0.022)))
    x = layer(mid, 0.55) + layer(multiply(mid, 420, 0.4, rng, wrap=True) * (1 + 0.3 * breathing(n, rng)), 0.42) + layer(calls, 0.26) + layer(hum, 0.45) + layer(multiply(hum, 300, 0.3, rng, wrap=True), 0.45) + layer(feet, 0.4)
    return finish_loop(x + ring_reverb(x, 'stadium', 0.45), -22)


def jeer_loop() -> np.ndarray:
    """Whistles and boos for whoever dares to shoot in front of the home end."""
    rng = np.random.default_rng(720)
    dur = 9.6
    n = seconds(dur)
    boos = [shout('boo', rng, rng.uniform(1.4, 3.0)) for _ in range(30)]
    mid = np.zeros((2, n))
    place(mid, boos, 120, lambda: rng.uniform(0, dur), rng, wrap=True, far=0.12)
    whistles = np.zeros((2, n))
    place(whistles, [finger_whistle(rng) for _ in range(20)], 95, lambda: rng.uniform(0, dur), rng, wrap=True, spread=1.3, near=0.9, far=0.12)
    x = layer(mid, 0.65) + layer(multiply(mid, 420, 0.4, rng, wrap=True) * (1 + 0.3 * breathing(n, rng)), 0.5) + layer(whistles, 0.26) + layer(multiply(whistles, 60, 0.3, rng, wrap=True), 0.12)
    return finish_loop(x + ring_reverb(x, 'stadium', 0.5), -22)


def sing(notes: list[tuple[float, float, float]], dur: float, rng: np.random.Generator, vowel: dict[str, float], effort: float) -> np.ndarray:
    """One supporter singing (start beat, length in beats, frequency) at 100 BPM, late and slightly out of tune like everyone."""
    f, size = person(rng, 0.28)
    n = seconds(dur + 0.6)
    late, tune = rng.normal(0.03, 0.03), 2 ** (rng.normal(-6, 24) / 1200) * (2 if f else 1)
    f0, env = np.full(n, notes[0][2] * tune), np.zeros(n)
    for start, length, freq in notes:
        i = max(0, seconds(start * 0.6 + late + rng.normal(0, 0.012)))
        d = length * 0.6 * rng.uniform(0.86, 0.96)
        j = min(n, i + seconds(d))
        t = np.arange(n - i) / SR
        f0[i:] = freq * tune * 2 ** (-rng.uniform(40, 160) / 1200 * np.exp(-t / 0.05))
        k = np.arange(j - i) / SR
        env[i:j] = np.clip(k / 0.035, 0, 1) * np.clip((d - k) / 0.06, 0, 1) * (0.82 + 0.18 * np.exp(-k / 0.15))
    return voice(f0, vowel, rng, size, effort, 0.14) * env


def terrace_drum(rng: np.random.Generator, hard: float) -> np.ndarray:
    """The big drum of the home end."""
    t = timeline(0.9)
    f = 62 + 46 * np.exp(-t / 0.03)
    skin = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / 0.17) + 0.45 * np.sin(TAU * 1.59 * np.cumsum(f) / SR) * np.exp(-t / 0.08)
    beater = bandpass(rng.standard_normal(len(t)), 300, 2600) * np.exp(-t / 0.008)
    return (skin + beater * 0.8) * hard


def chant(notes: list[tuple[float, float, float]], bars: int, booms: list[float], claps: list[float], vowel: dict[str, float], seed: int, effort: float) -> np.ndarray:
    """Terrace singing over drum and hand-claps; loops on the bar grid of the match music."""
    rng = np.random.default_rng(seed)
    dur = bars * 2.4
    n = seconds(dur)
    mid, near = np.zeros((2, n)), np.zeros((2, n))
    for i in range(64):
        s = stereo(sing(notes, dur, rng, vowel, effort), float(np.clip(rng.normal(0, 0.55), -1, 1))) * rng.uniform(0.4, 1)
        ring_add(near if i < 8 else mid, s, 0)
    far = multiply(mid, 260, 0.11, rng, wrap=True)
    beat = np.zeros((2, n))
    for b in range(bars):
        for at in booms:
            ring_add(beat, stereo(terrace_drum(rng, 1.0 if at == 0 else 0.75), -0.15), seconds((b * 4 + at) * 0.6 + rng.normal(0, 0.005)))
    hands = np.zeros((2, n))
    for b in range(bars):
        for at in claps:
            for _ in range(46):
                ring_add(hands, stereo(clap(rng), rng.uniform(-0.95, 0.95)) * rng.uniform(0.2, 1), seconds(max(0, (b * 4 + at) * 0.6 + rng.normal(0.012, 0.016))))
    x = layer(mid, 0.62) + layer(far, 0.6) + layer(near, 0.3) + layer(beat, 0.36) + layer(hands, 0.2)
    return finish_loop(x + ring_reverb(x, 'stadium', 0.42), -22)


def chant_home() -> np.ndarray:
    notes = [(0, 1, _E), (1, 1, _E), (2, 2, _A), (4, 1, _G), (5, .5, _A), (5.5, .5, _G), (6, 2, _E),
             (8, 1, _E), (9, 1, _E), (10, 2, _A), (12, 1, _B), (13, .5, _A), (13.5, .5, _G), (14, 2, _A),
             (16, 1, _E), (17, 1, _E), (18, 2, _A), (20, 1, _G), (21, .5, _A), (21.5, .5, _G), (22, 2, _E),
             (24, 1.5, _D), (25.5, .5, _B), (26, 2, _A), (28, 1, _G), (29, 1, _A), (30, 1.5, _E)]
    return chant(notes, 8, [0, 1, 2.5], [3, 3.5], {'o': 0.8, 'a': 0.2}, 800, 0.72)


def chant_away() -> np.ndarray:
    notes = [(0, .5, _A), (.75, .5, _A), (1.5, 1.2, _B), (4, .5, _A), (4.75, .5, _A), (5.5, 1.2, _G),
             (8, .5, _A), (8.75, .5, _A), (9.5, 1.2, _B), (12, .5, _D), (12.75, .5, _B), (13.5, 1.4, _A)]
    return chant(notes, 4, [0, .75, 1.5], [3, 3.25, 3.5], {'a': 0.75, 'e': 0.25}, 810, 0.85)


def victory_loop() -> np.ndarray:
    """After the winner: the home song at full throat inside a roar that does not stop."""
    rng = np.random.default_rng(820)
    dur = 9.6
    n = seconds(dur)
    bank = [shout(k, rng, rng.uniform(1.0, 2.6)) for k in ['yeah'] * 12 + ['gol'] * 10 + ['woo'] * 8]
    mid = np.zeros((2, n))
    place(mid, bank, 260, lambda: rng.uniform(0, dur), rng, wrap=True, far=0.25)
    whistles = np.zeros((2, n))
    place(whistles, [finger_whistle(rng) for _ in range(10)], 22, lambda: rng.uniform(0, dur), rng, wrap=True, near=0.8, far=0.15)
    notes = [(0, 1, _E), (1, 1, _E), (2, 2, _A), (4, 1, _B), (5, 1, _A), (6, 2, _B), (8, 1, _E), (9, 1, _E), (10, 2, _A), (12, 1, _D), (13, 1, _B), (14, 2, _A)]
    song = np.zeros((2, n))
    for _ in range(40):
        ring_add(song, stereo(sing(notes, dur, rng, {'o': 0.5, 'a': 0.5}, 0.85), float(np.clip(rng.normal(0, 0.6), -1, 1))) * rng.uniform(0.4, 1), 0)
    hands = np.zeros((2, n))
    for beat in range(16):
        for _ in range(40):
            ring_add(hands, stereo(clap(rng), rng.uniform(-0.95, 0.95)) * rng.uniform(0.2, 1), seconds(max(0, beat * 0.6 + rng.normal(0.012, 0.02))))
    x = layer(mid, 0.42) + layer(multiply(mid, 420, 0.4, rng, wrap=True), 0.55) + layer(song, 0.55) + layer(multiply(song, 260, 0.12, rng, wrap=True), 0.5)
    x += layer(whistles, 0.07) + layer(hands, 0.22)
    return finish_loop(x + ring_reverb(x, 'stadium', 0.42), -20)


def wind_loop() -> np.ndarray:
    """What is left of a ground that holds its breath: air over the roof, one flag far away, and its rope against the pole."""
    rng = np.random.default_rng(900)
    dur = 12.0
    n = seconds(dur)
    t = np.arange(n) / n
    gust = lambda lo, hi: 0.5 + 0.5 * sum(np.sin(TAU * (k * t + rng.random())) / np.sqrt(k) for k in range(lo, hi)) / 2.4  # noqa: E731
    slow = np.clip(gust(1, 7), 0.12, 1.2)
    air = np.zeros((2, n))
    for lo, hi, g in ((70, 260, 0.8), (260, 620, 1.0), (620, 1500, 0.5)):
        band = ring(lambda y: np.stack([bandpass(y[c], lo, hi) for c in range(2)]), np.stack([noise(n, rng, -4) for _ in range(2)]))  # noqa: B023
        air += layer(band, g) * np.clip(gust(2, 11), 0.1, 1.3) * slow
    # The edge of the roof whistles very softly when the gust is strong: two bands that glide, never a note.
    edge = np.zeros((2, n))
    for f in (430, 655):
        tone = ring(lambda y: np.stack([resonator(y[c], f, 26) for c in range(2)]), np.stack([noise(n, rng, 0) for _ in range(2)]))  # noqa: B023
        edge += layer(tone, 0.5) * np.clip(slow - 0.45, 0, 1) ** 1.5
    flag = np.zeros((2, n))
    at = 0.0
    while at < dur:
        force = float(np.interp(at / dur, t, slow))
        m = seconds(0.09)
        k = np.arange(m) / SR
        flap = bandpass(rng.standard_normal(m), 160, 2300) * np.minimum(k / 0.004, 1) * np.exp(-k / rng.uniform(0.012, 0.024)) + np.sin(TAU * 105 * k) * np.exp(-k / 0.014) * 0.6
        ring_add(flag, stereo(flap, 0.5), seconds(at), force ** 1.6 * rng.uniform(0.35, 1))
        at += rng.uniform(0.09, 0.17) / (0.5 + 0.8 * force)
    rope = np.zeros((2, n))
    for _ in range(9):
        m = seconds(0.5)
        k = np.arange(m) / SR
        f = 1870 * rng.uniform(0.99, 1.01)
        ping = sum(a * np.sin(TAU * f * r * k) * np.exp(-k / d) for r, a, d in ((1, 1, 0.11), (2.74, 0.5, 0.05), (0.36, 0.5, 0.09)))
        at = float(rng.choice(np.arange(n), p=slow / slow.sum())) / SR
        for j in range(rng.integers(1, 4)):
            ring_add(rope, stereo(ping, 0.45), seconds((at + j * rng.uniform(0.11, 0.2)) % dur), rng.uniform(0.3, 1) * 0.6 ** j)
    far = layer(flag, 0.34) + layer(rope, 0.05)
    x = layer(air, 0.8) + edge * 0.09 + far * 0.5 + ring_reverb(far, 'stadium', 1.0)
    return finish_loop(x, -30)
