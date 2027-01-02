"""Body sculpts: arms, hands, legs, shirt, shorts, socks, boots, gloves (agent 02).

All fields are for the character's left side (+x) unless they are centred garments.
"""
from __future__ import annotations

import numpy as np

import rig_spec
from char_head import neck
from char_sdf import (Loft, curve, dist_polyline, ell, mix, rot, seg, smax, smin, ssub, sstep,
                      stroke, superell, tube)


def bone(name):
    """Bone head/tail in body space centimetres."""
    h, t, _ = rig_spec._LEFT.get(name) or rig_spec._CENTRE[name]
    return np.array([h[0], -h[1], h[2]]) * 100, np.array([t[0], -t[1], t[2]]) * 100


SHO, ELB = bone('upperArm')
_, WRI = bone('foreArm')
_, KNU = bone('hand')
_, PIP = bone('fingers1')
_, TIP = bone('fingers2')
TH0, TH1 = bone('thumb')
HIP, KNEE = bone('upperLeg')
_, ANK = bone('lowerLeg')
_, BALL = bone('foot')
_, TOE = bone('toes')
FRONT = np.array([0, 1.0, 0])


def smin_at(a, b, k):
    """Smooth union whose radius changes from point to point."""
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * h * k * (1 / 6.0)


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


# ───────────────────────────── arm ─────────────────────────────
UPPER = Loft(SHO, ELB, [
    (-3, 5.6, 5.8, 6.0, 6.0), (5, 5.7, 5.5, 6.1, 6.0), (11, 5.4, 5.3, 6.1, 6.0), (16, 5.0, 5.05, 5.8, 5.8),
    (20.5, 4.6, 4.75, 5.1, 5.3), (25, 4.4, 4.6, 4.5, 4.7), (28.5, 4.35, 4.45, 4.2, 4.5), (33, 4.5, 4.4, 4.2, 4.5)], cap=1.5)
FORE = Loft(ELB, WRI, [
    (-6, 4.2, 4.4, 4.1, 4.5), (-1.5, 4.4, 4.4, 4.2, 4.5), (2, 4.9, 4.7, 4.7, 4.8), (6, 5.4, 5.0, 5.3, 5.0), (10, 5.1, 4.7, 5.2, 4.8),
    (15, 4.0, 3.75, 4.5, 4.2), (20, 3.0, 2.9, 3.75, 3.5), (24.5, 2.65, 2.5, 3.55, 3.35), (28, 2.6, 2.5, 3.5, 3.3)], cap=1.2)


def arm(P):
    """Bare arm: biceps in front, the two heads of the triceps behind, brachioradialis over the elbow, flexors inside."""
    d = mix(UPPER(P), FORE(P), sstep(-3.0, 3.0, (P - ELB) @ unit(UPPER.w + FORE.w)))
    w, u, fw, fu = UPPER.w, UPPER.u, FORE.w, FORE.u
    up = lambda t, out, fr: SHO + w * t + u * out + FRONT * fr
    fo = lambda t, out, fr: ELB + fw * t + fu * out + FRONT * fr
    d = smin(d, tube(P, [up(8, -0.4, 2.0), up(14.5, -0.9, 3.4), up(20, -0.5, 2.9), up(25.5, 0.2, 2.0)], [2.0, 3.2, 2.5, 1.2]), 1.5)
    d = smin(d, tube(P, [up(9, 2.0, -2.4), up(15, 2.3, -2.9), up(21.5, 1.4, -2.7)], [1.9, 2.7, 1.5]), 1.5)
    d = smin(d, tube(P, [up(11, -2.2, -2.4), up(17, -2.2, -2.9), up(23, -1.2, -2.5)], [1.8, 2.5, 1.4]), 1.5)
    d = smin(d, tube(P, [up(21, 2.3, 1.2), fo(2, 2.9, 1.7), fo(7.5, 2.4, 2.4), fo(15, 0.9, 2.2)], [1.2, 2.3, 2.45, 1.3]), 1.5)
    d = smin(d, tube(P, [fo(0.5, -2.4, 0.4), fo(6, -2.5, 0.6), fo(14, -1.0, 0.6)], [1.8, 2.5, 1.5]), 1.6)
    d = smin(d, tube(P, [fo(1.5, 1.8, -2.2), fo(7, 2.0, -2.3), fo(15, 1.0, -1.6)], [1.6, 2.4, 1.3]), 1.5)
    # The point of the elbow and the hollow in front of it.
    d = smin(d, ell(P, ELB - FRONT * 3.3 - w * 0.2, (1.6, 1.3, 1.7)), 1.6)
    d = d + stroke(P, [fo(-2.5, -1.6, 4.4), fo(0.2, -0.2, 4.6), fo(2.6, 0.6, 5.0)], 1.5, 0.45, 0.4)
    # Furrows: biceps against triceps on both sides, and between the two muscles that lift the hand.
    d = d + stroke(P, [up(13, 5.2, -0.3), up(18, 5.0, -0.2), up(23, 4.4, 0.0)], 1.1, 0.55, 0.45)
    d = d + stroke(P, [up(13, -5.2, 0.4), up(18, -5.0, 0.4), up(23, -4.4, 0.5)], 1.1, 0.50, 0.45)
    d = d + stroke(P, [fo(2.5, 5.2, -0.3), fo(8, 5.0, 0.0), fo(15, 3.4, 0.6)], 1.1, 0.55, 0.45)
    # Wrist bones.
    d = smin(d, ell(P, WRI - fw * 1.2 - FRONT * 2.5 + fu * 1.1, (1.0, 1.0, 1.0)), 1.0)
    d = smin(d, ell(P, WRI - fw * 1.0 + FRONT * 2.5 + fu * 0.3, (0.9, 1.0, 1.2)), 1.0)
    # Slimmer under the short sleeve, which hugs the arm closely on the lean build.
    return d + 0.8 * sstep(20.5, 17.0, (P - SHO) @ w)


ARM_AXIS = np.concatenate([[SHO + UPPER.w * t for t in (6.5, 10.5, 14.0, 16.8, 18.6, 20.1, 21.5, 22.9, 24.2, 25.4, 26.5)], [ELB],
                           [ELB + FORE.w * t for t in (1.1, 2.3, 3.6, 5.0, 6.5, 8.1, 9.8, 11.6, 13.4, 15.2, 17.0, 18.8, 20.5, 22.0, 23.2, 24.3)]])

# ───────────────────────────── hand ─────────────────────────────
HW = unit(KNU - WRI)
HV = unit(FRONT - HW * (FRONT @ HW))
HU = np.cross(HV, HW)
HU = HU if HU[0] > 0 else -HU   # back of the hand


def hp(a, b, c):
    """Hand point: a along the hand, b towards the index side, c towards the back of the hand."""
    return WRI + HW * a + HV * b + HU * c


HR = np.stack([HU, HV, HW], 1)  # columns: local axes


