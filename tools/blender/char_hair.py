"""Hair, facial hair and head accessories (agent 02).

Hair is sculpted as big directional locks over a close scalp cap, never as a helmet.
Coordinates are local face space (see char_head); fields accept world cm.
"""
from __future__ import annotations

import numpy as np

import char_ribbon as RB
from char_head import HEAD, HS, SKULL, face_local, to_face, to_world
from char_sdf import curve, ell, mix, plane, smax, smin, sstep, ssub, tube

C0 = np.array([0.0, 0.0, 5.0])

# Hairline height by azimuth (0 = front, 180 = back).
LINE_AZ = [0, 14, 30, 42, 56, 66, 74, 82, 90, 102, 116, 130, 150, 180]
LINE_Z = [9.3, 9.6, 10.0, 7.4, 4.8, 1.8, -1.6, -1.2, 3.2, 3.4, 0.2, -3.9, -6.6, -7.2]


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


def surfs(az, el, off=0.0):
    """`surf` for arrays; an elevation above 90 goes on down the other side of the head."""
    a, e = np.radians(np.asarray(az, float)), np.radians(np.asarray(el, float))
    D = np.stack([np.sin(a) * np.cos(e), np.cos(a) * np.cos(e), np.sin(e)], -1)
    lo, hi = np.zeros(len(D)), np.full(len(D), 20.0)
    for _ in range(24):
        m = (lo + hi) / 2
        p = C0 + D * m[:, None]
        p[:, 0] = np.abs(p[:, 0])
        low = skull(p) < 0
        lo, hi = np.where(low, m, lo), np.where(low, hi, m)
    return C0 + D * (lo + off)[:, None]


def over(*P):
    """Control points that ride on the skull: (azimuth, elevation, height over the skin)."""
    return surfs(*np.array(P, float).T)


def line_el(az, z):
    """Hairline of a shell: elevation where the skull reaches the height z(azimuth)."""
    def f(A):
        want = np.interp(np.abs(A), az, z)
        lo, hi = np.full(len(A), -75.0), np.full(len(A), 85.0)
        for _ in range(18):
            m = (lo + hi) / 2
            low = surfs(A, m)[:, 2] < want
            lo, hi = np.where(low, m, lo), np.where(low, hi, m)
        return lo
    return f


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


# Where the clippers stopped: below this line a skin fade is only painted on the scalp (see `uFade` in src/characters/materials.ts).
FADE_Z = [9.3, 9.6, 10.0, 8.8, 7.6, 6.7, 6.0, 5.6, 5.3, 4.8, 4.2, 3.6, 3.0, 2.8]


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


# Edge of the dyed strip: over the temples, down behind the ears and to a point at the nape. Below it only the clipped scalp is painted.
STRIP_AZ = [0, 14, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180]
STRIP_Z = [9.6, 9.9, 10.4, 10.6, 10.2, 9.4, 8.2, 6.6, 4.6, 1.8, -1.8, -6.0, -8.4]


def hemmed(az, z, full=1.7, reach=2.4):
    """Presses a patch to the skin along the hairline z(azimuth): about `full` cm of hair `reach` cm above it, free further up."""
    edge = line_el(az, z)
    mirror = lambda V: np.stack([np.abs(V[:, 0]), V[:, 1], V[:, 2]], 1)
    above = lambda V: region(mirror(V), 0.0, az, z)

    def limit(V):
        t = np.clip(above(V) / reach, 0, 1)
        return full * np.sqrt(t * (2 - t)) + 30 * sstep(0.7, 2.6, above(V) / reach)

    def floor(V):
        a = np.degrees(np.arctan2(V[:, 0], V[:, 1]))
        return (above(V) < 0.15) & (skull(mirror(V)) < 2.5), surfs(a, edge(a), -0.08)
    return lambda p: RB.hem(p, lambda V: skull(mirror(V)), limit, floor)


