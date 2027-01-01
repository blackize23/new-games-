"""The winning side in the ceremony of the champions, in local space (origin at the feet, facing +Z).

Loops are two or four beats of the song long and land on the beat: the marker `beat` is the clip time of a landing (or a clap), and the
runtime keeps every loop on that grid (src/engine/CeremonyCast.ts). Gaits are made on the move and cut to one stride on the spot: the
marker `stride` is the ground that one loop covers, so that the runtime drives them by distance and no boot ever slides.

Group clips share a geometry: the embrace is a ring of radius `RING` with a man every 60 degrees around the hero, and the line behind
the cup has a man every `LINE` metres. Everybody's left arm goes over the shoulders of his neighbour, his right arm under, around the back.
"""
from __future__ import annotations

import numpy as np

from anim_core import Key, curve, flat, ramp
from anim_rig import Clip, alive

T = 28 / 60  # one beat; the runtime stretches it to the 0.4616 s of the song
RING, LINE = 0.66, 0.64
HOLD = 0.182  # half the distance between the palms on the cup
DOWN, UP = 0.08, 0.11  # a hop: the boots meet the turf this long before its deepest point and leave it this long after
BEAT_AT = T - DOWN  # clip time of a landing in every hopping loop


def _sides():
    return (("L", 1), ("R", -1))


def _base(c: Clip, lean: float = 0.0) -> Clip:
    """Neutral trunk and arms that every channel starts from."""
    c.pose(0, hipR=(0, 4 + lean * 0.4, 0), spine=(0, lean * 0.3, 0), chest=(0, lean * 0.3 - 2, 0), neck=(0, 0, 0), head=(0, -4 - lean * 0.5, 0))
    return c


def _hops(c: Clip, beats: int, height: float, feet: dict, kick: float = 0.17, hip: float = 0.895, sink: float = 0.085, sway: float = 0.02) -> None:
    """Hops on the beat: clip time 0 is the deepest point of one. `feet` = side → (x, z, yaw); `kick` is how high the heels fly behind."""
    d = beats * T
    hips = {}
    for k in range(beats):
        t, x = k * T, sway * (1 if k % 2 == 0 else -1)
        hips[t] = (x, hip - sink, 0.0)
        hips[t + UP] = Key((x * 0.5, hip + 0.025, 0.01), v=(0, height * 5.2, 0))
        hips[t + (UP + T - DOWN) / 2] = flat((0, hip + height, 0.015))
        hips[t + T - DOWN] = Key((-x * 0.5, hip + 0.015, 0.01), v=(0, -height * 5.2, 0))
    c.key("hipP", hips)
    for s, g in _sides():
        x, z, yaw = feet[s]
        for k in range(-1, beats + 2):
            a, b = k * T - DOWN, k * T + UP
            c.plant(s, a, b, x, z, yaw, land=26, land_time=0.06, off=56, off_time=0.08)
            m = (UP + T - DOWN) / 2
            # one heel flies higher than the other, in turns
            high = kick * (1.25 if (k % 2 == 0) == (s == "L") else 0.7)
            c.via(s, {k * T + m: (x * 1.06, 0.088 + height + high, z - 0.10 - high * 0.5, 38 + high * 90, yaw)})
    c.markers["beat"] = BEAT_AT
    c.opts["reach"] = 0.992


# ───────────────────────────── gaits ─────────────────────────────
def _gait(name: str, speed: float, step: float, act) -> Clip:
    """Straight run or walk of ten steps; `bake` keeps one stride out of the middle of it."""
    c = Clip(name, 10 * step, opts={"travel": True, "rootSmooth": 0.12, "gait": (4 * step, 6 * step)}, markers={"stride": 2 * step * speed})
    act(c, range(-2, 13), step, speed)
    return c


def _run_body(c: Clip, steps: range, step: float, v: float, lift: float) -> None:
    hy, hr, sp, ch = {}, {}, {}, {}
    for i in steps:
        s, g = ("L", 1) if i % 2 == 0 else ("R", -1)
        a, b = i * step, i * step + 0.155
        z = v * a + 0.27
        c.plant(s, a, b, g * 0.07, z, g * 5, land=6, off=54, land_time=0.045, off_time=0.11)
        t1 = a + 2 * step
        for u, ahead, y, pitch in ((0.34, -0.46, 0.29 + lift, 80), (0.70, 0.04, 0.24 + lift, 30)):
            t = b + (t1 - b) * u
            c.via(s, {t: (g * 0.085, y, v * t + ahead, pitch, 0)})
        hy[a] = 0.868; hy[a + 0.075] = 0.842; hy[b + 0.045] = 0.905
        hr[a] = (7 * g * -1, 13, 2 * g); sp[a] = (5 * g, 3, 0); ch[a] = (10 * g, -4, -g)
    c.key("hipP", {t: (0, y, v * t) for t, y in hy.items()})
    c.key("hipR", hr).key("spine", sp).key("chest", ch).key("head", {0: (0, -8, 0)})


def party_run() -> Clip:
    """The team-mates come: a real sprint, elbows driving, mouth open."""
    def act(c, steps, st, v):
        _run_body(c, steps, st, v, 0.13)
        for s, g in _sides():
            f, b = (0.22 * g, -0.72, 0.85), (0.55 * g, -0.62, -0.85)
            dirs, flex = {}, {}
            for i in steps:
                # the left boot lands with the right arm in front
                front = (i % 2 == 0) == (s == "R")
                dirs[i * st], flex[i * st] = (f, 102) if front else (b, 76)
            c.key(f"a{s}.dir", dirs).key(f"a{s}.flex", flex).key(f"a{s}.bend", {0: (-0.35 * g, 0.3, 1)}).key(f"a{s}.fist", {0: 0.6})
    return _gait("party_run", 5.0, 0.30, act)


def party_run_up() -> Clip:
    """The same sprint with both arms thrown to the sky: who cannot wait to get there."""
    def act(c, steps, st, v):
        _run_body(c, steps, st, v, 0.10)
        for s, g in _sides():
            dirs, flex = {}, {}
            for i in steps:
                k = 1 if (i % 2 == 0) == (s == "L") else -1
                dirs[i * st], flex[i * st] = ((0.62 * g, 0.86 + 0.16 * k, 0.16 + 0.12 * k), 26 - 14 * k)
            c.key(f"a{s}.dir", dirs).key(f"a{s}.flex", flex).key(f"a{s}.bend", {0: (-0.3 * g, 0.9, 0.5)}).key(f"a{s}.fist", {0: 0.05 if s == "L" else 0.9})
            c.key(f"a{s}.hand", {0: (-8, 0, 20)})
    return _gait("party_run_up", 5.0, 0.30, act)


