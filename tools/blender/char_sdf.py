"""Implicit sculpting toolkit for the 11 METERS footballer (agent 02).

Everything is sculpted in *body space*, centimetres: x = character's left,
f = forward, z = up (array columns 0, 1, 2). glTF space is (x, z, f) / 100.
A sculpt is a function P(N, 3) -> signed distance (negative inside).
"""
from __future__ import annotations

import numpy as np

EPS = 1e-6


# ───────────────────────────── blending ─────────────────────────────
def smin(a, b, k):
    """Smooth union with blend radius k (cm)."""
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * h * k * (1 / 6.0)


def smax(a, b, k):
    """Smooth intersection."""
    return -smin(-a, -b, k)


def ssub(a, b, k):
    """Smooth subtraction of b from a."""
    return smax(a, -b, k)


def sstep(e0, e1, x):
    """Smoothstep that also accepts reversed edges."""
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


# ───────────────────────────── primitives ─────────────────────────────
def rot(rx=0.0, rf=0.0, rz=0.0):
    """Rotation matrix from degrees about x, f and z (applied z, then f, then x)."""
    a, b, c = np.radians([rx, rf, rz])
    X = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    F = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    Z = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    return X @ F @ Z


def local(P, c, R=None):
    q = P - np.asarray(c, P.dtype)
    return q if R is None else q @ np.asarray(R, P.dtype)


def ell(P, c, r, R=None):
    """Ellipsoid with a good distance estimate."""
    q = local(P, c, R)
    r = np.asarray(r, P.dtype)
    k0 = np.linalg.norm(q / r, axis=1)
    k1 = np.linalg.norm(q / (r * r), axis=1)
    return k0 * (k0 - 1.0) / np.maximum(k1, EPS)


def superell(P, c, r, n=3.0, R=None):
    """Super-ellipsoid: n > 2 gives flat planes with rounded edges."""
    q = np.abs(local(P, c, R)) / np.asarray(r, P.dtype) + 1e-9
    s = np.sum(q ** n, axis=1) ** (1.0 / n)
    rr = np.linalg.norm(local(P, c, R), axis=1)
    return (s - 1.0) * np.maximum(rr / np.maximum(s, EPS), min(r) * 0.5)


def rbox(P, c, half, rad, R=None):
    """Rounded box; `half` are outer half extents."""
    q = np.abs(local(P, c, R)) - (np.asarray(half, P.dtype) - rad)
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(axis=1), 0) - rad


def seg(P, a, b, ra, rb):
    """Cone-capsule between a and b."""
    a = np.asarray(a, P.dtype)
    b = np.asarray(b, P.dtype)
    d = b - a
    q = P - a
    t = np.clip(q @ d / max(float(d @ d), EPS), 0, 1)
    return np.linalg.norm(q - t[:, None] * d, axis=1) - (ra + (rb - ra) * t)


def chain(P, pts, radii, k=0.0):
    """Union of cone-capsules through the points."""
    out = None
    for i in range(len(pts) - 1):
        d = seg(P, pts[i], pts[i + 1], radii[i], radii[i + 1])
        out = d if out is None else smin(out, d, k)
    return out


def plane(P, c, n):
    """Half space: negative on the side opposite to the normal n."""
    n = np.asarray(n, float)
    n = n / np.linalg.norm(n)
    return (P - np.asarray(c, P.dtype)) @ n.astype(P.dtype)


def curve(pts, n):
    """Catmull-Rom resample of control points (any dimension)."""
    p = np.asarray(pts, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    m = len(p) - 3
    out = []
    for u in np.linspace(0, m, n):
        i = min(int(u), m - 1)
        t = u - i
        a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
        out.append(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    return np.array(out)


def dist_polyline(P, pts):
    """Distance to a polyline and arc parameter 0..1 of the closest point."""
    pts = np.asarray(pts, float)
    L = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    acc = np.concatenate([[0], np.cumsum(L)]) / max(L.sum(), EPS)
    best = np.full(len(P), 1e9, P.dtype)
    par = np.zeros(len(P), P.dtype)
    for i in range(len(pts) - 1):
        a = pts[i].astype(P.dtype)
        d = (pts[i + 1] - pts[i]).astype(P.dtype)
        q = P - a
        t = np.clip(q @ d / max(float(d @ d), EPS), 0, 1)
        dd = np.linalg.norm(q - t[:, None] * d, axis=1)
        m = dd < best
        best[m] = dd[m]
        par[m] = acc[i] + (acc[i + 1] - acc[i]) * t[m]
    return best, par


def tube(P, pts, radii, n=14):
    """Smooth swept tube through control points with interpolated radius."""
    pts = np.asarray(pts, float)
    c = curve(np.concatenate([pts, np.asarray(radii, float)[:, None]], 1), n)
    d, t = dist_polyline(P, c[:, :3])
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c[:, :3], axis=0), axis=1))])
    return d - np.interp(t, L / L[-1], c[:, 3]).astype(P.dtype)