def wave(az, z, side, top, back=None, n=20, soft=1.0, sweep=34.0, whorl=(180.0, 72.0)):
    """One layer combed back over the whole skull: it swells out of the hairline to `side` cm and reaches the crown with `top` cm."""
    def thick(a, k):
        s = side if back is None else mix(side, back, sstep(110, 165, np.abs(a)))
        u = np.clip(k / 0.26, 0, 1)
        return -0.08 + s * np.sqrt(u * (2 - u)) + (top - s) * sstep(0.25, 0.85, k)
    return RB.shell(surfs, line_el(az, z), thick, whorl, rows=10, soft=soft, waves=n, sweep=sweep)


def mohawk():
    """Flames that stand on the forehead and lean to his right; behind them one wave is combed back from the temples to the nape."""
    L = [wave(STRIP_AZ, STRIP_Z, 2.1, 3.5, 1.6)]
    add = lambda pts, w, h, up, **kw: L.append(RB.ribbon(pts, w, h, up, seed=len(L), **kw))
    # Heart of the crest: fills what the flames leave open.
    add([(0.4, 8.0, 11), (0.0, 7.9, 15.8), (0, 4.0, 19.6), (0, -2.5, 18.8), (0, -7.5, 15)], 2.6, 2.9, np.array([0, 0, 8.0]), lobes=1, rings=9, belly=0.5)
    # Front flames, from the lowest to the highest: each stands behind the one before and looks over it.
    fl = dict(under=0.9, groove=0.2, lobes=4, per=3)
    add([(-0.4, 9.5, 9.9), (-3.0, 11.3, 12.4), (-5.2, 10.8, 15.0), (-6.5, 9.6, 17.0), (-8.2, 9.0, 17.7)], 2.2, 1.7, [(-.3, .9, 0), (-.4, .9, .1), (-.5, .8, .2), (-.3, .8, .3), (-.1, .8, .6)], root=0.5, **fl)
    add([(0.9, 10.5, 8.8), (0.9, 12.2, 12.2), (-1.5, 12.2, 15.2), (-3.3, 11.0, 17.4), (-4.3, 10.0, 19.6)], 2.0, 1.6, [(0, 1, -.1), (.1, 1, .1), (-.1, .9, .2), (-.3, .9, .1), (-.3, .9, .2)], root=0.25, belly=0.44, **fl)
    add([(2.0, 9.0, 11.0), (1.7, 10.0, 15.4), (-1.9, 9.0, 18.6), (-4.0, 7.2, 21.2), (-4.1, 6.0, 23.6)], 2.4, 2.1, [(.2, .9, 0), (.1, 1, .1), (-.3, .9, .1), (-.5, .8, .1), (-.4, .8, .1)], root=0.5, **fl)
    add([(2.4, 7.0, 13.0), (2.3, 7.2, 17.6), (0.1, 6.0, 21.4), (-0.6, 4.2, 23.8), (0.7, 2.4, 26.0)], 2.6, 2.3, [(.4, .9, 0), (.3, 1, .1), (0, .9, .2), (-.1, .9, .2), (0, .9, .3)], root=0.55, **fl)
    add([(2.2, 3.6, 14.8), (3.0, 3.8, 18.8), (2.3, 2.2, 21.8), (2.9, 0.2, 23.3), (4.8, -1.4, 23.0)], 2.4, 2.0, [(.8, .5, 0), (.8, .5, .2), (.6, .5, .4), (.5, .4, .6), (.3, .3, .9)], root=0.6, **fl)
    # Rear of the crest, both flanks: each one lies lower on the crown than the one before, and the last ones melt into the wave.
    rear = dict(fl, root=0.6, tip=1.15, belly=0.36)
    add([(1.6, 0.4, 15.6), (2.9, -0.2, 18.8), (2.2, -3.8, 20.6), (2.6, -7.2, 19.6), (2.9, -9.4, 17.4)], 2.4, 1.8, [(.9, .2, .2), (.9, .1, .3), (.7, 0, .6), (.6, -.2, .8), (.5, -.5, .7)], **rear)
    add([(1.2, -3.4, 15.4), (2.2, -4.8, 18.0), (1.6, -8.4, 17.9), (1.5, -11.3, 15.0), (1.6, -12.4, 12.0)], 2.3, 1.6, [(.9, 0, .2), (.7, -.1, .7), (.4, -.2, .9), (.3, -.6, .7), (.3, -.9, .4)], **rear)
    add([(-1.6, 3.6, 15.0), (-3.2, 4.0, 18.6), (-2.7, 0.4, 21.6), (-2.7, -3.2, 21.4), (-2.8, -6.0, 19.6)], 2.5, 2.0, [(-.9, .3, .1), (-.9, .3, .2), (-.9, .1, .3), (-.8, 0, .5), (-.7, -.3, .6)], **rear)
    add([(-1.4, -1.6, 15.6), (-2.5, -2.6, 18.6), (-1.9, -6.6, 19.0), (-1.7, -10.0, 16.6), (-1.9, -11.8, 13.6)], 2.4, 1.7, [(-.9, 0, .2), (-.8, 0, .5), (-.5, -.1, .8), (-.3, -.5, .8), (-.3, -.8, .5)], **rear)
    add([(0.2, -6.0, 15.6), (0.0, -9.4, 16.4), (-0.2, -12.4, 12.8), (0.1, -13.5, 8.6), (0.3, -13.3, 4.8)], 2.2, 1.4, [(0, -.2, 1), (0, -.4, .9), (0, -.8, .5), (0, -1, 0), (0, -1, -.1)], **rear)
    return L


