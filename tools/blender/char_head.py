"""Head sculpt: skull, planes of the face, nose, lips, ears, neck (agent 02).

Local face space: x = |side|, f measured from the head axis, z from the eye line (cm).
"""
from __future__ import annotations

import numpy as np

from char_sdf import Loft, chain, curve, dist_polyline, ell, mix, plane, rot, seg, smax, smin, sstep, ssub, stroke, superell, tube

HEAD = np.array([0.0, 0.8, 164.0])
HS = 0.94                                # size of the head: face space is this much larger in the world
EYE_L = np.array([3.874, 8.739, 0.0])    # eyeball in face space
EYE = EYE_L * HS + HEAD                  # eyeball centre = eye bone (rig_spec.py), world cm
EYE_R = 2.36 * HS                        # world cm
MOUTH_Z = -7.25


def to_face(P):
    """World cm -> face space."""
    return (P - HEAD.astype(P.dtype)) / HS


def to_world(q):
    """Face space -> world cm."""
    return q * HS + HEAD.astype(q.dtype)

SKULL = Loft((0, 0, -13), (0, 0, 16.0), [
    # t,   out,  in,  front, back, exponent
    (0.0, 3.4, 3.4, 10.0, 1.0, 2.3),
    (1.6, 4.9, 4.9, 11.3, 2.4, 2.4),
    (4.0, 6.6, 6.6, 11.6, 5.2, 2.5),
    (6.5, 7.6, 7.6, 11.4, 8.4, 2.6),
    (9.5, 8.2, 8.2, 11.3, 10.6, 2.75),
    (13.0, 8.6, 8.6, 11.4, 11.6, 2.8),
    (16.0, 8.9, 8.9, 11.7, 12.0, 2.7),
    (20.0, 9.2, 9.2, 11.2, 12.0, 2.45),
    (24.0, 8.5, 8.5, 9.6, 11.0, 2.2),
    (27.0, 6.3, 6.3, 6.8, 8.4, 2.1),
    (29.0, 2.6, 2.6, 2.8, 3.8, 2.0),
], cap=1.4)


def ear(x, q):
    """Ear in local face space; cupped shell with helix, antihelix and lobe."""
    P = np.stack([x, q[:, 1], q[:, 2]], 1)
    R = rot(-10, 0, 0) @ rot(0, 0, -24)
    c = (9.15, -0.9, -1.2)
    L = (P - np.asarray(c, P.dtype)) @ R.astype(P.dtype)  # x = out of the ear plane, f, z
    taper = 1.0 + 0.055 * L[:, 2]
    r = np.sqrt((L[:, 1] / (1.95 * taper)) ** 2 + (L[:, 2] / 3.35) ** 2)
    body = smax((r - 1) * 1.9, np.abs(L[:, 0] - 0.55 * r ** 2) - 0.44, 0.45)
    body = smin(body, ell(L, (-0.45, 0.35, -0.1), (0.95, 1.35, 2.4)), 0.6)   # solid concha behind the shell
    helix = curve([(0.35, 1.5, 0.5), (0.65, 1.55, 2.0), (0.8, 0.2, 3.05), (0.85, -1.35, 2.35), (0.75, -1.85, 0.3), (0.5, -1.2, -1.6), (0.25, -0.2, -2.7)], 16)
    d, t = dist_polyline(L, helix)
    out = smin(body, d - mix(0.56, 0.42, t), 0.35)
    bowl = ell(L, (0.75, 0.35, -0.2), (0.75, 0.95, 1.45))
    out = ssub(out, bowl, 0.35)
    anti = seg(L, (0.35, -0.85, 1.4), (0.35, -0.6, -1.3), 0.32, 0.36)
    out = smin(out, anti, 0.3)
    out = smin(out, ell(L, (0.35, 1.25, -0.55), (0.42, 0.5, 0.62)), 0.3)   # tragus
    out = smin(out, ell(L, (0.0, 0.35, -2.75), (0.62, 0.95, 0.95)), 0.6)  # lobe
    return out


