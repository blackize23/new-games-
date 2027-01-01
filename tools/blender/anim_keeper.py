"""Goalkeeper clips. Every directional clip is authored to the keeper's LEFT (+X) and mirrored.

Dives: coil → near-leg push while the far knee drives up → arched flight, gloves leading, legs passing each other →
forearm, shoulder and hip take the ground in turn → bounce and slide with the legs arriving late → gather on the elbow.
"""
from __future__ import annotations

import numpy as np

from anim_core import Key, bump, curve, flat, gauss, ramp
from anim_rig import Clip, alive

# `launch` is the instant the simulation starts the flight (explosive drive of the push leg);
# `toeOff` is when the boot really leaves the turf, a tenth later. `extend` and `land` follow
# the ballistic model of src/gameplay/keeperModel.ts for a full-width dive.
LAUNCH, EXTEND = 0.10, 0.44
FULL, PALM = 0.985, 0.085  # share of the arm at full stretch; wrist to centre of the palm
SETTLE = 0.92  # from touchdown to gathered on the elbow
BREATH = 0.6  # one gasp of a winded keeper; the last one of a clip is what the runtime repeats while he stays down
# Canonical glove midpoint at `extend` (clip-spec.md).
REACH = {"high": (2.95, 2.10, 0.25), "mid": (2.95, 1.15, 0.25), "low": (2.95, 0.22, 0.25)}
STANCE = dict(
    hipR=(0, 24, 0), spine=(0, 8, 0), chest=(0, 2, 0), neck=(0, -8, 0), head=(0, -20, 0),
    aL_dir=(0.62, -0.80, 0.34), aR_dir=(-0.60, -0.80, 0.38), aL_bend=(-0.10, 0.55, 1), aR_bend=(0.10, 0.55, 1),
    aL_flex=74, aR_flex=70, aL_hand=(-22, 0, 22), aR_hand=(-22, 0, 22), aL_fist=0.12, aR_fist=0.14)
HIP = (0.0, 0.742, -0.05)
FOOT_X, FOOT_Z, TOE_OUT = 0.33, 0.10, 16


def gk_idle() -> Clip:
    """1.6 s loop: four quick bounces on the balls of the feet, gloves alive, weight drifting."""
    c = Clip("gk_idle", 1.6, loop=True)
    for s, g in (("L", 1), ("R", -1)):
        c.plant(s, -1, 9, g * FOOT_X, FOOT_Z, g * TOE_OUT)
    c.pose(0, hipP=HIP, **STANCE)
    ph = lambda t, k, a=0.0: np.sin(2 * np.pi * (t / 1.6 * k + a))
    sq = lambda t, k, a=0.0: np.abs(np.sin(np.pi * (t / 1.6 * k + a))) ** 1.3
    c.add("hipP", lambda t: np.stack([0.034 * ph(t, 1), 0.040 * sq(t, 4) - 0.016 + 0.006 * ph(t, 2, .2), 0.008 * ph(t, 2)], -1))
    c.add("hipR", lambda t: np.stack([3.0 * ph(t, 1, 0.1), -2.5 * sq(t, 4), -2.0 * ph(t, 1)], -1))
    c.add("chest", lambda t: np.stack([-3.5 * ph(t, 1, 0.02), 2.5 * ph(t, 4, 0.55), 2.2 * ph(t, 1, -0.06)], -1))
    c.add("head", lambda t: np.stack([0 * t, -2.0 * ph(t, 4, 0.5), 0.5 * ph(t, 1)], -1))
    for s, g, a in (("L", 1, 0.0), ("R", -1, 0.13)):
        c.add(f"a{s}.dir", lambda t, g=g, a=a: np.stack([g * 0.05 * ph(t, 2, a), 0.05 * ph(t, 4, 0.6 + a), 0.06 * ph(t, 2, a + 0.2)], -1))
        c.add(f"a{s}.flex", lambda t, a=a: 6 * ph(t, 4, 0.7 + a) + 4 * ph(t, 1, a))
        c.add(f"a{s}.hand", lambda t, a=a: np.stack([6 * ph(t, 4, a), 0 * t, 5 * ph(t, 2, a)], -1))
        c.add(f"a{s}.fist", lambda t, a=a: 0.10 * ph(t, 2, a))
        c.opts.setdefault("heel", {})[s] = lambda t, a=a: 5 + 9 * sq(t, 4, a * 0.4)
    return c


SHUFFLE = dict(dur=0.52, stride=0.56)


def gk_shuffle() -> Clip:
    """Side-step loop, in place. One loop covers `stride` metres, so runtime can drive it by distance."""
    d, stride = SHUFFLE["dur"], SHUFFLE["stride"]
    v = -stride / d
    c = Clip("gk_shuffle_L", d, loop=True, markers={"stride": stride})
    # lead foot (L) reaches out, trail foot (R) pushes and closes
    for k in (-1, 0, 1):
        o = k * d
        c.plant("L", o + 0.20, o + 0.44, 0.33 + 0.12, FOOT_Z, 14, vx=v, land=6, off=26, land_time=0.04, off_time=0.08)
        c.plant("R", o + 0.43, o + 0.72, -0.33 + 0.18, FOOT_Z, -16, vx=v, land=10, off=34, land_time=0.04, off_time=0.10)
        c.via("L", {o + 0.44 + 0.13: (0.33 - 0.02, 0.165, FOOT_Z - 0.13, 12, 14)})
        c.via("R", {o + 0.72 + 0.11: (-0.33 - 0.03, 0.17, FOOT_Z - 0.13, 22, -16)})
    c.pose(0, hipP=(0, 0.752, -0.05), **STANCE)
    ph = lambda t, k, a=0.0: np.sin(2 * np.pi * (t / d * k + a))
    c.add("hipP", lambda t: np.stack([0.018 * ph(t, 1, 0.3), 0.020 * ph(t, 1, -0.02), 0 * t], -1))
    c.add("hipR", lambda t: np.stack([3 * ph(t, 1), 0 * t, -3 + 3 * ph(t, 1, 0.3)], -1))
    c.add("chest", lambda t: np.stack([-3 * ph(t, 1, -0.08), 0 * t, -2 - 3 * ph(t, 1, 0.2)], -1))
    c.add("head", lambda t: np.stack([0 * t, 0 * t, 3 + 0 * t], -1))
    for s, g in (("L", 1), ("R", -1)):
        c.add(f"a{s}.dir", lambda t, g=g: np.stack([0.07 * ph(t, 1, 0.1 * g), 0.05 * ph(t, 1, 0.5), 0.04 * ph(t, 1, 0.2)], -1))
        c.add(f"a{s}.flex", lambda t, g=g: 6 * ph(t, 1, 0.3 + 0.1 * g))
    return c


def _hands(c: Clip, mid: dict, gap: dict, fing: dict, palm: dict, stagger: dict | None = None) -> None:
    """Drive both gloves from one midpoint path. `gap` = half separation vector towards the RIGHT glove."""
    ts = sorted(set(mid) | set(gap))
    for s, g in (("L", -1), ("R", 1)):
        out = {}
        for t in ts:
            m, h = curve(mid, [t])[0], curve(gap, [t])[0]
            lag = curve(stagger, [t])[0] if stagger and s == "R" else np.zeros(3)
            v = m + g * h + lag
            src = mid.get(t)
            out[t] = Key(v, src.v) if isinstance(src, Key) else v
        c.key(f"a{s}.tgt", out)
        c.key(f"a{s}.fing", {t: np.asarray(v, float) for t, v in fing.items()})
        c.key(f"a{s}.palm", {t: np.asarray(v, float) for t, v in palm.items()})


def _coil(c: Clip, toe: float, far: float, step: float = 0.10) -> None:
    """Shared take-off: sink and coil, near foot hops out and drives, far foot releases early."""
    c.start_from(gk_idle(), skip=("root",))
    c.plant("R", -1, far, -FOOT_X, FOOT_Z, -TOE_OUT, off=58, off_time=far - 0.02)
    c.plant("L", -1, 0.006, FOOT_X, FOOT_Z, TOE_OUT, off=6, off_time=0.02)
    c.plant("L", 0.055, toe, FOOT_X + step, FOOT_Z - 0.03, 46, land=12, off=64, land_time=0.03, off_time=toe - 0.075)
    c.key("lL.ik", {0: 1, toe: flat(1.0), toe + 0.06: flat(0.0)})
    c.key("lR.ik", {0: 1, far - 0.01: flat(1.0), far + 0.05: flat(0.0)})


