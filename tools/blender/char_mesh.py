"""Mesh tools for the footballer: retopology, normals, seams, AO and the Part container (agent 02)."""
from __future__ import annotations

import bpy
import os

import numpy as np

from char_remesh import refine, remesh
from char_sdf import gradient, project, surface_nets


class Part:
    """One exported node. Arrays are body-space centimetres.

    V, N: (n, 3) · F: (m, 3) wound counter-clockwise seen from outside in glTF space
    UV: (n, 2) · C: (n, 4) masks 0..1 (x = ambient occlusion) · W: {bone: (n,)}
    morphs: {name: displaced V} · T: (n, 3) direction of the strands, hair only
    """
    T = None

    def __init__(self, name, V, F, N=None, UV=None, C=None):
        self.name = name
        self.V = np.asarray(V, float)
        self.F = np.asarray(F, np.int64)
        self.N = N if N is not None else vertex_normals(self.V, self.F)
        self.UV = UV if UV is not None else np.zeros((len(self.V), 2))
        self.C = C if C is not None else np.tile([1.0, 0, 0, 0], (len(self.V), 1))
        self.W = {}
        self.morphs = {}
        self.morph_normals = {}

    def tris(self):
        return len(self.F)


# Share of the triangles every part asks for: 1 for the model seen in close-ups, less for the light one (`--lite` in build_character.py).
DETAIL = float(os.environ.get('M11_DETAIL', 1))


def budget(target):
    """Triangles of a part at the detail of this build."""
    return max(24, int(round(target * DETAIL)))


def around(n):
    """Segments round a limb at the detail of this build."""
    return max(8, int(round(n * DETAIL ** 0.5)))


def along(points):
    """Rings along a limb at the detail of this build: the light one skips rings, never the first and the last."""
    points = list(points)
    n = max(4, int(round((len(points) - 1) * DETAIL ** 0.5)))
    return [points[i] for i in sorted({int(round(k * (len(points) - 1) / n)) for k in range(n + 1)})]


def triangulate(Q, V):
    """Split quads along the shorter diagonal."""
    a, b, c, d = Q.T
    s = np.linalg.norm(V[a] - V[c], axis=1) <= np.linalg.norm(V[b] - V[d], axis=1)
    return np.concatenate([
        np.where(s[:, None], np.stack([a, b, c], 1), np.stack([a, b, d], 1)),
        np.where(s[:, None], np.stack([a, c, d], 1), np.stack([b, c, d], 1))])


def face_normals(V, F):
    # body space is left handed (x, f, z): flip the cross product to point outwards for glTF winding
    return -np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])


def vertex_normals(V, F, weld=True):
    """Area/angle weighted normals; coincident vertices share the same normal when weld is set."""
    fn = face_normals(V, F)
    ln = np.linalg.norm(fn, axis=1, keepdims=True)
    fn = fn / np.maximum(ln, 1e-12)
    N = np.zeros_like(V)
    for i in range(3):
        a = V[F[:, (i + 1) % 3]] - V[F[:, i]]
        b = V[F[:, (i + 2) % 3]] - V[F[:, i]]
        c = np.einsum('ij,ij->i', a, b) / np.maximum(np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1), 1e-12)
        np.add.at(N, F[:, i], fn * np.arccos(np.clip(c, -1, 1))[:, None])
    if weld:
        inv = weld_map(V)
        A = np.zeros((inv.max() + 1, 3))
        np.add.at(A, inv, N)
        N = A[inv]
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def weld_map(V, tol=1e-3):
    """Index of the unique position for every vertex."""
    return np.unique(np.round(V / tol).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1)


def orient(V, F, N):
    """Flip faces whose geometric normal disagrees with the reference normals."""
    fn = face_normals(V, F)
    bad = np.einsum('ij,ij->i', fn, N[F].sum(1)) < 0
    F = F.copy()
    F[bad] = F[bad][:, ::-1]
    return F


def compact(V, F, *extra):
    """Drop unreferenced vertices."""
    used = np.unique(F)
    m = np.full(len(V), -1)
    m[used] = np.arange(len(used))
    return (V[used], m[F], *[e[used] for e in extra])


