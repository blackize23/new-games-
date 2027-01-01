"""Kicker clips: idle, run-up, stutter, three strikes, ball placement, walk-back.

Authored for a RIGHT-footed kicker in kick space (ball at the origin, +Z = goal).
Run-up and strike share one continuous timeline that is split at the plant, so
pose AND velocity match across the cut. `_L` clips are exact mirrors.
"""
from __future__ import annotations

import numpy as np

from anim_core import Key, curve, euler, flat, ramp
from anim_gait import Path, footfall, walk_swing
from anim_rig import Clip, alive

RUN = 1.2
CONTACT = 0.2
START = np.array([1.55, -3.1])
FACING = -26.565  # degrees: from the start position to the ball
_PLANT_HIP = np.array([0.455, -0.475])
_CTRL = np.array([1.06, -1.50])
PLANT = (0.27, -0.02)
BALL = np.array([0.0, 0.13, 0.0])

# Run-up footfalls: side, landing, take-off, distance of the ball of the foot ahead of the pelvis.
STEPS = [("L", 0.20, 0.375, 0.15), ("R", 0.435, 0.615, 0.20), ("L", 0.67, 0.84, 0.25), ("R", 0.905, 1.075, 0.30)]
_PROGRESS = {0.0: flat(0.0), 0.1: 0.016, 0.2: 0.062, 0.435: 0.216, 0.67: 0.432, 0.905: 0.694, RUN: Key(1.0, v=0.94)}


def _bezier(u):
    u = np.asarray(u, float)[..., None]
    return (1 - u) ** 2 * START + 2 * u * (1 - u) * _CTRL + u * u * _PLANT_HIP


_U = np.linspace(0, 1, 400)
_ARC = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(_bezier(_U), axis=0), axis=1))])


def run_path(t):
    """Ground position (x, z) and heading (deg) of the pelvis along the J-curve."""
    t = np.atleast_1d(np.asarray(t, float))
    p = np.clip(curve(_PROGRESS, t)[:, 0], 0, 1)
    u = np.interp(p * _ARC[-1], _ARC, _U)
    d = _bezier(np.clip(u + 0.01, 0, 1)) - _bezier(np.clip(u - 0.01, 0, 1))
    return _bezier(u), np.degrees(np.arctan2(d[:, 0], d[:, 1]))


def _local(x, z, yaw, side, ahead):
    """Offset a ground point sideways (+ = left) and ahead in a heading frame."""
    a = np.radians(yaw)
    return x + side * np.cos(a) + ahead * np.sin(a), z - side * np.sin(a) + ahead * np.cos(a)


IDLE_FEET = {"L": (0.15, 0.20, 12.0), "R": (-0.15, -0.02, -14.0)}


def _idle_foot(side):
    dx, dz, yaw = IDLE_FEET[side]
    x, z = _local(START[0], START[1], FACING, dx, dz)
    return x, z, FACING + yaw


IDLE_POSE = dict(
    hipR=(FACING + 3, 5, -2), spine=(0, 3, 1), chest=(-2, -3, 1), neck=(0, 4, 0), head=(2, -4, 0),
    aL_dir=(0.42, -1, -0.02), aR_dir=(-0.40, -1, -0.08), aL_bend=(-0.25, 0.1, 1), aR_bend=(0.25, 0.1, 1),
    aL_flex=30, aR_flex=26, aL_hand=(8, 0, 8), aR_hand=(8, 0, 8), aL_fist=0.38, aR_fist=0.42)
IDLE_HIP = (START[0] + 0.012, 0.898, START[1] + 0.03)


def k_idle() -> Clip:
    """3.2 s of a shooter alone with the keeper: breath, weight shift, loose hands, a look down at the ball."""
    c = Clip("k_idle", 3.2, loop=True, opts={"travel": False})
    for s in "LR":
        x, z, yaw = _idle_foot(s)
        c.plant(s, -1, 9, x, z, yaw)
    c.key("root", {0: (START[0], 0, START[1])})
    x, y, z = IDLE_HIP
    ax, az = np.cos(np.radians(FACING)), -np.sin(np.radians(FACING))
    c.key("hipP", {0: (x, y, z), 0.8: (x + 0.034 * ax, y - 0.006, z + 0.034 * az), 1.55: (x + 0.03 * ax, y - 0.012, z + 0.03 * az + 0.012),
                   2.2: (x - 0.036 * ax, y - 0.004, z - 0.036 * az), 2.8: (x - 0.03 * ax, y - 0.008, z - 0.03 * az)})
    c.pose(0, **IDLE_POSE)
    c.key("hipR", {0.85: (FACING + 1, 5, -4.5), 1.6: (FACING - 1, 7, -4), 2.3: (FACING + 6, 5, 3.0), 2.85: (FACING + 5, 4, 1)})
    c.key("chest", {0.8: (1, -5, 5), 1.6: (3, 0, 4), 2.3: (-5, -5, -4), 2.8: (-3, -2, -1)})
    c.key("head", {0.7: (4, -5, 1), 1.25: (3, 13, 1), 1.65: (3, 14, 1), 2.1: (0, -6, -2), 2.7: (1, -5, -1)})
    c.key("aL.dir", {0.9: (0.46, -1, 0.03), 1.7: (0.42, -1, 0.05), 2.35: (0.40, -1, -0.08)})
    c.key("aR.dir", {0.9: (-0.38, -1, -0.02), 1.7: (-0.40, -1, 0.02), 2.35: (-0.46, -1, -0.10)})
    c.key("aL.flex", {0.8: 24, 1.6: 36, 2.4: 28})
    c.key("aR.flex", {0.8: 32, 1.6: 34, 2.4: 22})
    c.key("aL.fist", {0.6: 0.2, 1.3: 0.75, 1.9: 0.3})
    c.key("aR.fist", {0.7: 0.25, 1.4: 0.8, 2.0: 0.3})
    breath = lambda t: np.sin(2 * np.pi * t / 1.6)
    c.add("chest", lambda t: np.stack([0 * t, -2.0 * breath(t), 0 * t], -1))
    c.add("aL.shrug", lambda t: 2.5 * breath(t)).add("aR.shrug", lambda t: 2.5 * breath(t))
    c.add("hipP", lambda t: np.stack([0 * t, 0.003 * breath(t), 0 * t], -1))
    return c


