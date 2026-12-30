"""Facial shape keys: presets, expressions, mouth interior (agent 02).

The head is sculpted with parted lips. `shape()` moves sculpt-pose points to any
mouth/jaw/brow configuration, so skin, beard and lips share the same deformer.
"""
from __future__ import annotations

import numpy as np

from char_head import BROW_NEUTRAL, EYE_L, LID_NEUTRAL, MOUTH_Z, brows, lids, to_face, to_world
from char_sdf import mix, sstep

# Mouth: w half width, c corner height, u / l inner edge heights at the centre, pu / pl squareness,
# out pushes the lips forward, jaw drops the chin (cm).
MOUTH0 = dict(w=3.05, c=-7.20, u=-7.12, l=-7.16, pu=2.0, pl=2.0, out=0.0, jaw=0.0)
CHEEK0 = dict(cheek=0.0, puff=0.0, nose=0.0, frown=0.0)

EXPR = {
    'focus': dict(
        mouth=dict(w=2.75, c=-7.42, u=-7.08, l=-7.12, out=0.12, jaw=-0.15),
        cheek=dict(frown=0.55, nose=0.10),
        brow=[(1.15, 1.75), (2.6, 2.35), (4.4, 3.30), (6.3, 3.55), (7.6, 2.75)],
        lid=dict(up=12.0, upk=9.0, lo=-12.0, tilt=4.0, inner=-3.0)),
    'effort': dict(
        mouth=dict(w=3.75, c=-7.35, u=-6.20, l=-8.45, pu=4.0, pl=4.0, out=-0.25, jaw=0.75),
        cheek=dict(frown=0.9, nose=0.45, cheek=0.45),
        brow=[(1.1, 1.45), (2.7, 2.05), (4.5, 2.95), (6.3, 3.2), (7.6, 2.5)],
        lid=dict(up=9.0, upk=8.0, lo=-7.0, tilt=4.0, inner=-2.0)),
    'joy': dict(
        mouth=dict(w=4.05, c=-6.00, u=-6.35, l=-9.75, pu=3.0, pl=2.3, out=-0.20, jaw=1.75),
        cheek=dict(cheek=0.9, puff=0.35),
        brow=[(1.6, 3.55), (2.8, 4.45), (4.5, 5.05), (6.3, 4.55), (7.6, 3.2)],
        lid=dict(up=18.0, upk=-1.0, lo=-7.0, tilt=4.0, inner=-2.0)),
    'shock': dict(
        mouth=dict(w=2.45, c=-7.70, u=-6.35, l=-10.0, pu=2.2, pl=2.2, out=0.30, jaw=2.2),
        cheek=dict(cheek=-0.3),
        brow=[(1.7, 4.6), (2.8, 5.4), (4.5, 5.9), (6.3, 5.3), (7.6, 3.9)],
        lid=dict(up=31.0, upk=0.0, lo=-25.0, tilt=2.0, inner=-1.0)),
    'sad': dict(
        mouth=dict(w=3.0, c=-8.15, u=-6.95, l=-7.05, pu=1.8, pl=2.0, out=0.15, jaw=0.05),
        cheek=dict(cheek=-0.2, frown=-0.3),
        brow=[(1.6, 4.45), (2.6, 4.45), (4.3, 3.95), (6.1, 2.95), (7.4, 1.75)],
        lid=dict(up=12.0, upk=-8.0, lo=-15.0, tilt=0.0, inner=1.0)),
    'angry': dict(
        mouth=dict(w=3.45, c=-7.95, u=-6.35, l=-9.0, pu=3.4, pl=3.6, out=0.0, jaw=1.05),
        cheek=dict(frown=1.1, nose=0.55, cheek=0.25),
        brow=[(1.05, 1.25), (2.7, 2.15), (4.5, 3.55), (6.3, 4.15), (7.7, 3.35)],
        lid=dict(up=15.0, upk=13.0, lo=-12.0, tilt=5.0, inner=-4.0)),
    'blink': dict(lid=dict(up=-11.0, upk=0.0, lo=-12.0, tilt=1.0, inner=-3.0)),
}

