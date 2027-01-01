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


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


# ───────────────────────────── arm ─────────────────────────────
UPPER = Loft(SHO, ELB, [
    (-3, 6.0, 6.0, 6.2, 6.2), (5, 6.0, 5.6, 6.4, 6.2), (11, 5.6, 5.4, 6.5, 6.2), (16, 5.3, 5.2, 6.5, 6.2),
    (21, 4.8, 4.9, 5.5, 5.4), (25, 4.5, 4.8, 4.7, 4.7), (28.5, 4.4, 4.7, 4.4, 4.6)], cap=1.5)
FORE = Loft(ELB, WRI, [
    (-1.5, 4.4, 4.4, 4.3, 4.6), (2, 5.5, 5.3, 5.2, 5.2), (6, 6.5, 5.8, 6.1, 5.6), (10, 6.0, 5.4, 5.9, 5.3),
    (15, 4.5, 4.2, 4.7, 4.4), (20, 3.2, 3.05, 3.8, 3.6), (24.5, 2.7, 2.55, 3.55, 3.35), (28, 2.6, 2.5, 3.55, 3.3)], cap=1.2)


def arm(P):
    d = smin(UPPER(P), FORE(P), 2.2)
    w = UPPER.w
    # Biceps / triceps bellies, brachioradialis ridge, elbow point.
    d = smin(d, tube(P, [SHO + w * 7 + FRONT * 2.0, SHO + w * 14 + FRONT * 3.0 - UPPER.u, SHO + w * 22 + FRONT * 1.6], [2.0, 3.1, 1.6]), 1.6)
    d = smin(d, tube(P, [ELB - w * 5 + UPPER.u * 1.8 + FRONT * 0.6, ELB + FORE.w * 3 + FORE.u * 2.2 + FRONT * 1.4, ELB + FORE.w * 12 + FORE.u * 1.2 + FRONT * 1.6], [1.6, 2.6, 1.5]), 1.8)
    d = smin(d, ell(P, ELB - FRONT * 3.0 - w * 0.3, (1.7, 1.5, 1.9)), 1.6)
    d = d + stroke(P, [ELB + FORE.w * 1.5 - FRONT * 3.6, ELB + FORE.w * 14 - FRONT * 2.6], 0.7, 0.22, 0.4)
    # Wrist bones.
    d = smin(d, ell(P, WRI - FORE.w * 1.2 - FRONT * 2.4 + FORE.u * 1.1, (1.0, 1.0, 1.0)), 1.0)
    # Slimmer under the short sleeve, which hugs the arm closely on the lean build.
    return d + 0.8 * sstep(20.5, 17.0, (P - SHO) @ w)


ARM_AXIS = np.concatenate([[SHO + UPPER.w * t for t in (6.5, 10.5, 14.5, 18.5, 22, 24.8, 26.6)], [ELB],
                           [ELB + FORE.w * t for t in (1.6, 3.8, 6.5, 10, 14, 18, 21, 23.1, 24.3)]])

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
    p1 = p0 + d1 * reach[1] + HV * (b1 - b0) * 0.5
    p2 = p1 + unit(mix(d1, d2, 0.9) - HU * 0.10 * curl) * reach[2] + HV * (b1 - b0) * 0.3
    p3 = p2 + unit(d2 - HU * 0.32 * curl) * reach[3] + HV * (b1 - b0) * 0.2
    return [p0, p1, p2, p3]


FINGERS = [  # b at the knuckle, b at the tip, (knuckle offset, phalanx lengths), radius
    (3.45, 4.9, (0.2, 4.9, 3.1, 1.8), 1.22),
    (1.17, 1.5, (0.6, 5.4, 3.5, 1.9), 1.27),
    (-1.12, -1.75, (0.2, 5.0, 3.3, 1.85), 1.21),
    (-3.2, -4.9, (-0.7, 4.1, 2.6, 1.7), 1.08),
]


def finger(P, b0, b1, reach, r, curl=1.0, extra=0.0):
    p = finger_axis(b0, b1, reach, curl=curl)
    r = r + extra
    m01, m12 = (p[0] + p[1]) / 2, (p[1] + p[2]) / 2
    d = tube(P, [p[0], m01, p[1], m12, p[2], p[3]], [r * 1.06, r * 0.98, r * 1.05, r * 0.93, r * 0.93, r * 0.80], 16)
    # Knuckle and pad definition.
    d = smin(d, ell(P, p[1] + HU * 0.32 * r, (0.8 * r,) * 3), 0.6)
    d = d + stroke(P, [p[1] - HU * r * 1.05 - HV * r, p[1] - HU * r * 1.05 + HV * r], 0.22, 0.12, 0)
    return d