def _run(c: Clip) -> Clip:
    """Keys of the accelerating run-up, 0 … RUN, common to every strike."""
    c.opts.update(travel=True, rootSmooth=0.05)
    for s in "LR":
        x, z, yaw = _idle_foot(s)
        c.plant(s, -1, 0.055 if s == "L" else 0.215, x, z, yaw, off=30 if s == "L" else 52, off_time=0.05 if s == "L" else 0.16)
    for i, (s, t0, t1, ahead) in enumerate(STEPS):
        (p,), (h,) = run_path(t0)
        x, z = _local(p[0], p[1], h, 0.062 if s == "L" else -0.062, ahead)
        last = i == len(STEPS) - 1
        c.plant(s, t0, t1, x, z, h + (4 if s == "L" else -4), land=(12 if i == 0 else -6 if last else 2), off=56 if last else 50, land_time=0.045, off_time=0.12)
    # swing arcs: heel recovers behind, knee drives through, foot reaches for the next contact
    def swing(s, ta, tb, lift, heel=62):
        (p0,), (h0,) = run_path(ta + (tb - ta) * 0.34)
        (p1,), (h1,) = run_path(ta + (tb - ta) * 0.70)
        side = 0.085 if s == "L" else -0.085
        a, b = _local(p0[0], p0[1], h0, side, -0.44), _local(p1[0], p1[1], h1, side, 0.02)
        c.via(s, {ta + (tb - ta) * 0.34: (a[0], 0.27 + lift, a[1], heel, h0), ta + (tb - ta) * 0.70: (b[0], 0.23 + lift, b[1], heel * 0.38, h1)})
    swing("L", 0.055, 0.20, -0.12, 34)
    swing("R", 0.215, 0.435, 0.02, 60)
    swing("L", 0.375, 0.67, 0.12, 78)
    swing("R", 0.615, 0.905, 0.15, 82)
    (p,), (h,) = run_path(1.02)
    q = _local(p[0], p[1], h, 0.09, -0.34)
    (p2,), (h2,) = run_path(1.11)
    q2 = _local(p2[0], p2[1], h2, 0.03, 0.10)
    c.via("L", {0.955: (*_xy(run_path(0.955), 0.085, -0.46, 0.40), 80, h), 1.05: (*_xy(run_path(1.05), 0.075, -0.02, 0.32), 26, h2), 1.135: (*_xy(run_path(1.135), 0.02, 0.24, 0.215), -14, -14)})
    # pelvis: height dips on every landing and floats between steps
    hy = {0.0: 0.898, 0.07: 0.862, 0.2: 0.856, 0.29: 0.838, 0.40: 0.886, 0.52: 0.838, 0.64: 0.896, 0.755: 0.832, 0.875: 0.898, 0.985: 0.822, 1.11: 0.884, RUN: Key(0.832, v=-0.55)}
    ts = np.array(sorted(set(list(np.linspace(0, RUN, 25)) + list(hy))))
    pos, head = run_path(ts)
    ys = curve(hy, ts)[:, 0]
    w0 = 1 - ramp(ts, 0, 0.18)
    off = np.array([IDLE_HIP[0] - START[0], IDLE_HIP[2] - START[1]])
    sway = curve({0.0: 0, 0.29: 0.02, 0.52: -0.024, 0.755: 0.024, 0.985: -0.026, RUN: 0.0}, ts)[:, 0]
    keys = {}
    for t, p, h, y, w, sw in zip(ts, pos, head, ys, w0, sway):
        x, z = _local(p[0], p[1], h, sw, 0)
        keys[round(float(t), 4)] = (x + off[0] * w, y, z + off[1] * w)
    v = (np.array(keys[RUN]) - np.array(keys[1.15])) / 0.05
    keys[RUN] = Key(keys[RUN], v=(v[0], -0.55, v[2]))
    c.key("hipP", keys)
    c.start_from(k_idle(), skip=("root", "hipP"))
    H = lambda t: float(run_path(t)[1][0])
    # he throws himself forward from the first step, as a sprinter does, then the trunk stays behind for the last long one: a drawn bow at the plant
    c.key("hipR", {0.07: (FACING + 5, 21, -3), 0.2: (H(.2) - 9, 25, 1), 0.29: (H(.29) - 1, 25, 5), 0.435: (H(.435) + 12, 24, -1), 0.52: (H(.52) + 1, 24, -5),
                   0.67: (H(.67) - 13, 23, 1), 0.755: (H(.755) - 1, 22, 5), 0.905: (H(.905) + 13, 20, -1), 0.985: (H(.985) + 2, 17, -7), 1.09: (H(1.09) - 18, 3, -8),
                   RUN: Key((-56, -9, -13), v=(-60, -40, -25))})
    c.key("spine", {0.1: (2, 14, 1), 0.2: (7, 13, 0), 0.435: (-8, 11, 0), 0.67: (8, 10, 0), 0.905: (-8, 9, 0), 1.09: (8, 0, -2), RUN: Key((16, -9, -5), v=(40, -30, -10))})
    c.key("chest", {0.08: (-7, 8, 2), 0.2: (14, 7, -1), 0.435: (-17, 7, 1), 0.67: (19, 8, -1), 0.905: (-19, 7, 1), 1.09: (12, -6, -3), RUN: Key((24, -15, -5), v=(60, -30, 0))})
    c.key("neck", {0.12: (0, -4, 0), 0.5: (0, -6, 0), 0.9: (0, -2, 0), RUN: Key((4, 16, 4), v=0)})
    c.key("head", {0.15: (-3, -18, 0), 0.435: (5, -18, 0), 0.67: (-6, -14, 0), 0.905: (7, -6, 0), 1.09: (0, 10, 0), RUN: Key((8, 20, 7), v=0)})
    # arms: bent, driving against the legs, hand to the chin in front and elbow high behind, wider as the speed grows
    fwd, back = (0.24, -0.76, 0.86), (0.50, -0.66, -0.98)
    mir = lambda v: (-v[0], v[1], v[2])
    c.key("aR.dir", {0.09: mir((0.45, -0.95, -0.60)), 0.2: mir((0.28, -0.92, 0.62)), 0.435: mir(back), 0.67: mir(fwd), 0.905: mir((0.62, -0.52, -1.0)), 1.08: mir((0.55, -0.75, 0.15)),
                     RUN: Key(mir((0.66, -0.50, 0.66)), v=(0, 0.6, 1.5))})
    c.key("aL.dir", {0.09: (0.38, -0.95, 0.48), 0.2: (0.50, -0.80, -0.75), 0.435: fwd, 0.67: (0.58, -0.58, -1.0), 0.905: (0.34, -0.62, 0.92), 1.06: (0.85, -0.42, 0.05),
                     RUN: Key((0.94, 0.34, -0.50), v=(0, 2.0, -1.0))})
    c.key("aR.bend", {0.2: (0.45, 0.3, 1), RUN: (0.5, 0.5, 0.8)})
    c.key("aL.bend", {0.2: (-0.45, 0.3, 1), 0.905: (-0.5, 0.3, 1), RUN: (0.0, 0.5, 0.9)})
    c.key("aR.flex", {0.2: 96, 0.435: 74, 0.67: 116, 0.905: 70, RUN: Key(70, v=0)})
    c.key("aL.flex", {0.2: 76, 0.435: 116, 0.67: 72, 0.905: 110, 1.06: 64, RUN: Key(28, v=-60)})
    c.key("aR.fist", {0.2: 0.7, 0.9: 0.6, RUN: 0.3})
    c.key("aL.fist", {0.2: 0.7, 0.9: 0.55, RUN: 0.08})
    c.key("aL.hand", {0.3: (4, 0, 10), RUN: (-14, 0, 0)})
    c.key("aR.hand", {0.3: (4, 0, 10), RUN: (-6, 0, 0)})
    # last stride: the kicking leg leaves the ground and cocks behind the body (FK takes over)
    c.key("lR.ik", {0: 1, 1.075: flat(1.0), 1.195: flat(0.0)})
    c.key("lR.dir", {1.075: (0.18, -0.9, -0.42), 1.14: (0.24, -0.86, -0.52), RUN: Key((0.20, -0.76, -0.66), v=(-0.2, -0.3, 0.8))})
    c.key("lR.knee", {0: (-0.05, 0, 1), 0.88: (-0.12, 0, 1), 1.075: (-0.62, -0.25, 0.78), RUN: (-0.72, -0.35, 0.68)})
    c.key("lR.flex", {1.075: 45, RUN: Key(98, v=300)})
    c.key("lR.foot", {1.075: (0, 30, 0), RUN: Key((0, 36, 0), v=0)})
    # Every channel gets an explicit velocity at the cut: the three strikes share one identical run-up.
    for ch, keys in c.keys.items():
        end = keys.get(RUN)
        if end is not None and (not isinstance(end, Key) or end.v is None):
            prev = max(t for t in keys if t < RUN)
            a, b = (np.asarray(k.value if isinstance(k, Key) else k, float) for k in (keys[prev], end))
            keys[RUN] = Key(b, v=(b - a) / (RUN - prev) * 0.5)
        elif end is None:
            keys[RUN] = flat(curve(keys, [RUN])[0])
    return c