def neck(P):
    """Neck column with sternomastoids, trapezius start and Adam's apple (world cm)."""
    x = np.sqrt(P[:, 0] ** 2 + 0.02)
    Q = np.stack([x, P[:, 1], P[:, 2]], 1)
    col = Loft((0, -1.2, 134), (0, 0.2, 158), [
        (0, 8.6, 8.6, 7.0, 8.0, 2.2), (6, 7.9, 7.9, 6.8, 7.8, 2.2), (12, 7.3, 7.3, 6.5, 7.4, 2.2),
        (18, 7.0, 7.0, 6.2, 7.5, 2.2), (24, 7.0, 7.0, 5.8, 7.8, 2.2)], cap=1)(Q)
    scm = chain(Q, [(6.4, -1.8, 159.5), (5.3, 1.9, 151.5), (2.0, 4.9, 142.5)], [1.6, 1.6, 1.3], 0.5)
    d = smin(col, scm, 2.2)
    d = smin(d, ell(Q, (0, 6.2, 150.2), (1.1, 1.0, 1.5)), 0.9)
    return d


def lid_dir(th, ph):
    """Unit direction on the eye sphere: th = horizontal (outer +), ph = vertical, degrees."""
    a, b = np.radians(th), np.radians(ph)
    return np.stack([np.sin(a) * np.cos(b), np.cos(a) * np.cos(b), np.sin(b)], -1)


def face(P):
    """Head field without neck, world cm."""
    return face_local(to_face(P)) * HS


