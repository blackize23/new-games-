"""Adaptive isotropic remeshing on an implicit surface (agent 02).

Split / collapse / flip / tangential relaxation (Botsch & Kobbelt) with a sizing field, every
vertex re-projected on the sculpt. Gives even, well shaped triangles where a face or a shirt has to
bend, and spends the budget where the sizing field asks for it.
"""
from __future__ import annotations

import numpy as np

from char_sdf import gradient, project


def _edges(F):
    """Unique edges, faces per edge (-1 when open) and the index of the edge opposite each corner."""
    e = np.concatenate([F[:, [1, 2]], F[:, [2, 0]], F[:, [0, 1]]])
    s = np.sort(e, 1)
    u, inv = np.unique(s, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    m = len(F)
    ef = np.full((len(u), 2), -1)
    ec = np.full((len(u), 2), -1)
    for k in range(3):
        idx = inv[k * m:(k + 1) * m]
        for i, ed in enumerate(idx):
            j = 0 if ef[ed, 0] < 0 else 1
            ef[ed, j] = i
            ec[ed, j] = k
    return u, ef, ec, inv.reshape(3, m).T


def _split(V, F, L, pin):
    u, ef, _, fe = _edges(F)
    d = np.linalg.norm(V[u[:, 0]] - V[u[:, 1]], axis=1)
    lim = (L[u[:, 0]] + L[u[:, 1]]) / 2 * 1.36
    r = d / lim
    # an edge is split when it is the worst edge of both its faces
    worst = np.argmax(r[fe], 1)
    we = fe[np.arange(len(F)), worst]
    ok = r > 1
    for j in (0, 1):
        has = ef[:, j] >= 0
        ok[has] &= we[ef[has, j]] == np.flatnonzero(has)
    if not ok.any():
        return V, F, L, pin, 0
    ids = np.flatnonzero(ok)
    new = np.full(len(u), -1)
    new[ids] = len(V) + np.arange(len(ids))
    a, b = u[ids].T
    open_e = ef[ids, 1] < 0
    V2 = np.concatenate([V, (V[a] + V[b]) / 2])
    L2 = np.concatenate([L, (L[a] + L[b]) / 2])
    p2 = np.concatenate([pin, open_e.astype(np.int8)])
    n = new[we]
    hit = (n >= 0)
    keep = F[~hit]
    f = F[hit]
    k = worst[hit]
    n = n[hit]
    i = np.arange(len(f))
    c, p, q = f[i, k], f[i, (k + 1) % 3], f[i, (k + 2) % 3]
    return V2, np.concatenate([keep, np.stack([c, p, n], 1), np.stack([c, n, q], 1)]), L2, p2, len(ids)


def _collapse(V, F, L, pin):
    u, ef, _, _ = _edges(F)
    d = np.linalg.norm(V[u[:, 0]] - V[u[:, 1]], axis=1)
    lim = (L[u[:, 0]] + L[u[:, 1]]) / 2 * 0.74
    cand = np.flatnonzero(d < lim)
    if not len(cand):
        return V, F, L, pin, 0
    cand = cand[np.argsort(d[cand] / lim[cand])]
    vf = [[] for _ in range(len(V))]
    for i, f in enumerate(F.tolist()):
        for v in f:
            vf[v].append(i)
    Fl = F.tolist()
    locked = np.zeros(len(V), bool)
    dead = np.zeros(len(F), bool)
    remap = np.arange(len(V))
    V = V.copy()
    n = 0
    for e in cand:
        a, b = int(u[e, 0]), int(u[e, 1])
        if locked[a] or locked[b]:
            continue
        border = ef[e, 1] < 0
        if pin[a] and pin[b] and (not border or pin[a] + pin[b] == 4):
            continue
        if pin[b] > pin[a]:
            a, b = b, a
        target = V[a] if pin[a] > pin[b] else (V[a] + V[b]) / 2
        na = {v for i in vf[a] for v in Fl[i]}
        nb = {v for i in vf[b] for v in Fl[i]}
        if len((na & nb) - {a, b}) != (1 if border else 2):
            continue
        ring = na | nb
        if any(locked[v] for v in ring):
            continue
        # reject flips and overlong results
        ok = True
        for s in (a, b):
            for i in vf[s]:
                t = Fl[i]
                if a in t and b in t:
                    continue
                p = V[t]
                q = np.array([target if v == s else V[v] for v in t])
                n0 = np.cross(p[1] - p[0], p[2] - p[0])
                n1 = np.cross(q[1] - q[0], q[2] - q[0])
                if n0 @ n1 <= 0.25 * np.linalg.norm(n0) * np.linalg.norm(n1):
                    ok = False
                    break
            if not ok:
                break
        if not ok or max(np.linalg.norm(V[v] - target) / max(L[v], 1e-6) for v in ring if v not in (a, b)) > 1.36:
            continue
        V[a] = target
        remap[b] = a
        for i in vf[b]:
            if a in Fl[i]:
                dead[i] = True
        for v in ring:
            locked[v] = True
        n += 1
    F = remap[F]
    dead |= (F[:, 0] == F[:, 1]) | (F[:, 1] == F[:, 2]) | (F[:, 0] == F[:, 2])
    F = F[~dead]
    used = np.unique(F)
    m = np.full(len(V), -1)
    m[used] = np.arange(len(used))
    return V[used], m[F], L[used], pin[used], n


def _flip(V, F, N, pin):
    u, ef, ec, _ = _edges(F)
    val = np.bincount(F.reshape(-1), minlength=len(V))
    want = np.where(pin > 0, 4, 6)
    F = F.copy()
    done = np.zeros(len(F), bool)
    have = set(map(tuple, u.tolist()))
    n = 0
    for e in np.flatnonzero(ef[:, 1] >= 0):
        f0, f1 = ef[e]
        if done[f0] or done[f1]:
            continue
        a, b = u[e]
        c, d = F[f0, ec[e, 0]], F[f1, ec[e, 1]]
        if c == d or (min(c, d), max(c, d)) in have:
            continue
        before = abs(val[a] - want[a]) + abs(val[b] - want[b]) + abs(val[c] - want[c]) + abs(val[d] - want[d])
        after = abs(val[a] - 1 - want[a]) + abs(val[b] - 1 - want[b]) + abs(val[c] + 1 - want[c]) + abs(val[d] + 1 - want[d])
        if after >= before:
            continue
        # f0 = (c, p, q) with edge p-q
        k = ec[e, 0]
        p, q = F[f0, (k + 1) % 3], F[f0, (k + 2) % 3]
        t0, t1 = (c, p, d), (c, d, q)
        nr = N[[a, b, c, d]].sum(0)
        s0 = np.sign(np.cross(V[p] - V[c], V[q] - V[c]) @ nr)
        bad = False
        for t in (t0, t1):
            x = np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]])
            if s0 * (x @ nr) < 0.55 * np.linalg.norm(x) * np.linalg.norm(nr):
                bad = True
        if bad:
            continue
        F[f0], F[f1] = t0, t1
        done[f0] = done[f1] = True
        have.add((min(c, d), max(c, d)))
        val[a] -= 1
        val[b] -= 1
        val[c] += 1
        val[d] += 1
        n += 1
    return F, n