def _xy(path, side, ahead, y):
    (p,), (h,) = path
    x, z = _local(p[0], p[1], h, side, ahead)
    return x, y, z


def contact_ankle(rot_deg, point, normal):
    """Ankle position that puts a boot-surface point (ankle frame) tangent to the ball."""
    r = euler(np.asarray(rot_deg, float))
    return BALL - r @ (np.asarray(point, float) + 0.13 * np.asarray(normal, float) / np.linalg.norm(normal))


# Boot contact patches in the ankle frame of a RIGHT boot: (point, outward normal).
INSTEP = ((0.0, 0.0, 0.098), (0.05, 0.86, 0.50))
INSIDE = ((0.046, -0.046, 0.062), (1.0, 0.08, 0.05))
TOE = ((0.0, -0.052, 0.196), (0.0, 0.62, 0.78))


def _strike(name: str, dur: float) -> Clip:
    c = _run(Clip(name, RUN + dur, opts={"legSpace": "world"}))
    c.markers["contact"] = CONTACT
    return c


T = lambda x: round(RUN + x, 4)


def strike_power() -> Clip:
    """Laces, hip-knee-ankle whip, chest over the ball, both feet off the ground, lands on the kicking foot."""
    c = _strike("k_strike_power_R", 1.6)
    c.plant("L", RUN, T(0.335), *PLANT, -6, land=-16, off=58, land_time=0.06, off_time=0.17)
    c.via("L", {T(0.44): (0.30, 0.42, -0.10, 82, -6), T(0.56): (0.24, 0.50, 0.24, 78, -4), T(0.72): (0.18, 0.30, 0.74, 40, 0)})
    c.plant("L", T(0.86), 9, 0.23, 1.34, 12, land=-8, land_time=0.08)
    c.plant("R", T(0.60), 9, -0.23, 0.86, -22, land=22, land_time=0.09)
    c.key("hipP", {T(0.09): (0.435, 0.800, -0.30), T(CONTACT): (0.385, 0.832, -0.150), T(0.30): (0.31, 0.955, 0.06), T(0.43): (0.19, 1.010, 0.36), T(0.60): (0.02, 0.880, 0.72),
                   T(0.71): (-0.05, 0.768, 0.93), T(0.88): (0.0, 0.755, 1.12), T(1.12): (0.035, 0.800, 1.17), T(1.36): (0.015, 0.782, 1.155), T(1.6): flat((0.03, 0.805, 1.165))})
    c.key("hipR", {T(0.08): (-46, -5, -20), T(0.14): (-20, 4, -26), T(CONTACT): (10, 12, -30), T(0.28): (36, 4, -24), T(0.40): (50, -6, -12), T(0.60): (28, 8, 2), T(0.72): (10, 17, 6),
                   T(0.92): (-6, 21, 0), T(1.2): (-9, 15, 1), T(1.6): (-7, 17, 1)})
    c.key("spine", {T(0.08): (16, -8, -5), T(CONTACT): (-5, 17, -5), T(0.30): (-17, 25, 0), T(0.44): (-16, 14, 2), T(0.70): (-4, 9, -2), T(0.94): (2, 11, 0), T(1.22): (3, 5, 0), T(1.6): (3, 7, 0)})
    c.key("chest", {T(0.07): (28, -15, -4), T(CONTACT): (-8, 21, -3), T(0.30): (-32, 27, 2), T(0.44): (-30, 10, 4), T(0.70): (-8, 6, -2), T(0.96): (7, 6, 0), T(1.24): (9, -5, 0), T(1.6): (7, -1, 0)})
    c.key("neck", {T(0.1): (4, 12, 6), T(0.25): (0, 8, 9), T(0.44): (-4, -10, 3), T(0.8): (0, -8, 0), T(1.2): (0, -4, 0)})
    c.key("head", {T(0.1): (4, 20, 8), T(0.25): (-4, 10, 9), T(0.42): (-12, -20, 3), T(0.72): (0, -18, 0), T(1.2): (0, -8, 0)})
    # opposite arm: stretched back like a bow string, then torn through and across the chest
    c.key("aL.dir", {T(0.07): (0.90, 0.42, -0.60), T(0.14): (0.98, 0.18, -0.10), T(CONTACT): (0.84, -0.06, 0.60), T(0.28): (0.16, -0.18, 0.98), T(0.38): (-0.22, -0.42, 0.88), T(0.56): (0.30, -0.70, 0.55),
                     T(0.74): (0.92, -0.26, -0.16), T(0.96): (0.80, -0.60, 0.08), T(1.24): (0.86, -0.42, 0.28), T(1.6): (0.82, -0.54, 0.18)})
    c.key("aL.bend", {T(0.1): (0.2, 0.5, 0.9), T(CONTACT): (-0.8, 0.1, 0.5), T(0.32): (-0.9, 0.4, 0.3), T(0.7): (-0.4, 0.2, 1), T(1.1): (-0.5, 0.3, 1)})
    c.key("aL.flex", {T(0.1): 18, T(CONTACT): 34, T(0.3): 66, T(0.55): 52, T(0.75): 36, T(1.0): 78, T(1.26): 68, T(1.6): 74})
    c.key("aR.dir", {T(0.1): (-0.82, -0.40, 0.42), T(CONTACT): (-0.92, -0.22, -0.40), T(0.30): (-0.80, 0.16, -0.84), T(0.42): (-0.90, 0.34, -0.62), T(0.60): (-0.90, -0.25, 0.0),
                     T(0.76): (-0.84, -0.46, 0.38), T(0.98): (-0.80, -0.56, -0.10), T(1.24): (-0.82, -0.52, -0.24), T(1.6): (-0.80, -0.56, -0.16)})
    c.key("aR.bend", {T(0.2): (0.1, 0.2, 1), T(0.35): (-0.2, 0.7, 0.8), T(0.7): (0.4, 0.4, 1), T(1.1): (0.5, 0.3, 1)})
    c.key("aR.flex", {T(CONTACT): 40, T(0.35): 26, T(0.6): 40, T(0.8): 72, T(1.0): 84, T(1.26): 72, T(1.6): 78})
    c.key("aL.fist", {T(0.25): 0.1, T(0.7): 0.35, T(1.2): 0.45}).key("aR.fist", {T(0.3): 0.15, T(0.8): 0.45, T(1.2): 0.5})
    c.key("aL.hand", {T(0.12): (-20, 0, 0), T(0.3): (18, 0, 0), T(0.8): (0, 0, 10)}).key("aR.hand", {T(0.2): (10, 0, 0), T(0.42): (-18, 0, 0), T(0.8): (0, 0, 10)})
    # the whip: thigh leads, shin lags with the heel at the hip, snaps through the ball with the knee over it, finishes at chest height
    c.key("lR.dir", {T(0.06): (0.15, -0.86, -0.48), T(0.115): (-0.06, -0.98, -0.12), T(0.155): (-0.26, -0.93, 0.18), T(CONTACT): (-0.38, -0.84, 0.36), T(0.25): (-0.36, -0.66, 0.66), T(0.32): (-0.20, -0.12, 0.97),
                     T(0.38): (0.04, 0.24, 0.96), T(0.45): (0.16, 0.10, 0.98), T(0.555): (0.0, -0.66, 0.75), T(0.655): (-0.10, -0.95, 0.30)})
    c.key("lR.knee", {T(0.08): (-0.70, -0.25, 0.70), T(0.15): (-0.52, 0.1, 0.85), T(CONTACT): (-0.36, 0.3, 0.92), T(0.33): (0.05, 0.93, 0.35), T(0.44): (0.12, 0.95, 0.30), T(0.6): (-0.1, 0.4, 0.9)})
    c.key("lR.flex", {T(0.055): 116, T(0.10): 118, T(0.15): 92, T(CONTACT): 52, T(0.245): 16, T(0.33): Key(5, v=0), T(0.42): 24, T(0.54): 44, T(0.62): 26})
    c.key("lR.foot", {T(0.1): (0, 46, 0), T(CONTACT): (0, 52, 0), T(0.35): (0, 50, 0), T(0.5): (0, 20, 0), T(0.6): (0, 25, 0)})
    c.key("lR.ik", {T(0.41): flat(0.0), T(0.585): flat(1.0)})
    rot = (-16, 46, 6)
    alive(c, T(0.8), 1.1, 1.3)
    c.opts["strike"] = dict(side="R", t=T(CONTACT), ankle=contact_ankle(rot, *INSTEP), rot=rot, a=0.075, b=0.055, push=(0, 0.1, 1.4))
    return c


