"""Goalkeeper with the ball in his gloves: rises with it, shows it to the stand, wins the match with it.

The arms are not keyed directly. The ball is keyed in the space of the chest and both palms are laid on it, so trunk and
ball move as one body and no glove ever leaves the leather. `Clip.opts["free"]` = (from, until) is when only the right
hand carries it; the left arm then follows its own FK keys.
"""
from __future__ import annotations

import numpy as np

from anim_core import curve, flat, mv, norm, orth, ramp
from anim_keeper import FOOT_X, FOOT_Z, HIP, STANCE, TOE_OUT, gk_getup, solve_fit
from anim_rig import Clip, SGN, alive

BALL_R = 0.13
PALM_DEPTH = 0.016  # padding of the glove beyond the palm centre that the arm IK aims with (itself 0.02 off the bone line)
HUG = (0.0, 0.11, 0.30)  # ball against the shirt, below the chin
FORTH, UP = (0, 0.12, 1), (0, 1, 0.10)


def _grip(sep, reach, side: str):
    """Finger and palm directions of one glove on the flank of the ball: a little behind its equator, fingers opening."""
    g = SGN[side]
    finger = norm(reach + g * 0.22 * sep)
    return finger, norm(orth(-g * sep + 0.38 * reach, finger))


def carry(rig, c: Clip) -> Clip:
    """Lay the gloves on the ball: solves the trunk, then keys the palms every other frame."""
    ball, reach, pole = (c.opts[k] for k in ("ball", "ballReach", "ballPole"))
    sep = c.opts.get("ballSep", {0: (1, 0, 0)})
    tuck = c.opts.get("tuck")
    for _ in range(2):  # the turf may push the body up once the elbows are placed
        sol = solve_fit(rig, c)
        t = sol["info"]["t"]
        frames = sorted({*range(0, len(t), 2), len(t) - 1})
        D, P = sol["D"]["chest"][frames], sol["P"][frames, rig.i["chest"]]
        at = t[frames]
        centre, fwd = curve(ball, at), norm(curve(reach, at))
        w = curve(tuck["w"], at) if tuck else np.zeros((len(at), 1))
        for s in "LR":
            finger, palm = _grip(norm(curve(sep, at)), fwd, s)
            if s == "R" and tuck:
                finger = norm(finger * (1 - w) + norm(np.array([tuck["finger"]], float)) * w)
                palm = norm(orth(palm * (1 - w) + norm(np.array([tuck["palm"]], float)) * w, finger))
            goal = centre - palm * (BALL_R + PALM_DEPTH)
            out = curve(pole, at) * [SGN[s], 1, 1]
            for name, v in (("tgt", P + mv(D, goal)), ("fing", mv(D, finger)), ("palm", mv(D, palm)), ("pole", mv(D, norm(out)))):
                c.keys[f"a{s}.{name}"] = {float(k): v[i] for i, k in enumerate(at)}
        for s in "LR":
            c.keys.setdefault(f"a{s}.ik", {0: flat(1.0)})
            c.keys.setdefault(f"a{s}.oriW", {0: flat(1.0)})
    return c


def ball_centre(rig, W, P, side: str):
    """Where the ball sits according to one glove."""
    k = rig.i[f"hand_{side}"]
    return P[:, k] + mv(W[:, k], np.array([SGN[side] * (0.02 + BALL_R + PALM_DEPTH), 0.085, 0.0]))


