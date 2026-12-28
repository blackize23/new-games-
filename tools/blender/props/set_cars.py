"""Vehicles built by lofting body solids and cutting real openings with exact booleans."""
from lib import *
from scipy.interpolate import PchipInterpolator as PI
from set_house1 import seat_cushion

BK, CR, RB, GL = 'm_plastico_negro', 'm_metal_cromo', 'm_goma', 'm_cristal'


def offs(poly, d):
    """Offset a 2D polygon by d (outwards positive), mitred."""
    A = sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly))); sg = 1 if A > 0 else -1; o = []; n = len(poly)
    for i in range(n):
        p, q, r = (np.array(poly[k % n], float) for k in (i - 1, i, i + 1)); a = q - p; b = r - q; a /= np.linalg.norm(a); b /= np.linalg.norm(b)
        na, nb = np.array((a[1], -a[0])) * sg, np.array((b[1], -b[0])) * sg; m = na + nb; m /= max(.35, m.dot(m) / 2) * 1; o.append(tuple(q + m * d))
    return o


def rnd2(poly, r, n=4): return [(p.x, p.y) for p in fillet([V((a, b, 0)) for a, b in poly], r, n, True)]


def prism(poly, a, b, plane, mat=BK):
    """Prism of a 2D polygon between coordinates a and b along the missing axis."""
    m = extrude(poly, abs(b - a), mat, 0, 1, plane); k = {'YZ': 0, 'XZ': 1, 'XY': 2}[plane]; t = [0, 0, 0]; t[k] = (a + b) / 2; return m.t(*t)