def strike_placed() -> Clip:
    """Side-foot pass into the corner: open hip, firm ankle, calm upper body, leg swings through towards the target."""
    c = _strike("k_strike_placed_R", 1.5)
    c.plant("L", RUN, T(0.55), *PLANT, -6, land=-16, off=52, land_time=0.06, off_time=0.20)
    c.via("L", {T(0.69): (0.22, 0.20, 0.24, 40, 0)})
    c.plant("L", T(0.84), 9, 0.25, 0.92, 12, land=-10, land_time=0.09)
    c.plant("R", T(0.62), 9, -0.20, 0.50, -26, land=10, land_time=0.09)
    c.key("hipP", {T(0.09): (0.415, 0.815, -0.33), T(CONTACT): (0.330, 0.835, -0.205), T(0.32): (0.250, 0.905, -0.02), T(0.44): (0.170, 0.925, 0.17), T(0.58): (0.080, 0.835, 0.36), T(0.72): (0.020, 0.800, 0.54), T(0.90): (0.05, 0.765, 0.70),
                   T(1.10): (0.055, 0.800, 0.755), T(1.30): (0.035, 0.785, 0.745), T(1.5): flat((0.05, 0.805, 0.755))})
    c.key("hipR", {T(0.09): (-50, -4, -12), T(CONTACT): (-26, 3, -17), T(0.32): (4, -2, -15), T(0.44): (20, -3, -9), T(0.60): (14, 10, 1), T(0.80): (0, 17, 0), T(0.96): (-6, 20, -1), T(1.2): (-8, 15, 1), T(1.5): flat((-6, 17, 1))})
    c.key("spine", {T(0.1): (14, -3, -3), T(CONTACT): (5, 11, -4), T(0.34): (-6, 9, -2), T(0.6): (-4, 8, 1), T(0.92): (2, 10, 0), T(1.2): (3, 5, 0), T(1.5): (3, 7, 0)})
    c.key("chest", {T(0.1): (22, -8, -3), T(CONTACT): (12, 11, -4), T(0.34): (-10, 5, -2), T(0.6): (-6, 5, 2), T(0.94): (6, 6, 0), T(1.22): (8, -4, 0), T(1.5): (6, 0, 0)})
    c.key("neck", {T(0.12): (2, 12, 4), T(0.30): (0, 10, 5), T(0.6): (0, -2, 0), T(1.0): (0, -4, 0)})
    c.key("head", {T(0.12): (2, 18, 5), T(0.28): (-4, 14, 6), T(0.44): (-10, -8, 2), T(0.8): (0, -9, 0), T(1.1): (0, -6, 0)})
    # balance of a passer: both arms low and wide, palms down, no fury
    c.key("aL.dir", {T(0.10): (0.98, 0.16, -0.34), T(CONTACT): (0.99, -0.12, 0.10), T(0.33): (0.90, -0.34, 0.42), T(0.50): (0.70, -0.52, 0.55), T(0.74): (0.90, -0.42, -0.10), T(0.94): (0.80, -0.60, 0.05), T(1.18): (0.86, -0.44, 0.26), T(1.5): (0.82, -0.54, 0.18)})
    c.key("aL.bend", {T(0.1): (0.1, 0.4, 0.9), T(0.33): (-0.4, 0.4, 0.8), T(0.8): (-0.4, 0.2, 1)})
    c.key("aL.flex", {T(0.1): 24, T(CONTACT): 26, T(0.35): 34, T(0.7): 40, T(0.94): 74, T(1.18): 66, T(1.5): 72})
    c.key("aR.dir", {T(0.10): (-0.84, -0.56, 0.22), T(CONTACT): (-0.92, -0.42, -0.24), T(0.33): (-0.90, -0.24, -0.48), T(0.52): (-0.88, -0.40, -0.25), T(0.75): (-0.80, -0.48, 0.42), T(0.96): (-0.80, -0.56, -0.12), T(1.20): (-0.82, -0.54, -0.22), T(1.5): (-0.80, -0.56, -0.16)})
    c.key("aR.bend", {T(0.33): (0.0, 0.4, 1), T(0.8): (0.4, 0.3, 1)})
    c.key("aR.flex", {T(CONTACT): 36, T(0.35): 30, T(0.7): 56, T(0.96): 80, T(1.20): 70, T(1.5): 76})
    c.key("aL.fist", {T(0.3): 0.1, T(0.9): 0.35}).key("aR.fist", {T(0.3): 0.15, T(0.9): 0.35})
    c.key("aL.hand", {T(0.15): (-16, 0, 0), T(0.4): (-14, 0, 0), T(0.9): (0, 0, 8)}).key("aR.hand", {T(0.2): (-12, 0, 0), T(0.4): (-16, 0, 0), T(0.9): (0, 0, 8)})
    # external rotation: the knee opens to the right, the inside of the boot faces the goal and keeps facing it, long and straight, after the ball has gone
    c.key("lR.dir", {T(0.06): (0.10, -0.92, -0.38), T(0.13): (-0.20, -0.96, -0.14), T(CONTACT): (-0.42, -0.88, 0.14), T(0.26): (-0.36, -0.74, 0.56), T(0.33): (-0.18, -0.36, 0.91), T(0.41): (0.04, -0.18, 0.98), T(0.50): (0.04, -0.52, 0.85), T(0.60): (-0.08, -0.93, 0.36)})
    c.key("lR.knee", {T(0.07): (-0.84, -0.25, 0.50), T(0.14): (-0.92, 0.0, 0.36), T(CONTACT): (-0.86, 0.12, 0.50), T(0.30): (-0.80, 0.42, 0.42), T(0.42): (-0.66, 0.62, 0.42), T(0.56): (-0.25, 0.2, 0.95)})
    c.key("lR.flex", {T(0.06): 84, T(0.13): 74, T(CONTACT): 40, T(0.26): 18, T(0.35): 7, T(0.44): 12, T(0.52): 34, T(0.62): 24})
    c.key("lR.foot", {T(0.1): (-14, 0, 0), T(CONTACT): (-20, -8, 0), T(0.36): (-26, -12, 0), T(0.46): (-20, -8, 0), T(0.58): (0, 8, 0)})
    c.key("lR.ik", {T(0.47): flat(0.0), T(0.61): flat(1.0)})
    rot = (-76, -4, 0)
    alive(c, T(0.8), 1.2, 1.2)
    c.opts["strike"] = dict(side="R", t=T(CONTACT), ankle=contact_ankle(rot, *INSIDE), rot=rot, a=0.08, b=0.065, push=(0, 0.05, 1.2))
    return c


