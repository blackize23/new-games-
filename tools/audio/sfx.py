"""Hits, metal, cords, breath and buttons. Every sound is layers with a job: transient (what), body (how heavy), tail (where)."""
from __future__ import annotations

import numpy as np

from dsp import (SR, TAU, bandpass, db, decay, drive, fade, grains, highpass, limiter, lowpass, noise, points, resonator, reverb, seconds,
                 stereo, sweep, timeline, width)

# Pitches shared with the music: everything tuned lives in E minor.
E5, B5, E6 = 659.26, 987.77, 1318.5
#: Notes of the interface: they belong to C minor, the key of the menu, and to E minor, the key of the match.
G4, C5, D5, G5 = 392.0, 523.25, 587.33, 783.99


def mix(dur: float, *layers: tuple[float, np.ndarray, float]) -> np.ndarray:
    """Sum mono or stereo layers given as (start seconds, signal, gain)."""
    n = seconds(dur)
    out = np.zeros((2, n))
    for at, x, g in layers:
        s = stereo(x) if x.ndim == 1 else x
        i = seconds(at)
        e = min(n, i + s.shape[1])
        if e > i:
            out[:, i:e] += s[:, :e - i] * g
    return out


def finish(x: np.ndarray, peak_db: float, tail: float = 0.05, hard: float = 0.0) -> np.ndarray:
    """Clean the bottom, set the peak and close without a click. The start is left untouched: attacks stay at
    sample zero. `hard` saturates the whole hit: more weight for the same peak, and harmonics a phone can play."""
    if hard:
        x = np.tanh(x / np.abs(x).max() * hard)
    y = np.stack([highpass(x[c], 28) for c in range(2)])
    return limiter(fade(y / np.abs(y).max() * db(peak_db + 1), 0, tail), peak_db, 0.002, 0.05)


def thud(rng: np.random.Generator, dur: float, f: float, tau: float, bend: float = 0.6, grit: float = 0.6, partials: tuple[tuple[float, float, float], ...] = ((1, 1, 1), (1.83, .4, .6), (2.71, .2, .42), (3.9, .1, .3))) -> np.ndarray:
    """Something soft and hollow being hit: partials that drop in pitch while it is squashed, inside a burst of noise around
    the same pitch. Without that noise it would be a drum, not an object."""
    t = timeline(dur)
    glide = 1 + bend * np.exp(-t / 0.009)
    tone = sum(a * np.sin(TAU * np.cumsum(f * r * glide) / SR) * decay(dur, tau * k, 0.0006) for r, a, k in partials)
    burst = bandpass(rng.standard_normal(len(t)), f * 0.7, f * 3.4) * decay(dur, tau * 0.75, 0.0005)
    return tone + burst * grit * 1.5


# ── The ball ──

def strike(style: str, variant: int) -> np.ndarray:
    """Boot on ball: leather slap, the hollow 'pok' of the bladder, weight underneath, grass and the answer of the stands."""
    rng = np.random.default_rng(1000 + variant * 17 + sum(map(ord, style)))
    p = {
        'soft':   dict(slap=.75, st=.0035, pok=.9, pt=.028, low=.22, lt=.035, wind=.05, room=.15, level=-5.0, click=.30, f=236),
        'placed': dict(slap=1.10, st=.0042, pok=1.0, pt=.031, low=.40, lt=.045, wind=.10, room=.20, level=-3.0, click=.60, f=222),
        'power':  dict(slap=1.80, st=.0062, pok=1.0, pt=.036, low=.80, lt=.070, wind=.20, room=.28, level=-2.5, click=1.0, f=204),
        'chip':   dict(slap=.55, st=.0030, pok=1.0, pt=.024, low=.12, lt=.030, wind=.03, room=.15, level=-5.0, click=.20, f=262),
    }[style]
    f = p['f'] * rng.uniform(0.95, 1.05)
    dur = 0.55
    t = timeline(dur)
    # Transient: a millisecond of everything, then the skin.
    slap = highpass(rng.standard_normal(len(t)), 900) * decay(dur, p['st'], 0.0002)
    slap = resonator(slap, rng.uniform(1700, 2100), 1400) * 1.6 + bandpass(slap, 2600, 9000) * 0.7
    click = resonator(rng.standard_normal(len(t)) * decay(dur, 0.0014, 0.0002), rng.uniform(920, 1120), 260) * 3
    # Body: the ball rings as a shell with air inside.
    pok = thud(rng, dur, f, p['pt'], 0.55, 0.8, ((1, 1, 1), (1.83, .62, .75), (2.71, .36, .55), (3.9, .2, .4), (5.6, .1, .3)))
    low = np.sin(TAU * np.cumsum(58 + 150 * np.exp(-t / 0.012)) / SR) * decay(dur, p['lt'], 0.0006)
    thump = drive(pok * 0.8 * p['pok'] + low * p['low'], 1.5)
    turf = grains(0.16, points(0.16, (0, 900), (0.05, 600), (0.16, 200)), rng, (0.0008, 0.002), (1400, 6500)) * points(0.16, (0, 1), (0.05, 0.6), (0.16, 0)) * 0.2
    gust = bandpass(noise(seconds(0.5), rng, -2), 350, 2600) * points(0.5, (0, 0), (0.05, 1), (0.18, 0.4), (0.5, 0))
    dry = mix(dur, (0, slap, 0.98 * p['slap']), (0, click, 0.55 * p['click']), (0, thump, 1.0), (0.004, turf, 1.0), (0.015, gust, p['wind']))
    return finish(reverb(dry, 'stadium', p['room'], tail=0.7 if style == 'power' else 0.45), p['level'], 0.12, {'soft': 1.0, 'chip': 1.0, 'placed': 1.9, 'power': 3.0}[style])