# Per-dive tables. `body`: pelvis (x, y, z); `spin`: (twist about own axis, arch, roll to the side).
# `push` / `drive`: legs of the flight in WORLD directions {t: (thigh, knee pole, flex)}, so the silhouette seen by the
# shooter is authored directly: the push leg trails long, the far knee drives under the chest, then both pass each other.
# `slide`: metres of turf after touchdown; `hit`: strength of the impact.
# `lead` / `cross`: each arm from ITS shoulder, {t: (world direction, share of its length)}. Both swing up from the hips in front of
# the body; one leads and the far one sweeps under the chin, never over the head, to join it at the ball.
DIVES = {
    "high": dict(
        toe=0.200, far=0.115, land=0.92, dur=2.55, slide=0.22, hit=1.0, bend=(9, 9),
        body={0.05: (0.02, 0.625, -0.05), LAUNCH: (0.105, 0.680, -0.03), 0.145: (0.32, 0.860, 0.0), 0.20: (0.64, 1.040, 0.03), 0.28: (1.12, 1.215, 0.06), 0.36: (1.58, 1.300, 0.08), EXTEND: Key((1.98, 1.300, 0.10), v=(3.2, -0.3, 0)),
              0.56: (2.21, 1.165, 0.11), 0.70: (2.33, 0.850, 0.12), 0.82: (2.40, 0.505, 0.12), 0.92: Key((2.45, 0.262, 0.13), v=(0.7, -2.0, 0.05))},
        spin={0.05: (4, 32, -7), LAUNCH: (14, 22, -20), 0.145: (22, 9, -32), 0.20: (26, 1, -39), 0.30: (15, -9, -51), EXTEND: (-6, -17, -64), 0.60: (4, -4, -74), 0.76: (16, 12, -86), 0.92: (24, 12, -98)},
        hands={0.14: (0.86, 1.10, 0.36), 0.20: (1.42, 1.62, 0.35), 0.28: (2.06, 1.98, 0.32), 0.36: (2.58, 2.10, 0.28), EXTEND: Key((2.95, 2.10, 0.25), v=(2.4, -0.5, 0))},
        push={0.20: ((-0.30, -0.94, -0.10), (0.3, 0, 1), 4), 0.27: ((-0.64, -0.75, -0.20), (0.2, -0.2, 1), 7), 0.36: ((-0.83, -0.48, -0.30), (0.0, -0.5, 0.85), 8), EXTEND: ((-0.90, -0.36, -0.26), (0, -0.7, 0.7), 16),
              0.56: ((-0.98, -0.18, -0.08), (0, -0.6, 0.8), 34), 0.70: ((-0.95, -0.12, 0.28), (0, 0.1, 1), 38), 0.82: ((-0.94, -0.06, 0.34), (0.1, 0.2, 1), 32)},
        drive={0.115: ((0.02, -0.86, 0.50), (0.1, 0.3, 1), 40), 0.16: ((0.50, -0.42, 0.75), (0, 0.9, 0.4), 92), 0.20: ((0.70, 0.02, 0.70), (0, 1, 0.1), 112), 0.28: ((0.70, -0.50, 0.50), (0.4, 1, 0), 110), 0.36: ((0.46, -0.78, 0.42), (0.8, 0.6, 0.1), 104),
               EXTEND: ((0.12, -0.90, 0.42), (0.9, 0.3, 0.2), 96), 0.56: ((-0.38, -0.80, 0.46), (0.5, 0.25, 0.8), 68), 0.70: ((-0.76, -0.42, 0.50), (0.2, 0.2, 1), 38), 0.82: ((-0.90, 0.02, 0.42), (0.1, 0.2, 1), 24)},
        lead={0.07: ((0.42, -0.86, 0.28), 0.80), 0.14: ((0.72, -0.22, 0.66), 0.76), 0.20: ((0.80, 0.38, 0.46), 0.88), 0.28: ((0.76, 0.58, 0.30), 0.97)},
        cross={0.07: ((-0.20, -0.92, 0.35), 0.80), 0.14: ((0.25, -0.42, 0.88), 0.66), 0.20: ((0.55, 0.42, 0.72), 0.72), 0.28: ((0.68, 0.66, 0.36), 0.92), 0.35: ((0.70, 0.66, 0.30), 0.98)},
        arm=(0.70, 0.64, 0.30), air={0.56: (0.50, 0.30, 0.16), 0.70: (0.55, 0.17, 0.16), 0.83: (0.58, 0.0, 0.16)}, fing=(0.72, 0.68, 0.12), up=(-0.070, 0.095, 0.0)),
    "mid": dict(
        toe=0.235, far=0.125, land=0.68, dur=2.3, slide=0.28, hit=0.9, bend=(7, 7),
        body={0.05: (0.025, 0.620, -0.05), LAUNCH: (0.115, 0.645, -0.03), 0.15: (0.34, 0.755, 0.0), 0.20: (0.60, 0.835, 0.02), 0.26: (0.92, 0.900, 0.05), 0.35: (1.38, 0.935, 0.08), EXTEND: Key((1.80, 0.870, 0.10), v=(3.2, -1.2, 0)),
              0.53: (2.00, 0.690, 0.11), 0.62: (2.105, 0.415, 0.12), 0.68: Key((2.145, 0.262, 0.12), v=(0.9, -1.9, 0.05))},
        spin={0.05: (4, 32, -8), LAUNCH: (14, 22, -23), 0.15: (24, 10, -39), 0.20: (26, 2, -53), 0.28: (16, -7, -70), EXTEND: (-4, -14, -88), 0.56: (12, 4, -94), 0.68: (24, 12, -100)},
        hands={0.14: (0.84, 0.98, 0.36), 0.20: (1.36, 1.16, 0.35), 0.28: (1.98, 1.24, 0.32), 0.36: (2.52, 1.23, 0.28), EXTEND: Key((2.95, 1.15, 0.25), v=(2.6, -1.0, 0))},
        push={0.235: ((-0.52, -0.84, -0.10), (0.3, 0, 1), 4), 0.29: ((-0.80, -0.56, -0.20), (0.2, -0.3, 1), 8), 0.36: ((-0.93, -0.27, -0.24), (0, -0.7, 0.7), 9), EXTEND: ((-0.97, -0.08, -0.20), (0, -0.8, 0.6), 18),
              0.53: ((-0.99, -0.02, 0.08), (0, -0.4, 0.9), 32), 0.62: ((-0.95, -0.02, 0.32), (0.1, 0.1, 1), 34)},
        drive={0.125: ((0.0, -0.86, 0.50), (0.1, 0.3, 1), 40), 0.17: ((0.46, -0.52, 0.72), (0, 0.9, 0.4), 90), 0.22: ((0.62, -0.22, 0.75), (0.2, 1, 0), 112), 0.30: ((0.52, -0.66, 0.54), (0.6, 0.8, 0), 108), 0.37: ((0.24, -0.84, 0.48), (0.9, 0.4, 0.1), 102),
               EXTEND: ((-0.14, -0.84, 0.52), (0.9, 0.2, 0.2), 90), 0.53: ((-0.60, -0.42, 0.68), (0.5, 0.4, 0.7), 60), 0.62: ((-0.88, 0.02, 0.48), (0.1, 0.2, 1), 32)},
        lead={0.07: ((0.42, -0.86, 0.28), 0.80), 0.14: ((0.74, -0.50, 0.45), 0.80), 0.20: ((0.93, -0.10, 0.36), 0.90), 0.28: ((0.97, 0.05, 0.24), 0.97)},
        cross={0.07: ((-0.20, -0.92, 0.35), 0.80), 0.14: ((0.30, -0.72, 0.62), 0.70), 0.20: ((0.74, -0.18, 0.64), 0.70), 0.28: ((0.93, 0.06, 0.36), 0.92), 0.35: ((0.95, 0.06, 0.28), 0.98)},
        arm=(0.94, 0.10, 0.32), air={0.54: (0.58, 0.02, 0.17), 0.62: (0.58, -0.07, 0.16)}, fing=(1.0, 0.18, 0.12), up=(0.0, 0.118, 0.0)),
    "low": dict(
        toe=0.250, far=0.130, land=0.54, dur=2.2, slide=0.36, hit=0.62, bend=(3, 3),
        body={0.05: (0.03, 0.580, -0.05), LAUNCH: (0.120, 0.560, -0.03), 0.15: (0.34, 0.585, 0.0), 0.20: (0.60, 0.570, 0.02), 0.26: (0.92, 0.520, 0.05), 0.35: (1.40, 0.395, 0.08), EXTEND: Key((1.850, 0.275, 0.10), v=(3.0, -0.7, 0)), 0.54: Key((2.035, 0.236, 0.11), v=(1.3, -0.5, 0.05))},
        spin={0.05: (4, 34, -10), LAUNCH: (12, 26, -26), 0.15: (22, 12, -46), 0.20: (24, 3, -63), 0.28: (18, -4, -82), EXTEND: (6, -8, -97), 0.54: (22, 8, -98)},
        hands={0.14: (0.82, 0.66, 0.36), 0.20: (1.30, 0.56, 0.35), 0.28: (1.92, 0.40, 0.32), 0.36: (2.48, 0.28, 0.28), EXTEND: Key((2.95, 0.22, 0.25), v=(2.4, -0.3, 0))},
        push={0.25: ((-0.80, -0.58, -0.06), (0.3, 0, 1), 4), 0.31: ((-0.95, -0.20, -0.10), (0.2, 0.1, 1), 11), 0.38: ((-0.98, -0.03, 0.02), (0.1, 0.2, 1), 22), EXTEND: ((-0.98, -0.045, 0.16), (0.1, 0.2, 1), 34), 0.50: ((-0.96, -0.05, 0.26), (0.1, 0.2, 1), 36)},
        drive={0.13: ((-0.10, -0.82, 0.55), (0.1, 0.3, 1), 40), 0.18: ((0.34, -0.48, 0.80), (0.1, 0.9, 0.4), 84), 0.24: ((0.46, -0.20, 0.86), (0.4, 0.9, 0), 104), 0.32: ((0.30, -0.10, 0.95), (0.8, 0.6, 0), 108), 0.38: ((-0.02, 0.02, 1.0), (0.95, 0.3, 0), 92),
               EXTEND: ((-0.50, 0.22, 0.84), (0.7, 0.5, 0.5), 66), 0.50: ((-0.80, 0.32, 0.52), (0.3, 0.4, 0.9), 42)},
        lead={0.07: ((0.42, -0.86, 0.28), 0.80), 0.14: ((0.62, -0.70, 0.36), 0.82), 0.20: ((0.88, -0.36, 0.30), 0.92), 0.28: ((0.96, -0.16, 0.22), 0.97)},
        cross={0.07: ((-0.20, -0.92, 0.35), 0.80), 0.14: ((0.15, -0.80, 0.58), 0.74), 0.20: ((0.66, -0.50, 0.56), 0.74), 0.28: ((0.90, -0.20, 0.38), 0.90), 0.35: ((0.94, -0.12, 0.30), 0.98)},
        arm=(0.94, -0.105, 0.33), air={0.49: (0.58, -0.08, 0.16)}, fing=(1.0, 0.06, 0.14), up=(0.0, 0.108, 0.02)),
}


