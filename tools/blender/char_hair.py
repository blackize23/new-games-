"""Hair, facial hair and head accessories (agent 02).

Hair is sculpted as big directional locks over a close scalp cap, never as a helmet.
Coordinates are local face space (see char_head); fields accept world cm.
"""
from __future__ import annotations

import numpy as np

from char_head import HEAD, HS, SKULL, face_local, to_face, to_world
from char_sdf import curve, ell, mix, plane, smax, smin, sstep, ssub, tube

C0 = np.array([0.0, 0.0, 5.0])

# Hairline height by azimuth (0 = front, 180 = back).
LINE_AZ = [0, 14, 30, 42, 56, 66, 74, 82, 90, 102, 116, 130, 150, 180]
LINE_Z = [9.3, 9.6, 10.0, 7.4, 4.8, 1.8, -1.6, -1.2, 3.2, 3.4, -0.5, -5.2, -8.0, -8.6]


def skull(Q):
    d = SKULL(Q)
    d = smax(d, plane(Q, (8.5, 7.6, 4.5), (0.84, 0.54, 0.05)), 2.0)
    return smax(d, plane(Q, (0, 11.3, 6.5), (0, 0.95, 0.30)), 2.0)


def loc(P):
    q = to_face(P)
    return q, np.stack([np.sqrt(q[:, 0] ** 2 + 0.01), q[:, 1], q[:, 2]], 1)


def surf(az, el, off=0.0):
    """Point on the skull in direction azimuth/elevation (degrees; + azimuth = character left)."""
    a, e = np.radians(az), np.radians(el)
    D = np.array([np.sin(a) * np.cos(e), np.cos(a) * np.cos(e), np.sin(e)])
    lo, hi = 0.0, 20.0
    for _ in range(24):
        m = (lo + hi) / 2
        p = C0 + D * m
        if skull(np.array([[abs(p[0]), p[1], p[2]]]))[0] < 0:
            lo = m
        else:
            hi = m
    return C0 + D * (lo + off)


def region(Q, shift=0.0, az=LINE_AZ, z=LINE_Z):
    """Signed height above the hairline."""
    a = np.degrees(np.arctan2(Q[:, 0], Q[:, 1]))
    return Q[:, 2] - np.interp(a, az, z) - shift


def cap(Q, thick, shift=0.0, k=0.35, feather=1.5, crown=0.0, rise=None):
    """Close scalp layer. It thins out towards a ragged hairline instead of ending in a helmet edge.

    `crown` thickens the top of the head (or, with `rise`, everything that far above the hairline)
    so gaps between locks stay shallow valleys, never pits.
    """
    a = np.degrees(np.arctan2(Q[:, 0], Q[:, 1]))
    rag = 0.34 * np.sin(a * 0.52 + 0.6) + 0.26 * np.sin(a * 1.13) + 0.16 * np.sin(a * 2.3 + 1.0)
    g = region(Q, shift) + rag * sstep(120, 90, a)
    t = mix(-0.25, thick, sstep(-0.2, feather, g))
    if crown:
        el = np.degrees(np.arctan2(Q[:, 2] - C0[2], np.hypot(Q[:, 0], Q[:, 1])))
        t = t + crown * (sstep(rise[0], rise[1], g) if rise else sstep(8, 46, el))
    return smax(skull(Q) - t, -g * 0.8 - 0.5, k)