def perfect(variant: int) -> np.ndarray:
    """Layer for the sweet spot: a deep push and a tuned ring, E over B, so the player hears the timing."""
    rng = np.random.default_rng(1100 + variant)
    dur = 1.1
    t = timeline(dur)
    push = drive(np.sin(TAU * np.cumsum(43 + 95 * np.exp(-t / 0.05)) / SR) * decay(dur, 0.2, 0.001), 1.6)
    ring_ = sum(a * np.sin(TAU * fr * t + rng.uniform(0, 6)) * decay(dur, k, 0.001) for fr, a, k in ((E5, .5, .22), (B5, .42, .3), (E6, .3, .24), (E6 * 1.502, .16, .15), (E6 * 2.01, .1, .09)))
    air = highpass(rng.standard_normal(len(t)), 5000) * decay(dur, 0.05, 0.001)
    return finish(reverb(mix(dur, (0, push, 0.9), (0, ring_, 0.34), (0, air, 0.1)), 'stadium', 0.3, tail=0.5), -4, 0.3)


def bounce(variant: int) -> np.ndarray:
    """Ball on grass: softer, lower, damp."""
    rng = np.random.default_rng(1200 + variant)
    dur = 0.3
    t = timeline(dur)
    pok = thud(rng, dur, rng.uniform(150, 176), 0.034, 0.35, 0.6)
    slap = bandpass(rng.standard_normal(len(t)), 500, 3200) * decay(dur, 0.007, 0.0004)
    blades = grains(0.1, 500, rng, (0.0006, 0.0016), (1800, 6000)) * points(0.1, (0, 1), (0.1, 0)) * 0.12
    return finish(reverb(mix(dur, (0, pok, 1), (0, slap, 0.32), (0.003, blades, 1)), 'stadium', 0.12, tail=0.2), -5, 0.08)


def net(variant: int) -> np.ndarray:
    """The reason to play: cords whipped by the ball (swish), the mesh taking the weight (thud), rings on the posts settling."""
    rng = np.random.default_rng(1300 + variant)
    dur = 1.15
    n = seconds(dur)
    t = timeline(dur)
    # Hundreds of cords flicked in a wave that runs outwards: dense and bright first, sparse and darker after.
    flick = grains(0.75, points(0.75, (0, 2600), (0.035, 5200), (0.16, 2100), (0.4, 420), (0.75, 0)), rng, (0.0004, 0.0013), (2300, 8800))
    late = grains(0.9, points(0.9, (0, 0), (0.1, 700), (0.35, 380), (0.9, 0)), rng, (0.0009, 0.0028), (1100, 4200))
    hiss = rng.standard_normal(n)
    env = points(dur, (0, 0.25), (0.022, 1), (0.075, 0.62), (0.2, 0.2), (0.5, 0.04), (dur, 0))
    bright, dark = bandpass(hiss, 3400, 10500), bandpass(hiss, 1300, 4300)
    slide = points(dur, (0, 1), (0.06, 0.8), (0.28, 0.0), (dur, 0))
    swish = (bright * slide + dark * (1 - slide) * 0.9) * env
    # A second, softer breath when the mesh falls back.
    back = bandpass(rng.standard_normal(n), 1500, 5200) * points(dur, (0, 0), (0.24, 0), (0.33, 0.22), (0.55, 0.05), (dur, 0))
    f = 92 * rng.uniform(0.94, 1.06)
    thud = np.sin(TAU * np.cumsum(f * (1 + 0.7 * np.exp(-t / 0.02))) / SR) * decay(dur, 0.075, 0.004)
    canvas = bandpass(rng.standard_normal(n), 180, 900) * decay(dur, 0.03, 0.002)
    rings = np.zeros(n)
    for _ in range(9):
        i = seconds(0.05 + rng.gamma(2, 0.07))
        fr = rng.uniform(3300, 6400)
        k = np.arange(min(seconds(0.06), n - i)) / SR
        rings[i:i + len(k)] += (np.sin(TAU * fr * k) + 0.6 * np.sin(TAU * fr * 1.53 * k)) * np.exp(-k / 0.012) * rng.uniform(0.2, 1)
    side = np.stack([bandpass(rng.standard_normal(n), 2600, 9500) for _ in range(2)]) * env * 0.5
    flick *= points(0.75, (0, 1), (0.12, 0.8), (0.4, 0.3), (0.75, 0))
    late *= points(0.9, (0, 1), (0.3, 0.7), (0.9, 0))
    dry = mix(dur, (0, swish, 0.55), (0, side, 0.55), (0, flick, 0.4), (0, late, 0.36), (0, back, 0.5), (0, thud, 0.85), (0, canvas, 0.42), (0, rings, 0.035))
    return finish(reverb(dry, 'stadium', 0.2, tail=0.35), -2.5, 0.25)