# Head presets: brush moves (centre, radius, displacement) mirrored on x, plus lid and brow character.
FACES = {
    'face_1': dict(   # Long and sharp: narrow jaw, hawk nose, high cheekbones.
        moves=[((6.8, 1.5, -7.0), (4.5, 6, 4.0), (-1.15, 0.4, 0.4)), ((2.2, 10, -10.8), (3.4, 4, 2.6), (-0.65, 0.5, -1.35)),
               ((0, 13.6, -0.6), (2.0, 3.0, 2.4), (0, 0.85, 0.2)), ((0, 14.6, -4.0), (2.2, 2.4, 1.6), (0, 0.5, -0.85)),
               ((6.6, 8.0, -2.4), (2.8, 3.6, 2.0), (0.45, 0.35, 0.7)), ((5.0, 8.0, -6.2), (2.8, 3.6, 2.6), (-0.85, -0.5, 0)),
               ((1.5, 12, -7.2), (3.2, 2.0, 1.5), (0, -0.35, 0)), ((10, -1, 0), (2.4, 4.0, 5.0), (0.55, 0.3, 0.2))],
        lid=dict(up=-2.0, upk=3.0, lo=2.0, tilt=3.0), brow=(0.0, 0.15, 0.55)),
    'face_2': dict(   # Bruiser: anvil jaw, flat broad nose, heavy brow.
        moves=[((7.0, 1.5, -7.6), (4.0, 6, 4.2), (1.15, 0.3, -0.55)), ((3.0, 10.2, -10.6), (3.4, 3.4, 2.6), (1.0, 0.45, -0.25)),
               ((1.7, 13.0, -3.8), (2.0, 2.6, 2.0), (0.70, -0.55, 0.15)), ((0, 14.6, -3.4), (1.8, 2.2, 1.9), (0, -1.05, 0.1)),
               ((0.9, 12.6, 0.6), (1.6, 2.2, 2.2), (0.35, -0.25, 0)), ((4.0, 11.6, 3.2), (4.2, 2.6, 1.7), (0.15, 0.75, -0.40)),
               ((0, 12.4, -7.3), (3.4, 2.2, 1.6), (0, 0.5, 0)), ((6.6, 7.0, -4.2), (3.0, 4.0, 3.0), (0.55, 0.2, -0.2)),
               ((6.5, 1.0, -14), (3.6, 7, 4.0), (0.8, 0.3, 0))],
        lid=dict(up=-7.0, upk=3.0, lo=3.0, tilt=-2.0), brow=(-0.45, -0.35, -0.10)),
    'face_3': dict(   # Young: rounder, small upturned nose, soft jaw, open eyes.
        moves=[((6.8, 1.5, -7.6), (4.2, 6, 3.6), (-0.75, 0.2, 0.75)), ((2.4, 10.2, -11.0), (3.4, 3.4, 2.4), (-0.35, -0.45, 0.95)),
               ((0, 14.4, -3.6), (2.0, 2.4, 1.8), (0, -0.85, 0.75)), ((1.6, 12.8, -4.0), (1.4, 2.0, 1.4), (-0.35, -0.2, 0.35)),
               ((0, 12.6, 0.8), (1.6, 2.0, 2.4), (0, -0.45, 0)), ((5.4, 9.0, -5.0), (2.8, 3.2, 2.6), (0.55, 0.65, 0)),
               ((4.0, 11.6, 3.2), (4.2, 2.6, 1.7), (0, -0.45, 0.2)), ((6.6, 8.0, -2.4), (2.4, 3.0, 1.6), (-0.25, -0.2, -0.2)),
               ((0, 12.6, -7.3), (2.6, 2.0, 1.4), (0, 0.35, 0))],
        lid=dict(up=5.0, upk=-2.0, lo=-3.0, tilt=0.0), brow=(0.55, 0.35, 0.2)),
    'face_4': dict(   # Craggy veteran: big beak, wide mouth, hollow cheeks, lantern chin.
        moves=[((0, 13.6, -1.0), (1.8, 2.6, 1.7), (0, 1.35, 0.1)), ((0, 14.8, -4.2), (2.4, 2.4, 1.8), (0, 0.55, -0.55)),
               ((1.8, 13.0, -4.2), (1.8, 2.2, 1.6), (0.55, 0.1, -0.2)), ((5.2, 8.4, -6.0), (2.6, 3.4, 2.6), (-1.05, -0.8, 0)),
               ((0, 11.0, -11.0), (2.6, 3.0, 2.2), (0, 1.05, -0.75)), ((3.0, 9.5, -10.4), (2.4, 3.0, 2.2), (0.55, 0.1, -0.35)),
               ((3.0, 11.0, -7.2), (1.8, 2.2, 1.3), (0.55, 0, 0)), ((7.0, 7.6, -1.6), (2.4, 3.6, 1.8), (0.55, 0.1, 0.35)),
               ((8.0, 3.0, 5.0), (3.0, 5.0, 4.0), (-0.45, 0, 0)), ((10, -1, -3.0), (2.4, 4.0, 3.0), (0.35, 0, -0.5))],
        lid=dict(up=-4.0, upk=-3.0, lo=-1.0, tilt=-4.0), brow=(0.15, -0.10, -0.65)),
}