def _lock_near(P, pts, width, thick, tip=0.12, root=0.7, n=11, sharp=1.55, belly=0.42, out=None):
    """Field of one lock at P and the lock's own coordinates there: cm across and cm along the strand."""
    c = curve(pts, n)
    T = np.gradient(c, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    O = (c - (C0 if out is None else out))
    O = O - T * np.einsum('ij,ij->i', O, T)[:, None]
    O /= np.maximum(np.linalg.norm(O, axis=1, keepdims=True), 1e-6)
    S = np.cross(T, O)
    s = np.linspace(0, 1, n)
    prof = np.where(s < belly, mix(root, 1.0, np.sin(np.clip(s / belly, 0, 1) * np.pi / 2)), mix(tip, 1.0, np.cos(np.clip((s - belly) / (1 - belly), 0, 1) * np.pi / 2) ** 0.8))
    best, across, along = np.full(len(P), 1e9), np.zeros(len(P)), np.zeros(len(P))
    run = 0.0
    for i in range(n - 1):
        d = c[i + 1] - c[i]
        r = P - c[i]
        t = np.clip(r @ d / (d @ d), 0, 1)
        v = r - t[:, None] * d
        w = width * (prof[i] + (prof[i + 1] - prof[i]) * t)
        h = thick * (prof[i] + (prof[i + 1] - prof[i]) * t)
        o = O[i] + (O[i + 1] - O[i]) * t[:, None]
        si = S[i] + (S[i + 1] - S[i]) * t[:, None]
        x = np.einsum('ij,ij->i', v, si)
        a = np.abs(x) / w
        b = np.abs(np.einsum('ij,ij->i', v, o)) / h
        e = np.abs(v @ T[i]) / h
        k = (a ** sharp + b ** sharp + 1e-9) ** (1 / sharp)
        k = (np.sqrt(k * k + e * e) - 1) * np.minimum(w, h)
        near = k < best
        best = np.where(near, k, best)
        across = np.where(near, x, across)
        along = np.where(near, run + t * np.linalg.norm(d), along)
        run += np.linalg.norm(d)
    return best, across, along, run


def lock(q, pts, width, thick, n=11, **kw):
    """One sculpted lock: ridge-shaped section, swelling to its belly and closing in a point."""
    c = curve(pts, n)
    lo, hi = c.min(0) - width - 1.2, c.max(0) + width + 1.2
    m = np.all((q > lo) & (q < hi), axis=1)
    res = np.full(len(q), 3.0, q.dtype)
    if m.any():
        res[m] = _lock_near(q[m], pts, width, thick, n=n, **kw)[0]
    return res


def locks(q, L, k=0.22):
    out = None
    for a in L:
        d = lock(q, **a)
        out = d if out is None else smin(out, d, k)
    return out


def flow(az0, el0, az1, el1, lift, tip_off, width, thick, bend=0.0, **kw):
    """Lock that travels over the skull from one direction to another."""
    m = 4
    pts = []
    for i, t in enumerate(np.linspace(0, 1, m)):
        az = az0 + (az1 - az0) * t + bend * np.sin(np.pi * t)
        el = el0 + (el1 - el0) * t
        off = [0.1, lift * 0.8, lift, tip_off][i]
        pts.append(surf(az, el, off))
    return dict(pts=pts, width=width, thick=thick, **kw)


def _cache(f):
    """Build lock lists only once."""
    box = {}

    def g():
        if 'v' not in box:
            box['v'] = f()
        return box['v']
    return g


# ───────────────────────────── styles ─────────────────────────────
def buzz(P):
    _, Q = loc(P)
    return cap(Q, 0.42)


NAPE_ROWS = ((104, 36, 7, 96, 1.15), (62, 8, 8, 98, 1.0), (30, -20, 6, 62, 0.8))


def _nape(seed, lift=1.6, width=2.2, thick=1.1, rows=NAPE_ROWS):
    """Staggered tiers of locks that comb the back of the head from the whorl down.

    A row is: elevation of roots and tips, number of locks, half the angle they cover, share of `lift`."""
    r = np.random.default_rng(seed)
    L = []
    for el0, el1, n, half, lf in rows:
        for i in range(n):
            off = (i - (n - 1) / 2) / ((n - 1) / 2) * half
            az = 180 + off + r.uniform(-4, 4)
            over = 90 - abs(90 - el0) if el0 > 90 else el0       # past the pole the root starts on the front side
            root = surf(az - 180 if el0 > 90 else az, over, 0.3)
            mid = [surf(az + off * 0.05 + r.uniform(-3, 3), el0 + (el1 - el0) * t if el0 + (el1 - el0) * t < 90 else 89, lift * lf * k) for t, k in ((0.36, 0.95), (0.70, 1.0))]
            tip = surf(az - off * 0.04 + r.uniform(-4, 4), el1 + r.uniform(-4, 3), 0.45)
            L.append(dict(pts=[root, *mid, tip], width=width * r.uniform(.9, 1.1), thick=thick, tip=0.14, root=0.8, belly=0.4))
    return L


def _sideburns(low=-26):
    """Short tapering locks in front of the ears."""
    return [dict(pts=[surf(s * (az - 3), 26, 0.4), surf(s * az, 4, 0.62), surf(s * (az + 1), e, 0.12)], width=w, thick=0.42, tip=0.12, root=0.9)
            for s in (-1, 1) for az, e, w in ((66, low + 9, 1.0), (72, low, 1.05), (77, low + 4, 0.9))]


# Where the clippers stopped: below this line a skin fade is only painted on the scalp (see `uFade` in src/characters/materials.ts).
FADE_Z = [9.3, 9.6, 10.0, 8.8, 7.6, 6.7, 6.0, 5.6, 5.3, 4.8, 4.2, 3.6, 3.0, 2.8]


@_cache
def _fade_locks():
    r = np.random.default_rng(4)
    L = []
    for row, el in enumerate((34, 47, 60, 74, 88)):
        n = (6, 7, 7, 6, 4)[row]
        for i in range(n):
            az = (i - (n - 1) / 2) * (20 if row < 3 else 29) + r.uniform(-4, 4)
            L.append(flow(az, el + 15, az * 0.86 + r.uniform(-8, 8), el - 10 + r.uniform(-3, 3), 2.0, 2.3, 1.6 + r.uniform(-.3, .3), 1.0, bend=r.uniform(-9, 9), tip=0.22))
    # The back falls in layers and its last points hang free over the shaved nape.
    return L + _nape(9, 1.75, 1.9, 1.0, ((106, 50, 8, 104, 1.1), (72, 22, 9, 112, 1.05), (44, 0, 10, 116, 0.85)))


def fade(P):
    """Skin fade: layered hair above a clean clipper line; everything under it is paint."""
    q, Q = loc(P)
    el = np.degrees(np.arctan2(Q[:, 2] - C0[2], np.hypot(Q[:, 0], Q[:, 1])))
    edge = region(Q, 0.0, z=FADE_Z)
    t = mix(-0.25, 0.62, sstep(0.0, 1.8, edge)) + 0.75 * sstep(20, 46, el)
    d = smax(skull(Q) - t, -edge * 0.8 - 0.4, 0.35)
    d = smin(d, locks(q, _fade_locks(), 0.22), 0.4)
    return smax(d, -region(Q, -1.9, z=FADE_Z) * 0.8, 0.5)


@_cache
def _crop_locks():
    r = np.random.default_rng(11)
    L = []
    for row, (el, n, w) in enumerate(((78, 5, 2.2), (62, 7, 2.1), (47, 8, 1.9), (33, 8, 1.75))):
        for i in range(n):
            az = (i - (n - 1) / 2) * (22 if row > 1 else 30) + r.uniform(-5, 5)
            L.append(flow(az * 1.05, el + 14, az * 0.9 + r.uniform(-7, 7), el - 12 + r.uniform(-3, 3), 1.9 + r.uniform(-.2, .4), 0.75 if row == 3 else 1.5, w, 1.0, bend=r.uniform(-7, 7), tip=0.12))
    for s in (-1, 1):
        for az, el0, el1 in ((88, 48, 18), (74, 40, 14)):
            L.append(flow(s * az, el0 + 10, s * (az + 5), el1, 1.15, 0.5, 2.2, 0.8, tip=0.2))
    return L + _nape(12) + _sideburns()


def crop(P):
    q, Q = loc(P)
    d = cap(Q, 0.75, 0.5, 0.6, crown=1.2)
    return smin(d, locks(q, _crop_locks(), 0.22), 0.45)


@_cache
def _quiff_locks():
    r = np.random.default_rng(3)
    L = []
    # Front wall: locks rise from the hairline and roll back over the crown.
    for i, az in enumerate(np.linspace(-42, 42, 7)):
        k = 1 - abs(az) / 60
        root = surf(az, 31 + abs(az) * 0.10, 0.0)
        up = 4.4 * k + 1.6
        p1 = root + np.array([az * 0.012, 1.5 * k + 0.4, up * 0.62])
        p2 = root + np.array([az * 0.02 + 0.5, -0.6, up * 1.10])
        p3 = root + np.array([az * 0.03 + 0.9, -4.4, up * 1.02])
        p4 = root + np.array([az * 0.035 + 1.0, -8.0, up * 0.70 + 0.8])
        L.append(dict(pts=[root, p1, p2, p3, p4], width=2.05, thick=1.35, tip=0.15, root=0.8, belly=0.45))
    for row, (el, n) in enumerate(((66, 5), (88, 4), (112, 4))):
        for i in range(n):
            x = (i - (n - 1) / 2) * 30
            L.append(flow(x, el - 12, x * 0.9 + r.uniform(-6, 6), el + 26, 2.7 - 0.5 * row, 1.4, 2.4, 1.2, bend=r.uniform(-8, 8)))
    for s in (-1, 1):
        for az, el0, el1 in ((60, 38, 24), (78, 46, 20)):
            L.append(flow(s * (az - 12), el0 + 6, s * (az + 12), el1, 1.05, 0.4, 2.2, 0.75, tip=0.25))
    return L + _nape(31, 1.35, 2.3, 1.0) + _sideburns() + [
        # Two loose locks fall over the forehead.
        dict(pts=[surf(-10, 40, 1.4), surf(-22, 33, 2.5), surf(-34, 24, 1.9), surf(-39, 14, 0.7)], width=1.5, thick=1.05, tip=0.08, root=0.9),
        dict(pts=[surf(8, 40, 1.4), surf(17, 33, 2.4), surf(25, 26, 1.6), surf(27, 20, 0.7)], width=1.25, thick=0.95, tip=0.08, root=0.9)]


def quiff(P):
    q, Q = loc(P)
    d = cap(Q, 0.55, 0.2, 0.5, crown=1.25)
    return smin(d, locks(q, _quiff_locks(), 0.22), 0.45)


@_cache
def _curl_locks():
    """Short corkscrew ringlets: each leaves the scalp, swings to one side and lifts its tip."""
    r = np.random.default_rng(8)
    L = []

    def ringlet(az, el, size, spin, turn, tip_up=0.7):
        b = surf(az, el, 0.2)
        o = (b - C0) / np.linalg.norm(b - C0)
        d = surf(az, el - 6, 0.2) - b          # combed away from the crown
        d /= np.linalg.norm(d)
        side = np.cross(o, d)
        a = np.radians(turn)
        d, side = d * np.cos(a) + side * np.sin(a), side * np.cos(a) - d * np.sin(a)
        ph, pts = r.uniform(0, 6.28), []
        for t in np.linspace(0, 1, 7):
            p = b + d * 4.6 * size * t + side * spin * 0.75 * size * np.sin(ph * 0.2 + 5.2 * t)
            v = p - C0
            rise = 1.55 * size * np.sin(np.pi * min(0.16 + t * 0.95, 1.0)) + tip_up * sstep(0.62, 1.0, t)
            pts.append(surf(np.degrees(np.arctan2(v[0], v[1])), np.degrees(np.arctan2(v[2], np.hypot(v[0], v[1]))), rise))
        L.append(dict(pts=pts, width=1.22 * size, thick=1.12 * size, n=13, tip=0.28, root=0.7, belly=0.5, sharp=1.8))

    for el, n, size in ((86, 5, 1.12), (68, 9, 1.08), (51, 12, 1.0), (35, 13, 0.95)):
        for i in range(n):
            az = -180 + 360 * (i + 0.5 * (n % 2)) / n + r.uniform(-7, 7)
            if el == 35 and abs(az) < 60:
                continue
            ringlet(az, el + r.uniform(-4, 4), size * r.uniform(.88, 1.12), r.choice((-1, 1)), r.uniform(-48, 48))
    for el, lo, n, size in ((19, 88, 10, 0.92), (3, 100, 8, 0.86), (-12, 118, 7, 0.78), (-24, 140, 5, 0.66)):
        for az in np.linspace(lo, 360 - lo, n):
            ringlet(az + r.uniform(-4, 4), el + r.uniform(-3, 3), size * r.uniform(.9, 1.1), r.choice((-1, 1)), r.uniform(-40, 40), 0.5)
    # The fringe falls over the forehead, no two ringlets to the same height.
    for az, el, size in ((-58, 36, 0.86), (-45, 43, 0.95), (-31, 41, 0.84), (-17, 47, 1.0), (-3, 43, 0.86), (11, 47, 0.98), (26, 42, 0.86), (40, 45, 0.98), (55, 38, 0.84)):
        ringlet(az, el + r.uniform(-2, 2), size, r.choice((-1, 1)), r.uniform(-30, 30), 0.45)
    return L


def curly(P):
    """Ringlets over a close scalp layer."""
    q, Q = loc(P)
    d = cap(Q, 0.6, 0.4, 0.6, crown=0.9)
    return smin(d, locks(q, _curl_locks(), 0.16), 0.35)


@_cache
def _afro_bumps():
    n = 96
    i = np.arange(n) + 0.5
    z = 1 - 2 * i / n
    a = i * 2.39996
    s = np.sqrt(1 - z * z)
    return np.stack([np.cos(a) * s, np.sin(a) * s, z], 1)


def afro(P):
    q, Q = loc(P)
    c = np.array([0, -1.7, 7.0], q.dtype)
    v = q - c
    base = ell(q, c, (14.2, 14.4, 13.4))
    r = np.linalg.norm(v, axis=1)
    D = v / np.maximum(r, 1e-6)[:, None]
    near = np.abs(base) < 2.5
    b = np.zeros(len(q), q.dtype)
    if near.any():
        dots = D[near] @ _afro_bumps().T.astype(q.dtype)
        # Overlapping round clumps with soft valleys: a cloud, not scales.
        b[near] = 1.5 * np.log(np.exp(dots * 60.0).sum(1)) / 60.0 * 14.0 - 1.5 * 14.0 + 0.55
    d = base - b
    # Face opening with a crisp hairline.
    g = region(Q, 0.1, [0, 20, 40, 52, 64, 74, 84, 92, 104, 120, 140, 180], [9.2, 9.4, 8.6, 5.6, 2.2, -0.8, -0.6, 0.6, -2.0, -5.0, -7.2, -7.8])
    return smax(d, -g * 0.75, 1.6)


@_cache
def _mohawk_locks():
    r = np.random.default_rng(5)
    L = []
    for el in np.linspace(36, 168, 12):
        h = 5.4 * np.sin(np.clip((el - 14) / 150, 0, 1) * np.pi) ** 0.55 + 0.8
        base = surf(0 if el <= 90 else 180, el if el <= 90 else 180 - el, 0.0)
        e = np.radians(el)
        out = np.array([0, np.cos(e), np.sin(e)])
        back = np.array([0, -np.sin(e), np.cos(e)])
        for s in (-1, 0, 1):
            j = np.array([s * 1.15, 0, 0])
            tip = base + out * h * (1.0 if s == 0 else 0.86) + back * (2.6 + r.uniform(-.4, .6)) + j * 0.5 + np.array([r.uniform(-.4, .4), 0, 0])
            L.append(dict(pts=[base + j, base + j * 1.25 + out * h * 0.5 + back * 0.5, tip], width=1.35, thick=1.25, tip=0.06, root=1.0, belly=0.3, out=base - back * 9))
    return L


def mohawk(P):
    q, Q = loc(P)
    d = cap(Q, 0.32, 0.2)
    ridge = smax(skull(Q) - 1.0, np.abs(q[:, 0]) - 2.3, 0.8)
    ridge = smax(ridge, -region(Q, 0.1) * 0.8, 0.6)
    d = smin(d, ridge, 0.4)
    return smin(d, locks(q, _mohawk_locks(), 0.25), 0.4)


BUN_C = np.array([0, -8.6, 15.4])


@_cache
def _bun_locks():
    L = []
    goal = BUN_C + np.array([0, 1.4, -0.6])
    for az in np.concatenate([np.linspace(-176, -20, 11), np.linspace(-8, 8, 2), np.linspace(20, 176, 11)]):
        a = abs(az)
        z = np.interp(a, LINE_AZ, LINE_Z) + 0.6
        el = np.degrees(np.arctan2(z - C0[2], np.interp(a, [0, 90, 180], [10.5, 8.6, 11.5])))
        s = surf(az, el, 0.15)
        d = goal - s
        m1, m2 = s + d * 0.36, s + d * 0.72
        fix = []
        for m, o in ((m1, 0.75), (m2, 0.85)):
            v = m - C0
            azm = np.degrees(np.arctan2(v[0], v[1]))
            elm = np.degrees(np.arctan2(v[2], np.hypot(v[0], v[1])))
            fix.append(surf(azm, elm, o))
        L.append(dict(pts=[s, fix[0], fix[1], goal], width=1.55, thick=0.85, tip=0.5, root=0.55, belly=0.5))
    # Behind the ears the hair is pulled up from below: without these the bare hairline shows through as a hole.
    behind = [dict(pts=[surf(s * 130, -20, 0.25), surf(s * 120, 2, 0.6), surf(s * 110, 24, 0.5)], width=2.7, thick=0.75, tip=0.3, root=0.8) for s in (-1, 1)]
    return L + behind


def bun(P):
    q, Q = loc(P)
    d = smin(cap(Q, 0.45, 0.2, 0.4), locks(q, _bun_locks(), 0.20), 0.35)
    v = q - BUN_C.astype(q.dtype)
    r = np.linalg.norm(v * np.array([1, 1.05, 1.12]), axis=1)
    ang = np.arctan2(v[:, 0], v[:, 2])
    twist = np.cos(ang * 3 + np.arctan2(np.hypot(v[:, 0], v[:, 2]), v[:, 1]) * 4.2)
    d = smin(d, r - 3.7 - 0.30 * twist, 0.5)
    wisps = [dict(pts=[surf(s * 62, 8, 0.4), surf(s * 66, -14, 1.0), surf(s * 70, -34, 1.1)], width=0.95, thick=0.65, tip=0.08) for s in (-1, 1)]
    return smin(d, locks(q, wisps), 0.2)


@_cache
def _long_locks():
    r = np.random.default_rng(21)
    L = []
    for s in (-1, 1):
        # Top layer: centre parting, swept back over the ears and down to the shoulders.
        for i, az in enumerate((26, 44, 62, 82, 102, 122, 142, 162)):
            k = i / 7
            root = surf(s * mix(7, 12, k), mix(46, 96, k), 0.5)
            crest = surf(s * az, 47, 1.25 + 0.25 * (i % 2))
            side = surf(s * max(az + 10, 84), 12, 1.55)
            low = np.array([s * np.interp(k, [0, 0.5, 1], [8.8, 8.0, 2.6]), np.interp(k, [0, 0.5, 1], [-2.2, -5.6, -9.4]), -7.5 - 1.5 * k])
            tip = low + np.array([s * r.uniform(0.2, 1.3), r.uniform(-1.6, 0.2), -4.6 - r.uniform(0, 3.4)])
            L.append(dict(pts=[root, crest, side, low, tip], width=2.15, thick=1.15, tip=0.10, root=0.5, belly=0.62, n=15))
        # Under layer closes the gaps at the nape.
        for x, f in ((7.4, -4.0), (4.6, -7.6), (1.5, -9.0)):
            top = surf(s * (100 + 30 * (7.4 - x) / 3), 4, 0.6)
            L.append(dict(pts=[top, (s * x, f, -7.0), (s * (x + 0.4), f - 0.8, -13.0 - r.uniform(0, 2.5))], width=2.1, thick=1.05, tip=0.12, root=0.8, belly=0.55, n=9))
        # One strand escapes in front of the ear.
        L.append(dict(pts=[surf(s * 34, 38, 0.8), surf(s * 56, 14, 1.0), surf(s * 66, -14, 0.9), surf(s * 64, -34, 1.2)], width=1.1, thick=0.75, tip=0.08, root=0.7, n=11))
    return L


def long(P):
    q, Q = loc(P)
    d = cap(Q, 0.85, 0.2, 0.7, crown=0.75, rise=(3.0, 9.0))
    return smin(d, locks(q, _long_locks(), 0.22), 0.40)


@_cache
def _braid_rows():
    rows = []
    for x in (-6.6, -4.4, -2.2, 0, 2.2, 4.4, 6.6):
        az0 = x * 6.6
        pts = []
        for t in np.linspace(0, 1, 9):
            el = 34 + abs(x) * 0.2 + (180 - 2 * 34 + 26) * t
            if el <= 90:
                az, e = az0 * (1 + 0.55 * np.sin(np.radians(el))), el
            else:
                az, e = np.sign(x if x else 1) * 180 - az0 * (1 + 0.55 * np.sin(np.radians(el))) * (1 if x else 0), 180 - el
            pts.append(surf(az, e, 0.45))
        end = pts[-1]
        for j in range(1, 6):
            pts.append(end + np.array([end[0] * 0.03 * j, -0.75 * j + 0.10 * j * j, -2.6 * j]))
        rows.append(curve(pts, 46))
    return rows


def braids(P):
    """Cornrows that run front to back and hang as beaded braids."""
    q, Q = loc(P)
    d = cap(Q, 0.22, 0.1, 0.25)
    from char_sdf import dist_polyline
    for c in _braid_rows():
        lo, hi = c.min(0) - 2, c.max(0) + 2
        m = np.all((q > lo) & (q < hi), axis=1)
        if not m.any():
            continue
        dd, t = dist_polyline(q[m], c)
        L = np.linalg.norm(np.diff(c, axis=0), axis=1).sum()
        s = t * L
        saw = np.abs((s / 1.35) % 1 - 0.5) * 2
        r = 0.95 - 0.27 * saw ** 1.5
        r = r * mix(1.0, 0.72, sstep(0.75, 1.0, t))
        d[m] = smin(d[m], dd - r, 0.16)
    return d


@_cache
def _spiky_locks():
    r = np.random.default_rng(17)
    L = []
    for el, n, h in ((30, 11, 3.2), (48, 10, 4.3), (66, 7, 5.0), (84, 4, 5.4)):
        for i in range(n):
            az = -180 + 360 * (i + (0.5 if el in (48, 84) else 0)) / n + r.uniform(-6, 6)
            if el == 30 and abs(az) < 24:
                az = np.sign(az if az else 1) * 26
            b = surf(az, el, 0.0)
            o = b - C0
            o /= np.linalg.norm(o)
            lean = np.array([0.0, 0.42 if abs(az) < 80 else -0.25, 0.55])
            t = o + lean * 0.75
            t /= np.linalg.norm(t)
            hh = h * r.uniform(.85, 1.2)
            L.append(dict(pts=[b, b + (o * 0.7 + t * 0.3) * hh * 0.5, b + t * hh], width=2.3, thick=1.75, tip=0.05, root=1.0, belly=0.18, out=b - np.array([0, 0, 9.0])))
    for s in (-1, 1):
        for az in (74, 92):
            L.append(flow(s * az, 34, s * (az + 6), 4, 1.1, 0.6, 2.2, 0.8, tip=0.08))
    return L + _nape(18, 1.35, 2.1, 1.15)[7:] + _sideburns()


def spiky(P):
    q, Q = loc(P)
    d = cap(Q, 0.85, 0.3, 0.6, crown=0.7)
    return smin(d, locks(q, _spiky_locks(), 0.22), 0.45)


def trim_ear(P):
    """Removes the thin scalp layer inside the ear, where it would show through the concha. Locks that pass over it stay."""
    _, Q = loc(P)
    e = np.sqrt(((Q[:, 0] - 9.2) / 3.0) ** 2 + ((Q[:, 1] + 1.0) / 2.15) ** 2 + ((Q[:, 2] + 0.9) / 3.7) ** 2) - 1
    return np.minimum(-e * 1.7, 0.95 - skull(Q))


HAIR = dict(buzz=(buzz, 1500), fade=(fade, 2400), crop=(crop, 2900), quiff=(quiff, 2900), curly=(curly, 3000), afro=(afro, 2800),
            mohawk=(mohawk, 2600), bun=(bun, 2900), long=(long, 3000), braids=(braids, 3000), spiky=(spiky, 2800))


def hair_bounds(name):
    lo = dict(long=-22.0, braids=-26.0).get(name, -12.0)
    hi = dict(mohawk=26.0, spiky=25.0, afro=23.0, bun=23.0, quiff=25.0).get(name, 22.0)
    w = dict(afro=17.0, spiky=15.0, long=14.0).get(name, 13.0)
    b = dict(afro=-19.0, bun=-16.5, spiky=-18.0, mohawk=-18.0).get(name, -17.0)
    return (HEAD + np.array([-w, b, lo]) * HS, HEAD + np.array([w, 17.0, hi]) * HS)


# ───────────────────────────── facial hair ─────────────────────────────
def _skin(q, Q):
    return face_local(q)


def _mouth_mask(Q, w=3.3, h=1.55):
    return (np.sqrt((Q[:, 0] / w) ** 2 + ((Q[:, 2] + 7.2) / h) ** 2) - 1) * h


def beard(P):
    q, Q = loc(P)
    s = _skin(q, Q)
    a = np.degrees(np.arctan2(Q[:, 0], Q[:, 1]))
    top = np.interp(a, [0, 14, 24, 40, 60, 74, 84], [-4.9, -5.3, -7.2, -5.6, -4.2, -1.0, 0.6])
    # Clumps of hair combed down to the chin: ridges with sharp valleys, uneven where they end.
    comb = np.abs(np.sin(q[:, 0] * 1.35 + 0.35 * np.sin(Q[:, 2] * 0.9) + 0.4)) * sstep(62, 38, a) + np.abs(np.sin(a * 0.105 - Q[:, 2] * 0.55)) * sstep(38, 62, a)
    th = (0.35 + 0.75 * sstep(-5, -10.5, Q[:, 2])) * mix(0.72, 1.18, comb) + 0.35 * comb * sstep(-10.5, -13.0, Q[:, 2])
    d = smax(s - th, (Q[:, 2] - top) * 0.85, 0.5)
    d = smax(d, a * 0.12 - 78 * 0.12, 0.3)
    d = smax(d, -14.6 - Q[:, 2], 0.5)
    d = smax(d, -Q[:, 1] + 1.4, 0.4)
    return ssub(d, _mouth_mask(Q, 3.25, 1.35), 0.4)


def goatee(P):
    q, Q = loc(P)
    s = _skin(q, Q)
    groove = 0.16 - 0.40 * np.abs(np.sin(q[:, 0] * 1.5 + 0.3 * np.sin(Q[:, 2])))
    r = np.sqrt((Q[:, 0] / 3.75) ** 2 + ((Q[:, 2] + 8.6) / 4.0) ** 2)
    d = smax(s - 0.55 - 0.55 * sstep(-8, -12, Q[:, 2]) - groove, (r - 1) * 3.0, 0.5)
    d = smax(d, 5 - Q[:, 1], 0.3)
    return ssub(d, _mouth_mask(Q, 3.0, 1.45), 0.35)


def moustache(P):
    q, _ = loc(P)
    return locks(q, _moustache_locks(), 0.14)


def _moustache_locks():
    return [dict(pts=[(s * x0, 13.1 - x0 * 0.1, -5.35 + dz), (s * (x0 + 1.4), 12.8, -5.45 + dz), (s * (x0 + 2.6), 11.6, -6.6), (s * (x0 + 3.2), 10.7, -7.9 - dz)], width=0.72, thick=0.70 - 0.1 * i, tip=0.06, root=0.8, belly=0.35,
                 out=np.array([0, 4.0, -6.0])) for s in (-1, 1) for i, (x0, dz) in enumerate(((0.05, 0.0), (0.75, 0.35)))]


FACIAL = dict(beard=(beard, 1000), goatee=(goatee, 700), moustache=(moustache, 320))
FACIAL_BOUNDS = (HEAD + np.array((-9.5, 0, -16.5)) * HS, HEAD + np.array((9.5, 16, 1.5)) * HS)


# ───────────────────────────── strands ─────────────────────────────
STRAND_SPAN = 64.0        # cm of strand space per texture unit, see createHairMaterial in src/characters/materials.ts
WHORL = np.array([0.0, -0.42, 0.907])
# Mask w of the hair shader: 0 smooth strands, 0.5 ringlets and twists, 1 tight curls that scatter the light. A buzz cut only stands up a little.
FRIZZ = dict(afro=1.0, curly=0.5, braids=0.5, buzz=0.75)


def creases(style, V):
    """The two nearest layers at every point and how much closer the first one is (cm): zero on the line where two locks meet."""
    q = to_face(V)
    L = _styled_locks(style)
    D = np.stack([skull(loc(V)[1]) - 0.95, *(_lock_near(q, **a)[0] for a in L)], 1)
    two = np.argsort(D, 1)[:, :2]
    return D, two


def press(style, V, room=0.62):
    """Where the hair goes under a headband: flat beneath it and beneath its knot, swelling again above and below."""
    q, Q = loc(V)
    s = skull(Q)
    dz = np.maximum(np.abs(Q[:, 2] - band_height(Q)) - 1.55, 0)
    free = room + 1.35 * dz ** 0.85
    # The ends of the knot lie on the hair behind the head.
    tails = np.maximum(np.maximum(np.abs(q[:, 0] - 0.1) - 2.4, 0), np.maximum(-3.2 - q[:, 2], q[:, 2] - 6.0))
    back = sstep(-6.0, -9.0, q[:, 1])
    free = np.minimum(free, mix(99.0, 1.05 + 1.2 * np.maximum(tails, 0), back))
    k = 0.35
    h = np.clip(0.5 + 0.5 * (free - s) / k, 0, 1)
    to = mix(free, s, h) - k * h * (1 - h)
    to = np.where(s > 0.1, np.minimum(to, s), s)
    out = q - C0
    out[:, 2] *= 0.25                                    # mostly towards the axis of the head, as cloth pulls
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-6)
    G = np.stack([skull(loc(to_world(q + e))[1]) - s for e in np.eye(3) * 0.05], 1) / 0.05
    slope = np.maximum(np.einsum('ij,ij->i', G, out), 0.45)
    return to_world(q - out * ((s - to) / slope)[:, None])