def decimate(V, F, target, weight=None, factor=1.0, symmetric=False):
    """Quadric edge collapse through Blender. `weight` 0..1: 1 keeps more detail."""
    me = bpy.data.meshes.new('d')
    me.from_pydata(V.tolist(), [], F.tolist())
    o = bpy.data.objects.new('d', me)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('d', 'DECIMATE')
    tri = sum(len(p.vertices) - 2 for p in me.polygons)
    m.ratio = min(1.0, target / tri)
    m.use_collapse_triangulate = True
    if symmetric:
        m.use_symmetry = True
        m.symmetry_axis = 'X'
    if weight is not None:
        g = o.vertex_groups.new(name='w')
        q = np.round(np.clip(1 - weight, 0, 1) * 20).astype(int)   # collapse prefers weight 1
        for k in np.unique(q):
            g.add(np.flatnonzero(q == k).tolist(), float(k) / 20, 'REPLACE')
        m.vertex_group = 'w'
        m.vertex_group_factor = factor
    dg = bpy.context.evaluated_depsgraph_get()
    ev = o.evaluated_get(dg).to_mesh()
    n = len(ev.vertices)
    A = np.empty(n * 3)
    ev.vertices.foreach_get('co', A)
    ev.calc_loop_triangles()
    T = np.empty(len(ev.loop_triangles) * 3, np.int64)
    ev.loop_triangles.foreach_get('vertices', T)
    o.evaluated_get(dg).to_mesh_clear()
    bpy.data.objects.remove(o)
    bpy.data.meshes.remove(me)
    A, T = A.reshape(-1, 3), T.reshape(-1, 3)
    ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])
    return A, T[ok]


def sculpt(field, bounds, h, target, weight=None, factor=1.0, symmetric=False, eps=0.12, snap=2, keep=None, limit=0.3):
    """Polygonise a field, retopologise to ~target triangles, snap back to the sculpt and
    take shading normals from the full-resolution field. Returns (V, F, N)."""
    V, Q = surface_nets(field, bounds[0], bounds[1], h)
    V = project(field, V, 1, eps, 0.6 * h)
    if keep is not None:
        m = keep(V)
        Q = Q[m[Q].any(1)]
        V, Q = compact(V, Q)
    w = weight(V) if callable(weight) else weight
    V, F = decimate(V, Q, budget(target), w, factor, symmetric)
    V, F = compact(V, F)
    if snap:
        V = project(field, V, snap, eps * 0.6, limit)
    check_inside(V, F, bounds)
    N, _ = gradient(field, V, eps)
    F = orient(V, F, N)
    # Where the sampled gradient disagrees badly with the geometry use the geometric normal.
    G = vertex_normals(V, F)
    bad = np.einsum('ij,ij->i', N, G) < 0.35
    N[bad] = G[bad]
    return V, F, N


def resculpt(field, bounds, h, target, density, symmetric=False, eps=0.12, trims=(), limit=0.4, iters=9, soft=0.0, fine=0.0, anchors=()):
    """Like `sculpt` but with an adaptive isotropic retopology. `density(P)` is a relative linear
    resolution. The surface is kept where every trim field is negative and ends exactly on its zero set.
    Symmetric fields are meshed on the +x half and mirrored, welded on the midline. `soft` is the
    sampling distance of the shading normals (larger = smoother shading than the geometry); `fine` pre-refines the net around the trims.

    Returns V, F, N, loops with loops = [(trim index, ordered border vertices)]."""
    b0, b1 = np.array(bounds[0], float), np.array(bounds[1], float)
    if symmetric:
        b0[0] = -2.5 * h
    V, Q = surface_nets(field, b0, b1, h)
    V = project(field, V, 1, eps, 0.6 * h)
    F = triangulate(Q, V)
    if fine:
        V, F = refine(field, V, F, trims, fine)
    for t in trims:
        V, F, _, side = cut_by_field(V, F, t(V))
        V, F = compact(V, F[~side])
    if symmetric:
        V, F, g, side = cut_by_field(V, F, V[:, 0].copy())
        V[np.abs(g) < 1e-5, 0] = 0
        V, F = compact(V, F[side])
    F = biggest(F, len(V))
    V, F = compact(V, F)
    target = budget(target) // 2 if symmetric else budget(target)
    V, F = remesh(field, V, F, target, density, eps, iters, trims, limit, anchors)
    # Collapsing can pinch off a sliver of two faces back to back, which then drifts away from the surface.
    V, F = compact(V, biggest(F, len(V)))
    check_inside(V, F, bounds)
    if symmetric:
        n = len(V)
        mid = np.abs(V[:, 0]) < 1e-6
        idx = np.where(mid, np.arange(n), n + np.cumsum(~mid) - 1)
        V = np.concatenate([V, V[~mid] * np.array([-1, 1, 1])])
        F = np.concatenate([F, idx[F][:, ::-1]])
    G = vertex_normals(V, F)
    N, _ = gradient(field, V, soft or eps)
    if np.mean(np.einsum('ij,ij->i', N, G)) < 0:
        F, G = F[:, ::-1], -G
    bad = np.einsum('ij,ij->i', N, G) < 0.35
    N[bad] = G[bad]
    if soft:
        N = smooth_attr(V, F, N + G, 1, 0.5)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        flat = np.linalg.norm(N, axis=1) < 0.5
        N[flat] = G[flat]
    loops = []
    for L in border_loops(F):
        k = int(np.argmin([np.abs(t(V[L])).mean() for t in trims])) if len(trims) else -1
        loops.append((k, L))
    return V, F, N, loops


