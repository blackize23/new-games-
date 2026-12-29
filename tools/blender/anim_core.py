"""Animation maths for 11 METERS: rotations, keyed curves and spring overlap.

Everything is vectorised over frames. Angles are degrees in the authoring layer.

Clip space (glTF): Y up, the character faces +Z, its LEFT is +X.
Euler convention `(yaw, pitch, roll)`: yaw + turns to the left, pitch + leans
forward, roll + leans to the character's right.
"""
from __future__ import annotations

import numpy as np

Array = np.ndarray


# ───────────────────────────── rotations ─────────────────────────────
def _stack(rows) -> Array:
    return np.stack([np.stack(np.broadcast_arrays(*r), -1) for r in rows], -2)


def rot_x(deg) -> Array:
    a = np.radians(np.asarray(deg, float))
    c, s, o, z = np.cos(a), np.sin(a), np.ones_like(a), np.zeros_like(a)
    return _stack([[o, z, z], [z, c, -s], [z, s, c]])


def rot_y(deg) -> Array:
    a = np.radians(np.asarray(deg, float))
    c, s, o, z = np.cos(a), np.sin(a), np.ones_like(a), np.zeros_like(a)
    return _stack([[c, z, s], [z, o, z], [-s, z, c]])


def rot_z(deg) -> Array:
    a = np.radians(np.asarray(deg, float))
    c, s, o, z = np.cos(a), np.sin(a), np.ones_like(a), np.zeros_like(a)
    return _stack([[c, -s, z], [s, c, z], [z, z, o]])


def euler(ypr: Array) -> Array:
    """Yaw (Y), then pitch (X), then roll (Z), all intrinsic."""
    return rot_y(ypr[..., 0]) @ rot_x(ypr[..., 1]) @ rot_z(ypr[..., 2])


def euler_dive(ypr: Array) -> Array:
    """Roll in the world first, then twist about the body's long axis, then arch."""
    return rot_z(ypr[..., 2]) @ rot_y(ypr[..., 0]) @ rot_x(ypr[..., 1])


def norm(v: Array) -> Array:
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def dot(a: Array, b: Array) -> Array:
    return np.sum(a * b, axis=-1, keepdims=True)


def mv(m: Array, v: Array) -> Array:
    """Matrix-vector product over frames."""
    return np.einsum("...ij,...j->...i", m, v)


def orth(v: Array, axis: Array) -> Array:
    """Unit part of `v` perpendicular to the unit vector `axis`."""
    return norm(v - dot(v, axis) * axis)


def frame(y: Array, z_hint: Array) -> Array:
    """Bone matrix whose Y column is `y` and whose Z column leans to `z_hint`."""
    y = norm(y)
    z = orth(z_hint, y)
    return np.stack([np.cross(y, z), y, z], -1)


def mat_to_quat(m: Array) -> Array:
    """(…,3,3) → (…,4) xyzw, numerically safe in every quadrant."""
    m = np.asarray(m, float)
    t = np.stack([
        1 + m[..., 0, 0] - m[..., 1, 1] - m[..., 2, 2],
        1 - m[..., 0, 0] + m[..., 1, 1] - m[..., 2, 2],
        1 - m[..., 0, 0] - m[..., 1, 1] + m[..., 2, 2],
        1 + m[..., 0, 0] + m[..., 1, 1] + m[..., 2, 2]], -1)
    i = np.argmax(t, -1)
    a, b, c = m[..., 2, 1] - m[..., 1, 2], m[..., 0, 2] - m[..., 2, 0], m[..., 1, 0] - m[..., 0, 1]
    d, e, f = m[..., 0, 1] + m[..., 1, 0], m[..., 0, 2] + m[..., 2, 0], m[..., 1, 2] + m[..., 2, 1]
    cand = np.stack([
        np.stack([t[..., 0], d, e, a], -1), np.stack([d, t[..., 1], f, b], -1),
        np.stack([e, f, t[..., 2], c], -1), np.stack([a, b, c, t[..., 3]], -1)], -2)
    q = np.take_along_axis(cand, i[..., None, None].repeat(4, -1), -2)[..., 0, :]
    return norm(q)