def rise(dive: Clip) -> Clip:
    """From the last pose of a side dive: curls round the ball, knees under the body, one boot, up, ball never let go."""
    c = gk_getup(dive)
    c.name = "gk_rise_L"
    d = c.dur
    for s in "LR":
        for ch in ("tgt", "fing", "palm", "pole", "ik", "oriW", "tgtc", "fingc", "palmc"):
            c.keys.pop(f"a{s}.{ch}", None)
        c.key(f"a{s}.fist", {0: 0.22, 0.2: 0.24, 0.5: 0.24, 0.8: 0.22, d: 0.22}).key(f"a{s}.shrug", {0: 6, 0.2: 8, 0.45: 10, 0.7: 4, d: 2})
    # no hands on the turf: the trunk has to throw itself over the knees
    c.key("spine", {0.14: (6, 20, 12), 0.30: (6, 24, 8), 0.5: (2, 20, 2), 0.75: (0, 8, 0), d: flat((0, 8, 0))})
    c.key("chest", {0.14: (2, 14, 14), 0.30: (6, 18, 8), 0.5: (2, 10, 0), 0.75: (0, -2, 0), d: flat((0, 2, 0))})
    c.key("head", {0.16: (0, 0, 14), 0.45: (0, -18, 0), 0.8: (0, -16, 0), d: flat((0, -20, 0))})
    c.markers = {}
    c.opts["glove"] = 0.042
    c.opts.update(ball={0: (-0.185, 0.08, 0.33), 0.14: (-0.11, 0.07, 0.32), 0.34: (-0.02, 0.08, 0.30), 0.6: (0, 0.10, 0.30), d: flat(HUG)}, ballReach={0: FORTH},
                  ballSep={0: (0.75, -0.1, 0.65), 0.14: (0.78, -0.1, 0.60), 0.40: (1, 0, 0.1), 0.6: flat((1, 0, 0))}, ballPole={0: (1, -0.6, -0.4)})
    return c