PUSH = 1.2   # caricature gain on every preset move


def _bell(q, c, r):
    v = (q - np.asarray(c)) / np.asarray(r)
    return np.exp(-np.sum(v * v, 1) * 1.25)


def _inner(x, m):
    """Inner lip edges for a mouth configuration at normalised |x|."""
    s = np.clip(x, 0, 1)
    u = m['c'] + (m['u'] - m['c']) * (1 - s ** m['pu'])
    lo = m['c'] + (m['l'] - m['c']) * (1 - s ** m['pl'])
    return u, lo


def shape(V, mouth=None, cheek=None, brow_delta=None):
    """Deform sculpt-pose points (world cm) to a facial configuration."""
    m = dict(MOUTH0, **(mouth or {}))
    k = dict(CHEEK0, **(cheek or {}))
    q = to_face(np.asarray(V, float))
    sx = np.sign(q[:, 0])
    x, f, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
    zc = MOUTH_Z + 0.10 * (1 - np.clip(x / 3.0, 0, 1) ** 2)
    gap = 0.36 * np.sqrt(np.clip(1 - (x / 3.0) ** 2, 0, 1))
    s = x / 3.0
    u1, l1 = _inner(s, m)
    upper = z > zc
    front = sstep(1.5, 6.5, f)
    # vertical influence of each lip
    side = sstep(6.0, 3.0, x)
    wu = np.where(upper, sstep(-3.9, -6.4, z), 1.0) * front * side
    wl = np.where(upper, 1.0, sstep(-10.6, -8.6, z)) * front * side
    dzu = u1 - (zc + gap)
    dzl = l1 - (zc - gap)
    # beyond the corner both collapse to the corner motion
    corner = m['c'] - MOUTH_Z
    b = sstep(0.92, 1.12, s)
    dzu, dzl = mix(dzu, corner, b), mix(dzl, corner, b)
    dz = np.where(upper, dzu * wu, dzl * wl)
    # widening
    near = front * np.exp(-((z - MOUTH_Z) / 2.1) ** 2) * sstep(7.2, 3.2, x)
    ds = (m['w'] / 3.05 - 1) * np.minimum(x, 3.05) * near
    x1 = x + ds
    f1 = f - 0.115 * (x1 ** 2 - x ** 2) * near + m['out'] * near * sstep(4.0, 1.0, x)
    # jaw rotation about the ear
    # Under the mouth the lip keeps its own height and only the chin follows the jaw.
    jw = mix(sstep(-7.3, -9.0, z), sstep(-8.6, -10.6, z), side) * sstep(-15.0, -12.6, z + 0.35 * np.clip(f - 6, 0, 6)) * sstep(-1.0, 5.0, f)
    jw = np.where(upper, 0, jw)
    z1 = z + dz
    z1 = z1 - m['jaw'] * jw * (f / 11.5)
    f1 = f1 - m['jaw'] * jw * 0.22 * sstep(-6.5, -12.0, z)
    # cheeks rise, nasolabial fold deepens, nose wrinkles, brow ridge follows the eyebrow
    ck = _bell(np.stack([x, f, z], 1), (4.9, 10.0, -3.6), (2.6, 3.4, 2.0))
    z1 = z1 + k['cheek'] * ck
    f1 = f1 + (k['cheek'] * 0.55 + k['puff']) * ck
    x1 = x1 + 0.25 * k['cheek'] * ck
    crease = np.exp(-(((x - 3.4 - 0.28 * (-z - 5.0)) / 0.7) ** 2)) * sstep(-3.6, -5.0, z) * sstep(-8.6, -7.0, z) * front
    f1 = f1 - 0.35 * max(k['cheek'], k['nose']) * crease
    ns = _bell(np.stack([x, f, z], 1), (1.5, 12.9, -3.7), (1.2, 2.2, 1.6))
    z1 = z1 + k['nose'] * ns
    x1 = x1 + 0.4 * k['nose'] * ns
    if brow_delta is not None:
        di, do = brow_delta
        w = np.exp(-(((z - 3.2) / 1.9) ** 2)) * sstep(4.0, 8.5, f)
        t = sstep(1.0, 6.5, x)
        z1 = z1 + mix(di, do, t) * 0.62 * w * np.where(z < 1.8, 0.5, 1.0)
    if k['frown']:
        gl = np.exp(-(((x - 0.95) / 0.55) ** 2)) * np.exp(-(((z - 2.6) / 1.3) ** 2)) * sstep(8, 11, f)
        f1 = f1 + 0.28 * k['frown'] * gl
        f1 = f1 - 0.35 * k['frown'] * np.exp(-((x / 0.35) ** 2)) * np.exp(-(((z - 2.8) / 1.2) ** 2)) * sstep(8, 11, f)
        x1 = x1 - 0.25 * k['frown'] * np.exp(-(((x - 1.6) / 1.2) ** 2)) * np.exp(-(((z - 2.8) / 1.3) ** 2)) * sstep(8, 11, f) * sstep(0, 0.6, x)
    out = np.stack([np.where(q[:, 0] == 0, 0, sx * np.maximum(x1, 0)), f1, z1], 1)
    return to_world(out)