def metal(part: str, variant: int) -> np.ndarray:
    """Woodwork: an aluminium tube struck off-centre. Free-beam modes (1 : 2.76 : 5.40 : 8.93 : 13.3), each split in two so it beats."""
    rng = np.random.default_rng(1400 + variant + (50 if part == 'bar' else 0))
    dur = 2.0
    t = timeline(dur)
    f1 = (212 if part == 'bar' else 318) * rng.uniform(0.985, 1.015)
    ratios = (1, 2.757, 5.404, 8.933, 13.34, 18.64)
    # The low mode is short because the ground holds the posts; the clank lives in modes two to four.
    gains = (0.5, 1.0, 0.85, 0.6, 0.36, 0.2)
    taus = (0.2, 0.3, 0.24, 0.15, 0.085, 0.05)
    tone = np.zeros(len(t))
    for r, g, k in zip(ratios, gains, taus):
        g *= rng.uniform(0.6, 1.25)
        split = 1 + rng.uniform(0.0018, 0.005)
        for m in (1.0, split):
            tone += 0.5 * g * np.sin(TAU * f1 * r * m * t + rng.uniform(0, 1.2)) * decay(dur, k * (1.0 if m == 1.0 else 0.8), 0.0004)
    # Shell modes of the thin tube wall: the 'tonk' that says hollow.
    for fr, g, k in ((1130, 0.5, 0.05), (1710, 0.4, 0.035), (2690, 0.25, 0.022)):
        tone += g * np.sin(TAU * fr * rng.uniform(0.96, 1.04) * t) * decay(dur, k, 0.0003)
    ball = thud(rng, dur, 172, 0.034)
    snap = bandpass(rng.standard_normal(len(t)), 1500, 8000) * decay(dur, 0.003, 0.0002)
    shake = grains(0.8, points(0.8, (0, 0), (0.06, 160), (0.8, 0)), rng, (0.001, 0.003), (3000, 6200)) * 0.03
    dry = mix(dur, (0, tone, 0.36), (0, ball, 0.9), (0, snap, 0.7), (0.03, shake, 1))
    return finish(reverb(dry, 'stadium', 0.3, tail=0.5), -2.2, 0.5, 1.6)


# ── The keeper ──

def glove(kind: str, variant: int) -> np.ndarray:
    """Latex on leather. A catch is two hands closing and staying; a parry is a slap that lets go; fingertips barely brush."""
    rng = np.random.default_rng(1500 + variant + {'catch': 0, 'parry': 20, 'tip': 40}[kind])
    dur = 0.4
    t = timeline(dur)
    k = {'catch': (0.9, 0.042, 148, 0.75, -3.5), 'parry': (1.0, 0.034, 186, 1.15, -2.4), 'tip': (0.35, 0.02, 235, 0.8, -6.0)}[kind]
    body = drive(thud(rng, dur, k[2] * rng.uniform(0.95, 1.05), k[1], 0.5, 0.9, ((1, 1, 1), (1.83, .55, .7), (2.71, .32, .5), (3.9, .18, .35))), 1.4)
    palm = resonator(rng.standard_normal(len(t)) * decay(dur, 0.006, 0.0003), rng.uniform(780, 980), 380) * 3.2
    latex = bandpass(rng.standard_normal(len(t)), 2200, 7600) * decay(dur, 0.0045, 0.0002)
    layers = [(0, body, k[0]), (0, palm, 0.95 * k[3]), (0, latex, 1.0 * k[3])]
    if kind == 'catch':
        second = resonator(rng.standard_normal(seconds(0.1)) * decay(0.1, 0.008, 0.001), 640, 300) * 2.4
        squeak = sweep(0.09, points(0.09, (0, 1500), (0.09, 980))) * points(0.09, (0, 0), (0.03, 1), (0.09, 0))
        layers += [(0.019 + rng.uniform(0, 0.006), second, 0.55), (0.05, bandpass(noise(seconds(0.16), rng, -3), 500, 2600) * points(0.16, (0, 0), (0.05, 1), (0.16, 0)), 0.09), (0.045, squeak, 0.012)]
    return finish(reverb(mix(dur, *layers), 'stadium', 0.16, tail=0.4), k[4], 0.12, 1.0 if kind == 'tip' else 2.0)