def hand(P):
    # Six percent over life size past the wrist: hands must read from the keeper's end.
    k = 1 + 0.065 * sstep(0.5, 5.0, (P - WRI) @ HW)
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
    for b0, b1, reach, r in FINGERS:
        k = hp(9.2 + reach[0], b0, 1.0)
        d = smin(d, ell(P, k, (0.85, 0.85, 1.0), HR), 0.7)
        d = d - stroke(P, [hp(3.5, b0 * 0.45, 1.6), hp(8.6 + reach[0], b0 * 0.95, 1.6)], 0.34, 0.11, 0.3)
    fs = None
    for b0, b1, reach, r in FINGERS:
        f = finger(P, b0, b1, reach, r)
        fs = f if fs is None else np.minimum(fs, f)
    # Blend fingers with the palm only (never with each other).
    d = smin(d, fs, 0.55)
    return smin(d, thumb(P), 0.9)


def thumb(P, k=1.0):
    t = unit(TH1 - TH0)
    p0, p1 = TH0, TH1
    m = (p0 + p1) / 2 + HU * 0.25
    tip = p1 + unit(t + HW * 0.25) * 2.6
    d = tube(P, [hp(2.6, 2.4, -0.4), p0, m, p1, tip], [1.7 * k, 1.7 * k, 1.38 * k, 1.36 * k, 1.05 * k], 14)
    return d


# ───────────────────────────── leg ─────────────────────────────
THIGH = Loft(HIP, KNEE, [
    (4, 9.0, 8.6, 9.6, 9.0), (12, 9.0, 8.5, 9.7, 9.1), (22, 8.6, 8.2, 9.6, 8.6), (31, 7.7, 7.6, 8.5, 7.5),
    (37, 6.6, 6.7, 6.8, 6.3), (42, 5.8, 6.0, 5.7, 5.6), (44, 5.6, 5.8, 5.3, 5.4)], cap=1.5)
SHANK = Loft(KNEE, ANK, [
    (-1.5, 5.6, 5.8, 5.2, 5.4), (3, 5.6, 5.7, 5.1, 6.0), (8, 6.5, 6.4, 5.0, 7.7), (13, 6.9, 6.6, 4.9, 8.5),
    (20, 6.0, 5.6, 4.7, 7.2), (28, 4.4, 4.2, 4.1, 4.9), (36, 3.65, 3.65, 3.6, 4.0), (42, 3.7, 3.8, 3.7, 4.1)], cap=1.5)


def leg(P):
    d = smin(THIGH(P), SHANK(P), 2.4)
    # Kneecap plane, quadriceps teardrops, patellar tendon and tibial head.
    d = smin(d, superell(P, KNEE + (0.0, 4.7, 0.6), (2.5, 1.75, 2.8), 2.5), 1.4)
    d = smin(d, ell(P, KNEE + (-3.0, 2.2, 7.6), (2.7, 2.7, 4.6)), 2.0)
    d = smin(d, ell(P, KNEE + (3.0, 2.4, 10.0), (2.4, 2.5, 5.4)), 2.0)
    d = smin(d, ell(P, KNEE + (0.05, 4.2, -4.6), (1.5, 1.35, 2.2)), 1.4)
    d = d + stroke(P, [KNEE + (-2.9, 4.6, 3.0), KNEE + (-3.1, 4.8, 0), KNEE + (-2.4, 4.8, -2.8)], 0.7, 0.28, 0.3)
    d = d + stroke(P, [KNEE + (2.9, 4.6, 3.0), KNEE + (3.1, 4.8, 0), KNEE + (2.4, 4.8, -2.8)], 0.7, 0.28, 0.3)
    d = d + stroke(P, [KNEE + (0, 7.0, 4.0), KNEE + (0, 9.0, 13)], 0.9, 0.25, 0.3)
    # Slimmer under the shorts: the inner fold of the hem needs the room.
    return d + 0.9 * sstep(34.5, 30.5, (P - HIP) @ THIGH.w)


# Starts where the shorts already follow the thigh rigidly, so a raised leg never shows through the cloth.
LEG_AXIS = np.concatenate([[HIP + THIGH.w * t for t in (19, 24, 28.5, 32.5, 35.5, 38.5, 40.5)], [KNEE],
                           [KNEE + SHANK.w * t for t in (1.5, 3.5, 6, 9.5)]])


# ───────────────────────────── sock ─────────────────────────────
def sock(P):
    base = SHANK(P) - 0.55
    t, u, v = SHANK.coords(P)
    # Shin pad: a flat plate under the cloth with a soft rim.
    pad = superell(P, KNEE + SHANK.w * 19 + FRONT * 1.9, (4.1, 3.3, 9.5), 3.2)
    d = smin(base, pad, 1.4)
    # Turn-down cuff: a fat folded band below the knee.
    cuff = np.maximum(base - 0.95, np.abs(t - 7.6) - 2.5)
    cuff = smax(base - 0.75, np.abs(t - 7.6) - 2.3, 1.3)
    d = smin(d, cuff, 0.35)
    # Bunching above the ankle and at the calf.
    a = np.arctan2(u, v)
    for t0, amp, ph in ((33.5, 0.42, 0.3), (36.2, 0.5, 2.0), (30.6, 0.26, 4.0)):
        d = d - amp * (0.65 + 0.35 * np.sin(a * 2 + ph)) * np.exp(-((t - t0 - 0.6 * np.sin(a + ph)) / 0.95) ** 2)
    d = d - 0.10 * np.cos(np.clip((t - 7.6) / 2.4, -1, 1) * np.pi * 3.0) * (np.abs(t - 7.6) < 2.4)
    return d


