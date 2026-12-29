"""Reusable footwork: turns a ground path plus a list of footfalls into contacts, swings and body keys."""
from __future__ import annotations

import numpy as np

from anim_core import curve
from anim_rig import Clip


def offset(x: float, z: float, yaw: float, side: float, ahead: float) -> tuple[float, float]:
    """Offset a ground point sideways (+ = left) and ahead in a heading frame."""
    a = np.radians(yaw)
    return x + side * np.cos(a) + ahead * np.sin(a), z - side * np.sin(a) + ahead * np.cos(a)


class Path:
    """Ground path from keys {t: (x, z, heading°)}; heading is authored, never inferred."""

    def __init__(self, keys: dict):
        self.keys = keys

    def __call__(self, t: float) -> tuple[float, float, float]:
        x, z, h = curve(self.keys, [t])[0]
        return float(x), float(z), float(h)

    def hips(self, heights: dict, extra=(), sway: dict | None = None) -> dict:
        """Pelvis keys following the path with the given heights {t: y}."""
        ts = sorted(set(self.keys) | set(heights) | set(extra))
        ys = curve(heights, ts)[:, 0]
        sw = curve(sway, ts)[:, 0] if sway else np.zeros(len(ts))
        out = {}
        for t, y, s in zip(ts, ys, sw):
            x, z, h = self(t)
            a, b = offset(x, z, h, s, 0)
            out[t] = (a, float(y), b)
        return out


def footfall(c: Clip, path: Path, side: str, t0: float, t1: float, ahead: float, width: float = 0.075, **kw) -> tuple[float, float]:
    """Plant a foot `ahead` of the pelvis at landing time; returns the contact point."""
    g = 1 if side == "L" else -1
    x, z, h = path(max(t0, 0))
    px, pz = offset(x, z, h, g * width, ahead)
    c.plant(side, t0, t1, px, pz, h + g * kw.pop("toe_out", 5), **kw)
    return px, pz


def run_swing(c: Clip, path: Path, side: str, ta: float, tb: float, lift: float = 0.1, heel: float = 75, width: float = 0.085) -> None:
    """Running recovery: heel to the glute behind, then the knee drives through."""
    g = 1 if side == "L" else -1
    for u, ahead, y, pitch in ((0.34, -0.44, 0.27 + lift, heel), (0.70, 0.02, 0.23 + lift, heel * 0.38)):
        t = ta + (tb - ta) * u
        x, z, h = path(t)
        a, b = offset(x, z, h, g * width, ahead)
        c.via(side, {t: (a, y, b, pitch, h)})


def walk_swing(c: Clip, path: Path, side: str, ta: float, tb: float, lift: float = 0.0, pitch: float = 24, width: float = 0.09, back: bool = False) -> None:
    """Low recovery for walking forwards or backwards."""
    g = 1 if side == "L" else -1
    t = ta + (tb - ta) * 0.5
    x, z, h = path(t)
    a, b = offset(x, z, h, g * width, 0.02 if back else -0.06)
    c.via(side, {t: (a, 0.155 + lift, b, pitch, h)})