def show() -> Clip:
    """Rises tall and thrusts the ball at the lens with both gloves, tucks it under the right arm, leaps with the left fist in
    the sky and tears it down, then the palm asks the stand for more. Only the first second and a half is always seen."""
    d = 3.6
    c = Clip("gk_show", d, opts={"free": (0.72, d)})
    c.pose(0, hipP=HIP, **{k: v for k, v in STANCE.items() if k[:2] not in ("aL", "aR")})
    c.plant("R", -1, 0.90, -FOOT_X, FOOT_Z, -TOE_OUT, off=60, off_time=0.14).via("R", {1.03: (-0.27, 0.50, 0.02, 44, -14), 1.15: (-0.28, 0.48, 0.06, 32, -14)}).plant("R", 1.31, 99, -FOOT_X, FOOT_Z, -TOE_OUT, land=22, land_time=0.08)
    c.plant("L", -1, 0.17, FOOT_X, FOOT_Z, TOE_OUT, off=52, off_time=0.12).via("L", {0.28: (0.34, 0.28, 0.06, 34, 20)})
    c.plant("L", 0.40, 0.87, 0.36, 0.23, 24, land=-14, land_time=0.07, off=60, off_time=0.14).via("L", {1.01: (0.30, 0.42, -0.08, 62, 18), 1.14: (0.31, 0.46, 0.0, 50, 20)}).plant("L", 1.28, 99, 0.35, 0.21, 24, land=22, land_time=0.08)
    c.key("hipP", {0.13: (0.01, 0.68, -0.05), 0.33: (0.0, 0.885, 0.02), 0.46: (0.01, 0.900, 0.07), 0.60: (0.02, 0.880, 0.075), 0.755: (0.03, 0.680, 0.06), 0.90: (0.03, 0.930, 0.08), 1.01: (0.03, 1.115, 0.09), 1.09: (0.03, 1.155, 0.09), 1.17: (0.03, 1.115, 0.09), 1.30: (0.03, 0.880, 0.08), 1.43: (0.04, 0.670, 0.06), 1.66: (0.02, 0.868, 0.06),
                   2.0: (-0.045, 0.880, 0.05), 2.4: (0.045, 0.868, 0.06), 2.8: (-0.045, 0.880, 0.05), 3.2: (0.03, 0.865, 0.055), d: flat((0.01, 0.875, 0.05))})
    c.key("hipR", {0.13: (0, 30, 0), 0.34: (0, -3, 0), 0.50: (0, -5, 0), 0.62: (0, 2, 0), 0.76: (-10, 26, -2), 0.92: (0, 2, 0), 1.10: (16, -8, 3), 1.30: (4, 4, 0), 1.43: (-10, 24, -2), 1.68: (0, 0, 0), 2.0: (12, -2, 4), 2.4: (-4, 3, -3), 2.8: (10, -1, 4), 3.2: (0, 3, -2), d: flat((4, 1, 0))})
    c.key("spine", {0.14: (0, 16, 0), 0.36: (0, -7, 0), 0.54: (0, -9, 0), 0.76: (-6, 15, -2), 0.96: (-3, -6, 0), 1.20: (9, -7, 3), 1.44: (-8, 14, -2), 1.70: (0, -5, 0), 2.02: (6, -5, 3), 2.42: (-2, 1, -2), 2.82: (6, -5, 3), 3.22: (0, 0, -1), d: flat((2, -3, 0))})
    c.key("chest", {0.14: (0, 12, 0), 0.37: (0, -9, 0), 0.55: (0, -12, 0), 0.77: (-8, 11, -3), 0.98: (-4, -12, 0), 1.22: (12, -13, 4), 1.45: (-10, 10, -3), 1.72: (0, -10, 0), 2.04: (8, -9, 4), 2.44: (-3, 0, -2), 2.84: (8, -9, 4), 3.24: (0, -2, -1), d: flat((2, -6, 0))})
    c.key("neck", {0.4: (0, 4, 0), 0.58: (0, 4, 0), 0.76: (0, 2, 0), 1.0: (0, -8, 0), 1.7: (0, -6, 0), d: (0, -2, 0)})
    c.key("head", {0.16: (0, -14, 0), 0.36: (0, 2, -3), 0.48: (0, 0, 4), 0.60: (0, 2, -3), 0.76: (0, -8, 0), 1.0: (0, -12, 0), 1.45: (0, -6, 0), 2.0: (0, -4, 5), 2.4: (0, 2, -4), 2.8: (0, -4, 5), d: flat((0, -2, 0))})
    c.key("look", {0: (0, 0.9, 6), 0.6: (0.4, 1.1, 6), 1.2: (0.8, 1.3, 6), 1.7: (1.6, 1.6, 6), 2.1: (2.4, 1.8, 6), 2.45: (0.2, 1.2, 6), 2.85: (-1.6, 1.6, 6), 3.3: (0.6, 1.2, 6), d: (0.6, 1.2, 6)}).key("lookW", {0: 0.0, 0.1: flat(0.0), 0.45: flat(0.8)})
    c.key("aL.dir", {0.14: (0.45, -0.75, 0.55), 0.70: (0.62, -0.62, 0.45), 0.90: (0.88, 0.0, 0.10), 1.05: (0.42, 1.0, 0.12), 1.22: (0.50, 0.95, 0.10), 1.44: (0.86, -0.50, -0.05), 1.56: (0.88, -0.30, 0.05),
                     1.84: (0.80, 0.52, 0.34), 2.04: (0.74, 0.20, 0.52), 2.24: (0.80, 0.62, 0.30), 2.46: (0.74, 0.16, 0.52), 2.70: (0.80, 0.60, 0.28), 2.96: (0.70, -0.60, 0.32), 3.2: (0.66, -0.74, 0.20), d: flat((0.66, -0.74, 0.20))})
    c.key("aL.bend", {0.14: (-0.4, 0.5, 1), 0.70: (0, 0.8, 0.6), 0.90: (0.1, 1, 0.3), 1.18: (0, 1, 0.2), 1.45: (0.2, 0.95, 0.35), 1.9: (0.05, 1, 0.1), 2.7: (0.05, 1, 0.1), 3.1: (-0.4, 0.5, 1), d: (-0.4, 0.5, 1)})
    c.key("aL.flex", {0.14: 80, 0.70: 88, 0.90: 84, 1.05: 18, 1.22: 24, 1.44: 108, 1.6: 82, 1.84: 26, 2.04: 62, 2.24: 20, 2.46: 64, 2.70: 22, 2.96: 70, 3.2: 84, d: flat(80)})
    c.key("aL.fist", {0.12: 0.2, 0.70: 0.2, 0.88: 1.0, 1.55: 1.0, 1.80: -0.05, 2.75: 0.0, 3.1: 0.9, d: 0.9}).key("aL.hand", {0.2: (0, 0, 10), 0.7: (0, 0, 10), 0.95: (12, 0, 45), 1.5: (12, 0, 45), 1.84: (-24, 0, -40), 2.7: (-24, 0, -40), 3.1: (8, 0, 30)})
    c.key("aL.ik", {0: flat(1.0), 0.69: flat(1.0), 0.86: flat(0.0)}).key("aL.oriW", {0: flat(1.0), 0.69: flat(1.0), 0.84: flat(0.0)})
    c.key("aR.fist", {0: 0.22, 0.9: 0.16}).key("aL.shrug", {0.16: 0, 0.40: 8, 0.6: 8, 0.8: 0, 1.84: 8, 2.8: 6, 3.1: 0}).key("aR.shrug", {0.16: 0, 0.40: 8, 0.6: 8, 0.8: 0, 1.0: 6, d: 4})
    c.opts.update(ball={0: HUG, 0.15: (0, 0.05, 0.29), 0.33: (0, -0.07, 0.49), 0.43: (0, -0.11, 0.52), 0.58: (0, -0.09, 0.50), 0.74: (-0.14, 0.03, 0.31), 0.90: (-0.305, -0.03, 0.11), 1.2: (-0.31, -0.02, 0.11), 1.44: (-0.31, -0.06, 0.10), d: flat((-0.31, -0.03, 0.105))},
                  ballReach={0: FORTH}, ballPole={0: (1, -0.6, -0.4), 0.62: (1, -0.5, -0.4), 0.90: (1, -0.25, -0.9), d: (1, -0.25, -0.9)},
                  tuck={"w": {0: 0.0, 0.64: flat(0.0), 0.88: flat(1.0)}, "palm": (0.70, 0.70, 0.12), "finger": (0.05, 0.05, 1)})
    return alive(c, 2.9, 0.85, 1.3)