def ringprism(poly, g, a, b, plane, mat=BK):
    """Thin closed gap following a polygon outline."""
    A, B = offs(poly, g / 2), offs(poly, -g / 2); f = {'XZ': lambda p, k: (p[0], k, p[1]), 'XY': lambda p, k: (p[0], p[1], k), 'YZ': lambda p, k: (k, p[0], p[1])}[plane]
    bm = bmesh.new(); L = [[bm.verts.new(f(p, k)) for p in q] for q, k in ((A, a), (A, b), (B, b), (B, a))]; n = len(poly)
    for i in range(4):
        for j in range(n): bm.faces.new((L[i][j], L[i][(j + 1) % n], L[(i + 1) % 4][(j + 1) % n], L[(i + 1) % 4][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); return M(bm, mat)


def wheel(r, w, side, flat=.035, cap=True, seed=0):
    """Flat-tyred road wheel at origin (axle height r-flat above ground at z=-(r-flat)); side=+1 outer face to +X."""
    rr = r * .66; h = w / 2
    t = lathe([(rr - .004, -h * .80), (rr + .010, -h * .90), (r * .80, -h * 1.02), (r * .92, -h * .98), (r * .975, -h * .84), (r, -h * .60), (r, -h * .30), (r * .985, -h * .28), (r * .985, -h * .20), (r, -h * .18), (r, h * .18), (r * .985, h * .20), (r * .985, h * .28), (r, h * .30), (r, h * .60), (r * .975, h * .84), (r * .92, h * .98), (r * .80, h * 1.02), (rr + .010, h * .90), (rr - .004, h * .80)], 24, RB, angle=35)
    rim = lathe([(rr - .003, -h * .82), (rr + .004, -h * .86), (rr + .004, -h * .80), (rr - .02, -h * .6), (rr - .025, h * .55), (rr - .004, h * .74), (rr + .008, h * .84), (rr + .008, h * .88), (rr - .004, h * .90), (rr - .014, h * .74), (rr - .030, h * .50), (rr * .62, h * .34), (rr * .52, h * .46), (rr * .30, h * .50), (rr * .28, h * .40), (0, h * .40)], 24, 'm_metal_pintado' if cap else 'm_metal_oxidado', angle=35)
    for i in range(0 if cap else 10): rim.add(cyl(rr * .075, .006, BK, 8, .001, at=(rr * .76, 0, h * .425)).r('Z', i * 36))
    for i in range(0 if cap else 4): rim.add(cyl(.011, .016, 'm_metal_oxidado', 6, .002, at=(rr * .40, 0, h * .52)).r('Z', i * 90 + 20))
    if cap:
        c = lathe([(rr * .98, h * .82), (rr * .97, h * .92), (rr * .86, h * .94), (rr * .55, h * 1.02), (rr * .28, h * 1.04), (rr * .24, h * 1.0), (0, h * 1.0)], 24, 'm_plastico_claro', angle=30); rim.add(c)
        for i in range(12): rim.add(box(rr * .24, rr * .10, .004, BK, 0, at=(rr * .74, 0, h * .985)).r('Y', 0).r('Z', i * 30 + 8))
    t.add(rim); t.r('Y', 90 * side)
    z0 = -(r - flat)
    def sq(p):
        if p.z < z0 + .055:
            k = min(1, (z0 + .055 - p.z) / .055); rad = math.hypot(p.y, p.z)
            if rad > rr * 1.05: p.x *= 1 + .16 * k; p.y *= 1 + .05 * k
        p.z = max(p.z, z0 + (0 if p.z > z0 - .001 else 0)); return p
    return t.r('X', seed * 47).warp(sq)


def car_seat(w, mat='m_tela_gris', tilt=-14, seed=0):
    o = []; c = seat_cushion(w, .50, .15, mat, 60 + seed, .02, 400, 7); o.append(c.t(0, 0, .13)); b = seat_cushion(w * .96, .56, .14, mat, 70 + seed, .012, 400, 8)
    o.append(b.r('X', 90).t(0, .0, .28).r('X', tilt).t(0, .23, .16)); o.append(box(w * .55, .09, .15, mat, .035, 3).t(0, 0, .68).r('X', tilt).t(0, .23, .16))
    for x in (-.06, .06): o.append(cyl(.006, .14, CR, 7, at=(x, 0, .58)).r('X', tilt).t(0, .23, .16))
    o.append(box(w * .8, .44, .08, BK, .01, at=(0, .0, .035))); return o


def surface_tube(bvh, pts, dirv, r, mat, off=0, closed=True, step=.05, segs=5):
    """Tube following 3D points projected onto a surface along dirv."""
    d = V(dirv); q = []; P = [V(p) for p in pts]; n = len(P)
    for i in range(n if closed else n - 1):
        a, b = P[i], P[(i + 1) % n]; k = max(1, int((b - a).length / step)); q += [a.lerp(b, j / k) for j in range(k)]
    if not closed: q.append(P[-1])
    o = []
    for p in q:
        h = bvh.ray_cast(p - d * 3, d)
        if h[0]: o.append(h[0] - d * off)
    return tube(o, r, mat, segs, closed=closed)


def sedan_solid():
    ys = [-2.17, -2.15, -2.10, -1.95, -1.6, -1.2, -.75, 0, .8, 1.3, 1.8, 2.05, 2.17, 2.21, 2.22]
    T = dict(w=[.60, .69, .745, .795, .828, .838, .845, .85, .848, .842, .815, .785, .735, .68, .60], zs=[.60, .640, .668, .705, .785, .855, .905, .925, .94, .955, .958, .95, .93, .905, .86],
             zl=[.36, .30, .26, .22, .20, .19, .18, .18, .18, .19, .22, .25, .28, .31, .38], cr=[.02, .03, .035, .042, .050, .050, .042, .03, .03, .035, .035, .03, .025, .02, .01])
    f = {k: PI(ys, v) for k, v in T.items()}; st = sorted(set([-2.17, -2.16, -2.14, -2.11, -2.06, -2.0] + list(np.linspace(-1.92, 1.97, 31)) + [2.04, 2.09, 2.13, 2.165, 2.19, 2.21, 2.22])); L = []
    for y in st:
        w, zs, zl, cr = (float(f[k](y)) for k in ('w', 'zs', 'zl', 'cr')); h = zs - zl
        half = [(w * .80, zl), (w - .05, zl + .012), (w - .022, zl + .055 * h / .7), (w - .010, zl + .17 * h), (w - .002, zl + .32 * h), (w, zl + .46 * h), (w - .001, zl + .575 * h), (w - .009, zl + .625 * h), (w - .013, zl + .74 * h), (w - .021, zl + .86 * h), (w - .036, zl + .95 * h), (w - .066, zs), (w * .86, zs + .16 * cr), (w * .68, zs + .5 * cr), (w * .36, zs + .88 * cr)]
        loop = half + [(0, zs + cr)] + [(-x, z) for x, z in half[::-1]] + [(0, zl)]; L.append([V((x, y, z)) for x, z in loop])
    return loft(L, 'm_pintura_coche_azul', angle=60).recalc()


def sedan_cabin(inset=0, mat='m_pintura_coche_azul', lo=False):
    k = inset; L = []; nl, na, nb, nc = (5, 4, 4, 3) if lo else (8, 7, 8, 5)
    def lp(yf, yr, w, r, z, bow):
        pts = []; seg = [((w, yf + r), (w, yr - r), na), ((w - r, yr), (-w + r, yr), nb), ((-w, yr - r), (-w, yf + r), na), ((-w + r, yf), (w - r, yf), nb)]; cn = [((w - r, yr - r), 0), ((-w + r, yr - r), 90), ((-w + r, yf + r), 180), ((w - r, yf + r), 270)]
        for (a, b, n), (c, a0) in zip(seg, cn):
            pts += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n)]
            pts += [(c[0] + r * math.cos(math.radians(a0 + 90 * i / nc)), c[1] + r * math.sin(math.radians(a0 + 90 * i / nc))) for i in range(nc)]
        o = []
        hh = max(.25, (yr - yf) / 2)
        for x, y in pts:
            u = x / w; fr = max(0, min(1, ((yf + yr) / 2 - y) / hh)); rr_ = max(0, min(1, (y - (yf + yr) / 2) / hh)); y += bow * u * u * fr ** 3 - bow * .6 * u * u * rr_ ** 3
            o.append(V((x - math.copysign(.016 * min(1.2, abs((y - (yf + yr) / 2) / hh)) ** 2, x) * (abs(u) > .5), y, z)))
        return o
    for i in range(nl):
        t = i / (nl - 1); z = .87 + (1.325 - .87) * t; L.append(lp(-.80 + .70 * t + .05 * t * t + k, 1.50 - .50 * t - .06 * t * t - k, .770 - .085 * t - .062 * t * t - k, .07 - .015 * t, z, .085 - .035 * t))
    yf, yr, w = -.05 + k, .94 - k, .623 - k
    for d, z, q in (((.030, 1.360, .10), (.16, 1.391, .15), (.40, 1.407, .08), (.57, 1.409, .03)) if lo else ((.010, 1.345, .070), (.032, 1.363, .10), (.075, 1.377, .14), (.16, 1.391, .15), (.30, 1.403, .12), (.46, 1.408, .06), (.58, 1.409, .03))): e = d * .82; hl_ = (yr - yf) / 2 - e; L.append(lp(yf + e, yr - e, w - d, min(q, w - d - .004, hl_ - .004), z - k, .05 * max(0, 1 - d * 2)))
    return loft(L, mat, angle=60).recalc()