def finger_axis(b0, b1, reach, c0=0.35, curl=1.0):
    """Joint centres of a finger that follows the two finger bones (relaxed curl)."""
    d1, d2 = unit(PIP - KNU), unit(TIP - PIP)
    p0 = hp(9.4 + reach[0], b0, c0)
    p1 = p0 + unit(d1 - HU * 0.14 * max(curl - 1, 0)) * reach[1] + HV * (b1 - b0) * 0.5
    p2 = p1 + unit(mix(d1, d2, 0.9) - HU * (0.10 + 0.28 * max(curl - 1, 0)) * curl) * reach[2] + HV * (b1 - b0) * 0.3
    p3 = p2 + unit(d2 - HU * 0.32 * curl) * reach[3] + HV * (b1 - b0) * 0.2
    return [p0, p1, p2, p3]


FINGERS = [  # b at the knuckle, b at the tip, (knuckle offset, phalanx lengths), radius, curl: the little finger hangs the most bent
    (3.5, 5.2, (0.2, 4.9, 3.1, 1.9), 1.11, 1.25),
    (1.18, 1.65, (0.6, 5.4, 3.5, 2.0), 1.14, 1.55),
    (-1.14, -1.8, (0.2, 5.0, 3.3, 1.95), 1.09, 1.75),
    (-3.25, -5.0, (-0.7, 4.1, 2.6, 1.75), 0.97, 1.85),
]


def finger(P, b0, b1, reach, r, curl=1.0, extra=0.0):
    """Three phalanges: fuller at the joints, a pad under the tip, folds of skin over and under the joints."""
    p = finger_axis(b0, b1, reach, curl=curl)
    r = r + extra
    m01, m12 = (p[0] + p[1]) / 2, (p[1] + p[2]) / 2
    d = tube(P, [p[0], m01, p[1], m12, p[2], (p[2] + p[3]) / 2, p[3]], [r * 1.08, r * 0.97, r * 1.04, r * 0.92, r * 0.94, r * 0.90, r * 0.76], 20)
    d = smin(d, ell(P, p[1] + HU * 0.34 * r, (0.8 * r,) * 3), 0.6)
    d = smin(d, ell(P, p[2] + HU * 0.26 * r, (0.74 * r,) * 3), 0.5)
    for i in (1, 2):
        d = d + stroke(P, [p[i] - HU * r * 1.05 - HV * r, p[i] - HU * r * 1.05 + HV * r], 0.26, 0.13, 0)
    return d


def nail_seats():
    """Last joint (from, to), radius and back direction of the four fingers and the thumb."""
    seats = [(p[2], p[3], r, HU) for p, r in ((finger_axis(b0, b1, reach, curl=c), r) for b0, b1, reach, r, c in FINGERS)]
    return [*seats, (TH1, TH1 + unit(unit(TH1 - TH0) + HW * 0.25) * 2.6, 1.28, unit(HU * 0.75 + HV * 0.65))]


def nail_plates():
    """Outline grids (world cm) of the five nails, each lying on the finger: (points (5, 5, 3), back direction)."""
    out = []
    grow = lambda p: WRI + (p - WRI) * 1.065
    for a, b, r, back in nail_seats():
        w = unit(b - a)
        n = unit(back - w * (back @ w))
        side = np.cross(w, n)
        c = a + (b - a) * 0.86
        g = np.linspace(-1, 1, 5)
        X, Y = np.meshgrid(g, g, indexing='ij')
        # A square grid pressed into a rounded plate, squarer at the root than at the free edge.
        k = np.sqrt(1 - 0.5 * np.stack([Y, X]) ** 2 * 0.72)
        P = c + side * (X * k[0] * r * 0.66)[..., None] + w * (Y * k[1] * r * 0.84)[..., None] + n * r * 1.3
        out.append((grow(P.reshape(-1, 3)).reshape(5, 5, 3), n))
    return out


def hand(P):
    # Six percent over life size past the wrist: hands must read from the keeper's end.
    k = 1 + 0.065 * sstep(0.5, 5.0, (P - WRI) @ HW)
    skin, join = arm(P), sstep(2.2, -0.9, (P - WRI) @ FORE.w)
    P = WRI + (P - WRI) / k[:, None]
    palm = superell(P, hp(5.1, 0.1, 0.05), (1.85, 4.7, 5.8), 2.7, HR)
    # Taper towards the wrist, hollow palm, heel and thenar pads.
    q = (P - WRI) @ HR
    palm = palm + sstep(5.5, 0.0, q[:, 2]) * 0.55
    d = smin(palm, tube(P, [WRI - FORE.w * 3.5, WRI, hp(2.6, 0, 0)], [2.75, 2.75, 2.8]), 1.6)
    d = smin(d, tube(P, [hp(1.4, 2.0, -0.9), hp(3.6, 3.1, -1.0), hp(6.0, 3.3, -0.6)], [1.4, 1.75, 1.1]), 1.3)
    d = smin(d, tube(P, [hp(1.6, -2.4, -0.7), hp(5.0, -3.0, -0.7), hp(7.5, -2.9, -0.4)], [1.2, 1.45, 1.1]), 1.2)
    d = d + 0.42 * np.exp(-(((q[:, 1] + 0.1) / 1.9) ** 2 + ((q[:, 2] - 5.2) / 2.6) ** 2)) * (q[:, 0] < 0)
    # Knuckles and tendons on the back.
    for b0, b1, reach, r, _ in FINGERS:
        k = hp(9.2 + reach[0], b0, 1.0)
        d = smin(d, ell(P, k, (0.9, 0.9, 1.05), HR), 0.7)
        d = d - stroke(P, [hp(3.5, b0 * 0.45, 1.6), hp(8.6 + reach[0], b0 * 0.95, 1.6)], 0.45, 0.13, 0.3)
    for b in (2.3, 0.05, -2.15):   # hollows between the knuckles
        d = d + stroke(P, [hp(7.4, b * 0.9, 1.9), hp(10.2, b, 1.5)], 0.6, 0.10, 0.4)
    fs = None
    web = 0.02 + 1.3 * sstep(12.4, 10.2, (P - WRI) @ HW)
    for b0, b1, reach, r, c in FINGERS:
        f = finger(P, b0, b1, reach, r, c)
        # A soft web between neighbours at the knuckles, none further out.
        fs = f if fs is None else smin_at(fs, f, web)
    d = smin(d, fs, 0.55)
    # The last of the forearm is the forearm itself, so the two meshes meet in one surface.
    return mix(smin(d, thumb(P), 0.9), skin, join)


def thumb(P, k=1.0):
    """Two joints and a broad pad that leans back at the tip."""
    t = unit(TH1 - TH0)
    p0, p1 = TH0, TH1
    m = (p0 + p1) / 2 + HU * 0.25
    tip = p1 + unit(t + HW * 0.25) * 2.6
    d = tube(P, [hp(2.6, 2.4, -0.4), p0, m, p1, (p1 + tip) / 2, tip], [1.7 * k, 1.62 * k, 1.28 * k, 1.38 * k, 1.34 * k, 0.98 * k], 18)
    d = smin(d, ell(P, (p1 + tip) / 2 - HU * 0.55 - HV * 0.25, (0.95 * k,) * 3), 0.6)
    return d + stroke(P, [p1 + HU * 1.45 * k - t * 0.1 - HW * 0.9, p1 + HU * 1.45 * k - t * 0.1 + HW * 0.9], 0.28, 0.10, 0)