def party_walk() -> Clip:
    """The captain goes for the cup: an unhurried, upright walk, chest open, hands loose."""
    def act(c, steps, st, v):
        hy, hr, sp, ch, sway = {}, {}, {}, {}, {}
        for i in steps:
            s, g = ("L", 1) if i % 2 == 0 else ("R", -1)
            a, b = i * st, i * st + st * 1.22
            c.plant(s, a, b, g * 0.085, v * a + 0.36, g * 8, land=-20, land_time=0.11, off=40, off_time=0.20)
            t = (b + a + 2 * st) / 2
            c.via(s, {t: (g * 0.09, 0.150, v * t - 0.04, 24, g * 5)})
            hy[a + 0.07] = (-0.012 * g, 0.858); hy[a + 0.30] = (0.026 * g, 0.893)
            hr[a + 0.05] = (-8 * g, 4, 2.0 * g); sp[a + 0.05] = (4 * g, 1, -1 * g); ch[a + 0.08] = (9 * g, -7, -1.5 * g)
            for arm, h in _sides():
                front = (i % 2 == 0) == (arm == "R")
                c.key(f"a{arm}.dir", {a + 0.06: (0.34 * h, -1, 0.42 if front else -0.34)}).key(f"a{arm}.flex", {a + 0.10: 34 if front else 16})
        c.key("hipP", {t: (x, y, v * t) for t, (x, y) in hy.items()}).key("hipR", hr).key("spine", sp).key("chest", ch).key("head", {0: (0, 2, 0)})
        c.both("a.bend", {0: (-0.3, 0.1, 1)}).both("a.fist", {0: 0.35})
    return _gait("party_walk", 1.5, 0.50, act)


# ───────────────────────────── loops on the beat ─────────────────────────────
def party_jump() -> Clip:
    """Two big hops with both arms in the sky: open hands in a V that closes and opens, the trunk turning to one stand and to the other."""
    c = _base(Clip("party_jump", 2 * T, loop=True))
    _hops(c, 2, 0.165, {"L": (0.13, 0.03, 10), "R": (-0.13, -0.02, -12)}, sway=0.03)
    h = T / 2 + 0.01
    c.key("hipR", {0: (9, 15, 2), h: (4, -4, 0), T: (-9, 15, -2), T + h: (-4, -4, 0)})
    c.key("spine", {0: (4, 9, 2), h: (2, -7, 0), T: (-4, 9, -2), T + h: (-2, -7, 0)})
    c.key("chest", {0: (7, 5, 3), h: (4, -12, 1), T: (-7, 5, -3), T + h: (-4, -12, -1)})
    c.key("head", {0: (-4, -12, 4), h: (-3, -8, 0), T: (4, -12, -4), T + h: (3, -8, 0)})
    for s, g in _sides():
        k = 1 if s == "L" else -1
        c.key(f"a{s}.dir", {0.02: (0.84 * g, 0.72, 0.16), h: (0.42 * g, 1, 0.02 + 0.10 * k), T + 0.02: (0.88 * g, 0.66, 0.20), T + h: (0.50 * g, 1, 0.02 - 0.10 * k)})
        c.key(f"a{s}.bend", {0: (-0.25 * g, 1, 0.45)}).key(f"a{s}.flex", {0.03: 50, h: 10, T + 0.03: 56, T + h: 14})
        c.key(f"a{s}.fist", {0: 0.0 if s == "L" else 0.15, h: -0.08}).key(f"a{s}.hand", {0: (14, 8, 10), h: (-14, -8, 10), T: (14, 8, 10), T + h: (-14, -8, 10)})
    return c


def party_fist() -> Clip:
    """Two hops with the right fist punching the sky on every beat and the left arm wide, pulling the others along."""
    c = _base(Clip("party_fist_R", 2 * T, loop=True))
    _hops(c, 2, 0.12, {"L": (0.15, 0.08, 14), "R": (-0.15, -0.05, -14)}, sway=-0.025)
    h = T / 2 + 0.01
    c.key("hipR", {0: (14, 15, 3), h: (-2, -2, -2), T: (10, 17, 3), T + h: (-6, -3, -2)})
    c.key("spine", {0: (5, 9, 3), h: (-2, -6, -2), T: (4, 10, 3), T + h: (-4, -6, -2)})
    c.key("chest", {0: (10, 5, 4), h: (-8, -10, -4), T: (8, 7, 4), T + h: (-12, -11, -4)})
    c.key("head", {0: (-10, -10, 2), h: (4, -6, 4), T: (-8, -12, -3), T + h: (6, -6, 3)})
    c.key("aR.dir", {0.02: (-0.72, 0.30, 0.42), h: (-0.30, 1, 0.14), T + 0.02: (-0.76, 0.22, 0.40), T + h: (-0.36, 1, 0.06)})
    c.key("aR.bend", {0: (0.2, 1, 0.3)}).key("aR.flex", {0.03: 112, h: 12, T + 0.03: 118, T + h: 16}).key("aR.fist", {0: 1.0})
    c.key("aL.dir", {0.04: (0.86, -0.34, 0.28), h: (0.95, 0.16, 0.12), T + 0.04: (0.84, -0.20, 0.40), T + h: (0.92, 0.34, 0.22)})
    c.key("aL.bend", {0: (0, 1, 0.3)}).key("aL.flex", {0: 52, h: 26, T: 60, T + h: 22}).key("aL.fist", {0: 0.0}).key("aL.hand", {0: (0, 0, -50), h: (-20, 0, -50), T: (0, 0, -50), T + h: (-20, 0, -50)})
    return c