def _landing(c: Clip, p: dict) -> None:
    """Touchdown shared by the dives. Order of contact: gloves and forearm, shoulder, hip, near leg, far leg. The body
    compresses, rebounds and slides while the legs, still flying, arrive late, bounce and fold as he gathers himself."""
    q, k, s = p["land"], p["hit"], p["slide"]
    x, y, z = p["body"][q].value
    rest = 0.232
    # pelvis: shoulder takes the first blow, the hip drops after it, rebounds once, skids to a stop, then he rolls on to the elbow
    c.key("hipP", {q + 0.055: (x + 0.30 * s, rest - 0.012, z + 0.01), q + 0.15: (x + 0.62 * s, rest + 0.040 * k, z + 0.03), q + 0.25: (x + 0.84 * s, rest - 0.006, z + 0.045), q + 0.33: (x + 0.94 * s, rest + 0.010 * k, z + 0.05),
                   q + 0.44: (x + s, rest, z + 0.055), q + 0.66: (x + s + 0.012, rest + 0.012, z + 0.07), q + SETTLE: flat((x + s + 0.005, rest + 0.026, z + 0.085)), p["dur"]: flat((x + s + 0.005, rest + 0.026, z + 0.085))})
    c.key("hipR", {q + 0.07: (30, 14, -88), q + 0.16: (20, 4, -97), q + 0.27: (31, 16, -88), q + 0.38: (24, 17, -94), q + 0.62: (30, 22, -90), q + SETTLE: flat((36, 26, -86)), p["dur"]: flat((36, 26, -86))})
    # the trunk whips the other way: chest slams, bounces, sags, then props up on the near forearm
    c.key("spine", {q: (4, 6, 2), q + 0.08: (8, 12, 12), q + 0.17: (2, 2, 20), q + 0.28: (8, 12, 8), q + 0.45: (6, 10, 15), q + SETTLE: flat((8, 10, 23)), p["dur"]: flat((8, 10, 23))})
    c.key("chest", {q: (2, 6, 0), q + 0.09: (6, 12, 12), q + 0.19: (-2, -2, 22), q + 0.30: (6, 12, 7), q + 0.48: (2, 6, 16), q + SETTLE: flat((6, 0, 27)), p["dur"]: flat((6, 0, 27))})
    c.key("neck", {q: (0, -4, 14), q + 0.09: (2, 12, 20), q + 0.20: (-2, -8, 10), q + 0.32: (0, 8, 18), q + 0.55: (0, -4, 14), q + SETTLE: flat((0, -10, 10)), p["dur"]: flat((0, -10, 10))})
    c.key("head", {q: (0, -8, 14), q + 0.10: (2, 12, 12), q + 0.22: (-4, -14, 8), q + 0.35: (0, 6, 20), q + 0.6: (-6, -10, 18), q + SETTLE: flat((-10, -20, 12)), p["dur"]: flat((-10, -20, 12))})
    # near leg: skims, slaps the turf with the knee, folds
    legs = {q: ((-0.95, 0.02, 0.30), 30), q + 0.07: ((-0.955, 0.10 * k, 0.28), 36), q + 0.16: ((-0.95, -0.055, 0.30), 28), q + 0.24: ((-0.93, 0.0, 0.36), 42), q + 0.35: ((-0.90, -0.03, 0.42), 52), q + 0.60: ((-0.86, 0.0, 0.50), 64), q + SETTLE: ((-0.78, -0.04, 0.60), 78)}
    # far leg: thrown up by the impact, falls across a beat later, foot bounces, knee slides up in front to push
    over = {q: ((-0.90, 0.20 + 0.10 * k, 0.40), 24), q + 0.08: ((-0.84, 0.30 + 0.24 * k, 0.30), 34), q + 0.17: ((-0.90, 0.10, 0.42), 30), q + 0.245: ((-0.88, -0.185, 0.42), 26), q + 0.33: ((-0.84, -0.10, 0.54), 46), q + 0.43: ((-0.78, -0.27, 0.58), 56), q + 0.66: ((-0.62, -0.24, 0.74), 80), q + SETTLE: ((-0.44, -0.20, 0.87), 98)}
    for side, table, pole in (("L", legs, (0.25, 0.12, 1)), ("R", over, (0.35, 0.45, 0.85))):
        c.key(f"l{side}.dir", {t: v[0] for t, v in table.items()}).key(f"l{side}.flex", {t: v[1] for t, v in table.items()}).key(f"l{side}.knee", {q: pole, q + SETTLE: flat(pole)})
        for ch in ("dir", "flex"):
            c.key(f"l{side}.{ch}", {p["dur"]: flat(table[q + SETTLE][0 if ch == "dir" else 1])})
    c.key("lL.foot", {q: (0, 46, 0), q + 0.17: (0, 12, 0), q + 0.3: (0, 34, 0), q + SETTLE: (0, 20, 0)})
    c.key("lR.foot", {q: (0, 48, 0), q + 0.18: (0, 40, 0), q + 0.255: (0, 6, 0), q + 0.36: (0, 30, 0), q + SETTLE: (0, 4, 0)})