# ───────────────────────────── leg ─────────────────────────────
THIGH = Loft(HIP, KNEE, [
    (4, 9.0, 8.6, 9.6, 9.0), (12, 9.0, 8.5, 9.6, 9.0), (22, 8.3, 7.9, 9.2, 8.3), (29, 7.5, 7.3, 8.3, 7.4), (34, 6.7, 6.7, 7.2, 6.6),
    (38, 6.0, 6.1, 6.2, 5.9), (42, 5.6, 5.8, 5.5, 5.4), (48, 5.5, 5.7, 5.2, 5.5)], cap=1.5)
SHANK = Loft(KNEE, ANK, [
    (-6, 5.6, 5.8, 5.4, 5.3), (-1.5, 5.5, 5.7, 5.2, 5.3), (3, 5.4, 5.6, 5.0, 5.9), (8, 6.2, 6.2, 4.9, 7.4), (13, 6.7, 6.5, 4.8, 8.3),
    (20, 5.8, 5.5, 4.6, 7.0), (27, 4.3, 4.15, 4.0, 4.9), (33, 3.5, 3.5, 3.5, 3.95), (37, 3.3, 3.3, 3.4, 3.85), (42, 3.3, 3.35, 3.5, 4.1),
    (47, 3.3, 3.3, 3.5, 4.1)], cap=0.6)


def leg(P):
    """Bare leg from the hem of the shorts to under the sock."""
    d = mix(THIGH(P), SHANK(P), sstep(-4.0, 4.0, (P - KNEE) @ unit(THIGH.w + SHANK.w)))
    k = lambda x, f, z: KNEE + np.array([x, f, z])
    # Quadriceps: inner teardrop low, outer one higher, the long one in the middle; then kneecap, its tendon and the head of the shin.
    d = smin(d, tube(P, [k(-3.3, 1.6, 17), k(-3.6, 2.2, 10.5), k(-2.8, 2.6, 6)], [3.0, 3.1, 2.2]), 2.4)
    d = smin(d, tube(P, [k(3.3, 1.6, 19), k(3.5, 2.2, 13.0), k(2.8, 2.6, 8)], [3.0, 3.0, 2.2]), 2.4)
    d = smin(d, ell(P, k(0.0, 4.0, 0.4), (2.5, 2.3, 2.9)), 1.6)
    d = smin(d, tube(P, [k(0, 4.0, -2.5), k(0, 3.9, -5.0), k(0, 3.4, -9)], [1.5, 1.7, 1.3]), 2.0)
    for s in (-1, 1):   # the dimples beside the kneecap, and the hamstring tendons behind
        d = d + stroke(P, [k(2.6 * s, 4.7, 4.4), k(3.4 * s, 4.4, 1.0), k(2.9 * s, 4.6, -2.6)], 1.25, 0.42, 0.45)
        d = smin(d, tube(P, [k(4.0 * s, -3.4, 11), k(4.2 * s, -3.4, 4), k(3.9 * s, -2.4, -2)], [1.5, 1.2, 0.9]), 1.8)
    d = d + stroke(P, [k(0, -6.0, 6), k(0, -5.8, 0), k(0, -6.6, -4)], 1.7, 0.45, 0.35)
    # Slimmer under the shorts: the inner fold of the hem needs the room.
    return d + 0.9 * sstep(30.5, 27.0, (P - HIP) @ THIGH.w)


# Starts where the shorts already follow the thigh rigidly, so a raised leg never shows through the cloth.
LEG_AXIS = np.concatenate([[HIP + THIGH.w * t for t in (18, 22, 25.5, 28, 29.8, 31.4, 33.0, 34.5, 36.0, 37.4, 38.7, 39.9, 41.0)], [KNEE],
                           [KNEE + SHANK.w * t for t in (1.0, 2.0, 3.0, 4.0, 5.2, 7.0, 9.5)]])


# ───────────────────────────── sock ─────────────────────────────
SOCK_TOP = 4.3      # cm below the knee
SOCK_CUFF = 9.6     # end of the turned-down cuff


def sock(P):
    """Sock drawn over shin pad, calf, slim ankle and the foot down to inside the boot."""
    t, u, v = SHANK.coords(P)
    base = SHANK(P) - 0.5
    o = np.array([ANK[0], ANK[1], 0])
    foot = tube(P, [o + FT * f + np.array([0, 0, z]) for f, z in ((-2.3, 5.6), (1.5, 6.4), (5.0, 5.6), (9.0, 4.0))], [3.0, 3.2, 3.0, 2.4], 12)
    base = smin(base, foot, 2.6)
    # Shin pad: a flat plate under the cloth with a soft rim.
    pad = superell(P, KNEE + SHANK.w * 19.5 + FRONT * 2.0, (4.2, 3.3, 8.6), 3.4)
    d = smin(base, pad, 1.1)
    # The cuff is folded down: a soft roll on top, a clear lower edge.
    mid, half = (SOCK_TOP + SOCK_CUFF) / 2, (SOCK_CUFF - SOCK_TOP) / 2
    cuff = smax(base - 0.85 + 0.12 * np.abs((t - mid) / half) ** 3, np.abs(t - mid) - half, 0.9)
    d = smin(d, cuff, 0.25)
    # Cloth gathers above the boot in two soft rolls.
    a = np.arctan2(u, v)
    for t0, amp, ph in ((34.0, 0.42, 0.3), (37.4, 0.48, 2.0), (30.4, 0.22, 4.0)):
        d = d - amp * (0.7 + 0.3 * np.sin(a * 2 + ph)) * np.exp(-((t - t0 - 0.7 * np.sin(a + ph)) / 1.25) ** 2)
    return d


SOCK_AXIS = [KNEE + SHANK.w * t for t in (4.35, 4.9, 7.0, 8.9, 9.5, 9.8, 11.5, 15, 19.5, 24, 28, 31, 33.6, 36, 38.4, 41, 43.4, 45.4)]

# ───────────────────────────── shirt ─────────────────────────────
TORSO = Loft((0, -0.4, 84), (0, -0.4, 150), [
    (-5, 17.4, 17.4, 13.0, 14.0, 2.35), (0, 17.5, 17.5, 13.1, 14.1, 2.35), (5, 17.4, 17.4, 13.0, 14.0, 2.35), (10, 16.6, 16.6, 12.4, 13.0, 2.35),
    (16, 15.4, 15.4, 11.7, 11.5, 2.3), (22, 15.0, 15.0, 11.4, 10.9, 2.3), (28, 15.5, 15.5, 11.7, 11.2, 2.35), (35, 17.0, 17.0, 12.4, 12.2, 2.4),
    (42, 18.1, 18.1, 13.0, 13.0, 2.4), (48, 18.2, 18.2, 12.8, 13.2, 2.35), (53, 16.6, 16.6, 11.7, 12.9, 2.25),
    (57, 14.0, 14.0, 9.7, 11.5, 2.25), (61, 11.4, 11.4, 7.8, 9.9, 2.15), (64, 8.7, 8.7, 6.6, 8.2, 2.1), (67, 7.5, 7.5, 6.2, 7.2, 2.0)], cap=1.0)