def preset(V, name, eye_guard=True):
    """Apply a head preset to neutral-space points."""
    q = to_face(np.asarray(V, float))
    sx = np.where(q[:, 0] >= 0, 1.0, -1.0)
    a = np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], 1)
    d = np.zeros_like(a)
    for c, r, mv in FACES[name]['moves']:
        w = _bell(a, c, r)
        d += w[:, None] * np.asarray(mv, float) * PUSH
    if eye_guard:
        e = np.linalg.norm(a - EYE_L, axis=1)
        d *= sstep(2.6, 4.0, e)[:, None]
    d[:, 0] *= np.clip(a[:, 0] / 1.0, 0, 1)
    d[:, 0] *= sx
    return to_world(q + d)


def brow_params(name):
    """Brow control points and (inner, outer) height deltas of an expression."""
    pts = EXPR[name].get('brow')
    if pts is None:
        return BROW_NEUTRAL, None
    b = np.array(BROW_NEUTRAL['pts'])
    p = np.array(pts)
    d = (float(p[0, 1] - b[0, 1]), float(p[3, 1] - b[3, 1]))
    return dict(pts=pts, ridge=d), d


def lid_params(name):
    if name in EXPR:
        return dict(LID_NEUTRAL, **EXPR[name].get('lid', {}))
    d = FACES[name]['lid']
    return {k: v + d.get(k, 0.0) for k, v in LID_NEUTRAL.items()}


def face_brow(name):
    di, dm, do = FACES[name]['brow']
    b = BROW_NEUTRAL['pts']
    dz = np.interp([p[0] for p in b], [1.5, 4.4, 7.5], [di, dm, do])
    return dict(pts=[(p[0], p[1] + z) for p, z in zip(b, dz)])