def face_local(P):
    """Head field in face space, without openings (see TRIMS)."""
    q = P
    x = np.sqrt(q[:, 0] ** 2 + 0.01)
    Q = np.stack([x, q[:, 1], q[:, 2]], 1)
    d = SKULL(Q)
    # Side planes: temples pinch, cheeks hollow under the cheekbone.
    d = smax(d, plane(Q, (8.5, 7.6, 4.5), (0.84, 0.54, 0.05)), 2.0)
    d = smax(d, plane(Q, (6.9, 8.6, -6.0), (0.80, 0.56, -0.20)), 3.2)
    # Front planes: forehead slopes back, muzzle does not balloon.
    d = smax(d, plane(Q, (0, 11.3, 6.5), (0, 0.95, 0.30)), 2.0)

    # Jaw: gonion -> chin, squared.
    jaw = tube(Q, [(6.8, 0.0, -3.2), (6.55, 1.2, -7.2), (4.7, 6.8, -9.6), (2.2, 9.9, -10.5)], [1.2, 1.55, 1.5, 1.6])
    d = smin(d, jaw, 3.2)
    chin = superell(Q, (0, 10.5, -10.4), (2.9, 1.9, 1.75), 2.7)
    d = smin(d, chin, 2.2)

    # Masseter fills the hollow between cheekbone and jaw.
    d = smin(d, ell(Q, (6.15, 4.4, -5.2), (2.25, 4.5, 4.1)), 3.8)

    # Cheekbones: a strong diagonal plane running to the ear.
    zyg = tube(Q, [(4.6, 9.9, -3.6), (6.7, 8.2, -2.6), (7.9, 4.2, -1.2), (7.9, 1.0, -0.6)], [1.15, 1.35, 1.05, 0.8])
    d = smin(d, zyg, 4.2)

    # Muzzle barrel around the mouth.
    d = smin(d, ell(Q, (0, 9.2, -7.2), (3.9, 3.3, 3.4)), 2.4)

    # Eye sockets, then the brow ridge overhanging them.
    d = ssub(d, ell(Q, (4.3, 12.7, -0.35), (3.1, 2.3, 2.1), rot(0, 6, 0)), 1.8)
    brow = tube(Q, [(0.0, 11.2, 2.7), (2.4, 11.7, 3.0), (5.0, 11.2, 3.7), (7.0, 9.0, 2.9), (7.6, 8.1, 0.3), (7.1, 8.4, -2.2)], [1.0, 1.25, 1.3, 1.05, 0.8, 0.8], 18)
    d = smin(d, brow, 2.8)
    # Lid mound: the ball pushes the soft tissue forward.
    E = Q - EYE_L.astype(P.dtype)
    r = np.linalg.norm(E, axis=1)
    er = EYE_R / HS
    d = smin(d, r - (er + 0.30), 2.6)

    # Nose wedge: flat bridge, broad planes, defined tip and wings.
    br = Loft((0, 10.8, 2.8), (0, 13.0, -4.4), [
        (0.0, 0.95, 0.95, 0.9, 2.0, 2.6), (2.0, 0.95, 0.95, 1.15, 2.0, 2.9), (4.6, 1.2, 1.2, 1.85, 2.0, 2.7),
        (6.3, 1.5, 1.5, 2.35, 2.0, 2.4), (7.6, 1.3, 1.3, 1.9, 2.0, 2.0)], cap=0.6)(Q)
    d = smin(d, br, 1.7)
    d = smin(d, superell(Q, (0, 14.2, -3.6), (1.35, 1.25, 1.15), 2.4), 1.0)
    d = smin(d, ell(Q, (1.65, 12.6, -4.05), (0.95, 1.45, 1.0), rot(0, 0, -14)), 0.9)

    # Lips: cupid's bow, fuller lower lip.
    up = curve([(0.0, 12.45, -6.45), (0.75, 12.5, -6.3), (1.9, 11.9, -6.65), (3.1, 10.7, -7.1)], 9)
    lo = curve([(0.0, 12.25, -8.0), (1.2, 12.0, -7.95), (2.3, 11.3, -7.6), (3.1, 10.6, -7.2)], 9)
    dl, tl = dist_polyline(Q, up)
    d = smin(d, dl - mix(0.62, 0.30, tl), 0.9)
    dl, tl = dist_polyline(Q, lo)
    d = smin(d, dl - mix(0.78, 0.34, tl), 1.0)
    # Mentolabial fold and philtrum.
    d = d + stroke(Q, [(0, 11.9, -9.2), (1.6, 11.4, -9.05), (2.6, 10.6, -8.7)], 0.55, 0.35, 0)
    d = d + stroke(Q, [(0, 12.7, -4.9), (0, 12.5, -6.0)], 0.42, 0.09, 0)
    # Nasolabial crease.
    d = d + stroke(Q, [(2.3, 12.0, -4.0), (3.5, 11.0, -5.6), (4.1, 10.2, -7.4)], 0.5, 0.30, 0.3)

    return smin(d, ear(x, q), 0.8)


# ───────────────────────────── openings ─────────────────────────────
def _abs(P):
    q = to_face(P)
    q[:, 0] = np.abs(q[:, 0])
    return q


def trim_neck(P):
    """The neck ends under the collar."""
    return 141.5 - P[:, 2]


def mouth_line(x):
    """Height of the lip line in the sculpt pose."""
    return MOUTH_Z + 0.10 * (1 - (x / 3.0) ** 2)


def trim_mouth(P):
    """Mouth modelled slightly open; the neutral shape closes it."""
    q = _abs(P)
    x, z = q[:, 0], q[:, 2]
    e = np.sqrt((x / 3.0) ** 2 + ((z - mouth_line(x)) / 0.36) ** 2 + 1e-6)
    return np.where(q[:, 1] > 7.5, (1 - e) * 0.36, -9.0)


def trim_eye(P):
    """Aperture for the separate animated lids."""
    E = _abs(P) - EYE_L
    r = np.linalg.norm(E, axis=1)
    th = np.degrees(np.arctan2(E[:, 0], E[:, 1]))
    ph = np.degrees(np.arcsin(np.clip(E[:, 2] / np.maximum(r, 1e-3), -1, 1)))
    high = np.where(ph > 0, 27.0, 31.0)
    return np.where((E[:, 1] > 0) & (r < 4), (1 - np.sqrt((th / 50) ** 2 + (ph / high) ** 2)) * 1.4, -9.0)