SLEEVE = Loft(SHO - UPPER.w * 6, ELB, [
    (1.5, 0.6, 5.5, 5.2, 5.2, 2.0), (3.5, 2.0, 7.0, 6.9, 6.9, 2.0), (8, 4.6, 7.4, 7.7, 7.6, 2.05), (13, 5.9, 7.2, 7.7, 7.5, 2.1),
    (18, 6.2, 6.4, 7.2, 6.9, 2.15), (23, 6.0, 5.9, 6.6, 6.5, 2.1), (32, 5.5, 5.4, 5.8, 5.7, 2.05)], cap=2.0)
SLEEVE_LONG = [
    Loft(SHO - UPPER.w * 6, ELB, [
        (1.5, 0.6, 5.5, 5.2, 5.2, 2.0), (3.5, 2.0, 7.0, 6.9, 6.9, 2.0), (8, 4.6, 7.4, 7.7, 7.6, 2.05), (13, 6.0, 7.3, 7.8, 7.6, 2.1),
        (20, 6.5, 6.8, 7.4, 7.2, 2.2), (28, 6.3, 6.5, 6.5, 6.7, 2.2), (33.6, 6.0, 6.2, 6.1, 6.4, 2.2), (35.5, 6.0, 6.2, 6.1, 6.4, 2.2)], cap=2.0),
    Loft(ELB, WRI, [
        (-2, 6.0, 6.2, 6.1, 6.4, 2.2), (4, 6.8, 6.4, 6.7, 6.5, 2.2), (10, 6.5, 6.0, 6.5, 6.2, 2.2), (16, 5.5, 5.3, 5.7, 5.5, 2.2),
        (21, 4.6, 4.5, 5.0, 4.9, 2.2), (24.6, 4.1, 4.0, 4.6, 4.4, 2.2), (29, 4.1, 4.0, 4.6, 4.4, 2.2)], cap=0.5)]


def fold(x, y, pts, width, amp, taper=0.32):
    """One soft fold drawn on the unrolled cloth (cm): a round crest with a shallow hollow on both sides."""
    c = curve([(a, b, 0.0) for a, b in pts], 12)
    d, t = dist_polyline(np.stack([x, y, np.zeros_like(x)], 1), c)
    e = sstep(0, taper, t) * sstep(1, 1 - taper, t)
    return amp * e * (1.4 * np.exp(-(d / width) ** 2) - 0.45 * np.exp(-(d / (2.1 * width)) ** 2))


# Folds of the shirt on its unrolled half: cm round the body from the middle of the front (27 = flank, 53 = spine), height, width, amount.
# Each side has its own rhythm, so the shirt never looks mirrored.
SHIRT_FOLDS = {
    1: [([(28, 130), (21, 125.5), (14, 122), (7, 122.5)], 2.4, 1.15), ([(28, 122), (22, 114), (16, 108.5), (10, 107)], 2.7, 1.20),
        ([(33, 108), (22, 101.5), (12, 100.2), (3, 103)], 2.3, 1.20), ([(27, 135), (22, 132.5), (16, 132)], 1.7, 0.75),
        ([(27, 130), (34, 124), (41, 119.5), (48, 118)], 2.6, 1.15), ([(29, 109), (36, 103), (43, 101.5), (50, 104)], 2.4, 1.15)],
    -1: [([(28, 129), (21, 122.5), (14, 117.5), (8, 117)], 2.6, 1.25), ([(31, 113), (22, 105.5), (13, 103), (5, 105)], 2.5, 1.20),
         ([(28, 101), (19, 97), (10, 97.5)], 2.0, 0.80), ([(27, 134), (21.5, 131), (15, 129)], 1.8, 0.80),
         ([(28, 126), (34.5, 117.5), (41, 112), (47, 110.5)], 2.7, 1.20), ([(29, 104), (37, 99), (45, 99)], 2.3, 1.00)],
}


FOLD_GAIN = 1.45


def _torso_folds(P, side):
    """Few, broad folds: they fan out of the armpits, cross the waist and pile up softly above the hem."""
    s = 17.0 * np.arctan2(np.abs(P[:, 0]) / 17.5, (P[:, 1] + 0.4) / 12.5)
    return FOLD_GAIN * sum(fold(s, P[:, 2], pts, w, a) for pts, w, a in SHIRT_FOLDS[side])


def _sleeve_folds(P, long=False):
    d = np.zeros(len(P), P.dtype)
    u, w = UPPER.u, UPPER.w
    pt = lambda t, out, fr: SHO + w * t + u * out + FRONT * fr
    d += stroke(P, [pt(5, -7.5, 4), pt(8.5, -1, 8.2), pt(11, 5.5, 5.8)], 2.4, 0.55, 0.45, 12)
    d += stroke(P, [pt(5.5, -7.4, -4), pt(9, -1, -8.0), pt(11, 5.5, -5.8)], 2.4, 0.55, 0.45, 12)
    if long:
        d += stroke(P, [pt(11, -7.2, 3), pt(15, -1, 7.6), pt(18, 5, 5)], 1.7, 0.5, 0.45, 12)
        d += stroke(P, [pt(12, -7.0, -4), pt(16, 0, -7.6), pt(19, 5.5, -4)], 1.7, 0.5, 0.45, 12)
        fw, fu = FORE.w, FORE.u
        q = lambda t, out, fr: ELB + fw * t + fu * out + FRONT * fr
        for t0, a, k in ((-3.8, 0.75, 1), (0.0, 0.85, -1), (3.9, 0.65, 1), (17.0, 0.45, -1), (20.4, 0.55, 1)):
            r = 6.2 if t0 < 10 else 4.9
            d += stroke(P, [q(t0 + 0.6 * k, 0.4 * r, r * 0.8), q(t0, -r * 0.7, r * 0.7), q(t0 - 0.7 * k, -r, -0.1 * r), q(t0 + 0.4, -r * 0.4, -r * 0.9)], 1.35, a, 0.4, 12)
    return d


def _deltoid(Q):
    return superell(Q, SHO + np.array([2.4, 0.2, -4.9]), (6.9, 7.9, 8.0), 2.1, rot(0, -40, 0))


def sleeve(P):
    """The short left sleeve with its cuff, for what is worn round it."""
    d = smin(SLEEVE(P), _deltoid(P), 2.4) - _sleeve_folds(P, False) * 1.35
    return np.minimum(d, sleeve_cuff(P))


# A cuff rolled twice: where the two rolls lie along the upper arm, and half their width.
CUFF_END = 20.5
ROLLS = (16.55, 19.2)
ROLL = 1.38


