"""Head sculpt: skull, planes of the face, nose, lips, ears, neck (agent 02).

Local face space: x = |side|, f measured from the head axis, z from the eye line (cm).
"""
from __future__ import annotations

import numpy as np

from char_mesh import around
from char_sdf import Loft, chain, curve, dist_polyline, ell, mix, plane, rot, seg, smax, smin, sstep, ssub, stroke, superell, tube

HEAD = np.array([0.0, 0.8, 162.5])
HS = 0.94                                # size of the head: face space is this much larger in the world
EYE_L = np.array([3.874, 8.739, 0.0])    # eyeball in face space
EYE = EYE_L * HS + HEAD                  # eyeball centre = eye bone (rig_spec.py), world cm
EYE_R = 2.54 * HS                        # world cm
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


JAW = Loft((0, 0, -14), (0, 0, 4), [
    # Lower face between the cheekbones and the chin; JAWLINE cuts it from below.
    (0.0, 6.7, 6.7, 11.0, 2.4, 2.3),
    (3.0, 7.45, 7.45, 11.7, 2.8, 2.35),
    (6.0, 8.00, 8.00, 11.3, 3.4, 2.5),
    (8.5, 8.15, 8.15, 11.1, 4.5, 2.6),
    (11.0, 8.30, 8.30, 10.9, 6.0, 2.55),
    (14.0, 8.35, 8.35, 10.6, 6.5, 2.65),
    (17.0, 8.1, 8.1, 10.6, 6.5, 2.6),
], cap=1.4)


def _smin(a, b, k):
    """`smin` with a blend radius that may change from point to point."""
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * h * k * (1 / 6.0)


def ear(x, q):
    """Ear in local face space: a cupped shell with rolled helix, forked antihelix, concha, tragus and lobe."""
    P = np.stack([x, q[:, 1], q[:, 2]], 1)
    R = rot(-8, 0, 0) @ rot(0, 0, 26)     # the rear edge stands off the head, the cup looks out and forward
    c = (9.3, -0.9, -1.25)
    L = (P - np.asarray(c, P.dtype)) @ R.astype(P.dtype)  # x = out of the ear plane, f, z
    taper = 1.0 + 0.060 * L[:, 2]
    r = np.sqrt((L[:, 1] / (1.95 * taper)) ** 2 + (L[:, 2] / 3.25) ** 2)
    body = smax((r - 1) * 1.9, np.abs(L[:, 0] - 0.62 * r ** 2) - 0.36, 0.45)
    body = smin(body, ell(L, (-0.85, 0.25, -0.4), (1.15, 1.40, 2.75)), 0.7)   # solid base behind the shell
    helix = curve([(0.15, 0.95, -0.35), (0.55, 1.45, 0.75), (0.85, 1.35, 2.15), (1.0, 0.1, 3.05), (1.02, -1.35, 2.35), (0.95, -1.85, 0.4), (0.72, -1.35, -1.5), (0.4, -0.35, -2.7)], 22)
    d, t = dist_polyline(L, helix)
    out = smin(body, d - np.interp(t, [0, 0.12, 0.45, 0.8, 1], [0.26, 0.42, 0.50, 0.42, 0.36]).astype(P.dtype), 0.28)
    anti = curve([(0.45, 0.25, 1.95), (0.62, -0.45, 1.05), (0.70, -0.85, 0.0), (0.62, -0.60, -1.15), (0.5, 0.25, -1.75)], 14)
    d, t = dist_polyline(L, anti)
    out = smin(out, d - np.interp(t, [0, 0.3, 1], [0.20, 0.34, 0.30]).astype(P.dtype), 0.30)
    out = ssub(out, ell(L, (0.80, 0.50, -0.35), (1.05, 0.72, 1.10)), 0.30)    # concha
    out = smin(out, ell(L, (0.42, 1.38, -0.70), (0.42, 0.46, 0.62)), 0.35)    # tragus
    out = smin(out, ell(L, (0.15, 0.30, -2.75), (0.55, 0.95, 0.92)), 0.55)    # lobe
    return out