def landing(variant: int) -> np.ndarray:
    """Eighty kilos on turf: shoulder, hip, slide, and the air leaving the chest."""
    rng = np.random.default_rng(1600 + variant)
    dur = 0.75
    t = timeline(dur)
    def fall(f: float, k: float) -> np.ndarray:
        x = np.sin(TAU * np.cumsum(f * (1 + 0.8 * np.exp(-t / 0.014))) / SR) * decay(dur, k, 0.002)
        return drive(x + bandpass(rng.standard_normal(len(t)), 90, 520) * decay(dur, k * 0.6, 0.002) * 0.7, 1.5)
    slide = grains(0.55, points(0.55, (0, 300), (0.09, 2300), (0.3, 900), (0.55, 300)), rng, (0.0007, 0.002), (1100, 5200)) * points(0.55, (0, 1), (0.2, 0.8), (0.55, 0)) * 0.13
    drag = bandpass(noise(seconds(0.5), rng, -2), 500, 3000) * points(0.5, (0, 0), (0.08, 1), (0.3, 0.35), (0.5, 0))
    gasp = bandpass(rng.standard_normal(seconds(0.2)), 480, 1500) * points(0.2, (0, 0), (0.03, 1), (0.2, 0))
    second = 0.075 + rng.uniform(0, 0.03)
    return finish(reverb(mix(dur, (0, fall(74, 0.06), 1), (second, fall(92, 0.04), 0.5), (0.03, slide, 1), (0.03, drag, 0.2), (0.05, gasp, 0.07)), 'stadium', 0.1, tail=0.25), -4, 0.15)


def skid(variant: int) -> np.ndarray:
    """The body after the landing: shirt and hip dragging over wet turf until the friction wins."""
    rng = np.random.default_rng(1650 + variant)
    dur = rng.uniform(0.62, 0.74)
    speed = points(dur, (0, 0.2), (0.05, 1), (dur * 0.45, 0.55), (dur, 0))
    blades = grains(dur, 3400 * speed ** 1.4 + 60, rng, (0.0006, 0.0018), (1400, 7200)) * speed * 0.16
    cloth = bandpass(noise(seconds(dur), rng, -3), 260, 2400)
    # The drag sinks as it slows down, and judders where the turf grips.
    cloth = cloth * speed ** 1.3 * (0.78 + 0.22 * np.sin(TAU * np.cumsum(9 + 22 * speed) / SR + rng.uniform(0, 6)))
    return finish(reverb(mix(dur, (0, blades, 1), (0, cloth, 0.34)), 'stadium', 0.08, tail=0.15), -9, 0.12)


def slide(variant: int) -> np.ndarray:
    """The scorer on his knees: two of them land, not quite together, then cotton and wet grass that slow down and stop with a jerk."""
    rng = np.random.default_rng(1660 + variant)
    dur = 1.3
    t = timeline(dur)
    speed = points(dur, (0, 0.55), (0.05, 1), (0.45, 0.72), (0.95, 0.3), (1.2, 0.05), (dur, 0))
    knees = mix(0.3, (0, thud(rng, 0.25, 96, 0.04, 0.8, 1.0), 1), (0.034 + rng.uniform(0, 0.02), thud(rng, 0.22, 118, 0.032, 0.7, 1.0), 0.75)).mean(0)
    blades = grains(dur, 4600 * speed ** 1.5 + 40, rng, (0.0005, 0.0016), (1700, 8200)) * speed * 0.15
    # Water thrown up by the shins falls back a moment later.
    drops = grains(dur, points(dur, (0, 0), (0.12, 300), (0.5, 240), (1.1, 60), (dur, 0)), rng, (0.0012, 0.0035), (900, 3400)) * 0.09
    cloth = bandpass(noise(len(t), rng, -3), 240, 2100) * speed ** 1.2 * (0.8 + 0.2 * np.sin(TAU * np.cumsum(7 + 26 * speed) / SR + rng.uniform(0, 6)))
    jerk = bandpass(noise(seconds(0.12), rng, -3), 180, 1400) * points(0.12, (0, 0), (0.02, 1), (0.12, 0))
    return finish(reverb(mix(dur, (0, knees, 0.8), (0.01, blades, 1), (0.05, drops, 1), (0, cloth, 0.3), (1.13, jerk, 0.16)), 'stadium', 0.08, tail=0.15), -5, 0.12, 1.3)