def sleeve_cuff(Q):
    """Two fat rolls of cloth, one against the other."""
    t = (Q - SHO) @ UPPER.w
    d = CUFF(Q)
    a, b = (smax(d - 0.95, np.abs(t - c) - ROLL, 1.5) for c in ROLLS)
    return smin(a, b, 0.25)


def shirt(P, long=False):
    """Fitted football shirt: chest, shoulder blades and lats push through, a few soft folds, ribbed collar, rolled cuffs, hem."""
    x = np.sqrt(P[:, 0] ** 2 + 0.02)
    Q = np.stack([x, P[:, 1], P[:, 2]], 1).astype(P.dtype)
    left = P[:, 0] > 0
    d = TORSO(Q)
    # Pecs, lats, shoulder blades, and a trapezius that slopes from the neck to the shoulder.
    d = smin(d, superell(Q, (8.6, 6.9, 132.6), (9.2, 5.7, 7.0), 2.35, rot(8, 0, 9)), 4.5)
    d = smin(d, ell(Q, (13.1, -3.5, 126), (5.1, 7.4, 11.0), rot(0, 11, 0)), 3.5)
    d = smin(d, ell(Q, (8.8, -8.8, 132), (6.4, 4.8, 8.0)), 3.5)
    d = smin(d, tube(Q, [(4.5, -3.4, 148.4), (10.5, -2.8, 142.9), (17.5, -1.4, 138.9)], [3.7, 3.7, 4.0]), 4.0)
    # One line from the collar down to the point of the shoulder: nothing stands above it.
    line = np.interp(x, (0, 7, 9, 11, 13, 15, 17.5, 20, 24), (151, 149.6, 148.5, 147.2, 146.0, 144.9, 143.9, 143.3, 142.8))
    d = smax(d, (P[:, 2] - line - 0.10 * np.maximum(-P[:, 1] - 2, 0)) * 0.87, 2.2)
    d = d + stroke(Q, [(0, 13.2, 138), (0, 13.0, 130), (0, 12.4, 124)], 2.0, 0.55, 0.35)
    d = d + stroke(Q, [(0, -13.4, 137), (0, -12.4, 124), (0, -11.3, 108)], 2.2, 0.75, 0.35)
    # Abdomen and the small of the back barely show.
    d = d + 0.25 * np.exp(-((P[:, 2] - 121.5) / 3.0) ** 2) * sstep(4, 9, P[:, 1]) * sstep(15, 9, x)
    # Hem: wide soft waves and a fold of cloth with its seam.
    a = np.arctan2(P[:, 0], P[:, 1])
    k = sstep(100, 90, P[:, 2])
    d = d - k * (0.30 + 0.35 * np.sin(a * 4 + 0.6))
    low = np.where(x < 24, P[:, 2], 200.0)
    d = d - 0.22 * sstep(HEM + 2.6, HEM + 2.1, low) + 0.12 * np.exp(-((low - HEM - 2.55) / 0.35) ** 2)
    # Sleeves with deltoid.
    if long:
        sl = smin(SLEEVE_LONG[0](Q), SLEEVE_LONG[1](Q), 2.4)
    else:
        sl = SLEEVE(Q)
    sl = smin(sl, _deltoid(Q), 2.4)
    # An open crease in the armpit has cloth to give when the arm goes up.
    d = mix(smin(d, sl, 3.2), smin(d, sl, 5.0), sstep(134, 128, P[:, 2]))
    f = np.where(left, _torso_folds(P, 1), _torso_folds(P, -1))
    # The fan from the armpit belongs to the trunk, not to the sleeve; number and crest are printed on a stiff film where it dies out.
    f = f * sstep(23.0, 19.5, x) * (1 - 0.94 * sstep(13.5, 9.0, x) * sstep(108, 114, P[:, 2]))
    d = d - f - _sleeve_folds(Q, long) * (0.95 if long else 1.35)
    # Round the neck the cloth ends in a smooth slope under the ribbed collar, a ring of its own.
    near, h = neck(P) - 0.55, collar_height(P)
    d = smin(d, np.where(P[:, 2] > 134, smax(near - 0.55, np.abs(h + 3.9) - 3.1, 0.6), 9.0), 2.6)
    d = smax(d, np.where(P[:, 2] > 138, h + 0.95 - np.clip(0.5 * near, 0, 1.8), -9.0), 1.0)
    if long:
        t, _, _ = FORE.coords(Q)
        cuff = smax(FORE_CUFF(Q) - 0.25, np.abs(t - 22.9) - 1.7, 0.4)
        near = np.linalg.norm(Q - WRI.astype(Q.dtype), axis=1) < 12
    else:
        cuff = sleeve_cuff(Q)
        near = np.linalg.norm(Q - (SHO + UPPER.w * 18).astype(Q.dtype), axis=1) < 14
    return smin(d, np.where(near, cuff, 9.0), 0.3)


HEM = 89.7          # height of the hem of the shirt
def collar_height(P):
    """Height above the seam of the collar; the plane drops towards the throat."""
    return P[:, 2] - (147.5 - 0.33 * P[:, 1])


def _absx(P):
    return np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1)


def shirt_trims(long):
    """Hem, collar and cuff openings."""
    def hem(P):
        a = np.arctan2(P[:, 0], P[:, 1])
        return np.where((P[:, 2] < 100) & (np.abs(P[:, 0]) < 28), HEM + 0.4 * np.cos(a * 2) - P[:, 2], -9.0)

    def collar(P):
        return np.where(P[:, 2] > 138, 0.55 - neck(P), -9.0)

    def cuff(P):
        Q = _absx(P)
        if long:
            return np.where(np.linalg.norm(Q - WRI, axis=1) < 12, (Q - ELB) @ FORE.w - 24.2, -9.0)
        return np.where(np.linalg.norm(Q - (SHO + UPPER.w * 20), axis=1) < 14, (Q - SHO) @ UPPER.w - CUFF_END, -9.0)
    return [hem, collar, cuff]


# Section of the crew collar: distance to the skin of the neck and height over its seam, from under the cloth over the top to inside the skin.
COLLAR = [(0.60, -1.55), (0.74, -1.25), (0.78, -0.55), (0.76, 0.10), (0.66, 0.52), (0.46, 0.70), (0.20, 0.58), (-0.35, 0.10)]


def collar_ring(seg):
    """Rings (section, seg + 1, 3) of the collar; it follows `neck` at constant clearance, whatever its shape."""
    a = np.linspace(0, 2 * np.pi, seg + 1) + np.pi
    D = np.stack([np.sin(a), np.cos(a)], 1)
    out = []
    for o, h in COLLAR:
        lo, hi = np.full(len(a), 2.0), np.full(len(a), 16.0)
        for _ in range(24):
            r = (lo + hi) / 2
            P = np.stack([D[:, 0] * r, -0.6 + D[:, 1] * r, np.zeros(len(a))], 1)
            P[:, 2] = 147.5 - 0.33 * P[:, 1] + h
            ins = neck(P) < o
            lo, hi = np.where(ins, r, lo), np.where(ins, hi, r)
        out.append(P)
    return np.array(out)


