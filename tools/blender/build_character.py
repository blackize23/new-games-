"""Builds public/models/footballer.glb: every skinned part of the 11 METERS footballer (agent 02).

    /opt/bpyenv/bin/python tools/blender/build_character.py [--only a,b] [--cache DIR] [--out FILE]

Parts are sculpted in parallel worker processes (one per part) and cached as pickles, so a change
to one garment only re-sculpts that garment (`--only shirt_short`). See ARCHITECTURE.md for axes.
"""
from __future__ import annotations

import argparse
import os
import pickle
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ROOT = os.path.dirname(os.path.dirname(HERE))

import numpy as np  # noqa: E402

import char_body as B  # noqa: E402
import char_expr as X  # noqa: E402
import char_hair as HR  # noqa: E402
import char_head as H  # noqa: E402
from char_mesh import (Part, add_rims, bake_ao, both, curvature, cut_by_field, join, morph_normals, orient, resculpt,  # noqa: E402
                       ring_grid, sculpt, set_weights, split_by_face, sweep, vertex_normals)
from char_sdf import gradient, mix, sstep  # noqa: E402


# ───────────────────────────── weights ─────────────────────────────
def head_weights(p):
    z = p.V[:, 2] + 0.5 * np.clip(p.V[:, 1] - 4, 0, 8)
    h = sstep(147.0, 154.5, z)
    c = sstep(146.5, 139.5, z)
    set_weights(p, {'head': h, 'chest': c, 'neck': np.clip(1 - h - c, 0, 1)}, 2)


def rigid(p, bone):
    p.W = {bone: np.ones(len(p.V))}


def arm_split(P, s='_L'):
    """Elbow and wrist blending along the limb."""
    te = (P - B.ELB) @ B.unit(B.UPPER.w + B.FORE.w)
    e = sstep(-3.6, 3.6, te)
    tw = (P - B.WRI) @ B.unit(B.FORE.w + B.HW)
    h = sstep(-2.6, 1.8, tw)
    return {'upperArm' + s: 1 - e, 'foreArm' + s: e * (1 - h), 'hand' + s: e * h}


def finger_weights(P, s='_L'):
    q = (P - B.WRI) @ B.HR
    f1 = sstep(-1.3, 1.5, (P - B.KNU) @ B.unit(B.HW + B.unit(B.PIP - B.KNU)) + 0.12 * np.abs(q[:, 1] - 1.0))
    f2 = sstep(-1.0, 1.0, (P - B.PIP) @ B.unit(B.unit(B.PIP - B.KNU) + B.unit(B.TIP - B.PIP)) + 0.10 * np.abs(q[:, 1] - 1.0))
    # thumb region: closer to the thumb axis than to the palm
    from char_sdf import dist_polyline
    t = B.unit(B.TH1 - B.TH0)
    d, _ = dist_polyline(P, np.array([B.TH0, B.TH1 + t * 4]))
    along = (P - B.TH0) @ t
    side = q[:, 1] - 2.6 - 0.10 * q[:, 2]
    th = sstep(-1.6, 1.6, along) * sstep(-0.6, 1.4, side) * sstep(4.2, 2.6, d) * sstep(9.6, 8.0, q[:, 2])
    return f1, f2, th


def hand_weights(p):
    w = arm_split(p.V)
    f1, f2, th = finger_weights(p.V)
    h = w['hand_L']
    f1 = f1 * (1 - th)
    w.update({'hand_L': h * (1 - np.maximum(f1, th)), 'fingers1_L': h * f1 * (1 - f2), 'fingers2_L': h * f1 * f2, 'thumb_L': h * th})
    set_weights(p, w, 1)


def torso_weights(P, sleeves):
    """Shirt: spine chain by height, geodesically smoothed shoulders."""
    z = P[:, 2]
    hips = 1 - sstep(94.0, 108.0, z)
    chest = sstep(108.0, 126.0, z)
    W = {'hips': hips, 'spine': np.clip(1 - hips - chest, 0, 1), 'chest': chest}
    for s, sg in (('_L', 1), ('_R', -1)):
        Q = P * np.array([sg, 1, 1])
        q = Q - B.SHO
        t = q @ B.UPPER.w
        d = np.linalg.norm(q - np.clip(t, 0, 40)[:, None] * B.UPPER.w, axis=1)
        # The forearm leaves the line of the upper arm: measure against both bones.
        e = Q - B.ELB
        d = np.minimum(d, np.linalg.norm(e - np.clip(e @ B.FORE.w, 0, 40)[:, None] * B.FORE.w, axis=1))
        m = B.unit(B.UPPER.w + np.array([1.0, 0, 0]))
        arm = sstep(-4.5, 5.0, q @ m) * sstep(12.5, 8.6, d) * (Q[:, 0] > 8)
        arm = np.where(sleeves < 0, arm * 0.25, arm)
        clav = sstep(3.0, 13.0, Q[:, 0]) * sstep(127.0, 139.0, z) * (1 - arm) * 0.85
        for k in ('hips', 'spine', 'chest'):
            W[k] = W[k] * (1 - arm) * (1 - clav * (Q[:, 0] > 0))
        fore = sstep(-3.8, 3.8, (Q - B.ELB) @ B.unit(B.UPPER.w + B.FORE.w)) * (arm > 0.5)
        hand = sstep(-2.6, 1.8, (Q - B.WRI) @ B.unit(B.FORE.w + B.HW)) * fore   # same split as the glove: nested layers move together
        W['upperArm' + s] = arm * (1 - fore)
        W['foreArm' + s] = arm * fore * (1 - hand)
        W['hand' + s] = arm * fore * hand
        W['clavicle' + s] = clav * (Q[:, 0] > 0)
        # Front of the hem rides up with the thigh.
        leg = 0.42 * sstep(97.0, 86.0, z) * sstep(2.0, 9.0, Q[:, 0]) * sstep(-6.0, 5.0, P[:, 1])
        for k in ('hips', 'spine'):
            W[k] = W[k] * (1 - leg)
        W['upperLeg' + s] = leg
    neck = 0.35 * sstep(144.5, 150.0, z)
    W['chest'] = W['chest'] * (1 - neck)
    W['neck'] = neck
    return W