def gk_dive(kind: str) -> Clip:
    """One full side dive to the left; canonical glove midpoint at `extend` = REACH[kind]."""
    p = DIVES[kind]
    toe, far, land, dur = (p[k] for k in ("toe", "far", "land", "dur"))
    settle = land + SETTLE
    high = kind == "high"
    c = Clip(f"gk_dive_{kind}_L", dur, markers={"launch": LAUNCH, "toeOff": toe, "extend": EXTEND, "land": land, "settle": settle, "breath": BREATH},
             opts={"order": "dive", "legSpace": "world", "travel": True, "rootSmooth": 0.03, "glove": 0.088, "clear": True, "fit": (EXTEND, REACH[kind], p["arm"], LAUNCH + 0.02, None)})
    _coil(c, toe, far)
    c.key("hipP", p["body"]).key("hipR", p["spin"])
    a, b = p["bend"]
    c.key("spine", {0.05: (4, 14, -7), LAUNCH: (6, 8, -11), 0.17: (8, -4, -9), 0.28: (4, -10, 0), EXTEND: (-3, -13, a), 0.5 * (EXTEND + land): (2, 4, a * 0.6 + 2)})
    c.key("chest", {0.05: (6, 10, -7), LAUNCH: (8, 2, -12), 0.17: (8, -9, -10), 0.28: (3, -14, 0), EXTEND: (-7, -17, b + 2), 0.5 * (EXTEND + land): (0, 2, b * 0.6 + 2)})
    c.key("neck", {0.05: (6, -10, 3), LAUNCH: (10, -10, 6), 0.2: (8, -8, 10), EXTEND: (4, -6, 7 if high else 13)})
    c.key("head", {0.05: (10, -20, 3), LAUNCH: (18, -14, 8), 0.2: (14, -8, 14), EXTEND: (4, -8, 9 if high else 17)})
    # gloves dip in the coil, are thrown from the hip and arrive together, palms to the ball
    mid = {**p["hands"], settle: flat(p["hands"][EXTEND].value), dur: flat(p["hands"][EXTEND].value)}
    c.opts["arms"] = {"L": p["lead"], "R": p["cross"]}
    # after full stretch the gloves live relative to the shoulders: give at the elbows on impact, slap the turf, gather under the chin
    c.opts["after"] = {**p["air"], land: (0.56, -0.11, 0.16), land + 0.08: (0.47, -0.12, 0.24), land + 0.17: (0.54, -0.10, 0.18), land + 0.28: (0.49, -0.14, 0.23), land + 0.55: (0.38, -0.15, 0.30), settle: flat((0.26, -0.17, 0.37)), dur: flat((0.26, -0.17, 0.37))}
    _hands(c, mid, {0.14: (-0.16, 0.06, 0), 0.24: (-0.06, 0.13, 0), EXTEND: p["up"], land: (0.0, 0.058, 0.03), land + 0.17: (-0.04, 0.10, 0.03), land + 0.3: (-0.02, 0.05, 0.06), settle: (-0.11, 0.02, 0.05)},
           {0.0: (0.4, 0.4, 0.8), 0.16: (0.9, 0.45, 0.45), EXTEND: p["fing"], land: (1, -0.02, 0.10), settle: (0.85, 0.02, 0.5)},
           {0.0: (0, 0, 1), EXTEND: (0.05, -0.12, 1), land: (0, -0.55, 0.9), settle: (-0.1, -0.9, 0.4)}, {0.0: (0, 0, 0), 0.24: (-0.10, 0.02, 0), EXTEND: (-0.04 if high else -0.02, 0, 0)})
    c.key("aL.dir", {0.06: (0.50, -0.86, 0.10), 0.15: (0.60, -0.60, 0.50)}).key("aR.dir", {0.06: (-0.28, -0.92, 0.22), 0.15: (0.10, -0.70, 0.65)})
    c.key("aL.flex", {0.06: 54, 0.15: 50}).key("aR.flex", {0.06: 58, 0.15: 60})
    for s in "LR":
        c.key(f"a{s}.ik", {0: 0.0, 0.05: flat(0.0), 0.15: flat(1.0)})
        c.key(f"a{s}.oriW", {0: 0.0, 0.07: flat(0.0), 0.25: flat(1.0)})
        c.key(f"a{s}.fist", {0.07: 0.3, 0.2: 0.0, EXTEND: -0.05, land: 0.12, settle: 0.22})
    c.key("aL.pole", {0: (0.2, -0.6, -0.8), 0.14: (0, -0.7, -0.7), EXTEND: (0.2, -0.8, -0.6), land: (0.1, -0.1, -1), settle: (0.2, 0.15, -1)})
    # the far elbow hangs under the arm while it crosses, then turns out in front of the face
    c.key("aR.pole", {0: (-0.45, -0.4, -0.8), 0.10: (-0.5, -0.8, -0.3), 0.18: (-0.3, -0.95, 0.1), 0.28: (-0.1, -0.5, 0.85), EXTEND: (0, 0.5, 0.85), land: (-0.1, 0.4, 0.9), land + 0.28: (-0.15, 0.7, 0.6), settle: (-0.3, 1, -0.2)})
    c.key("aL.shrug", {0.1: 0, EXTEND: 12, land + 0.1: 10, settle: 6}).key("aR.shrug", {0.1: 0, EXTEND: 14, land + 0.1: -2, settle: 2})
    # until toe-off the thighs hang in world space under the IK feet
    for side, table in (("L", p["push"]), ("R", p["drive"])):
        c.key(f"l{side}.dir", {t: v[0] for t, v in table.items()}).key(f"l{side}.knee", {t: v[1] for t, v in table.items()}).key(f"l{side}.flex", {t: v[2] for t, v in table.items()})
    c.key("lL.foot", {toe: (0, 50, 0), EXTEND: (0, 50, 0)}).key("lR.foot", {far: (0, 44, 0), 0.24: (0, 12, 0), 0.36: (0, 16, 0), 0.56: (0, 40, 0)})
    _landing(c, p)
    # winded, never still: the ribs heave, the free foot scuffs, the hips rock with the breath
    on = lambda t: ramp(t, land + 0.42, land + 0.75)
    puff = lambda t, a=0.0: np.sin(2 * np.pi * ((t - dur) / BREATH + a))
    c.add("hipR", lambda t: np.stack([1.2 * puff(t) * on(t), 0 * t, 1.8 * puff(t, 0.1) * on(t)], -1))
    c.add("chest", lambda t: np.stack([1.0 * puff(t, 0.3) * on(t), -3.2 * puff(t) * on(t), 1.8 * puff(t, 0.15) * on(t)], -1))
    c.add("head", lambda t: np.stack([2.0 * puff(t, 0.4) * on(t), 2.6 * puff(t, 0.2) * on(t), 0 * t], -1))
    c.add("lR.flex", lambda t: 6.0 * puff(t, 0.35) * on(t))
    c.add("lL.flex", lambda t: 3.0 * puff(t, 0.6) * on(t))
    return c