# Rolled edges: 6 mm of cloth, then the inner face and a closing cap that hides the empty shell.
SHIRT_RIMS = {0: ([(0.22, 0.20), (0.14, 0.55), (-2.4, 0.95)], 1.5), 2: ([(0.22, 0.25), (0.10, 0.80), (-1.6, 1.15)], 0.8)}
CUFF = Loft(SHO, ELB, [(8, 6.6, 6.5, 7.1, 7.0, 2.2), (17, 5.85, 5.8, 6.55, 6.4, 2.1), (26, 5.2, 5.1, 5.6, 5.5, 2.05)], cap=0.1)
FORE_CUFF = Loft(ELB, WRI, [(14, 5.2, 5.0, 5.4, 5.2, 2.2), (21, 4.2, 4.1, 4.6, 4.5, 2.2), (30, 3.9, 3.8, 4.4, 4.2, 2.2)], cap=0.1)

# ───────────────────────────── shorts ─────────────────────────────
PELVIS = Loft((0, -0.5, 72), (0, -0.5, 100), [
    (0, 13, 13, 9.5, 10.5, 2.3), (6, 15.9, 15.9, 10.8, 12.2, 2.4), (13, 16.5, 16.5, 11.0, 12.6, 2.4), (20, 15.2, 15.2, 10.4, 11.3, 2.35),
    (28, 13.6, 13.6, 9.6, 9.8, 2.3)], cap=1.5)
SHORTLEG = Loft(HIP + np.array([0.6, 0, 0]), KNEE + np.array([1.4, 0.4, 0]), [
    (2, 5.8, 6.4, 8.2, 9.0, 2.3), (7, 7.2, 7.8, 9.9, 10.7, 2.3), (13, 8.6, 8.9, 10.7, 11.2, 2.3), (20, 9.4, 9.1, 10.7, 10.6, 2.25), (28.5, 10.1, 9.3, 10.5, 10.3, 2.2),
    (42, 10.8, 9.6, 10.6, 10.4, 2.2)], cap=0.3)
SHORTS_HEM = 28.6   # cm down the thigh

# Folds of the shorts on the unrolled leg: cm round the thigh from its front (positive = outside), cm down from the hip, width, amount.
SHORTS_FOLDS = {
    1: [([(-9, 13), (-3, 17), (-1.5, 27)], 1.9, 0.60), ([(8, 9), (9, 18), (8, 29)], 2.0, 0.55), ([(-9, 9.5), (-1, 11.5), (8, 10)], 1.8, 0.55),
        ([(17, 8), (17.5, 18), (19, 29)], 2.0, 0.55), ([(-22, 13), (-27, 18), (-28, 28)], 1.9, 0.60), ([(28, 12), (26.5, 20), (27.5, 29)], 1.9, 0.45)],
    -1: [([(-9, 14), (-2, 19), (1.5, 28)], 1.9, 0.60), ([(11, 8), (10, 18), (11.5, 29)], 2.0, 0.50), ([(-9, 10.5), (0, 13.5), (9, 12)], 1.8, 0.50),
         ([(20, 9), (19, 19), (20.5, 29)], 2.0, 0.55), ([(-22, 12), (-26, 18), (-30, 28)], 1.9, 0.60), ([(29, 13), (28, 20), (26, 29)], 1.9, 0.45)],
}


def shorts(P):
    """Shorts that drape over the thigh: vertical folds, centre seam, a stitched hem."""
    x = np.sqrt(P[:, 0] ** 2 + 0.02)
    Q = np.stack([x, P[:, 1], P[:, 2]], 1).astype(P.dtype)
    d = smin(PELVIS(Q), SHORTLEG(Q), 3.4)
    d = smin(d, ell(Q, (7.8, -7.0, 82.5), (7.2, 5.8, 6.8)), 3.5)
    t, u, v = SHORTLEG.coords(Q)
    a = np.arctan2(u, v)
    s = 10.0 * a
    f = np.where(P[:, 0] > 0, *(sum(fold(s, t, pts, w, k, 0.4) for pts, w, k in SHORTS_FOLDS[i]) for i in (1, -1)))
    d = d - f * sstep(0.5, 3.0, x)
    # The hem swings in wide waves.
    d = d - sstep(14, 28, t) * (0.10 + 0.28 * np.sin(a * 3 + 0.8 + (P[:, 0] > 0) * 1.3) + 0.14 * np.sin(a * 5 + 1.0))
    # Centre seam.
    d = d + stroke(Q, [(0, 11.0, 96), (0, 10.5, 82), (0, 5, 75.5)], 0.7, 0.35, 0.2) + stroke(Q, [(0, -12.0, 96), (0, -12.6, 84), (0, -6, 75.5)], 1.0, 0.5, 0.2)
    # Tucked in under the shirt hem so the two garments never fight.
    tuck = 0.9 * sstep(86.5, 90.0, P[:, 2])
    hem = np.where(P[:, 2] < 74, t, 0.0)
    return d - 0.24 * sstep(SHORTS_HEM - 2.5, SHORTS_HEM - 2.0, hem) + 0.14 * np.exp(-((hem - SHORTS_HEM + 2.45) / 0.35) ** 2) + tuck


def trim_waist(P):
    """The waistband is tucked under the shirt."""
    return P[:, 2] - 95.5


def trim_leg(P):
    Q = _absx(P)
    t, u, v = SHORTLEG.coords(Q)
    return np.where(P[:, 2] < 74, t - SHORTS_HEM + 0.3 * np.sin(np.arctan2(u, v) * 2 + 0.5), -9.0)


SHORTS_TRIMS = [trim_waist, trim_leg]
SHORTS_RIMS = {1: ([(0.22, 0.20), (0.14, 0.55), (-2.4, 0.95)], 1.2)}

SHORTS_BOUNDS = ((-24, -17, 52), (24, 16, 99))
SHIRT_BOUNDS = ((-46, -18, 84), (46, 17, 157))
SHIRT_LONG_BOUNDS = ((-60, -18, 84), (60, 17, 157))

# ───────────────────────────── boot ─────────────────────────────
FT = unit([TOE[0] - ANK[0], TOE[1] - ANK[1], 0])
FL = np.array([FT[1], -FT[0], 0])


def fp(l, f, z):
    """Foot point: l lateral (outer +), f forward from the ankle, z up from the ground."""
    return np.array([ANK[0], ANK[1], 0]) + FL * l + FT * f + np.array([0, 0, z])


FR = np.stack([FL, FT, np.array([0, 0, 1.0])], 1)
BOOT_SCALE = 1.06   # slightly oversized, like the hands
LACE_ROWS = (5.2, 6.9, 8.6, 10.3, 12.0, 13.5)