def party_clap() -> Clip:
    """Applause in time, hands at the height of the chin, weight rocking from one leg to the other, chin up."""
    c = _base(Clip("party_clap", 2 * T, loop=True))
    for s, g in _sides():
        c.plant(s, -9, 99, g * 0.155, 0.05 * g, g * 14)
    w = 2 * np.pi / T
    c.key("hipP", {0: (0.045, 0.868, 0), T * 0.5: (0.0, 0.888, 0.01), T: (-0.045, 0.868, 0), T * 1.5: (0.0, 0.888, 0.01)})
    c.key("hipR", {0: (6, 4, 4), T: (-6, 4, -4)}).key("spine", {0: (-2, 2, -2), T: (2, 2, 2)}).key("chest", {0: (4, -2, -3), T: (-4, -2, 3)})
    c.key("head", {0: (4, -6, 3), T: (-4, -6, -3)}).add("chest", lambda t: np.stack([0 * t, 3.0 * np.cos(w * t), 0 * t], -1)).add("head", lambda t: np.stack([0 * t, 3.5 * np.cos(w * t - 0.5), 0 * t], -1))
    for s, g in _sides():
        near, far = (0.030 * g, 0.02 * g, 0.34), (0.21 * g, 0.05 * g, 0.30)
        c.key(f"a{s}.ik", {0: 1}).key(f"a{s}.oriW", {0: 1}).key(f"a{s}.fist", {0: 0.05})
        c.key(f"a{s}.tgtc", {0: near, 0.05: (0.04 * g, 0.02 * g, 0.34), T * 0.52: far, T: near, T + 0.05: (0.04 * g, 0.02 * g, 0.34), T * 1.52: far})
        c.key(f"a{s}.fingc", {0: (-0.10 * g, 0.85, 0.55), T * 0.52: (0.25 * g, 0.80, 0.55), T: (-0.10 * g, 0.85, 0.55), T * 1.52: (0.25 * g, 0.80, 0.55)})
        c.key(f"a{s}.palmc", {0: (-g, 0, 0.05)}).key(f"a{s}.pole", {0: (g, -0.75, -0.25)})
        c.springs.update({f"a{s}.tgtc": (0, 1)})
    c.markers["beat"] = 0.0
    return c


def party_burst() -> Clip:
    """The instant of the drop: he watches with his fists under the chin, goes down with the silence, and is thrown off the turf with his
    arms wide open when the music comes back. Lands on the next beat, where the loops take over."""
    t0 = 0.46
    d = t0 + 2 * T
    c = _base(Clip("party_burst", d, markers={"burst": t0, "land": t0 + T}))
    for s, g in _sides():
        x, z, yaw = g * 0.13, 0.03 * g, g * 11
        c.plant(s, -1, t0 + 0.03, x, z, yaw, off=60, off_time=0.10)
        c.plant(s, t0 + T, t0 + T + DOWN + UP, x, z, yaw, land=26, land_time=0.06, off=56, off_time=0.08)
        c.via(s, {t0 + 0.22: (g * 0.17, 0.52 if s == "L" else 0.40, -0.16, 66, yaw), t0 + T + DOWN + UP + 0.13: (x, 0.36, z - 0.16, 50, yaw)})
        c.plant(s, t0 + 2 * T, 99, x, z, yaw, land=26, land_time=0.06)
    c.key("hipP", {0: (0, 0.862, 0), 0.22: (0, 0.74, -0.03), 0.34: (0, 0.70, -0.03), t0: Key((0, 0.945, 0.01), v=(0, 2.2, 0)), t0 + 0.215: flat((0, 1.17, 0.02)), t0 + T: Key((0, 0.91, 0.01), v=(0, -1.9, 0)),
                   t0 + T + DOWN: (0, 0.80, 0), t0 + T + DOWN + UP: Key((0, 0.92, 0), v=(0, 0.8, 0)), t0 + T + DOWN + UP + 0.14: flat((0, 1.05, 0)), d: Key((0, 0.91, 0), v=(0, -0.8, 0))})
    c.key("hipR", {0: (0, 8, 0), 0.32: (0, 30, 0), t0: (0, 2, 0), t0 + 0.2: (0, -12, 0), t0 + T: (0, 2, 0), t0 + T + DOWN: (4, 15, 0), t0 + T + 0.3: (0, -3, 0), d: (0, 4, 0)})
    c.key("spine", {0: (0, 6, 0), 0.32: (0, 18, 0), t0: (0, 0, 0), t0 + 0.2: (0, -10, 0), t0 + T + DOWN: (0, 9, 0), t0 + T + 0.3: (0, -5, 0), d: (0, 0, 0)})
    c.key("chest", {0: (0, 6, 0), 0.32: (0, 16, 0), t0: (0, -8, 0), t0 + 0.2: (0, -17, 0), t0 + T + DOWN: (0, 5, 0), t0 + T + 0.3: (0, -11, 0), d: (0, -3, 0)})
    c.key("head", {0: (0, -8, 0), 0.32: (0, -34, 0), t0: (0, -16, 0), t0 + 0.2: (0, -8, 0), t0 + T + DOWN: (0, -12, 0), d: (0, -8, 0)})
    for s, g in _sides():
        c.key(f"a{s}.dir", {0: (0.34 * g, -0.85, 0.45), 0.32: (0.30 * g, -0.80, 0.55), t0 - 0.06: (0.60 * g, 0.20, 0.70), t0: (0.52 * g, 0.95, 0.14), t0 + 0.18: (0.58 * g, 0.95, -0.06), t0 + T + DOWN: (0.74 * g, 0.66, 0.30), t0 + T + 0.3: (0.46 * g, 1, 0.05), d: (0.6 * g, 0.8, 0.2)})
        c.key(f"a{s}.bend", {0: (-0.35 * g, 0.8, 0.6)}).key(f"a{s}.flex", {0: 128, 0.32: 134, t0 - 0.06: 84, t0: 14, t0 + 0.18: 6, t0 + T + DOWN: 64, t0 + T + 0.3: 10, d: 44})
        c.key(f"a{s}.fist", {0: 0.95, 0.34: 1.0, t0: 0.1 if s == "L" else 0.9, d: 0.0 if s == "L" else 0.6}).key(f"a{s}.hand", {0: (0, 0, 10), t0: (-8, 0, 10)})
        c.springs.update({f"a{s}.dir": (14.0, 0.85), f"a{s}.flex": (14.0, 0.85)})
    return c


# ───────────────────────────── arms over shoulders ─────────────────────────────
def _around(c: Clip, frames: dict, left, right, dip: float = 0.0) -> None:
    """Arms around the neighbours: `left`/`right` are palm goals in clip space, or None for a free arm. `frames` = {t: how far in, 0..1}."""
    for (s, g), goal in zip(_sides(), (left, right)):
        if goal is None:
            continue
        over = s == "L"
        goal = np.asarray(goal, float)
        reach = {t: goal + np.array([0.10 * g, 0.10 if over else -0.04, 0.16]) * (1 - w) for t, w in frames.items()}
        c.key(f"a{s}.ik", {0: 1}).key(f"a{s}.oriW", {0: 1}).key(f"a{s}.tgt", reach)
        # over the shoulders the hand hangs down the far side; under the arm it lies flat across the back
        c.key(f"a{s}.fing", {0: (0.80 * g, -0.45, 0.25) if over else (0.90 * g, 0.20, 0.30)}).key(f"a{s}.palm", {0: (-0.35 * g, -0.75, 0.55) if over else (-0.2 * g, 0.1, 1.0)})
        c.key(f"a{s}.pole", {0: (0.30 * g, 1.0, -0.35) if over else (0.35 * g, -0.45, -0.90)}).key(f"a{s}.fist", {0: 0.12})