def whiff(variant: int) -> np.ndarray:
    """The ball goes past: air torn by a panelled sphere, coming, passing, leaving. Nothing is touched."""
    rng = np.random.default_rng(1670 + variant)
    dur = 0.62
    t = timeline(dur)
    pass_at = 0.13
    near = 1 / (1 + ((t - pass_at) / 0.06) ** 2)
    # Doppler: the band falls as the ball goes by.
    shift = 1 - 0.24 * np.tanh((t - pass_at) / 0.05)
    tear = resonator(noise(len(t), rng, -1), 1150, 900) * (1.1 - shift * 0.4) + resonator(noise(len(t), rng, -1), 620, 520) * shift
    flutter = np.sin(TAU * np.cumsum(172 * shift) / SR) * 0.32 + np.sin(TAU * np.cumsum(344 * shift) / SR) * 0.12
    x = tear * near ** 0.8 + flutter * near + bandpass(rng.standard_normal(len(t)), 3000, 9000) * near ** 1.6 * 0.22
    return finish(reverb(stereo(x), 'stadium', 0.1, tail=0.12), -7, 0.1)


def board(variant: int) -> np.ndarray:
    """Wide: the ball slaps an advertising board. A big thin panel on steel feet: a flat 'dom' that rattles."""
    rng = np.random.default_rng(1680 + variant)
    dur = 0.75
    t = timeline(dur)
    f = 88 * rng.uniform(0.95, 1.06)
    panel = sum(g * np.sin(TAU * f * r * (1 + 0.12 * np.exp(-t / 0.02)) * t + rng.uniform(0, 1)) * decay(dur, k, 0.0006) for r, g, k in ((1, 1, 0.11), (1.59, 0.75, 0.085), (2.14, 0.6, 0.07), (2.92, 0.42, 0.05), (4.1, 0.3, 0.035), (5.9, 0.18, 0.025)))
    slap = bandpass(rng.standard_normal(len(t)), 700, 5200) * decay(dur, 0.007, 0.0003)
    rattle = grains(0.5, points(0.5, (0, 0), (0.015, 420), (0.18, 150), (0.5, 0)), rng, (0.001, 0.003), (1500, 4200)) * points(0.5, (0, 1), (0.5, 0.1)) * 0.12
    return finish(reverb(mix(dur, (0, panel, 0.6), (0, slap, 0.55), (0.008, rattle, 1)), 'stadium', 0.35, tail=0.4), -4, 0.2, 1.4)


def seats(variant: int) -> np.ndarray:
    """Over: the ball comes down among empty plastic seats, far away. Three knocks, each softer, and a seat that flaps."""
    rng = np.random.default_rng(1690 + variant)
    dur = 1.0
    out = []
    at, g = 0.0, 1.0
    for _ in range(4):
        d = 0.2
        t = timeline(d)
        f = rng.uniform(300, 430)
        shell = sum(a * np.sin(TAU * f * r * t + rng.uniform(0, 1)) * decay(d, k, 0.0005) for r, a, k in ((1, 1, 0.03), (1.72, 0.8, 0.022), (2.63, 0.55, 0.015), (4.4, 0.3, 0.009)))
        out.append((at, shell + bandpass(rng.standard_normal(len(t)), 900, 4500) * decay(d, 0.005, 0.0003) * 0.8, g))
        at += rng.uniform(0.1, 0.19)
        g *= rng.uniform(0.45, 0.62)
    return finish(reverb(mix(dur, *out), 'stadium', 0.75, dry=0.7, tail=0.6), -6, 0.3)


def net_corner(variant: int) -> np.ndarray:
    """Top corner: no soft pocket up there. The cords are tight, the stanchion shakes, hooks and bar ring, and the dew falls down."""
    rng = np.random.default_rng(1700 + 60 + variant)
    dur = 1.1
    n = seconds(dur)
    t = timeline(dur)
    crack = bandpass(rng.standard_normal(n), 2400, 12000) * decay(dur, 0.016, 0.0003)
    whip = grains(0.4, points(0.4, (0, 6800), (0.03, 4200), (0.12, 900), (0.4, 0)), rng, (0.0003, 0.0009), (3800, 11500)) * 0.55
    # The cable of the corner is a string: a short high twang that falls.
    f = 1480 * rng.uniform(0.96, 1.05)
    twang = sum(a * np.sin(TAU * np.cumsum(f * r * (1 + 0.09 * np.exp(-t / 0.03))) / SR) * decay(dur, k, 0.0006) for r, a, k in ((1, 1, 0.13), (2.01, 0.6, 0.09), (3.03, 0.35, 0.06), (4.08, 0.18, 0.04)))
    pole = sum(a * np.sin(TAU * p * t + rng.uniform(0, 2)) * decay(dur, k, 0.0008) for p, a, k in ((411, 0.8, 0.1), (1133, 0.55, 0.08), (2221, 0.35, 0.05)))
    hooks = np.zeros(n)
    for _ in range(14):
        i = seconds(0.02 + rng.gamma(1.8, 0.05))
        k = np.arange(min(seconds(0.08), n - i)) / SR
        hooks[i:i + len(k)] += np.sin(TAU * rng.uniform(4200, 8200) * k) * np.exp(-k / 0.018) * rng.uniform(0.3, 1)
    dew = grains(1.0, points(1.0, (0, 0), (0.2, 0), (0.4, 220), (1.0, 40)), rng, (0.0008, 0.002), (2600, 7000)) * 0.1
    return finish(reverb(mix(dur, (0, crack, 0.8), (0, whip, 0.8), (0, twang, 0.2), (0, pole, 0.26), (0, hooks, 0.12), (0, dew, 1), (0, thud(rng, dur, 150, 0.03), 0.5)), 'stadium', 0.26, tail=0.45), -4.5, 0.3, 1.2)