def trim_nostril(P):
    """Nostril rim."""
    return -ell(_abs(P), (0.86, 13.0, -5.0), (0.46, 0.80, 0.75), rot(0, 20, 0))


def mouth_corner():
    """World position of the left mouth corner, the sharp tip of the lip loop."""
    x = np.array([2.94])
    return to_world(np.array([[x[0], front_surface(x, mouth_line(x), face_local)[0], mouth_line(x)[0]]]))[0]


TRIMS = [trim_neck, trim_mouth, trim_eye, trim_nostril]


def mouth_ring(half_w, half_h, f):
    """Elliptical section of the mouth cavity, matched to the lip loop by angle."""
    def ring(P):
        q = to_face(P)
        t = np.arctan2((q[:, 2] - mouth_line(q[:, 0])) / 0.36, q[:, 0] / 3.0)
        return to_world(np.stack([half_w * np.cos(t), np.full(len(q), f), MOUTH_Z + half_h * np.sin(t)], 1))
    return ring


def socket_ring(k):
    """Closes the eye aperture down to the eyeball, so the lids grow out of solid skin."""
    def ring(P):
        c = EYE * np.where(P[:, :1] < 0, np.array([[-1.0, 1, 1]]), np.array([[1.0, 1, 1]]))
        v = P - c
        n = np.linalg.norm(v, axis=1, keepdims=True)
        return c + v / n * (n + (EYE_R - 0.06 - n) * k)
    return ring


RIMS = {
    2: ([socket_ring(0.5), socket_ring(1.0)], None),
    1: ([(0.06, 0.16), (0.02, 0.70), mouth_ring(3.15, 2.0, 9.4), mouth_ring(2.5, 1.7, 6.0)], 0.0),
    3: ([(0.10, 0.22), (0.16, 0.75)], 0.0),
}


# ───────────────────────────── eyelids ─────────────────────────────
LID_NEUTRAL = dict(up=15.5, upk=3.0, lo=-20.0, tilt=3.5, inner=-2.5)
LID_U, LID_V = 14, 7
LID_LASH = np.outer((1.0, 1.0, 0.85, 0.0, 0.0, 0.0, 0.0), np.minimum(np.arange(LID_U) / 3.0, 1.0) ** 1.5).ravel()   # dark upper lid line, fading out at the tear duct


def lids(p, side=1):
    """Upper + lower lid shells for one eye. `up`/`lo` are the margin heights in degrees,
    `upk` slants the upper margin (positive = inner end lower = stern look)."""
    V, F = [], []
    s = np.linspace(0, 1, LID_U - 2)
    th = np.concatenate([[-61], -49 + 98 * s, [61]])
    s = np.concatenate([[0], s, [1]])
    end = np.zeros(LID_U)
    end[[0, -1]] = 1
    bow = np.sin(np.pi * s) ** 0.62
    cant = p['inner'] + (p['tilt'] * 2) * s                      # canthus line, outer corner higher
    skew = p['upk'] * (0.5 - s) * 2 * bow
    up = cant + (p['up'] - p['tilt']) * np.sin(np.pi * s ** 0.88) ** 0.62 - skew
    lo = cant + (p['lo'] - p['tilt']) * np.sin(np.pi * s ** 1.12) ** 0.70
    up = np.maximum(up, lo + 0.6)
    for margin, sign in ((up, 1), (lo, -1)):
        base = len(V)
        far = np.where(end > 0, 26.0, 48.0) * sign
        # inner turn, margin edge, then sweep to the buried rim
        prof = [(0.0, -0.05), (0.0, 0.20), (0.05, 0.31), (0.12, 0.34), (0.36, 0.30), (0.70, 0.18), (1.0, -0.16)]
        for k, (w, rad) in enumerate(prof):
            ph = margin + (far - margin) * w
            if k == 0:
                ph = margin + sign * 1.0
            rr = EYE_R + np.where(end > 0, np.minimum(rad, -0.1), rad)
            V.extend((lid_dir(th, ph) * rr[:, None]).tolist())
        for j in range(LID_V - 1):
            for i in range(LID_U - 1):
                a = base + j * LID_U + i
                q = (a, a + 1, a + LID_U + 1, a + LID_U)
                F.append(q if sign > 0 else q[::-1])
    V = np.array(V)
    V[:, 0] *= side
    V += EYE * np.array([side, 1, 1])
    F = np.array(F)
    return V, F if side > 0 else F[:, ::-1]