def shorts_weights(P):
    W = {'hips': np.ones(len(P))}
    for s, sg in (('_L', 1), ('_R', -1)):
        Q = P * np.array([sg, 1, 1])
        t = (Q - B.HIP) @ B.THIGH.w
        # Shared cloth around the crotch, two independent tubes below it.
        lat = mix((Q[:, 0] > 0).astype(float), sstep(0.0, 5.0, Q[:, 0]), sstep(70.0, 77.0, P[:, 2]))
        # Buttocks follow less than the front.
        lo = np.where(P[:, 1] > 0, 0.0, 2.5)
        leg = sstep(0, 1, np.clip((t - lo) / 14.0, 0, 1)) * lat
        W['hips'] = W['hips'] * (1 - leg)
        W['upperLeg' + s] = leg
    return W


def knee_split(P):
    k = sstep(-4.2, 4.2, (P - B.KNEE) @ B.unit(B.THIGH.w + B.SHANK.w))
    return {'upperLeg_L': 1 - k, 'lowerLeg_L': k}


def ankle_split(P):
    q = P - B.ANK
    a = sstep(6.0, -1.0, q[:, 2] + 0.25 * np.clip(q[:, 1], -4, 8) * -1)
    toe = sstep(-1.8, 2.4, (P - B.BALL) @ B.FT)
    return {'lowerLeg_L': 1 - a, 'foot_L': a * (1 - toe), 'toes_L': a * toe}


# ───────────────────────────── builds ─────────────────────────────
def add_builds(p, lean, power):
    """Lean / power shape keys: radial offsets in cm given as per-vertex amounts."""
    P = p.V
    dirs = np.zeros_like(P)
    names = [b for b in p.W]
    W = {b: p.W[b] for b in names}
    limb = [('upperArm', B.SHO, B.UPPER.w), ('foreArm', B.ELB, B.FORE.w), ('upperLeg', B.HIP, B.THIGH.w), ('lowerLeg', B.KNEE, B.SHANK.w)]
    tot = np.zeros(len(P))
    for s, sg in (('_L', 1), ('_R', -1)):
        for nm, a, w in limb:
            b = W.get(nm + s)
            if b is None:
                continue
            m = np.array([sg, 1, 1])
            q = P - a * m
            r = q - (q @ (w * m))[:, None] * (w * m)
            r /= np.maximum(np.linalg.norm(r, axis=1, keepdims=True), 1e-6)
            dirs += r * b[:, None]
            tot += b
    rest = np.clip(1 - tot, 0, 1)
    r = P - np.array([0, -0.4, 0])
    r = r * np.array([1, 1, 0])
    r /= np.maximum(np.linalg.norm(r, axis=1, keepdims=True), 1e-6)
    dirs += r * rest[:, None]
    for k, f in (('build_lean', lean), ('build_power', power)):
        a = f(P) if callable(f) else np.full(len(P), float(f))
        p.morphs[k] = P + dirs * a[:, None]


# ───────────────────────────── UV atlas (fractions of the kit canvas) ─────────────────────────────
G = 0.006  # gutter
ATLAS = {
    'front': (0.00, 0.00, 0.36, 0.50), 'back': (0.36, 0.00, 0.72, 0.50),
    'sleeveL': (0.72, 0.00, 1.00, 0.25), 'sleeveR': (0.72, 0.25, 1.00, 0.50),
    'shortsFL': (0.00, 0.50, 0.25, 0.80), 'shortsFR': (0.25, 0.50, 0.50, 0.80),
    'shortsBL': (0.50, 0.50, 0.75, 0.80), 'shortsBR': (0.75, 0.50, 1.00, 0.80),
    'sock': (0.00, 0.80, 0.50, 1.00),
}


def to_atlas(name, u, v):
    """u to the viewer's right, v downwards, both 0..1 inside the island."""
    x0, y0, x1, y1 = ATLAS[name]
    u, v = np.clip(u, 0, 1), np.clip(v, 0, 1)
    return np.stack([x0 + G + u * (x1 - x0 - 2 * G), y0 + G + v * (y1 - y0 - 2 * G)], 1)