# Palm goals on the neighbours of the ring (they stand 60 degrees further round) and of the line.
RING_LEFT, RING_RIGHT = (0.655, 1.440, 0.225), (-0.640, 1.215, 0.235)
LINE_LEFT, LINE_RIGHT = (0.600, 1.440, -0.110), (-0.575, 1.235, -0.155)


def _ride(c: Clip, side: str, amount: float = 1.0) -> None:
    """A hand on somebody who hops moves with him: both hop alike, so it moves with one's own pelvis."""
    keys = c.keys["hipP"]
    c.add(f"a{side}.tgt", lambda t: (curve(keys, t, c.dur if c.loop else None) - np.array([0, 0.90, 0])) * [1, amount, 0.5])


def hug_mate(end: str = "") -> Clip:
    """Arrives running, brakes into the embrace on `hit` and squeezes: rocking, patting, head against heads. At the end of the ring one
    arm has nobody to hold: that hand goes to the chest of the hero, and leaves his face to the lens. `_L` has the left arm free."""
    d, hit = 2.9, 0.30
    c = _base(Clip("hug_mate" + end, d, markers={"hit": hit}))
    c.plant("L", -1, 0.02, 0.10, -0.55, 4, off=50, off_time=0.10).plant("R", 0.06, 0.20, -0.09, -0.16, -4, land=10, off=40, off_time=0.10)
    c.via("L", {0.10: (0.10, 0.28, -0.42, 60, 4)}).plant("L", 0.22, 99, 0.16, 0.10, 14, land=-12, land_time=0.06)
    c.via("R", {0.28: (-0.12, 0.20, -0.18, 30, -8)}).plant("R", 0.40, 99, -0.17, -0.12, -16, land=20, land_time=0.10)
    c.key("hipP", {0: (0, 0.87, -0.34), 0.14: (0, 0.85, -0.16), hit: (0, 0.82, 0.02), 0.46: (0.0, 0.80, 0.05), 0.72: (0.03, 0.86, 0.0), 1.10: (0.045, 0.85, 0.02), 1.55: (-0.045, 0.86, 0.02), 2.0: (0.04, 0.85, 0.02), 2.45: (-0.02, 0.86, 0.01), d: (0, 0.86, 0)})
    c.key("hipR", {0: (0, 12, 0), 0.16: (4, 6, 0), hit: (0, 12, 0), 0.46: (0, 19, 0), 0.75: (3, 11, 2), 1.10: (4, 13, 4), 1.55: (-4, 12, -4), 2.0: (4, 13, 3), 2.45: (-2, 12, -2), d: (0, 12, 0)})
    c.key("spine", {0: (0, 2, 0), hit: (0, 4, 0), 0.46: (0, 12, 0), 0.8: (0, 7, 2), 1.55: (0, 8, -2), 2.0: (0, 7, 2), d: (0, 7, 0)})
    c.key("chest", {0: (0, -6, 0), hit: (0, 2, 0), 0.46: (0, 11, 0), 0.8: (0, 6, 0), 1.3: (0, 9, 0), 2.1: (0, 6, 0), d: (0, 6, 0)})
    k = {"": 1, "_L": -1}[end]
    c.key("neck", {0: (0, 0, 0), 0.5: (0, 6, 0), d: (0, 6, 0)}).key("head", {0: (0, -8, 0), 0.34: (0, -4, 4 * k), 0.50: (0, 10, 9 * k), 0.9: (4, 0, 11 * k), 1.4: (-4, 6, 9 * k), 2.0: (6, -6, 8 * k), 2.5: (-4, 0, 8 * k), d: (0, -4, 4 * k)})
    frames = {0: 0.0, 0.22: 0.1, hit + 0.10: 0.9, 0.50: 1.0, d: 1.0}
    free = end == "_L"
    _around(c, frames, None if free else RING_LEFT, RING_RIGHT)
    if free:
        # open arm on the way in, then the hand flat on his chest, shaking him
        c.key("aL.dir", {0: (0.80, 0.25, 0.55)}).key("aL.flex", {0: 30})
        c.key("aL.ik", {0: 0.0, 0.14: flat(0.0), 0.44: flat(1.0)}).key("aL.oriW", {0: 0.0, 0.14: flat(0.0), 0.44: flat(1.0)})
        c.key("aL.tgt", {0: (0.45, 1.40, 0.45), 0.44: (0.20, 1.24, 0.50), 2.9: (0.19, 1.22, 0.50)}).key("aL.fing", {0: (-0.80, 0.30, 0.50)}).key("aL.palm", {0: (-0.55, -0.05, 0.80)}).key("aL.pole", {0: (1, -0.55, 0.1)}).key("aL.fist", {0: 0.1})
        c.add("aL.tgt", lambda t: np.stack([0.018 * np.sin(2 * np.pi * t / 0.36), 0.012 * np.cos(2 * np.pi * t / 0.36), 0 * t], -1) * ramp(t, 0.6, 0.8)[:, None])
    # pats on the back, shaken by the whole trunk
    pat = lambda t: np.abs(np.sin(2 * np.pi * t / 0.62)) * ramp(t, 0.7, 0.9)
    c.add("aR.tgt", lambda t: np.stack([0 * t, 0 * t, -0.045 * pat(t)], -1))
    return alive(c, 0.6, 0.9, 1.2)