# ───────────────────────────── eyebrows ─────────────────────────────
BROW_NEUTRAL = dict(pts=[(1.55, 2.75), (2.7, 3.35), (4.4, 3.95), (6.2, 3.7), (7.5, 2.7)])


def front_surface(x, z, field, f0=16.0, steps=40):
    """March along -f to find the front skin surface at (x, z), local face space."""
    f = np.full(len(x), f0)
    for _ in range(steps):
        f = f - np.clip(field(np.stack([x, f, z], 1)), -0.5, 1.5) * 0.7
    return f


def brows(p, side=1, n=11):
    """Heavy sculpted eyebrow: tapered hexagonal bar wrapped on the brow ridge."""
    c = curve(p['pts'], n)
    s = np.linspace(0, 1, n)
    size = p.get('size', 1.0)
    half = np.interp(s, [0, 0.12, 0.45, 0.8, 1], [0.40, 0.72, 0.66, 0.42, 0.10]) * size
    thick = np.interp(s, [0, 0.12, 0.5, 0.85, 1], [0.22, 0.55, 0.52, 0.32, 0.05]) * size ** 0.5
    t = np.gradient(c, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    nr = np.stack([-t[:, 1], t[:, 0]], 1)
    ring = [(-1.0, -0.35), (-0.92, 0.45), (-0.25, 1.0), (0.45, 0.9), (0.95, 0.35), (1.0, -0.35)]
    F = []
    m = len(ring)
    e = 0.15
    a = np.array([r[0] for r in ring])
    h = np.array([r[1] for r in ring])
    xz = (c[None] + nr[None] * (a[:, None] * half)[..., None]).reshape(-1, 2)
    d = np.concatenate([xz, xz + (e, 0), xz + (0, e)])
    if 'ridge' in p:   # the skin under a raised brow has moved with it: sample where it came from
        d[:, 1] -= mix(*p['ridge'], sstep(1.0, 6.5, d[:, 0])) * 0.62
    f, f1, f2 = front_surface(d[:, 0], d[:, 1], face_local).reshape(3, -1)
    N = np.stack([-(f1 - f) / e, np.ones(len(f)), -(f2 - f) / e], 1)
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    V = np.stack([xz[:, 0], f, xz[:, 1]], 1) + N * (h[:, None] * thick).reshape(-1)[:, None]
    V = V.reshape(m, n, 3).swapaxes(0, 1).reshape(-1, 3)
    for i in range(n - 1):
        for j in range(m - 1):
            a = i * m + j
            F.append((a, a + m, a + m + 1, a + 1))
    F.append((0, 1, 4, 5)); F.append((1, 2, 3, 4))
    e0 = (n - 1) * m
    F.append((e0 + 5, e0 + 4, e0 + 1, e0)); F.append((e0 + 4, e0 + 3, e0 + 2, e0 + 1))
    V = to_world(V * np.array([side, 1, 1]))
    F = np.array(F)
    return V, F if side > 0 else F[:, ::-1]


def head(P):
    """Complete head + neck field."""
    return smin(face(P), neck(P), 2.2)


HEAD_BOUNDS = ((-12.5, -14.5, 138.0), (12.5, 19.0, 184.5))