def stroke(P, pts, width, amp, taper=0.35, n=14, sharp=1.0):
    """Sculpting brush stroke: returns a displacement to subtract from a field.

    Positive amp raises a ridge along the curve, negative carves a valley.
    `taper` fades both ends; `sharp` < 1 makes a crisper crest.
    """
    c = curve(pts, n) if len(pts) > 2 else np.asarray(pts, float)
    lo, hi = c.min(0) - width * 3, c.max(0) + width * 3
    m = np.all((P > lo) & (P < hi), axis=1)
    out = np.zeros(len(P), P.dtype)
    if not m.any():
        return out
    d, t = dist_polyline(P[m], c)
    e = 1.0
    if taper > 0:
        e = sstep(0, taper, t) * sstep(1, 1 - taper, t)
    out[m] = amp * e * np.exp(-((d / width) ** (2 * sharp)))
    return out


# ───────────────────────────── lofts ─────────────────────────────
def _hermite(xs, ys, x):
    """Monotone-ish cubic interpolation of a control column."""
    xs = np.asarray(xs, float)
    ys = np.asarray(ys, float)
    x = np.clip(x, xs[0], xs[-1])
    h = np.diff(xs)
    s = np.diff(ys) / h
    m = np.empty(len(xs))
    m[1:-1] = np.where(s[:-1] * s[1:] > 0, 2 * s[:-1] * s[1:] / np.where(np.abs(s[:-1] + s[1:]) < 1e-9, 1e-9, s[:-1] + s[1:]), 0)
    m[0], m[-1] = s[0], s[-1]
    i = np.clip(np.searchsorted(xs, x, side='right') - 1, 0, len(xs) - 2)
    t = (x - xs[i]) / h[i]
    t2, t3 = t * t, t * t * t
    return ((2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i]
            + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1])


class Loft:
    """Tube with independent out / in / front / back profiles along an axis.

    rows: (t, out, in, front, back[, exponent]). `out` is the +u side.
    The axis goes from a to b; t is measured in cm from a.
    """

    def __init__(self, a, b, rows, front=(0, 1, 0), cap=1.0, bend=None):
        self.a = np.asarray(a, float)
        d = np.asarray(b, float) - self.a
        self.w = d / np.linalg.norm(d)
        f = np.asarray(front, float)
        f = f - self.w * (f @ self.w)
        self.v = f / np.linalg.norm(f)
        self.u = np.cross(self.v, self.w)
        if self.u[0] < 0:
            self.u = -self.u
        self.rows = np.array([tuple(r) + ((2.0,) if len(r) == 5 else ()) for r in rows], float)
        self.cap = cap
        self.bend = bend

    def coords(self, P):
        q = P - self.a.astype(P.dtype)
        t = q @ self.w.astype(P.dtype)
        u = q @ self.u.astype(P.dtype)
        v = q @ self.v.astype(P.dtype)
        if self.bend is not None:
            tb = self.bend
            u = u - _hermite(tb[0], tb[1], t)
            v = v - _hermite(tb[0], tb[2], t)
        return t, u, v

    def __call__(self, P):
        t, u, v = self.coords(P)
        T = self.rows[:, 0]
        ro, ri, rf, rb, n = (_hermite(T, self.rows[:, i], t) for i in range(1, 6))
        a = np.where(u > 0, ro, ri)
        b = np.where(v > 0, rf, rb)
        s = ((np.abs(u) / a + 1e-6) ** n + (np.abs(v) / b + 1e-6) ** n) ** (1 / n)
        rad = np.sqrt(u * u + v * v)
        side = (s - 1) * np.maximum(rad / np.maximum(s, 1e-3), np.minimum(a, b) * 0.6)
        ends = np.maximum(T[0] - t, t - T[-1])
        return smax(side, ends, self.cap)


# ───────────────────────────── polygoniser ─────────────────────────────
def _sample(f, P, chunk=400_000):
    if len(P) <= chunk:
        return f(P).astype(np.float32)
    return np.concatenate([f(P[i:i + chunk]) for i in range(0, len(P), chunk)]).astype(np.float32)