def hug_hero() -> Clip:
    """He sees them come, opens his arms wide with the knees soft, is hit by the first two on `hit` and disappears in their arms;
    then he lifts his face out of the embrace and shouts."""
    d, hit = 3.55, 0.95
    c = _base(Clip("hug_hero", d, markers={"hit": hit}))
    # the stance in which the roar (celebrate_fistpump) leaves him, 0.42 m further back: see CeremonyCast
    c.plant("L", -1, hit + 0.04, 0.25, 0.11, 14, off=26, off_time=0.10).plant("R", -1, hit + 0.16, -0.25, -0.11, -14, off=30, off_time=0.10)
    c.via("L", {hit + 0.13: (0.16, 0.17, -0.02, 10, 12)}).plant("L", hit + 0.22, 99, 0.16, 0.02, 14, land=14, land_time=0.08)
    c.via("R", {hit + 0.25: (-0.16, 0.18, -0.20, 14, -14)}).plant("R", hit + 0.34, 99, -0.17, -0.14, -18, land=18, land_time=0.08)
    c.key("hipP", {0: (0, 0.885, 0.02), 0.30: (0, 0.85, 0.02), 0.62: (0, 0.83, 0.04), hit: (0, 0.80, 0.06), hit + 0.14: (0, 0.845, -0.07), hit + 0.34: (0.0, 0.83, -0.06), hit + 0.7: (0.03, 0.865, -0.03), hit + 1.15: (-0.03, 0.87, -0.03), hit + 1.6: (0.03, 0.865, -0.03), hit + 2.1: (-0.01, 0.875, -0.03), d: (0, 0.87, -0.03)})
    c.key("hipR", {0: (0, 2, 0), 0.35: (0, 8, 0), hit: (0, 10, 0), hit + 0.12: (4, -8, 2), hit + 0.38: (-2, 10, 0), hit + 0.8: (4, 4, 3), hit + 1.25: (-4, 4, -3), hit + 1.7: (4, 3, 3), d: (0, 4, 0)})
    c.key("spine", {0: (0, -2, 0), 0.40: (0, -6, 0), hit: (0, -4, 0), hit + 0.14: (0, 8, 0), hit + 0.42: (0, 12, 0), hit + 1.1: (0, 8, 0), hit + 1.7: (0, -2, 0), d: (0, 0, 0)})
    c.key("chest", {0: (0, -5, 0), 0.40: (0, -13, 0), hit: (0, -10, 0), hit + 0.16: (0, 10, 0), hit + 0.44: (0, 12, 0), hit + 1.1: (0, 6, 0), hit + 1.7: (0, -8, 0), d: (0, -6, 0)})
    c.key("head", {0: (0, -4, 0), 0.40: (0, -4, 0), hit: (0, -4, 0), hit + 0.12: (0, 14, 0), hit + 0.42: (6, 18, 6), hit + 1.0: (-6, 14, -6), hit + 1.45: (0, 2, 0), hit + 1.8: (0, -24, 0), hit + 2.2: (6, -20, 3), d: (0, -12, 0)})
    for s, g in _sides():
        e = 0.03 if s == "L" else 0.0
        c.key(f"a{s}.dir", {0: (0.55 * g, -0.85, 0.2), 0.34 + e: (0.92 * g, 0.18, 0.28), 0.62: (0.93 * g, 0.28, 0.20), hit - 0.05: (0.90 * g, 0.34, 0.34)})
        c.key(f"a{s}.bend", {0: (-0.3 * g, 0.5, 1)}).key(f"a{s}.flex", {0: 50, 0.34 + e: 22, 0.62: 14, hit: 20}).key(f"a{s}.hand", {0: (0, 0, 0), 0.5: (-10, 0, -60), hit: (-6, 0, -20)})
        c.key(f"a{s}.ik", {0: 0.0, hit - 0.06: flat(0.0), hit + 0.20: flat(1.0)}).key(f"a{s}.oriW", {0: 0.0, hit - 0.06: flat(0.0), hit + 0.20: flat(1.0)})
        c.key(f"a{s}.tgt", {0: (0.60 * g, 1.50, 0.34), hit + 0.2: (0.575 * g, 1.46, 0.30), hit + 0.5: (0.555 * g, 1.43, 0.33), d: (0.56 * g, 1.45, 0.32)})
        c.key(f"a{s}.fing", {0: (0.75 * g, -0.35, 0.5)}).key(f"a{s}.palm", {0: (-0.35 * g, -0.85, 0.1)}).key(f"a{s}.pole", {0: (0.5 * g, 1, -0.5)}).key(f"a{s}.fist", {0: -0.05, hit + 0.2: 0.15})
    return alive(c, hit + 0.5, 0.9, 1.3)


def huddle_mate(end: str = "") -> Clip:
    """The embrace starts to jump: one body of six on the beat, heads together. At the end of the ring the free fist goes up."""
    c = _base(Clip("huddle_mate" + end, 2 * T, loop=True), 10)
    _hops(c, 2, 0.115, {"L": (0.15, 0.03, 14), "R": (-0.16, -0.08, -14)}, kick=0.12, hip=0.885, sink=0.075, sway=0.018)
    h = T / 2 + 0.01
    c.key("hipR", {0: (0, 17, 2), h: (0, 9, 0), T: (0, 17, -2), T + h: (0, 9, 0)}).key("spine", {0: (0, 10, 1), h: (0, 3, 0), T: (0, 10, -1), T + h: (0, 3, 0)})
    c.key("chest", {0: (0, 9, 0), h: (0, 2, 0), T: (0, 9, 0), T + h: (0, 2, 0)}).key("head", {0: (3, 6, 7), h: (0, -14, 4), T: (-3, 8, -5), T + h: (0, -16, 0)})
    free = end == "_L"
    _around(c, {0: 1.0}, None if free else RING_LEFT, RING_RIGHT)
    if not free:
        _ride(c, "L")
    _ride(c, "R")
    if free:
        c.key("aL.dir", {0.02: (0.80, 0.34, 0.30), h: (0.30, 1, -0.16), T + 0.02: (0.78, 0.40, 0.34), T + h: (0.24, 1, -0.10)}).key("aL.bend", {0: (-0.2, 1, 0.3)})
        c.key("aL.flex", {0.03: 104, h: 14, T + 0.03: 98, T + h: 10}).key("aL.fist", {0: 1.0})
    return c


def huddle_hero() -> Clip:
    """In the middle of them, arms over the two in front, face to the sky, carried up by the rest."""
    c = _base(Clip("huddle_hero", 2 * T, loop=True))
    _hops(c, 2, 0.145, {"L": (0.15, 0.02, 12), "R": (-0.15, -0.06, -12)}, kick=0.14, sway=0.02)
    h = T / 2 + 0.01
    c.key("hipR", {0: (5, 12, 2), h: (2, -2, 0), T: (-5, 12, -2), T + h: (-2, -2, 0)}).key("spine", {0: (0, 7, 0), h: (0, -6, 0), T: (0, 7, 0), T + h: (0, -6, 0)})
    c.key("chest", {0: (0, 3, 2), h: (0, -10, 0), T: (0, 3, -2), T + h: (0, -10, 0)}).key("head", {0: (-4, -6, 5), h: (-3, -18, 0), T: (4, -6, -5), T + h: (3, -18, 0)})
    for s, g in _sides():
        c.key(f"a{s}.ik", {0: 1}).key(f"a{s}.oriW", {0: 1}).key(f"a{s}.tgt", {0: (0.56 * g, 1.45, 0.32)}).key(f"a{s}.fing", {0: (0.75 * g, -0.35, 0.5)})
        c.key(f"a{s}.palm", {0: (-0.35 * g, -0.85, 0.1)}).key(f"a{s}.pole", {0: (0.5 * g, 1, -0.5)}).key(f"a{s}.fist", {0: 0.15})
        _ride(c, s, 0.85)
    return c


