"""Sculpted locks as direct meshes: a curve, a lens-shaped section with grooves, a profile that swells to its belly and closes in a point (hair).

The isosurface remesher rounds tips off and welds neighbours together. A lock built from its own curve keeps its edges, its point and its
strand coordinates exactly, and the groove between two locks is simply where one goes under the other.
Coordinates are face space (char_head.to_face).
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from char_mesh import DETAIL
from char_sdf import curve, mix, sstep


@dataclass
class Patch:
    """A piece of hair surface. V, N, T in face space; X = cm across and along the strands; way = 0 at the root, 1 at the tip."""
    V: np.ndarray
    F: np.ndarray
    N: np.ndarray
    T: np.ndarray
    X: np.ndarray
    way: np.ndarray
    density: np.ndarray
    inside: object = None        # field of the lock: below 1 inside


def _unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


def _detail(n, least):
    return max(least, int(round(n * DETAIL ** 0.5)))


def ribbon(pts, width, thick, up, root=0.55, belly=0.42, tip=1.0, lobes=3, groove=0.16, twist=(0.0, 0.0), skew=0.0, under=0.55, rings=13, fat=None, per=4, seed=0):
    """One lock.

    pts: control points root to tip · width, thick: half measures at the belly · up: centre the lock turns its back to (3,), or the direction
    its crest faces at every control point (k, 3) · root: share of the width at the root · tip: below 1 blunter, above 1 finer
    lobes, groove: strands the crest is divided in and the depth of the valleys between them, share of the thickness
    twist: degrees the section turns round the curve at root and tip · skew: moves the crest to one edge · under: thickness of the hidden side
    per: facets on every strand · fat: thickness profile from root to tip that replaces the one of the width."""
    K = 161
    c = curve(pts, K)
    step = np.linalg.norm(np.diff(c, axis=0), axis=1)
    run = np.concatenate([[0], np.cumsum(step)])
    # Equal steps along the curve, whatever the spacing of the control points.
    s = np.linspace(0, 1, K)
    at = np.interp(s * run[-1], run, s)
    c = np.stack([np.interp(at, s, c[:, i]) for i in range(3)], 1)
    run = s * run[-1]
    T = _unit(np.gradient(c, axis=0))
    up = np.asarray(up, float)
    O = c - up if up.ndim == 1 else curve(up, K)[np.clip((at * (K - 1)).round().astype(int), 0, K - 1)]
    O = _unit(O - T * np.einsum('ij,ij->i', O, T)[:, None])
    S = np.cross(T, O)
    a = np.radians(mix(twist[0], twist[1], s))[:, None]
    O, S = O * np.cos(a) + S * np.sin(a), S * np.cos(a) - O * np.sin(a)
    # Frames smoothed along the curve: a lock never shows where its control points are.
    for _ in range(6):
        O[1:-1] = (O[:-2] + 2 * O[1:-1] + O[2:]) / 4
        S[1:-1] = (S[:-2] + 2 * S[1:-1] + S[2:]) / 4
    O, S = _unit(O), _unit(S)
    grow = np.where(s < belly, mix(root, 1.0, np.sin(np.clip(s / belly, 0, 1) * np.pi / 2)), np.cos(np.clip((s - belly) / (1 - belly), 0, 1) * np.pi / 2) ** tip)
    w = width * np.maximum(grow, 0.0)
    h = thick * (np.maximum(grow, 0.0) ** 0.8 if fat is None else np.interp(s, np.linspace(0, 1, len(fat)), fat) * np.minimum(1, (np.maximum(grow, 0) / 0.4) ** 0.8))
    fade = groove * sstep(0.0, 0.22, s) * (1 - 0.6 * sstep(0.75, 1.0, s))
    off = 0.16 * np.sin(seed * 2.4 + 1.0)

    def point(si, u, top):
        """Surface at the share `si` of the length and `u` of the width, crest (top = 1) or hidden side (0)."""
        f = lambda A: np.stack([np.interp(si, s, A[:, i]) for i in range(3)], -1)
        W, H, G = np.interp(si, s, w), np.interp(si, s, h), np.interp(si, s, fade)
        dome = np.maximum(1 - np.abs(u) ** 2.3, 0) ** 0.72
        v = u + off * (1 - u * u)                                 # strands are never equally wide
        ridge = np.abs(np.sin(np.pi * lobes * (v + 1) / 2)) ** 0.8 - 0.75 if lobes > 1 else 0.0
        y = np.where(top, dome * (1 + skew * u) + G * ridge * sstep(1.0, 0.72, np.abs(u)) * 1.35, -under * dome)
        return f(c) + f(S) * (u * W)[..., None] + f(O) * (y * H)[..., None]

    per = _detail(per, 2)
    grid = np.linspace(-1, 1, lobes * per + 1)
    for _ in range(4):                                            # solve v(u) = grid, so the valleys fall on vertices
        grid = grid - (grid + off * (1 - grid * grid) - np.linspace(-1, 1, lobes * per + 1)) / (1 - 2 * off * grid)
    low = np.array([0.62, 0.0, -0.62]) if DETAIL > 0.6 else np.array([0.0])
    u = np.concatenate([grid, low])
    top = np.concatenate([np.ones(len(grid), bool), np.zeros(len(low), bool)])
    n, m = _detail(rings, 7), len(u)
    # Rings closer together towards the tip, where the curve bends most.
    ring = np.linspace(0, 1, n + 1)[:-1] ** 0.86
    si, ui, ti = np.repeat(ring, m), np.tile(u, n), np.tile(top, n)
    V = point(si, ui, ti)
    d = 0.5 / n
    Ts = point(np.minimum(si + d, 0.995), ui, ti) - point(np.maximum(si - d, 0), ui, ti)
    e = 0.5 / (lobes * per)
    # At the sharp edges the slope is taken a little inside, half way between crest and hidden side.
    uc = np.clip(ui, -0.93, 0.93)
    A = point(si, uc + e * 0.9, ti) - point(si, uc - e * 0.9, ti)
    N = np.cross(A, Ts)
    mid = np.stack([np.interp(si, s, c[:, i]) for i in range(3)], 1)
    Oi = np.stack([np.interp(si, s, O[:, i]) for i in range(3)], 1)
    Si = np.stack([np.interp(si, s, S[:, i]) for i in range(3)], 1)
    N *= np.sign(np.einsum('ij,ij->i', N, Oi * np.where(ti, 1.0, -1.0)[:, None]))[:, None]
    N = _unit(N)
    edge = sstep(0.80, 1.0, np.abs(ui))[:, None]
    N = _unit(N * (1 - 0.55 * edge) + Si * np.sign(ui)[:, None] * 0.55 * edge)
    # The point of the lock.
    V = np.vstack([V, c[-1]])
    N = np.vstack([N, _unit(T[-1] * 0.7 + O[-1] * 0.7)])
    Td = np.vstack([_unit(Ts), T[-1]])
    i = np.arange(n - 1)[:, None] * m + np.arange(m)[None]
    j = np.arange(n - 1)[:, None] * m + (np.arange(m)[None] + 1) % m
    i, j = i.ravel(), j.ravel()
    last = (n - 1) * m
    F = np.concatenate([np.stack([i, j, j + m], 1), np.stack([i, j + m, i + m], 1),
                        np.stack([last + np.arange(m), last + (np.arange(m) + 1) % m, np.full(m, n * m)], 1)])
    X = np.stack([np.append(ui * width, 0.0), np.append(si * run[-1], run[-1])], 1)
    way = np.append(si, 1.0)

    def inside(P):
        """About 0 on the curve, 1 on the skin of the lock."""
        k = np.argmin(((P[:, None] - c[None, ::4]) ** 2).sum(2), 1) * 4
        r = P - c[k]
        x, y, z = (np.einsum('ij,ij->i', r, M[k]) for M in (S, O, T))
        hh = np.where(y > 0, h[k], under * h[k])
        return np.sqrt((x / np.maximum(w[k], 1e-3)) ** 2 + (y / np.maximum(hh, 1e-3)) ** 2) + np.maximum(np.abs(z) - 0.3, 0) * 3

    return Patch(V, _outwards(V, F, N), N, Td, X, way, np.ones(len(V)), inside)


def _outwards(V, F, N):
    f = -np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    bad = np.einsum('ij,ij->i', f, N[F].sum(1)) < 0
    F = F.copy()
    F[bad] = F[bad][:, ::-1]
    return F


def shell(surface, edge, thick, whorl=(180.0, 66.0), cols=40, rows=7, soft=0.35, waves=0, depth=0.27, sweep=0.0):
    """Close layer over the scalp, from a clean hairline to the whorl.

    surface(az, el, off) -> points · edge(az) -> elevation of the hairline · thick(az, k) -> cm over the skull, k = 0 at the hairline
    soft: density of the strands right on the hairline · waves: combs the layer into that many broad locks round the head, with finer strands
    on each, `depth` deep (share of the thickness) · sweep: degrees they lean back on their way up."""
    rows = _detail(rows, 4)
    if waves:
        per = _detail(6, 4)
        turn = np.linspace(0, waves, waves * per + 1)
        # Locks are never equally wide. Columns follow the strands, so every valley falls on vertices.
        fine = np.linspace(0, waves, 2000)
        width = 1 + 0.30 * np.sin(fine * 2.4 + 0.7) * np.sin(np.pi * fine / waves) ** 2
        az = np.interp(turn, fine, np.concatenate([[0], np.cumsum((width[1:] + width[:-1]) / 2)]))
        az = az / az[-1] * 360.0 - 180.0
        valley = (1 - np.abs(np.sin(np.pi * turn)) ** 0.7) * depth + (1 - np.abs(np.sin(3 * np.pi * turn)) ** 0.8) * depth * 0.38
    else:
        az = np.linspace(-180.0, 180.0, _detail(cols, 20) + 1)        # the first column is repeated: strands are numbered round the head
        valley = np.zeros(len(az))
    cols = len(az) - 1
    k = np.linspace(0, 1, rows + 1) ** (1.5 if waves else 1.25)
    k[-1] = 0.985
    kk, A = (g.ravel() for g in np.meshgrid(k, az, indexing='ij'))
    cut = np.tile(valley, rows + 1) * sstep(0.0, 0.12, kk) * (1 - 0.9 * sstep(0.45, 0.85, kk))
    w0, w1, e0, a = np.radians(whorl[0]), np.radians(whorl[1]), np.radians(edge(A)), np.radians(A)
    pole = np.array([np.sin(w0) * np.cos(w1), np.cos(w0) * np.cos(w1), np.sin(w1)])
    D = np.stack([np.sin(a) * np.cos(e0), np.cos(a) * np.cos(e0), np.sin(e0)], 1)
    # Even steps along the great circle from the hairline to the whorl.
    turn = np.arccos(np.clip(D @ pole, -1, 1))[:, None]
    D = (D * np.sin((1 - kk)[:, None] * turn) + pole * np.sin(kk[:, None] * turn)) / np.sin(turn)
    lean = np.degrees(np.arctan2(D[:, 0], D[:, 1]))
    lean = lean + sweep * np.sin(np.radians(lean)) * kk ** 0.8
    V = surface(lean, np.degrees(np.arcsin(np.clip(D[:, 2], -1, 1))), thick(A, kk) * (1 - cut))
    m = cols + 1
    i = (np.arange(rows)[:, None] * m + np.arange(cols)[None]).ravel()
    F = np.concatenate([np.stack([i, i + 1, i + 1 + m], 1), np.stack([i, i + 1 + m, i + m], 1)])
    C = np.array([0.0, 0.0, 5.0])
    F = _outwards(V, F, V - C)
    f = -np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    N = np.zeros_like(V)
    for q in range(3):
        np.add.at(N, F[:, q], f)
    N = N.reshape(rows + 1, m, 3)
    N[:, 0] = N[:, -1] = N[:, 0] + N[:, -1]
    N = _unit(N.reshape(-1, 3))
    T = -np.gradient(V.reshape(rows + 1, m, 3), axis=0).reshape(-1, 3)
    X = np.stack([a * 8.5, (1 - kk) * turn[:, 0] * 11.0], 1)
    return Patch(V, F, N, _unit(T), X, mix(0.25, 0.75, kk) if waves else np.full(len(V), 0.25), mix(soft, 1.0, sstep(0.0, 0.16, kk)))


def hem(p, off, limit, floor):
    """Bring a lock down to the skin where it comes near the hairline, so the hair ends in one clean edge whatever the locks do.

    off(V) -> height over the skin · limit(V) -> height the hair tends to there, layers keep their order · floor(V) -> which vertices lie
    beyond the hairline, and the points of the line they are gathered on."""
    C = np.array([0.0, 0.0, 5.0])
    h, top = off(p.V), np.maximum(limit(p.V), 1e-3)
    V = p.V - _unit(p.V - C) * np.where(h > 0, h - h / np.sqrt(1 + (h / top) ** 2), 0)[:, None]
    out, line = floor(p.V)
    V[out] = line[out]
    G = []
    for W in (p.V, V):
        n = -np.cross(W[p.F[:, 1]] - W[p.F[:, 0]], W[p.F[:, 2]] - W[p.F[:, 0]])
        g = np.zeros_like(V)
        for q in range(3):
            np.add.at(g, p.F[:, q], n)
        G.append(_unit(g))
    moved = np.linalg.norm(V - p.V, axis=1)
    p.N = _unit(p.N + (G[1] - G[0]) * sstep(0.0, 0.3, moved)[:, None])
    p.V, p.F = V, p.F[~out[p.F].all(1)]
    return p


def gather(patches, hidden, margin=0.92):
    """One mesh out of the patches, without the triangles no camera can reach: under the skin or deep inside another lock.

    hidden(V) -> True under the skin. Returns V, F, N, T, X, way, density, patch of every vertex."""
    out, base = [], 0
    for i, p in enumerate(patches):
        gone = hidden(p.V)[p.F].all(1)
        for j, o in enumerate(patches):
            if j != i and o.inside is not None:
                gone |= (o.inside(p.V) < margin)[p.F].all(1)
        F = p.F[~gone]
        used = np.unique(F)
        m = np.full(len(p.V), -1)
        m[used] = np.arange(len(used)) + base
        out.append((p.V[used], m[F], p.N[used], p.T[used], p.X[used], p.way[used], p.density[used], np.full(len(used), i)))
        base += len(used)
    return [np.concatenate(a) for a in zip(*out)]