# Hairline of a full head of hair: forehead, temple, sideburn, round the ear, nape.
FULL_AZ = [0, 14, 30, 42, 56, 66, 74, 80, 86, 92, 104, 116, 130, 150, 180]
FULL_Z = [9.3, 9.6, 9.8, 7.8, 5.2, 2.6, 0.9, 1.2, 3.8, 4.4, 4.2, 1.6, -3.4, -7.2, -8.2]


class Sculpt:
    """Collects the locks of one style."""

    def __init__(self, az, z, thick, top=0.0, soft=0.45, whorl=(180.0, 66.0)):
        """A plain close layer `thick` cm high, or with `top` a layer combed back in waves."""
        self.hem = hemmed(az, z)
        self.L = [wave(az, z, thick, top, soft=soft, whorl=whorl, n=22) if top else
                  RB.shell(surfs, line_el(az, z), lambda a, k: -0.1 + thick * np.sqrt(np.clip(k / 0.16, 0, 1)), whorl, 56, soft=soft)]

    def lock(self, pts, width, thick, up=C0, hem=False, **kw):
        """`hem`: the lock ends in the hairline instead of hanging over it."""
        p = RB.ribbon(pts, width, thick, up, **{**dict(seed=len(self.L), per=3, groove=0.17, rings=11), **kw})
        self.L.append(self.hem(p) if hem else p)

    def both(self, pts, width, thick, **kw):
        """The same lock on both sides of the head, given in (azimuth, elevation, height)."""
        for s in (1, -1):
            self.lock(over(*((s * a, e, h) for a, e, h in pts)), width, thick, **kw)

    def back(self, rows):
        """Layers that fall from the whorl to the nape. Row: elevation of roots and tips, locks, half the angle they cover, height, height of the tips."""
        r = np.random.default_rng(9)
        for el0, el1, n, half, lift, tip in rows:
            for i in range(n):
                off = (i / (n - 1) * 2 - 1) * half if n > 1 else 0.0
                j = r.uniform(-5, 5)
                self.lock(over((180 + off * 0.9, el0, lift * 0.3), (180 + off + j, mix(el0, el1, 0.35), lift), (180 + off + j, mix(el0, el1, 0.7), lift), (180 + off * 0.94 - j, el1 + r.uniform(-4, 4), tip)),
                          2.6, 1.15, root=0.7)


BACK = ((64, 2, 5, 72, 2.1, 0.9), (26, -38, 4, 46, 1.7, 0.5))


def fade():
    """Skin fade: a short swept top above a clean clipper line; everything under it is paint."""
    S = Sculpt(LINE_AZ, FADE_Z, 1.3, 1.9, 0.9)
    S.back(((66, 22, 4, 56, 2.1, 1.0),))
    # The top is brushed forward and to his left, each layer over the next; the first one lifts off the forehead.
    for el, n, half, h in ((104, 3, 34, 1.7), (82, 4, 62, 2.0), (60, 5, 56, 2.2)):
        for i in range(n):
            az = (i / (n - 1) * 2 - 1) * half
            S.lock(over((az * 0.8 - 8, el, 0.4), (az - 4, el - 13, h), (az + 6, el - 25, h + 0.3), (az + 20, el - 35, h - 0.5)), 2.5, 1.4, root=0.7)
    return S.L