def party_sway(end: str = "") -> Clip:
    """The line behind the cup, arms over shoulders, singing: four beats from one foot to the other and back. `_L`: nobody on his left,
    that fist keeps the time over his head."""
    d = 4 * T
    c = _base(Clip("party_sway" + end, d, loop=True, markers={"beat": 0.0}))
    for s, g in _sides():
        c.plant(s, -9, 99, g * 0.15, -0.02 * g, g * 12)
    roll = lambda t, a=0.0: np.sin(2 * np.pi * (t / d + a))
    c.key("hipP", {0: (0, 0.872, 0)}).add("hipP", lambda t: np.stack([0.085 * roll(t), 0.014 * np.cos(4 * np.pi * 2 * t / d) - 0.012 * roll(t) ** 2, 0.012 * np.cos(4 * np.pi * t / d)], -1))
    c.add("hipR", lambda t: np.stack([2 * roll(t), 0 * t, 6 * roll(t, -0.03)], -1)).add("spine", lambda t: np.stack([0 * t, 0 * t, 2.5 * roll(t, -0.02)], -1))
    c.add("chest", lambda t: np.stack([0 * t, -4 + 2.5 * np.cos(8 * np.pi * t / d), -14.0 * roll(t, -0.04)], -1)).add("head", lambda t: np.stack([7 * roll(t, -0.10), -6 + 4 * np.cos(8 * np.pi * t / d - 0.7), -5.0 * roll(t, -0.09)], -1))
    free = end == "_L"
    _around(c, {0: 1.0}, None if free else LINE_LEFT, LINE_RIGHT)
    for s in ("R",) if free else ("L", "R"):
        c.add(f"a{s}.tgt", lambda t: np.stack([0.090 * roll(t, -0.01), 0.012 * np.cos(8 * np.pi * t / d), 0 * t], -1))
    if free:
        k = {}
        fl = {}
        for i in range(4):
            k[i * T] = (0.66, 0.62, 0.34); k[(i + 0.5) * T] = (0.46, 0.95, 0.12)
            fl[i * T] = 84; fl[(i + 0.5) * T] = 24
        c.key("aL.dir", k).key("aL.flex", fl).key("aL.bend", {0: (-0.2, 1, 0.3)}).key("aL.fist", {0: 0.95})
    return c


# ───────────────────────────── the cup ─────────────────────────────
def _cup_hands(c: Clip, path: dict, tilt: dict, up: dict, spread: dict | None = None) -> None:
    """Both palms on the sides of the cup: `path` of the point between them, `tilt` = how much higher the left one is, `up` = 0 for
    fingers that point ahead, 1 for fingers that point to the sky."""
    times = sorted(set(path) | set(up))
    for s, g in _sides():
        out = {}
        for t, v in path.items():
            half = HOLD + (float(curve(spread, [t])[0, 0]) if spread else 0.0)
            q = np.asarray(v.value if isinstance(v, Key) else v, float) + [g * half, g * float(curve(tilt, [t])[0, 0]), 0]
            out[t] = Key(q, v.v) if isinstance(v, Key) else q
        c.key(f"a{s}.ik", {0: 1.0}).key(f"a{s}.oriW", {0: 1.0}).key(f"a{s}.tgt", out)
        fing, pole = {}, {}
        for t in times:
            k = float(np.clip(curve(up, [t])[0, 0], 0, 1))
            fing[t] = (0, 0.35 + 0.65 * k, 1 - 0.86 * k)
            pole[t] = (g, -0.7 + 0.85 * k, -0.30 + 0.60 * k)
        c.key(f"a{s}.fing", fing).key(f"a{s}.pole", pole).key(f"a{s}.palm", {0: (-g, 0, 0)}).key(f"a{s}.fist", {0: 0.42})


GRAB, OFF, LIFT = 0.60, 0.86, 2.11  # clip times of `cup_take`; the plinth holds the point of the grip at 1.225 m, 0.68 m ahead of him