def _relax(V, F, N, L, pin, lam=0.6):
    from scipy.sparse import coo_matrix
    n = len(V)
    A = np.zeros((n, 3))
    w = np.zeros(n)
    c = V[F].mean(1)
    ar = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1) / np.maximum(L[F].mean(1) ** 2, 1e-9)
    for k in range(3):
        np.add.at(A, F[:, k], c * ar[:, None])
        np.add.at(w, F[:, k], ar)
    g = A / np.maximum(w, 1e-12)[:, None]
    d = g - V
    d -= N * np.einsum('ij,ij->i', d, N)[:, None]
    out = V + d * lam
    # Border vertices slide along the border only; corners stay.
    if pin.any():
        e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
        u, cnt = np.unique(e, axis=0, return_counts=True)
        b = u[cnt == 1]
        M = coo_matrix((np.ones(len(b) * 2), (np.r_[b[:, 0], b[:, 1]], np.r_[b[:, 1], b[:, 0]])), shape=(n, n)).tocsr()
        deg = np.asarray(M.sum(1)).ravel()
        ok = (pin == 1) & (deg == 2)
        avg = (M @ V) / np.maximum(deg, 1)[:, None]
        out[pin > 0] = V[pin > 0]
        out[ok] = V[ok] + (avg[ok] - V[ok]) * 0.35
    return out


def refine(field, V, F, trims, size, band=0.45, eps=0.1):
    """Split the mesh near the trims until its edges are shorter than `size`, so that narrow slits cut cleanly."""
    pin = np.zeros(len(V), np.int8)
    for _ in range(12):
        near = np.min([np.abs(t(V)) for t in trims], 0) < band
        L = np.where(near, size, 1e3)
        n0 = len(V)
        V, F, _, pin, n = _split(V, F, L, pin)
        if n < 4:
            break
        V[n0:] = project(field, V[n0:], 1, eps, 0.3)
    return V, F