@prop('coche_sedan')
def coche_sedan(paint='m_pintura_coche_azul', name='coche_sedan'):
    P = Prop(name, 'Berlina generica 90s; morro +Z Godot, conductor +X; hijo puerta_del_izq (bisagra delantera, abrir rotando Y positivo); ruedas pinchadas', ao=.32, refine=False); zoff = -.028
    IN, IR = 'm_tela_gris', 'm_metal_oxidado'; r = .300; ax = (-1.33, 1.27); az = r + .004
    ref = sedan_solid().mat(paint); body = ref.copy()
    # arches, cabin tub, light sockets
    for y in ax:
        for s_ in (-1, 1): body.boolean(cyl(.348, .55, BK, 36, 0, 'X', (s_ * .795, y, az)))
    tub = box(1.44, 1.50, 1.2, IN, .05, 2, at=(0, .14, .30 + .6)); body.boolean(tub, box(1.10, .60, .9, IN, .05, 2, at=(0, 1.10, .55 + .45)))
    hood = rnd2([(-.66, -2.02), (.66, -2.02), (.735, -.80), (-.735, -.80)], .05); body.boolean(ringprism(hood, .007, .60, 1.2, 'XY'))
    for s_ in (-1, 1):
        body.boolean(box(.006, .70, .60, BK, 0, at=(s_ * .655, 1.86, .62 + .30))); hl = rnd2([(s_ * .33, .515), (s_ * .34, .640), (s_ * .60, .655), (s_ * .715, .655), (s_ * .725, .535)], .012, 2); body.boolean(prism(hl, -2.6, -2.045, 'XZ', CR))
        body.boolean(prism(rnd2([(s_ * .42, .62), (s_ * .42, .80), (s_ * .80, .82), (s_ * .80, .62)], .012, 2), 2.13, 2.6, 'XZ', BK))
    body.boolean(box(1.31, .006, .60, BK, 0, at=(0, 1.515, .92)), box(1.31, .30, .006, BK, 0, at=(0, 2.15, .625)), prism(rnd2([(-.30, .525), (.30, .525), (.31, .635), (-.31, .635)], .01, 2), -2.6, -2.085, 'XZ', BK))
    # cabin shell with window apertures
    cref = sedan_cabin(0, paint); cab = cref.copy(); cab.boolean(sedan_cabin(.034, IN, True)); cab.boolean(box(1.30, 1.6, .2, IN, 0, at=(0, .30, .86)))
    dw1 = rnd2([(-.505, .945), (.035, 1.298), (.345, 1.298), (.345, .945)], .022, 3); dw2 = rnd2([(.430, .945), (.430, 1.298), (.86, 1.298), (1.09, .985), (1.08, .945)], .022, 3); ws = rnd2([(-.665, .935), (.665, .935), (.545, 1.300), (-.545, 1.300)], .035, 3); rw = rnd2([(-.625, .985), (.625, .985), (.505, 1.300), (-.505, 1.300)], .035, 3)
    for s_ in (-1, 1): cab.boolean(prism(dw1, s_ * .45, s_ * 1.0, 'YZ', BK), prism(dw2, s_ * .45, s_ * 1.0, 'YZ', BK))
    cab.boolean(prism(ws, -1.2, .25, 'XZ', BK), prism(rw, .75, 1.8, 'XZ', BK))
    # doors: gaps everywhere, front-left really cut out
    d1 = rnd2([(-.655, .285), (-.665, .915), (-.565, .935), (.0, 1.328), (.385, 1.328), (.385, .285)], .028, 3); d2 = rnd2([(.393, .285), (.393, 1.328), (.90, 1.328), (1.145, 1.00), (1.15, .82), (1.06, .69), (.93, .58), (.885, .44), (.87, .285)], .025, 3)
    for s_ in (-1, 1):
        for d in ((d2,) if s_ > 0 else (d1, d2)): g = ringprism(d, .007, s_ * .5, s_ * 1.0, 'YZ'); body.boolean(g); cab.boolean(g)
    body.boolean(ringprism(rnd2([(1.45, .70), (1.45, .83), (1.60, .83), (1.60, .70)], .02, 2), .005, -.70, -1.0, 'YZ'))
    dp = prism(offs(d1, -.0035), .5, 1.0, 'YZ', IN); dx = prism(offs(d1, .0035), .5, 1.0, 'YZ', IN); door = [body.copy().boolean(dp, op='INTERSECT'), cab.copy().boolean(dp, op='INTERSECT')]; body.boolean(dx); cab.boolean(dx)
    hx, hy = .815, -.652; P.node('puerta_del_izq', (hx, hy, .60 + zoff), (0, 0, 0)); DN = 'puerta_del_izq'; B, Dd = [], []
    for q, rf in ((body, ref), (cab, cref), (door[0], ref), (door[1], cref)): q.refnormals(rf); q.angle = 40
    # small shunt dents after normals are pinned: left rear quarter
    B += [body, cab]; Dd += door
    bv, cv = BVHTree.FromBMesh(ref.bm), BVHTree.FromBMesh(cref.bm)
    # glass: thin shell clipped by the openings
    thin = sedan_cabin(.010, GL); thin.boolean(sedan_cabin(.0145, GL))
    for s_ in (-1, 1):
        for w_, tgt in ((dw1, Dd if s_ > 0 else B), (dw2, B)):
            if s_ > 0 and w_ is dw1:  # wound half down
                w_ = [(y, min(z, 1.12)) for y, z in dw1]; w_ = [p for i, p in enumerate(w_) if p != w_[i - 1]]
            if s_ < 0 and w_ is dw2: # smashed: jagged leftovers
                g = prism([(.42, .93), (.42, 1.06), (.47, .985), (.55, 1.01), (.60, .965), (.74, .975), (.83, .955), (.95, 1.0), (1.10, .965), (1.10, .93)], s_ * .45, s_ * 1.0, 'YZ', 'm_cristal_roto'); q = thin.copy().boolean(g, op='INTERSECT').mat('m_cristal_roto')
            else: q = thin.copy().boolean(prism(offs(w_, .006), s_ * .45, s_ * 1.0, 'YZ', GL), op='INTERSECT').mat(GL)
            tgt.append(q)
        for w_, tgt in ((dw1, Dd if s_ > 0 else B), (dw2, B)): tgt.append(surface_tube(cv, [(s_ * 1.0, y, z) for y, z in w_], (-s_, 0, 0), .0065, RB, -.002, True, .09, 4))
    for w_, a, b in ((ws, -1.2, .25), (rw, .75, 1.8)):
        q = thin.copy().boolean(prism(offs(w_, .006), a, b, 'XZ', GL), op='INTERSECT').mat(GL); B.append(q); sg = 1 if a < 0 else -1; B.append(surface_tube(cv, [(x, a if a < 0 else b, z) for x, z in w_], (0, sg, 0), .009, RB, -.002, True, .09, 4))
    # bumpers: profile swept around the plan curve
    for f in (-1, 1):
        yy = -2.0 if f < 0 else 2.05; path = catmull([(-.845, -1.72, 0), (-.835, -1.95, 0), (-.74, -2.15, 0), (-.40, -2.225, 0), (0, -2.24, 0), (.40, -2.225, 0), (.74, -2.15, 0), (.835, -1.95, 0), (.845, -1.72, 0)] if f < 0 else [(-.848, 1.655, 0), (-.835, 1.98, 0), (-.74, 2.19, 0), (-.40, 2.275, 0), (0, 2.285, 0), (.40, 2.275, 0), (.74, 2.19, 0), (.835, 1.98, 0), (.848, 1.655, 0)], 4)
        z0, z1 = (.235, .505) if f < 0 else (.265, .585); m = (z0 + z1) / 2; h = z1 - z0; out = 1 if f < 0 else -1
        prof = [(-.055, -h * .45), (.0, -h * .5), (.018, -h * .42), (.022, -h * .1), (.030, -h * .04), (.030, h * .20), (.020, h * .26), (.016, h * .42), (.004, h * .5), (-.055, h * .48)]
        b = sweep([(z, a * (1 if 1 else out)) for a, z in prof][::-1], path, BK, up=None, angle=35); lo, hi = b.bounds()
        # orient the profile explicitly: rebuild as loft with outward normals of the plan curve
        L = []
        for i, p in enumerate(path):
            t = (path[min(len(path) - 1, i + 1)] - path[max(0, i - 1)]).normalized(); n = V((t.y, -t.x, 0)); n = n if n.dot(p - V((0, f * 1.0, 0))) > 0 else -n; L.append([p + n * a + V((0, 0, m + z)) for a, z in prof])
        b = loft(L, BK, angle=35).recalc()
        if f < 0:  # hanging corner after an impact
            b.warp(lambda p: V((p.x, p.y - .02 * max(0, -p.x) ** 2, p.z - .075 * max(0, -p.x - .05) ** 1.5)))
        B.append(b)
        for x in (-.52, .52): B.append(box(.16, .03, .05, 'm_metal_oxidado', .004, at=(x, f * 2.19, m - .06))) if 0 else None
    # plates, grille, lamps
    B.append(rloft([(.53, .118, .008, 0), (.53, .118, .008, -.006), (.522, .110, .006, -.0065)], BK, 2, False, True, front=True).t(0, -2.272, .37).r('Y', 3, (0, 0, .37))); B.append(quad(.515, .105, 'm_etiqueta', (0, -2.2800, .37)).r('Y', 3, (0, 0, .37))); B.append(quad(.515, .105, 'm_etiqueta').r('Z', 180).t(0, 2.226, .735)); B.append(box(.53, .012, .12, BK, .003, at=(0, 2.218, .735)))
    for i in range(5): B.append(box(.60, .012, .010, BK, .003, at=(0, -2.135 - .002 * i * 0, .540 + i * .020)))
    B.append(box(.62, .010, .006, CR, .002, at=(0, -2.142, .638)))
    for s_ in (-1, 1):
        hl = rnd2([(s_ * .33, .515), (s_ * .34, .640), (s_ * .60, .655), (s_ * .715, .655), (s_ * .725, .535)], .012, 2)
        for x, rr in ((.44, .050), (.595, .054)): B.append(lathe([(0, -.022), (rr * .9, -.018), (rr * 1.02, .034), (rr, .035), (rr * .93, .012), (rr * .6, -.008), (.010, -.016), (.010, .012), (0, .016)], 20, CR, angle=60).r('X', 90).t(s_ * x, -2.055, .588))
        if s_ > 0:
            g = ref.copy(); g.warp(lambda p: V((p.x, p.y - .002, p.z))); g.boolean(ref.copy().t(0, .003, 0)); B.append(g.boolean(prism(offs(hl, .001), -2.6, -1.9, 'XZ', GL), op='INTERSECT').mat(GL))
        else: B.append(extrude([(-.345, .525), (-.345, .60), (-.40, .555), (-.50, .54), (-.58, .53), (-.70, .60), (-.715, .545)], .003, 'm_cristal_roto', 0).t(0, -2.12, 0))
        # indicator corner + tail lamp clusters
        tl = rnd2([(s_ * .425, .625), (s_ * .425, .795), (s_ * .80, .815), (s_ * .80, .625)], .010, 2); g = ref.copy(); g.warp(lambda p: V((p.x, p.y + .003, p.z))); g.boolean(box(3, 4.0, 3, BK, 0, at=(0, .10, .5)) ); q = g.boolean(prism(tl, 2.0, 2.6, 'XZ', BK), op='INTERSECT').mat('m_pintura_coche_rojo'); B.append(q)
        for z in (.665, .705, .748): B.append(surface_tube(bv, [(s_ * .43, 3, z), (s_ * .72, 3, z + .004)], (0, -1, 0), .0025, BK, .004, False, .05, 4))
        B.append(surface_tube(bv, [(s_ * .535, 3, .64), (s_ * .535, 3, .80)], (0, -1, 0), .003, BK, .004, False, .05, 4))
    # side rub strips, handles, arch lips
    for s_ in (-1, 1):
        for y0, y1, t_ in ((-.955, -.675, B), (-.635, .368, Dd if s_ > 0 else B), (.412, .868, B)):
            st = surface_tube(bv, [(s_ * 2, y0, .505), (s_ * 2, y1, .505)], (-s_, 0, 0), .017, BK, .002, False, .2, 8); st.warp(lambda p: V((p.x, p.y, .505 + (p.z - .505) * 1.35))); t_.append(st)
        for y, t_ in ((.27, Dd if s_ > 0 else B), (.80, B)):
            x = bv.ray_cast(V((s_ * 2, y, .80)), V((-s_, 0, 0)))[0].x; t_ += [box(.012, .17, .045, BK, .005, 2, at=(x - s_ * .001, y, .80)), box(.016, .13, .018, BK, .006, 2, at=(x + s_ * .012, y, .806))]
        for y in ax:
            a = [V((s_ * 2, y + .353 * math.cos(t), az + .353 * math.sin(t))) for t in np.linspace(-.18 if y < 0 else -.18, pi + .18, 20)]; pts = []
            for p in a:
                h = bv.ray_cast(p, V((-s_, 0, 0)))[0]
                if h: pts.append(h - V((s_ * .004, 0, 0)))
            B.append(tube(pts, .010, paint, 6))
    # mirrors
    for s_ in (-1, 1):
        g = [loft([[V((s_ * (x + a * w), y + b * d * -1, z)) for a, b in rrect(2, 2, .75, 2)] for z, x, y, w, d in ((.945, .80, -.50, .012, .012), (.955, .86, -.50, .055, .030), (.985, .875, -.505, .085, .045), (1.04, .875, -.505, .088, .045), (1.065, .872, -.50, .070, .030))], BK, angle=50).recalc()]
        g.append(box(.135, .008, .066, CR, .002, at=(s_ * .875, -.4585, 1.008))); (Dd if s_ > 0 else B).extend(g)
    # wipers, cowl vent, aerial
    for x, a in ((-.05, 0), (.50, 5)):
        p0 = V((x, -.80, .935)); L_ = [V((x - .52 * k, -.80 + .045 * k + .02, .0)) for k in (0, .3, .6, .9)]; pts = [p0]
        for q in L_[1:]:
            h = cv.ray_cast(V((q.x, -3, .955 + .02 * a * 0)), V((0, 1, 0)))[0]; pts.append((h + V((0, -.012, 0))) if h else q + V((0, 0, .95)))
        B.append(tube(pts, .005, BK, 5, 3)); 
        bl = []
        for k in np.linspace(.32, 1.02, 7):
            h = cv.ray_cast(V((x - .52 * k, -3, .975)), V((0, 1, 0)))[0]; bl.append(h + V((0, -.006, .0)))
        B.append(tube(bl, .0045, RB, 4))
    B.append(tube([(-.62, -1.05, .87), (-.66, -.85, 1.10), (-.70, -.55, 1.42), (-.60, -.35, 1.60)], .0022, CR, 5, 4)); B.append(cyl(.010, .02, BK, 8, at=(-.62, -1.05, .882)))
    # floor pan, sills underside, exhaust
    B.append(box(1.50, 3.4, .03, BK, .005, at=(0, .0, .185), cuts=(1, 5, 0))); B.append(tube([(-.40, .4, .16), (-.42, 1.4, .17), (-.45, 1.9, .20), (-.46, 2.30, .235)], .023, IR, 10, 4)); B.append(cyl(.075, .42, IR, 14, .01, 'Y', (-.44, 1.86, .215)))
    # interior ------------------------------------------------------------
    I = []
    for s_ in (-1, 1): I += [q.t(s_ * .36, .10, .30) for q in car_seat(.48, IN, -16 if s_ > 0 else -30, s_)]
    I.append(seat_cushion(1.26, .48, .17, IN, 81, .02, 700, 7).t(0, .92, .47)); I.append(seat_cushion(1.24, .56, .14, IN, 82, .01, 700, 8).s(1, .84, 1).r('X', 90).r('X', -24).t(0, 1.20, .71)); I.append(box(1.25, .34, .02, IN, .005, at=(0, 1.30, .93)))
    dash = extrude([(-.64, .62), (-.58, .60), (-.545, .70), (-.52, .80), (-.55, .875), (-.60, .892), (-.64, .895)], 1.40, BK, .012, 2, 'YZ', 40); dash.cuts(6, 0, 0); I.append(dash); hood_ = extrude([(-.62, .88), (-.50, .875), (-.485, .905), (-.515, .935), (-.62, .930)], .36, BK, .01, 2, 'YZ', 40).t(.36, 0, 0); I.append(hood_)
    I.append(quad(.30, .07, 'm_plastico_claro', (.36, -.4975, .885)).r('X', 0)) if 0 else None
    for i in range(3): I.append(box(.15, .010, .035, 'm_plastico_claro' if i == 1 else BK, .003, at=(0, -.535 + i * .006 - .0, .84 - i * .055)))
    # steering wheel
    sw = [tube([(.183 * math.cos(a), .183 * math.sin(a), 0) for a in [2 * pi * i / 28 for i in range(28)]], .0135, BK, 8, closed=True), lathe([(0, -.035), (.045, -.03), (.062, -.012), (.055, .0), (0, .006)], 18, BK)]
    for a in (0, 180, 270): sw.append(box(.13, .034, .012, BK, .005, 2, at=(.115, 0, -.010)).r('Z', a))
    sw.append(cyl(.022, .30, BK, 10, at=(0, 0, -.18)))
    for q in sw: I.append(q.r('X', 64).t(.36, -.33, .80))
    I += [box(.17, .85, .16, BK, .02, 2, at=(0, -.10, .38)), tube([(0, -.22, .44), (.0, -.20, .52), (0, -.19, .58)], .008, CR, 7), sphere(.022, BK, 10, 7, (0, -.19, .59)), box(.036, .20, .03, BK, .008, 2, at=(0, .12, .50)).r('X', 14, (0, .12, .47))]
    I += [box(.23, .018, .065, BK, .012, 2, at=(0, .02, 1.275)), quad(.21, .05, CR).r('Z', 180).t(0, .0298, 1.275), cyl(.006, .06, BK, 6, axis='Y', at=(0, -.02, 1.29))]
    B += I
    # door trim: armrest, pocket, winder, lock pin
    Dd += [box(.05, .50, .045, BK, .015, 2, at=(.685, -.06, .66)), box(.03, .55, .10, BK, .012, 2, at=(.700, -.12, .40)), cyl(.018, .014, CR, 12, axis='X', at=(.694, .02, .565)), box(.008, .014, .10, CR, .003, at=(.684, .02, .60)).r('X', 40, (0, .02, .565)), cyl(.005, .03, BK, 7, at=(.705, .28, .955))]
    for q in B + Dd: q.t(0, 0, zoff)
    P.add(*B); P.add(*Dd, node=DN)
    fl = .036
    for i, y in enumerate(ax):
        for s_ in (-1, 1): P.add(wheel(r, .175, s_, fl, not (i == 0 and s_ < 0), i * 2 + s_).t(s_ * .735, y, r - fl))
    return P