SOCK_AXIS = [KNEE + SHANK.w * t for t in (4.7, 5.3, 6.3, 8.6, 9.7, 10.25, 11.2, 14, 18, 22, 26, 29.2, 31.2, 32.6, 34.0, 35.2, 36.6, 38.4, 41.0)]

# ───────────────────────────── shirt ─────────────────────────────
TORSO = Loft((0, -0.4, 84), (0, -0.4, 150), [
    (-5, 19.0, 19.0, 13.9, 15.0, 2.35), (0, 18.9, 18.9, 13.9, 15.0, 2.35), (6, 18.3, 18.3, 13.3, 14.5, 2.35), (12, 17.0, 17.0, 12.4, 12.9, 2.35),
    (19, 16.1, 16.1, 11.8, 11.5, 2.35), (26, 16.6, 16.6, 12.0, 11.5, 2.4), (34, 18.6, 18.6, 12.7, 12.5, 2.45),
    (41, 20.5, 20.5, 13.2, 13.2, 2.5), (47, 21.2, 21.2, 13.0, 13.4, 2.5), (52, 20.4, 20.4, 11.8, 13.1, 2.4),
    (57, 17.2, 17.2, 9.6, 11.6, 2.3), (61, 12.8, 12.8, 7.8, 10.0, 2.2), (64, 9.0, 9.0, 6.6, 8.2, 2.1), (67, 7.6, 7.6, 6.2, 7.2, 2.0)], cap=1.0)
SLEEVE = Loft(SHO - UPPER.w * 6, ELB, [
    (-4, 2.0, 2.0, 2.0, 2.0, 2.0), (-1, 4.8, 5.2, 5.4, 5.4, 2.1), (3, 6.9, 7.2, 7.6, 7.6, 2.2), (8, 8.0, 7.9, 8.5, 8.4, 2.3), (13, 7.9, 7.6, 8.2, 8.0, 2.3),
    (18, 6.7, 6.5, 7.3, 7.0, 2.2), (23, 6.0, 5.9, 6.8, 6.6, 2.1), (32, 5.5, 5.4, 5.8, 5.7, 2.05)], cap=2.0)
SLEEVE_LONG = [
    Loft(SHO - UPPER.w * 6, ELB, [
        (-4, 2.0, 2.0, 2.0, 2.0, 2.0), (-1, 4.8, 5.2, 5.4, 5.4, 2.1), (3, 6.9, 7.2, 7.6, 7.6, 2.2), (8, 7.9, 7.8, 8.4, 8.3, 2.3), (13, 7.9, 7.7, 8.2, 8.0, 2.3),
        (20, 7.2, 7.1, 7.8, 7.6, 2.2), (28, 6.5, 6.7, 6.7, 6.9, 2.2), (33.6, 6.2, 6.4, 6.3, 6.6, 2.2), (35.5, 6.1, 6.3, 6.2, 6.5, 2.2)], cap=2.0),
    Loft(ELB, WRI, [
        (-2, 6.1, 6.3, 6.2, 6.5, 2.2), (4, 7.1, 6.7, 6.9, 6.7, 2.2), (10, 6.8, 6.3, 6.7, 6.4, 2.2), (16, 5.6, 5.4, 5.8, 5.6, 2.2),
        (21, 4.6, 4.5, 5.0, 4.9, 2.2), (24.6, 4.1, 4.0, 4.6, 4.4, 2.2), (29, 4.1, 4.0, 4.6, 4.4, 2.2)], cap=0.5)]