def cup_take() -> Clip:
    """Lays both hands on the cup, feels its weight, brings it to the chest and lays his forehead against the gold; in the silence he goes down with it and
    breathes, and drives it to the top with the whole body: `lift` is the highest point of everything he does with it."""
    d = 4.3
    c = _base(Clip("cup_take", d, markers={"grab": GRAB, "off": OFF, "lift": LIFT}))
    c.plant("L", -1, 1.02, 0.14, 0.16, 8, off=20, off_time=0.12).plant("R", -1, 1.22, -0.14, -0.06, -12, off=24, off_time=0.12)
    c.via("L", {1.12: (0.16, 0.15, 0.02, 8, 10)}).plant("L", 1.24, 99, 0.19, 0.04, 14, land=10, land_time=0.08)
    c.via("R", {1.34: (-0.17, 0.15, -0.02, 8, -14)}).plant("R", 1.46, 99, -0.19, -0.02, -16, land=10, land_time=0.08)
    rise = lambda t, a: a * ramp(t, LIFT - 0.10, LIFT) * (1 - 0.75 * ramp(t, LIFT + 0.05, LIFT + 0.42))
    c.opts["heel"] = {"L": lambda t: rise(t, 32), "R": lambda t: rise(t, 32)}
    b = [LIFT + k * T for k in range(5)]
    c.key("hipP", {0: (0, 0.885, 0.02), 0.34: (0, 0.86, 0.10), GRAB: (0, 0.845, 0.13), 0.80: (0, 0.825, 0.12), OFF + 0.10: (0, 0.86, 0.08), 1.25: (0.015, 0.875, 0.0), 1.55: (0, 0.885, -0.01), 1.68: (0, 0.865, -0.02), 1.90: (0, 0.655, -0.06), 1.965: (0, 0.650, -0.06),
                   LIFT: flat((0, 0.968, 0.015)), b[0] + 0.16: (0, 0.945, 0.01), b[1]: (0.02, 0.86, 0), b[1] + T / 2: (0.045, 0.90, 0), b[2]: (0.055, 0.855, 0), b[2] + T / 2: (0, 0.90, 0), b[3]: (-0.055, 0.855, 0), b[3] + T / 2: (-0.02, 0.90, 0), d: (0, 0.86, 0)})
    c.key("hipR", {0: (0, 5, 0), GRAB: (0, 20, 0), 0.82: (0, 22, 0), 1.22: (2, 8, 0), 1.66: (0, 6, 0), 1.94: (0, 30, 0), LIFT: (0, -6, 0), b[0] + 0.2: (0, -8, 0), b[1]: (6, 6, 2), b[2]: (12, 6, 4), b[3]: (-10, 6, -4), d: (0, 5, 0)})
    c.key("spine", {0: (0, 2, 0), GRAB: (0, 10, 0), 1.22: (0, 4, 0), 1.66: (0, 2, 0), 1.94: (0, 16, 0), LIFT: (0, -6, 0), b[0] + 0.2: (0, -8, 0), b[1]: (0, 2, 0), b[2]: (4, 2, 2), b[3]: (-4, 2, -2), d: (0, 1, 0)})
    c.key("chest", {0: (0, -4, 0), GRAB: (0, 8, 0), 1.22: (-3, 5, 5), 1.44: (-5, 5, 9), 1.60: (-3, 0, 5), 1.72: (0, -7, 0), 1.94: (0, 12, 0), LIFT: (0, -9, 0), b[0] + 0.2: (0, -12, 0), b[1]: (0, -2, 0), b[2]: (6, -2, 2), b[3]: (-6, -2, -2), d: (0, -4, 0)})
    c.key("neck", {0: (0, 4, 0), 1.3: (0, 10, 0), 1.7: (0, 4, 0), 1.94: (0, -2, 0), LIFT: (0, 0, 0), d: (0, 0, 0)})
    c.key("head", {0: (0, 8, 0), GRAB: (0, 10, 0), 1.0: (0, 8, 0), 1.35: (14, 14, 3), 1.50: (14, 12, 2), 1.64: (6, 4, 0), 1.76: (0, -10, 0), 1.94: (0, -20, 0), LIFT: (0, -14, 0), b[0] + 0.3: (0, -10, 0), b[1]: (0, -2, 0), b[2]: (6, -4, 5), b[3]: (-6, -4, -5), d: (0, -4, 0)})
    top = np.array([0, 2.17, 0.07])
    path = {0: (0, 0.92, 0.26), 0.26: (0, 1.10, 0.44), GRAB - 0.08: (0, 1.225, 0.66), GRAB: flat((0, 1.225, 0.68)), 0.80: flat((0, 1.225, 0.68)), OFF + 0.12: (0, 1.32, 0.60), 1.12: (0.03, 1.26, 0.46), 1.34: (0.07, 1.165, 0.34), 1.48: (0.075, 1.16, 0.33), 1.62: (0.06, 1.185, 0.33), 1.72: (0.02, 1.09, 0.33), 1.92: (0, 0.74, 0.36), 1.97: (0, 0.80, 0.40),
            2.035: (0, 1.50, 0.42), LIFT: flat(top), b[0] + 0.10: flat(top - [0, 0.004, 0]), b[0] + 0.30: (0, 2.09, 0.07), b[1]: (0.06, 1.97, 0.10), b[1] + T / 2: (0.10, 2.12, 0.07), b[2]: (0.16, 1.97, 0.11), b[2] + T / 2: (0, 2.12, 0.07), b[3]: (-0.16, 1.97, 0.11), b[3] + T / 2: (-0.05, 2.12, 0.07), d: (0, 1.97, 0.10)}
    tilt = {0: 0, GRAB: 0, 1.0: 0, 1.3: 0.02, 1.62: -0.02, 1.9: 0, LIFT: 0, b[1]: -0.02, b[2]: -0.06, b[3]: 0.06, d: 0}
    _cup_hands(c, path, tilt, {0: 0.0, 1.9: 0.0, 1.98: 0.1, LIFT - 0.02: 1.0, d: 1.0}, spread={0: 0.10, 0.30: 0.11, GRAB - 0.08: 0.05, GRAB: 0.018, OFF: 0.018, OFF + 0.12: 0.0, d: 0.0})
    for s, _ in _sides():
        c.key(f"a{s}.fist", {0: 0.15, GRAB - 0.1: 0.05, GRAB + 0.1: 0.42, d: 0.42})
    return c


def cup_high() -> Clip:
    """Keeps it over his head for four beats, and round again: two heavy pumps to one stand, two to the other, off his heels on each."""
    d = 4 * T
    c = _base(Clip("cup_high", d, loop=True, markers={"beat": 0.0}))
    for s, g in _sides():
        c.plant(s, -9, 99, g * 0.19, 0.04 if s == "L" else -0.02, g * 15)
    bounce = lambda t: 0.5 - 0.5 * np.cos(2 * np.pi * t / T)
    c.opts["heel"] = {s: (lambda t: 22 * bounce(t) ** 1.5) for s in "LR"}
    c.key("hipP", {i * T: (x, 0.842, 0) for i, x in enumerate((0.055, 0.045, -0.055, -0.045))}).add("hipP", lambda t: np.stack([0 * t, 0.072 * bounce(t), 0.008 * bounce(t)], -1))
    c.key("hipR", {0: (12, 9, 4), T: (8, 9, 3), 2 * T: (-12, 9, -4), 3 * T: (-8, 9, -3)}).add("hipR", lambda t: np.stack([0 * t, -12 * bounce(t), 0 * t], -1))
    c.key("spine", {0: (4, 4, 2), 2 * T: (-4, 4, -2)}).add("spine", lambda t: np.stack([0 * t, -7 * bounce(t), 0 * t], -1))
    c.key("chest", {0: (8, 1, 3), T: (6, 1, 2), 2 * T: (-8, 1, -3), 3 * T: (-6, 1, -2)}).add("chest", lambda t: np.stack([0 * t, -8 * bounce(t), 0 * t], -1))
    c.key("head", {0: (6, -2, 5), 2 * T: (-6, -2, -5)}).add("head", lambda t: np.stack([0 * t, 3 * bounce(t), 0 * t], -1))
    path, tilt = {}, {}
    for i, x in enumerate((0.17, 0.12, -0.17, -0.12)):
        nx = (0.17, 0.12, -0.17, -0.12)[(i + 1) % 4]
        path[i * T + 0.02] = (x, 1.96, 0.12)
        path[(i + 0.5) * T] = ((x + nx) / 2, 2.155, 0.07)
        tilt[i * T + 0.02], tilt[(i + 0.5) * T] = -0.35 * x, -0.2 * (x + nx) / 2
    _cup_hands(c, path, tilt, {0: 1.0})
    return c