def footstep(variant: int) -> np.ndarray:
    """Studs in wet grass."""
    rng = np.random.default_rng(1700 + variant)
    dur = 0.17
    t = timeline(dur)
    heel = np.sin(TAU * np.cumsum(88 * rng.uniform(0.9, 1.12) * (1 + 0.6 * np.exp(-t / 0.01))) / SR) * decay(dur, 0.022, 0.0012)
    press = bandpass(rng.standard_normal(len(t)), 260, 1500) * decay(dur, 0.013, 0.0012)
    grass = grains(dur, points(dur, (0, 900), (0.03, 2100), (0.09, 600), (dur, 0)), rng, (0.0006, 0.0016), (1700, 6800)) * points(dur, (0, 0.8), (0.03, 1), (dur, 0)) * 0.1
    return finish(reverb(mix(dur, (0, heel, 1), (0, press, 0.4), (0, grass, 1)), 'stadium', 0.05, tail=0.1), -8, 0.04)


# ── Referee and body ──

def _pea(dur: float, rng: np.random.Generator, push: float) -> np.ndarray:
    """Pea whistle: two close chambers that beat, chopped by a cork ball."""
    t = timeline(dur)
    rate = 34 * rng.uniform(0.94, 1.06) * (1 + 0.12 * np.clip(t / 0.2, 0, 1))
    spin = np.cumsum(rate) / SR
    chop = 0.5 + 0.5 * np.cos(TAU * spin + 0.6 * np.sin(TAU * spin * 0.27))
    lift = 1 - 0.09 * np.exp(-t / 0.018)
    tone = np.zeros(len(t))
    for f, g in ((2380 * push, 1.0), (2467 * push, 0.8), (4790 * push, 0.16), (7140 * push, 0.05)):
        tone += g * np.sin(TAU * np.cumsum(f * lift * (1 + 0.011 * (chop - 0.5))) / SR + rng.uniform(0, 6))
    air = bandpass(rng.standard_normal(len(t)), 1900, 6500) * 0.34
    env = points(dur, (0, 0), (0.012, 1), (dur - 0.05, 0.94), (dur, 0))
    return (tone * (0.36 + 0.64 * chop) + air * (0.5 + 0.5 * chop)) * env * 0.4


def whistle(kind: str, variant: int = 0) -> np.ndarray:
    """Short: play. Long: it is over, three blasts."""
    rng = np.random.default_rng(1800 + variant + (30 if kind == 'long' else 0))
    if kind == 'short':
        d = 0.34 + 0.05 * variant
        return finish(reverb(mix(d, (0, _pea(d, rng, 1 + 0.012 * (variant - 1)), 1)), 'stadium', 0.3, tail=0.9), -5, 0.4)
    return finish(reverb(mix(2.25, (0, _pea(0.24, rng, 1), 1), (0.36, _pea(0.24, rng, 1), 1), (0.74, _pea(1.45, rng, 1.012), 1)), 'stadium', 0.3, tail=1.0), -4, 0.5)


def heartbeat(variant: int) -> np.ndarray:
    """Lub-dub from inside the chest. Upper partials keep it audible on a phone."""
    rng = np.random.default_rng(1900 + variant)
    dur = 0.62
    t = timeline(dur)
    def beat(f: float, k: float) -> np.ndarray:
        x = np.sin(TAU * np.cumsum(f * (1 + 0.5 * np.exp(-t / 0.02))) / SR) * decay(dur, k, 0.009)
        # The knock of the valves against the ribs: this is the part a small speaker can play.
        knock = np.sin(TAU * f * 3.1 * t) * decay(dur, k * 0.55, 0.004) + 0.6 * np.sin(TAU * f * 4.7 * t) * decay(dur, k * 0.4, 0.004)
        wall = np.sin(TAU * f * 7.7 * t) * decay(dur, k * 0.6, 0.004) + bandpass(rng.standard_normal(len(t)), 330, 640) * decay(dur, k * 0.45, 0.004) * 1.1
        return drive(x, 3.2) * 0.8 + knock * 0.75 + wall * 0.62 + lowpass(rng.standard_normal(len(t)), 340) * decay(dur, k * 0.5, 0.006) * 0.9
    x = lowpass(mix(dur, (0, beat(52, 0.055), 1), (0.24, beat(66, 0.038), 0.62)).mean(0) * 2, 900)
    return finish(reverb(x, 'room', 0.12, tail=0.1), -3, 0.1)