# ───────────────────────────── parts ─────────────────────────────
def make_head():
    def dens(V):
        """Relative linear resolution: 1 on the skull, up to 3 around lips, nostrils, eyes and ears."""
        q = H.to_face(V)
        x = np.abs(q[:, 0])
        a = np.stack([x, q[:, 1], q[:, 2]], 1)
        w = np.where(q[:, 1] > 2, 1.35, 0.85)
        eye = np.linalg.norm(a - H.EYE_L, axis=1)
        w = np.maximum(w, 1 + 1.3 * sstep(5.0, 3.0, eye))
        mo = np.sqrt((x / 3.7) ** 2 + ((q[:, 2] + 7.2) / 2.1) ** 2 + ((q[:, 1] - 11.4) / 2.6) ** 2)
        w = np.maximum(w, 1 + 2.1 * sstep(1.25, 0.6, mo))
        w = np.maximum(w, 1 + 1.7 * sstep(3.2, 1.6, np.linalg.norm(a - np.array([0.8, 13.6, -4.0]), axis=1)))
        w = np.maximum(w, 1 + 2.5 * sstep(4.8, 3.4, np.linalg.norm(a - np.array([9.3, -1, -1]), axis=1)) * (x > 8.3))
        w = np.where(q[:, 2] < -13.5, 0.8, w)
        return w

    V, F, N, loops = resculpt(H.head, H.HEAD_BOUNDS, 0.34, 3700, dens, True, 0.10, H.TRIMS, limit=0.25, fine=0.13, soft=0.10, anchors=[H.mouth_corner()])
    # A pinched corner of the eye socket can face inwards: the field knows better.
    G, _ = gradient(H.head, V, 0.10)
    N = np.where(((N * G).sum(1) < 0)[:, None], G, N)
    V, F, N, _ = add_rims(V, F, N, loops, H.TRIMS, H.RIMS)
    # Lips, scalp and mouth-cavity masks from the sculpt pose.
    q = H.to_face(V)
    x = np.abs(q[:, 0])
    z = q[:, 2]
    s = np.clip(x / 3.05, 0, 1)
    up = -6.05 - 0.10 * np.cos(np.clip(x / 0.75, 0, 1) * np.pi) * (x < 0.75) + (-0.95) * s ** 2.2
    lo = -8.55 + 1.35 * s ** 2.4
    # Lips and hairline are stored as signed distances around 0.5: crisp edges at any density.
    lips = np.where(q[:, 1] > 8.5, np.clip(0.5 + 0.7 * np.minimum(np.minimum(up - z, z - lo), 3.15 - x), 0, 1), 0)
    # Everything behind the lips is mouth cavity.
    inner = (np.abs(z + 7.2) < 2.7) & (x < 3.6) & (q[:, 1] > 2.0)
    cav = (inner & (q[:, 1] < 10.55 - 0.12 * x * x)).astype(float)
    reg = HR.region(np.stack([x, q[:, 1], q[:, 2]], 1))
    earish = sstep(0.25, 0.7, H.SKULL(np.stack([x, q[:, 1], q[:, 2]], 1))) * (x > 7.5) * sstep(6.0, 4.5, z)
    # Same clearing as the hair around the ear, so no stray hairline crosses it.
    earish = np.maximum(earish, sstep(-0.15, 0.10, HR.trim_ear(V)))
    scalp = np.clip(0.5 + 0.25 * np.minimum(reg, z + 9.0), 0, 1) * (1 - earish)
    C = np.stack([np.ones(len(V)), lips, scalp, cav], 1)
    head = Part('head', X.shape(V), F, N, None, C)
    head.N = _relit(V, head.V, F, N)
    # Lids live in the same node so blinks and expressions share the shape keys.
    lid = [H.lids(H.LID_NEUTRAL, sd) for sd in (1, -1)]
    lp = []
    for (v, f) in lid:
        c = np.tile([1.0, 0, 0, 0], (len(v), 1))
        c[:len(v) // 2, 3] = H.LID_LASH
        lp.append(Part('head', v, _tri(f), None, None, c))
    out = join('skin_head', [head, *lp])

    def full(fn_head, lidp):
        return np.concatenate([fn_head, H.lids(lidp, 1)[0], H.lids(lidp, -1)[0]])
    for k in X.FACES:
        out.morphs[k] = full(X.preset(head.V, k), X.lid_params(k))
    for k, e in X.EXPR.items():
        _, bd = X.brow_params(k)
        hv = X.shape(V, e.get('mouth'), e.get('cheek'), bd) if k != 'blink' else head.V
        out.morphs[k] = full(hv, X.lid_params(k))
    head_weights(out)
    neck = sstep(152, 147, out.V[:, 2] + 0.5 * np.clip(out.V[:, 1] - 4, 0, 8))
    r = out.V * np.array([1.0, 1.0, 0.0])
    r /= np.maximum(np.linalg.norm(r, axis=1, keepdims=True), 1e-6)
    out.morphs['build_lean'] = out.V - r * (0.45 * neck)[:, None]
    out.morphs['build_power'] = out.V + r * (0.85 * neck)[:, None]
    return [out]


def _tri(Q):
    Q = np.asarray(Q)
    return np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])


def _relit(V0, V1, F, N):
    """Carry sculpt normals through a deformation."""
    p = Part('t', V0, F, N)
    p.morphs['a'] = V1
    morph_normals(p)
    M = p.morph_normals['a']
    return np.where(((M * N).sum(1) < 0.1)[:, None], N, M)