def strike_chip() -> Clip:
    """Panenka: full power sold by the run, then a stab under the ball, trunk back, foot stops dead, cheeky pause."""
    c = _strike("k_strike_chip_R", 1.5)
    c.plant("L", RUN, T(0.74), *PLANT, -6, land=-16, off=46, land_time=0.06, off_time=0.18)
    c.via("L", {T(0.87): (0.21, 0.17, 0.02, 30, 0)})
    c.plant("L", T(1.00), 9, 0.24, 0.40, 18, land=-8, land_time=0.09)
    c.plant("R", T(0.61), 9, -0.14, 0.12, -24, land=-6, land_time=0.10)
    c.key("hipP", {T(0.09): (0.42, 0.806, -0.355), T(CONTACT): (0.345, 0.790, -0.340), T(0.30): (0.32, 0.825, -0.310), T(0.42): (0.29, 0.862, -0.270), T(0.56): (0.20, 0.862, -0.14), T(0.75): (0.10, 0.835, 0.02), T(0.95): (0.05, 0.86, 0.13), T(1.2): (0.085, 0.862, 0.20), T(1.5): flat((0.095, 0.868, 0.205))})
    c.key("hipR", {T(0.09): (-46, -12, -12), T(CONTACT): (-18, -17, -14), T(0.30): (-4, -23, -12), T(0.42): (0, -20, -9), T(0.52): (1, -12, -4), T(0.64): (0, -2, 0), T(0.85): (-2, 4, 2), T(1.2): flat((-4, 3, 0)), T(1.5): flat((-4, 3, 0))})
    c.key("spine", {T(0.1): (12, -4, -3), T(CONTACT): (2, 1, -2), T(0.32): (0, -4, -1), T(0.46): (0, -2, 0), T(0.62): (0, 3, 0), T(1.0): (0, 1, 0)})
    c.key("chest", {T(0.1): (18, -8, -2), T(CONTACT): (4, 4, -2), T(0.32): (0, -4, 0), T(0.6): (0, -3, 1), T(1.0): (2, -6, 0)})
    c.key("neck", {T(0.12): (2, 14, 3), T(CONTACT): (0, 16, 3), T(0.42): (0, -2, 2), T(1.0): (0, -4, 0)})
    c.key("head", {T(0.12): (2, 20, 4), T(CONTACT): (0, 24, 3), T(0.30): (-2, 10, 4), T(0.42): (-4, -8, 4), T(0.75): (-6, -10, 5), T(1.1): (-4, -6, 6), T(1.5): (-4, -5, 6)})
    # tightrope arms, wrists cocked: delicacy instead of force
    c.key("aL.dir", {T(0.10): (0.96, 0.12, -0.30), T(CONTACT): (0.98, 0.12, 0.05), T(0.32): (0.97, 0.08, 0.26), T(0.44): (0.96, 0.02, 0.26), T(0.6): (0.78, -0.45, 0.18), T(0.85): (0.72, -0.62, 0.20), T(1.15): (0.76, -0.60, 0.10), T(1.5): (0.72, -0.64, 0.14)})
    c.key("aL.bend", {T(0.1): (0.1, 0.4, 0.9), T(0.4): (-0.1, 0.8, 0.7), T(0.9): (-0.3, 0.2, 1)})
    c.key("aL.flex", {T(0.1): 26, T(CONTACT): 28, T(0.35): 40, T(0.8): 48, T(1.2): 62, T(1.5): 56})
    c.key("aR.dir", {T(0.10): (-0.78, -0.62, 0.10), T(CONTACT): (-0.94, -0.20, 0.05), T(0.32): (-0.98, -0.04, 0.16), T(0.44): (-0.97, -0.08, 0.18), T(0.6): (-0.78, -0.50, 0.15), T(0.85): (-0.76, -0.56, 0.10), T(1.15): (-0.74, -0.64, -0.14), T(1.5): (-0.72, -0.66, -0.10)})
    c.key("aR.bend", {T(0.3): (0.1, 0.8, 0.7), T(0.9): (0.3, 0.2, 1)})
    c.key("aR.flex", {T(CONTACT): 38, T(0.35): 42, T(0.8): 44, T(1.2): 66, T(1.5): 60})
    c.key("aL.hand", {T(0.2): (-18, 0, 0), T(0.36): (-34, 0, 0), T(0.9): (0, 0, 6)}).key("aR.hand", {T(0.2): (-16, 0, 0), T(0.38): (-34, 0, 0), T(0.9): (0, 0, 6)})
    # the scoop: toe slides under, leg lifts nearly straight with the boot opening like a spoon, hangs there, comes down lazily
    c.key("lR.dir", {T(0.06): (0.15, -0.87, -0.46), T(0.13): (-0.10, -0.98, -0.10), T(CONTACT): (-0.32, -0.90, 0.30), T(0.25): (-0.31, -0.70, 0.64), T(0.32): (-0.22, -0.40, 0.88), T(0.41): (-0.18, -0.36, 0.91), T(0.50): (-0.16, -0.62, 0.76), T(0.60): (-0.14, -0.92, 0.38)})
    c.key("lR.knee", {T(0.08): (-0.68, -0.24, 0.71), T(CONTACT): (-0.40, 0.25, 0.9), T(0.32): (-0.20, 0.85, 0.5), T(0.5): (-0.20, 0.6, 0.8)})
    c.key("lR.flex", {T(0.06): 108, T(0.13): 84, T(CONTACT): 40, T(0.25): 20, T(0.33): 14, T(0.42): 22, T(0.52): 40, T(0.62): 28})
    c.key("lR.foot", {T(0.1): (0, 10, 0), T(CONTACT): (0, -4, 0), T(0.27): (0, -26, 0), T(0.35): (0, -34, 0), T(0.46): (0, -28, 0), T(0.60): (0, -6, 0)})
    c.key("lR.ik", {T(0.47): flat(0.0), T(0.61): flat(1.0)})
    rot = (-8, 2, 0)
    alive(c, T(0.8), 1.5, 1.2)
    c.opts["strike"] = dict(side="R", t=T(CONTACT), ankle=contact_ankle(rot, *TOE), rot=rot, a=0.08, b=0.07, push=(0, 0.35, 1.0))
    return c