def gk_jump_center() -> Clip:
    """Vertical leap: two-foot load, both palms to (0, 2.35), soft two-foot landing."""
    dur = 1.5
    land = 0.78
    c = Clip("gk_jump_center", dur, markers={"launch": LAUNCH, "extend": 0.42, "land": land, "settle": 1.3}, opts={"reach": 0.995, "fit": (0.42, (0, 2.35, 0.25), (0, 0.96, 0.28), LAUNCH + 0.02, 0.74)})
    c.pose(0, hipP=HIP, **STANCE)
    for s, g in (("L", 1), ("R", -1)):
        c.plant(s, -1, LAUNCH + (0.03 if s == "L" else 0.018), g * FOOT_X, FOOT_Z, g * TOE_OUT, off=66, off_time=0.11)
        c.plant(s, land - (0.02 if s == "R" else 0.0), 9, g * 0.27 + 0.02, 0.16 if s == "L" else 0.09, g * 14, land=30, land_time=0.09)
        c.key(f"l{s}.ik", {0: 1, LAUNCH + 0.02: flat(1.0), 0.22: flat(0.0), land - 0.16: flat(0.0), land - 0.03: flat(1.0)})
        c.key(f"a{s}.ik", {0: 0, 0.07: flat(0.0), 0.24: flat(1.0), 0.60: flat(1.0), 0.84: flat(0.0)})
        c.key(f"a{s}.oriW", {0: 0, 0.12: flat(0.0), 0.28: flat(1.0), 0.60: flat(1.0), 0.80: flat(0.0)})
        c.key(f"a{s}.fing", {0: (0, 1, 0.25), 0.42: (-g * 0.18, 1, 0.14), 0.7: (0, 1, 0.5)})
        c.key(f"a{s}.palm", {0: (0, 0, 1), 0.42: (-g * 0.18, -0.08, 1)})
        c.key(f"a{s}.pole", {0: (g, -0.3, 0.3), 0.42: (g, -0.2, 0.5)})
        c.key(f"a{s}.tgt", {0.07: (g * 0.36, 0.72, 0.18), 0.16: (g * 0.30, 1.20, 0.42), 0.26: (g * 0.18, 1.90, 0.38), 0.34: (g * 0.135, 2.24, 0.29), 0.42: Key((g * 0.125, 2.35, 0.25), v=0), 0.52: (g * 0.14, 2.20, 0.30), 0.64: (g * 0.24, 1.62, 0.42), 0.8: (g * 0.36, 1.05, 0.44)})
        c.key(f"a{s}.dir", {0.06: (g * 0.42, -1, -0.38), 0.2: (g * 0.35, -0.2, 0.9), 0.62: (g * 0.55, -0.3, 0.8), 0.86: (g * 0.75, -0.75, 0.30), 1.3: (g * 0.60, -0.82, 0.34)})
        c.key(f"a{s}.flex", {0.06: 48, 0.2: 80, 0.7: 70, 0.9: 60, 1.3: 74})
    c.key("hipP", {0.06: (0, 0.60, -0.07), LAUNCH: (0.0, 0.80, -0.02), 0.18: (0.0, 0.985, 0.0), 0.30: (0.005, 1.155, 0.01), 0.42: Key((0.01, 1.205, 0.015), v=(0, 0, 0)), 0.56: (0.015, 1.12, 0.02), 0.68: (0.018, 0.965, 0.02), land: (0.02, 0.83, 0.02),
                   land + 0.11: (0.02, 0.615, -0.02), land + 0.30: (0.015, 0.765, -0.04), 1.3: flat((0.01, 0.745, -0.05)), dur: flat((0.01, 0.745, -0.05))})
    c.key("hipR", {0.06: (0, 36, 0), LAUNCH: (1, 14, 0), 0.22: (2, -4, 1), 0.42: (3, -8, 2), 0.66: (1, 4, 0), land: (0, 14, 0), land + 0.12: (0, 34, -1), land + 0.32: (0, 22, 0), 1.3: flat((0, 24, 0))})
    c.key("spine", {0.06: (0, 14, 0), 0.24: (0, -6, 0), 0.42: (0, -9, 1), 0.68: (0, 2, 0), land + 0.14: (0, 14, 0), land + 0.36: (0, 6, 0)})
    c.key("chest", {0.06: (0, 8, 0), 0.24: (0, -8, 0), 0.42: (1, -12, 1), 0.68: (0, 0, 0), land + 0.15: (0, 10, 0), land + 0.38: (0, 0, 0)})
    c.key("head", {0.06: (0, -26, 0), 0.24: (0, -20, 0), 0.42: (0, -24, 0), 0.66: (0, -8, 0), land + 0.14: (0, -28, 0), land + 0.4: (0, -18, 0)})
    c.key("lL.dir", {0.14: (0.10, -1, 0), 0.30: (0.04, -1, 0.06), 0.42: (0.06, -1, 0.02), 0.6: (0.14, -1, 0.18)}).key("lL.flex", {0.14: 12, 0.30: 26, 0.42: 34, 0.62: 26})
    c.key("lR.dir", {0.14: (-0.10, -1, 0), 0.30: (-0.08, -0.85, 0.46), 0.42: (-0.08, -0.86, 0.42), 0.6: (-0.14, -1, 0.22)}).key("lR.flex", {0.14: 12, 0.30: 74, 0.42: 78, 0.62: 32})
    for s in "LR":
        c.key(f"l{s}.foot", {0.14: (0, 50, 0), 0.42: (0, 42, 0), 0.66: (0, 22, 0)})
    return alive(c, 1.0, 0.8, 1.4)


def gk_block_center() -> Clip:
    """Ball straight at him: arms scoop, chest closes over it, one step back, drops onto both knees around the ball."""
    dur = 1.6
    c = Clip("gk_block_center", dur, markers={"launch": 0.10, "extend": 0.34, "hold": 0.50, "land": 0.82, "settle": 1.3})
    c.pose(0, hipP=HIP, **STANCE)
    c.plant("R", -1, 0.62, -FOOT_X, FOOT_Z, -TOE_OUT, off=64, off_time=0.16)
    c.plant("L", -1, 0.20, FOOT_X, FOOT_Z, TOE_OUT, off=20, off_time=0.07)
    c.via("L", {0.29: (0.26, 0.17, -0.12, 18, 10)})
    c.plant("L", 0.38, 0.70, 0.24, -0.10, 6, land=26, off=64, land_time=0.05, off_time=0.14)
    c.plant("R", 0.66, 9, -0.27, -0.36, -8, land=66, off=0, land_time=0.02)
    c.plant("L", 0.74, 9, 0.24, -0.38, 8, land=66, off=0, land_time=0.02)
    c.opts["heel"] = {"R": lambda t: 74 * ramp(t, 0.655, 0.78), "L": lambda t: 74 * ramp(t, 0.73, 0.86)}
    c.key("hipP", {0.08: (0, 0.70, -0.04), 0.22: (0, 0.77, -0.02), 0.34: (0.0, 0.80, -0.10), 0.46: (0.0, 0.76, -0.20), 0.60: (-0.01, 0.62, -0.18), 0.72: (-0.01, 0.50, -0.14), 0.82: (-0.01, 0.415, -0.15), 0.94: (-0.01, 0.375, -0.19), 1.10: (-0.01, 0.40, -0.18), 1.3: flat((-0.01, 0.39, -0.18)), dur: flat((-0.01, 0.39, -0.18))})
    c.key("hipR", {0.08: (0, 28, 0), 0.24: (0, 12, 0), 0.34: (0, 16, 0), 0.46: (0, 30, 0), 0.7: (0, 34, 1), 0.86: (0, 44, 2), 1.0: (0, 54, 2), 1.3: flat((0, 50, 2))})
    c.key("spine", {0.1: (0, 10, 0), 0.24: (0, 4, 0), 0.36: (0, 14, 0), 0.5: (0, 24, 0), 0.9: (0, 26, 0), 1.05: (0, 30, 0), 1.3: (0, 28, 0)})
    c.key("chest", {0.1: (0, 4, 0), 0.24: (0, -2, 0), 0.38: (0, 16, 0), 0.52: (0, 24, 0), 0.92: (0, 22, 0), 1.08: (0, 28, 0), 1.3: (0, 26, 0)})
    c.key("neck", {0.24: (0, 0, 0), 0.40: (0, 16, 0), 0.7: (0, 6, 0), 1.3: (0, -4, 0)})
    c.key("head", {0.1: (0, -16, 0), 0.26: (0, -2, 0), 0.42: (0, 18, 0), 0.7: (0, 6, 0), 1.05: (4, 8, 0), 1.35: flat((8, -22, 0))})
    for s, g in (("L", 1), ("R", -1)):
        low = s == "R"
        c.key(f"a{s}.ik", {0: 0.0, 0.05: flat(0.0), 0.20: flat(1.0)})
        c.key(f"a{s}.oriW", {0: 0.0, 0.08: flat(0.0), 0.24: flat(1.0)})
        # local to the chest so the ball stays hugged while the trunk folds
        c.key(f"a{s}.tgtc", {0.05: (g * 0.30, -0.36, 0.40), 0.20: (g * 0.17, 0.02, 0.50), 0.34: Key((g * 0.125, 0.05, 0.42), v=(0, -0.6, -1.5)), 0.44: (-g * 0.005, -0.05 if low else -0.16, 0.315), 0.60: (-g * 0.035, 0.03 if low else -0.17, 0.295), 1.3: (-g * 0.04, 0.03 if low else -0.17, 0.295)})
        c.key(f"a{s}.fingc", {0: (0, 0.2, 1), 0.34: (-g * 0.25, 0.10, 1), 0.46: (-g, 0.18 if low else -0.05, 0.30), 0.6: (-g, 0.25 if low else -0.12, 0.10)})
        c.key(f"a{s}.palmc", {0: (0, 0.6, 0.6), 0.34: (-g * 0.7, 0.5, 0.1), 0.46: (-g * 0.1, 0.1, -1), 0.6: (0, 0.0, -1)})
        c.key(f"a{s}.pole", {0: (g, -0.9, -0.1), 0.6: (g, -0.6, -0.2), 1.3: (g, -0.4, -0.2)})
        c.key(f"a{s}.fist", {0: 0.1, 0.34: 0.05, 0.5: 0.35})
    c.key("lL.knee", {0: (0.25, 0, 1), 0.8: (0.18, 0, 1)}).key("lR.knee", {0: (-0.25, 0, 1), 0.8: (-0.20, 0, 1)})
    return alive(c, 0.95, 0.8, 1.6, standing=False)