def neck(P):
    """Neck column with sternomastoids, trapezius start and Adam's apple (world cm)."""
    x = np.sqrt(P[:, 0] ** 2 + 0.02)
    Q = np.stack([x, P[:, 1], P[:, 2]], 1)
    col = Loft((0, -1.2, 134), (0, 0.2, 158), [
        (0, 9.6, 9.6, 7.1, 8.3, 2.2), (6, 8.5, 8.5, 6.8, 7.9, 2.2), (12, 7.5, 7.5, 6.5, 7.4, 2.2),
        (18, 6.8, 6.8, 6.1, 7.5, 2.2), (24, 6.7, 6.7, 5.7, 7.8, 2.2)], cap=1)(Q)
    scm = tube(Q, [(5.6, -1.6, 160.0), (5.1, 1.6, 152.5), (3.7, 4.2, 146.0), (1.5, 5.4, 141.0)], [1.5, 1.65, 1.45, 1.1])
    d = smin(col, scm, 2.6)
    trap = tube(Q, [(3.6, -5.7, 160.0), (5.2, -5.1, 152.0), (8.3, -4.3, 143.5)], [1.5, 1.9, 2.5])
    d = smin(d, trap, 4.5)
    d = smin(d, tube(Q, [(5.2, -3.8, 161.0), (5.6, -3.5, 152.0), (6.4, -2.8, 145.0)], [1.5, 1.7, 1.8]), 3.0)      # no groove behind the ear
    return smin(d, ell(Q, (0, 5.7, 150.0), (1.1, 0.95, 1.8)), 1.6)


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
    z = Q[:, 2]
    d = SKULL(Q)
    # Temples pinch, the forehead slopes back.
    d = smax(d, plane(Q, (8.5, 7.6, 4.5), (0.84, 0.54, 0.05)), 2.0)
    d = smax(d, plane(Q, (0, 11.3, 6.5), (0, 0.95, 0.30)), 2.0)

    # Lower face: one clean volume, the cheekbone on its upper edge and a flat hollow under it.
    low = JAW(Q)
    zyg = tube(Q, [(4.5, 9.1, -3.0), (6.45, 6.95, -2.5), (7.45, 3.6, -1.4), (7.6, 0.5, -0.7)], [1.0, 1.10, 1.0, 0.8])
    low = smin(low, zyg, 4.0)
    low = low + 0.06 * np.exp(-(((Q[:, 0] - 6.0) / 1.9) ** 2 + ((Q[:, 1] - 7.6) / 2.8) ** 2 + ((z + 5.9) / 1.7) ** 2))
    low = smin(low, superell(Q, (0, 10.6, -10.7), (3.1, 1.75, 1.7), 2.8), 2.0)
    low = smin(low, ell(Q, (0, 9.0, -7.0), (4.0, 3.35, 3.5)), 2.2)          # muzzle
    d = smin(d, low, 1.6)
    # The jawline is a cut: from the corner under the ear down to the chin, rounder in front.
    d = -_smin(-d, -jawline(Q), mix(2.3, 2.6, sstep(5.0, 10.5, q[:, 1])))

    # Eye sockets, then the brow ridge overhanging them.
    d = ssub(d, ell(Q, (4.0, 12.7, -0.2), (2.75, 2.1, 1.8), rot(0, 6, 0)), 2.0)
    brow = tube(Q, [(0.0, 11.0, 2.9), (2.4, 11.35, 2.9), (5.0, 10.75, 3.3), (6.9, 8.8, 2.6), (7.3, 7.9, 0.4), (6.9, 7.7, -2.0)], [1.0, 1.2, 1.25, 1.1, 1.0, 1.0], 20)
    d = smin(d, brow, 2.8)
    # Lid mound: the ball pushes the soft tissue forward.
    E = Q - EYE_L.astype(P.dtype)
    r = np.linalg.norm(E, axis=1)
    er = EYE_R / HS
    d = _smin(d, r - (er + mix(0.28, 0.36, sstep(-0.5, 1.0, z))), mix(1.1, 2.0, sstep(-1.2, 1.0, z)))

    d = _smin(d, nose(Q), mix(1.9, 0.90, sstep(-0.9, -3.2, z)))
    d = ssub(d, ell(Q, (2.25, 12.1, -0.25), (0.62, 1.15, 0.95), rot(0, 0, 18)), 0.9)      # inner corner of the eye
    # Alar groove: where the wing meets the cheek.
    d = d + stroke(Q, [(1.55, 13.6, -2.3), (2.65, 12.5, -2.2), (3.15, 11.8, -3.4), (2.9, 11.7, -4.4)], 0.55, 0.12, 0.35)

    # Lips: two pads with their own edge, cupid's bow, fuller lower lip.
    for pts, rad in ((LIP_UP, (0.62, 0.60, 0.44, 0.16)), (LIP_LO, (0.70, 0.66, 0.46, 0.16))):
        d = smin(d, tube(Q, pts, rad), 0.30)
    # Philtrum, mentolabial fold, corner pits and the fold beside the mouth.
    d = d + stroke(Q, [(0, 12.9, -4.95), (0, 12.7, -5.9)], 0.38, 0.13, 0)
    d = d + stroke(Q, [(0, 12.0, -9.30), (1.6, 11.6, -9.15), (2.7, 10.9, -8.7)], 0.55, 0.42, 0)
    d = d + stroke(Q, [(3.05, 10.85, -7.15), (3.65, 10.45, -7.1)], 0.42, 0.24, 0)
    # The lips roll inwards where they meet.
    d = d + stroke(Q, [(0, 12.75, -7.15), (1.4, 12.5, -7.17), (2.3, 11.8, -7.2), (3.0, 10.95, -7.2)], 0.42, 0.42, 0)
    d = d + stroke(Q, [(2.9, 12.0, -4.4), (3.9, 11.0, -5.7), (4.5, 10.0, -7.4)], 0.7, 0.09, 0.3)
    return smin(d, ear(x, q), 1.2)