VY = [-2.42, -2.405, -2.35, -2.25, -2.0, -1.74, -1.45, -1.20, -1.02, -.80, -.4, .5, 2.2, 2.36, 2.41, 2.42]
VT = PI(VY, [.66, .76, .855, .925, 1.02, 1.10, 1.47, 1.79, 1.965, 2.055, 2.095, 2.115, 2.10, 2.085, 2.05, 1.98]); VW = PI(VY, [.76, .82, .865, .89, .915, .925, .93, .93, .93, .93, .93, .93, .93, .925, .90, .86]); VL = PI(VY, [.40, .34, .30, .28, .26, .25, .24, .24, .24, .24, .24, .24, .26, .30, .34, .40])


def van_solid(k=0, y0=-2.42, y1=2.42, mat='m_pintura_coche_blanco', n=30, zl=None):
    ys = [y for y in sorted(set([-2.42, -2.41, -2.38, -2.33, 2.33, 2.38, 2.41, 2.42] + list(np.linspace(-2.26, 2.26, n)))) if y0 <= y <= y1]; ys = sorted(set([y0] + ys + [y1])); L = []
    for y in ys:
        zt, w, z0 = float(VT(y)) - k, float(VW(y)) - k, (float(VL(y)) if zl is None else zl); r = min(.11, .4 * (zt - z0)) if zt > 1.2 else .06; tum = lambda z: w - .085 * max(0, (z - 1.0) / 1.1) ** 1.6 - .012 * (abs(z - .80) < .001)
        zs = [z0 + .04 + (zt - r - z0 - .04) * f for f in (0, .06, .16, .29, .42, .55, .68, .84, 1)]; half = [(w * .85, z0), (w - .04, z0 + .01)] + [(tum(z), z) for z in zs]; wt = tum(zs[-1])
        half += [(wt - r + r * math.cos(a), zt - r + r * math.sin(a)) for a in (pi / 8, pi / 4, 3 * pi / 8, pi / 2)] + [((wt - r) * .6, zt + .012), ((wt - r) * .25, zt + .018)]
        L.append([V((x, y, z)) for x, z in half + [(0, zt + .02)] + [(-x, z) for x, z in half[::-1]] + [(0, z0)]])
    return loft(L, mat, angle=60).recalc()