def gk_feet() -> Clip:
    """Left-leg kick save: weight drops on the right leg, left boot shoots out to (1.0, 0.25)."""
    dur = 1.45
    c = Clip("gk_feet_L", dur, markers={"launch": 0.10, "extend": 0.32, "land": 0.52, "settle": 1.2})
    c.pose(0, hipP=HIP, **STANCE)
    c.plant("R", -1, 9, -FOOT_X, FOOT_Z, -TOE_OUT)
    c.opts["heel"] = {"R": lambda t: 34 * bump(t, 0.12, 0.34, 0.60, 1.05)}
    c.plant("L", -1, 0.075, FOOT_X, FOOT_Z, TOE_OUT, off=24, off_time=0.06)
    c.via("L", {0.14: (0.44, 0.20, 0.06, 6, 30), 0.22: (0.74, 0.29, 0.13, -22, 46), 0.32: Key((0.955, 0.205, 0.16, -34, 52), v=(0.6, 0, 0, 0, 0)), 0.42: (0.975, 0.13, 0.15, -24, 50)})
    c.plant("L", 0.52, 0.86, 0.985, 0.27, 48, land=-18, off=26, land_time=0.08, off_time=0.12)
    c.via("L", {0.98: (0.72, 0.17, 0.06, 20, 28)})
    c.plant("L", 1.10, 9, FOOT_X, FOOT_Z, TOE_OUT, land=14, land_time=0.07)
    c.key("hipP", {0.05: (-0.045, 0.70, -0.05), 0.12: (-0.02, 0.66, -0.04), 0.22: (0.10, 0.545, -0.03), 0.32: (0.195, 0.475, -0.02), 0.46: (0.235, 0.425, -0.03), 0.62: (0.215, 0.445, -0.04), 0.82: (0.13, 0.56, -0.05), 1.02: (0.03, 0.70, -0.05), 1.2: flat((0.0, 0.742, -0.05)), dur: flat((0, 0.742, -0.05))})
    c.key("hipR", {0.06: (-3, 28, 5), 0.20: (6, 24, 10), 0.32: (10, 26, 13), 0.48: (8, 34, 8), 0.8: (4, 32, 2), 1.2: flat((0, 24, 0))})
    c.key("spine", {0.08: (0, 10, 2), 0.32: (2, 14, -10), 0.5: (2, 18, -8), 1.1: (0, 8, 0)})
    c.key("chest", {0.08: (0, 4, 4), 0.32: (4, 8, -10), 0.5: (4, 14, -8), 1.15: (0, 2, 0)})
    c.key("head", {0.08: (4, -16, 0), 0.32: (12, 6, -4), 0.5: (12, 2, -4), 1.0: (2, -18, 0)})
    c.key("aL.dir", {0.08: (0.60, -0.9, 0.10), 0.22: (0.72, -0.72, 0.42), 0.34: (0.72, -0.80, 0.52), 0.55: (0.66, -0.88, 0.50), 1.1: (0.62, -0.8, 0.34)})
    c.key("aL.flex", {0.1: 60, 0.32: 34, 0.55: 40, 1.1: 72})
    c.key("aR.dir", {0.08: (-0.66, -0.75, 0.20), 0.20: (-0.95, -0.30, 0.10), 0.34: (-0.98, 0.05, 0.12), 0.52: (-0.90, -0.45, 0.30), 1.1: (-0.60, -0.80, 0.38)})
    c.key("aR.flex", {0.1: 62, 0.32: 38, 0.55: 54, 1.1: 70})
    c.key("lL.knee", {0: (0.2, 0, 1), 0.3: (0.1, 0.9, 0.6), 0.9: (0.2, 0, 1)}).key("lR.knee", {0: (-0.2, 0, 1), 0.32: (-0.45, 0, 1), 1.0: (-0.2, 0, 1)})
    return alive(c, 0.9, 0.8, 1.4)


def gk_getup(dive: Clip) -> Clip:
    """From the last pose of a solved left-side dive to the set crouch, facing the pitch: elbow, hands, knee, up."""
    d = 1.1
    c = Clip("gk_getup_L", d, markers={"kneel": 0.52}, opts={"order": "dive", "travel": True, "rootSmooth": 0.05, "clear": True, "glove": 0.07})
    for ch in dive.channels():
        if ch != "root":
            c.key(ch, {0.0: flat(dive.sample(ch, dive.times())[-1])})
    lying = dive.sample("hipP", dive.times())[-1]
    x0 = float(lying[0])
    x = x0 - 0.10
    c.key("hipP", {0.10: (x0 + 0.02, 0.212, 0.12), 0.26: (x0 - 0.02, 0.36, 0.02), 0.42: (x + 0.02, 0.50, -0.10), 0.56: (x, 0.58, -0.10), 0.74: (x, 0.70, -0.06), 0.92: (x, 0.760, -0.05), d: flat((x, 0.742, -0.05))})
    c.key("hipR", {0.10: (24, 18, -82), 0.26: (22, 34, -48), 0.42: (14, 46, -16), 0.58: (6, 42, -4), 0.78: (0, 28, 0), d: flat((0, 24, 0))})
    c.key("spine", {0.14: (6, 14, 14), 0.30: (6, 18, 10), 0.5: (2, 18, 2), 0.75: (0, 10, 0), d: flat((0, 8, 0))})
    c.key("chest", {0.14: (2, 8, 16), 0.30: (6, 12, 10), 0.5: (2, 10, 0), 0.75: (0, 4, 0), d: flat((0, 2, 0))})
    c.key("neck", {0.16: (0, -8, 12), 0.45: (0, -14, 0), d: flat((0, -8, 0))})
    c.key("head", {0.16: (0, -14, 16), 0.45: (0, -24, 0), 0.8: (0, -14, 0), d: flat((0, -20, 0))})
    c.key("aL.tgt", {0.12: (x0 + 0.68, 0.07, 0.34), 0.30: (x0 + 0.50, 0.06, 0.36), 0.46: (x0 + 0.46, 0.06, 0.36), 0.62: (x0 + 0.30, 0.45, 0.42)})
    c.key("aR.tgt", {0.14: (x0 + 0.44, 0.10, 0.46), 0.27: (x0 + 0.16, 0.07, 0.52), 0.46: (x0 + 0.02, 0.06, 0.50), 0.62: (x0 - 0.28, 0.45, 0.45)})
    for s, g in (("L", 1), ("R", -1)):
        c.key(f"a{s}.fing", {0.16: (0.5, -0.1, 0.9), 0.30: (g * 0.2, 0.0, 1), 0.46: (g * 0.2, 0.05, 1)})
        c.key(f"a{s}.palm", {0.16: (0, -1, 0.1), 0.30: (0, -1, 0), 0.46: (0, -1, 0)})
        c.key(f"a{s}.ik", {0.46: flat(1.0), 0.70: flat(0.0)}).key(f"a{s}.oriW", {0.44: flat(1.0), 0.62: flat(0.0)})
        c.key(f"a{s}.pole", {0.2: (g, -0.1, -0.6), 0.45: (g, 0, -0.6)})
        c.key(f"a{s}.shrug", {0.2: 14, 0.45: 10, 0.7: 0})
        c.key(f"a{s}.fist", {0.2: 0.0, 0.5: 0.05, 0.8: 0.2, d: 0.12})
        for ch in ("dir", "bend", "flex", "hand"):
            v = STANCE[f"a{s}_{ch}"]
            c.key(f"a{s}.{ch}", {0.5: v, d: flat(v)})
    fx = lambda g: x + g * FOOT_X
    c.key("aL.fist", {d: 0.12})
    c.plant("R", 0.34, 9, fx(-1), FOOT_Z, -TOE_OUT, land=20, land_time=0.10)
    c.plant("L", 0.32, 0.54, x + 0.16, -0.42, 20, land=0, off=0, base=66)
    c.via("L", {0.64: (x + 0.27, 0.20, -0.28, 46, 16)})
    c.plant("L", 0.74, 9, fx(1), FOOT_Z, TOE_OUT, land=16, land_time=0.08)
    c.key("lR.ik", {0: flat(0.0), 0.12: flat(0.0), 0.33: flat(1.0)}).key("lL.ik", {0: flat(0.0), 0.02: flat(0.0), 0.27: flat(1.0)})
    c.key("lR.knee", {0.35: (-0.25, 0.2, 1)}).key("lL.knee", {0.35: (0.15, 0, 1)})
    return c