def jawline(Q):
    """Plane under the jaw, flat behind its corner."""
    f = Q[:, 1]
    run = 0.5 * (f + np.sqrt(f * f + 2.0))
    return -(Q[:, 2] + 7.0 + 0.46 * run) * 0.91


def nose(Q):
    """Bridge with soft sides, a round ball that hangs lower than the wings, and the two wings as cushions beside it."""
    d = Loft((0, 10.9, 3.4), (0, 12.9, -4.4), [
        (0.0, 0.95, 0.95, 0.7, 2.0, 2.1), (2.6, 0.95, 0.95, 1.00, 2.0, 2.1), (5.2, 1.15, 1.15, 1.60, 2.0, 2.1),
        (6.9, 1.35, 1.35, 1.90, 2.0, 2.1), (8.2, 1.1, 1.1, 1.4, 2.0, 2.0)], cap=0.8)(Q)
    d = smin(d, ell(Q, (0, 13.60, -3.25), (1.70, 1.70, 1.60)), 1.2)
    wing = ell(Q, (1.95, 12.25, -3.35), (1.10, 1.45, 1.25), rot(0, 0, -18))
    d = smin(d, wing, 0.75)
    return smin(d, seg(Q, (0, 13.0, -4.5), (0, 12.3, -5.0), 0.50, 0.60), 0.9)


# Centre lines of the two lips in the sculpt pose, from the middle to the corner.
LIP_UP = [(0.0, 12.34, -6.34), (0.85, 12.30, -6.25), (1.95, 11.75, -6.60), (3.02, 10.82, -7.10)]
LIP_LO = [(0.0, 12.24, -8.00), (1.1, 12.08, -7.96), (2.2, 11.50, -7.67), (3.02, 10.80, -7.20)]