def make_eyes():
    out = []
    rings, seg = 8, 16
    pol = np.radians([0, 9, 19, 29.5, 42, 58, 76, 96])
    for side, b in ((1, 'eye_L'), (-1, 'eye_R')):
        V, UV, F = [], [], []
        for i, a in enumerate(pol):
            for j in range(seg):
                t = 2 * np.pi * j / seg
                # Bulging cornea; behind the lids the ball shrinks so it never shows through the side of the nose.
                rr = H.EYE_R * (0.93 if a > 1.2 else 1.0 + 0.012 * max(0.0, np.cos(a * 3.0)) * (a < 0.5))
                V.append((rr * np.sin(a) * np.cos(t), rr * np.cos(a), rr * np.sin(a) * np.sin(t)))
                k = a / pol[-1] * 0.5
                UV.append((0.5 + k * np.cos(t), 0.5 - k * np.sin(t)))
        for i in range(rings - 1):
            for j in range(seg):
                a, c = i * seg + j, i * seg + (j + 1) % seg
                F += [(a, c, c + seg), (a, c + seg, a + seg)]
        V = np.array(V)
        F = np.array(F)
        N = V / np.linalg.norm(V, axis=1, keepdims=True)
        F = F[np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1) > 1e-6]
        F = orient(V, F, N)
        p = Part('eyes', V + H.EYE * np.array([side, 1, 1]), F, N, np.array(UV))
        # Lids shade the top of the eyeball.
        p.C[:, 0] = np.clip(1 - 0.55 * sstep(0.15, 0.62, V[:, 2] / H.EYE_R) - 0.25 * sstep(0.55, 0.95, np.abs(V[:, 0]) / H.EYE_R), 0, 1)
        rigid(p, b)
        out.append(p)
    return [join('eyes', out)]


def make_brows():
    parts = []
    for side in (1, -1):
        V, F = H.brows(H.BROW_NEUTRAL, side)
        p = Part('brows', V, _tri(F))
        for k in X.FACES:
            p.morphs[k] = X.preset(H.brows(X.face_brow(k), side)[0], k)
        for k in X.EXPR:
            par, _ = X.brow_params(k)
            p.morphs[k] = H.brows(par, side)[0]
        n = 11
        t = np.repeat(np.linspace(0, 1, n), 6)
        p.C[:, 1] = t
        rigid(p, 'head')
        parts.append(p)
    return [join('brows', parts)]


def make_mouth():
    V, F, Z, L = X.mouth_interior()
    N = vertex_normals(V, F)
    c = (V[F].mean(1) - H.to_world(np.array([0, 6.0, -7.2])))
    out = np.einsum('ij,ij->i', N[F].sum(1), c) < 0
    F[out] = F[out][:, ::-1]
    p = Part('mouth', X.mouth_shape(V, L, None), F)
    p.C[:, 1] = Z
    p.C[:, 0] = np.clip(sstep(5.0, 11.2, H.to_face(V)[:, 1]), 0.2, 1)
    for k in X.FACES:
        p.morphs[k] = p.V.copy()
    for k, e in X.EXPR.items():
        p.morphs[k] = X.mouth_shape(V, L, e.get('mouth'))
    rigid(p, 'head')
    return [p]


SHIRT_H = {False: 0.8, True: 0.8}


def garment_density(fld, V, k=0.9):
    """More triangles where the cloth folds."""
    return 1 + k * np.clip(curvature(fld, V, 0.9) * 0.9, 0, 1)