def boot_local(P):
    """Boot coordinates (lateral, forward, up) without toe spring, and the point they belong to before the spring."""
    o = np.array([ANK[0], ANK[1], 0], P.dtype)
    P = o + (P - o) / BOOT_SCALE
    q = (P - o) @ FR.astype(P.dtype)
    # Toe spring bends the whole boot, not only the sole.
    bend = 0.016 * np.maximum(q[:, 1] - 13, 0) ** 2
    lift = np.stack([np.zeros_like(bend), np.zeros_like(bend), bend], 1)
    return q - lift, P - lift


# Inner outline of the opening round the ankle: height, outside, inside, front, heel.
ANKLE = [(0, 3.85, 3.85, 6.0, 4.15, 2.15), (5, 3.85, 3.85, 6.0, 4.15, 2.15), (11, 3.9, 3.9, 6.0, 4.3, 2.15)]


def boot_opening(f):
    """Height of the collar along the foot: under the ankle bone, up at the heel tab and towards the tongue."""
    return 7.7 + 1.7 * sstep(-1.0, -5.2, f) + 1.5 * sstep(0.5, 5.5, f)


def eyestay(f):
    """Half the width of the lacing gap."""
    return np.interp(f, (4.0, 9.0, 13.6), (1.85, 1.55, 1.05))


def boot_parts(P):
    """Fields of the upper, sole unit, tongue, and ankle opening, plus boot-local coordinates."""
    q, P = boot_local(P)
    l, f, z = q.T

    def shell(Q, z):
        """Upper without its opening: a sleek continuous last, low toe box, the heel curved in above its cup."""
        last = Loft(fp(0, -9.4, 0), fp(0, 25, 0), [
            # f+9.4: lateral out, in, top(front of loft=z), bottom
            (0.0, 2.2, 2.2, 8.0, 1.6, 2.2), (1.4, 3.5, 3.5, 9.4, 1.6, 2.3), (4.5, 4.25, 4.25, 9.8, 1.6, 2.35), (9.5, 4.4, 4.35, 9.0, 1.6, 2.3),
            (13.5, 4.4, 4.3, 7.9, 1.6, 2.2), (18.0, 4.75, 4.5, 6.3, 1.6, 2.2), (23.0, 5.25, 4.65, 4.75, 1.6, 2.3), (27.5, 4.75, 4.3, 3.75, 1.6, 2.3),
            (30.8, 3.5, 3.4, 2.9, 1.6, 2.2), (32.9, 1.8, 1.8, 2.0, 1.6, 2.1)], front=(0, 0, 1), cap=1.2)(Q - np.array([0, 0, 1.6], P.dtype))
        heel = 8.1 - 0.060 * np.maximum(z - 3.2, 0) ** 2 + 0.030 * np.maximum(z - 7.6, 0) ** 2.6
        return last, smax(last, -f - heel, 1.4)

    last, upper = shell(P, z)
    zc = boot_opening(f)
    ankle = Loft(fp(0, -0.7, 4), fp(0, -0.7, 15), ANKLE, front=FT, cap=0.7)(P)
    # Above its cup the upper narrows to the padded edge (`boot_collar`), which lies on it.
    upper = smax(upper, ankle - 0.15 - 0.55 * np.maximum(zc - z, 0) - 60.0 * sstep(2.0, 7.0, f), 0.6)
    upper = smax(upper, z - zc + 0.30, 0.15)
    # Toe cap, heel counter and eyestays are second layers of leather.
    toe = smax(upper - 0.16, 16.6 - f - 0.10 * l * l, 0.2)
    counter = smax(smax(upper - 0.16, f + 2.6 - 0.55 * (z - 2.0), 0.2), z - 6.6, 0.2)
    gap = eyestay(f)
    lacing = smax(np.abs(l) - gap, smax(f - 13.6, 3.4 - f, 0.5), 0.6)
    stay = smax(upper - 0.18, smax(lacing - 1.35, 4.4 - z, 0.2), 0.2)
    upper = np.minimum(np.minimum(smin(upper, toe, 0.08), smin(upper, counter, 0.08)), smin(upper, stay, 0.08))
    upper = smax(upper, -smax(smax(lacing, -last - 0.55, 0.3), 3.6 - z, 0.3), 0.25)
    # Sole plate: the outline of the upper a little wider, thin, tucked in below.
    flat = P.copy()
    flat[:, 2] = 2.9
    sole = smax(shell(flat, np.full_like(z, 2.9))[1] - 0.16 + 0.35 * np.maximum(2.3 - z, 0), np.abs(z - 2.0) - 0.62 - 0.2 * sstep(2, -5, f), 0.35)
    # Tongue under the laces, standing up in front of the ankle.
    tongue = smax(last + 0.42, smax(np.abs(l) - gap - 0.5, smax(f - 13.9, 3.0 - f, 0.3), 0.4), 0.3)
    flap = Loft(fp(0, 7.6, 7.0), fp(0, 4.1, 12.4), [(0, 2.0, 2.0, 0.6, 1.0, 2.3), (3.5, 2.45, 2.45, 0.65, 0.8, 2.3), (5.2, 2.3, 2.3, 0.65, 0.75, 2.3), (6.4, 1.5, 1.5, 0.5, 0.6, 2.2)], front=FT, cap=0.9)(P)
    mouth = np.maximum(ankle + 0.40, 5.4 - z)
    return upper, sole, smin(tongue, flap, 0.8), mouth, q


def boot_piece(i):
    """Field of one piece: 0 upper, 1 sole, 2 tongue."""
    def f(P):
        upper, sole, tongue, mouth, _ = boot_parts(P)
        return (upper, sole, ssub(tongue, mouth, 0.3))[i]
    return f


def boot_hidden(i):
    """What another piece covers of piece `i` is not meshed: positive a little under that surface."""
    def f(P):
        z = boot_local(P)[0][:, 2]
        if i == 0:
            return 1.95 - z
        upper, _, _, mouth, _ = boot_parts(P)
        inside = -0.6 - upper
        return inside if i == 2 else np.minimum(inside, z - 2.15)
    return f


def boot_studs():
    """Ten conical studs: centre line from the plate to the ground (world cm) with the radius at both ends."""
    out = []
    for a, b in ((2.3, -5.6), (-2.3, -5.6), (2.3, -1.9), (-2.2, -1.9), (3.5, 9.2), (-2.6, 9.2), (3.9, 13.4), (-2.9, 13.4), (2.1, 17.4), (-1.8, 17.4)):
        lift = 0.016 * max(b - 13, 0) ** 2
        out.append((_boot_world(a, b, 1.65 + lift), _boot_world(a, b, 0.05 + lift * 0.6), 1.15, 0.62))
    return out


def boot(P):
    """The whole boot, for what lies on it."""
    upper, sole, tongue, mouth, _ = boot_parts(P)
    return np.minimum(np.minimum(upper, tongue), sole)


def _on_boot(p, n=60):
    """Drop points onto the boot from above."""
    for _ in range(n):
        p[:, 2] -= np.clip(boot(p) - 0.02, -0.5, 2) * 0.6
    return p


def _boot_world(l, f, z):
    o = np.array([ANK[0], ANK[1], 0])
    return o + (fp(l, f, z) - o) * BOOT_SCALE