STUTTER = 0.42


def k_stutter() -> Clip:
    """Hop-hesitation in place (heading 0): brake on the front foot, freeze tall, two chops, go again."""
    d = STUTTER
    c = Clip("k_stutter_R", d, markers={"freeze": 0.17})
    c.plant("R", -1, 0.085, -0.075, 0.02, -4, off=44, off_time=0.08)
    c.plant("L", 0.055, 0.235, 0.085, 0.24, 6, land=-12, off=38, land_time=0.05, off_time=0.07)
    c.plant("R", 0.205, 0.335, -0.095, 0.06, -8, land=22, off=40, land_time=0.04, off_time=0.07)
    c.plant("L", 0.315, 9, 0.075, 0.03, 4, land=26, land_time=0.05)
    c.via("L", {-0.06: (0.085, 0.36, -0.12, 40, 0), 0.0: (0.085, 0.31, 0.10, 14, 0), 0.275: (0.09, 0.19, 0.06, 34, 5)})
    c.via("R", {0.14: (-0.10, 0.24, -0.16, 48, -6), 0.375: (-0.09, 0.26, -0.10, 40, -4), 0.42: Key((-0.085, 0.33, 0.08, 16, 0), v=(0, .4, 2.6, -300, 0)), 0.5: (-0.085, 0.3, 0.2, 0, 0)})
    c.key("hipP", {0: Key((0, 0.866, 0.0), v=(0, -0.2, 1.4)), 0.075: (0.01, 0.838, 0.075), 0.17: (0.0, 0.868, 0.060), 0.235: (-0.01, 0.846, 0.030), 0.31: (0.0, 0.850, 0.005), d: Key((0, 0.866, 0.0), v=(0, 0.3, 0.9))})
    c.key("hipR", {0: (4, 12, 2), 0.09: (-10, -3, -3), 0.17: (-4, -5, 1), 0.26: (7, 5, 3), d: (-4, 13, -2)})
    c.key("spine", {0: (-4, 5, 0), 0.10: (6, -3, 0), 0.2: (0, -2, 0), 0.3: (-4, 6, 0), d: (4, 5, 0)})
    c.key("chest", {0: (-10, 3, 0), 0.11: (12, -6, 1), 0.21: (2, -4, -1), 0.31: (-8, 6, 0), d: (10, 3, 0)})
    c.key("head", {0: (3, -6, 0), 0.12: (-5, -2, 0), 0.24: (0, -4, 2), d: (-3, -6, 0)})
    c.key("aL.dir", {0: (0.40, -0.9, 0.35), 0.10: (0.85, -0.45, -0.20), 0.19: (0.90, -0.30, 0.05), 0.30: (0.6, -0.8, 0.10), d: (0.45, -0.9, -0.40)})
    c.key("aR.dir", {0: (-0.50, -0.85, -0.40), 0.10: (-0.80, -0.45, 0.35), 0.19: (-0.92, -0.25, 0.10), 0.30: (-0.6, -0.8, 0.0), d: (-0.40, -0.9, 0.35)})
    c.both("a.bend", {0: (-0.4, 0.3, 1), 0.18: (-0.1, 0.7, 0.8), 0.32: (-0.4, 0.3, 1)})
    c.key("aL.flex", {0: 92, 0.17: 58, 0.3: 84, d: 80}).key("aR.flex", {0: 80, 0.17: 62, 0.3: 86, d: 94})
    c.both("a.hand", {0: (0, 0, 10), 0.18: (-24, 0, 0), 0.32: (0, 0, 10)}, mirror_x=False)
    for s in "LR":
        c.key(f"a{s}.fist", {0: 0.6, 0.18: 0.05, 0.32: 0.5})
    return c