def make_shirt(long):
    name = 'shirt_long' if long else 'shirt_short'
    fld = lambda P: B.shirt(P, long)
    bnd = B.SHIRT_LONG_BOUNDS if long else B.SHIRT_BOUNDS

    def dens(V):
        Q = V * np.where(V[:, :1] < 0, np.array([[-1.0, 1, 1]]), np.array([[1.0, 1, 1]]))
        w = garment_density(fld, V)
        w = np.maximum(w, 1 + 0.35 * sstep(13, 7, np.linalg.norm(Q - np.array([17.5, 0, 137]), axis=1)))
        w = np.maximum(w, 1 + 0.5 * sstep(9.5, 7.5, np.hypot(V[:, 0], V[:, 1] + 0.5)) * (V[:, 2] > 142))
        w = np.maximum(w, 1 + 0.2 * sstep(107, 100, V[:, 2]))
        if long:
            w = np.maximum(w, 1 + 0.4 * sstep(10, 6, np.linalg.norm(Q - B.ELB, axis=1)))
            w = np.maximum(w, 1 + 0.6 * sstep(6, 3, np.linalg.norm(Q - B.WRI, axis=1)))
        return w

    trims = B.shirt_trims(long)
    V, F, N, loops = resculpt(fld, bnd, SHIRT_H[long], 3350 if long else 3250, dens, False, 0.22, trims)
    V, F, N, _ = add_rims(V, F, N, loops, trims, B.SHIRT_RIMS)
    # Sew: armhole, side seams, sleeve underarm seam.

    def g_arm(P):
        x = np.abs(P[:, 0])
        a = (x - 15.6) * 0.983 + (P[:, 2] - 145.0) * 0.184
        b = (x - 18.4) * 0.94 + (P[:, 2] - 128.8) * 0.34
        return np.minimum(a, b)
    V, F, _, lab_arm, N = cut_by_field(V, F, g_arm(V), N)
    # Side seams on the torso, front/back halves of the sleeve.
    q = V.copy()
    q[:, 0] = np.abs(q[:, 0])
    seam_t = V[:, 1] + 0.9
    _, ul, vl = B.UPPER.coords(q)
    if long:
        _, uf, vf = B.FORE.coords(q)
        k = sstep(-2, 2, (q - B.ELB) @ B.unit(B.UPPER.w + B.FORE.w))
        ul, vl = mix(ul, uf, k), mix(vl, vf, k)
    # face-wise seams: cut both and keep labels per region
    V, F, _, half_t, N, ul, vl, side_f = _cut_keep(V, F, seam_t, N, ul, vl, lab_arm)
    V, F, _, half_s, N, ul, vl, ft = _cut_keep(V, F, vl.copy(), N, ul, vl, side_f * 2 + half_t)
    arm = ft >= 2
    half_t = (ft % 2) == 1
    cx = V[F].mean(1)[:, 0]
    label = np.where(arm, np.where(cx > 0, 2, 4) + (~half_s), np.where(half_t, 0, 1))
    F2, src, lab = split_by_face(F, label, len(V))
    V, N, ul, vl = V[src], N[src], ul[src], vl[src]
    UV = np.zeros((len(V), 2))
    # torso islands in ellipse-angle space
    a = np.interp(V[:, 2], B.TORSO.rows[:, 0] + 84, B.TORSO.rows[:, 1])
    bf = np.interp(V[:, 2], B.TORSO.rows[:, 0] + 84, B.TORSO.rows[:, 3])
    bb = np.interp(V[:, 2], B.TORSO.rows[:, 0] + 84, B.TORSO.rows[:, 4])
    v = (152.0 - V[:, 2]) / 68.0
    f = V[:, 1] + 0.9
    m = lab == 0
    th = np.arctan2(V[:, 0] / a, np.maximum(f, 0) / bf)
    UV[m] = to_atlas('front', 0.5 + th[m] / np.pi, v[m])           # viewer's right = character left
    m = lab == 1
    th = np.arctan2(V[:, 0] / a, np.maximum(-f, 0) / bb)
    UV[m] = to_atlas('back', 0.5 - th[m] / np.pi, v[m])
    q = V.copy()
    q[:, 0] = np.abs(q[:, 0])
    al = (q - B.SHO) @ B.UPPER.w
    if long:
        ae = (q - B.ELB) @ B.FORE.w + 27.6
        al = np.where((q - B.ELB) @ B.unit(B.UPPER.w + B.FORE.w) > 0, ae, al)
    for base, nm, sg in ((2, 'sleeveL', 1), (4, 'sleeveR', -1)):
        for h in (0, 1):
            m = lab == base + h
            ang = np.arctan2(np.abs(vl) * (1 if h == 0 else -1), ul)  # 0 = top of the sleeve, front positive
            ang = np.where(h == 0, np.abs(ang), -np.abs(ang))
            UV[m] = to_atlas(nm, 0.5 - sg * ang[m] / (2 * np.pi), (al[m] + 8) / (32.0 if not long else 62.0))
    p = Part(name, V, F2, N, UV)
    set_weights(p, torso_weights(V, np.where(lab >= 2, 1, -1)), 6)

    def pw(P):
        z = P[:, 2]
        return 1.15 + 0.5 * sstep(118, 132, z) + 0.45 * sstep(112, 100, z) - 0.9 * sstep(143, 149, z)

    def ln(P):
        z = P[:, 2]
        return -(0.95 + 0.35 * sstep(118, 130, z) + 0.25 * sstep(112, 104, z) - 0.95 * sstep(143, 149, z))
    add_builds(p, ln, pw)
    return [p]


def _cut_keep(V, F, g, *rest):
    """cut_by_field that also forwards one per-face label (last argument)."""
    *attrs, lab = rest
    *out, src = cut_by_field(V, F, g, *attrs, parents=True)
    return (*out, np.asarray(lab)[src].astype(int))


def make_shorts():
    def dens(V):
        w = garment_density(B.shorts, V) * np.where(V[:, 2] > 87, 0.75, 1.0)
        return np.maximum(w, 1 + 0.25 * sstep(5, 1.5, np.abs(V[:, 2] - 59)))
    V, F, N, loops = resculpt(B.shorts, B.SHORTS_BOUNDS, 0.75, 1450, dens, False, 0.22, B.SHORTS_TRIMS)
    V, F, N, _ = add_rims(V, F, N, loops, B.SHORTS_TRIMS, B.SHORTS_RIMS)
    V, F, _, left, N = cut_by_field(V, F, V[:, 0].copy(), N)
    V, F, _, front, N, lf = _cut_keep(V, F, V[:, 1] + 0.5, N, left)
    lab = np.where(front, 0, 2) + np.where(lf == 1, 0, 1)
    F, src, lab = split_by_face(F, lab, len(V))
    V, N = V[src], N[src]
    UV = np.zeros((len(V), 2))
    x = np.abs(V[:, 0]) - 9.9
    ang = np.arctan2(x, np.maximum(np.abs(V[:, 1] + 0.5), 1e-3)) / np.pi  # -0.5 inner .. 0.5 outer
    v = (98.0 - V[:, 2]) / 41.0
    for k, nm, sg in ((0, 'shortsFL', 1), (1, 'shortsFR', -1), (2, 'shortsBL', -1), (3, 'shortsBR', 1)):
        m = lab == k
        UV[m] = to_atlas(nm, 0.5 + sg * ang[m], v[m])
    p = Part('shorts', V, F, N, UV)
    set_weights(p, shorts_weights(V), 4)
    add_builds(p, lambda P: -0.75 - 0.55 * sstep(80.0, 84.0, P[:, 2]), lambda P: np.full(len(P), 1.05))
    return [p]