def gk_celebrate() -> Clip:
    """Springs out of the crouch into a wide roar, tears one fist down from the sky, then the other, and keeps shaking the last
    one at the stand. While a fist is up the other arm is low and wide."""
    d = 2.6
    c = Clip("gk_celebrate", d, markers={"roar": 0.55})
    c.pose(0, hipP=HIP, **STANCE)
    c.plant("L", -1, 0.24, FOOT_X, FOOT_Z, TOE_OUT, off=62, off_time=0.12).plant("R", -1, 0.22, -FOOT_X, FOOT_Z, -TOE_OUT, off=62, off_time=0.12)
    c.via("L", {0.37: (0.34, 0.42, -0.18, 58, 16)}).via("R", {0.36: (-0.30, 0.36, -0.12, 58, -16)})
    c.plant("L", 0.52, 9, 0.42, 0.16, 26, land=22, land_time=0.08).plant("R", 0.50, 9, -0.40, -0.02, -28, land=26, land_time=0.08)
    c.key("hipP", {0.10: (0, 0.60, -0.06), 0.22: (0, 0.90, 0.0), 0.36: (0.0, 1.10, 0.03), 0.50: (0, 0.88, 0.05), 0.62: (0.01, 0.66, 0.03), 0.80: (0.01, 0.745, 0.03), 1.05: (0.03, 0.70, 0.02), 1.22: (0.01, 0.755, 0.03), 1.42: (-0.03, 0.695, 0.02), 1.66: (-0.03, 0.80, 0.03), 2.1: (-0.045, 0.835, 0.03), d: flat((-0.02, 0.81, 0.03))})
    c.key("hipR", {0.10: (0, 38, 0), 0.24: (4, 0, 0), 0.38: (8, -10, 2), 0.62: (0, 20, 0), 0.80: (-4, 8, -2), 1.05: (-12, 20, -3), 1.24: (0, 8, 0), 1.44: (12, 20, 3), 1.66: (2, 4, 0), 2.1: (0, 6, 0), d: flat((0, 6, 0))})
    c.key("spine", {0.10: (0, 16, 0), 0.30: (2, -12, 0), 0.62: (0, 14, 0), 0.82: (0, -6, 0), 1.05: (-6, 14, 0), 1.24: (0, -4, 0), 1.44: (6, 14, 0), 1.7: (0, -8, 0), 2.2: (0, 2, 0), d: flat((0, 2, 0))})
    c.key("chest", {0.10: (0, 10, 0), 0.32: (3, -16, 0), 0.64: (0, 10, 0), 0.84: (0, -12, 0), 1.07: (-10, 12, 0), 1.26: (0, -8, 0), 1.46: (10, 12, 0), 1.74: (0, -14, 0), 2.2: (0, -2, 0), d: flat((0, -2, 0))})
    c.key("neck", {0.3: (0, -6, 0), 0.66: (0, 4, 0), 0.9: (0, -8, 0), 1.7: (0, -8, 0), 2.3: (0, 2, 0)})
    c.key("head", {0.10: (0, -24, 0), 0.34: (0, -14, 0), 0.64: (0, -6, 0), 0.88: (0, -16, 0), 1.08: (6, -4, 0), 1.28: (0, -14, 0), 1.48: (-6, -4, 0), 1.76: (0, -18, 0), 2.2: (0, -4, 0), d: flat((0, -4, 0))})
    c.key("aR.dir", {0.09: (-0.42, -0.9, -0.5), 0.28: (-0.7, 0.20, 0.65), 0.43: (-0.55, 0.85, 0.25), 0.62: (-0.78, 0.40, 0.20), 0.84: (-0.60, 0.88, 0.10), 1.08: (-0.86, -0.58, -0.05), 1.28: (-0.92, -0.30, 0.10), 1.46: (-0.96, -0.04, 0.16), 1.74: (-0.84, -0.56, -0.12), 2.2: (-0.84, -0.54, -0.08), d: flat((-0.84, -0.56, -0.10))})
    c.key("aL.dir", {0.10: (0.42, -0.9, -0.5), 0.29: (0.7, 0.16, 0.65), 0.45: (0.62, 0.78, 0.25), 0.62: (0.90, -0.30, 0.20), 0.84: (0.90, -0.42, 0.10), 1.06: (0.96, -0.02, 0.18), 1.26: (0.60, 0.88, 0.10), 1.48: (0.86, -0.56, -0.05), 1.76: (0.60, 0.88, 0.08), 2.2: (0.62, 0.84, 0.08), d: flat((0.74, 0.56, 0.16))})
    for s, g in (("L", 1), ("R", -1)):
        c.key(f"a{s}.bend", {0.3: (-g * 0.1, 0.9, 0.5), 0.6: (0, 1, 0.3), 1.07: (g * 0.15, 0.95, 0.35), 1.7: (g * 0.05, 1, 0.2), d: (g * 0.05, 1, 0.2)})
        c.key(f"a{s}.flex", {0.10: 60, 0.28: 90, 0.40: 40, **({0.62: 60, 0.84: 30, 1.08: 112, 1.28: 40, 1.46: 14, 1.74: 86, 2.2: 82, d: flat(88)} if s == "R" else {0.62: 40, 0.84: 34, 1.06: 14, 1.26: 30, 1.48: 112, 1.76: 28, 2.2: 32, d: flat(66)})})
        c.key(f"a{s}.fist", {0.2: 0.6, 0.35: 1.0, d: 0.9}).key(f"a{s}.hand", {0.3: (0, 0, 10), 0.6: (14, 0, 40), 1.7: (16, 0, 50), d: (8, 0, 30)})
    c.add("chest", lambda t: np.stack([0 * t, -3.0 * np.sin(2 * np.pi * (t - 1.7) / 0.55) * ramp(t, 1.75, 2.0) * (1 - ramp(t, 2.3, 2.6)), 0 * t], -1))
    return c


def gk_frustrated() -> Clip:
    """On both knees after conceding: disbelief, two fists into the turf, collapse of the shoulders."""
    d = 2.8
    c = Clip("gk_frustrated", d, markers={"slam1": 0.62, "slam2": 1.02}, opts={"glove": 0.082})
    for s, g in (("L", 1), ("R", -1)):
        c.plant(s, -1, 99, g * 0.16, -0.46 + 0.02 * g, g * 6)
        c.opts.setdefault("heel", {})[s] = lambda t: 78 + 0 * t
    c.key("lL.knee", {0: (0.22, 0, 1)}).key("lR.knee", {0: (-0.26, 0, 1)})
    c.key("hipP", {0: (0, 0.50, -0.10), 0.18: (0, 0.53, -0.08), 0.42: (0.0, 0.565, -0.04), 0.62: (0, 0.465, -0.12), 0.80: (0, 0.535, -0.08), 1.02: (0, 0.455, -0.14), 1.4: (0, 0.44, -0.18), 2.0: (0, 0.425, -0.22), d: flat((0, 0.42, -0.23))})
    c.key("hipR", {0: (0, 30, 0), 0.2: (0, 14, 0), 0.42: (-6, 6, 2), 0.62: (6, 46, 0), 0.82: (4, 22, 0), 1.02: (0, 50, 0), 1.4: (0, 52, 0), 2.0: (0, 44, 0), d: flat((0, 42, 0))})
    c.key("spine", {0: (0, 12, 0), 0.40: (-6, -8, 2), 0.62: (6, 22, 0), 0.82: (2, 4, 0), 1.02: (0, 24, 0), 1.45: (0, 26, 0), 2.1: (0, 20, 0), d: flat((0, 20, 0))})
    c.key("chest", {0: (0, 8, 0), 0.40: (-14, -14, 4), 0.63: (12, 18, 0), 0.82: (4, -6, 0), 1.03: (0, 20, 0), 1.5: (0, 24, 0), 2.1: (0, 16, 0), d: flat((0, 16, 0))})
    c.key("neck", {0: (0, 0, 0), 0.4: (0, -6, 0), 0.66: (0, 10, 0), 1.1: (0, 16, 0), d: flat((0, 18, 0))})
    c.key("head", {0: (0, -10, 0), 0.2: (0, -26, 0), 0.4: (6, -10, 0), 0.68: (0, 12, 0), 0.84: (0, 0, 0), 1.1: (0, 20, 0), 1.5: (8, 24, 2), 1.8: (-8, 24, -2), 2.1: (6, 22, 2), d: flat((0, 22, 0))})
    # right fist first, then both
    c.key("aR.dir", {0: (-0.55, -0.8, 0.3), 0.2: (-0.8, -0.2, 0.1), 0.40: (-0.6, 0.75, 0.05), 0.62: (-0.25, -0.65, 0.75), 0.82: (-0.55, 0.35, 0.45), 1.02: (-0.28, -0.66, 0.72), 1.5: (-0.32, -0.62, 0.72), d: flat((-0.34, -0.66, 0.68))})
    c.key("aL.dir", {0: (0.55, -0.8, 0.3), 0.2: (0.8, -0.4, 0.0), 0.42: (0.75, -0.55, 0.15), 0.62: (0.62, -0.70, 0.30), 0.82: (0.55, 0.40, 0.42), 1.03: (0.28, -0.66, 0.72), 1.5: (0.34, -0.62, 0.70), d: flat((0.36, -0.66, 0.66))})
    c.both("a.bend", {0: (-0.1, 0.6, 1), 0.4: (0, 0.6, 0.9), 0.62: (-0.1, 0.5, 1)})
    c.key("aR.flex", {0: 60, 0.40: 118, 0.62: 26, 0.80: 96, 1.02: 24, 1.4: 34, d: flat(44)}).key("aL.flex", {0: 60, 0.42: 64, 0.62: 60, 0.80: 98, 1.03: 24, 1.4: 36, d: flat(46)})
    c.both("a.hand", {0: (0, 0, 0)}, mirror_x=False)
    # the fists really hit the turf, and after the second slam they stay there and carry the shoulders
    c.key("aR.tgt", {0: flat((-0.21, 0.085, 0.47)), 0.8: flat((-0.21, 0.085, 0.47)), 1.0: flat((-0.20, 0.085, 0.44))}).key("aL.tgt", {0: (0.20, 0.085, 0.44)})
    c.key("aR.ik", {0.46: flat(0.0), 0.62: flat(1.0), 0.68: flat(1.0), 0.80: flat(0.0), 0.92: flat(0.0), 1.02: flat(1.0)}).key("aL.ik", {0.92: flat(0.0), 1.03: flat(1.0)})
    for s, g in (("L", 1), ("R", -1)):
        c.key(f"a{s}.fist", {0: 0.3, 0.3: 1.0, 1.3: 1.0, 1.9: 0.75, d: 0.7}).key(f"a{s}.pole", {0: (g, -0.1, -0.5)})
    c.add("hipP", lambda t: np.stack([0 * t, 0.006 * np.sin(2 * np.pi * t / 1.0) * ramp(t, 1.3, 1.6), 0 * t], -1))
    c.add("chest", lambda t: np.stack([0 * t, 2.5 * np.sin(2 * np.pi * t / 1.0) * ramp(t, 1.3, 1.6), 0 * t], -1))
    return c