def crop():
    """Short textured crop combed from the whorl to the forehead."""
    S = Sculpt(FULL_AZ, FULL_Z, 1.2, 1.5)
    S.back(BACK)
    S.both([(66, 52, 0.6), (66, 36, 1.9), (68, 20, 1.8), (66, 6, 0.8)], 2.4, 1.0, root=0.6)
    for el, n, half, h, drop in ((100, 3, 30, 1.8, 36), (82, 4, 58, 2.0, 34), (60, 6, 52, 1.9, 36)):
        for i in range(n):
            az = (i / (n - 1) * 2 - 1) * half
            S.lock(over((az * 0.9 + 5, el, 0.5), (az + 4, el - drop * 0.35, h), (az - 3, el - drop * 0.72, h), (az - 11, el - drop, h * 0.55)), 2.3, 1.25, root=0.7)
    return S.L


def quiff():
    """The front is blown up and rolls back over the crown, the sides are combed back."""
    S = Sculpt(FULL_AZ, FULL_Z, 1.3, 2.0)
    S.back(BACK)
    S.both([(44, 30, 0.5), (58, 42, 2.3), (74, 52, 2.7), (100, 58, 2.0)], 2.3, 1.0, root=0.5)
    for x, e in ((-3.4, 15.2), (0.2, 16.0), (3.6, 15.2)):
        S.lock([(x * 0.9, 1.5, e - 0.6), (x, -1.0, e + 2.2), (x * 1.05, -5.0, e + 1.9), (x * 0.9 + 0.4, -9.6, e - 2.2)], 2.5, 1.4, np.array([0, 0, 5.0]), root=0.7)
    # Roll of the front, outer locks first, the tallest in the middle.
    for x, k in ((-6.2, 0.0), (6.4, 0.0), (-3.9, 0.55), (4.2, 0.5), (-1.5, 0.9), (1.6, 1.0)):
        y = 10.0 - 0.055 * x * x
        S.lock([(x * 0.86, y - 1.2, 10.4), (x * 0.95 + 0.2, y + 1.0 + 1.2 * k, 12.6 + k), (x + 0.5, y - 1.0 + k, 15.6 + 2.6 * k), (x + 1.1, y - 5.2, 16.4 + 3.0 * k), (x * 0.95 + 1.5, y - 9.6, 15.8 + 2.4 * k)],
               2.1, 1.7, [(x * .06, 1, -.2), (x * .06, 1, .3), (x * .06, .6, .8), (x * .05, 0, 1), (x * .05, -.3, 1)], root=0.6, belly=0.5, under=0.9, rings=13)
    # One loose lock falls over the forehead.
    S.lock(over((-10, 44, 2.2), (-22, 35, 3.0), (-33, 25, 2.1), (-35, 13, 0.9), (-31, 5, 1.0)), 1.35, 0.9, lobes=2, root=0.7)
    return S.L