def boot_eyelets():
    """Centre (world cm) of every eyelet, one list per side of the lacing."""
    return [_on_boot(np.array([_boot_world(s * (np.interp(f, (4.0, 13.6), (2.45, 1.65))), f, 15) for f in LACE_ROWS])) for s in (1, -1)]


def boot_laces():
    """Centre lines (world cm) of the crossed laces; the ends dive into the eyelets."""
    out = []
    A = boot_eyelets()
    for i in range(len(LACE_ROWS) - 1):
        for s in (0, 1):
            a, b = A[s][i], A[1 - s][i + 1]
            p = _on_boot(np.array([a + (b - a) * k + np.array([0, 0, 2.5]) for k in np.linspace(0, 1, 7)]))
            # One lace passes over the other, in turn; both are stretched over the gap.
            top = np.array([-0.10, 0.20, 0.34, 0.40, 0.34, 0.20, -0.10]) + (0.16 if s == i % 2 else 0.0) * np.array([0, 0, 0.7, 1, 0.7, 0, 0])
            line = a[2] + (b[2] - a[2]) * np.linspace(0, 1, 7)
            p[:, 2] = np.maximum(p[:, 2], line) + top
            out.append(p)
    return out


def boot_collar(n=31):
    """Centre line (world cm) of the padded edge of the opening, from one side of the tongue round the heel to the other."""
    out = []
    for a in np.linspace(0.52, 2 * np.pi - 0.52, n):
        r = 1 / ((abs(np.sin(a)) / ANKLE[1][1]) ** 2.15 + (abs(np.cos(a)) / (ANKLE[1][3] if np.cos(a) > 0 else ANKLE[1][4])) ** 2.15) ** (1 / 2.15)
        l, f = np.sin(a) * r, np.cos(a) * r - 0.7
        out.append(_boot_world(l, f, boot_opening(f) - 0.25))
    return np.array(out)


def boot_stitches():
    """Lines (world cm) along which the panels of the upper are sewn: toe cap, both eyestays, heel counter."""
    out = []
    for pts in ([(l, 16.2 - 0.10 * l * l, 9.0) for l in np.linspace(-4.6, 4.6, 15)],
                [(eyestay(f) + 1.35 + 0.04 * (f - 4) ** 1.2, f, 9.5) for f in np.linspace(4.2, 13.4, 11)] + [(l, 15.0 - 0.07 * l * l, 9.0) for l in np.linspace(1.9, -1.9, 6)]
                + [(-eyestay(f) - 1.35 - 0.04 * (f - 4) ** 1.2, f, 9.5) for f in np.linspace(13.4, 4.2, 11)]):
        out.append(_on_boot(np.array([_boot_world(*p) for p in pts])))
    for s in (1, -1):   # the counter climbs the side of the heel
        p = np.array([_boot_world(s * 7.0, f, z) for f, z in zip(np.linspace(2.6, -3.0, 10), 2.8 + 4.4 * np.linspace(0, 1, 10) ** 1.3)])
        for _ in range(60):
            p -= FL * s * (np.clip(boot(p) - 0.02, -0.5, 2) * 0.6)[:, None]
        out.append(p)
    return out


BOOT_BOUNDS = ((3.0, -14.0, -0.4), (21.5, 27.5, 15.5))
TRIM_WRIST = [lambda P: np.where(np.linalg.norm(P - WRI, axis=1) < 7, -1.4 - (P - WRI) @ FORE.w, -9.0)]


# ───────────────────────────── keeper glove ─────────────────────────────
GLOVE_FINGERS = [
    (4.45, 7.0, (0.6, 5.0, 3.6, 2.0), 1.98),
    (1.45, 2.3, (1.2, 5.5, 3.9, 2.1), 2.03),
    (-1.60, -2.6, (0.7, 5.1, 3.7, 2.0), 1.96),
    (-4.45, -7.2, (-0.6, 4.2, 3.1, 1.9), 1.80),
]


# Gauntlet that closes round the end of the sleeve.
GLOVE_WRIST = Loft(WRI - FORE.w * 9, WRI + FORE.w * 3, [(0, 5.9, 5.8, 6.1, 6.0, 2.2), (3.5, 5.45, 5.3, 5.8, 5.65, 2.2), (7.5, 4.9, 4.75, 5.35, 5.2, 2.25), (12, 4.3, 4.1, 5.1, 4.9, 2.3)], cap=0.5)


def glove(P):
    """Padded keeper glove without its strap."""
    q = (P - WRI) @ HR
    palm = superell(P, hp(5.6, 0.0, 0.15), (2.75, 6.1, 6.6), 2.9, HR)
    palm = palm + sstep(5, -1, q[:, 2]) * 0.7
    fs = None
    web = 0.05 + 1.2 * sstep(13.0, 10.5, (P - WRI) @ HW)
    for b0, b1, reach, r in GLOVE_FINGERS:
        p = finger_axis(b0, b1, reach, curl=0.55)
        f = tube(P, [p[0], (p[0] + p[1]) / 2, p[1], (p[1] + p[2]) / 2, p[2], p[3]], [r * 1.0, r, r * 0.99, r * 0.97, r * 0.95, r * 0.86], 18)
        # Two rolls of foam per finger: a flex line at each joint, on the back only.
        for c in (p[1], p[2]):
            f = f + stroke(P, [c + HU * r * 0.75 - HV * r * 1.1, c + HU * r * 1.12, c + HU * r * 0.75 + HV * r * 1.1], 0.55, 0.34, 0.25)
        fs = f if fs is None else smin_at(fs, f, web)
    d = smin(palm, fs, 0.8)
    t = unit(TH1 - TH0)
    th = tube(P, [hp(2.8, 3.2, -0.3), TH0 + HV * 0.8, (TH0 + TH1) / 2 + HV * 0.8, TH1 + HV * 0.8, TH1 + HV * 0.8 + unit(t + HW * 0.2) * 3.2], [2.2, 2.25, 2.0, 1.95, 1.65], 14)
    d = smin(d, th, 1.0)
    # Backhand: one large padded panel and a knuckle bar.
    d = smin(d, superell(P, hp(5.0, 0.0, 2.55), (0.95, 4.7, 2.9), 3.0, HR), 0.7)
    d = smin(d, superell(P, hp(9.6, 0.0, 2.35), (1.0, 5.6, 1.15), 2.8, HR), 0.7)
    return smin(d, GLOVE_WRIST(P), 1.2)


def trim_gauntlet(P):
    """Open end of the glove."""
    ts = (P - ELB) @ FORE.w
    return np.where(ts < 24, 19.2 - ts, -9.0)


GLOVE_RIMS = {0: ([(0.18, 0.36), (-1.6, 0.8)], 0.6)}


HAND_BOUNDS = ((45.0, -7.5, 80.0), (66.0, 13.5, 107.0))
GLOVE_BOUNDS = ((43.0, -11.0, 78.0), (69.0, 17.0, 109.5))