def make_socks():
    V, F, UV, N = ring_grid(B.sock, B.SOCK_AXIS, 13.0, 14, start=np.pi)
    # close the top edge inwards so the cuff has thickness
    p = Part('socks', V, F, N, to_atlas('sock', UV[:, 0], UV[:, 1]))
    n = 15
    rim = V[:n]
    c = B.KNEE + B.SHANK.w * 5.2
    inner = c + (rim - c) * 0.80 + B.SHANK.w * 0.9
    iv = Part('socks', np.concatenate([rim, inner]), np.array([t for j in range(n - 1) for t in ((j, j + 1, n + j + 1), (j, n + j + 1, n + j))]))
    iv.F = orient(iv.V, iv.F, np.tile(-B.SHANK.w, (2 * n, 1)))
    iv.N = np.tile(-B.SHANK.w, (2 * n, 1)).astype(float)
    iv.UV = np.tile(p.UV[:n], (2, 1))
    p = join('socks', [p, iv])
    w = ankle_split(p.V)
    set_weights(p, w)
    p = both(p)
    add_builds(p, -0.45, 0.6)
    return [p]


def make_legs():
    V, F, _, N = ring_grid(B.leg, B.LEG_AXIS, 15.0, 16, start=np.pi)
    p = Part('legs', V, F, N)
    set_weights(p, knee_split(V))
    p = both(p)
    add_builds(p, -0.5, 0.65)
    return [p]


def make_arms():
    # The last ring slides under the skin of the hand.
    fld = lambda P: B.arm(P) + 0.3 * sstep(23.3, 24.2, (P - B.ELB) @ B.FORE.w)
    V, F, _, N = ring_grid(fld, B.ARM_AXIS, 10.0, 14, start=np.pi)
    p = Part('arms', V, F, N)
    set_weights(p, arm_split(V))
    p = both(p)
    add_builds(p, lambda P: -0.5 * _armfade(P), lambda P: 0.8 * _armfade(P))
    return [p]


def _armfade(P):
    Q = P * np.array([np.where(P[:, 0] > 0, 1, -1), np.ones(len(P)), np.ones(len(P))]).T
    return sstep(25, 12, (Q - B.ELB) @ B.FORE.w)


def _identity_builds(p):
    for k in ('build_lean', 'build_power'):
        p.morphs[k] = p.V.copy()
    return p


def make_hands():
    def dens(V):
        q = (V - B.WRI) @ B.HR
        return np.where(q[:, 2] > 8.5, 1.45, np.where(q[:, 1] > 3.6, 1.3, 0.85))
    V, F, N, _ = resculpt(B.hand, B.HAND_BOUNDS, 0.3, 1040, dens, False, 0.10, B.TRIM_WRIST)
    p = Part('hands', V, F, N)
    hand_weights(p)
    return [_identity_builds(both(p))]


def make_gloves():
    def dens(V):
        q = (V - B.WRI) @ B.HR
        w = 1 + 0.7 * np.clip(curvature(B.glove, V, 0.5) * 0.5, 0, 1)
        return w * np.where(q[:, 2] > 8, 1.15, 0.95)
    V, F, N, loops = resculpt(B.glove, B.GLOVE_BOUNDS, 0.36, 1080, dens, False, 0.12, [B.trim_gauntlet], soft=0.18)
    V, F, N, _ = add_rims(V, F, N, loops, [B.trim_gauntlet], B.GLOVE_RIMS)
    # Seams: gauntlet, palm / backhand along the side line of the hand.
    V, F, _, cuff, N = cut_by_field(V, F, 22.4 - (V - B.ELB) @ B.FORE.w, N)
    q = (V - B.WRI) @ B.HR
    V, F, _, palm, N, lab = _cut_keep(V, F, -(q[:, 0] + 0.15 - 0.05 * np.maximum(q[:, 2] - 8, 0)), N, np.where(cuff, 3, 0))
    lab = np.where((lab == 0) & palm, 1, lab)
    F, src, lab = split_by_face(F, lab, len(V))
    p = Part('gloves', V[src], F, N[src])
    p.C[:, 1] = np.array([0.0, 1 / 3, 2 / 3, 1.0])[lab]
    # Strap: a clean elastic band wrapped round the wrist.
    rows = [(21.7, -0.15), (21.8, 0.42), (22.3, 0.62), (24.5, 0.62), (25.0, 0.42), (25.1, -0.15)]
    V, F, _, N = ring_grid(B.glove, [B.ELB + B.FORE.w * t for t, _ in rows], 9, 16, start=np.pi)
    band = Part('gloves', V + N * np.repeat([o for _, o in rows], 17)[:, None], F)
    band.C[:, 1] = 2 / 3
    p = join('gloves', [p, band])
    hand_weights(p)
    return [_identity_builds(both(p))]