def win() -> Clip:
    """The save that wins it: springs up with the ball over his head, roars, falls on his knees, lifts it again and hugs it."""
    d = 5.8
    c = Clip("gk_win", d)
    c.pose(0, hipP=HIP, **{k: v for k, v in STANCE.items() if k[:2] not in ("aL", "aR")})
    c.plant("L", -1, 0.44, FOOT_X, FOOT_Z, TOE_OUT, off=64, off_time=0.13).plant("R", -1, 0.42, -FOOT_X, FOOT_Z, -TOE_OUT, off=64, off_time=0.13)
    c.via("L", {0.60: (0.31, 0.40, -0.16, 60, 18)}).via("R", {0.59: (-0.29, 0.36, -0.20, 62, -18)})
    c.plant("L", 0.80, 1.96, 0.36, 0.12, 22, land=26, land_time=0.08, off=50, off_time=0.12).plant("R", 0.77, 1.93, -0.35, 0.06, -24, land=28, land_time=0.08, off=50, off_time=0.12)
    for s, g in (("L", 1), ("R", -1)):
        late = 0.03 if s == "L" else 0.0
        kneel = {2.04 + late: (g * 0.27, 0.285, -0.19, 88, g * 4), 2.11 + late: (g * 0.24, 0.205, -0.27, 124, 0), 2.18 + late: (g * 0.22, 0.100, -0.31, 152, g * -4)}
        c.via(s, {**kneel, **{t: (g * 0.22, 0.075, -0.315, 158, g * -6) for t in (2.30, 3.0, 4.0, 5.0, d)}})
        c.key(f"l{s}.knee", {0: (g * 0.25, 0, 1), 2.0: (g * 0.30, 0, 1)})
        c.key(f"a{s}.fist", {0: 0.22, 0.5: 0.12, 4.2: 0.12, 4.8: 0.24, d: 0.24}).key(f"a{s}.shrug", {0: 2, 0.24: 0, 0.62: 16, 1.8: 14, 2.16: 4, 2.7: 2, 2.96: 16, 4.0: 14, 4.6: 6, d: 6})
    c.key("hipP", {0.24: (0, 0.585, -0.07), 0.43: (0, 0.90, -0.01), 0.61: (0, 1.095, 0.02), 0.79: (0, 0.87, 0.04), 0.93: (0.0, 0.72, 0.03), 1.14: (0.02, 0.885, 0.03), 1.32: (0.045, 0.830, 0.03), 1.50: (0, 0.895, 0.03), 1.68: (-0.045, 0.830, 0.03), 1.86: (0, 0.82, 0.02),
                   2.02: (0, 0.62, 0.01), 2.17: (0, 0.460, 0.0), 2.26: (0, 0.438, 0.0), 2.46: (0, 0.475, 0.0), 2.70: (0, 0.430, -0.03), 2.94: (0, 0.515, 0.02), 3.20: (0.045, 0.490, 0.01), 3.50: (-0.01, 0.512, 0.02), 3.80: (-0.045, 0.490, 0.01), 4.10: (0, 0.510, 0.01),
                   4.55: (0, 0.44, -0.04), 4.95: (0.01, 0.475, -0.02), 5.35: (-0.02, 0.455, -0.03), d: flat((0.01, 0.47, -0.02))})
    c.key("hipR", {0.23: (0, 38, 0), 0.47: (0, 4, 0), 0.64: (0, -12, 0), 0.80: (0, 2, 0), 0.94: (0, 16, 0), 1.16: (0, -6, 0), 1.32: (8, 0, 4), 1.50: (0, -5, 0), 1.68: (-8, 0, -4), 1.88: (0, 6, 0), 2.04: (0, 4, 0), 2.24: (0, 20, 0), 2.46: (0, 8, 0), 2.72: (0, 24, 0), 2.96: (0, -10, 0),
                   3.20: (12, -5, 4), 3.50: (0, -9, 0), 3.80: (-12, -5, -4), 4.10: (0, -6, 0), 4.55: (0, 16, 0), 4.95: (-6, 2, -2), 5.35: (6, 6, 2), d: flat((0, 3, 0))})
    c.key("spine", {0.23: (0, 18, 0), 0.49: (0, -4, 0), 0.64: (0, -10, 0), 0.95: (0, 6, 0), 1.18: (0, -8, 0), 1.33: (5, -4, 2), 1.51: (0, -8, 0), 1.69: (-5, -4, -2), 1.90: (0, 2, 0), 2.25: (0, 18, 0), 2.48: (0, 6, 0), 2.74: (0, 20, 0), 2.98: (0, -9, 0),
                    3.22: (6, -6, 3), 3.52: (0, -9, 0), 3.82: (-6, -6, -3), 4.12: (0, -6, 0), 4.58: (0, 14, 0), 4.98: (-3, -2, 0), 5.38: (3, 2, 0), d: flat((0, 0, 0))})
    c.key("chest", {0.24: (0, 14, 0), 0.47: (0, -8, 0), 0.66: (0, -12, 0), 0.96: (0, 2, 0), 1.20: (0, -11, 0), 1.34: (6, -6, 3), 1.52: (0, -11, 0), 1.70: (-6, -6, -3), 1.92: (0, 0, 0), 2.26: (0, 16, 0), 2.50: (0, 2, 0), 2.76: (0, 16, 0), 3.0: (0, -12, 0),
                    3.24: (8, -8, 4), 3.54: (0, -12, 0), 3.84: (-8, -8, -4), 4.14: (0, -8, 0), 4.60: (0, 12, 0), 5.0: (-5, -7, -2), 5.40: (5, -2, 2), d: flat((0, -5, 0))})
    c.key("neck", {0.24: (0, 4, 0), 0.62: (0, 6, 0), 1.2: (0, 4, 0), 2.26: (0, 6, 0), 2.9: (0, 4, 0), 4.1: (0, 2, 0), 4.62: (0, 8, 0), 5.0: (0, 0, 0), d: flat((0, 0, 0))})
    c.key("head", {0.24: (0, -20, 0), 0.62: (0, 4, 0), 1.2: (0, 2, 0), 2.26: (0, 4, 0), 2.5: (0, -10, 0), 2.98: (0, 2, 0), 3.24: (0, 2, 5), 3.84: (0, 2, -5), 4.2: (0, 0, 0), 4.62: (0, 10, 0), 5.0: (0, -4, -4), 5.4: (0, -2, 4), d: flat((0, -4, 0))})
    c.key("look", {0: (0, 1.0, 6), 0.6: (0, 1.3, 6), 1.32: (1.4, 1.3, 6), 1.68: (-1.4, 1.3, 6), 2.2: (0, 0.9, 6), 2.9: (0, 1.2, 6), 3.24: (1.8, 1.3, 6), 3.84: (-1.8, 1.3, 6), 4.2: (0, 1.1, 6), 5.0: (-1.2, 1.3, 6), 5.4: (1.2, 1.3, 6), d: (0, 1.2, 6)}).key("lookW", {0: 0.0, 0.2: flat(0.0), 0.52: flat(0.85), 4.25: flat(0.85), 4.55: flat(0.2), 4.95: flat(0.85)})
    high = lambda x=0.0: (x, 0.850, 0.095)
    c.opts.update(ball={0: HUG, 0.23: (0, 0.02, 0.33), 0.42: (0, 0.20, 0.43), 0.59: (0, 0.52, 0.42), 0.80: flat(high()), 0.97: (0, 0.79, 0.165), 1.18: high(), 1.34: (0.03, 0.820, 0.115), 1.52: high(), 1.70: (-0.03, 0.820, 0.115), 1.84: (0, 0.78, 0.19),
                        1.99: (0, 0.44, 0.42), 2.20: (0, 0.12, 0.32), 2.48: HUG, 2.72: (0, 0.0, 0.32), 2.86: (0, 0.24, 0.43), 2.99: (0, 0.55, 0.41), 3.17: flat(high()), 3.24: (0.03, 0.820, 0.115), 3.54: high(), 3.84: (-0.03, 0.820, 0.115), 4.08: (0, 0.79, 0.22),
                        4.28: (0, 0.44, 0.42), 4.60: (0, 0.14, 0.33), 5.0: (0, 0.12, 0.30), 5.3: (0.02, 0.135, 0.30), d: flat((-0.01, 0.12, 0.30))},
                  ballReach={0: FORTH, 0.26: FORTH, 0.46: (0, 0.75, 0.75), 0.68: UP, 1.80: UP, 1.99: (0, 0.7, 0.75), 2.18: FORTH, 2.74: FORTH, 2.88: (0, 0.75, 0.75), 3.04: UP, 4.06: UP, 4.28: (0, 0.7, 0.75), 4.62: FORTH, d: FORTH},
                  ballPole={0: (1, -0.6, -0.4), 0.30: (1, -0.6, -0.3), 0.62: (1, 0.1, 0.45), 1.80: (1, 0.1, 0.45), 2.18: (1, -0.6, -0.3), 2.74: (1, -0.6, -0.3), 3.04: (1, 0.1, 0.45), 4.06: (1, 0.1, 0.45), 4.62: (1, -0.6, -0.3), d: (1, -0.6, -0.3)})
    c.add("hipP", lambda t: np.stack([0 * t, 0.008 * np.sin(2 * np.pi * t / 0.7) * ramp(t, 4.7, 5.0), 0 * t], -1))
    return alive(c, 4.7, 0.6, 1.5, standing=False)


def sections(rig, dive: Clip) -> dict[str, list[tuple[str, Clip]]]:
    """Extra timelines that travel inside an existing clip, right after its own: {clip: [(marker, timeline)]}."""
    return {"gk_getup_L": [("rise", carry(rig, rise(dive)))], "gk_celebrate": [("show", carry(rig, show())), ("win", carry(rig, win()))]}