def _torso_folds(P, side):
    """Fold strokes; each side has its own rhythm so the shirt never looks mirrored."""
    s = side
    X = lambda p: [(q[0] * s, q[1], q[2]) for q in p]
    d = np.zeros(len(P), P.dtype)
    S = lambda pts, w, a, tp=0.4, sh=0.85: stroke(P, X(pts), w, a, tp, 12, sh)
    if side > 0:
        d += S([(17.5, 5.5, 131), (13, 11.0, 125.5), (6, 12.4, 118)], 1.25, 0.95)
        d += S([(17.8, 4.5, 126.5), (13.5, 10.0, 118), (8, 11.6, 109)], 1.2, 0.80)
        d += S([(17.0, 3.0, 119), (14.0, 8.6, 110), (9.5, 11.0, 102)], 1.3, 0.75)
        d += S([(15.8, -2.0, 103.5), (14.0, 6.5, 100.5), (6.5, 11.3, 103)], 1.15, 1.05)
        d += S([(16.4, -3.0, 97.5), (14.8, 6.8, 95.0), (8.0, 11.6, 97.5)], 1.2, 0.95)
        d += S([(2.0, 12.6, 124), (3.4, 12.0, 114), (2.0, 11.6, 104)], 1.5, 0.42)
        d += S([(16.6, -6.0, 130), (12, -11.6, 121), (4, -12.2, 114)], 1.3, 0.95)
        d += S([(16.2, -4.5, 120), (12, -10.2, 109), (4, -11.6, 104)], 1.3, 0.85)
        d += S([(15.8, -4, 100), (10, -11.0, 97.5), (2, -12.4, 99.5)], 1.2, 0.95)
    else:
        d += S([(17.5, 5.5, 132.5), (12, 11.6, 128.5), (4, 12.9, 123)], 1.25, 0.85)
        d += S([(17.6, 4.0, 127), (13.0, 10.2, 121), (7, 11.9, 113.5)], 1.3, 0.95)
        d += S([(16.4, 2.0, 115), (13.5, 8.8, 107.5), (7.5, 11.2, 106)], 1.2, 0.85)
        d += S([(15.9, -1.0, 106.5), (14.0, 7.0, 102.5), (5.5, 11.4, 99.0)], 1.2, 1.0)
        d += S([(16.8, -2.0, 99.0), (15.0, 6.6, 94.0), (9.0, 11.4, 91.5)], 1.2, 0.85)
        d += S([(16.6, -6.0, 131), (11, -12.2, 124.5), (3, -12.8, 119)], 1.3, 0.85)
        d += S([(16.4, -5.0, 122), (12.5, -10.0, 113), (5, -11.2, 107)], 1.3, 0.95)
        d += S([(16.0, -4, 103), (11, -10.4, 101.0), (3, -11.9, 104)], 1.2, 0.95)
        d += S([(16.6, -3, 95.0), (12, -10.6, 92.5), (6, -12.6, 94)], 1.2, 0.8)
    return d


def _sleeve_folds(P, long=False):
    d = np.zeros(len(P), P.dtype)
    u, w = UPPER.u, UPPER.w
    pt = lambda t, out, fr: SHO + w * t + u * out + FRONT * fr
    d += stroke(P, [pt(5, -7.5, 4), pt(9, -1, 8.4), pt(13, 6, 5.5)], 1.1, 0.85, 0.35, 12, 0.85)
    d += stroke(P, [pt(9, -7.6, 3), pt(13.5, -1.5, 8.0), pt(17, 5, 6)], 1.0, 0.65, 0.35, 12, 0.85)
    d += stroke(P, [pt(6, -7.4, -4), pt(10, -1, -8.4), pt(12, 6, -6)], 1.1, 0.8, 0.35, 12, 0.85)
    d += stroke(P, [pt(11, -7.0, -4), pt(15, 0, -8.0), pt(17.5, 6, -5)], 1.0, 0.55, 0.35, 12, 0.85)
    if long:
        fw, fu = FORE.w, FORE.u
        q = lambda t, out, fr: ELB + fw * t + fu * out + FRONT * fr
        for t0, a, k in ((-3.5, 0.9, 1), (-0.5, 1.05, -1), (2.6, 0.8, 1), (17.5, 0.6, -1), (20.4, 0.75, 1), (23.0, 0.6, -1)):
            r = 6.3 if t0 < 10 else 4.9
            d += stroke(P, [q(t0 + 0.6 * k, 0.4 * r, r * 0.8), q(t0, -r * 0.7, r * 0.7), q(t0 - 0.7 * k, -r, -0.1 * r), q(t0 + 0.4, -r * 0.4, -r * 0.9)], 0.95, a, 0.3, 12, 0.85)
        d += stroke(P, [q(4, 5.5, 3), q(10, 4.0, 5.4), q(16, 0, 5)], 1.1, 0.5, 0.4, 12, 0.85)
    return d


def _deltoid(Q):
    return superell(Q, SHO + np.array([2.7, 0.2, -1.6]), (8.1, 8.3, 8.8), 2.3, rot(0, -40, 0))


def sleeve(P):
    """The short left sleeve on its own, for what is worn round it."""
    return smin(SLEEVE(P), _deltoid(P), 2.4) - _sleeve_folds(P, False) * 0.85