def solve_fit(rig, clip: Clip) -> dict:
    """Solve, carry the pelvis so the gloves meet `opts["fit"]` = (time, goal, blend-in start, blend-out end), then let
    the turf push the body up wherever a thigh, hip, shoulder or elbow would sink into it."""
    base = list(clip.adds.get("hipP", []))
    shift, lift = np.zeros(3), None
    fit = clip.opts.get("fit")
    sol = rig.solve(clip)
    for _ in range(6):
        shoulders = np.mean([sol["P"][:, rig.i[f"upperArm_{s}"]] for s in "LR"], axis=0)
        if fit:
            t0, goal, arm, a, b = fit
            f = int(round(t0 * 60))
            grip = np.mean([sol["W"][f, rig.i[f"hand_{s}"]] @ np.array([g * 0.02, 0.085, 0]) for s, g in (("L", 1), ("R", -1))], axis=0)
            vector = grip + np.array(arm) / np.linalg.norm(arm) * FULL * sum(rig.arm_len)
            shift = shift + np.array(goal) - vector - shoulders[f]
        if clip.opts.get("clear"):
            more = _turf(rig, sol, clip.markers.get("breath"))
            lift = more if lift is None else lift + more
        if not fit and lift is None:
            return sol
        clip.adds["hipP"] = list(base)
        if fit:
            clip.adds["hipP"].append(lambda t, v=shift.copy(): _carry(t, v, a, t0, b))
            if "after" in clip.opts:
                own = {side: sol["P"][:, rig.i[f"upperArm_{side}"]].copy() for side in "LR"} | {"mid": shoulders.copy()}
                for side in "LR":
                    clip.adds[f"a{side}.tgt"] = [lambda t, side=side, own=own, v=vector: _follow(clip, side, t, own, {t0: v, **clip.opts["after"]}, t0, sum(rig.arm_len) + PALM)]
        if lift is not None:
            clip.adds["hipP"].append(lambda t, v=lift.copy(): np.stack([0 * t, np.interp(t, clip.times(), v), 0 * t], -1))
        sol = rig.solve(clip)
    return sol


def _follow(clip: Clip, side: str, t, sol_at: dict, held: dict, t0: float, length: float):
    """Offset that turns the authored glove goal into the thrown arm: until full stretch a vector from his own shoulder
    (`opts["arms"]`), afterwards the one both gloves share, from the point between the shoulders (`held`)."""
    at = {k: np.stack([np.interp(t, clip.times(), v[:, n]) for n in range(3)], -1) for k, v in sol_at.items()}
    goal = curve(clip.keys[f"a{side}.tgt"], t)
    both = (curve(clip.keys["aL.tgt"], t) + curve(clip.keys["aR.tgt"], t)) / 2
    shared = at["mid"] + curve(held, t) - both
    throw = clip.opts["arms"][side]
    f = int(round(t0 * 60))
    half = curve(clip.keys[f"a{side}.tgt"], [t0])[0] - (curve(clip.keys["aL.tgt"], [t0])[0] + curve(clip.keys["aR.tgt"], [t0])[0]) / 2
    full = sol_at["mid"][f] + np.asarray(held[t0], float) + half - sol_at[side][f]
    keys = {k: np.array(d) / np.linalg.norm(d) * share * length for k, (d, share) in throw.items()} | {t0: flat(full)}
    own = at[side] + curve(keys, t) - goal
    w = ramp(t, t0 - 0.04, t0 + 0.05)[:, None]
    return own * (1 - w) + shared * w


# Flesh radius around points of the skeleton: (bone, fraction along the bone, metres).
FLESH = [(f"upperLeg_{s}", u, r) for s in "LR" for u, r in ((0.0, 0.125), (0.25, 0.116), (0.55, 0.096), (0.98, 0.072))] + \
        [(f"lowerLeg_{s}", 0.35, 0.062) for s in "LR"] + [(f"foreArm_{s}", 0.4, 0.058) for s in "LR"] + [(f"upperArm_{s}", u, r) for s in "LR" for u, r in ((0.05, 0.108), (0.3, 0.1), (0.55, 0.09), (0.98, 0.064))]


def _turf(rig, sol, breath: float | None) -> np.ndarray:
    """Smooth upward push (metres per frame) that keeps every flesh sphere above the grass. A clip whose last `breath`
    seconds repeat is filtered as if they already did, so the seam does not move."""
    from scipy.ndimage import maximum_filter1d
    sink = np.zeros(len(sol["P"]))
    for bone, u, r in FLESH:
        k = rig.i[bone]
        kids = [i for i, p in enumerate(rig.parent) if p == k]
        end = sol["P"][:, kids[0]]
        y = sol["P"][:, k, 1] * (1 - u) + end[:, 1] * u
        sink = np.maximum(sink, r - y)
    n = len(sink)
    if breath:
        turn = round(breath * 60)
        sink = np.concatenate([sink, sink[n - turn:n - turn + 12]])
    return gauss(maximum_filter1d(sink, 7)[:, None], 60, 0.018)[:n, 0]


def _carry(t, v, a: float, peak: float, b: float | None):
    """Offset that grows until `peak`; the height part fades again before the landing, the travel stays (or fades by `b`)."""
    up = ramp(t, a, peak)
    keep = up if b is None else up * (1 - ramp(t, peak, b))
    fall = up * (1 - ramp(t, peak, peak + 0.22 if b is None else b))
    return np.stack([v[0] * keep, v[1] * fall, v[2] * keep], -1)


def clips(rig) -> list[Clip]:
    """All keeper clips; names ending in _L get a mirrored _R from the builder."""
    fallen = gk_dive("mid")
    solve_fit(rig, fallen)  # leaves the solved corrections on the clip, so the get-up starts from the exact last pose
    return [gk_idle(), gk_shuffle(), gk_dive("high"), gk_dive("mid"), gk_dive("low"), gk_jump_center(), gk_block_center(), gk_feet(), gk_getup(fallen), gk_celebrate(), gk_frustrated()]