def quat_to_mat(q: Array) -> Array:
    x, y, z, w = np.moveaxis(norm(np.asarray(q, float)), -1, 0)
    return _stack([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def quat_continuous(q: Array) -> Array:
    """Flip signs so consecutive samples stay on the same hemisphere."""
    q = q.copy()
    flips = np.sum(q[1:] * q[:-1], -1) < 0
    sign = np.where(np.cumsum(flips) % 2 == 1, -1.0, 1.0)
    q[1:] *= sign.reshape((-1,) + (1,) * (q.ndim - 1))
    return q


def slerp(a: Array, b: Array, u) -> Array:
    u = np.asarray(u, float)
    u = u.reshape(u.shape + (1,) * (a.ndim - u.ndim)) if u.ndim < a.ndim else u
    d = np.sum(a * b, -1, keepdims=True)
    b = np.where(d < 0, -b, b)
    d = np.clip(np.abs(d), 0, 1)
    th = np.arccos(d)
    s = np.sin(th)
    near = s < 1e-5
    s = np.where(near, 1, s)
    wa = np.where(near, 1 - u, np.sin((1 - u) * th) / s)
    wb = np.where(near, u, np.sin(u * th) / s)
    return norm(wa * a + wb * b)


def mat_slerp(a: Array, b: Array, u: Array) -> Array:
    return quat_to_mat(slerp(mat_to_quat(a), mat_to_quat(b), u))


def smooth(x) -> Array:
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def ramp(t: Array, a: float, b: float) -> Array:
    """Smooth 0→1 between times a and b."""
    return smooth((np.asarray(t, float) - a) / max(b - a, 1e-6))


def bump(t: Array, a: float, peak0: float, peak1: float, b: float) -> Array:
    """0 → 1 between a..peak0, holds to peak1, back to 0 at b."""
    return ramp(t, a, peak0) * (1 - ramp(t, peak1, b))


# ───────────────────────────── curves ─────────────────────────────
class Key:
    """A key with explicit velocity (units/second), e.g. `Key((0,1,0), v=(0,0,3))`."""

    def __init__(self, value, v=None):
        self.value, self.v = value, v


def flat(value) -> Key:
    """Key with zero velocity: a hold, a settle, the top of a pose."""
    return Key(value, 0.0)


def curve(keys: dict, times: Array, loop: float | None = None) -> Array:
    """Sample a dict {time: value | Key} with auto-clamped cubic Hermite tangents.

    Interior tangents are finite differences weighted by segment length; at local
    extrema they flatten so poses never overshoot unless a spring asks for it.
    """
    ts = np.array(sorted(keys), float)
    vals, vel = [], []
    for t in sorted(keys):
        k = keys[t]
        value, v = (k.value, k.v) if isinstance(k, Key) else (k, None)
        value = np.atleast_1d(np.asarray(value, float))
        vals.append(value)
        vel.append(None if v is None else np.broadcast_to(np.asarray(v, float), value.shape))
    x = np.array(vals)
    times = np.asarray(times, float)
    if len(ts) == 1:
        return np.repeat(x, len(times), 0)
    if loop:
        times = np.mod(times, loop)
        ts = np.concatenate([ts - loop, ts, ts + loop])
        x = np.concatenate([x, x, x])
        vel = vel * 3
    n = len(ts)
    h = np.diff(ts)[:, None]
    s = np.diff(x, axis=0) / h
    m = np.zeros_like(x)
    if n > 2:
        a, b, ha, hb = s[:-1], s[1:], h[:-1], h[1:]
        mid = (a * hb + b * ha) / (ha + hb)
        same = a * b > 0
        lim = 3 * np.minimum(np.abs(a), np.abs(b))
        m[1:-1] = np.where(same, np.clip(mid, -lim, lim), 0)
    for i, v in enumerate(vel):
        if v is not None:
            m[i] = v
    i = np.clip(np.searchsorted(ts, times, "right") - 1, 0, n - 2)
    u = np.clip((times - ts[i]) / (ts[i + 1] - ts[i]), 0, 1)[:, None]
    hh = (ts[i + 1] - ts[i])[:, None]
    u2, u3 = u * u, u * u * u
    return ((2 * u3 - 3 * u2 + 1) * x[i] + (u3 - 2 * u2 + u) * hh * m[i]
            + (-2 * u3 + 3 * u2) * x[i + 1] + (u3 - u2) * hh * m[i + 1])


def spring(x: Array, fps: float, freq: float, damp: float, loop: bool = False) -> Array:
    """Second-order follow of a sampled channel: natural lag, overlap and overshoot."""
    if freq <= 0:
        return x
    w = 2 * np.pi * freq
    sub = 6
    dt = 1 / (fps * sub)
    src = np.concatenate([x[:-1]] * 3 + [x]) if loop else x
    y, v = src[0].copy(), np.zeros_like(src[0])
    out = np.empty_like(src)
    out[0] = y
    for i in range(1, len(src)):
        a, b = src[i - 1], src[i]
        for k in range(sub):
            tgt = a + (b - a) * ((k + 1) / sub)
            v = v + dt * (w * w * (tgt - y) - 2 * damp * w * v)
            y = y + dt * v
        out[i] = y
    return out[-len(x):] if loop else out


def gauss(x: Array, fps: float, sigma: float, loop: bool = False) -> Array:
    """Zero-phase gaussian smoothing with sigma in seconds."""
    r = max(1, int(np.ceil(3 * sigma * fps)))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / (sigma * fps)) ** 2)
    k /= k.sum()
    if loop:
        body = x[:-1]
        idx = np.arange(-r, len(body) + r) % len(body)
        pad = body[idx]
        y = np.stack([np.convolve(pad[:, c], k, "valid") for c in range(x.shape[1])], -1)
        return np.concatenate([y, y[:1]])
    pad = np.concatenate([np.repeat(x[:1], r, 0), x, np.repeat(x[-1:], r, 0)])
    return np.stack([np.convolve(pad[:, c], k, "valid") for c in range(x.shape[1])], -1)