def shirt(P, long=False):
    """Loose football shirt with anatomy pushing through and modelled folds."""
    x = np.sqrt(P[:, 0] ** 2 + 0.02)
    Q = np.stack([x, P[:, 1], P[:, 2]], 1).astype(P.dtype)
    left = P[:, 0] > 0
    d = TORSO(Q)
    # Pecs, lats, shoulder blades, trapezius.
    d = smin(d, superell(Q, (8.8, 6.9, 133.0), (9.8, 5.6, 7.2), 2.4, rot(8, 0, 9)), 5.0)
    d = smin(d, ell(Q, (14.8, -3.5, 126), (5.2, 7.4, 11.0), rot(0, 10, 0)), 3.0)
    d = smin(d, ell(Q, (9.2, -9.0, 132), (6.6, 4.8, 8.0)), 3.0)
    d = smin(d, tube(Q, [(4.5, -3.8, 149.8), (10.5, -3.0, 147.2), (17.5, -1.6, 143.4)], [4.0, 4.4, 5.2]), 5.0)
    d = d + stroke(Q, [(0, 13.4, 137), (0, 13.2, 127)], 1.3, 0.35, 0.3)
    d = d + stroke(Q, [(0, -13.6, 136), (0, -11.9, 112)], 1.6, 0.6, 0.3)
    # Hem flare in soft waves.
    a = np.arctan2(P[:, 0], P[:, 1])
    k = sstep(100, 86, P[:, 2])
    d = d - k * (0.35 + 0.55 * np.sin(a * 5 + 0.6) + 0.4 * np.sin(a * 8 + 2.1))
    # Sleeves with deltoid.
    if long:
        sl = smin(SLEEVE_LONG[0](Q), SLEEVE_LONG[1](Q), 2.4)
    else:
        sl = SLEEVE(Q)
    sl = smin(sl, _deltoid(Q), 2.4)
    # An open crease in the armpit has cloth to give when the arm goes up.
    d = mix(smin(d, sl, 3.2), smin(d, sl, 5.0), sstep(134, 128, P[:, 2]))
    f = np.where(left, _torso_folds(P, 1), _torso_folds(P, -1))
    # Name, number and crest are printed on a stiff film: a fold that runs in from the armpit dies out before it gets there.
    f = f * (1 - 0.94 * sstep(13.5, 9.5, x) * sstep(108, 113, P[:, 2]))
    f = f + _sleeve_folds(Q, long)
    d = d - f * 0.85
    # Folds need a valley next to the ridge: re-inflate slightly less where strokes meet.
    d = d + 0.18 * np.abs(f) ** 0.5 * (np.abs(f) < 0.15)
    # Crew collar: a ribbed band that follows the neck at constant clearance.
    h = collar_height(P)
    high = P[:, 2] > 138
    d = smax(d, np.where(high, h, -9.0), 0.8)
    band = smax(neck(P) - 1.05 - 0.42 * sstep(1.9, 1.5, np.abs(h - 0.1)), h - 5.0, 0.3)
    d = smin(d, np.where(high, band, 9.0), 0.6)
    # Sleeve cuffs: a raised double band.
    if long:
        t, _, _ = FORE.coords(Q)
        cuff = smax(FORE_CUFF(Q) - 0.25, np.abs(t - 22.9) - 1.7, 0.4)
        near = np.linalg.norm(Q - WRI.astype(Q.dtype), axis=1) < 12
    else:
        t, _, _ = UPPER.coords(Q)
        cuff = smax(CUFF(Q) - 0.62, np.abs(t - 20.2) - 2.0, 0.45)
        near = np.linalg.norm(Q - (SHO + UPPER.w * 20).astype(Q.dtype), axis=1) < 14
    return smin(d, np.where(near, cuff, 9.0), 0.3)


def collar_height(P):
    """Height above the seam of the collar; the plane drops towards the throat."""
    return P[:, 2] - (148.2 - 0.42 * P[:, 1])


def _absx(P):
    return np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1)


def shirt_trims(long):
    """Hem, collar and cuff openings."""
    def hem(P):
        a = np.arctan2(P[:, 0], P[:, 1])
        return np.where((P[:, 2] < 100) & (np.abs(P[:, 0]) < 28), 84.6 + 0.6 * np.cos(a * 2) - P[:, 2], -9.0)

    def collar(P):
        return np.where(P[:, 2] > 138, collar_height(P) - 1.45, -9.0)

    def cuff(P):
        Q = _absx(P)
        if long:
            return np.where(np.linalg.norm(Q - WRI, axis=1) < 12, (Q - ELB) @ FORE.w - 24.2, -9.0)
        return np.where(np.linalg.norm(Q - (SHO + UPPER.w * 20), axis=1) < 14, (Q - SHO) @ UPPER.w - 20.5, -9.0)
    return [hem, collar, cuff]


def on_neck(P):
    """Last ring of the collar: tucked just under the skin so there is never a gap."""
    c = np.array([0, -0.6, 0])
    r = (P - c) * np.array([1, 1, 0])
    r /= np.linalg.norm(r, axis=1, keepdims=True)
    Q = P - np.array([0, 0, 0.5])
    for _ in range(12):
        Q = Q - r * (neck(Q) + 0.35)[:, None] * 0.8
    return Q


# Rolled edges: 6 mm of cloth, then the inner face and a closing cap that hides the empty shell.
SHIRT_RIMS = {0: ([(0.20, 0.36), (-2.6, 0.75)], 1.5), 1: ([(0.18, 0.18), (0.14, 0.60), on_neck], None), 2: ([(0.18, 0.34), (-2.0, 0.70)], 0.8)}
CUFF = Loft(SHO, ELB, [(8, 6.8, 6.6, 7.1, 7.0, 2.2), (17, 5.9, 5.8, 6.7, 6.5, 2.1), (26, 5.2, 5.1, 5.6, 5.5, 2.05)], cap=0.1)
FORE_CUFF = Loft(ELB, WRI, [(14, 5.2, 5.0, 5.4, 5.2, 2.2), (21, 4.2, 4.1, 4.6, 4.5, 2.2), (30, 3.9, 3.8, 4.4, 4.2, 2.2)], cap=0.1)