STAND = dict(hipR=(0, 4, 0), spine=(0, 2, 0), chest=(0, -4, 0), neck=(0, 2, 0), head=(0, -4, 0),
             aL_dir=(0.40, -1, 0.0), aR_dir=(-0.40, -1, 0.0), aL_bend=(-0.25, 0.1, 1), aR_bend=(0.25, 0.1, 1), aL_flex=28, aR_flex=28, aL_fist=0.35, aR_fist=0.35)
BEHIND_BALL = -0.52


def k_place_ball() -> Clip:
    """Ball held at the belly, long step, right knee down, sets it on the spot, two-finger spin, stands and stares."""
    d = 2.2
    c = Clip("k_place_ball", d, markers={"release": 0.98})
    c.key("root", {0: (0, 0, BEHIND_BALL)})
    z = BEHIND_BALL
    c.plant("L", -1, 0.12, 0.13, z - 0.10, 6, off=30, off_time=0.12)
    c.via("L", {0.28: (0.18, 0.18, z + 0.02, 10, 6)})
    c.plant("L", 0.42, 1.52, 0.24, z + 0.36, 10, land=-10, off=30, land_time=0.10, off_time=0.12)
    c.via("L", {1.68: (0.19, 0.16, z + 0.12, 12, 6)})
    c.plant("L", 1.84, 9, 0.13, z + 0.06, 10, land=12, land_time=0.10)
    c.plant("R", -1, 9, -0.15, z - 0.12, -10)
    c.opts["heel"] = {"R": lambda t: 62 * ramp(t, 0.30, 0.70) * (1 - ramp(t, 1.30, 1.75))}
    c.key("hipP", {0: (0, 0.89, z - 0.05), 0.12: (-0.02, 0.88, z - 0.05), 0.40: (0.02, 0.74, z + 0.03), 0.66: (0.03, 0.47, z + 0.06), 0.90: (0.03, 0.42, z + 0.07), 1.12: (0.03, 0.43, z + 0.06), 1.30: (0.03, 0.50, z + 0.04), 1.55: (0.0, 0.76, z - 0.02), 1.80: (-0.02, 0.885, z - 0.06), 2.0: flat((0, 0.90, z - 0.05)), d: flat((0, 0.90, z - 0.05))})
    c.pose(0, **{**STAND, "hipR": (0, 8, 0), "spine": (0, 6, 0), "head": (0, 10, 0)})
    c.key("hipR", {0.4: (-4, 22, -2), 0.72: (-6, 36, -3), 0.95: (-4, 42, -3), 1.15: (-4, 36, -3), 1.45: (-3, 30, 0), 1.8: (0, 8, 0), d: flat((0, 3, 0))})
    c.key("spine", {0.45: (0, 12, 0), 0.92: (0, 20, 0), 1.15: (0, 14, 0), 1.5: (0, 12, 0), 1.85: (0, 0, 0), d: flat((0, 2, 0))})
    c.key("chest", {0.45: (0, 6, 0), 0.94: (2, 14, 0), 1.18: (2, 4, 0), 1.5: (0, 4, 0), 1.9: (0, -8, 0), d: flat((0, -5, 0))})
    c.key("head", {0.4: (0, 14, 0), 0.92: (0, 10, 0), 1.16: (0, -30, 0), 1.36: (0, -34, 0), 1.7: (0, -14, 0), d: flat((0, -4, 0))})
    for s, g in (("L", 1), ("R", -1)):
        c.key(f"a{s}.ik", {0: 1, 1.16: flat(1.0), 1.42: flat(0.0)}).key(f"a{s}.oriW", {0: 1, 1.12: flat(1.0), 1.34: flat(0.0)})
        c.key(f"a{s}.tgt", {0: (g * 0.13, 1.02, z + 0.22), 0.3: (g * 0.13, 0.96, z + 0.27), 0.62: (g * 0.13, 0.50, -0.06), 0.88: Key((g * 0.128, 0.14, 0.0), v=0), 0.98: Key((g * 0.13, 0.135, 0.0), v=0), 1.12: (g * 0.19, 0.24, -0.05), 1.3: (g * 0.28, 0.52, -0.16)})
        c.key(f"a{s}.fing", {0: (0, -0.25, 1), 0.88: (-g * 0.05, -0.55, 0.85), 1.2: (0, -0.6, 0.8)}).key(f"a{s}.palm", {0: (-g, 0, 0)})
        c.key(f"a{s}.pole", {0: (g, -0.6, -0.5)})
        c.key(f"a{s}.fist", {0: 0.15, 0.95: 0.12, 1.1: 0.05, 1.6: 0.35})
        c.key(f"a{s}.dir", {1.2: (g * 0.3, -0.9, 0.3), d: (g * 0.40, -1, 0.0)})
    return c