@prop('coche_furgoneta')
def furgo():
    P = Prop('coche_furgoneta', 'Furgoneta generica; morro +Z; hijo puerta_tras_der (hoja trasera entreabierta); cartones en lunas traseras', ao=.4, refine=False); W_, IR, IN = 'm_pintura_coche_blanco', 'm_metal_oxidado', 'm_tela_gris'; r = .325; ax = (-1.58, 1.38); az = r + .004; B = []
    ref = van_solid(); body = ref.copy()
    for y in ax:
        for s_ in (-1, 1): body.boolean(cyl(.375, .60, BK, 32, 0, 'X', (s_ * .86, y, az)))
    body.boolean(van_solid(.045, -1.34, 2.365, IN, 10, .62)); body.boolean(box(1.70, .95, .7, IN, .04, 1, at=(0, -.88, .80)))
    ws = rnd2([(-.775, 1.17), (.775, 1.17), (.700, 1.86), (-.700, 1.86)], .05, 3); dw = rnd2([(-1.30, 1.17), (-.90, 1.84), (-.47, 1.84), (-.47, 1.17)], .035, 3); rw = [rnd2([(s_ * .09, 1.22), (s_ * .09, 1.80), (s_ * .68, 1.80), (s_ * .72, 1.22)], .05, 3) for s_ in (-1, 1)]
    body.boolean(prism(ws, -2.3, -.98, 'XZ', BK))
    for s_ in (-1, 1): body.boolean(prism(dw, s_ * .6, s_ * 1.1, 'YZ', BK))
    for q in rw: body.boolean(prism(q, 2.2, 2.6, 'XZ', BK))
    d1 = rnd2([(-1.19, .33), (-1.21, .62), (-1.30, .74), (-1.40, 1.12), (-.95, 1.905), (-.415, 1.905), (-.415, .33)], .03, 3); sd = rnd2([(-.33, .36), (-.33, 1.93), (.80, 1.93), (.80, .36)], .05, 3)
    for s_ in (-1, 1): body.boolean(ringprism(d1, .008, s_ * .6, s_ * 1.1, 'YZ'))
    body.boolean(ringprism(sd, .009, -.85, -1.1, 'YZ')); body.boolean(ringprism(rnd2([(-.76, -2.30), (.76, -2.30), (.83, -1.80), (-.83, -1.80)], .05, 3), .007, .80, 1.4, 'XY'))
    doors = [rnd2([(s_ * .004, .52), (s_ * .004, 1.93), (s_ * .74, 1.93), (s_ * .80, 1.1), (s_ * .80, .52)], .04, 3) for s_ in (-1, 1)]
    body.boolean(ringprism(doors[0], .008, 2.28, 2.6, 'XZ')); leaf = body.copy().boolean(prism(offs(doors[1], -.003), 2.22, 2.6, 'XZ', IN), op='INTERSECT'); body.boolean(prism(offs(doors[1], .003), 2.22, 2.6, 'XZ', IN))
    hl = [rnd2([(s_ * .50, .66), (s_ * .50, .83), (s_ * .83, .85), (s_ * .85, .67)], .015, 2) for s_ in (-1, 1)]
    for q in hl: body.boolean(prism(q, -2.7, -2.25, 'XZ', CR))
    body.boolean(prism(rnd2([(-.46, .68), (.46, .68), (.46, .82), (-.46, .82)], .015, 2), -2.7, -2.30, 'XZ', BK)); tl = [rnd2([(s_ * .825, .80), (s_ * .825, 1.16), (s_ * 1.0, 1.16), (s_ * 1.0, .80)], .01, 2) for s_ in (-1, 1)]
    for q in tl: body.boolean(prism(q, 2.31, 2.6, 'XZ', BK))
    for q in (body, leaf): q.refnormals(ref); q.angle = 40
    B.append(body); bv = BVHTree.FromBMesh(ref.bm); P.node('puerta_tras_der', (.80, 2.40, 1.0), (0, 0, 28)); D = [leaf]
    thin = van_solid(.010, -2.40, 2.40, GL); thin.boolean(van_solid(.015, -2.395, 2.395, GL))
    for w_, a, b, ty in [(ws, -2.3, -.98, 0), (rw[0], 2.2, 2.6, 1), (rw[1], 2.2, 2.6, 2)]:
        t_ = D if ty == 2 else B; q = thin.copy().boolean(prism(offs(w_, .006), a, b, 'XZ', GL), op='INTERSECT').mat(GL); t_.append(q); t_.append(surface_tube(bv, [(x, a if a < 0 else b, z) for x, z in w_], (0, 1 if a < 0 else -1, 0), .011, RB, -.002, True, .1, 5))
        if ty: x = sum(p[0] for p in w_) / len(w_); t_.append(box(.60, .004, .52, 'm_carton', .001, cuts=(4, 0, 4), at=(x, 2.375, 1.50)).noise(.012, 5, ty).r('Y', 3 * ty, (x, 0, 1.5)))
    for s_ in (-1, 1):
        q = thin.copy().boolean(prism(offs(dw, .006), s_ * .6, s_ * 1.1, 'YZ', GL), op='INTERSECT').mat(GL); B.append(q); B.append(surface_tube(bv, [(s_ * 1.1, y, z) for y, z in dw], (-s_, 0, 0), .010, RB, -.002, True, .1, 5))
        B.append(box(.02, .02, .66, BK, .002, at=(s_ * .885, -1.02, 1.42)).r('X', 0)) if 0 else None
        x = bv.ray_cast(V((s_ * 2, -.52, 1.04)), V((-s_, 0, 0)))[0].x; B += [box(.014, .16, .05, BK, .005, 2, at=(x, -.55, 1.04)), box(.018, .13, .02, BK, .006, 2, at=(x + s_ * .014, -.55, 1.045))]
        st = [(-1.18, .355), (.83, 1.00)] if s_ > 0 else [(-1.18, .355), (.83, 1.00)]
        for y0, y1 in ((-1.16, -.45), (-.29, .76), (.84, .97), (1.80, 2.22)): m = surface_tube(bv, [(s_ * 2, y0, .60), (s_ * 2, y1, .60)], (-s_, 0, 0), .020, BK, .002, False, .4, 8); m.warp(lambda p: V((p.x, p.y, .60 + (p.z - .60) * 1.8))); B.append(m)
        for y in ax:
            pts = []
            for t in np.linspace(-.2, pi + .2, 20):
                h = bv.ray_cast(V((s_ * 2, y + .380 * math.cos(t), az + .380 * math.sin(t))), V((-s_, 0, 0)))[0]
                if h: pts.append(h - V((s_ * .004, 0, 0)))
            B.append(tube(pts, .012, BK, 6))
        g = loft([[V((s_ * (x + a * w), y - b * d, z)) for a, b in rrect(2, 2, .7, 2)] for z, x, y, w, d in ((1.16, .965, -1.17, .02, .02), (1.18, 1.03, -1.17, .085, .04), (1.24, 1.035, -1.17, .095, .05), (1.44, 1.035, -1.17, .095, .05), (1.48, 1.03, -1.17, .075, .035))], BK, angle=50).recalc(); B += [g, box(.150, .010, .20, CR, .003, at=(s_ * 1.035, -1.121, 1.335)), tube([(s_ * .90, -1.17, 1.22), (s_ * .97, -1.18, 1.20), (s_ * 1.0, -1.17, 1.25)], .012, BK, 6, 3)]
        for x, rr in ((.60, .062), (.755, .052)): B.append(lathe([(0, -.022), (rr * .9, -.018), (rr * 1.02, .034), (rr, .035), (rr * .93, .012), (rr * .6, -.008), (.010, -.016), (.010, .012), (0, .016)], 18, CR, angle=60).r('X', 90).t(s_ * x, -2.262 - .0, .752))
        g = ref.copy(); g.warp(lambda p: V((p.x, p.y - .002, p.z))); g.boolean(ref.copy().t(0, .003, 0)); B.append(g.boolean(prism(offs(hl[(s_ + 1) // 2], .001), -2.7, -2.0, 'XZ', GL), op='INTERSECT').mat(GL if s_ < 0 else 'm_cristal_roto'))
        g = ref.copy(); g.warp(lambda p: V((p.x * 1.003, p.y + .003, p.z))); g.boolean(box(3, 4.4, 5, BK, 0, at=(0, .06, 1))); B.append(g.boolean(prism(tl[(s_ + 1) // 2], 2.0, 2.6, 'XZ', BK), op='INTERSECT').mat('m_pintura_coche_rojo'))
    for i in range(4): B.append(box(.90, .012, .012, BK, .003, at=(0, -2.34, .705 + i * .030)))
    for f, pts, z0, z1 in ((-1, [(-.93, -2.02), (-.91, -2.22), (-.82, -2.42), (-.45, -2.49), (0, -2.505)], .32, .62), (1, [(-.93, 1.86), (-.925, 2.25), (-.87, 2.43), (-.45, 2.465), (0, 2.465)], .33, .50)):
        path = catmull([(x, y, 0) for x, y in pts] + [(-x, y, 0) for x, y in pts[-2::-1]], 4); h = z1 - z0; m = (z0 + z1) / 2; L = []
        for i, p in enumerate(path):
            t = (path[min(len(path) - 1, i + 1)] - path[max(0, i - 1)]).normalized(); n = V((t.y, -t.x, 0)); n = n if n.dot(p - V((0, f, 0))) > 0 else -n; L.append([p + n * a + V((0, 0, m + z)) for a, z in [(-.06, -h * .45), (0, -h * .5), (.018, -h * .4), (.022, h * .05), (.030, h * .10), (.030, h * .30), (.018, h * .36), (.004, h * .5), (-.06, h * .48)]])
        B.append(loft(L, BK, angle=35).recalc())
    B += [quad(.515, .105, 'm_etiqueta', (0, -2.541, .44)), box(.53, .02, .12, BK, .003, at=(0, -2.530, .44)), quad(.515, .105, 'm_etiqueta').r('Z', 180).t(-.40, 2.428, .70), box(.53, .02, .12, BK, .003, at=(-.40, 2.416, .70))]
    # roof: ladder rack, sliding rail, hinges, handles
    for y in (-.5, .5, 1.5): B.append(tube(fillet([(-.80, y, 2.06), (-.80, y, 2.19), (.80, y, 2.19), (.80, y, 2.06)], .04, 3), .014, IR, 7))
    for x in (-.74, .74): B.append(tube([(x, -.62, 2.205), (x, 1.62, 2.205)], .013, IR, 7))
    B.append(box(.012, 1.35, .035, BK, .004, at=(-.930, 1.50, 1.02))); D += [box(.12, .022, .05, BK, .006, 2, at=(.10, 2.428, 1.02)), box(.03, .02, .22, BK, .004, at=(.045, 2.425, .90))]
    for z in (.70, 1.70):
        for s_ in (-1, 1): (D if s_ > 0 else B).append(box(.10, .025, .05, W_, .008, 2, at=(s_ * .76, 2.42 if z < 1 else 2.41, z)))
    for x in (-.10, .42): B.append(tube([(x, -1.755, 1.115), (x - .10, -1.72, 1.17), (x - .50, -1.70, 1.175)], .006, BK, 5, 3))
    # underside, cab interior, cargo junk
    B += [box(1.60, 4.0, .05, BK, .005, at=(0, 0, .27)), box(1.66, .03, 1.42, IN, .004, cuts=(4, 0, 4), at=(0, -.34, 1.30)), tube([(.40, .2, .22), (.42, 1.6, .24), (.45, 2.40, .27)], .025, IR, 9, 4)]
    for s_ in (-1, 1): B += [q.t(s_ * .44, -.78, .66) for q in car_seat(.50, IN, -8, 5 + s_)]
    dash = extrude([(-1.32, .86), (-1.24, .84), (-1.16, .95), (-1.13, 1.05), (-1.19, 1.12), (-1.32, 1.14)], 1.70, BK, .012, 2, 'YZ', 40); B.append(dash)
    sw = [tube([(.205 * math.cos(a), .205 * math.sin(a), 0) for a in [2 * pi * i / 26 for i in range(26)]], .014, BK, 7, closed=True), lathe([(0, -.03), (.05, -.028), (.065, -.01), (0, .006)], 16, BK), cyl(.025, .30, BK, 10, at=(0, 0, -.16))] + [box(.14, .034, .012, BK, .005, at=(.13, 0, -.01)).r('Z', a) for a in (30, 150, 270)]
    for q in sw: B.append(q.r('X', 42).t(.44, -1.03, 1.12))
    P.add(*B); P.add(*D, node='puerta_tras_der'); fl = .03
    for i, y in enumerate(ax):
        for s_ in (-1, 1): P.add(wheel(r, .20, s_, fl, False, i * 2 + s_).t(s_ * .80, y, r - fl))
    for k, l in P.nodes.items():
        for q in l[:]:
            pass
    return P