def gradient(f, P, e=0.05):
    """Unit gradient by central differences."""
    P = P.astype(np.float64)
    g = np.empty_like(P)
    for i in range(3):
        d = np.zeros(3)
        d[i] = e
        g[:, i] = _sample(f, P + d) - _sample(f, P - d)
    n = np.linalg.norm(g, axis=1, keepdims=True)
    return g / np.maximum(n, 1e-9), n[:, 0] / (2 * e)


def project(f, P, steps=3, e=0.05, limit=0.4):
    """Newton projection of points onto the zero level set."""
    P = P.astype(np.float64).copy()
    for _ in range(steps):
        d = _sample(f, P)
        g, m = gradient(f, P, e)
        s = np.clip(d / np.maximum(m, 0.35), -limit, limit)
        P -= g * s[:, None]
    return P


def surface_nets(f, lo, hi, h, block=8, slack=2.4):
    """Sparse naive surface nets. Returns (V, Q) with quads oriented outwards (+gradient)."""
    lo = np.asarray(lo, float)
    n = np.ceil((np.asarray(hi, float) - lo) / h / block).astype(int) * block
    nb = n // block
    bi = np.stack(np.meshgrid(*[np.arange(k) for k in nb], indexing='ij'), -1).reshape(-1, 3)
    centres = lo + (bi + 0.5) * block * h
    d = _sample(f, centres)
    act = bi[np.abs(d) < block * h * 0.87 * slack]
    grid = np.full(n + 1, np.nan, np.float32)
    o = np.stack(np.meshgrid(*[np.arange(block + 1)] * 3, indexing='ij'), -1).reshape(-1, 3)
    need = np.zeros(n + 1, bool)
    for i in range(0, len(act), 4096):
        idx = (act[i:i + 4096, None, :] * block + o[None]).reshape(-1, 3)
        need[idx[:, 0], idx[:, 1], idx[:, 2]] = True
    ijk = np.argwhere(need)
    grid[need] = _sample(f, lo + ijk * h)
    ins = grid < 0
    ok = ~np.isnan(grid)
    # active cells
    c_in = np.zeros(n, np.int8)
    c_ok = np.ones(n, bool)
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                s = (slice(a, a + n[0]), slice(b, b + n[1]), slice(c, c + n[2]))
                c_in += ins[s]
                c_ok &= ok[s]
    cell = c_ok & (c_in > 0) & (c_in < 8)
    cid = np.full(n, -1, np.int64)
    ci = np.argwhere(cell)
    cid[cell] = np.arange(len(ci))
    acc = np.zeros((len(ci), 3))
    cnt = np.zeros(len(ci))
    cor = np.array([(a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)])
    vals = np.stack([grid[ci[:, 0] + a, ci[:, 1] + b, ci[:, 2] + c] for a, b, c in cor], 1)
    for i in range(8):
        for j in range(i + 1, 8):
            if np.abs(cor[i] - cor[j]).sum() != 1:
                continue
            va, vb = vals[:, i], vals[:, j]
            m = (va < 0) != (vb < 0)
            t = va[m] / (va[m] - vb[m])
            acc[m] += cor[i] + t[:, None] * (cor[j] - cor[i])
            cnt[m] += 1
    V = lo + (ci + acc / cnt[:, None]) * h
    quads = []
    for ax in range(3):
        b, c = (ax + 1) % 3, (ax + 2) % 3
        s0 = [slice(1, n[i]) for i in range(3)]
        s0[ax] = slice(0, n[ax])
        s1 = list(s0)
        s1[ax] = slice(1, n[ax] + 1)
        A, B = grid[tuple(s0)], grid[tuple(s1)]
        with np.errstate(invalid='ignore'):
            cross = ((A < 0) != (B < 0)) & ~np.isnan(A) & ~np.isnan(B)
        e = np.argwhere(cross)
        off = np.array([1, 1, 1])
        off[ax] = 0
        e = e + off
        flip = grid[e[:, 0], e[:, 1], e[:, 2]] < 0
        ids = []
        for db, dc in ((1, 1), (0, 1), (0, 0), (1, 0)):
            g = e.copy()
            g[:, b] -= db
            g[:, c] -= dc
            ids.append(cid[g[:, 0], g[:, 1], g[:, 2]])
        q = np.stack(ids, 1)
        q[~flip] = q[~flip][:, ::-1]
        quads.append(q[(q >= 0).all(1)])
    Q = np.concatenate(quads)
    return V, Q