def _styled_locks(style):
    return {
        'fade': _fade_locks, 'curly': _curl_locks, 'crop': _crop_locks, 'quiff': _quiff_locks, 'mohawk': _mohawk_locks, 'bun': _bun_locks, 'long': _long_locks, 'spiky': _spiky_locks,
        'moustache': _moustache_locks, 'braids': lambda: [dict(pts=c, width=1.0, thick=1.0, n=46, tip=0.7, root=1.0, belly=0.5) for c in _braid_rows()],
    }.get(style, list)()


def strands(style, V, F):
    """Which lock every face belongs to, and where each vertex sits on it.

    Returns label per face and a function (vertex indices, label) -> cm across, cm along, share of the way from root to tip."""
    q = to_face(V)
    mid = q[F].mean(1)
    L = _styled_locks(style)
    skin = face_local if style in FACIAL else (lambda p: skull(loc(to_world(p))[1]))
    label = np.where(((mid - C0) @ np.array([0.0, 1.0, 0.4])) > 0, -1, -2)
    best = skin(mid) - 0.55 if style in FACIAL else skin(mid) - (0.95 if style in ('crop', 'quiff', 'spiky', 'long', 'fade', 'curly') else 0.6)
    best = np.maximum(best, 0.0) + 0.12
    for i, a in enumerate(L):
        d = _lock_near(mid, **a)[0]
        label, best = np.where(d < best, i, label), np.minimum(d, best)
    if style == 'bun':
        label = np.where(np.linalg.norm(mid - BUN_C, axis=1) < 4.4, -3, label)

    def at(i, k):
        p = q[i]
        if k >= 0:
            _, x, t, run = _lock_near(p, **L[k])
            if style == 'braids':
                x = np.abs(x) * 0.8 + t * 0.9     # the weave: strands cross the braid in a herringbone
            return x, t, t / run
        if k == -3:
            v = p - BUN_C
            a = np.arctan2(v[:, 0], v[:, 2] + 5.0)
            return a * 5.0 + np.arccos(np.clip(v[:, 1] / np.maximum(np.linalg.norm(v, axis=1), 1e-6), -1, 1)) * 2.6, v[:, 1], np.full(len(p), 0.8)
        if style in FACIAL:
            return np.degrees(np.arctan2(p[:, 0], p[:, 1])) * 0.17, -p[:, 2], sstep(-4.0, -13.0, p[:, 2])
        # The scalp grows away from the whorl.
        v = p - C0
        v = v / np.linalg.norm(v, axis=1, keepdims=True)
        e2 = np.array([0.0, 0.907, 0.42]) * (1 if k == -1 else -1)
        return np.arctan2(v[:, 0], v @ e2) * 8.5, np.arccos(np.clip(v @ WHORL, -1, 1)) * 11.0, np.full(len(p), 0.4)
    return label, at