def make_boots():
    def dens(V):
        return np.where(V[:, 2] < 1.4, 0.25, 0.7)
    V, F, N = sculpt(B.boot, B.BOOT_BOUNDS, 0.17, 1130, dens, 3.0, False, 0.10, 2)
    # Exact seams between upper, sole unit and tongue/laces.
    V, F, _, sole, N = cut_by_field(V, F, B.boot_seams(V)[0], N)
    V, F, _, soft, N, sole = _cut_keep(V, F, B.boot_seams(V)[1], N, sole)
    lab = np.where(sole == 1, 1, np.where(soft, 2, 0))
    F, src, lab = split_by_face(F, lab, len(V))
    V, N = V[src], N[src]
    p = Part('boots', V, F, N)
    q = (V - np.array([B.ANK[0], B.ANK[1], 0])) @ B.FR
    # UV: lateral / medial side projection for the stripe graphic (f along, z up).
    p.UV = np.stack([np.clip((q[:, 1] + 10) / 34, 0, 1), np.clip(q[:, 2] / 18, 0, 1)], 1)
    p.C[:, 1] = np.array([0.0, 1 / 3, 2 / 3, 1.0])[lab]
    laces = [sweep('boots', c, 0.40, 5, B.fp(0, 0, 1) - B.fp(0, 0, 0)) for c in B.boot_laces()]
    for a in laces:
        a.C[:, 1] = 2 / 3
    p = join('boots', [p, *laces])
    set_weights(p, ankle_split(p.V), 1)
    return [_identity_builds(both(p))]


def make_hair(style):
    fld, tris = HR.HAIR[style]

    def dens(V):
        """Detail goes to lock ridges and to the hairline."""
        w = 1 + (0.2 if style == 'buzz' else 1.1) * np.clip(curvature(fld, V, 0.6) * 0.5, 0, 1)
        return np.maximum(w, 1 + 0.5 * sstep(0.8, 0.2, HR.skull(HR.loc(V)[1])))
    # The hair ends just under the skin; nothing is hidden inside the head.
    trims = [lambda P: -(HR.skull(HR.loc(P)[1]) * H.HS + 0.12), HR.trim_ear]
    V, F, N, _ = resculpt(fld, HR.hair_bounds(style), 0.42, tris, dens, False, 0.16, trims, soft=0.34)
    p = Part('hair_' + style, V, F, N)
    s = HR.skull(HR.loc(V)[1])
    p.C[:, 1] = sstep(0.4, max(1.3, float(np.percentile(s, 96))), s)
    q = H.to_face(V)
    if style in ('long', 'braids'):
        c = 0.55 * sstep(-6.0, -17.0, q[:, 2])
        set_weights(p, {'head': 1 - c, 'neck': c * 0.6, 'chest': c * 0.4})
    else:
        rigid(p, 'head')
    return [p]


def make_facial(style):
    fld, tris = HR.FACIAL[style]
    V, F, N = sculpt(fld, HR.FACIAL_BOUNDS, 0.2, tris, None, 1.0, False, 0.14, 1,
                     keep=lambda V: H.face(V) > -0.35)
    V0 = V
    p = Part('fhair_' + style, X.shape(V0), F)
    p.N = _relit(V0, p.V, F, N)
    p.C[:, 1] = sstep(0.0, 1.3, H.face(V0))
    for k in X.FACES:
        p.morphs[k] = X.preset(p.V, k)
    for k, e in X.EXPR.items():
        p.morphs[k] = X.shape(V0, e.get('mouth'), e.get('cheek')) if k != 'blink' else p.V.copy()
    head_weights(p)
    rigid(p, 'head')
    return [p]


def make_accessories():
    out = []
    V, F, N = sculpt(HR.headband, HR.HEADBAND_BOUNDS, 0.24, 460, None, 1, False, 0.12, 1, keep=lambda V: HR.skull(HR.loc(V)[1]) > 0.05)
    p = Part('acc_headband', V, F, N)
    rigid(p, 'head')
    out.append(p)
    V, F, N = sculpt(HR.nosestrip, HR.NOSESTRIP_BOUNDS, 0.12, 110, None, 1, False, 0.08, 1, keep=lambda V: H.face(V) > 0.03)
    p = Part('acc_nosestrip', V, F, N)
    for k in X.FACES:
        p.morphs[k] = X.preset(V, k)
    rigid(p, 'head')
    out.append(p)
    # Wristbands: fat towelling rings on both forearms.
    rows = [(17.6, 0.10), (17.9, 0.75), (19.2, 1.0), (20.6, 1.0), (21.9, 0.75), (22.2, 0.10)]
    V, F, UV, N = ring_grid(lambda P: B.arm(P), [B.ELB + B.FORE.w * t for t, _ in rows], 9, 14, start=np.pi)
    off = np.repeat([o for _, o in rows], 15)
    V = V + N * off[:, None]
    p = Part('acc_wristbands', V, F)
    set_weights(p, arm_split(V))
    out.append(both(p))
    # Captain's armband on the left sleeve.
    rows = [(12.0, -0.1), (12.3, 0.42), (14.4, 0.5), (16.6, 0.42), (16.9, -0.1)]
    V, F, UV, N = ring_grid(lambda P: B.shirt(P, False), [B.SHO + B.UPPER.w * t for t, _ in rows], 12, 18, start=np.pi)
    off = np.repeat([o for _, o in rows], 19)
    V = V + N * off[:, None]
    p = Part('acc_captain', V, F, None, UV)
    set_weights(p, torso_weights(V, np.ones(len(V))), 2)
    add_builds(p, -0.55, 0.85)
    out.append(p)
    return out