def spiky():
    """Short flames that stand up all over the top, bend and point to his left; the sides and the back are combed flat."""
    S = Sculpt(FULL_AZ, FULL_Z, 1.2, 1.7)
    S.back(BACK)
    S.lock([(0, 6.5, 12), (0, 4.5, 16.0), (0, 0, 17.5), (0, -4, 17.0), (0, -7.5, 14.5)], 4.2, 1.6, np.array([0, 0, 5.0]), lobes=1, rings=8, belly=0.5)
    # From back to front: where they grow, the way they rise and the direction their crest faces.
    rows = ((118, (-26, 26), ((0, -1.4, 2.4), (0, -3.8, 4.4), (0, -6.4, 4.6)), ((0, -.4, 1), (0, -.3, 1), (0, 0, 1), (0, .2, 1))),
            (92, (-90, 3, 90), ((0, -.4, 2.8), (0, -1.8, 5.6), (0, -4.2, 7.4)), ((0, .6, .6), (0, .6, .7), (0, .7, .7), (0, .7, .7))),
            (62, (-66, -22, 20, 62), ((0, .5, 3.0), (0, -.2, 6.0), (0, -2.0, 8.4)), ((0, 1, .1), (0, 1, .2), (0, 1, .3), (0, 1, .3))),
            (38, (-52, -28, -6, 17, 42), ((0, 1.6, 2.6), (0, 1.4, 5.6), (0, -.2, 8.2)), ((0, 1, 0), (0, 1, .1), (0, 1, .1), (0, 1, .2))))
    for el, where, way, face in rows:
        for i, az in enumerate(where):
            b = over((az if el != 92 else np.sign(az) * 90, el if el != 92 else (70 if abs(az) > 45 else 88), -0.2))[0]
            g = (1.0, 0.84, 1.12, 0.92, 1.04)[(i + el) % 5]
            hook = ((-0.9, 0.25), (-0.9, 0.55), (1.3, 0.85))
            pts = [b] + [b + np.array(w) * g + np.array([h + b[0] * out, 0, 0]) for w, (h, out) in zip(way, hook)]
            S.lock(pts, 2.15, 1.6, [(b[0] * 0.10 + f[0], f[1], f[2]) for f in face], root=0.6, belly=0.38, under=0.9, rings=11, lobes=3)
    return S.L


BUN_C = np.array([0, -8.6, 15.4])


def bun():
    """Everything is pulled tight into a knot on the crown."""
    S = Sculpt(FULL_AZ, FULL_Z, 0.55, whorl=(180.0, 52.0))
    goal = BUN_C + np.array([0, 1.2, -0.8])
    edge = line_el(FULL_AZ, FULL_Z)
    for az in (180, 156, -156, 130, -130, 106, -106, 84, -84, 64, -64, 44, -44, 26, -26, 8, -9):
        s = surfs([az], edge(np.array([az])) - 4, 0.0)[0]
        way = [s]
        for t, h in ((0.32, 0.75), (0.68, 1.0)):
            v = s + (goal - s) * t - C0
            way.append(surf(np.degrees(np.arctan2(v[0], v[1])), np.degrees(np.arctan2(v[2], np.hypot(v[0], v[1]))), h))
        S.lock([*way, goal], 2.0, 0.75, hem=True, root=0.95, belly=0.3, tip=0.5, groove=0.25)
    # The knot: a ball with four strands wound round it.
    S.lock([BUN_C + (0, 0.4, -3.4), BUN_C + (0, 0, -1.0), BUN_C + (0, 0, 1.4), BUN_C + (0, -0.2, 3.6)], 3.5, 3.5, [(0, 1, 0)] * 4, lobes=1, under=1.0, root=0.7, belly=0.5, tip=0.5, rings=8)
    for k in range(4):
        pts = []
        for t in np.linspace(0, 1, 6):
            a, e = np.radians(90 * k + 150 * t), np.radians(-42 + 118 * t)
            pts.append(BUN_C + 2.9 * np.array([np.cos(a) * np.cos(e), np.sin(a) * np.cos(e), np.sin(e) * 1.05]))
        S.lock(pts, 2.3, 1.35, BUN_C, root=0.6, belly=0.45, rings=13, groove=0.2)
    S.both([(62, 10, 0.4), (67, -8, 1.0), (66, -24, 1.2), (71, -40, 1.1)], 0.95, 0.6, lobes=2, root=0.7)
    return S.L