# ───────────────────────────── shorts ─────────────────────────────
PELVIS = Loft((0, -0.5, 72), (0, -0.5, 100), [
    (0, 13, 13, 9.5, 10.5, 2.3), (6, 16.4, 16.4, 10.8, 12.4, 2.4), (13, 16.9, 16.9, 11.0, 12.8, 2.4), (20, 15.6, 15.6, 10.4, 11.4, 2.35),
    (28, 14.0, 14.0, 9.6, 9.8, 2.3)], cap=1.5)
SHORTLEG = Loft(HIP + np.array([0.6, 0, 0]), KNEE + np.array([1.4, 0.4, 0]), [
    (2, 5.8, 6.4, 8.2, 9.0, 2.3), (7, 7.2, 7.8, 9.9, 10.8, 2.3), (13, 8.9, 9.0, 11.0, 11.6, 2.35), (22, 9.7, 9.3, 11.2, 11.0, 2.35), (30, 9.9, 9.5, 11.1, 10.6, 2.3),
    (42, 10.1, 9.7, 11.1, 10.6, 2.3)], cap=0.3)


def shorts(P):
    x = np.sqrt(P[:, 0] ** 2 + 0.02)
    Q = np.stack([x, P[:, 1], P[:, 2]], 1).astype(P.dtype)
    d = smin(PELVIS(Q), SHORTLEG(Q), 3.2)
    d = smin(d, ell(Q, (8.0, -7.4, 82.5), (7.2, 6.0, 6.6)), 3.0)
    S = lambda pts, w, a, tp=0.35: stroke(Q, pts, w, a, tp, 12, 0.85)
    f = S([(2.0, 9.5, 80.5), (7, 11.6, 78), (15.5, 8.0, 80)], 1.2, 0.85)
    f += S([(2.0, 9.0, 77.5), (8, 11.3, 72.5), (17.0, 6.0, 71)], 1.25, 0.95)
    f += S([(3.0, 8.5, 74), (6.5, 11.0, 67), (9.0, 11.6, 60)], 1.3, 0.7)
    f += S([(18.0, 4.5, 84), (19.2, 3.8, 72), (19.4, 3.0, 60)], 1.5, 0.6)
    f += S([(18.0, -5, 80), (18.6, -4.6, 70), (17.6, -6.0, 60)], 1.4, 0.8)
    f += S([(2.4, -8.5, 77), (8, -12.6, 75), (15, -9.0, 78.5)], 1.2, 0.9)
    f += S([(3.0, -8.0, 73), (8, -11.4, 69), (13, -10.2, 61)], 1.3, 0.7)
    # Asymmetric accent so both legs differ.
    f = f * np.where(P[:, 0] > 0, 1.0, 0.8) + np.where(P[:, 0] < 0, S([(4.5, 10.5, 70), (11, 11.4, 64.5), (17.5, 7, 65)], 1.2, 0.8), S([(5, 11, 65.5), (12, 10.8, 68), (18.6, 5, 66)], 1.1, 0.5))
    t, u, v = SHORTLEG.coords(Q)
    a = np.arctan2(u, v)
    k = sstep(20, 33, t)
    d = d - k * (0.2 + 0.55 * np.sin(a * 4 + 0.8 + (P[:, 0] > 0) * 1.3) + 0.3 * np.sin(a * 7))
    d = d - f * 0.85
    # Centre seam, waistband.
    d = d + stroke(Q, [(0, 11.0, 96), (0, 10.5, 82), (0, 5, 75.5)], 0.7, 0.35, 0.2)
    # Hem band: a stitched double fold.
    # Tucked in under the shirt hem so the two garments never fight.
    tuck = 1.0 * sstep(82.0, 86.0, P[:, 2])
    return d - 0.18 * sstep(30.2, 30.7, t) * (P[:, 2] < 70) + tuck


def trim_waist(P):
    """The waistband is tucked under the shirt."""
    return P[:, 2] - 94.0


def trim_leg(P):
    Q = _absx(P)
    t, u, v = SHORTLEG.coords(Q)
    return np.where(P[:, 2] < 70, t - 33.0 + 0.35 * np.sin(np.arctan2(u, v) * 2 + 0.5), -9.0)


SHORTS_TRIMS = [trim_waist, trim_leg]
SHORTS_RIMS = {1: ([(0.20, 0.36), (-2.6, 0.75)], 1.2)}

SHORTS_BOUNDS = ((-24, -17, 52), (24, 16, 99))
SHIRT_BOUNDS = ((-46, -18, 80), (46, 17, 157))
SHIRT_LONG_BOUNDS = ((-60, -18, 80), (60, 17, 157))

# ───────────────────────────── boot ─────────────────────────────
FT = unit([TOE[0] - ANK[0], TOE[1] - ANK[1], 0])
FL = np.array([FT[1], -FT[0], 0])


def fp(l, f, z):
    """Foot point: l lateral (outer +), f forward from the ankle, z up from the ground."""
    return np.array([ANK[0], ANK[1], 0]) + FL * l + FT * f + np.array([0, 0, z])