JOBS = {
    'head': make_head, 'eyes': make_eyes, 'brows': make_brows, 'mouth': make_mouth,
    'shirt_short': lambda: make_shirt(False), 'shirt_long': lambda: make_shirt(True), 'shorts': make_shorts, 'socks': make_socks,
    'legs': make_legs, 'arms': make_arms, 'hands': make_hands, 'gloves': make_gloves, 'boots': make_boots, 'accessories': make_accessories,
    **{'hair_' + s: (lambda s=s: make_hair(s)) for s in HR.HAIR},
    **{'fhair_' + s: (lambda s=s: make_facial(s)) for s in HR.FACIAL},
}


def worker(name, cache):
    t = time.time()
    parts = JOBS[name]()
    for p in parts:
        if p.morphs:
            morph_normals(p)
    with open(os.path.join(cache, name + '.pkl'), 'wb') as fh:
        pickle.dump(parts, fh)
    print(f'  {name}: ' + ', '.join(f'{p.name} {p.tris()} tris/{len(p.V)} verts' for p in parts) + f' ({time.time() - t:.0f}s)', flush=True)


def ao_worker(cache):
    """Occlusion is baked against a dressed reference player."""
    P = {n: pickle.load(open(os.path.join(cache, n + '.pkl'), 'rb')) for n in JOBS}
    one = lambda n: P[n][0]
    body = [one(n) for n in ('head', 'shirt_short', 'shorts', 'socks', 'legs', 'arms', 'hands', 'boots')]
    bake_ao(body, body)
    # Small deep folds around the eyes stay readable: they are shaded by the lids, not by occlusion.
    h = body[0]
    eye = np.linalg.norm(h.V * np.where(h.V[:, :1] < 0, -1, 1) ** np.array([1, 0, 0]) - H.EYE, axis=1)
    h.C[:, 0] = np.maximum(h.C[:, 0], 0.62 * sstep(5.2, 4.0, eye))
    keeper = [one(n) for n in ('head', 'shirt_long', 'shorts', 'gloves')]
    bake_ao([keeper[1], keeper[3]], keeper)
    hd = one('head')
    for n in JOBS:
        if n.startswith(('hair_', 'fhair_')):
            bake_ao([one(n)], [one(n), hd], 9.0, 32)
    bake_ao(P['accessories'], [hd, one('shirt_short'), one('arms')] + P['accessories'], 6.0, 24)
    with open(os.path.join(cache, '_ao.pkl'), 'wb') as fh:
        pickle.dump({p.name: p.C[:, 0].copy() for v in P.values() for p in v}, fh)


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--only', default='')
    a.add_argument('--cache', default=os.path.join(tempfile.gettempdir(), 'm11-character'))
    a.add_argument('--out', default=os.path.join(ROOT, 'public/models/footballer.glb'))
    a.add_argument('--worker', default='')
    a.add_argument('--ao', action='store_true')
    a.add_argument('--keep-ao', action='store_true', help='reuse the last occlusion bake when topology is unchanged')
    a.add_argument('--jobs', type=int, default=4)
    o = a.parse_args()
    os.makedirs(o.cache, exist_ok=True)
    if o.worker:
        return worker(o.worker, o.cache)
    if o.ao:
        return ao_worker(o.cache)
    t0 = time.time()
    want = [n for n in JOBS if (not o.only or any(n == k or (k.endswith('*') and n.startswith(k[:-1])) for k in o.only.split(','))) or not os.path.exists(os.path.join(o.cache, n + '.pkl'))]
    order = sorted(want, key=lambda n: -dict(head=9, shirt_long=8, shirt_short=7, hair_long=6).get(n, 1))
    env = dict(os.environ, OMP_NUM_THREADS='1', OPENBLAS_NUM_THREADS='1')
    run, fail = [], []
    while order or run:
        while order and len(run) < o.jobs:
            n = order.pop(0)
            run.append((n, subprocess.Popen([sys.executable, __file__, '--worker', n, '--cache', o.cache], env=env)))
        for n, p in list(run):
            if p.poll() is not None:
                run.remove((n, p))
                if p.returncode:
                    fail.append(n)
        time.sleep(0.1)
    if fail:
        raise SystemExit('failed: ' + ', '.join(fail))
    if not (o.keep_ao and os.path.exists(os.path.join(o.cache, '_ao.pkl'))):
        subprocess.run([sys.executable, __file__, '--ao', '--cache', o.cache], check=True)
    ao = pickle.load(open(os.path.join(o.cache, '_ao.pkl'), 'rb'))
    from char_gltf import GLB
    g = GLB()
    total = 0
    for n in JOBS:
        for p in pickle.load(open(os.path.join(o.cache, n + '.pkl'), 'rb')):
            if p.name != 'eyes' and p.name in ao and len(ao[p.name]) == len(p.V):
                p.C[:, 0] = ao[p.name]
            g.add(p)
            total += p.tris()
    os.makedirs(os.path.dirname(o.out), exist_ok=True)
    g.save(o.out)
    print(f'{o.out}: {os.path.getsize(o.out) / 1e6:.2f} MB, {total} triangles in library, {time.time() - t0:.0f}s')


if __name__ == '__main__':
    main()