def breath(kind: str, variant: int = 0) -> np.ndarray:
    """Air through a throat: rising formants in, falling formants out. `nervous` is a short shaky in-out."""
    rng = np.random.default_rng(2000 + variant + {'nervous': 0, 'exhale': 20}[kind])
    def air(dur: float, start: tuple[float, ...], end: tuple[float, ...], shake: float) -> np.ndarray:
        src = noise(seconds(dur), rng, -1.5)
        k = points(dur, (0, 0), (dur, 1))
        y = sum(resonator(src, a, 170 + a * 0.08) * (1 - k) + resonator(src, b, 170 + b * 0.08) * k for a, b in zip(start, end))
        y = highpass(y, 420) + bandpass(src, 3500, 9000) * 0.12
        return y * (1 - shake * (0.5 + 0.5 * np.sin(TAU * 7.3 * timeline(dur) + rng.uniform(0, 6))))
    if kind == 'exhale':
        x = air(1.15, (620, 1350, 2600), (430, 980, 2300), 0.12) * points(1.15, (0, 0), (0.12, 1), (0.5, 0.55), (1.15, 0))
        return finish(reverb(x, 'room', 0.15, tail=0.15), -8, 0.1)
    d1, d2 = rng.uniform(0.42, 0.5), rng.uniform(0.5, 0.6)
    inn = air(d1, (520, 1500, 2700), (760, 1900, 3100), 0.35) * points(d1, (0, 0), (d1 * 0.6, 1), (d1, 0))
    out = air(d2, (640, 1300, 2500), (460, 1000, 2300), 0.45) * points(d2, (0, 0), (0.09, 1), (d2, 0))
    return finish(reverb(mix(d1 + d2 + 0.05, (0, inn, 0.8), (d1 + 0.05, out, 1)), 'room', 0.15, tail=0.1), -9, 0.08)


# ── Interface ──

def _pluck(f: float, dur: float, tau: float, bright: float = 1.0) -> np.ndarray:
    """Digital mallet: two-operator FM with a fast index decay."""
    t = timeline(dur)
    index = 2.6 * bright * np.exp(-t / (tau * 0.35))
    return np.sin(TAU * f * t + index * np.sin(TAU * f * 2 * t)) * decay(dur, tau, 0.0008)


def _tick(rng: np.random.Generator, dur: float, lo: float, hi: float, tau: float) -> np.ndarray:
    return bandpass(rng.standard_normal(seconds(dur)), lo, hi) * decay(dur, tau, 0.0002)


def ui(kind: str, variant: int = 0) -> np.ndarray:
    """Menu sounds, on the fifth of the menu song and its neighbours."""
    rng = np.random.default_rng(2100 + variant + sum(map(ord, kind)))
    if kind == 'hover':
        x = mix(0.09, (0, _pluck((D5, G5, D5)[variant], 0.09, 0.016, 0.7), 0.6), (0, _tick(rng, 0.03, 2500, 8000, 0.0025), 0.5))
        return finish(x, -14, 0.03)
    if kind == 'click':
        t = timeline(0.16)
        knock = np.sin(TAU * np.cumsum(170 + 260 * np.exp(-t / 0.008)) / SR) * decay(0.16, 0.022, 0.0005)
        x = mix(0.16, (0, knock, 0.8), (0, _pluck(G5, 0.16, 0.03), 0.45), (0, _tick(rng, 0.04, 1800, 9000, 0.004), 0.7))
        return finish(reverb(x, 'room', 0.12, tail=0.08), -9, 0.05)
    if kind == 'confirm':
        # One, one, eleven: the motif compressed into a quarter of a second, landing with a kick.
        t = timeline(0.35)
        kick = drive(np.sin(TAU * np.cumsum(48 + 190 * np.exp(-t / 0.022)) / SR) * decay(0.35, 0.09, 0.0006), 1.8)
        x = mix(0.6, (0, kick, 0.75), (0, _pluck(G4, 0.3, 0.05, 1.2), 0.5), (0.07, _pluck(G4, 0.3, 0.05, 1.2), 0.45), (0.14, _pluck(C5, 0.42, 0.12, 1.3), 0.55),
                (0.14, _pluck(G5, 0.42, 0.11, 0.8), 0.32), (0, _tick(rng, 0.05, 2000, 10000, 0.006), 0.6))
        return finish(reverb(x, 'plate', 0.22, tail=0.35), -6, 0.2)
    if kind == 'back':
        x = mix(0.26, (0, _pluck(D5, 0.2, 0.035), 0.5), (0.055, _pluck(G4, 0.2, 0.05), 0.55), (0, _tick(rng, 0.04, 1200, 6000, 0.005), 0.5))
        return finish(reverb(x, 'room', 0.12, tail=0.1), -10, 0.06)
    if kind == 'deny':
        t = timeline(0.11)
        buzz = drive(sum(np.sin(TAU * 98 * k * t) / k for k in (1, 2, 3, 4, 5, 6)) + sum(np.sin(TAU * 103.8 * k * t) / k for k in (1, 2, 3, 4)), 1.4) * points(0.11, (0, 0), (0.004, 1), (0.08, 0.8), (0.11, 0))
        x = mix(0.3, (0, lowpass(buzz, 1500), 0.8), (0.13, lowpass(buzz, 1200), 0.75))
        return finish(reverb(x, 'room', 0.1, tail=0.08), -9, 0.05)
    # Whoosh: a shirt pulled across the screen.
    dur = 0.5
    src = noise(seconds(dur), rng, -1)
    k = points(dur, (0, 0), (0.2, 1), (dur, 0.15))
    x = bandpass(src, 300, 1100) * (1 - k) + bandpass(src, 1000, 5200) * k
    pan = points(dur, (0, 0.15), (dur, 0.85))
    s = np.stack([x * np.cos(pan * np.pi / 2), x * np.sin(pan * np.pi / 2)]) * points(dur, (0, 0), (0.17, 1), (0.3, 0.45), (dur, 0))
    return finish(reverb(s, 'plate', 0.12, tail=0.15), -9, 0.1)