def check_inside(V, F, bounds, slack=1.0):
    """Stop the build when a vertex in use is not finite or lies more than `slack` cm outside the box the part is sculpted in."""
    P = V[np.unique(F)]
    bad = ~np.all(np.isfinite(P) & (P > np.asarray(bounds[0]) - slack) & (P < np.asarray(bounds[1]) + slack), axis=1)
    if bad.any():
        raise ValueError(f'{int(bad.sum())} vertices outside the sculpt box, the first at {P[bad][0].round(2)}')


def biggest(F, n):
    """Faces of the largest connected components (drops specks)."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]]])
    _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), False)
    c = np.bincount(lab[F[:, 0]])
    return F[c[lab[F[:, 0]]] > 0.02 * c.max()]


def border_loops(F):
    """Closed chains of open edges, ordered along the winding of their faces."""
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    have = set(map(tuple, e.tolist()))
    nxt = {a: b for a, b in have if (b, a) not in have}
    out = []
    while nxt:
        a, b = nxt.popitem()
        loop = [a]
        while b != a and b in nxt:
            loop.append(b)
            b = nxt.pop(b)
        out.append(np.array(loop))
    return out


def add_rims(V, F, N, loops, trims, specs):
    """Model the edge of every trimmed opening.

    specs[k] = (rings, cap). A ring is (a, d): `a` cm past the edge along the surface and `d` cm under it, or a
    function of the border points. `cap` closes the last ring with a fan pushed `cap` cm further (None = open).
    Returns V, F, N and a mask of the added vertices."""
    n0 = len(V)
    Vs, Fs = [V], [F]
    n = n0
    for k, L in loops:
        if k not in specs:
            continue
        rings, cap = specs[k]
        P, nr = V[L], N[L]
        g, _ = gradient(trims[k], P, 0.05)
        e = g - nr * np.einsum('ij,ij->i', g, nr)[:, None]
        e /= np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-9)
        m = len(L)
        prev = L
        j = np.arange(m)
        j1 = (j + 1) % m
        R = P
        for ring in rings:
            R = ring(P) if callable(ring) else P + e * ring[0] - nr * ring[1]
            Vs.append(R)
            cur = n + j
            Fs.append(np.concatenate([np.stack([prev[j1], prev[j], cur[j]], 1), np.stack([prev[j1], cur[j], cur[j1]], 1)]))
            prev = cur
            n += m
        if cap is not None:
            Vs.append((R.mean(0) - e.mean(0) * cap)[None])
            Fs.append(np.stack([prev[j1], prev[j], np.full(m, n)], 1))
            n += 1
    V, F = np.concatenate(Vs), np.concatenate(Fs)
    G = vertex_normals(V, F)
    G[:n0] = N
    return V, F, G, np.arange(len(V)) >= n0


def merge(parts):
    """Concatenate (V, F, N) tuples."""
    Vs, Fs, Ns, o = [], [], [], 0
    for V, F, N in parts:
        Vs.append(V)
        Fs.append(F + o)
        Ns.append(N)
        o += len(V)
    return np.concatenate(Vs), np.concatenate(Fs), np.concatenate(Ns)


def sweep(name, centre, radius, sides, up):
    """Round cord along a poly-line, open at both (hidden) ends."""
    c = np.asarray(centre, float)
    T = np.gradient(c, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    S = np.cross(T, up)
    S /= np.linalg.norm(S, axis=1, keepdims=True)
    U = np.cross(S, T)
    a = np.arange(sides) * 2 * np.pi / sides + np.pi / 2
    N = (np.cos(a)[None, :, None] * S[:, None] + np.sin(a)[None, :, None] * U[:, None]).reshape(-1, 3)
    V = np.repeat(c, sides, 0) + N * radius
    F = [t for i in range(len(c) - 1) for j in range(sides) for k in ((j + 1) % sides,)
         for t in ((i * sides + j, i * sides + k, (i + 1) * sides + k), (i * sides + j, (i + 1) * sides + k, (i + 1) * sides + j))]
    return Part(name, V, orient(V, np.array(F), N), N)


def join(name, parts):
    """Concatenate Parts that share attributes (weights are unioned)."""
    V, F, N = merge([(p.V, p.F, p.N) for p in parts])
    out = Part(name, V, F, N, np.concatenate([p.UV for p in parts]), np.concatenate([p.C for p in parts]))
    if all(p.T is not None for p in parts):
        out.T = np.concatenate([p.T for p in parts])
    for b in dict.fromkeys(b for p in parts for b in p.W):
        out.W[b] = np.concatenate([p.W.get(b, np.zeros(len(p.V))) for p in parts])
    for k in dict.fromkeys(k for p in parts for k in p.morphs):
        out.morphs[k] = np.concatenate([p.morphs.get(k, p.V) for p in parts])
    return out


def mirror(part, name=None):
    """Mirror a left-side Part to the right, swapping bone sides."""
    s = np.array([-1, 1, 1])
    out = Part(name or part.name, part.V * s, part.F[:, ::-1], part.N * s, part.UV.copy(), part.C.copy())
    for b, w in part.W.items():
        out.W[b[:-2] + '_R' if b.endswith('_L') else b[:-2] + '_L' if b.endswith('_R') else b] = w.copy()
    out.morphs = {k: v * s for k, v in part.morphs.items()}
    return out


def both(part):
    return join(part.name, [part, mirror(part)])


def cut_by_field(V, F, g, *attrs, tol=1e-6, parents=False, slide=False):
    """Insert vertices where scalar g crosses 0 so that no triangle straddles the seam.

    Returns V, F, g, side (per face, True = positive), *attrs[, source face]. Vertices are not split yet.
    With `slide`, a vertex next to the seam moves along its edge onto it: needed where a pose stretches the seam."""
    g = g.copy()
    g[np.abs(g) < tol] = tol
    s = g > 0
    E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    E = E[s[E[:, 0]] != s[E[:, 1]]]
    E = np.unique(np.sort(E, 1), axis=0)
    # Snap crossings that are very close to a vertex.
    t = g[E[:, 0]] / (g[E[:, 0]] - g[E[:, 1]])
    snapv = np.concatenate([E[t < 0.12, 0], E[t > 0.88, 1]])
    if slide and len(snapv):
        near = np.concatenate([t[t < 0.12], 1 - t[t > 0.88]])
        other = np.concatenate([E[t < 0.12, 1], E[t > 0.88, 0]])
        o = np.argsort(near)
        v, first = np.unique(snapv[o], return_index=True)
        k, w = near[o][first], other[o][first]
        moved = []
        for A in (V, *attrs):
            A = A.copy()
            A[v] += (A[w] - A[v]) * k.reshape((-1,) + (1,) * (A.ndim - 1))
            moved.append(A)
        V, *attrs = moved
    if len(snapv):
        g2 = g.copy()
        g2[np.unique(snapv)] = 0.0
    else:
        g2 = g
    sg = np.sign(g2)
    E = E[(sg[E[:, 0]] * sg[E[:, 1]]) < 0]
    t = g2[E[:, 0]] / (g2[E[:, 0]] - g2[E[:, 1]])
    n = len(V)
    idx = {(int(a), int(b)): n + i for i, (a, b) in enumerate(E)}
    lerp = lambda A: np.concatenate([A, A[E[:, 0]] + (A[E[:, 1]] - A[E[:, 0]]) * t.reshape((-1,) + (1,) * (A.ndim - 1))])
    sf = sg[F]
    cross = (sf > 0).any(1) & (sf < 0).any(1)
    out, side, src = [F[~cross]], [sf[~cross].sum(1) > 0], [np.flatnonzero(~cross)]
    new, ns, par = [], [], []
    for fi in np.flatnonzero(cross):
        f = F[fi]
        poly = []
        for i in range(3):
            a, b = int(f[i]), int(f[(i + 1) % 3])
            poly.append(a)
            k = idx.get((min(a, b), max(a, b)))
            if k is not None:
                poly.append(k)
        for want in (1, -1):
            p = [q for q in poly if q >= n or sg[q] == want or sg[q] == 0]
            for i in range(1, len(p) - 1):
                new.append((p[0], p[i], p[i + 1]))
                ns.append(want > 0)
                par.append(fi)
    if new:
        out.append(np.array(new))
        side.append(np.array(ns))
        src.append(np.array(par))
    res = (lerp(V), np.concatenate(out), lerp(g2), np.concatenate(side), *[lerp(a) for a in attrs])
    return (*res, np.concatenate(src)) if parents else res


def split_by_face(F, label, n):
    """Duplicate vertices shared by faces of different labels. Returns F, source index per new vertex, label per vertex."""
    key = F.astype(np.int64) * (int(label.max()) + 1) + label[:, None]
    u, inv = np.unique(key.reshape(-1), return_inverse=True)
    return inv.reshape(F.shape), u // (int(label.max()) + 1), u % (int(label.max()) + 1)


def adjacency(F, n, inv=None):
    """Sparse row-normalised vertex adjacency (welded when `inv` is given)."""
    from scipy.sparse import coo_matrix, diags
    G = F if inv is None else inv[F]
    n = n if inv is None else int(inv.max()) + 1
    e = np.concatenate([G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]])
    e = np.concatenate([e, e[:, ::-1]])
    A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    A.data[:] = 1
    return diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A


def curvature(field, P, h=0.7):
    """Magnitude of the mean curvature of a distance-like field at scale h."""
    d = field(P) * -6
    for i in range(3):
        e = np.zeros(3)
        e[i] = h
        d = d + field(P + e) + field(P - e)
    return np.abs(d) / (h * h)


def smooth_attr(V, F, X, it, lam=0.6):
    """Laplacian smoothing of per-vertex data over the welded surface."""
    inv = weld_map(V)
    A = adjacency(F, len(V), inv)
    n = inv.max() + 1
    Y = np.zeros((n,) + X.shape[1:])
    c = np.bincount(inv, minlength=n).astype(float)
    np.add.at(Y, inv, X)
    Y /= c.reshape((-1,) + (1,) * (X.ndim - 1))
    for _ in range(it):
        Y = Y * (1 - lam) + (A @ Y) * lam
    return Y[inv]


def set_weights(part, W, smooth=0):
    """Normalise, optionally smooth, and keep the 4 strongest influences."""
    names = list(W)
    M = np.stack([W[b] for b in names], 1).astype(float)
    M = np.maximum(M, 0)
    M /= np.maximum(M.sum(1, keepdims=True), 1e-9)
    if smooth:
        M = smooth_attr(part.V, part.F, M, smooth)
    if M.shape[1] > 4:
        th = np.sort(M, 1)[:, -4][:, None]
        M = np.where(M >= th, M, 0)
    M[M < 0.012] = 0
    M /= M.sum(1, keepdims=True)
    part.W = {b: M[:, i] for i, b in enumerate(names) if M[:, i].any()}


def morph_normals(part):
    """Rotate the sculpt normals by the geometric normal change of every morph."""
    base = vertex_normals(part.V, part.F)
    for k, V1 in part.morphs.items():
        n1 = vertex_normals(V1, part.F)
        moved = np.linalg.norm(n1 - base, axis=1) > 1e-4
        ax = np.cross(base, n1)
        s = np.linalg.norm(ax, axis=1)
        c = np.einsum('ij,ij->i', base, n1)
        ax = ax / np.maximum(s, 1e-9)[:, None]
        N = part.N
        r = N * c[:, None] + np.cross(ax, N) * s[:, None] + ax * (np.einsum('ij,ij->i', ax, N) * (1 - c))[:, None]
        r[~moved] = N[~moved]
        part.morph_normals[k] = r


# ───────────────────────────── ambient occlusion ─────────────────────────────
def _hemisphere(n):
    i = np.arange(n) + 0.5
    ph = i * 2.39996323
    ct = np.sqrt(1 - i / n)
    st = np.sqrt(i / n)
    return np.stack([np.cos(ph) * st, np.sin(ph) * st, ct], 1)


def bake_ao(targets, occluders, dist=14.0, rays=96, strength=1.0):
    """Cosine-weighted ray traced AO into C[:, 0] of the target parts."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    V = np.concatenate([p.V for p in occluders])
    o, Fs = 0, []
    for p in occluders:
        Fs.append(p.F + o)
        o += len(p.V)
    bvh = BVHTree.FromPolygons(V.tolist(), np.concatenate(Fs).tolist())
    H = _hemisphere(rays)
    cast = bvh.ray_cast
    for p in targets:
        N = p.N
        t = np.where(np.abs(N[:, 2:3]) < 0.9, np.array([[0, 0, 1.0]]), np.array([[1.0, 0, 0]]))
        T = np.cross(t, N)
        T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
        B = np.cross(N, T)
        O = p.V + N * 0.12
        ao = np.empty(len(O))
        for i in range(len(O)):
            D = H[:, :1] * T[i] + H[:, 1:2] * B[i] + H[:, 2:] * N[i]
            acc = 0.0
            org = Vector(O[i])
            for d in D:
                hit = cast(org, Vector(d), dist)
                if hit[0] is not None:
                    acc += 1 - (hit[3] / dist) * 0.75
            ao[i] = 1 - acc / rays
        # Two blur passes over the welded surface remove per-vertex noise and streaks.
        ao = smooth_attr(p.V, p.F, ao, 2, 0.5)
        p.C[:, 0] = np.clip(ao, 0, 1) ** strength