def long():
    """Centre parting, swept back over the ears and down to the shoulders."""
    S = Sculpt(FULL_AZ, FULL_Z, 0.9)
    r = np.random.default_rng(21)
    out = lambda pts: [np.array([p[0], p[1] + 1.5, np.clip(p[2] - 4, 0, 9) * 1.2]) for p in pts]
    for s in (-1, 1):
        for x, f, low in ((6.9, -4.6, -14.0), (4.2, -7.6, -15.6), (1.5, -8.8, -16.4)):
            pts = [surf(s * (100 + 30 * (7.4 - x) / 3), 8, 0.7), np.array([s * x * 1.12, f - 0.9, -6.0]), np.array([s * x, f, -11.0]), np.array([s * (x + 0.5), f - 1.2, low])]
            S.lock(pts, 2.6, 1.2, out(pts), root=0.8, belly=0.5)
        for i, az in enumerate((160, 138, 116, 94, 72, 48)):
            k = 1 - i / 5
            x, f = np.interp(k, [0, 0.5, 1], [8.9, 8.2, 2.4]), np.interp(k, [0, 0.5, 1], [-1.6, -6.4, -10.0])
            low = np.array([s * x, f, -7.5 - 1.5 * k])
            flip = np.array([s * (0.9 if i % 2 else -0.2), -1.2 if i % 2 else 0.2, -5.4 - r.uniform(0, 2.6)])
            pts = [surf(s * mix(9, 14, k), mix(50, 98, k), 0.5), surf(s * az, 48, 1.7 + 0.35 * (i % 2)), surf(s * max(az + 10, 84), 12, 1.7 + 0.3 * (i % 2)), low, low + flip]
            S.lock(pts, 2.7, 1.25, out(pts), root=0.5, belly=0.5, rings=17, groove=0.2)
        # One strand escapes in front of the ear.
        pts = [surf(s * 30, 44, 1.4), surf(s * 54, 18, 1.9), surf(s * 64, -10, 1.2), surf(s * 62, -32, 1.5), surf(s * 70, -46, 2.4)]
        S.lock(pts, 1.3, 0.8, out(pts), root=0.6, lobes=2, rings=13)
    return S.L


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


def trim_ear(P):
    """Removes the thin scalp layer inside the ear, where it would show through the concha. Locks that pass over it stay."""
    _, Q = loc(P)
    e = np.sqrt(((Q[:, 0] - 9.2) / 3.0) ** 2 + ((Q[:, 1] + 1.0) / 2.15) ** 2 + ((Q[:, 2] + 0.9) / 3.7) ** 2) - 1
    return np.minimum(-e * 1.7, 0.95 - skull(Q))


HAIR = dict(buzz=(buzz, 1500), curly=(curly, 3000), afro=(afro, 2800), braids=(braids, 3000))

# Styles made of direct meshes, lock by lock (char_ribbon.py): (patches, how wide the strands are drawn).
SCULPTED = {f.__name__: (f, (0.34, 0.14)) for f in (fade, crop, quiff, mohawk, bun, long, spiky)}


def hair_bounds(name):
    lo = dict(braids=-26.0).get(name, -12.0)
    hi = dict(afro=23.0).get(name, 22.0)
    w = dict(afro=17.0).get(name, 13.0)
    b = dict(afro=-19.0).get(name, -17.0)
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
        'curly': _curl_locks, 'moustache': _moustache_locks, 'braids': lambda: [dict(pts=c, width=1.0, thick=1.0, n=46, tip=0.7, root=1.0, belly=0.5) for c in _braid_rows()],
    }.get(style, list)()


def strands(style, V, F):
    """Which lock every face belongs to, and where each vertex sits on it.

    Returns label per face and a function (vertex indices, label) -> cm across, cm along, share of the way from root to tip."""
    q = to_face(V)
    mid = q[F].mean(1)
    L = _styled_locks(style)
    skin = face_local if style in FACIAL else (lambda p: skull(loc(to_world(p))[1]))
    label = np.where(((mid - C0) @ np.array([0.0, 1.0, 0.4])) > 0, -1, -2)
    best = skin(mid) - 0.55 if style in FACIAL else skin(mid) - (0.95 if style == 'curly' else 0.6)
    best = np.maximum(best, 0.0) + 0.12
    for i, a in enumerate(L):
        d = _lock_near(mid, **a)[0]
        label, best = np.where(d < best, i, label), np.minimum(d, best)

    def at(i, k):
        p = q[i]
        if k >= 0:
            _, x, t, run = _lock_near(p, **L[k])
            if style == 'braids':
                x = np.abs(x) * 0.8 + t * 0.9     # the weave: strands cross the braid in a herringbone
            return x, t, t / run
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