def vertex_dirs(V, F):
    """Area weighted geometric normals (sign follows the winding)."""
    fn = -np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    N = np.zeros_like(V)
    for k in range(3):
        np.add.at(N, F[:, k], fn)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def on_trim(field, trims, P, eps, steps=3):
    """Slide points onto the intersection of the sculpt with the nearest trim surface."""
    P = P.copy()
    G = np.stack([np.abs(t(P)) for t in trims], 1)
    which = G.argmin(1)
    for i, t in enumerate(trims):
        m = which == i
        if not m.any():
            continue
        Q = P[m]
        for _ in range(steps):
            Q = project(field, Q, 1, eps, 0.4)
            g, mag = gradient(t, Q, 0.05)
            n, _ = gradient(field, Q, eps)
            tan = g - n * np.einsum('ij,ij->i', g, n)[:, None]
            k = np.maximum(np.einsum('ij,ij->i', tan, tan), 0.15)
            Q = Q - tan * np.clip(t(Q) / np.maximum(mag, 0.2) / k, -0.5, 0.5)[:, None]
        P[m] = Q
    return P


def remesh(field, V, F, target, density, eps=0.12, iters=9, trims=(), limit=0.4, anchors=()):
    """Remesh to ~target triangles. `density(P)` >= 0 is a relative linear resolution (2 = edges half as long).

    Open edges either lie on the x = 0 mirror plane or on one of the `trims` (scalar fields whose zero
    set crosses the sculpt); both are preserved exactly. The border vertex nearest to every anchor point never moves."""
    V = V.copy()
    e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
    u, cnt = np.unique(e, axis=0, return_counts=True)
    b = u[cnt == 1]
    pin = np.zeros(len(V), np.int8)
    pin[b.reshape(-1)] = 1
    mid = np.abs(V[:, 0]) < 1e-6
    # A corner is where a trim meets the mirror plane: one border edge on the plane, one off it.
    on = mid[b[:, 0]] & mid[b[:, 1]]
    has = np.zeros((len(V), 2), bool)
    for k in range(2):
        has[b[on, k], 0] = True
        has[b[~on, k], 1] = True
    pin[has.all(1) & mid] = 2
    for a in anchors:
        i = np.flatnonzero(pin)
        pin[i[np.linalg.norm(V[i] - a, axis=1).argmin()]] = 2

    def constrain(V, F, steps):
        n = vertex_dirs(V, F)
        g, _ = gradient(field, V, eps)
        P = project(field, V, steps, eps, limit)
        keep = (pin > 0) | (np.einsum('ij,ij->i', n, g) < 0.1)
        P[keep] = V[keep]
        mid = (np.abs(V[:, 0]) < 1e-6) & (pin > 0)
        m = mid & (pin == 1)
        if m.any():
            Q = project(field, V[m], steps, eps, limit)
            Q[:, 0] = 0
            P[m] = Q
        t = (pin > 0) & ~m
        if t.any() and len(trims):
            Q = on_trim(field, trims, V[t], eps)
            Q[mid[t], 0] = 0
            fixed = (pin[t] == 2) & ~mid[t]
            Q[fixed] = V[t][fixed]
            P[t] = Q
        return P

    # triangles needed for unit scale: area / (sqrt(3)/4 L²)
    c = V[F].mean(1)
    ar = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1) / 2
    s = np.sqrt(np.sum(ar * density(c) ** 2) / (0.433 * target))
    for it in range(iters):
        L = s / np.maximum(density(V), 1e-3)
        for _ in range(4 if it == 0 else 2):
            V, F, L, pin, n = _split(V, F, L, pin)
            if n < 4:
                break
        for _ in range(40 if it == 0 else 3):
            V, F, L, pin, n = _collapse(V, F, L, pin)
            if n < 4 or n < 0.004 * len(V):
                break
        F, _ = _flip(V, F, vertex_dirs(V, F), pin)
        for _ in range(2):
            V = _relax(V, F, vertex_dirs(V, F), L, pin)
        V = constrain(V, F, 1)
        if it > 1:
            s *= np.clip(np.sqrt(len(F) / target), 0.9, 1.1)
    return constrain(V, F, 2), F