SHARE = {"down": 0.50, "kiss": 1.25, "kissEnd": 1.75, "lift": 3.79}


def cup_share() -> Clip:
    """Brings the cup down among them, closes his eyes on it, holds it out for the others to lay their hands on, and takes them all back
    up with it on `lift`."""
    d = 4.2
    c = _base(Clip("cup_share", d, markers=dict(SHARE)))
    for s, g in _sides():
        c.plant(s, -9, 99, g * 0.19, 0.04 if s == "L" else -0.02, g * 15)
    lift = SHARE["lift"]
    c.opts["heel"] = {s: (lambda t: 26 * ramp(t, lift - 0.12, lift) * (1 - 0.6 * ramp(t, lift + 0.1, d))) for s in "LR"}
    c.key("hipP", {0: (0, 0.865, 0), 0.50: (0, 0.855, 0), 1.25: (0.01, 0.865, 0), 1.75: (-0.01, 0.868, 0), 2.10: (0, 0.85, 0.03), 2.50: (0.04, 0.855, 0.03), 2.95: (-0.04, 0.855, 0.03), 3.30: (0, 0.865, 0.01), 3.60: (0, 0.795, -0.02), lift: flat((0, 0.955, 0.01)), d: (0, 0.90, 0)})
    c.key("hipR", {0: (0, 2, 0), 0.55: (0, 5, 0), 1.3: (0, 6, 0), 2.1: (0, 11, 0), 2.5: (10, 10, 2), 2.95: (-10, 10, -2), 3.3: (0, 7, 0), 3.60: (0, 14, 0), lift: (0, -6, 0), d: (0, -2, 0)})
    c.key("spine", {0: (0, 0, 0), 0.55: (0, 5, 0), 1.3: (0, 9, 0), 2.1: (0, 4, 0), 3.3: (0, 3, 0), 3.60: (0, 8, 0), lift: (0, -7, 0), d: (0, -4, 0)})
    c.key("chest", {0: (0, -5, 0), 0.55: (0, 3, 0), 1.3: (0, 9, 0), 1.75: (0, 8, 0), 2.1: (0, -4, 0), 3.3: (0, -4, 0), 3.60: (0, 4, 0), lift: (0, -10, 0), d: (0, -6, 0)})
    c.key("neck", {0: (0, 0, 0), 0.6: (0, 6, 0), 1.25: (0, 10, 0), 1.75: (0, 10, 0), 2.1: (0, 0, 0), d: (0, 0, 0)})
    c.key("head", {0: (0, -4, 0), 0.6: (0, 12, 0), 1.25: (0, 15, 0), 1.75: (0, 16, 0), 2.05: (0, -8, 0), 2.5: (14, -6, 4), 2.95: (-14, -6, -4), 3.3: (0, -4, 0), 3.60: (0, -12, 0), lift: (0, -14, 0), d: (0, -6, 0)})
    path = {0: (0, 2.08, 0.08), 0.24: (0, 1.70, 0.36), 0.50: (0, 1.26, 0.38), 0.85: (0, 1.24, 0.37), 1.25: flat((0, 1.25, 0.335)), 1.75: flat((0, 1.25, 0.335)), 2.10: (0, 1.34, 0.47), 2.50: (0.05, 1.32, 0.47), 2.95: (-0.05, 1.32, 0.47), 3.30: (0, 1.30, 0.42),
            3.60: (0, 1.10, 0.38), 3.70: (0, 1.55, 0.42), lift: flat((0, 2.165, 0.07)), lift + 0.12: flat((0, 2.155, 0.07)), d: (0, 2.02, 0.10)}
    _cup_hands(c, path, {0: 0, 2.1: 0, 2.5: 0.02, 2.95: -0.02, 3.3: 0, d: 0}, {0: 1.0, 0.10: 1.0, 0.42: 0.0, 3.62: 0.0, lift - 0.03: 1.0, d: 1.0})
    return alive(c, 0.8, 1.5, 0.5)


def cup_touch() -> Clip:
    """Beside the cup that the captain holds out: one hand on the gold, little hops of somebody who cannot keep still, the other fist up.
    `_R` lays the right hand on it; the cup is 0.62 m ahead of him."""
    c = _base(Clip("cup_touch_R", 4 * T, loop=True), 6)
    _hops(c, 4, 0.045, {"L": (0.15, 0.10, 12), "R": (-0.14, -0.08, -14)}, kick=0.03, hip=0.875, sink=0.04, sway=0.015)
    d, h = 4 * T, T / 2
    c.key("hipR", {0: (12, 11, 2), d / 2: (16, 9, -1)}).key("spine", {0: (4, 6, 0), d / 2: (5, 4, 0)}).key("chest", {0: (8, 4, 2), d / 2: (12, 0, -2)})
    c.key("head", {0: (-12, 4, 4), d * 0.3: (-14, 8, 2), d / 2: (-6, -12, -3), d * 0.8: (-10, -8, 2)})
    c.key("aR.ik", {0: 1}).key("aR.oriW", {0: 1}).key("aR.tgt", {0: (-0.05, 1.50, 0.545), d / 2: (-0.03, 1.52, 0.55)}).key("aR.fing", {0: (0.35, 0.72, 0.60)}).key("aR.palm", {0: (0.45, -0.45, 0.78)}).key("aR.pole", {0: (-1, -0.45, -0.1)}).key("aR.fist", {0: 0.15})
    dirs, flex = {}, {}
    for i in range(4):
        dirs[i * T + 0.02], dirs[i * T + h] = (0.80, 0.36, 0.20), (0.50, 0.98, 0.02)
        flex[i * T + 0.02], flex[i * T + h] = 98, 20
    c.key("aL.dir", dirs).key("aL.flex", flex).key("aL.bend", {0: (-0.2, 1, 0.3)}).key("aL.fist", {0: 1.0})
    return c


def gaits() -> list[Clip]:
    return [party_run(), party_run_up(), party_walk()]


def clips() -> list[Clip]:
    return [party_jump(), party_fist(), party_clap(), party_burst(), hug_hero(), hug_mate(), hug_mate("_L"), huddle_hero(), huddle_mate(), huddle_mate("_L"),
            party_sway(), party_sway("_L"), cup_take(), cup_high(), cup_share(), cup_touch()]