WALKBACK = 2.4


def k_walkback() -> Clip:
    """Backs away from the spot to the start mark, never looking away from the goal; last step settles into k_idle."""
    d = WALKBACK
    c = Clip("k_walkback", d, opts={"travel": True, "rootSmooth": 0.08})
    path = Path({0: flat((0, BEHIND_BALL - 0.05, 0)), 0.30: (0.05, BEHIND_BALL - 0.16, -2), 0.8: (0.40, -1.22, -9), 1.4: (0.98, -2.28, -18), 1.85: (1.43, -2.95, -25), 2.15: (START[0] + 0.02, START[1] + 0.0, FACING), d: flat((START[0], START[1], FACING))})
    z = BEHIND_BALL
    c.plant("L", -1, 0.34, 0.13, z + 0.06, 10, off=-14, off_time=0.12)
    c.plant("R", -1, 0.10, -0.15, z - 0.12, -10, off=-10, off_time=0.10)
    falls = [("R", 0.36, 0.78, -0.34), ("L", 0.74, 1.13, -0.36), ("R", 1.08, 1.47, -0.36), ("L", 1.42, 1.80, -0.34)]
    prev = {"R": 0.10, "L": 0.34}
    for s, a, b, ahead in falls:
        footfall(c, path, s, a, b, ahead, width=0.095, land=26, off=-14, land_time=0.13, off_time=0.12)
        walk_swing(c, path, s, prev[s], a, back=True, pitch=6)
        prev[s] = b
    for s, a in (("R", 1.74), ("L", 2.06)):
        x, zz, yaw = _idle_foot(s)
        walk_swing(c, path, s, prev[s], a, back=True, pitch=8)
        c.plant(s, a, 9, x, zz, yaw, land=20, land_time=0.12)
    hy = {0: 0.90, 0.22: 0.885, 0.40: 0.868, 0.58: 0.888, 0.78: 0.865, 0.95: 0.886, 1.12: 0.865, 1.30: 0.886, 1.46: 0.862, 1.64: 0.886, 1.80: 0.862, 2.0: 0.884, 2.14: 0.872, d: flat(0.898)}
    hips = path.hips(hy, sway={0: 0.0, 0.22: 0.035, 0.58: -0.035, 0.95: 0.035, 1.30: -0.035, 1.64: 0.035, 1.9: -0.03, 2.2: 0.0})
    hips[d] = flat(IDLE_HIP)
    c.key("hipP", hips)
    c.pose(0, **{**STAND, "hipR": (0, 3, 0), "chest": (0, -5, 0)})
    c.pose(d, **IDLE_POSE)
    c.key("hipR", {0.36: (-6, 5, -3), 0.76: (-2, 5, 3), 1.10: (-20, 5, -3), 1.44: (-14, 5, 3), 1.76: (-28, 5, -3), 2.08: (FACING + 6, 6, 2)})
    c.key("chest", {0.36: (8, -4, 2), 0.76: (4, -4, -2), 1.10: (20, -4, 2), 1.44: (12, -4, -2), 1.76: (20, -4, 2), 2.10: (4, -5, -1)})
    c.key("head", {0.4: (2, -4, 0), 1.10: (6, -4, 0), 1.6: (10, -4, 0), 2.1: (10, -4, 0)})
    c.key("aL.dir", {0.36: (0.42, -1, -0.20), 0.76: (0.38, -1, 0.26), 1.10: (0.42, -1, -0.22), 1.44: (0.38, -1, 0.26), 1.76: (0.42, -1, -0.18), 2.1: (0.42, -1, 0.10)})
    c.key("aR.dir", {0.36: (-0.38, -1, 0.26), 0.76: (-0.42, -1, -0.20), 1.10: (-0.38, -1, 0.26), 1.44: (-0.42, -1, -0.22), 1.76: (-0.38, -1, 0.22), 2.1: (-0.42, -1, -0.12)})
    c.key("aL.flex", {0.5: 34, 0.9: 26, 1.3: 36, 1.7: 28}).key("aR.flex", {0.5: 26, 0.9: 36, 1.3: 28, 1.7: 36})
    return c


def clips() -> list[Clip]:
    """Kicker clips except the run-up itself, which the builder cuts from the strike timeline."""
    return [k_idle(), k_stutter(), k_place_ball(), k_walkback()]


def strikes() -> list[Clip]:
    """Whole run-up + strike timelines (0 … RUN is shared by all three)."""
    return [strike_power(), strike_placed(), strike_chip()]