def lip_edges(x):
    """Heights of the painted edge of the upper and of the lower lip: the crest of each pad's rim."""
    top = np.interp(x, [0, 0.30, 0.80, 1.4, 2.1, 2.7, 3.15], [-5.80, -5.76, -5.62, -5.78, -6.18, -6.66, -7.10])
    low = np.interp(x, [0, 0.6, 1.2, 1.8, 2.4, 2.8, 3.15], [-8.74, -8.71, -8.58, -8.31, -7.88, -7.52, -7.20])
    return top, low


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
    wide = np.where(th < 0, 38.0, 50.0)      # the skin of the nose closes over the inner end of the lids
    return np.where((E[:, 1] > 0) & (r < 4), (1 - np.sqrt((th / wide) ** 2 + (ph / high) ** 2)) * 1.4, -9.0)


def trim_nostril(P):
    """Nostril rim."""
    return -ell(_abs(P), (1.10, 12.80, -4.72), (0.36, 0.55, 0.36), rot(0, 20, 0))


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
LID_NEUTRAL = dict(up=15.5, upk=3.0, lo=-18.0, tilt=3.5, inner=-2.5)
LID_U = around(26)
# Across the lid: share of the way to the buried rim, height over the eyeball of the upper and of the lower lid (cm), lash line.
# The upper lid slides under its fold; the lower one is flush with the cheek.
LID_PROFILE = [(None, -0.05, -0.05, 1.0), (0.0, 0.10, 0.08, 1.0), (0.01, 0.22, 0.15, 1.0), (0.07, 0.30, 0.20, 1.0), (0.12, 0.25, 0.25, 0.06), (0.34, 0.20, 0.34, 0.0), (0.60, 0.08, 0.27, 0.0), (1.0, -0.16, -0.16, 0.0)]
LID_V = len(LID_PROFILE)
LID_LASH = np.outer([p[3] for p in LID_PROFILE], sstep(0.0, 0.22, np.linspace(0, 1, LID_U))).ravel()   # dark upper lid line, fading out at the tear duct


def lids(p, side=1):
    """Upper + lower lid shells for one eye. `up`/`lo` are the margin heights in degrees,
    `upk` slants the upper margin (positive = inner end lower = stern look)."""
    V, F = [], []
    s = 0.5 - 0.5 * np.cos(np.pi * np.linspace(0.04, 0.96, LID_U - 2))    # closer together at both corners
    s = (s - s[0]) / (s[-1] - s[0])
    th = np.concatenate([[-60], -47 + 94 * s, [60]])
    s = np.concatenate([[0], s, [1]])
    end = np.zeros(LID_U)
    end[[0, -1]] = 1
    bow = np.sin(np.pi * s) ** 0.62
    cant = p['inner'] + (p['tilt'] * 2) * s                      # canthus line, outer corner higher
    skew = p['upk'] * (0.5 - s) * 2 * bow
    up = cant + (p['up'] - p['tilt']) * np.sin(np.pi * s ** 0.88) ** 0.70 - skew
    lo = cant + (p['lo'] - p['tilt']) * np.sin(np.pi * s ** 1.16) ** 0.78
    up = np.maximum(up, lo + 0.6)
    for margin, sign in ((up, 1), (lo, -1)):
        base = len(V)
        far = np.where(end > 0, 26.0, 48.0) * sign
        # inner turn, margin edge, then sweep to the buried rim
        for w, high, low, _ in LID_PROFILE:
            ph = margin + sign * 1.0 if w is None else margin + (far - margin) * w
            rad = high if sign > 0 else low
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
    f = np.full(len(x), f0) if np.ndim(f0) == 0 else np.array(f0, float)
    for _ in range(steps):
        f = f - np.clip(field(np.stack([x, f, z], 1)), -0.5, 1.5) * 0.7
    return f


BROW_N, BROW_M = around(24), around(16)
# Half height and thickness along the brow: blunt cut inner end, full body, outer end drawn to a point.
BROW_HALF = ([0, 0.03, 0.12, 0.45, 0.70, 0.88, 1], [0.60, 0.645, 0.66, 0.64, 0.53, 0.30, 0.07])
BROW_THICK = ([0, 0.03, 0.12, 0.5, 0.8, 1], [0.25, 0.30, 0.31, 0.30, 0.23, 0.08])