def slam(variant: int = 0) -> np.ndarray:
    """A score plate dropped in place."""
    rng = np.random.default_rng(2300 + variant)
    dur = 0.7
    t = timeline(dur)
    boom = drive(np.sin(TAU * np.cumsum(50 + 130 * np.exp(-t / 0.025)) / SR) * decay(dur, 0.12, 0.0008), 2)
    plate = sum(a * np.sin(TAU * f * t + rng.uniform(0, 6)) * decay(dur, k, 0.0004) for f, a, k in ((466, .5, .06), (747, .4, .045), (1310, .32, .035), (2240, .22, .022), (3710, .12, .014)))
    dust = _tick(rng, 0.2, 700, 7000, 0.014)
    return finish(reverb(mix(dur, (0, boom, 1), (0, plate, 1.0), (0, dust, 2.0)), 'stadium', 0.2, tail=0.35), -5, 0.2, 1.8)


def verdict() -> np.ndarray:
    """Under the strike that can end it all: the floor drops out. A falling sub, a cold bell far above it, then nothing."""
    rng = np.random.default_rng(2350)
    dur = 1.25
    t = timeline(dur)
    drop = drive(np.sin(TAU * np.cumsum(34 + 92 * np.exp(-t / 0.1)) / SR) * decay(dur, 0.3, 0.0012), 2.2)
    knock = np.sin(TAU * np.cumsum(148 + 120 * np.exp(-t / 0.02)) / SR) * decay(dur, 0.07, 0.0008)
    # The part of the blow that a phone can play.
    body = sum(a * np.sin(TAU * f * (1 + 0.25 * np.exp(-t / 0.012)) * t) * decay(dur, k, 0.0008) for f, a, k in ((392, 0.6, 0.075), (587, 0.35, 0.05)))
    cold = sum(a * np.sin(TAU * f * t + rng.uniform(0, 6)) * decay(dur, k, 0.002) for f, a, k in ((1318.5, 0.5, 0.36), (1396.9, 0.3, 0.3), (2637, 0.2, 0.16), (3951, 0.08, 0.1)))
    ending = points(dur, (0, 1), (0.8, 1), (dur - 0.02, 0), (dur, 0))
    drop, cold = drop * ending, cold * ending
    return finish(reverb(mix(dur, (0, drop, 1), (0, knock, 0.55), (0, body, 1.7), (0.012, cold, 0.3)), 'stadium', 0.22, tail=0.15), -5, 0.35, 1.2)


def replay_in() -> np.ndarray:
    """Tape dragged to slow motion: a falling suck into the replay."""
    rng = np.random.default_rng(2400)
    dur = 0.8
    f = 60 + 700 * np.exp(-timeline(dur) / 0.16)
    tone = lowpass(np.sign(np.sin(TAU * np.cumsum(f) / SR)) * 0.4 + np.sin(TAU * np.cumsum(f * 0.5) / SR), 1800)
    air = bandpass(noise(seconds(dur), rng, -1), 400, 5000)
    env = points(dur, (0, 0), (0.05, 1), (0.35, 0.5), (dur, 0))
    return finish(reverb(width(mix(dur, (0, tone * env, 0.5), (0, air * env, 0.35)), 1), 'plate', 0.3, tail=0.4), -8, 0.3)