FR = np.stack([FL, FT, np.array([0, 0, 1.0])], 1)
SOLE_OUT = [(-0.1, -4.8, 4.25), (0.3, 1.2, 4.1), (0.55, 6.8, 4.2), (0.75, 13.2, 6.0), (0.25, 17.8, 5.5), (-0.2, 20.8, 4.1)]


BOOT_SCALE = 1.06   # slightly oversized, like the hands


def boot_parts(P):
    """Fields of the upper, sole unit, tongue + collar and ankle opening, plus boot-local coordinates."""
    o = np.array([ANK[0], ANK[1], 0], P.dtype)
    P = o + (P - o) / BOOT_SCALE
    q = (P - o) @ FR.astype(P.dtype)
    # Toe spring bends the whole boot, not only the sole.
    bend = 0.016 * np.maximum(q[:, 1] - 13, 0) ** 2
    lift = np.stack([np.zeros_like(bend), np.zeros_like(bend), bend], 1)
    q, P = q - lift, P - lift
    l, f, z = q.T
    pl = np.stack([l, f], 1)

    def outline(grow):
        out = None
        pts = np.array([(a, b, r) for a, b, r in SOLE_OUT])
        c = curve(pts, 16)
        d, t = dist_polyline(np.concatenate([pl, np.zeros((len(pl), 1), P.dtype)], 1), np.concatenate([c[:, :2], np.zeros((16, 1))], 1))
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c[:, :2], axis=0), axis=1))])
        out = d - np.interp(t, L / L[-1], c[:, 2]) - grow
        return out

    # Upper: a continuous last, high instep, squared toe box.
    last = Loft(fp(0, -9.4, 0), fp(0, 25, 0), [
        # f+9.4: lateral out, in, top(front of loft=z), bottom
        (0.0, 1.8, 1.8, 6.0, 1.0, 2.2), (1.4, 3.7, 3.7, 8.4, 1.0, 2.3), (4.5, 4.5, 4.5, 10.4, 1.0, 2.4), (9.5, 4.6, 4.6, 10.9, 1.0, 2.35),
        (13.5, 4.65, 4.6, 9.6, 1.0, 2.3), (18.0, 5.0, 4.9, 7.8, 1.0, 2.35), (23.0, 5.7, 5.1, 6.3, 1.0, 2.5), (27.5, 5.2, 4.8, 5.2, 1.0, 2.5),
        (31.0, 3.9, 3.9, 4.1, 1.0, 2.35), (32.8, 1.9, 1.9, 2.9, 1.0, 2.2)], front=(0, 0, 1), cap=1.2)(P - np.array([0, 0, 1.6], P.dtype))
    upper = smax(last, 1.7 - z, 0.5)
    ankle = Loft(fp(0, 0.0, 8), fp(0, -0.4, 16.5), [(0, 4.6, 4.6, 5.4, 5.0, 2.2), (5, 4.6, 4.6, 5.0, 5.0, 2.2), (8.5, 4.8, 4.8, 5.2, 5.2, 2.2)], front=FT, cap=0.7)(P)
    upper = smin(upper, smax(ankle, z - 14.6, 0.4), 1.8)
    upper = smin(upper, superell(P, fp(0, -5.6, 5.4), (4.15, 3.9, 3.7), 2.6, FR), 0.9)
    toe = smax(upper - 0.28, 17.6 - f - 0.10 * l * l + 0.9, 0.25)  # toe cap layer
    upper = smin(upper, smax(toe, z - 6.5, 0.3), 0.3)
    # Sole unit with heel lift and toe spring.
    zb = z
    sole = smax(outline(0.35), np.abs(zb - 2.15) - 0.85 - 0.25 * sstep(2, -5, f), 0.45)
    welt = smax(outline(0.12), np.abs(zb - 3.05) - 0.55, 0.3)
    sole = np.minimum(sole, welt)
    studs = None
    for a, b in ((2.9, -5.8), (-2.7, -5.8), (2.7, -2.0), (-2.4, -2.0), (4.0, 9.6), (-2.9, 9.6), (4.6, 13.6), (-3.4, 13.6), (2.4, 17.6), (-2.0, 17.6)):
        s = seg(P, fp(a, b, 1.6), fp(a, b, 0.55), 1.12, 0.60)
        studs = s if studs is None else np.minimum(studs, s)
    studs = smax(studs, 0.05 - z, 0.15)
    sole = smin(sole, studs, 0.35)
    # Tongue and padded collar.
    tongue = Loft(fp(0, 6.4, 8.6), fp(0, 4.0, 16.2), [(0, 2.5, 2.5, 0.9, 1.2, 2.6), (5, 2.9, 2.9, 0.9, 1.1, 2.8), (8, 2.5, 2.5, 0.7, 0.9, 2.6)], front=FT, cap=0.5)(P)
    collar = smax(np.abs(ankle) - 0.55, np.abs(z - 14.3) - 1.0, 0.5)
    mouth = np.maximum(ankle + 0.5, 12.2 - z)
    return upper, sole, np.minimum(tongue, collar), mouth, q