def brow_grid():
    """Share along the brow of every ring, and the section: across (-1 lower edge, 1 upper) and height over the skin.

    Most of the section is its upper side: a low flat top with a crisp edge, where the strands are carved."""
    u = np.linspace(0, 1, BROW_N - 3)
    s = np.concatenate([[0, 0.012, 0.03], 0.03 + 0.97 * u[1:], [1.0]])
    top = BROW_M - 5
    a = np.concatenate([np.linspace(0, np.pi, top), np.pi + np.pi * np.linspace(0, 1, 7)[1:-1]])
    c, h = np.cos(a), np.sin(a)
    return s, -np.sign(c) * np.abs(c) ** 0.72, np.sign(h) * np.abs(h) ** 0.45


def brows(p, side=1, warp=None):
    """Solid eyebrow: one smooth closed bar lying on the brow ridge. `warp` moves sculpt points (face space, left side) as
    the expression moves the skin, so the bar always sits on the ridge it belongs to."""
    warp = warp or (lambda q: q)
    s, across, lift = brow_grid()
    c = curve(p['pts'], 60)
    t = np.linspace(0, 1, 60)
    c = np.stack([np.interp(s, t, c[:, i]) for i in (0, 1)], 1)
    d = np.gradient(np.stack([np.interp(t, t, v) for v in curve(p['pts'], 60).T], 1), axis=0)
    d = np.stack([np.interp(s, t, d[:, i]) for i in (0, 1)], 1)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    nr = np.stack([-d[:, 1], d[:, 0]], 1)
    size = p.get('size', 1.0)
    half = np.interp(s, *BROW_HALF) * size
    thick = np.interp(s, *BROW_THICK) * size ** 0.5
    xz = (c[:, None] + nr[:, None] * (half[:, None] * across[None])[..., None]).reshape(-1, 2)
    e = 0.15
    goal = np.concatenate([xz, xz + (e, 0), xz + (0, e)])
    src = goal.copy()
    f = front_surface(src[:, 0], src[:, 1], face_local, 15.0, 22)
    for _ in range(4):       # where on the sculpt is the skin that ends up under this point?
        f = front_surface(src[:, 0], src[:, 1], face_local, f, 5)
        skin = np.stack([src[:, 0], f, src[:, 1]], 1)
        now = warp(skin)
        src = src + (goal - now[:, [0, 2]])
    f, f1, f2 = now[:, 1].reshape(3, -1)
    N = np.stack([-(f1 - f) / e, np.ones(len(f)), -(f2 - f) / e], 1)
    N = N.reshape(len(s), -1, 3)
    N = N.mean(1, keepdims=True) * 0.4 + N * 0.6
    N /= np.linalg.norm(N, axis=2, keepdims=True)
    # Strands combed outwards and up, carved into the top as shallow grooves; the underside stays buried in the skin.
    comb = 0.5 + 0.5 * np.cos(2 * np.pi * (across[None] * 1.35 - s[:, None] * 3.2))
    high = np.where(lift > 0, lift * (1 - 0.48 * comb * sstep(0.02, 0.10, s)[:, None] * np.maximum(lift, 0)) * thick[:, None], np.maximum(lift, -0.9) * 0.55)
    V = np.stack([xz[:, 0], f, xz[:, 1]], 1).reshape(len(s), -1, 3) + N * high[..., None]
    n, m = len(s), BROW_M
    V = np.concatenate([V.reshape(-1, 3), V[[0, -1]].mean(1)])
    F = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(n - 1) for j in range(m)]
    F += [(n * m, (j + 1) % m, j, j) for j in range(m)]
    F += [(n * m + 1, (n - 1) * m + j, (n - 1) * m + (j + 1) % m, (n - 1) * m + (j + 1) % m) for j in range(m)]
    V = to_world(V * np.array([side, 1, 1]))
    F = np.array(F)
    return V, F if side < 0 else F[:, ::-1]


def head(P):
    """Complete head + neck field."""
    return smin(face(P), neck(P), 3.6)


HEAD_BOUNDS = ((-12.5, -14.5, 138.0), (12.5, 19.0, 184.5))
