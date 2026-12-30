"""Music of 11 METERS. One idea everywhere: 1-1-11. Two equal hits on the root, then a leap of an eleventh (E, E … A one octave up),
answered by B. Menu groove at 125 BPM, match bed at 100 BPM in three stems, and four short pieces grown from the same motif."""
from __future__ import annotations

from functools import lru_cache

import numpy as np
from scipy import signal

from crowd import shout
from dsp import (SR, TAU, bandpass, compress, db, decay, drive, fade, highpass, limiter, lowpass, lufs, mono_bass, noise, peak_eq, points, reverb,
                 ring, ring_add, ring_reverb, seconds, stereo, timeline, width)

A4 = 440.0
NAMES = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}


def hz(note: str) -> float:
    """'E2' → 82.4."""
    return A4 * 2 ** ((NAMES[note[:-1]] + (int(note[-1]) - 4) * 12 - 9) / 12)


# ── Synthesisers: additive, so filters move without zipper noise and nothing aliases ──

def saw(f: float, dur: float, cutoff: np.ndarray, reso: float = 0.0, slope: float = 24, square: float = 0.0, seed: int = 0) -> np.ndarray:
    """Saw (or square) through a moving low-pass. `cutoff` is a curve in Hz sampled over the note."""
    n = seconds(dur)
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed)
    top = int(min(16000, float(cutoff.max()) * 5) // f)
    # The filter curve is evaluated on a coarse grid: it moves far slower than audio.
    g = np.arange(0, n + 64, 64)
    fc = np.interp(g, np.linspace(0, n, len(cutoff)), cutoff)
    out = np.zeros(n)
    for k in range(1, max(2, top + 1)):
        a = 1 / k
        if square and k % 2 == 0:
            a *= 1 - square
        x = k * f / fc
        gain = 1 / np.sqrt(1 + x ** (slope / 3)) + reso * np.exp(-((np.log2(x) / 0.16) ** 2))
        if gain.max() * a < 2e-4:
            continue
        out += a * np.interp(np.arange(n), g, gain) * np.sin(TAU * k * f * t + (rng.random() * TAU if seed else 0))
    return out * 0.6


@lru_cache(maxsize=512)
def _stack(f: float, dur: float, top: float, tau: float, floor: float, detune: float, voices: int, reso: float) -> np.ndarray:
    """Detuned saws spread in stereo with a closing filter: stabs, pads, brass."""
    n = seconds(dur)
    fc = floor + (top - floor) * np.exp(-np.linspace(0, dur, 200) / tau)
    out = np.zeros((2, n))
    for i in range(voices):
        k = 0 if voices == 1 else i / (voices - 1) * 2 - 1
        out += stereo(saw(f * 2 ** (k * detune / 1200), dur, fc, reso, seed=i + 1), k * 0.85)
    return out / np.sqrt(voices)


def chord(notes: list[str], dur: float, top: float, tau: float, floor: float = 250, detune: float = 14, voices: int = 3, reso: float = 0.15) -> np.ndarray:
    return sum(_stack(hz(x), dur, top, tau, floor, detune, voices, reso) for x in notes) / np.sqrt(len(notes))


def bell(f: float, dur: float, tau: float, bright: float = 1.0) -> np.ndarray:
    """FM pluck: the voice of the motif."""
    t = timeline(dur)
    m = bright * np.exp(-t / (tau * 0.4))
    return (np.sin(TAU * f * t + 2.2 * m * np.sin(TAU * f * 2 * t)) + 0.35 * np.sin(TAU * f * 2.003 * t + 1.1 * m * np.sin(TAU * f * 3 * t))) * decay(dur, tau, 0.001)


# ── Drum kit ──

@lru_cache(maxsize=64)
def kick(kind: str = 'house') -> np.ndarray:
    """Click, punch at 100–200 Hz, tone at 49 Hz (G1–E1 region) that gets out of the way before the next bass note."""
    dur, tau, lo, hit = {'house': (0.3, 0.072, 49, 230), 'soft': (0.3, 0.09, 50, 130), 'big': (0.9, 0.3, 41.2, 190)}[kind]
    t = timeline(dur)
    f = lo + hit * np.exp(-t / 0.022) + 900 * np.exp(-t / 0.0022)
    body = np.sin(TAU * np.cumsum(f) / SR) * decay(dur, tau, 0.0006)
    click = highpass(np.random.default_rng(1).standard_normal(len(t)), 2200) * decay(dur, 0.0024, 0.0002)
    return fade(drive(body * 1.25, 1.9) + click * (0.34 if kind != 'soft' else 0.08), 0, 0.03)


@lru_cache(maxsize=64)
def clap_hit(seed: int = 0, size: float = 1.0) -> np.ndarray:
    """Four hands a few milliseconds apart plus a short room: the clap of a crowd, not of a drum machine."""
    rng = np.random.default_rng(40 + seed)
    dur = 0.34
    t = timeline(dur)
    out = np.zeros((2, len(t)))
    for i, at in enumerate((0, 0.009, 0.019, 0.028)):
        x = bandpass(rng.standard_normal(len(t)), 850, 3400) * decay(dur, 0.0045 if i < 3 else 0.062 * size, 0.0004)
        j = seconds(at)
        out[:, j:] += stereo(x, (-0.5, 0.5, -0.25, 0.1)[i])[:, :len(t) - j] * (0.7 if i < 3 else 1)
    out += stereo(bandpass(rng.standard_normal(len(t)), 2500, 9000) * decay(dur, 0.03, 0.001)) * 0.3
    return fade(out, 0, 0.05)


@lru_cache(maxsize=64)
def snare(seed: int = 0) -> np.ndarray:
    rng = np.random.default_rng(60 + seed)
    dur = 0.26
    t = timeline(dur)
    tone = (np.sin(TAU * np.cumsum(188 + 90 * np.exp(-t / 0.008)) / SR) + 0.6 * np.sin(TAU * np.cumsum(331 + 80 * np.exp(-t / 0.008)) / SR)) * decay(dur, 0.045, 0.0005)
    wires = highpass(rng.standard_normal(len(t)), 1700) * decay(dur, 0.06, 0.0005)
    return fade(drive(tone * 0.8 + wires * 0.5, 1.4), 0, 0.04)


@lru_cache(maxsize=64)
def hat(kind: str, seed: int = 0) -> np.ndarray:
    """Six clashing squares and air."""
    rng = np.random.default_rng(80 + seed)
    dur, tau = {'closed': (0.07, 0.014), 'tight': (0.05, 0.008), 'open': (0.32, 0.095), 'crash': (2.2, 0.62), 'ride': (0.5, 0.14)}[kind]
    t = timeline(dur)
    metal = sum(np.sign(np.sin(TAU * f * 1.6 * t + rng.random() * 6)) for f in (205.3, 304.4, 369.6, 522.7, 540, 800)) / 6
    x = highpass(metal * 0.8 + rng.standard_normal(len(t)) * 0.55, 6800 if kind != 'crash' else 3800, 4)
    env = decay(dur, tau, 0.0006)
    if kind == 'crash':
        side = highpass(rng.standard_normal(len(t)), 4200) * env * 0.3
        return fade(np.stack([x * env + side, x * env - side]) * 0.7, 0, 0.4)
    return fade(stereo(x * env), 0, 0.01)


@lru_cache(maxsize=64)
def perc(kind: str, seed: int = 0) -> np.ndarray:
    """rim, conga (hi/lo), shaker, tom, taiko, tick, stomp."""
    rng = np.random.default_rng(120 + seed + sum(map(ord, kind)))
    if kind == 'shaker':
        d = 0.075
        return bandpass(rng.standard_normal(seconds(d)), 5200, 12500) * points(d, (0, 0), (0.022, 1), (d, 0))
    if kind == 'tick':
        t = timeline(0.03)
        return bandpass(rng.standard_normal(len(t)), 2400, 9000) * decay(0.03, 0.003, 0.0002) + np.sin(TAU * 2637 * t) * decay(0.03, 0.005, 0.0003) * 0.5
    f, tau, dur, slap = {'rim': (820, 0.012, 0.09, 0.8), 'hi': (330, 0.05, 0.22, 0.3), 'lo': (232, 0.075, 0.3, 0.22), 'tom': (92, 0.16, 0.6, 0.2),
                         'taiko': (58, 0.26, 1.3, 1.1), 'stomp': (74, 0.06, 0.3, 0.7)}[kind]
    t = timeline(dur)
    x = np.sin(TAU * np.cumsum(f * (1 + 0.45 * np.exp(-t / 0.013))) / SR) * decay(dur, tau, 0.0008)
    x += 0.4 * np.sin(TAU * np.cumsum(f * 1.593 * (1 + 0.3 * np.exp(-t / 0.013))) / SR) * decay(dur, tau * 0.5, 0.0008)
    x += bandpass(rng.standard_normal(len(t)), f * 2.5, min(f * 22, 9000)) * decay(dur, 0.007, 0.0004) * slap
    return fade(x, 0, 0.03)


# ── Arranging on a circle ──

class Song:
    """Circular multitrack: notes that ring past the last bar sound at the first one."""

    def __init__(self, bpm: float, bars: int, tail: float = 0.0) -> None:
        self.beat = 60 / bpm
        self.bars = bars
        self.dur = bars * 4 * self.beat + tail
        self.n = seconds(self.dur)
        self.loop = tail == 0
        self.tracks: dict[str, np.ndarray] = {}

    def track(self, name: str) -> np.ndarray:
        return self.tracks.setdefault(name, np.zeros((2, self.n)))

    def hit(self, name: str, beat: float, x: np.ndarray, gain: float = 1.0, pan: float = 0.0, push: float = 0.0) -> None:
        """Place a sound at `beat`; `push` shifts it in seconds."""
        s = x if x.ndim == 2 else stereo(x, pan)
        i = seconds(max(0.0, beat * self.beat + push))
        t = self.track(name)
        if self.loop:
            ring_add(t, s, i, gain)
        elif i < self.n:
            e = min(self.n, i + s.shape[1])
            t[:, i:e] += s[:, :e - i] * gain

    def duck(self, beats: list[float], depth: float, release: float) -> np.ndarray:
        """Side-chain curve from the kick pattern."""
        d = seconds(release * 3)
        k = np.arange(d) / SR
        dip = np.exp(-k / release) * np.clip(k / 0.004, 0, 1)
        g = np.zeros(self.n)
        for b in beats:
            i = seconds(b * self.beat)
            idx = (i + np.arange(d)) % self.n if self.loop else np.clip(i + np.arange(d), 0, self.n - 1)
            g[idx] = np.maximum(g[idx], dip)
        return 1 - depth * g

    def through(self, fn, x: np.ndarray) -> np.ndarray:
        return ring(fn, x) if self.loop else fn(x)

    def room(self, x: np.ndarray, kind: str, wet: float) -> np.ndarray:
        if self.loop:
            return ring_reverb(x, kind, wet)
        return reverb(x, kind, wet, dry=0, tail=0)

    def echo(self, x: np.ndarray, beats: float, feedback: float, wet: float) -> np.ndarray:
        """Ping-pong delay."""
        out = np.zeros_like(x)
        y = np.stack([highpass(lowpass(x[c], 4200, 1), 350, 1) for c in range(2)])
        for i in range(1, 7):
            y = y[::-1] * feedback if i > 1 else y
            d = seconds(beats * self.beat * i)
            out += np.roll(y, d, axis=1) if self.loop else np.pad(y, ((0, 0), (d, 0)))[:, :self.n]
        return out * wet

    def master(self, x: np.ndarray, target: float) -> np.ndarray:
        """Glue, tone and level: loudness is set, not chased."""
        y = self.through(lambda s: np.stack([highpass(s[c], 30) for c in range(2)]), x)
        y = self.through(lambda s: mono_bass(s, 140), y)
        y /= np.percentile(np.abs(y), 99.9)
        y = self.through(lambda s: compress(s, -8, 2.0, 0.012, 0.14), y)
        y = np.tanh(y * 0.9) / 0.9
        for _ in range(3):
            y = self.through(lambda s: limiter(s, -1.8), y * db(target - lufs(np.concatenate([y, y], axis=1) if self.loop else y)))
        return y


def eq(x: np.ndarray, *bands: tuple[float, float, float], low: float = 0, high: float = 0) -> np.ndarray:
    """Per-channel tone shaping: (frequency, dB, q) bells, `low` a high-pass, `high` a low-pass."""
    out = []
    for c in range(2):
        y = x[c]
        if low:
            y = highpass(y, low)
        if high:
            y = lowpass(y, high)
        for f, g, q in bands:
            y = peak_eq(y, f, g, q)
        out.append(y)
    return np.stack(out)


# ── Menu: "Uno, uno, once" ──

# Four bars: Em9 – Em9/G – Cmaj9 – D6/9. Stab voicings keep E or B on top so every interface sound fits.
CHORDS = [['G3', 'B3', 'D4', 'F#4'], ['G3', 'B3', 'D4', 'E4'], ['E3', 'G3', 'B3', 'D4'], ['F#3', 'A3', 'B3', 'E4']]
ROOTS = ['E1', 'G1', 'C1', 'D1']


def menu() -> np.ndarray:
    """32 bars at 125 BPM, 61.44 s. Written as 1–4 groove, 5–8 build, 9–16 drop, 17–20 terrace break, 21–24 build, 25–32 second drop
    with the full motif; delivered rotated so that it starts at bar 9."""
    s = Song(125, 32)
    rng = np.random.default_rng(2)
    sixteenth = 0.25
    swing = 0.012
    kicks: list[float] = []

    def drums(bar: int, level: str) -> None:
        b0 = bar * 4
        four = level in ('groove', 'drop', 'drop2')
        for q in range(4):
            if four:
                s.hit('kick', b0 + q, kick(), 1.0)
                kicks.append(b0 + q)
        if level in ('drop', 'drop2') and bar % 4 == 3:
            s.hit('kick', b0 + 3.75, kick(), 0.7)
            kicks.append(b0 + 3.75)
        # The clap is the terrace: on two and four, with the stamp of 1-1 before every fourth bar line.
        if level != 'build':
            for q in (1, 3):
                s.hit('clap', b0 + q, clap_hit(int(rng.integers(3))), 0.9)
                if level in ('drop', 'drop2'):
                    s.hit('snare', b0 + q, snare(), 0.42)
        for i in range(16):
            at, push = b0 + i * sixteenth, swing if i % 2 else 0.0
            accent = (0.5, 0.26, 0.62, 0.3)[i % 4] * rng.uniform(0.85, 1.1)
            if level != 'break':
                s.hit('hats', at, hat('closed' if i % 4 != 1 else 'tight', int(rng.integers(3))), accent * (0.55 if level == 'build' else 0.9), pan=0.0, push=push)
                s.hit('perc', at, perc('shaker', int(rng.integers(4))), accent * 0.5, 0.45, push)
            if i % 4 == 2 and level in ('groove', 'drop', 'drop2'):
                s.hit('hats', at, hat('open', int(rng.integers(2))), 0.42 if level == 'groove' else 0.6)
        # Congas answer the bass; the rim plays a 3-3-2 across the bar.
        if level != 'build':
            for at, k, g, pan in ((0.75, 'hi', .5, -.4), (1.5, 'lo', .6, -.25), (2.25, 'hi', .42, -.4), (2.5, 'hi', .6, -.4), (3.5, 'lo', .66, -.25), (3.75, 'hi', .4, -.4)):
                s.hit('perc', b0 + at, perc(k), g * rng.uniform(0.85, 1.05), pan, swing if at * 4 % 2 else 0)
        if level in ('groove', 'drop2', 'break'):
            for at in (0, .75, 1.5, 2, 2.75, 3.5):
                s.hit('perc', b0 + at, perc('rim'), 0.26, 0.35)

    # Bass: root on the one, ghost notes and an octave jump that leaves room for the kick.
    groove = ((0.0, .4, 0, 1.0), (.75, .22, 0, .75), (1.25, .2, 12, .6), (1.75, .24, 0, .85), (2.5, .32, 0, 1.0), (3.0, .16, 7, .6), (3.25, .2, 12, .7), (3.75, .2, 7, .8))

    def bass(bar: int, top: float, gain: float) -> None:
        root = hz(ROOTS[bar % 4])
        for at, length, semi, vel in groove:
            f = root * 2 ** (semi / 12) * (2 if root < 40 else 1)
            d = length * s.beat * 1.6
            cut = 140 + top * vel * np.exp(-np.linspace(0, d, 120) / 0.075)
            x = saw(f * 2, d, cut, 0.5, 30, square=0.5) * 0.75 + np.sin(TAU * f * timeline(d)) * 0.62
            env = np.clip(timeline(d) / 0.004, 0, 1) * np.clip((d - timeline(d)) / 0.03, 0, 1)
            s.hit('bass', bar * 4 + at, drive(x * env * 0.8, 1.8), gain * vel, push=swing if at * 4 % 2 else 0)

    # Stabs: off-beat house piano-organ made of detuned saws.
    rhythm = ((.75, .34, .8), (1.5, .3, 1.0), (2.75, .3, .85), (3.5, .42, 1.0))

    def stabs(bar: int, top: float, gain: float, pattern=rhythm) -> None:
        for at, length, vel in pattern:
            x = chord(CHORDS[bar % 4], length * s.beat * 1.7, top * vel, 0.085, 320, 16, 3, 0.2)
            env = decay(x.shape[1] / SR, 0.17, 0.002)[:x.shape[1]]
            s.hit('stab', bar * 4 + at, fade(x * env, 0, 0.02), gain * vel, push=swing if at * 4 % 2 else 0)

    def pad(bar: int, top: float, gain: float) -> None:
        d = 4 * s.beat
        x = chord(CHORDS[bar % 4], d + 0.5, top, 9, 600, 22, 5, 0.0)
        s.hit('pad', bar * 4, x * points(d + 0.5, (0, 0), (0.25, 1), (d, 0.85), (d + 0.5, 0)), gain)

    # The motif: E E | A(+11th) … B, then its answer coming down. Eight bars.
    tune = [(0, 'E4', .5), (.5, 'E4', .5), (1, 'A5', 1.5), (2.75, 'G5', .25), (3, 'B5', 1),
            (4.5, 'A5', .5), (5, 'G5', .75), (5.75, 'E5', 1.2),
            (8, 'E4', .5), (8.5, 'E4', .5), (9, 'A5', 1.5), (10.75, 'B5', .25), (11, 'D6', 1),
            (12.5, 'B5', .5), (13, 'A5', .75), (13.75, 'B5', 1.5)]

    def lead(bar: int, voice_: str, gain: float) -> None:
        for at, note, length in tune:
            f = hz(note)
            if voice_ == 'bell':
                x = stereo(bell(f, length * s.beat + 0.5, 0.2, 0.9))
            else:
                d = length * s.beat * 0.9 + 0.12
                x = _stack(f, d, 7500, 0.35, 1800, 18, 5, 0.1) * points(d, (0, 0), (0.006, 1), (d - 0.1, 0.75), (d, 0)) * 0.8 + stereo(bell(f, d, 0.12, 1)) * 0.5
            s.hit('lead', bar * 4 + at, x, gain)

    def fill(bar: int) -> None:
        for i, at in enumerate((2.0, 2.25, 2.5, 2.75, 3.0, 3.25, 3.5, 3.75)):
            s.hit('snare', bar * 4 + at, snare(i % 2), 0.22 + 0.05 * i)
        for i, at in enumerate((3.0, 3.33, 3.67)):
            s.hit('perc', bar * 4 + at, perc('tom', i) * 1.0, 0.6, (-.3, 0, .3)[i])

    def rise(bar: int, bars: int) -> None:
        d = bars * 4 * s.beat
        k = timeline(d) / d
        air = np.stack([noise(len(k), np.random.default_rng(300 + c + bar), -1) for c in range(2)])
        swept = np.stack([bandpass(air[c], 400, 2200) * (1 - k) + bandpass(air[c], 2200, 9500) * k for c in range(2)])
        s.hit('fx', bar * 4, fade(swept * k ** 2.2, 0, 0.02), 0.2)
        tone = _stack(hz('E4'), d, 5000, 99, 900, 26, 5, 0.0) * (k ** 2 * (0.5 + 0.5 * np.sign(np.sin(TAU * timeline(d) / (s.beat / 4)))))
        s.hit('fx', bar * 4, fade(tone, 0, 0.02), 0.15)

    # A small terrace that answers the groove: 'hey!'.
    yells = [np.stack([highpass(shout('yeah', rng, 0.3), 260)] * 2) * 6 for _ in range(12)]

    def shoutout(beat: float, gain: float) -> None:
        for i, y in enumerate(yells):
            p = (i / 11 * 2 - 1) * 0.95
            s.hit('crowd', beat, y * np.array([[np.cos((p + 1) * np.pi / 4)], [np.sin((p + 1) * np.pi / 4)]]), gain, push=float(rng.gamma(1.5, 0.007)))

    def boom(bar: int) -> None:
        s.hit('fx', bar * 4, hat('crash'), 0.42)
        s.hit('fx', bar * 4, kick('big'), 0.55)

    for bar in range(32):
        part = 'groove' if bar < 4 else 'build' if bar < 8 else 'drop' if bar < 16 else 'break' if bar < 20 else 'build' if bar < 24 else 'drop2'
        drums(bar, part)
        k = bar % 4 / 4
        if part == 'groove':
            bass(bar, 420 + 60 * bar, 0.6)
            stabs(bar, 2000 + 700 * bar, 0.42, rhythm[1::2])
        elif part == 'build':
            up = (bar % 4 + 1) / 4
            stabs(bar, 1400 + 3200 * up, 0.42 + 0.2 * up)
            pad(bar, 900 + 2200 * up, 0.3)
            if bar % 4 < 3:
                bass(bar, 250 + 500 * up, 0.62)
            # Snare roll that doubles.
            step = (1, .5, .25, .125)[bar % 4]
            for i in range(int(4 / step)):
                s.hit('snare', bar * 4 + i * step, snare(i % 2), 0.16 + 0.34 * ((bar % 4) + i * step / 4) / 4)
        elif part == 'break':
            pad(bar, 1600, 0.42)
            shoutout(bar * 4, 0.6)
            shoutout(bar * 4 + 1, 0.6)
            # Stamp, stamp, clap: the terrace takes over.
            for at in (0, 1, 2, 2.5):
                s.hit('kick', bar * 4 + at, perc('stomp', int(at * 2)), 0.9)
            for at in (3, 3.5):
                for i in range(3):
                    s.hit('clap', bar * 4 + at, clap_hit(i, 1.4), 0.5, push=0.006 * i)
            s.hit('bass', bar * 4, np.sin(TAU * hz(ROOTS[bar % 4]) * 2 * timeline(4 * s.beat)) * points(4 * s.beat, (0, 0), (0.02, 1), (3.6 * s.beat, 0.6), (4 * s.beat, 0)), 0.5)
        else:
            bass(bar, 900 if part == 'drop' else 1250, 1.0)
            stabs(bar, 5600 if part == 'drop' else 6800, 0.62)
            if bar % 2 == 1:
                shoutout(bar * 4 + 3.5, 0.5 if part == 'drop' else 0.7)
            pad(bar, 1500, 0.16 if part == 'drop' else 0.24)
        if bar in (15, 31):
            fill(bar)
    for bar in (4, 20):
        rise(bar, 4)
    boom(8)
    boom(24)
    s.hit('fx', 0, hat('crash'), 0.3)
    s.hit('fx', 64, hat('crash'), 0.3)
    lead(4, 'bell', 0.24)
    lead(8, 'bell', 0.42)
    lead(12, 'bell', 0.42)
    lead(16, 'bell', 0.34)
    lead(20, 'bell', 0.24)
    lead(24, 'saw', 0.36)
    lead(28, 'saw', 0.36)
    # Reversed crash into each drop.
    rev = hat('crash')[:, ::-1]
    for bar in (8, 24, 32):
        s.hit('fx', bar * 4 - rev.shape[1] / SR / s.beat, rev, 0.3)

    t = s.tracks
    pump = s.duck(kicks, 0.86, 0.09)
    soft = s.duck(kicks, 0.4, 0.07)
    lo = lambda x, *b, **k: s.through(lambda y: eq(y, *b, **k), x)
    lead_ = lo(t['lead'], (3000, 1.5, 0.8), low=330)
    lead_ = lead_ + s.echo(lead_, 0.75, 0.45, 0.34)
    stab = width(lo(t['stab'], (420, -2.5, 0.9), (2600, 4, 0.8), low=190), 1.7) * pump
    yell = lo(t['crowd'], (1400, 2, 0.8), low=300)
    x = t['kick'] * 1.12
    x = x + lo(t['bass'], (260, -1.5, 0.9), high=5200) * pump * 0.6
    x = x + stab * 0.95 + width(lo(t['pad'], (350, -3, 0.8), low=230), 1.4) * pump * 0.5 + lead_ * soft * 0.72 + yell * soft * 0.17
    x = x + width(lo(t['clap'], (2200, 3, 0.8), low=380), 1.5) * 0.85 + t['snare'] * 0.75 + lo(t['hats'], high=15500) * soft * 0.5 + lo(t['perc'], low=170) * 0.55 + lo(t['fx'], low=36) * 0.5
    send = lead_ * 0.5 + yell * 0.4 + stab * 0.45 + t['clap'] * 0.35 + t['snare'] * 0.2 + t['perc'] * 0.12
    x = x + s.through(lambda y: eq(y, low=320), s.room(send, 'plate', 0.34)) * soft
    # The file opens on the drop: a menu is often left within twenty seconds, and the logo sting is all the introduction it needs.
    return np.roll(s.master(x, -16), -seconds(8 * 4 * s.beat), axis=1)


# ── Match bed: three stems, 8 bars at 100 BPM, 19.2 s ──

def _bed(x: np.ndarray, target: float) -> np.ndarray:
    y = ring(lambda s: np.stack([highpass(s[c], 32) for c in range(2)]), x)
    y = ring(lambda s: mono_bass(s, 140), y)
    y *= db(target - lufs(np.concatenate([y, y], axis=1)))
    return ring(lambda s: limiter(s, -2.5), y)


def bed_pulse() -> np.ndarray:
    """A muted low ostinato: E, with F leaning on it every second bar. A clock over it."""
    s = Song(100, 8)
    rng = np.random.default_rng(5)
    for bar in range(8):
        for i in range(16):
            semi = 1 if bar % 2 == 1 and i in (12, 13) else 0 if i % 8 != 6 else 12
            f = hz('E2') * 2 ** (semi / 12)
            vel = (1, .35, .55, .4)[i % 4] * (1.0 if i % 8 != 3 else 1.25)
            open_ = 420 + 1250 * vel * (0.6 + 0.4 * np.sin(TAU * (bar * 16 + i) / 128 - 1.4))
            d = 0.17
            cut = 110 + open_ * np.exp(-np.linspace(0, d, 80) / 0.045)
            x = saw(f, d, cut, 0.6, 30, square=0.3) * np.clip((d - timeline(d)) / 0.03, 0, 1) * np.clip(timeline(d) / 0.003, 0, 1)
            s.hit('pulse', bar * 4 + i / 4, drive(x, 1.6), vel, 0.0)
        for q in range(4):
            s.hit('tick', bar * 4 + q, perc('tick', q % 2), 0.5 if q % 2 == 0 else 0.3, 0.3 if q % 2 else -0.3)
        d = 2.4
        s.hit('sub', bar * 4, np.sin(TAU * hz('E1') * (1.0595 if bar % 4 == 3 else 1) * timeline(d)) * points(d, (0, 0), (0.05, 1), (1.6, 0.7), (d, 0)), 0.5)
    t = s.tracks
    p = t['pulse'] + s.echo(t['pulse'], 0.75, 0.4, 0.22)
    x = p * 0.8 + t['sub'] * 0.42 + t['tick'] * 0.3
    x = x + s.through(lambda y: eq(y, low=260), s.room(p * 0.5 + t['tick'] * 0.4, 'plate', 0.4))
    return _bed(x, -20)


def bed_drums() -> np.ndarray:
    """Taikos on the 1-1, stamps, claps far away and a hat that starts running."""
    s = Song(100, 8)
    rng = np.random.default_rng(6)
    for bar in range(8):
        b = bar * 4
        for at, g in ((0, 1), (.5, .8), (2.25, .55), (2.75, .7)):
            s.hit('low', b + at, perc('taiko', int(at * 4) % 3), g, push=rng.normal(0, 0.003))
        for at, g in ((1.5, .4), (3.25, .35), (3.5, .5), (3.75, .6 if bar % 2 else 0)):
            s.hit('low', b + at, perc('tom', int(at)), g, 0.35 if at < 3 else -0.35)
        for q in (1, 3):
            s.hit('clap', b + q, clap_hit(q % 3, 1.3), 0.6)
        for i in range(16):
            s.hit('hat', b + i / 4, hat('closed', i % 3), (0.5, .2, .34, .24)[i % 4] * rng.uniform(.85, 1.1), push=0.01 if i % 2 else 0)
        if bar % 4 == 3:
            for i in range(6):
                s.hit('low', b + 2.5 + i / 4, perc('tom', i), 0.2 + 0.045 * i, -0.5 + 0.2 * i)
    t = s.tracks
    x = s.through(lambda y: eq(y, (75, -3, 0.8), (420, 4, 0.7)), t['low']) * 0.7 + t['clap'] * 0.5 + t['hat'] * 0.3
    x = x + s.through(lambda y: eq(y, low=110), s.room(t['low'] * 0.5 + t['clap'] * 0.9, 'stadium', 0.45))
    return _bed(x, -18)


def bed_riser() -> np.ndarray:
    """An endless climb: a Shepard glissando that rises one octave per loop and meets itself, over a cluster of E, F and B strings."""
    s = Song(100, 8)
    n = s.n
    k = np.arange(n) / n
    out = np.zeros((2, n))
    octaves = 7
    for ear, detune in ((0, 0.997), (1, 1.003)):
        for o in range(octaves):
            pos = (o + k) / octaves
            f = 55 * 2 ** (pos * octaves) * 1.0
            # Whole cycles per loop keep every partial continuous across the seam: octave o ends where o+1 begins.
            phase = TAU * 55 * 2 ** o * (2 ** k - 1) / np.log(2) * s.dur
            end = TAU * 55 * 2 ** o / np.log(2) * s.dur
            phase = phase * np.round(end / TAU) * TAU / end
            level = np.sin(np.pi * pos) ** 2 / np.sqrt(f / 110)
            out[ear] += (np.sin(phase) + 0.35 * np.sin(2 * phase) + 0.2 * np.sin(3 * phase)) * level * (0.75 + 0.25 * np.sin(TAU * (16 * k + 0.25 * ear)))
    strings = np.zeros((2, n))
    for i, note in enumerate(('E3', 'F3', 'B3', 'E4', 'F4', 'B4')):
        # Bowed tremolo: nervous, never together.
        x = _stack(hz(note), s.dur / 2, 2600, 99, 700, 20, 5, 0.0)
        d = s.dur / 2
        trem = 0.65 + 0.35 * np.sin(TAU * (8.33 + 0.11 * i) * timeline(d) + i)
        for half in range(2):
            ring_add(strings, x * trem * np.sin(np.pi * timeline(d) / d), seconds((half + (i % 2) * 0.5) * d), 0.8 if i < 3 else 0.5)
    x = out / np.abs(out).max() * 0.6 + s.through(lambda y: eq(y, low=180), strings) * 0.22
    x = x + s.through(lambda y: eq(y, low=250), s.room(x, 'plate', 0.4))
    return _bed(x, -20)


def bed_void() -> np.ndarray:
    """What is left when the score stops for the kick that can end it: a low E that beats against itself, a finger on the rim of a
    glass, and the pressure in the ears. No rhythm: the heart is the only clock. Its upper partials are strong enough for the
    speaker of a phone."""
    dur = 9.6
    n = seconds(dur)
    t = np.arange(n) / SR
    rng = np.random.default_rng(77)
    whole = lambda f: np.round(f * dur) / dur  # noqa: E731
    x = np.zeros(n)
    for f, a in ((41.2, 0.8), (41.6, 0.7), (82.4, 0.55), (82.9, 0.5), (164.8, 0.34), (165.5, 0.3), (247.2, 0.18), (330.1, 0.3), (330.9, 0.26), (494.4, 0.15), (659.8, 0.08)):
        x += a * np.sin(TAU * whole(f) * t + rng.uniform(0, TAU))
    x *= 0.8 + 0.2 * np.sin(TAU * t / dur * 2)
    # The glass: E6 against F6, half a tone that never resolves, each breathing in its own time.
    for f, a, k in ((1318.5, 0.075, 3), (1396.9, 0.055, 4), (2637.0, 0.02, 5)):
        x += a * np.sin(TAU * whole(f) * t + 0.8 * np.sin(TAU * whole(5.1) * t)) * (0.5 + 0.5 * np.sin(TAU * t / dur * k + rng.uniform(0, 6)))
    ears = ring(lambda y: np.stack([bandpass(y[c], 180, 420) for c in range(2)]), np.stack([noise(n, rng, -3)] * 2))
    return _bed(np.stack([x, x]) / np.abs(x).max() * 0.7 + ears * 0.05, -24)


# ── Set pieces ──

def _brass(note: str, d: float, bright: float = 3800, voices: int = 5) -> np.ndarray:
    """Section of brass-like saws: the filter opens after the lip."""
    f = hz(note)
    out = np.zeros((2, seconds(d)))
    cut = points(d, (0, 500), (0.05, bright), (0.3, bright * 0.62), (d, bright * 0.4))
    for i in range(voices):
        k = i / (voices - 1) * 2 - 1
        out += stereo(saw(f * 2 ** (k * 9 / 1200), d, cut[::64], 0.0, 18, seed=i + 1), k * 0.7)
    return out / np.sqrt(voices) * points(d, (0, 0), (0.025, 1), (0.16, 0.8), (max(0.2, d - 0.09), 0.72), (d, 0))


def victory() -> np.ndarray:
    """E major at 125 BPM, 12 bars that loop (23.04 s): the motif as a fanfare over the menu drums, claps of the terrace, no shyness."""
    s = Song(125, 12)
    rng = np.random.default_rng(9)
    prog = [('E1', ['G#3', 'B3', 'E4']), ('E1', ['G#3', 'B3', 'E4']), ('A1', ['A3', 'C#4', 'E4']), ('B1', ['F#3', 'B3', 'D#4']),
            ('C#2', ['G#3', 'C#4', 'E4']), ('A1', ['A3', 'C#4', 'E4']), ('B1', ['F#3', 'B3', 'D#4']), ('E1', ['G#3', 'B3', 'E4']),
            ('A1', ['A3', 'C#4', 'E4']), ('B1', ['F#3', 'B3', 'D#4']), ('C#2', ['G#3', 'C#4', 'E4']), ('B1', ['F#3', 'B3', 'D#4'])]
    tune = [(0, 'E4', .5), (.5, 'E4', .5), (1, 'A4', 1), (2, 'G#4', .5), (2.5, 'B4', 1.5), (4.5, 'B4', .5), (5, 'C#5', .5), (5.5, 'B4', .5), (6, 'G#4', 1.8),
            (8, 'E4', .5), (8.5, 'E4', .5), (9, 'A4', 1), (10, 'C#5', .5), (10.5, 'E5', 1.5), (12.5, 'E5', .5), (13, 'D#5', .5), (13.5, 'C#5', .5), (14, 'B4', 1.8),
            (16, 'E4', .5), (16.5, 'E4', .5), (17, 'C#5', 1.5), (18.5, 'B4', .5), (19, 'A4', 1), (20, 'C#5', 1), (21, 'E5', 1), (22, 'C#5', 1), (23, 'A4', 1),
            (24, 'B4', .5), (24.5, 'B4', .5), (25, 'F#5', 1.5), (26.5, 'E5', .5), (27, 'D#5', 1), (28, 'E5', 3),
            (32, 'E4', .5), (32.5, 'E4', .5), (33, 'A4', 1), (34, 'C#5', 1), (35, 'E5', 1), (36, 'E4', .5), (36.5, 'E4', .5), (37, 'B4', 1), (38, 'D#5', 1), (39, 'F#5', 1),
            (40, 'G#5', 1.5), (41.5, 'F#5', .5), (42, 'E5', 2), (44, 'F#5', 1.5), (45.5, 'E5', .5), (46, 'D#5', 1), (47, 'B4', 1)]
    kicks = []
    for bar in range(12):
        root, notes = prog[bar]
        b = bar * 4
        for q in range(4):
            s.hit('kick', b + q, kick(), 1)
            kicks.append(b + q)
        for q in (1, 3):
            s.hit('clap', b + q, clap_hit(q % 3, 1.2), 0.9)
            s.hit('snare', b + q, snare(), 0.45)
        for i in range(16):
            s.hit('hat', b + i / 4, hat('closed', i % 3), (.5, .24, .6, .3)[i % 4] * rng.uniform(.85, 1.1), push=0.01 if i % 2 else 0)
            if i % 4 == 2:
                s.hit('hat', b + i / 4, hat('open'), 0.55)
        f = hz(root)
        for at, semi, v in ((0, 0, 1), (.5, 0, .7), (.75, 12, .6), (1.5, 0, .9), (2, 0, .8), (2.75, 12, .6), (3, 7, .7), (3.5, 12, .8)):
            d = 0.3
            x = saw(f * 2 ** (semi / 12) * 2, d, 160 + 1000 * v * np.exp(-np.linspace(0, d, 80) / 0.08), 0.4, 30, 0.4) * 0.7 + np.sin(TAU * f * 2 ** (semi / 12) * timeline(d)) * 0.8
            s.hit('bass', b + at, drive(x * np.clip((d - timeline(d)) / 0.03, 0, 1) * np.clip(timeline(d) / 0.004, 0, 1), 1.6), v)
        for at, length in ((0, .7), (.75, .5), (1.5, .8), (2.5, .5), (3, .8)):
            x = chord(notes, length * s.beat * 1.3, 4200, 0.16, 500, 16, 3, 0.1)
            s.hit('stab', b + at, fade(x, 0.002, 0.05), 0.6)
        x = chord(notes, 4 * s.beat + 0.4, 2200, 9, 900, 24, 5, 0)
        s.hit('pad', b, x * points(4 * s.beat + 0.4, (0, 0), (0.1, 1), (4 * s.beat, 0.9), (4 * s.beat + 0.4, 0)), 0.5)
    for at, note, length in tune:
        d = length * s.beat * 0.95
        s.hit('lead', at, _brass(note, max(0.14, d), 5200), 0.75)
        s.hit('lead', at, stereo(bell(hz(note) * 2, d + 0.35, 0.16, 0.8)), 0.26)
    for bar in (0, 8):
        s.hit('fx', bar * 4, hat('crash'), 0.5)
    for i in range(8):
        s.hit('snare', 46 + i / 4, snare(i % 2), 0.2 + 0.05 * i)
    t = s.tracks
    pump, soft = s.duck(kicks, 0.65, 0.07), s.duck(kicks, 0.3, 0.07)
    lo = lambda x, *b, **k: s.through(lambda y: eq(y, *b, **k), x)
    lead = lo(t['lead'], (480, -2.5, .8), (2800, 3, .8), low=260)
    stab = width(lo(t['stab'], (450, -4, .7), (2600, 2, .8), low=190), 1.5) * pump
    x = t['kick'] * 0.9 + lo(t['bass'], high=5000) * pump * 0.55 + stab * 0.42 + lo(t['pad'], (350, -3, .8), low=220) * pump * 0.3 + lead * soft * 0.8
    x = x + lo(t['clap'], low=380) * 0.62 + t['snare'] * 0.6 + t['hat'] * soft * 0.45 + t['fx'] * 0.35 + s.echo(lead, 0.75, 0.35, 0.18)
    x = x + s.through(lambda y: eq(y, low=300), s.room(lead * 0.8 + stab * 0.4 + t['clap'] * 0.5, 'plate', 0.36))
    return s.master(x, -16)


def trophy() -> np.ndarray:
    """The anthem: 100 BPM, 10 bars, 24 s loop. Slow brass and a choir of the whole ground carrying the motif, timpani and crashes."""
    from crowd import voice
    s = Song(100, 10)
    prog = [('E2', ['E3', 'B3', 'G#4']), ('A1', ['E3', 'A3', 'C#4']), ('B1', ['F#3', 'B3', 'D#4']), ('E2', ['E3', 'B3', 'G#4']), ('C#2', ['E3', 'G#3', 'C#4']),
            ('A1', ['E3', 'A3', 'C#4']), ('E2', ['E3', 'G#3', 'B3']), ('B1', ['F#3', 'B3', 'D#4']), ('A1', ['E3', 'A3', 'C#4']), ('B1', ['F#3', 'B3', 'D#4'])]
    tune = [(0, 'E4', .75), (1, 'E4', .75), (2, 'A4', .9), (3, 'G#4', .9), (4, 'C#5', 2.4), (7, 'B4', .9), (8, 'F#4', .75), (9, 'B4', .9), (10, 'D#5', 1.9), (12, 'E5', 3.2),
            (16, 'E4', .75), (17, 'E4', .75), (18, 'C#5', 1.9), (20, 'E5', 1.4), (21.5, 'C#5', .5), (22, 'A4', 1.9), (24, 'B4', 1.4), (25.5, 'C#5', .5), (26, 'E5', 1.9), (28, 'D#5', 1.9), (30, 'F#5', 1.9),
            (32, 'E5', 1.4), (33.5, 'C#5', .5), (34, 'A4', 1.9), (36, 'B4', 1.4), (37.5, 'D#5', .5), (38, 'F#5', 1.8)]
    rng = np.random.default_rng(12)
    for bar, (root, notes) in enumerate(prog):
        b, d = bar * 4, 4 * s.beat
        s.hit('low', b, _brass(root, d * 0.96, 900, 3), 0.8)
        s.hit('low', b, np.sin(TAU * hz(root) * timeline(d)) * points(d, (0, 0), (0.03, 1), (d, 0)), 0.5)
        for note in notes:
            s.hit('pad', b, _brass(note, d, 2200), 0.34)
        for at, g in ((0, 1), (1, .5), (2, .75), (3.5, .5), (3.75, .6)):
            s.hit('drum', b + at, perc('taiko', bar % 3), g)
        s.hit('clap', b + 2, clap_hit(0, 1.6), 0.6)
        for i in range(8):
            s.hit('hat', b + i / 2, hat('ride' if i % 2 == 0 else 'closed', i % 3), 0.5 if i % 2 == 0 else 0.3)
        if bar in (0, 4, 8):
            s.hit('fx', b, hat('crash'), 0.6)
        for note in notes + [notes[0][:-1] + str(int(notes[0][-1]) + 1)]:
            # The choir holds the harmony on an open 'ah'.
            for k in range(5):
                n = seconds(d + 0.3)
                f0 = hz(note) * 2 ** (rng.normal(0, 14) / 1200) * (1 + 0.007 * np.sin(TAU * rng.uniform(4.8, 5.8) * np.arange(n) / SR + rng.random() * 6))
                v = voice(f0, {'a': 0.6, 'o': 0.4}, rng, 1.0 if hz(note) < 260 else 1.16, 0.3, 0.1)
                s.hit('choir', b, stereo(v, rng.uniform(-0.9, 0.9)) * points(d + 0.3, (0, 0), (0.18, 1), (d - 0.1, 0.9), (d + 0.3, 0)), 1.3, push=rng.uniform(0, 0.03))
    for at, note, length in tune:
        d = length * s.beat * 1.02
        s.hit('lead', at, _brass(note, d, 4600), 0.95)
        s.hit('lead', at, _brass(note[:-1] + str(int(note[-1]) - 1), d, 3000), 0.5)
        s.hit('lead', at, stereo(bell(hz(note) * 2, d + 0.6, 0.35, 0.6)), 0.14)
    t = s.tracks
    lo = lambda x, *b, **k: s.through(lambda y: eq(y, *b, **k), x)
    choir = lo(t['choir'], (900, -2, .8), (3200, 5, .7), low=170)
    lead = lo(t['lead'], (900, -2, .8), (3400, 5, .7), low=170)
    pad = lo(t['pad'], (320, -3, .8), (2600, 4, .7), low=130)
    x = lo(t['low'], (95, 4, 0.7), high=2600) * 1.0 + pad * 0.42 + lead * 0.62 + choir * 0.8 + t['drum'] * 1.15 + t['clap'] * 0.6 + t['fx'] * 0.75 + t['hat'] * 0.5
    x = x + s.through(lambda y: eq(y, low=180), s.room(lead * 0.6 + choir * 0.8 + pad * 0.4 + t['clap'] * 0.7 + t['drum'] * 0.25, 'stadium', 0.5))
    return s.master(x, -16)


def defeat() -> np.ndarray:
    """The motif loses its leap: E, E, and G falling to F sharp and E, alone in an empty ground. 7.2 s, once."""
    s = Song(100, 2, tail=2.4)
    for at, note, length in ((0, 'E4', .9), (1, 'E4', .9), (2, 'G4', 1.6), (4, 'F#4', 1.4), (5.5, 'D4', .5), (6, 'E4', 3.5)):
        d = length * s.beat + 1.4
        s.hit('lead', at, stereo(bell(hz(note), d, 0.65, 0.35)), 0.7, push=0.01)
        s.hit('lead', at, _stack(hz(note) / 2, d, 1300, 0.6, 350, 10, 3, 0) * points(d, (0, 0), (0.03, 1), (d * 0.6, 0.5), (d, 0)), 0.4)
    for at, notes, length in ((0, ['E2', 'B2', 'G3'], 4), (4, ['C2', 'G2', 'E3'], 2), (6, ['E2', 'B2', 'E3', 'G3'], 5)):
        d = length * s.beat
        s.hit('pad', at, chord(notes, d, 900, 2.5, 260, 12, 5, 0) * points(d, (0, 0), (0.25, 1), (d * 0.6, 0.7), (d, 0)), 0.75)
    for at in (0, 4, 6):
        s.hit('drum', at, perc('taiko'), 0.6)
    t = s.tracks
    x = eq(t['lead'], low=140) * 0.8 + eq(t['pad'], (300, -2, .8), low=45) * 0.7 + t['drum'] * 0.5
    x = x + s.room(x, 'stadium', 0.6)
    return fade(s.master(x, -18), 0, 1.6)


def sting(kind: str) -> np.ndarray:
    """Short motif calls. goal: the leap as a shout; miss: it falls; studio: T33 ident; logo: 11 METERS lands."""
    if kind == 'goal':
        s = Song(125, 1, tail=1.0)
        for at, notes, d in ((0, ['E3', 'B3', 'E4'], .16), (.5, ['E3', 'B3', 'E4'], .16), (1, ['A3', 'E4', 'A4', 'C#5'], .4), (2, ['B3', 'F#4', 'B4', 'D#5'], 1.1)):
            for note in notes:
                s.hit('lead', at, _brass(note, d, 5600), 0.5)
            s.hit('drum', at, kick('house'), 0.7)
            s.hit('clap', at, clap_hit(0, 1.2), 0.5)
        s.hit('clap', 2, hat('crash'), 0.35)
        target = -17
    elif kind == 'miss':
        s = Song(125, 1, tail=0.8)
        for at, notes, d in ((0, ['E3', 'G3', 'B3'], .3), (1, ['D3', 'F#3', 'A#3'], .3), (2, ['C3', 'E3', 'G3'], 1.2)):
            for note in notes:
                s.hit('lead', at, _brass(note, d, 1700), 0.5)
            s.hit('drum', at, perc('taiko'), 0.6)
        target = -20
    elif kind == 'studio':
        # T, 3, 3 fall into place, the slash crosses, the word appears: the beats are those of `studioIdent` in src/ui/motion/logo.ts,
        # counted from the landing of the first block.
        s = Song(125, 1, tail=1.0)
        at_s = lambda x: x * 125 / 60  # noqa: E731
        s.hit('drum', 0, kick('big'), 1)
        s.hit('lead', 0, chord(['E2', 'B2', 'E3'], 0.8, 2600, 0.2, 200, 12, 5) * decay(0.8, 0.3, 0.003), 0.7)
        for at, note in ((.19, 'B5'), (.38, 'E6')):
            s.hit('lead', at_s(at), stereo(bell(hz(note), 0.7, 0.13, 0.8)), 0.45)
            s.hit('drum', at_s(at), kick('house'), 0.5)
            s.hit('clap', at_s(at), clap_hit(1), 0.35)
        air = noise(seconds(0.26), np.random.default_rng(31), -1) * points(0.26, (0, 0), (0.2, 1), (0.26, 0)) ** 2
        s.hit('fx', at_s(.46), np.stack([air * np.linspace(1, 0.2, len(air)), air * np.linspace(0.2, 1, len(air))]), 0.8)
        for note in ('E2', 'E3', 'B3', 'F#4', 'B4'):
            s.hit('lead', at_s(.96), _brass(note, 0.9, 4200), 0.34)
        s.hit('drum', at_s(.96), kick('big'), 0.7)
        target = -17
    else:
        # The two strokes of the 11 dropping like bars, then the leap and a stadium around it.
        s = Song(125, 2, tail=1.6)
        for at in (0, .5):
            s.hit('drum', at, kick('big'), 0.9)
            s.hit('clap', at, clap_hit(2, 1.6), 0.7)
            s.hit('lead', at, chord(['E2', 'E3', 'B3'], 0.34, 5200, 0.08, 200, 14, 5) * decay(0.34, 0.14, 0.002), 0.9)
        for note in ('A2', 'E3', 'A3', 'E4', 'A4'):
            s.hit('lead', 1, _brass(note, 0.9, 5200), 0.42)
        for note in ('B2', 'F#3', 'B3', 'F#4', 'B4', 'E5'):
            s.hit('lead', 3, _brass(note, 1.9, 6000), 0.42)
        for at in (1, 3):
            s.hit('drum', at, kick('big'), 1)
            s.hit('fx', at, hat('crash'), 0.4)
        for at, note in ((3, 'B5'), (3.25, 'E6'), (3.5, 'F#6'), (3.75, 'B6')):
            s.hit('lead', at, stereo(bell(hz(note), 0.9, 0.22, 0.6)), 0.16)
        target = -15
    t = s.tracks
    x = eq(t['lead'], (2600, 2, .8), low=70) * 0.8 + t.get('drum', 0) * 0.6 + t.get('clap', 0) * 0.5 + t.get('fx', 0) * 0.3
    x = x + s.room(eq(t['lead'], low=200) * 0.8 + t.get('clap', 0) * 0.6, 'stadium', 0.45)
    y = s.master(x, target)
    return fade(y, 0, 0.6)