# ───────────────────────────── mouth interior ─────────────────────────────
def mouth_interior():
    """Teeth arches, gums and tongue. Returns V, F, zone (0 teeth, 0.5 gum, 1 tongue), lower mask."""
    V, F, Z, L = [], [], [], []

    def arch(x):
        return 11.75 - 0.20 * x * x

    def add(v, f, zone, lower):
        o = len(V)
        V.extend(v)
        F.extend([tuple(i + o for i in t) for t in f])
        Z.extend([zone] * len(v))
        L.extend([lower] * len(v))

    for lower in (0, 1):
        xs = np.array([-2.9, -2.15, -1.45, -0.74, 0, 0.74, 1.45, 2.15, 2.9]) * (1.0 if not lower else 0.92)
        zb, zt = (-7.35, -5.9) if not lower else (-7.45, -8.75)
        for i in range(8):
            x0, x1 = xs[i] + 0.035, xs[i + 1] - 0.035
            c = (x0 + x1) / 2
            tip = zb + (0.10 if abs(c) > 1.6 else 0.0) * (1 if not lower else -1)
            rows = []
            for z, inset, w in ((zt, 0.10, 0.86), ((zt + tip) / 2, 0.0, 1.0), (tip + (0.12 if not lower else -0.12), 0.02, 0.96), (tip, 0.22, 0.86)):
                for sgn in (-1, 1):
                    xx = c + (x1 - x0) / 2 * w * sgn
                    rows.append((xx, arch(xx) - inset - (0.18 if lower else 0), z))
            f = []
            for r in range(3):
                a = r * 2
                f += [(a, a + 1, a + 3), (a, a + 3, a + 2)]
            back = [(x0, arch(x0) - 0.75, tip), (x1, arch(x1) - 0.75, tip)]
            rows += back
            f += [(6, 7, 9), (6, 9, 8)]
            add(rows, f, 0.0, lower)
        # gum strip behind and above the teeth
        g, f = [], []
        gx = np.linspace(-3.05, 3.05, 9) * (1.0 if not lower else 0.93)
        for x in gx:
            for z, off in ((zt + (0.55 if not lower else -0.55), 0.35), (zt - (0.15 if not lower else -0.15), 0.02), (tip, 0.60)):
                g.append((x, arch(x) - off - (0.18 if lower else 0) + (0.0 if off != 0.02 else 0.03), z))
        for i in range(8):
            for r in range(2):
                a = i * 3 + r
                f += [(a, a + 3, a + 4), (a, a + 4, a + 1)]
        add(g, f, 0.5, lower)
    # tongue
    g, f = [], []
    n, m = 6, 5
    for i in range(n):
        t = i / (n - 1)
        for j in range(m):
            a = (j / (m - 1) - 0.5) * 2
            w = 1.75 * np.sqrt(max(0.05, 1 - (t * 0.93) ** 4))
            g.append((a * w, 5.6 + 5.0 * t - 0.5 * a * a * t, -8.55 + 0.55 * np.sin(t * 2.6) - 0.35 * a * a - 0.18 * (abs(a) < 0.1)))
    for i in range(n - 1):
        for j in range(m - 1):
            a = i * m + j
            f += [(a, a + 1, a + m + 1), (a, a + m + 1, a + m)]
    add(g, f, 1.0, 1)
    return to_world(np.array(V)), np.array(F), np.array(Z), np.array(L, float)


def mouth_shape(V, lower, mouth):
    """Lower teeth and tongue follow the jaw."""
    m = dict(MOUTH0, **(mouth or {}))
    q = to_face(V)
    drop = m['jaw'] * 0.80
    # Keep the lower arch tucked just under the lower lip.
    drop = max(drop, 0.0)
    out = q.copy()
    out[:, 2] -= lower * drop * (q[:, 1] / 11.5)
    out[:, 1] -= lower * drop * 0.12
    out[:, 1] += m['out'] * 0.2
    return to_world(out)


__all__ = ['EXPR', 'FACES', 'shape', 'preset', 'brows', 'lids', 'brow_params', 'lid_params', 'face_brow', 'mouth_interior', 'mouth_shape']
