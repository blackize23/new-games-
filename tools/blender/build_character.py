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
import char_ribbon as RB  # noqa: E402
from char_mesh import (DETAIL, Part, add_rims, along, around, bake_ao, border_loops, both, curvature, cut_by_field, face_normals, join, morph_normals, orient, resculpt,  # noqa: E402
                       ring_grid, sculpt, set_weights, smooth_attr, split_by_face, sweep, vertex_normals, weld_map)
from char_sdf import gradient, mix, project, sstep  # noqa: E402


# ───────────────────────────── weights ─────────────────────────────
def head_weights(p):
    z = p.V[:, 2] + 0.5 * np.clip(p.V[:, 1] - 4, 0, 8)
    h = sstep(146.0, 153.0, z)
    c = sstep(146.0, 139.5, z)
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


def armhole_blend(V, F, sleeve):
    """How far every shirt vertex follows the arm: 0 = torso, 0.5 = armhole seam, 1 = sleeve, and how much of it lies under the arm.

    The ramp is measured along the cloth, not through the air, so a raised arm stretches the whole flank and sleeve
    evenly instead of tearing open the crease between them."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import dijkstra
    inv = weld_map(V)
    n = inv.max() + 1
    P = np.zeros((n, 3))
    P[inv] = V
    on = np.zeros((2, n), bool)
    on[1, inv[sleeve]] = True
    on[0, inv[~sleeve]] = True
    e = inv[np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])]
    G = coo_matrix((np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1), (e[:, 0], e[:, 1])), shape=(n, n))
    along = dijkstra(G.tocsr(), directed=False, indices=np.flatnonzero(on.all(0)), min_only=True)
    Q = P * np.where(P[:, :1] < 0, -1, 1) ** np.array([1, 0, 0]) - B.SHO
    down = Q @ B.unit(np.array([0.28, 0, -0.96])) / np.maximum(np.linalg.norm(Q, axis=1), 1e-6)
    under = sstep(0.25, 0.92, down) * sstep(12.0, 18.0, np.abs(P[:, 0]))
    # Behind the shoulder the ramp is longer: an arm drawn back pushes the sleeve flat against the shoulder blade.
    back = sstep(0.0, -5.0, P[:, 1])
    span = np.where(on[1] & ~on[0], mix(mix(5.5, 8.5, back), 11.0, under), -mix(mix(8.5, 15.0, back), 18.0, under))
    t = np.clip(0.5 + 0.5 * along / span, 0, 1)
    # The cuff is a ring round the arm: it follows the arm alone, or an arm swung back folds it into the flank.
    t = np.where(on[1] & ~on[0], np.maximum(t, 0.5 + 0.5 * sstep(8.0, 15.5, Q @ B.UPPER.w)), t)
    X = np.stack([t, under], 1)[inv]
    # The seam itself is pinned: smoothed with its uneven neighbours it would come out as a saw once the arm goes up.
    seam = on.all(0)[inv]
    pinned = X[seam]
    for _ in range(max(5, int(18 * DETAIL))):   # as many centimetres on a fine mesh as on a coarse one
        X = smooth_attr(V, F, X, 1, 0.5)
        X[seam] = pinned
    # Smoothing must not loosen the cuff again. At the seam both sides keep the same value, or the shirt would open there.
    ring = np.where(on[1] & ~on[0], (0.5 + 0.5 * sstep(8.0, 15.5, Q @ B.UPPER.w)) * sstep(1.5, 6.0, along), 0.0)[inv]
    return np.maximum(X[:, 0], ring), X[:, 1]


COLLAR_BEND = 0.45   # how far the collar goes with the neck instead of the chest


def shirt_weights(p, sleeve):
    """Spine chain by height, sleeves by `armhole_blend`; the cloth under the arm rides on the armpit helper bone."""
    P = p.V
    z = P[:, 2]
    hips = 1 - sstep(94.0, 108.0, z)
    chest = sstep(108.0, 126.0, z)
    W = {'hips': hips, 'spine': np.clip(1 - hips - chest, 0, 1), 'chest': chest}
    t, under = armhole_blend(P, p.F, sleeve)
    ease = lambda x: 0.5 * np.clip(x, 0, 1) + 0.5 * sstep(0, 1, x)
    for s, sg in (('_L', 1), ('_R', -1)):
        mine = P[:, 0] * sg > 0
        Q = P * np.array([sg, 1, 1])
        pit = under * ease(1 - np.abs(2 * t - 1)) * mine
        arm = ease((t - 0.15) / 0.65) * (1 - pit) * mine
        clav = sstep(3.0, 13.0, Q[:, 0]) * sstep(127.0, 139.0, z) * 0.85
        for k in ('hips', 'spine', 'chest'):
            W[k] = W[k] * (1 - arm - pit) * (1 - clav)
        fore = sstep(-3.8, 3.8, (Q - B.ELB) @ B.unit(B.UPPER.w + B.FORE.w)) * (arm > 0.5)
        hand = sstep(-2.6, 1.8, (Q - B.WRI) @ B.unit(B.FORE.w + B.HW)) * fore   # same split as the glove: nested layers move together
        W['upperArm' + s] = arm * (1 - fore)
        W['foreArm' + s] = arm * fore * (1 - hand)
        W['hand' + s] = arm * fore * hand
        W['armpit' + s] = pit
        W['clavicle' + s] = clav * (1 - arm - pit) * mine
        # Front of the hem rides up with the thigh.
        leg = 0.22 * sstep(99.0, 89.0, z) * sstep(2.0, 9.0, Q[:, 0]) * sstep(-6.0, 5.0, P[:, 1])
        for k in ('hips', 'spine'):
            W[k] = W[k] * (1 - leg)
        W['upperLeg' + s] = leg
    neck = COLLAR_BEND * sstep(4.5, 0.6, H.neck(P)) * sstep(138, 143, z)
    W['chest'] = W['chest'] * (1 - neck)
    W['neck'] = neck
    set_weights(p, W, 0)   # already smooth, and smoothing again would unpin the armhole seam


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
    a = sstep(6.8, 0.2, q[:, 2] + 0.25 * np.clip(q[:, 1], -4, 8) * -1)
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
    'sock': (0.00, 0.80, 0.50, 1.00), 'collar': (0.50, 0.80, 1.00, 0.86),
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
        w = np.where(q[:, 1] > 2, 1.35, 0.68)
        eye = np.linalg.norm(a - H.EYE_L, axis=1)
        w = np.maximum(w, 1 + 1.1 * sstep(4.6, 3.0, eye))
        mo = np.sqrt((x / 3.7) ** 2 + ((q[:, 2] + 7.2) / 2.1) ** 2 + ((q[:, 1] - 11.4) / 2.6) ** 2)
        w = np.maximum(w, 1 + 2.1 * sstep(1.25, 0.6, mo))
        w = np.maximum(w, 1 + 1.7 * sstep(3.2, 1.6, np.linalg.norm(a - np.array([0.8, 13.6, -4.0]), axis=1)))
        w = np.maximum(w, 1 + 2.5 * sstep(4.8, 3.4, np.linalg.norm(a - np.array([9.3, -1, -1]), axis=1)) * (x > 8.3))
        # The edge of the jaw and the crease where it meets the neck.
        w = np.maximum(w, 1 + 0.8 * sstep(1.3, 0.5, np.abs(H.jawline(a))) * (q[:, 1] > -1))
        w = np.maximum(w, 1 + 2.0 * sstep(1.1, 0.3, np.abs(H.face(V) - H.neck(V))) * (q[:, 1] > -2) * (q[:, 2] < -5))
        w = np.where(q[:, 2] < -13.5, 0.8, w)
        return w

    V, F, N, loops = resculpt(H.head, H.HEAD_BOUNDS, 0.30, 10300, dens, True, 0.10, H.TRIMS, limit=0.25, fine=0.13, soft=0.10, anchors=[H.mouth_corner()])
    # A pinched corner of the eye socket can face inwards: the field knows better.
    G, _ = gradient(H.head, V, 0.10)
    N = np.where(((N * G).sum(1) < 0)[:, None], G, N)
    # At the sharp tip of the lips one vertex normal would catch the light alone: take those of the skin around.
    q = H.to_face(V)
    tip = sstep(1.0, 0.35, np.linalg.norm(np.stack([np.abs(q[:, 0]) - 3.1, (q[:, 1] - 11.3) * 0.5, q[:, 2] - H.MOUTH_Z], 1), axis=1))[:, None]
    G, _ = gradient(H.head, V, 0.45)
    N = N + (G - N) * tip
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    V, F, N, rim = add_rims(V, F, N, loops, H.TRIMS, H.RIMS)
    # Lips, scalp and mouth-cavity masks from the sculpt pose.
    q = H.to_face(V)
    x = np.abs(q[:, 0])
    z = q[:, 2]
    up, lo = H.lip_edges(x)
    # Lips and hairline are stored as signed distances around 0.5: crisp edges at any density.
    lips = np.where(q[:, 1] > 8.5, np.clip(0.5 + 0.7 * np.minimum(np.minimum(up - z, z - lo), 3.15 - x), 0, 1), 0)
    # Everything behind the lips is mouth cavity.
    inner = rim & (np.abs(z + 7.2) < 2.7) & (x < 3.6) & (q[:, 1] > 2.0)
    cav = (inner & (q[:, 1] < 10.55 - 0.12 * x * x)).astype(float)
    # The line between the lips keeps a dark thread of its own.
    for k, L in loops:
        if k == 1:
            cav[L] = 0.55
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
        c[len(v) // 2:, 3] = H.LID_LASH * 0.35
        lp.append(Part('head', v, _tri(f), None, None, c))
    out = join('skin_head', [head, *lp])

    def full(fn_head, lidp):
        return np.concatenate([fn_head, H.lids(lidp, 1)[0], H.lids(lidp, -1)[0]])
    for k in X.FACES:
        out.morphs[k] = full(X.preset(X.temper(V, k), k), X.lid_params(k))
    for k in X.EXPR:
        out.morphs[k] = full(X.emote(V, k), X.lid_params(k))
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


IRIS = 28.5   # degrees from the gaze axis to the edge of the iris; the shader paints it at 0.335 of the map


def make_eyes():
    out = []
    seg = around(26)
    pol = np.radians(along([0, 5, 10, 15, 20, 24, 28, 33, 39, 46, 54, 63, 73, 84, 96]))
    rings = len(pol)
    edge = np.radians(IRIS)
    for side, b in ((1, 'eye_L'), (-1, 'eye_R')):
        V, UV, F = [], [], []
        for a in pol:
            # The cornea stands out of the ball; behind the lids the ball shrinks so it never shows through the side of the nose.
            dome = 0.032 * (1 - (a / edge) ** 2) if a < edge else -0.004 * np.exp(-((a - edge) / 0.10) ** 2)
            rr = H.EYE_R * (1 + dome - 0.07 * sstep(1.05, 1.35, a))
            k = np.interp(a, [0, edge, pol[-1]], [0, 0.335, 1.0]) * 0.5
            for j in range(seg):
                t = 2 * np.pi * j / seg
                V.append((rr * np.sin(a) * np.cos(t), rr * np.cos(a), rr * np.sin(a) * np.sin(t)))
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
        p.C[:, 0] = np.clip(1 - 0.50 * sstep(0.18, 0.62, V[:, 2] / H.EYE_R) - 0.25 * sstep(0.55, 0.95, np.abs(V[:, 0]) / H.EYE_R), 0, 1)
        rigid(p, b)
        out.append(p)
    return [join('eyes', out)]


def _skin_move(fn, side):
    """An expression as a movement of face-space points on the left side, for the half of the face it belongs to."""
    flip = np.array([side, 1, 1])
    return lambda q: H.to_face(fn(H.to_world(q * flip))) * flip


def _clear_brows(p, side, s, across, lift):
    """Presets and expressions add up at run time, so a brow lifted over a low heavy ridge could sink into it.
    Every expression moves its brow forward by what the worst preset lacks, ring by ring."""
    flip, m = np.array([side, 1, 1]), len(across)
    pick = [int(np.argmin(np.abs(across - a) + 9 * (lift <= 0))) for a in (-0.75, 0.0, 0.75)]
    idx = (np.arange(len(s))[:, None] * m + pick).ravel()
    local = lambda V: H.to_face(V[idx]) * flip
    rest = lambda q: H.to_world(q * flip)
    for k in X.EXPR:
        bd = X.brow_params(k, side)[1]
        if bd is None:
            continue
        lack = np.zeros(len(s))
        for n in X.FACES:
            b = local(p.morphs[n] + p.morphs[k] - p.V)
            skin = lambda q: H.to_face(X.preset(X.temper(rest(q), n), n) + X.emote(rest(q), k, mouth=False) - X.shape(rest(q))) * flip
            src, near = b.copy(), b[:, 1] + 1.2
            for _ in range(4):
                src[:, 1] = H.front_surface(src[:, 0], src[:, 2], H.face_local, near, 12)
                now = skin(src)
                src[:, [0, 2]] += (b - now)[:, [0, 2]]
            src[:, 1] = H.front_surface(src[:, 0], src[:, 2], H.face_local, near, 12)
            need = 0.22 * np.interp(s, [0, 0.8, 1], [1, 1, 0.3])
            lack = np.maximum(lack, (need[:, None] - (b - skin(src))[:, 1].reshape(len(s), -1)).max(1))
        lack = np.convolve(np.pad(np.clip(lack, 0, 0.85), 2, mode='edge'), [0.1, 0.2, 0.4, 0.2, 0.1], 'valid')
        ring = np.concatenate([np.repeat(lack, m), lack[[0, -1]]])
        p.morphs[k] = p.morphs[k] + ring[:, None] * H.HS * np.array([0.25 * side, 0.97, 0.0])


def make_brows():
    parts = []
    for side in (1, -1):
        V, F = H.brows(H.BROW_NEUTRAL, side)
        p = Part('brows', V, _tri(F))
        p.F = p.F[(p.F[:, 0] != p.F[:, 1]) & (p.F[:, 1] != p.F[:, 2]) & (p.F[:, 2] != p.F[:, 0])]
        p.N = vertex_normals(p.V, p.F)
        for k in X.FACES:
            p.morphs[k] = X.preset(H.brows(X.face_brow(k, side), side, _skin_move(lambda v, k=k: X.temper(v, k), side))[0], k)
        for k in X.EXPR:
            p.morphs[k] = H.brows(X.brow_params(k, side)[0], side, _skin_move(lambda v, k=k: X.emote(v, k, mouth=False), side))[0]
        s, across, lift = H.brow_grid()
        _clear_brows(p, side, s, across, lift)
        t = np.concatenate([np.repeat(s, len(across)), [0, 1]])
        ring = np.concatenate([np.tile(across, len(s)), [0, 0]])
        p.C[:, 1] = 0.45 + 0.55 * t                    # charcoal, lighter towards the tail
        p.C[:, 2] = 1.0                                # a solid shape: the strand shader must not thin it out
        # Hairs sweep outwards and slightly up.
        p.UV = np.stack([(ring * 1.1 - t * 2.4 + 20) / HR.STRAND_SPAN, (t * 7.0 + 8) / HR.STRAND_SPAN], 1)
        p.T = strand_direction(p, np.arange(len(V)), p.F, 1)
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
        p.morphs[k] = X.mouth_rest(p.V, k)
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
        w = np.maximum(w, 1 + 0.55 * sstep(12, 6, np.linalg.norm(Q - np.array([20.5, 0, 125]), axis=1)))
        w = np.maximum(w, 1 + 0.5 * sstep(3.0, 1.2, H.neck(V)) * (V[:, 2] > 140))
        w = np.maximum(w, 1 + 0.2 * sstep(107, 100, V[:, 2]))
        w = np.maximum(w, 1 + 1.0 * sstep(3.6, 2.6, V[:, 2] - B.HEM) * (np.abs(V[:, 0]) < 24))
        if not long:
            al = (Q - B.SHO) @ B.UPPER.w
            w = np.maximum(w, 1 + 1.3 * sstep(14.0, 15.2, al) * (Q[:, 0] > 22))
        if long:
            w = np.maximum(w, 1 + 0.4 * sstep(10, 6, np.linalg.norm(Q - B.ELB, axis=1)))
            w = np.maximum(w, 1 + 0.6 * sstep(6, 3, np.linalg.norm(Q - B.WRI, axis=1)))
        return w

    trims = B.shirt_trims(long)
    V, F, N, loops = resculpt(fld, bnd, SHIRT_H[long], 7600 if long else 7500, dens, False, 0.22, trims, soft=0.3)
    # A lone normal read off the inner edge of the collar or of a crease shows as a dark spot: it takes the one of the surface.
    G = vertex_normals(V, F)
    off = (np.einsum('ij,ij->i', N, G) < 0.90) & (V[:, 2] > 112) & (np.abs(V[:, 0]) < 11)
    N[off] = G[off]
    V, F, N, _ = add_rims(V, F, N, loops, trims, B.SHIRT_RIMS)
    # Sew: armhole, side seams, sleeve underarm seam.

    def g_arm(P):
        x = np.abs(P[:, 0])
        a = (x - 15.6) * 0.983 + (P[:, 2] - 145.0) * 0.184
        b = (x - 18.4) * 0.94 + (P[:, 2] - 128.8) * 0.34
        return np.minimum(a, b)
    V, F, _, lab_arm, N = cut_by_field(V, F, g_arm(V), N, slide=True)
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
    shirt_weights(p, lab >= 2)

    def limbs(P):
        """Along the arm: nothing grows on top of the shoulder, and a long sleeve keeps its size where the glove closes."""
        Q = P * np.where(P[:, :1] < 0, -1, 1) ** np.array([1, 0, 0])
        cap = mix(1.0, sstep(-1.0, 9.0, (Q - B.SHO) @ B.UPPER.w), sstep(136, 141, Q[:, 2]) * sstep(13, 17, Q[:, 0]))
        return cap * (mix(0.0, 1.0, _armfade(P)) if long else 1.0)

    def pw(P):
        z = P[:, 2]
        # Broad chest and shoulders over a waist that hardly grows; the hem clears the shorts.
        arm = sstep(18, 23, np.abs(P[:, 0]))
        a = 0.75 + 0.85 * np.maximum(sstep(114, 130, z), arm) + 0.45 * sstep(103, 95, z) * (1 - arm)
        a = a * (1 - 0.85 * sstep(136, 143, z))
        return mix(a * limbs(P), 0.85, sstep(4.5, 0.8, H.neck(P)) * (z > 138))

    def ln(P):
        z = P[:, 2]
        return -mix((0.75 + 0.35 * sstep(118, 130, z)) * limbs(P), 0.45, sstep(4.5, 0.8, H.neck(P)) * (z > 138))
    add_builds(p, ln, pw)
    return [join(name, [p, collar()])]


def collar():
    """Ribbed crew collar: a closed ring, the same for both shirts. It grows with the neck of every build."""
    seg = 2 * (around(72) // 2)
    R = B.collar_ring(seg)
    m, n = len(R), seg + 1
    V = R.reshape(-1, 3)
    i = (np.arange(m - 1)[:, None] * n + np.arange(seg)).reshape(-1)
    F = _tri(np.stack([i, i + 1, i + n + 1, i + n], 1))
    # Distance to the middle of the section tells inside from outside.
    mid = np.repeat(R[1:-1].mean(0)[None], m, 0).reshape(-1, 3)
    F = orient(V, F, V - mid)
    N = vertex_normals(V, F)
    if DETAIL == 1:
        t = np.stack([N[:, 1], -N[:, 0], 0 * N[:, 0]], 1)
        N = N + t * (np.where(np.arange(len(V)) % n % 2 == 0, 1, -1) * RIB)[:, None]
        N /= np.linalg.norm(N, axis=1, keepdims=True)
    uv = np.stack(np.meshgrid(np.linspace(0, 1, m), np.linspace(0, 1, n), indexing='ij')[::-1], -1).reshape(-1, 2)
    p = Part('collar', V, F, N, to_atlas('collar', uv[:, 0], uv[:, 1]))
    p.W = {'neck': np.full(len(V), COLLAR_BEND), 'chest': np.full(len(V), 1 - COLLAR_BEND)}
    add_builds(p, -0.45, 0.85)
    return p


def _cut_keep(V, F, g, *rest):
    """cut_by_field that also forwards one per-face label (last argument)."""
    *attrs, lab = rest
    *out, src = cut_by_field(V, F, g, *attrs, parents=True)
    return (*out, np.asarray(lab)[src].astype(int))


def make_shorts():
    def dens(V):
        w = garment_density(B.shorts, V) * np.where(V[:, 2] > 87, 0.75, 1.0)
        return np.maximum(w, 1 + 0.9 * sstep(3.6, 2.6, B.SHORTS_HEM - B.HIP[2] + V[:, 2]) * (V[:, 2] < 70))
    V, F, N, loops = resculpt(B.shorts, B.SHORTS_BOUNDS, 0.6, 3170, dens, False, 0.22, B.SHORTS_TRIMS, soft=0.45)
    V, F, N, _ = add_rims(V, F, N, loops, B.SHORTS_TRIMS, B.SHORTS_RIMS)
    V, F, _, left, N = cut_by_field(V, F, V[:, 0].copy(), N)
    V, F, _, front, N, lf = _cut_keep(V, F, V[:, 1] + 0.5, N, left)
    lab = np.where(front, 0, 2) + np.where(lf == 1, 0, 1)
    F, src, lab = split_by_face(F, lab, len(V))
    V, N = V[src], N[src]
    UV = np.zeros((len(V), 2))
    x = np.abs(V[:, 0]) - 9.9
    ang = np.arctan2(x, np.maximum(np.abs(V[:, 1] + 0.5), 1e-3)) / np.pi  # -0.5 inner .. 0.5 outer
    v = (98.0 - V[:, 2]) / 36.6
    for k, nm, sg in ((0, 'shortsFL', 1), (1, 'shortsFR', -1), (2, 'shortsBL', -1), (3, 'shortsBR', 1)):
        m = lab == k
        UV[m] = to_atlas(nm, 0.5 + sg * ang[m], v[m])
    p = Part('shorts', V, F, N, UV)
    set_weights(p, shorts_weights(V), 4)
    add_builds(p, lambda P: -0.70 - 0.25 * sstep(84.0, 89.0, P[:, 2]), lambda P: 0.95 - 0.25 * sstep(84.0, 89.0, P[:, 2]))
    return [p]


def make_socks():
    # Two segments per rib: their normals lean away from each other, so every rib shades as a round cord.
    seg = 2 * (around(SOCK_SEGMENTS) // 2)
    V, F, UV, N = ring_grid(B.sock, along(B.SOCK_AXIS), 13.0, seg, start=np.pi)
    if seg == SOCK_SEGMENTS:
        t = np.cross(N, B.SHANK.w)
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        lean = np.where(np.arange(len(V)) % (seg + 1) % 2 == 0, 1, -1) * RIB
        N = N + t * lean[:, None]
        N /= np.linalg.norm(N, axis=1, keepdims=True)
    p = Part('socks', V, F, N, to_atlas('sock', UV[:, 0], UV[:, 1]))
    # close the top edge inwards so the cuff has thickness
    n = seg + 1
    rim = V[:n]
    c = B.KNEE + B.SHANK.w * B.SOCK_TOP
    inner = c + (rim - c) * 0.80 + B.SHANK.w * 0.9
    iv = Part('socks', np.concatenate([rim, inner]), np.array([t for j in range(n - 1) for t in ((j, j + 1, n + j + 1), (j, n + j + 1, n + j))]))
    iv.F = orient(iv.V, iv.F, np.tile(-B.SHANK.w, (2 * n, 1)))
    iv.N = np.tile(-B.SHANK.w, (2 * n, 1)).astype(float)
    iv.UV = np.tile(p.UV[:n], (2, 1))
    p = join('socks', [p, iv])
    set_weights(p, ankle_split(p.V))
    p = both(p)
    # Nothing grows inside the boot, which is the same for everybody.
    grow = lambda P: sstep(11.0, 19.0, P[:, 2])
    add_builds(p, lambda P: -0.45 * grow(P), lambda P: 0.6 * grow(P))
    return [p]


SOCK_SEGMENTS = 48   # kitTexture.ts paints the valleys of the same 24 ribs
RIB = 0.15


def make_legs():
    V, F, _, N = ring_grid(B.leg, along(B.LEG_AXIS), 15.0, around(30), start=np.pi)
    p = Part('legs', V, F, N)
    set_weights(p, knee_split(V))
    p = both(p)
    add_builds(p, -0.5, 0.65)
    return [p]


def make_arms():
    # The last ring slides under the skin of the hand.
    fld = lambda P: B.arm(P) + 0.3 * sstep(23.3, 24.2, (P - B.ELB) @ B.FORE.w)
    V, F, _, N = ring_grid(fld, along(B.ARM_AXIS), 10.0, around(36), start=np.pi)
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
        w = np.where(q[:, 2] > 8.5, 1.35, np.where(q[:, 1] > 3.6, 1.25, 0.85))
        return w
    V, F, N, _ = resculpt(B.hand, B.HAND_BOUNDS, 0.2, 2300, dens, False, 0.10, B.TRIM_WRIST)
    p = join('hands', [Part('hands', V, F, N), *([_nail(*n) for n in B.nail_plates()] if DETAIL == 1 else [])])
    hand_weights(p)
    return [_identity_builds(both(p))]


def _nail(P, n):
    """A nail: a small arched plate that stands a hair off the skin."""
    V = P.reshape(-1, 3)
    for _ in range(30):
        V = V - n * np.clip(B.hand(V), -0.3, 0.5)[:, None] * 0.7
    G, _ = gradient(B.hand, V, 0.3)
    g = np.abs(np.linspace(-1, 1, 5))
    rim = np.maximum(*np.meshgrid(g, g, indexing='ij')).reshape(-1)
    V = V + G * np.where(rim > 0.9, -0.03, 0.075)[:, None]
    i = np.arange(4)[:, None] * 5 + np.arange(4)
    F = _tri(np.stack([i, i + 1, i + 6, i + 5], -1).reshape(-1, 4))
    return Part('hands', V, orient(V, F, G))


def make_gloves():
    def dens(V):
        q = (V - B.WRI) @ B.HR
        w = 1 + 0.7 * np.clip(curvature(B.glove, V, 0.5) * 0.5, 0, 1)
        return w * np.where(q[:, 2] > 8, 1.15, 0.95)
    V, F, N, loops = resculpt(B.glove, B.GLOVE_BOUNDS, 0.3, 2180, dens, False, 0.12, [B.trim_gauntlet], soft=0.28)
    V, F, N, _ = add_rims(V, F, N, loops, [B.trim_gauntlet], B.GLOVE_RIMS)
    # Seams: gauntlet, palm / backhand along the side line of the hand.
    V, F, _, cuff, N = cut_by_field(V, F, 22.4 - (V - B.ELB) @ B.FORE.w, N)
    q = (V - B.WRI) @ B.HR
    # The seam follows the bent fingers out to their tips.
    b0, b1, reach, _ = B.GLOVE_FINGERS[1]
    mid = (np.array([B.hp(0, 0, 0), B.hp(8, 0, 0), *B.finger_axis(b0, b1, reach, curl=0.55)]) - B.WRI) @ B.HR
    V, F, _, palm, N, lab = _cut_keep(V, F, np.interp(q[:, 2], mid[:, 2], mid[:, 0]) - 0.15 - q[:, 0], N, np.where(cuff, 3, 0))
    lab = np.where((lab == 0) & palm, 1, lab)
    F, src, lab = split_by_face(F, lab, len(V))
    p = Part('gloves', V[src], F, N[src])
    p.C[:, 1] = np.array([0.0, 1 / 3, 2 / 3, 1.0])[lab]
    # Strap: a clean elastic band wrapped round the wrist.
    rows = [(21.7, -0.15), (21.8, 0.42), (22.3, 0.62), (24.5, 0.62), (25.0, 0.42), (25.1, -0.15)]
    V, F, _, N = ring_grid(B.glove, [B.ELB + B.FORE.w * t for t, _ in rows], 9, around(30), start=np.pi)
    band = Part('gloves', V + N * np.repeat([o for _, o in rows], around(30) + 1)[:, None], F)
    band.C[:, 1] = 2 / 3
    p = join('gloves', [p, band])
    hand_weights(p)
    return [_identity_builds(both(p))]


def make_boots():
    def dens(V):
        """Detail for collar, lacing and the layered panels; little for what touches the grass."""
        q, _ = B.boot_local(V)
        w = np.where(V[:, 2] < 1.5, 0.35, 1.0)
        w = np.maximum(w, 1.5 * ((np.abs(q[:, 0]) < 3.2) & (q[:, 1] > 2.5) & (q[:, 1] < 14.5) & (q[:, 2] > 4)))
        return np.maximum(w, 2.1 * (np.abs(q[:, 2] - B.boot_opening(q[:, 1])) < 1.0) * (q[:, 1] < 5.5))
    pieces = []
    # Upper, sole and tongue are meshed one by one: where they meet, the line is exact.
    for i, (size, h) in enumerate(((1190, 0.17), (440, 0.17), (240, 0.17))):
        V, F, N, _ = resculpt(B.boot_piece(i), B.BOOT_BOUNDS, h, size, dens, False, 0.07, [B.boot_hidden(i)], soft=0.14)
        q = Part('boots', V, F, N)
        q.C[:, 1] = i / 3
        pieces.append(q)
    up = B.fp(0, 0, 1) - B.fp(0, 0, 0)
    laces = [sweep('boots', c[::1 if DETAIL == 1 else 2], 0.34, 4, up) for c in B.boot_laces()]
    for a in laces:
        a.C[:, 1] = 2 / 3
    rings = [_eyelet(c) for side in B.boot_eyelets() for c in side] if DETAIL == 1 else []
    edge = sweep('boots', B.boot_collar(31 if DETAIL == 1 else 15), 0.52, 7 if DETAIL == 1 else 5, up)
    sewn = [sweep('boots', c, 0.13, 3, up) for c in B.boot_stitches()] if DETAIL == 1 else []
    p = join('boots', [*pieces, *[_stud(*c) for c in B.boot_studs()], edge, *laces, *rings, *sewn])
    # UV: lateral / medial side projection for the stripe graphic (f along, z up).
    q = (p.V - np.array([B.ANK[0], B.ANK[1], 0])) @ B.FR
    p.UV = np.stack([np.clip((q[:, 1] + 10) / 34, 0, 1), np.clip(q[:, 2] / 18, 0, 1)], 1)
    set_weights(p, boot_split(p.V), 1)
    return [_identity_builds(both(p))]


def boot_split(P):
    """A low boot is stiff round the ankle and bends only at the ball of the foot."""
    toe = sstep(-1.8, 2.4, (P - B.BALL) @ B.FT)
    return {'foot_L': 1 - toe, 'toes_L': toe}


def _stud(a, b, ra, rb):
    """A cone with a bevelled tip."""
    n = 7 if DETAIL == 1 else 5
    t = np.arange(n) * 2 * np.pi / n
    ring = lambda c, r: c + np.stack([np.cos(t) * r, np.sin(t) * r, 0 * t], 1)
    k = b + (a - b) * 0.16
    V = np.concatenate([ring(a, ra), ring(k, rb), ring(b, rb * 0.72)])
    i, j = np.arange(n), (np.arange(n) + 1) % n
    F = [np.stack(x, 1) for m in range(2) for x in ((m * n + i, m * n + j, m * n + n + j), (m * n + i, m * n + n + j, m * n + n + i))]
    F = np.concatenate([*F, np.stack([np.full(n - 2, 2 * n), 2 * n + 1 + i[:-2], 2 * n + 2 + i[:-2]], 1)])
    out = V - (a + b) / 2
    p = Part('boots', V, orient(V, F, out / np.linalg.norm(out, axis=1, keepdims=True)))
    p.C[:, 1] = 1 / 3
    return p


def _eyelet(c, sides=6):
    """A small punched ring round a lace hole."""
    n, _ = gradient(B.boot, c[None], 0.5)
    n = n[0]
    u = np.cross(n, B.FT)
    u /= np.linalg.norm(u)
    w = np.cross(n, u)
    a = np.arange(sides) * 2 * np.pi / sides
    ring = lambda r, h: c + n * h + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * w) * r
    V = np.concatenate([ring(0.52, -0.06), ring(0.40, 0.14), ring(0.22, 0.02)])
    i = np.arange(sides)
    j = (i + 1) % sides
    F = np.concatenate([np.concatenate([np.stack([k * sides + i, k * sides + j, (k + 1) * sides + j], 1), np.stack([k * sides + i, (k + 1) * sides + j, (k + 1) * sides + i], 1)]) for k in range(2)])
    return Part('boots', V, orient(V, F, np.tile(n, (len(V), 1))))


def majority(F, label, rounds=3):
    """Give every face the label most of its neighbours have, so locks meet in clean lines instead of a sawtooth."""
    E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), axis=1)
    owner = np.tile(np.arange(len(F)), 3)
    o = np.lexsort((E[:, 1], E[:, 0]))
    pair = np.flatnonzero((E[o][1:] == E[o][:-1]).all(1))
    near = np.repeat(np.arange(len(F))[:, None], 3, 1)
    a, b = o[pair], o[pair + 1]
    near[owner[a], a // len(F)] = owner[b]
    near[owner[b], b // len(F)] = owner[a]
    for _ in range(rounds):
        x, y, z = label[near].T
        label = np.where((x == y) | (x == z), x, np.where(y == z, y, label))
    return label


def strand_direction(q, src, F, rounds=6):
    """Unit direction root to tip at every vertex, from the strand coordinates, smoothed over the welded surface `F`.

    Highlights follow it; taken per triangle in the shader they would break into facets."""
    P, t = q.V[q.F], q.UV[q.F][:, :, 1]
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    area = np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    g = sum(t[:, i, None] * np.cross(n / area, P[:, (i + 2) % 3] - P[:, (i + 1) % 3]) for i in range(3))
    g = g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-12) * area
    count = int(src.max()) + 1
    T, N = np.zeros((count, 3)), np.zeros((count, 3))
    for i in range(3):
        np.add.at(T, src[q.F[:, i]], g)
        np.add.at(N, src[q.F[:, i]], n)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    for _ in range(rounds):
        T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
        S = T.copy()
        np.add.at(S, E[:, 0], 0.5 * T[E[:, 1]])
        np.add.at(S, E[:, 1], 0.5 * T[E[:, 0]])
        T = S - N * np.einsum('ij,ij->i', S, N)[:, None]
    T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
    return T[src]


def spread(F, a, rounds):
    """Blend a value per vertex with its neighbours."""
    E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    E = np.concatenate([E, E[:, ::-1]])
    near = np.maximum(np.bincount(E[:, 0], minlength=len(a)), 1)
    for _ in range(rounds):
        a = 0.4 * a + 0.6 * np.bincount(E[:, 0], a[E[:, 1]], len(a)) / near
    return a


def comb(p, style, height):
    """Split a hair part into its locks and store the strand coordinates; `height` is the distance to the skin (cm).

    Neighbouring locks keep their own normals, so each one reads as a layer over the next instead of melting into it."""
    label, at = HR.strands(style, p.V, p.F)
    low = int(label.min())
    label = majority(p.F, label - low)
    F, src, lab = split_by_face(p.F, label, len(p.V))
    own = vertex_normals(p.V[src], F, weld=False)
    N = mix(p.N[src], own, 0.35)
    q = Part(p.name, p.V[src], F, N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9), np.zeros((len(src), 2)), p.C[src])
    r = np.random.default_rng(7)
    h = height[src]
    for k in np.unique(lab):
        m = np.flatnonzero(lab == k)
        x, t, way = at(src[m], int(k) + low)
        q.UV[m, 0] = (x + 24.0 + r.uniform(0, 14)) / HR.STRAND_SPAN
        q.UV[m, 1] = (t + r.uniform(0, 14) + 4.0) / HR.STRAND_SPAN
        q.C[m, 1] = np.clip(0.55 * q.C[m, 1] + 0.45 * way, 0, 1)
    q.C[:, 1] = spread(p.F, np.bincount(src, q.C[:, 1], len(p.V)) / np.maximum(np.bincount(src, minlength=len(p.V)), 1), 2)[src]
    q.C[:, 2] = sstep(-0.10, 0.42, h)
    q.C[:, 3] = HR.FRIZZ.get(style, 0.0)
    q.T = strand_direction(q, src, p.F)
    q.morphs = {k: V1[src] for k, V1 in p.morphs.items()}
    return q


def settle(fld, V, F, style, rounds=2):
    """Slide the vertices next to a crease between two locks onto it, so locks end in clean lines instead of chips."""
    loose = np.ones(len(V), bool)
    for L in border_loops(F):
        loose[L] = False
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    for _ in range(rounds):
        n0 = face_normals(V, F)
        reach = np.full(len(V), 9.0)
        np.minimum.at(reach, e.reshape(-1), np.repeat(np.linalg.norm(V[e[:, 0]] - V[e[:, 1]], axis=1), 2))
        D, two = HR.creases(style, V)
        i = np.arange(len(V))
        gap = D[i, two[:, 1]] - D[i, two[:, 0]]
        G = np.stack([(lambda A: A[i, two[:, 1]] - A[i, two[:, 0]])(HR.creases(style, V + d)[0]) - gap for d in np.eye(3) * 0.06], 1) / 0.06
        N, _ = gradient(fld, V, 0.1)
        G -= N * np.einsum('ij,ij->i', G, N)[:, None]
        g2 = np.einsum('ij,ij->i', G, G)
        go = loose & (g2 > 0.15) & (gap < 0.5 * reach * np.sqrt(np.maximum(g2, 1e-9)))
        W = V.copy()
        W[go] -= G[go] * (gap[go] / g2[go])[:, None]
        W = project(fld, W, 2, 0.1, 0.25)
        W[~loose] = V[~loose]
        # Whatever folds a triangle over goes back.
        for _ in range(6):
            n1 = face_normals(W, F)
            c = np.einsum('ij,ij->i', n0, n1) / np.maximum(np.linalg.norm(n0, axis=1) * np.linalg.norm(n1, axis=1), 1e-12)
            thin = np.linalg.norm(n1, axis=1) < 0.12 * np.linalg.norm(n0, axis=1)
            bad = np.unique(F[(c < 0.45) | thin])
            if not len(bad):
                break
            W[bad] = V[bad]
        V = W
    return V


def make_locks(style):
    """Hair built lock by lock (char_ribbon.py): strand coordinates, normals and points come from the curves themselves."""
    make, calm = HR.SCULPTED[style]
    patches = make()
    V, F, N, T, X, way, density, owner = RB.gather(patches, lambda q: HR.skull(HR.loc(H.to_world(q))[1]) < -0.25)
    p = Part('hair_' + style, H.to_world(V), F, N)
    shift = np.random.default_rng(7).uniform(0, 14, (len(patches), 2))
    p.UV = (X * np.array(calm) + np.array([24.0, 4.0]) + shift[owner]) / HR.STRAND_SPAN
    p.C[:, 1], p.C[:, 2], p.C[:, 3] = mix(0.42, 1.0, way), density, HR.FRIZZ.get(style, 0.0)
    p.T = T
    return p


def make_hair(style):
    p = make_locks(style) if style in HR.SCULPTED else make_coat(style)
    if style in ('long', 'braids'):
        c = 0.55 * sstep(-6.0, -17.0, H.to_face(p.V)[:, 2])
        set_weights(p, {'head': 1 - c, 'neck': c * 0.6, 'chest': c * 0.4})
    else:
        rigid(p, 'head')
    p.morphs['band'] = HR.press(style, p.V)
    return [p]


def make_coat(style):
    """Hair without separate locks, or with very many: one skin over the whole field."""
    fld, tris = HR.HAIR[style]

    def dens(V):
        """Detail goes to lock ridges, to the hairline and to hanging tips."""
        w = 1 + (0.2 if style == 'buzz' else 1.1) * np.clip(curvature(fld, V, 0.6) * 0.5, 0, 1)
        return np.maximum(w, 1 + 0.5 * sstep(0.8, 0.2, HR.skull(HR.loc(V)[1])))
    # The hair ends just under the skin; nothing is hidden inside the head.
    trims = [lambda P: -(HR.skull(HR.loc(P)[1]) * H.HS + 0.12), HR.trim_ear]
    V, F, N, _ = resculpt(fld, HR.hair_bounds(style), 0.42, tris, dens, False, 0.16, trims, soft=0.22)
    if style not in ('buzz', 'afro'):
        V = settle(fld, V, F, style)
        G, _ = gradient(fld, V, 0.22)
        own = vertex_normals(V, F)
        N = np.where((np.einsum('ij,ij->i', G, own) < 0.35)[:, None], own, G)
    p = Part('hair_' + style, V, F, N)
    s = HR.skull(HR.loc(V)[1])
    p.C[:, 1] = sstep(0.4, max(1.3, float(np.percentile(s, 96))), s)
    return comb(p, style, s)


def make_facial(style):
    fld, tris = HR.FACIAL[style]
    V, F, N = sculpt(fld, HR.FACIAL_BOUNDS, 0.2, tris, None, 1.0, False, 0.14, 1,
                     keep=lambda V: H.face(V) > -0.35)
    V0 = V
    p = Part('fhair_' + style, X.shape(V0), F)
    p.N = _relit(V0, p.V, F, N)
    p.C[:, 1] = sstep(0.0, 1.3, H.face(V0))
    for k in X.FACES:
        p.morphs[k] = X.preset(X.temper(V0, k), k)
    for k in X.EXPR:
        p.morphs[k] = X.emote(V0, k, ridge=False)
    p = comb(p, style, H.face(V0))
    rigid(p, 'head')
    return [p]


def _ring(name, field, a, w, rows, reach, seg):
    """Elastic band round a limb: `rows` are (cm along the axis from `a`, cm over the field)."""
    V, F, UV, N = ring_grid(field, [a + w * t for t, _ in rows], reach, seg, start=np.pi)
    N -= w * (N @ w)[:, None]
    V = V + N / np.linalg.norm(N, axis=1, keepdims=True) * np.repeat([o for _, o in rows], seg + 1)[:, None]
    return Part(name, V, F, None, UV)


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
    rows = [(17.2, -0.05), (17.25, 0.55), (17.7, 0.95), (18.6, 1.12), (19.9, 1.15), (21.2, 1.12), (22.1, 0.95), (22.55, 0.55), (22.6, -0.05)]
    p = _ring('acc_wristbands', B.arm, B.ELB, B.FORE.w, rows, 9, around(28))
    set_weights(p, arm_split(p.V))
    out.append(both(p))
    # Captain's armband over the upper roll of the left cuff: like the cuff it is a ring that follows the arm alone.
    lo, hi = B.ROLLS[0] - 2.3, B.ROLLS[0] + 1.45
    rows = [(lo, -0.1), (lo + 0.05, 0.60), (lo + 0.45, 1.0), (lo + 1.2, 1.25), (hi - 1.2, 1.30), (hi - 0.45, 1.20), (hi - 0.05, 0.85), (hi, 0.2)]
    p = _ring('acc_captain', lambda P: B.CUFF(P) - 0.35, B.SHO, B.UPPER.w, rows, 12, around(36))
    rigid(p, 'upperArm_L')
    add_builds(p, -1.10, 1.60)
    out.append(p)
    return out


# Detail of the light model as a share of the full one.
LITE = 0.42

JOBS = {
    'head': make_head, 'eyes': make_eyes, 'brows': make_brows, 'mouth': make_mouth,
    'shirt_short': lambda: make_shirt(False), 'shirt_long': lambda: make_shirt(True), 'shorts': make_shorts, 'socks': make_socks,
    'legs': make_legs, 'arms': make_arms, 'hands': make_hands, 'gloves': make_gloves, 'boots': make_boots, 'accessories': make_accessories,
    **{'hair_' + s: (lambda s=s: make_hair(s)) for s in (*HR.HAIR, *HR.SCULPTED)},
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


def soften_ao(p, rounds=3, floor=0.34):
    """Single dark corners between two locks would show as black triangles: spread them over their neighbours."""
    _, weld = np.unique(np.round(p.V, 3), axis=0, return_inverse=True)
    weld = weld.reshape(-1)
    a = spread(weld[p.F], np.bincount(weld, p.C[:, 0]) / np.bincount(weld), rounds)
    p.C[:, 0] = (floor + (1 - floor) * a)[weld]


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
    # Where the jaw rolls into the neck the bake draws a hard black line, one vertex wide: spread it into a shade.
    _, weld = np.unique(np.round(h.V, 3), axis=0, return_inverse=True)
    weld = weld.reshape(-1)
    soft = spread(weld[h.F], np.bincount(weld, h.C[:, 0]) / np.bincount(weld), 8)[weld]
    q = H.to_face(h.V)
    under = sstep(1.9, 0.9, np.abs(H.jawline(np.abs(q) * [1, 0, 0] + q * [0, 1, 1]))) * sstep(-3.0, -1.0, q[:, 1]) * (q[:, 2] < -5)
    h.C[:, 0] = mix(h.C[:, 0], np.maximum(soft, 0.42), under)
    # Lash line, inside of the mouth and the thread between the lips stay matt and dark: no light of their own in the corners.
    h.C[:, 0] = np.where(h.C[:, 3] > 0.5, np.minimum(h.C[:, 0], 0.08), h.C[:, 0])
    keeper = [one(n) for n in ('head', 'shirt_long', 'shorts', 'gloves')]
    bake_ao([keeper[1], keeper[3]], keeper)
    # The bake sees the arms hanging: what they hide under the sleeve must not stay as a stain when they go up.
    for p in (body[1], keeper[1]):
        near = np.maximum(p.W.get('armpit_L', 0) + p.W.get('armpit_R', 0), (p.UV[:, 0] > 0.72) * (p.UV[:, 1] < 0.5))
        p.C[:, 0] = np.maximum(p.C[:, 0], mix(p.C[:, 0], 1.0, 0.75 * near))
    hd = one('head')
    for n in JOBS:
        if n.startswith(('hair_', 'fhair_')):
            bake_ao([one(n)], [one(n), hd], 9.0, 32)
            soften_ao(one(n), floor=0.52 if n[5:] in HR.SCULPTED else 0.34)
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
    a.add_argument('--lite', action='store_true', help='the light model for crowds of players and weak machines: footballer-lite.glb')
    o = a.parse_args()
    if o.lite:
        os.environ['M11_DETAIL'] = str(LITE)
        o.cache += '-lite'
        o.out = o.out.replace('footballer.glb', 'footballer-lite.glb')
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