def boot(P):
    upper, sole, tongue, mouth, _ = boot_parts(P)
    d = smin(upper, tongue, 0.3)
    d = ssub(d, mouth, 0.3)
    return smin(d, sole, 0.12)


def boot_laces():
    """Centre lines (world cm) of four crossed laces, dropped onto the instep; the ends dive into the upper."""
    o = np.array([ANK[0], ANK[1], 0])
    out = []
    for i, ff in enumerate((5.6, 7.8, 10.0, 12.2)):
        slant = 0.45 if i % 2 else -0.45
        w = 2.35 - 0.12 * i
        p = o + (np.array([fp(l, ff + slant * l / w, 21) for l in np.linspace(-w, w, 7)]) - o) * BOOT_SCALE
        for _ in range(80):
            p[:, 2] -= np.clip(boot(p) - 0.02, -0.5, 2) * 0.6
        p[:, 2] += np.array([-0.45, 0.12, 0.30, 0.34, 0.30, 0.12, -0.45])
        out.append(p)
    return out


def boot_seams(P):
    """Scalar fields whose zero sets are the seams: (sole, tongue/collar), positive inside the zone."""
    upper, sole, tongue, _, _ = boot_parts(P)
    return np.minimum(upper, 9) - sole, np.minimum(upper, sole) - tongue


BOOT_BOUNDS = ((3.0, -14.0, -0.4), (21.5, 27.5, 19.5))
TRIM_WRIST = [lambda P: np.where(np.linalg.norm(P - WRI, axis=1) < 7, -1.4 - (P - WRI) @ FORE.w, -9.0)]


# ───────────────────────────── keeper glove ─────────────────────────────
GLOVE_FINGERS = [
    (4.35, 6.9, (0.6, 5.0, 3.6, 2.0), 1.72),
    (1.40, 2.2, (1.2, 5.5, 3.9, 2.1), 1.76),
    (-1.55, -2.5, (0.7, 5.1, 3.7, 2.0), 1.70),
    (-4.35, -7.0, (-0.6, 4.2, 3.1, 1.9), 1.55),
]


# Flared gauntlet that swallows the sleeve.
GLOVE_WRIST = Loft(WRI - FORE.w * 9, WRI + FORE.w * 3, [(0, 6.3, 6.1, 6.6, 6.4, 2.3), (3.5, 6.0, 5.8, 6.3, 6.1, 2.3), (7.5, 5.0, 4.8, 5.4, 5.2, 2.3), (12, 4.2, 4.0, 5.0, 4.8, 2.4)], cap=0.5)


def glove(P):
    """Padded keeper glove without its strap."""
    q = (P - WRI) @ HR
    palm = superell(P, hp(5.6, 0.0, 0.15), (2.75, 6.1, 6.6), 2.9, HR)
    palm = palm + sstep(5, -1, q[:, 2]) * 0.7
    fs = None
    for b0, b1, reach, r in GLOVE_FINGERS:
        f = finger(P, b0, b1, reach, r, curl=0.55)
        p = finger_axis(b0, b1, reach, curl=0.55)
        # Segmented padding on the back of each finger roll.
        for k in (0.32, 0.72, 1.28, 1.78, 2.3):
            i = min(int(k), 2)
            c = p[i] + (p[i + 1] - p[i]) * (k - i)
            f = f + stroke(P, [c + HU * r * 0.9 - HV * r * 1.3, c + HU * r * 1.15, c + HU * r * 0.9 + HV * r * 1.3], 0.32, 0.30, 0)
        fs = f if fs is None else np.minimum(fs, f)
    d = smin(palm, fs, 0.8)
    t = unit(TH1 - TH0)
    th = tube(P, [hp(2.8, 3.2, -0.3), TH0 + HV * 0.8, (TH0 + TH1) / 2 + HV * 0.8, TH1 + HV * 0.8, TH1 + HV * 0.8 + unit(t + HW * 0.2) * 3.2], [2.0, 2.1, 1.85, 1.8, 1.5], 14)
    d = smin(d, th, 1.0)
    # Backhand armour: three raised pads and a knuckle bar.
    for b in (-3.4, 0.0, 3.4):
        d = smin(d, superell(P, hp(5.2, b, 2.65), (0.85, 1.55, 3.3), 3.0, HR), 0.35)
    d = smin(d, superell(P, hp(9.5, 0.0, 2.35), (0.95, 5.3, 1.0), 2.8, HR), 0.4)
    return smin(d, GLOVE_WRIST(P), 1.2)


def trim_gauntlet(P):
    """Open end of the glove."""
    ts = (P - ELB) @ FORE.w
    return np.where(ts < 24, 19.2 - ts, -9.0)


GLOVE_RIMS = {0: ([(0.18, 0.36), (-1.6, 0.8)], 0.6)}


HAND_BOUNDS = ((45.0, -7.5, 80.0), (66.0, 13.5, 107.0))
GLOVE_BOUNDS = ((43.0, -11.0, 78.0), (69.0, 17.0, 109.5))