# ───────────────────────────── accessories ─────────────────────────────
def band_height(Q):
    """Centre line of the headband: lower at the back."""
    return 8.3 - 0.12 * (11.5 - Q[:, 1])


def headband(P):
    q, Q = loc(P)
    s = skull(Q)
    d = smax(np.abs(s - 0.45) - 0.55, np.abs(Q[:, 2] - band_height(Q)) - 1.55, 0.45)
    knot = smin(ell(q, (0.0, -13.3, 4.9), (1.5, 1.0, 1.1)), tube(q, [(0.2, -13.3, 4.6), (1.4, -14.0, 1.2), (1.9, -13.4, -2.8)], [0.6, 0.85, 0.5]), 0.3)
    knot = smin(knot, tube(q, [(-0.2, -13.3, 4.6), (-1.0, -14.2, 1.6), (-1.9, -13.9, -1.6)], [0.6, 0.85, 0.5]), 0.3)
    return smin(d, knot, 0.3)


HEADBAND_BOUNDS = (HEAD + np.array((-11.5, -16.5, -5)) * HS, HEAD + np.array((11.5, 14, 12.5)) * HS)


def nosestrip(P):
    q, Q = loc(P)
    s = _skin(q, Q)
    zc = -1.55 - 0.22 * Q[:, 0]
    d = smax(s - 0.16, np.abs(Q[:, 2] - zc) - 0.62, 0.15)
    return smax(d, np.maximum(Q[:, 0] - 2.35, 11 - Q[:, 1]), 0.2)


NOSESTRIP_BOUNDS = (HEAD + np.array((-3.5, 9, -4.5)) * HS, HEAD + np.array((3.5, 17, 1.5)) * HS)