# ───────────────────────────── grids ─────────────────────────────
def ring_grid(field, axis_pts, radius_hint, nseg, up=(0, 1, 0), start=0.0, close_uv=True):
    """Cast rays from an axis to the field surface: clean loops for limbs.

    axis_pts: (m, 3) ring centres. Returns V, F, UV (u around, v along), N.
    """
    C = np.asarray(axis_pts, float)
    T = np.gradient(C, axis=0)
    T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
    a = np.linspace(0, 2 * np.pi, nseg + 1) + start
    up = np.asarray(up, float)
    V, UV = [], []
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))])
    for i, c in enumerate(C):
        v = up - T[i] * (up @ T[i])
        v /= np.linalg.norm(v)
        u = np.cross(v, T[i])
        D = np.cos(a)[:, None] * u + np.sin(a)[:, None] * v
        hi = np.full(len(a), radius_hint * 1.0)
        lo = np.zeros(len(a))
        for _ in range(16):
            mid = (lo + hi) / 2
            ins = field(c + D * mid[:, None]) < 0
            lo = np.where(ins, mid, lo)
            hi = np.where(ins, hi, mid)
        V.append(c + D * ((lo + hi) / 2)[:, None])
        UV.append(np.stack([np.linspace(0, 1, nseg + 1), np.full(nseg + 1, L[i] / L[-1])], 1))
    V = np.concatenate(V)
    UV = np.concatenate(UV)
    F = []
    m = nseg + 1
    for i in range(len(C) - 1):
        for j in range(nseg):
            p = i * m + j
            F += [(p, p + 1, p + m + 1), (p, p + m + 1, p + m)]
    F = np.array(F)
    N, _ = gradient(field, V, 0.15)
    return V, orient(V, F, N), UV, N
