"""House: lamps, wall items, kitchen, containers, hand props."""
from lib import *
from set_house1 import panel_door, soft, throw, book
from set_hero import gear


def shade(r0, r1, h, mat, seed=0, pleats=28, dent=.02):
    """Pleated fabric lampshade (open), double-sided, bottom at z=0."""
    def f(u, v):
        a = 2 * pi * u; r = r0 + (r1 - r0) * v; r += .0022 * math.cos(a * pleats) - dent * math.exp(-((a - 4.4) / .5) ** 2 - ((v - .45) / .3) ** 2)
        return (r * math.cos(a), r * math.sin(a), h * v + .004 * math.sin(a * 2 + seed) * (1 - v))
    m = sheet(f, pleats * 2, 5, 0, mat, True, 85); m.recalc(); m.solidify(.0016, 0)
    for r, z in ((r0, 0), (r1, h)): m.add(tube([(r * math.cos(a), r * math.sin(a), z + (.004 * math.sin(a * 2 + seed) if z == 0 else 0)) for a in [2 * pi * i / 28 for i in range(28)]], .0032, mat, 5, closed=True))
    return m


def bulb(z, r=.029):
    return [lathe([(.0125, 0), (.0125, .018), (.010, .021), (.010, .024)], 12, 'm_laton').t(0, 0, z), lathe([(.010, .022), (.013, .032), (r * .85, .052), (r, .068), (r * .82, .088), (r * .4, .098), (0, .101)], 14, 'm_emisivo_calido', angle=80).t(0, 0, z)]


@prop('lampara_pie')
def lampara_pie():
    P = Prop('lampara_pie', 'Lampara de pie; bombilla m_emisivo_calido (hijo bombilla) a 1.42 m', ao=.2); BR = 'm_laton'
    P.add(lathe([(0, 0), (.135, 0), (.140, .006), (.138, .014), (.120, .022), (.060, .030), (.034, .042), (.024, .060), (.018, .075), (0, .075)], 32, BR))
    k = [lathe([(.0125, .07), (.0125, .52), (.017, .525), (.021, .535), (.017, .545), (.0125, .55), (.0125, .98), (.016, .985), (.019, .992), (.016, 1.0), (.011, 1.005), (.011, 1.36), (.018, 1.365), (.018, 1.40), (0, 1.40)], 14, BR)]
    P.node('bombilla', (0, 0, 1.40)); b = bulb(1.40); k.append(b[0])
    k.append(shade(.215, .135, .27, 'm_papel', 1).r('Y', 7).t(.012, 0, 1.33))
    for a in (0, 120, 240): k.append(tube([(.012, 0, 1.40), (.07, 0, 1.47), (.133, 0, 1.585)], .0016, BR, 5).r('Z', a).r('Y', 7, (0, 0, 1.4)))
    k.append(tube([(.016, -.004, 1.39), (.045, -.012, 1.385), (.05, -.014, 1.34), (.05, -.014, 1.22)], .0011, BR, 4, 3)); k.append(sphere(.005, BR, 8, 6, (.05, -.014, 1.215)))
    for m in k: P.add(m.r('Y', -1.2))
    P.add(b[1].r('Y', -1.2), node='bombilla')
    P.add(tube([(.13, .02, .012), (.17, .05, .005), (.26, .04, .005), (.33, .10, .005), (.30, .19, .005), (.20, .20, .005)], .0032, 'm_plastico_negro', 6, 5), box(.034, .028, .026, 'm_plastico_negro', .006, 2, at=(.19, .20, .0135)), cyl(.0022, .02, BR, 6, axis='X', at=(.165, .191, .013)), cyl(.0022, .02, BR, 6, axis='X', at=(.165, .209, .013)))
    return P


@prop('lampara_mesa')
def lampara_mesa():
    P = Prop('lampara_mesa', 'Lampara de mesilla de ceramica, tulipa abollada; hijo bombilla', ao=.09)
    P.add(lathe([(0, 0), (.062, 0), (.064, .004), (.062, .012), (.050, .016), (.048, .020), (.062, .036), (.078, .065), (.080, .090), (.068, .122), (.044, .148), (.030, .164), (.026, .178), (.030, .184), (.030, .190), (0, .190)], 30, 'm_ceramica'))
    P.add(lathe([(.031, .186), (.033, .190), (.030, .198), (.014, .202), (.0135, .235), (0, .235)], 20, 'm_laton')); P.node('bombilla', (0, 0, .235)); b = bulb(.235, .027); P.add(b[0]); P.add(b[1], node='bombilla')
    P.add(shade(.142, .085, .175, 'm_tela_gris', 2, 22, .022).r('Y', -9).t(-.006, 0, .205))
    for a in (30, 150, 270): P.add(tube([(.012, 0, .235), (.05, 0, .29), (.082, 0, .372)], .0014, 'm_laton', 5).r('Z', a).r('Y', -9, (0, 0, .22)))
    P.add(cyl(.004, .02, 'm_plastico_negro', 8, .001, 'X', (.018, 0, .218)), tube([(0, .055, .006), (.02, .10, .004), (.10, .14, .004), (.17, .12, .004), (.21, .16, .004)], .0028, 'm_plastico_negro', 6, 5))
    return P


@prop('espejo')
def espejo():
    P = Prop('espejo', 'Espejo de pared agrietado 0.52x0.72; hijo luna (m_cristal, trozos); origen centro-trasero', ao=.03, ground=False); W, H = .52, .72; M1 = 'm_madera_oscura'
    # frame: ring sweep of a moulded profile, mitred
    pr = [(0, 0), (0, .016), (.006, .024), (.012, .022), (.018, .028), (.034, .030), (.044, .022), (.050, .012), (.054, .012), (.054, .004)]
    L = []
    for i, z in pr: L.append((W - 2 * i, H - 2 * i, .001, -z))
    P.add(rloft(L, M1, 0, False, False, front=True, angle=28)); P.add(box(W - .01, .004, H - .01, 'm_carton', 0, at=(0, -.003, 0)))
    for sx in (-1, 1):
        for sz in (-1, 1):  # carved corner rosettes
            r = lathe([(.022, 0), (.021, .004), (.016, .006), (.012, .004), (.006, .008), (0, .009)], 16, 'm_laton').r('X', 90)
            for k in range(8): r.add(sphere(.0042, 'm_laton', 7, 4).s(1, .5, 1.7).t(0, -.004, .0135).r('Y', k * 45))
            P.add(r.t(sx * (W / 2 - .026), -.028, sz * (H / 2 - .026)))
    # cracked pane
    w, h = W - .104, H - .104; rnd = random.Random(8); bm = bmesh.new(); bm.faces.new([bm.verts.new(p) for p in ((-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2))]); g = M(bm, 'm_cristal'); c = V((.06, 0, .08))
    for i in range(9):
        a = i * pi / 9 + rnd.uniform(-.12, .12); n = V((math.sin(a), 0, -math.cos(a))); q = c + V((rnd.uniform(-.008, .008), 0, rnd.uniform(-.008, .008)))
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=q, plane_no=n)
    for R in (.045, .13):  # concentric fractures: chop shards by local chords
        for f in bm.faces[:]:
            m = f.calc_center_median() - c; ds = [(v.co - c).length for v in f.verts]
            if min(ds) < R < max(ds) and rnd.random() < .72 and m.length > 1e-5:
                n = m.normalized(); bmesh.ops.bisect_plane(bm, geom=list(f.verts) + list(f.edges) + [f], plane_co=c + n * R * rnd.uniform(.8, 1.15), plane_no=(n + V((rnd.uniform(-.3, .3), 0, rnd.uniform(-.3, .3)))).normalized())
    small = sorted(bm.faces, key=lambda f: (f.calc_center_median() - c).length); drop = [f for i, f in enumerate(small) if i in (2, 5, 9, 14)]; bmesh.ops.delete(bm, geom=drop, context='FACES')
    bmesh.ops.split_edges(bm, edges=bm.edges[:]); bm.verts.ensure_lookup_table()
    for f in bm.faces:
        ce = f.calc_center_median(); tilt = Euler((rnd.uniform(-1, 1) * .012, 0, rnd.uniform(-1, 1) * .012)).to_matrix(); s_ = 1 - .0011 / max(.02, math.sqrt(f.calc_area()))
        for v in f.verts: v.co = ce + tilt @ ((v.co - ce) * s_) + V((0, -.0075, 0))
    fc = [f for f in bm.faces if f.normal.y > 0]; bmesh.ops.reverse_faces(bm, faces=fc); g.uvplane(); g.solidify(.0025, -1); P.node('luna', (0, -.0075, 0)); P.add(g, node='luna')
    return P


@prop('marco_foto')
def marco_foto():
    P = Prop('marco_foto', 'Portafotos de pie 15x20, cristal rajado', ao=.03); W, H = .165, .215; M1 = 'm_madera_oscura'; k = []
    k.append(rloft([(W, H, .002, .010), (W, H, .002, -.002), (W - .006, H - .006, .002, -.007), (W - .016, H - .016, .002, -.008), (W - .026, H - .026, .001, -.0045), (W - .034, H - .034, .001, -.004), (W - .036, H - .036, .001, .002)], M1, 1, False, False, angle=30))
    k.append(rloft([(W - .026, H - .026, .0005, -.0052), (W - .027, H - .027, .0005, -.0060), (W - .031, H - .031, .0005, -.0052)], 'm_laton', 0, front=True))
    k.append(quad(W - .035, H - .035, 'm_foto', (0, .0008, 0))); k.append(box(W - .008, .003, H - .008, 'm_carton', .0005, at=(0, .0095, 0)))
    w, h = W - .035, H - .035
    for poly in ([(-.5, -.5), (.12, -.5), (-.02, -.12), (-.5, .10)], [(-.5, .115), (-.02, -.105), (.02, -.09), (.18, .5), (-.5, .5)], [(.135, -.5), (.5, -.5), (.5, .22), (.03, -.10), (-.005, -.12)], [(.035, -.085), (.5, .235), (.5, .5), (.195, .5)]):
        k.append(extrude([(a * w, b * h) for a, b in poly], .0012, 'm_cristal', 0).t(0, -.0016, 0))
    st = extrude([(-.028, -.10), (.028, -.10), (.016, .045), (-.016, .045)], .003, 'm_carton', .0005); st.r('X', 24, (0, 0, .045)); k.append(st.t(0, .012, 0)); k.append(cyl(.003, .034, 'm_laton', 8, axis='X', at=(0, .0125, .046)))
    for m in k: m.t(0, 0, H / 2).r('X', -13)
    lo = min(m.bounds()[0][2] for m in k); P.add(*[m.t(0, -.02, -lo) for m in k]); return P


@prop('maleta')
def maleta():
    P = Prop('maleta', 'Maleta abierta con ropa; hijo tapa (bisagra trasera, eje X)', ao=.12); W, D, H = .62, .42, .13; F, LI = 'm_cuero', 'm_tela_gris'
    def shell(h, up):  # rounded tray opening upward: loft of rrects along Y then rotated
        s_ = [(W - .03, D - .03, .035, 0), (W - .008, D - .008, .04, .006), (W, D, .042, .016), (W, D, .042, h), (W - .010, D - .010, .038, h), (W - .012, D - .012, .038, .010), (W - .03, D - .03, .03, .008)]
        m = rloft(s_[:5], F, 5, True, False, angle=35); m.add(rloft([s_[4], s_[5], s_[6]], LI, 5, False, True, front=True, angle=35).x(Matrix.Identity(4)))
        # inner liner must face the opening (+Y here)
        return m.r('X', 90)
    def tray(h):
        o = rloft([(W - .03, D - .03, .035, 0), (W - .008, D - .008, .04, .006), (W, D, .042, .016), (W, D, .042, h * .5), (W, D, .042, h)], F, 5, True, False, angle=35)
        i = rloft([(W - .010, D - .010, .038, h), (W - .012, D - .012, .038, .012), (W - .03, D - .03, .03, .007)], LI, 5, False, True, angle=35)
        i.bm.normal_update(); 
        if sum(f.normal.y * f.calc_area() for f in i.bm.faces) < 0: i.flip()
        rim = rloft([(W + .003, D + .003, .043, h - .010), (W + .003, D + .003, .043, h + .002), (W - .012, D - .012, .038, h + .002), (W - .012, D - .012, .038, h - .006)], 'm_metal_oxidado', 5, angle=35)
        o.add(i, rim)
        for z in (h * .33,):  # stitched belt line
            pass
        for sx in (-1, 1):  # leather corner caps
            for sz in (-1, 1): 
                c = sphere(.05, F, 12, 8).s(1, .62, 1); c.t(0, .0, 0); o.add(c.s(.92).t(sx * (W / 2 - .042), .030, sz * (D / 2 - .042))) if h > 99 else None
                for a, b in ((.02, 0), (0, .02), (.026, .026)): o.add(sphere(.0035, 'm_laton', 7, 4, (sx * (W / 2 - .02 - a * .8), .0045, sz * (D / 2 - .02 - b * .8))))
        # outer reinforcement straps
        for x in (-.17, .17): o.add(sweep(rrect(.034, .003, .0008, 1), fillet([(x, h - .012, -D / 2 - .0018), (x, -.0012, -D / 2 - .0018), (x, -.0012, D / 2 + .0018), (x, h - .012, D / 2 + .0018)], .016, 4), F, up=(0, .01, 1) if 0 else None))
        return o.r('X', 90)  # opening faces +Z
    b = tray(H); b.noise(.0018, 9, 2); P.add(b)
    # handle + latches at front (-Y)
    y = -D / 2 - .002
    P.add(tube(fillet([(-.065, y, H * .55), (-.062, y - .032, H * .5), (.062, y - .032, H * .44), (.065, y, H * .55)], .018, 4), .0078, F, 9))
    for x in (-.068, .068): P.add(box(.022, .006, .030, 'm_laton', .002, at=(x, y - .001, H * .55)), tube([(x, y - .004 + .007 * math.cos(a) - .004, H * .55 + .008 * math.sin(a)) for a in [2 * pi * i / 12 for i in range(12)]], .0016, 'm_laton', 5, closed=True))
    for x in (-.21, .21): P.add(box(.042, .005, .034, 'm_laton', .0015, at=(x, y - .002, H - .028)), box(.026, .005, .020, 'm_laton', .0012, at=(x, y - .0065, H - .020)).r('X', 20, (x, y - .006, H - .03)), cyl(.004, .003, 'm_laton', 10, .0005, 'Y', (x + .013, y - .0055, H - .038)))
    # lid
    hy = D / 2 + .002; P.node('tapa', (0, hy, H + .002), (-104, 0, 0)); l = tray(.075).r('X', 180).t(0, 0, H + .002 + .077); l.noise(.0015, 9, 5); P.add(l, node='tapa')
    P.add(box(W - .10, .004, .10, LI, .001, cuts=(12, 0, 2)).noise(.004, 14, 3).r('X', 90).t(0, .03, H + .055), node='tapa')
    for x in (-.17, .17): P.add(cyl(.006, .05, 'm_laton', 8, .001, 'X', (x, hy + .003, H + .002)), box(.045, .003, .022, 'm_laton', .001, at=(x, hy + .001, H - .014)))
    # contents: folded clothes stacks, one shirt spilling over the front lip
    for i, (x, y_, w, d, z, m, a) in enumerate(((-.17, .03, .23, .30, .030, 'm_tela_verde', 4), (-.17, .02, .22, .28, .064, 'm_papel', -5), (-.165, .03, .21, .27, .094, 'm_tela_gris', 3), (.13, .05, .27, .26, .032, 'm_tela_roja', -3), (.14, .06, .25, .24, .066, 'm_tela_gris', 6))):
        q = box(w, d, .034, m, .015, 2, cuts=(5, 5, 0)); q.noise(.010, 9, i + 2); q.angle = 80; P.add(q.r('Z', a).t(x, y_, z))
        for k in (-.006, .006): P.add(tube([(x - w / 2 + .02, y_ - d / 2 - .001 + .002 * math.sin(k * 999), z + k), (x, y_ - d / 2 - .003, z + k * .8), (x + w / 2 - .02, y_ - d / 2 - .001, z + k)], .0045, m, 5, 4).r('Z', a, (x, y_, 0)))
    col = [box(.60, .40, .10, b=.02, at=(0, 0, .055)), box(.62, .012, H, at=(0, -D / 2 + .004, H / 2)), box(3, 3, .1, at=(0, 0, -.05))]
    s_ = sheet(lambda u, v: ((u - .5) * .36 * (1 + .5 * v), (v - .5) * .46, .02 * math.sin(u * 14 + v * 3)), 24, 28, 0, 'm_papel').t(.13, -.17, .19); s_ = cloth(s_, col, frames=34, bend=.35, thick=.006, self_col=True, fric=25); s_.decimate(.8); s_.solidify(.0015, 0); s_.angle = 80; P.add(s_)
    return P


@prop('cocina_mueble')
def cocina_mueble():
    P = Prop('cocina_mueble', 'Mueble de cocina 1.6 m con fregadero, cajones y vajilla sucia', ao=.25); W, D, H = 1.60, .60, .90; C, T = 'm_madera_pintada', 'm_ceramica'
    top = H - .015; hx, hy, hw, hd = .36, -.01, .52, .38
    # worktop around the sink cut-out
    P.add(box(hx - hw / 2 + W / 2, D + .02, .03, T, .004, 2, cuts=(6, 3, 0), at=(-W / 2 + (hx - hw / 2 + W / 2) / 2, -.01, top)), box(W / 2 - hx - hw / 2, D + .02, .03, T, .004, 2, cuts=(1, 3, 0), at=(W / 2 - (W / 2 - hx - hw / 2) / 2, -.01, top)))
    P.add(box(hw + .002, hy - hd / 2 + .01 + D / 2 + .01, .03, T, .004, 2, cuts=(3, 0, 0), at=(hx, (-D / 2 - .02 + hy - hd / 2) / 2, top)), box(hw + .002, D / 2 - hy - hd / 2, .03, T, .004, 2, cuts=(3, 0, 0), at=(hx, (D / 2 + hy + hd / 2) / 2, top)))
    P.add(box(W, .014, .09, T, .004, 2, cuts=(8, 0, 1), at=(0, D / 2 - .007, H + .045)))
    s = rloft([(hw + .026, hd + .026, .03, .004), (hw + .024, hd + .024, .03, -.004), (hw - .004, hd - .004, .035, -.0045), (hw - .012, hd - .012, .045, .004), (hw - .03, hd - .03, .05, .15), (hw - .09, hd - .09, .05, .166), (.075, .075, .037, .172), (.07, .07, .034, .166 + .012)], 'm_metal_cromo', 5, False, True, front=True, angle=35); P.add(s.r('X', -90).t(hx, hy, H + .0005)); u = s.copy().flip(); u.warp(lambda p: V((hx + (p.x - hx) * 1.008, hy + (p.y - hy) * 1.01, p.z - .007))); P.add(u)
    P.add(lathe([(.034, 0), (.030, .003), (.022, .002), (0, .0015)], 18, 'm_metal_oxidado').t(hx, hy, H - .176))
    # tap: old two-handle mixer
    ty = hy + hd / 2 + .055; CR = 'm_metal_cromo'
    P.add(box(.17, .045, .022, CR, .008, 2, at=(hx, ty, H + .011)), tube(fillet([(hx, ty, H + .02), (hx, ty, H + .19), (hx, ty - .17, H + .21), (hx, ty - .175, H + .165)], .05, 6), .0105, CR, 12), cyl(.0135, .014, CR, 14, .002, at=(hx, ty - .175, H + .160)))
    for x in (-.065, .065):
        P.add(lathe([(.018, 0), (.016, .008), (.011, .014), (.011, .030), (0, .031)], 14, CR).t(hx + x, ty, H + .02))
        for a in range(4): P.add(tube([(0, 0, 0), (.024, 0, .002)], .0055, CR, 7, scale=[.8, 1.1]).r('Z', a * 90 + 20 + x * 300).t(hx + x, ty, H + .054))
        P.add(sphere(.0095, CR, 10, 6, (hx + x, ty, H + .055)))
    # carcass
    for x in (-W / 2 + .009, -.24, W / 2 - .009): P.add(box(.018, D - .05, H - .13, C, .002, at=(x, .02, .10 + (H - .13) / 2), cuts=(0, 3, 4)))
    P.add(box(W - .02, D - .06, .018, C, .002, at=(0, .02, .11), cuts=(6, 2, 0)), box(W - .02, .008, H - .13, C, .001, at=(0, D / 2 - .01, .10 + (H - .13) / 2), cuts=(7, 0, 3)), box(W - .02, .018, .10, 'm_plastico_negro', .002, at=(0, -D / 2 + .075, .05), cuts=(7, 0, 0)), box(W - .02, .018, .05, C, .002, at=(0, -D / 2 + .045, H - .058), cuts=(6, 0, 0)))
    fy = -D / 2 + .026
    def handle(x, z, w, vert=False):
        h = tube(fillet([(-w / 2, 0, 0), (-w / 2, -.022, 0), (w / 2, -.022, 0), (w / 2, 0, 0)], .010, 3), .0045, CR, 8); 
        if vert: h.r('Y', 90)
        return h.t(x, fy - .010, z)
    # three-drawer stack left, second drawer pulled out and crooked
    dz = [.215, .425, .635]; dh = [.20, .20, .19]
    for i, (z, h, out, a) in enumerate(zip(dz, dh, (0, .13, .008), (0, 2.2, -1))):
        w = .545; k = [box(w, .019, h, C, .005, 2, cuts=(4, 0, 2), at=(0, 0, 0)), ]
        k.append(handle(0, .02, .11).t(0, -fy + .0, 0))
        if out > .05:
            for x in (-1, 1): k.append(box(.012, .40, h - .06, 'm_madera_clara', .002, at=(x * (w / 2 - .03), .205, -.02)))
            k.append(box(w - .06, .40, .008, 'm_madera_clara', 0, at=(0, .205, -h / 2 + .03), cuts=(3, 2, 0)))
            for j in range(5): k.append(tube([(-.15 + j * .06, .05, -.055), (-.14 + j * .055, .13, -.055), (-.15 + j * .065, .19, -.050)], .0035, 'm_metal_cromo', 6, 3, scale=None))
        for m in k: P.add(m.r('Z', a).r('Y', a * .5).t(-.52, fy - out, z + .0))
    P.add(box(.545, .019, .10, C, .004, at=(-.52, fy, .79)))
    P.add(quad(.02, .02, 'm_madera_pintada', (0, 0, -9))) if 0 else None
    # two doors under the sink, right one sagging open
    for sx, a in ((-1, 0), (1, 24)):
        g = panel_door(.485, .69, .02, C, .06); g.append(handle(-sx * .205, .20, .10, True).t(0, -fy + .0, 0)); cx = .27 + sx * .245
        for m in g:
            m.t(cx, fy, .47)
            if a: m.r('Z', a, (cx + sx * .24, fy, 0)).r('Y', 1.2, (cx + sx * .24, 0, .8))
            P.add(m)
    # grimy pipe + cleaning bottle visible inside, crockery pile
    P.add(tube(fillet([(hx, hy, H - .18), (hx, hy, .50), (hx + .10, hy + .02, .45), (hx + .10, .22, .50), (hx + .1, .29, .50)], .04, 4), .022, 'm_plastico_claro', 10))
    def plate(r, x, y, z, a=0, b=0): return lathe([(0, .001), (r * .55, 0), (r * .60, .002), (r, .017), (r * .985, .019), (r * .60, .0055), (0, .0045)], 26, T).r('X', a).r('Y', b).t(x, y, z)
    for i, (r, a, b) in enumerate(((.115, 0, 0), (.115, 2, 1), (.112, -1, 3), (.095, 4, -2), (.095, 3, -5))): P.add(plate(r, -.06 + .004 * i, .06 - .003 * i, H + .001 + i * .0085, a, b))
    P.add(plate(.112, hx - .08, hy + .02, H - .13, 28, 14), plate(.09, hx + .10, hy - .03, H - .150, -18, 9))
    P.add(lathe([(0, 0), (.026, 0), (.030, .004), (.040, .045), (.042, .080), (.040, .080), (.037, .045), (.026, .008), (0, .007)], 20, T).r('X', 0).t(-.24, -.05, H), tube([(-.24 - .038, -.05, H + .066), (-.24 - .066, -.05, H + .060), (-.24 - .066, -.05, H + .028), (-.24 - .035, -.05, H + .020)], .0045, T, 7, 4))
    P.add(lathe([(0, 0), (.09, 0), (.098, .006), (.10, .02), (.10, .10), (.104, .103), (.097, .104), (.096, .02), (.088, .008), (0, .007)], 28, 'm_metal_oxidado').t(-.56, .08, H), tube([(-.46, .08, H + .08), (-.42, .075, H + .088), (-.30, .06, H + .095)], .009, 'm_plastico_negro', 8, 4, scale=None))
    return P


@prop('cocina_gas')
def cocina_gas():
    P = Prop('cocina_gas', 'Cocina de gas esmaltada con horno, cazo; tapa trasera levantada', ao=.18); W, D, H = .55, .58, .86; E, IR, BK = 'm_ceramica', 'm_metal_oxidado', 'm_plastico_negro'
    P.add(box(W, D, H - .16, E, .012, 3, cuts=(3, 4, 5), at=(0, 0, .09 + (H - .16) / 2)), box(W - .04, D - .06, .09, BK, .003, at=(0, .01, .05)))
    P.add(box(W + .012, D + .012, .035, E, .010, 3, cuts=(4, 4, 0), at=(0, 0, H - .035)))
    fy = -D / 2
    P.add(box(W + .004, .03, .105, E, .008, 2, cuts=(5, 0, 0), at=(0, fy - .008, H - .108)))
    for i in range(5):
        x = -.21 + i * .105; k = lathe([(.026, 0), (.026, .002), (.022, .004), (0, .004)], 20, 'm_metal_cromo').r('X', 90).t(x, fy - .023, H - .108); P.add(k)
        if i != 3: g = gear(.019, .020, 12, .07, BK); g.add(box(.006, .008, .036, BK, .0015, at=(0, -.021, 0))); P.add(g.r('Y', (0, 0, 40, 0, -20)[i]).t(x, fy - .026, H - .108))
        else: P.add(cyl(.004, .014, 'm_laton', 8, axis='Y', at=(x, fy - .032, H - .108)))
    # oven door, slightly dropped open
    d = [rloft([(W - .03, .47, .012, .012), (W - .03, .47, .012, -.012), (W - .042, .458, .010, -.019), (W - .16, .25, .02, -.019, 0, .01), (W - .165, .245, .02, -.012, 0, .01)], E, 4, True, False, angle=35), rloft([(W - .15, .26, .022, -.0165, 0, .01), (W - .15, .26, .022, -.0225, 0, .01), (W - .172, .238, .018, -.0225, 0, .01), (W - .172, .238, .018, -.018, 0, .01)], 'm_metal_cromo', 4, front=True, angle=35), quad(W - .165, .245, 'm_cristal', (0, -.0135, .01)), quad(W - .16, .25, 'm_plastico_negro', (0, -.0115, .01))]
    d.append(tube([(-.20, -.055, .19), (.20, -.055, .19)], .0085, 'm_metal_cromo', 10)); [d.append(tube([(x, -.018, .19), (x, -.055, .19)], .006, 'm_metal_cromo', 8)) for x in (-.18, .18)]
    for m in d: P.add(m.t(0, 0, .235).r('X', 5).t(0, fy - .014, .235))
    P.add(box(W - .03, .02, .09, E, .006, 2, at=(0, fy - .006, .165))) if 0 else None
    # hob
    zt = H - .016
    P.add(rloft([(W - .03, D - .05, .02, .004), (W - .034, D - .054, .02, -.003), (W - .05, D - .07, .02, -.003), (W - .06, D - .08, .02, .002)], 'm_metal_cromo', 4, False, True, front=True).r('X', -90).t(0, -.005, zt))
    for x in (-.125, .125):
        for y in (-.13, .12):
            r = .044 if (x < 0) == (y < 0) else .033; P.add(lathe([(r + .014, 0), (r + .010, .004), (r, .005), (r, .013), (r * .9, .015), (r * .86, .019), (r * .5, .021), (0, .021)], 22, IR).t(x, y, zt - .0025))
            for i in range(16): P.add(box(.003, .003, .005, BK, 0, at=(r, 0, .010)).r('Z', i * 22.5).t(x, y, zt)) if i % 2 else None
    for x in (-.125, .125):  # cast grates
        g = []; w, h, z = .225, .47, zt + .034
        g.append(tube(fillet([(-w / 2, -h / 2, z), (w / 2, -h / 2, z), (w / 2, h / 2, z), (-w / 2, h / 2, z)], .02, 3, True), .0042, IR, 6, closed=True)); g.append(tube([(-w / 2, 0, z), (w / 2, 0, z)], .0042, IR, 6))
        for y in (-.125, .125):
            for a in range(4): g.append(tube([(.024, 0, z + .003), (.085, 0, z + .003), (.112 if a % 2 == 0 else .118, 0, z)], .0038, IR, 6).r('Z', a * 90).t(0, y, 0))
        for sx in (-1, 1):
            for sy in (-1, 0, 1): g.append(tube([(sx * w / 2, sy * h / 2 * .97, z), (sx * w / 2 * .98, sy * h / 2 * .97, zt)], .004, IR, 6))
        for m in g: P.add(m.r('Z', 1.8 if x > 0 else -.6).t(x, -.005, 0))
    # raised lid
    P.add(box(W + .004, .016, .50, E, .007, 2, cuts=(3, 0, 3), at=(0, 0, .25)).r('X', -6).t(0, D / 2 - .004, H - .012)); [P.add(cyl(.009, .06, 'm_metal_cromo', 10, axis='X', at=(x, D / 2 - .012, H - .014))) for x in (-.18, .18)]
    # pot with lid askew
    R = .085; P.add(lathe([(0, 0), (R * .96, 0), (R, .006), (R, .105), (R + .005, .109), (R - .003, .110), (R - .005, .01), (0, .008)], 28, 'm_metal_pintado').t(-.125, -.13, zt + .043)); 
    for s_ in (-1, 1): P.add(tube(fillet([(s_ * R, -.028, .085), (s_ * (R + .028), -.028, .088), (s_ * (R + .028), .028, .088), (s_ * R, .028, .085)], .012, 3), .0045, BK, 7).t(-.125, -.13, zt + .043))
    P.add(lathe([(R + .004, 0), (R + .005, .003), (R * .7, .014), (.016, .020), (.007, .022), (.007, .030), (.014, .034), (.013, .041), (0, .043)], 28, 'm_metal_pintado').r('X', 8).r('Z', 30).t(-.110, -.12, zt + .150))
    for x in (-1, 1):
        for y in (-1, 1): P.add(cyl(.018, .02, BK, 10, .003, at=(x * .22, y * .23, .01)))
    return P


@prop('nevera')
def nevera():
    P = Prop('nevera', 'Nevera anos 70; hijo puerta (bisagra derecha), entreabierta; interior con baldas', ao=.22); W, D, H = .58, .56, 1.42; E = 'm_metal_pintado'; E = 'm_ceramica'; z0 = .05; zc = z0 + (H - z0) / 2; h = H - z0; t = .045
    b = rloft([(W - .03, h - .03, .05, D / 2), (W, h, .055, D / 2 - .015), (W, h, .055, .0), (W, h, .055, -D / 2 + .075), (W - .008, h - .008, .052, -D / 2 + .070), (W - .05, h - .05, .04, -D / 2 + .070), (W - 2 * t, h - 2 * t, .03, -D / 2 + .078), (W - 2 * t - .02, h - 2 * t - .02, .03, D / 2 - t)], E, 6, True, True, angle=35); P.add(b.t(0, 0, zc))
    P.add(rloft([(W - .035, h - .035, .045, -D / 2 + .078), (W - .036, h - .036, .045, -D / 2 + .062), (W - .058, h - .058, .038, -D / 2 + .062), (W - .06, h - .06, .038, -D / 2 + .078)], 'm_goma', 4, front=True).t(0, 0, zc))
    iw, y0, y1 = W - 2 * t - .015, -D / 2 + .09, D / 2 - t
    # icebox and wire shelves
    P.add(rloft([(iw, .19, .01, y1 - .01), (iw, .19, .01, y0 + .035), (iw - .012, .178, .008, y0 + .035), (iw - .014, .176, .008, y1 - .02)], 'm_metal_cromo', 2, False, True, front=True, angle=30).t(0, 0, H - t - .115), box(iw - .02, .008, .165, 'm_plastico_claro', .006, 2, at=(0, y0 + .025, H - t - .125)).r('X', 9, (0, 0, H - t - .2)))
    for z, a in ((.92, 0), (.68, 0), (.44, 3)):
        g = [tube(fillet([(-iw / 2, y0, z), (iw / 2, y0, z), (iw / 2, y1, z), (-iw / 2, y1, z)], .015, 2, True), .003, 'm_metal_cromo', 5, closed=True)] + [tube([(-iw / 2 + iw * (i + 1) / 14, y0, z), (-iw / 2 + iw * (i + 1) / 14, y1, z)], .0016, 'm_metal_cromo', 4) for i in range(13)]
        for m in g: P.add(m.r('Y', a, (0, 0, z)))
    P.add(rloft([(iw - .01, .17, .012, y1 - .01), (iw - .01, .17, .012, y0 + .01), (iw - .03, .15, .008, y0 + .01), (iw - .03, .15, .008, y0 + .035)], 'm_plastico_claro', 2, False, True, front=True).t(0, 0, z0 + t + .10)); 
    P.add(lathe([(0, 0), (.033, 0), (.035, .004), (.035, .075), (.029, .088), (.029, .096), (0, .096)], 20, 'm_cristal').t(-.12, .02, .683), lathe([(.031, .088), (.031, .101), (.029, .103), (0, .103)], 20, 'm_metal_oxidado').t(-.12, .02, .683), lathe([(0, 0), (.036, 0), (.037, .003), (.036, .006), (.036, .104), (.037, .107), (0, .108)], 20, 'm_metal_oxidado').t(.08, .06, .923))
    # door
    hx, hy = W / 2 - .004, -D / 2 + .058; P.node('puerta', (hx, hy, z0), (0, 0, 32)); o = []
    o.append(rloft([(W - .05, h - .05, .045, .060), (W - .006, h - .006, .054, .060), (W, h, .055, .054), (W, h, .055, .012), (W - .012, h - .012, .05, .003), (W - .05, h - .05, .04, 0)], E, 6, False, True, angle=35).t(0, 0, zc)); o[-1].bm.normal_update()
    o.append(rloft([(W - .05, h - .05, .045, .060), (W - .07, h - .07, .04, .046), (W - .09, h - .09, .035, .044)], 'm_plastico_claro', 5, False, True, angle=30).t(0, 0, zc)); q = o[-1]; q.bm.normal_update()
    if sum(f.normal.y * f.calc_area() for f in q.bm.faces) < 0: q.flip()
    for z in (.30, .62, .94): o += [box(W - .11, .055, .006, 'm_plastico_claro', .002, at=(0, .075, z)), tube(fillet([(-W / 2 + .055, .05, z + .05), (-W / 2 + .055, .10, z + .05), (W / 2 - .055, .10, z + .05), (W / 2 - .055, .05, z + .05)], .01, 2), .003, 'm_metal_cromo', 5)]
    # chrome lever handle, trim, magnets and note
    o += [box(.026, .010, .23, 'm_metal_cromo', .004, 2, at=(-W / 2 + .05, -.004, .92)), tube(fillet([(-W / 2 + .05, -.004, 1.01), (-W / 2 + .05, -.040, 1.00), (-W / 2 + .054, -.040, .85), (-W / 2 + .05, -.006, .835)], .016, 3), .0075, 'm_metal_cromo', 9), box(.16, .003, .022, 'm_metal_cromo', .001, at=(.10, -.002, 1.27))]
    n = sheet(lambda u, v: ((u - .5) * .10, -.0012 - .010 * (1 - v) ** 2 * u, (v - .5) * .14), 5, 6, .0005, 'm_papel').r('Y', 5).t(.05, 0, 1.08); o += [n, cyl(.011, .006, 'm_tela_roja', 14, .002, 'Y', (.05, -.004, 1.14)), quad(.09, .12, 'm_foto').r('Y', -6).t(-.07, -.0012, 1.10), cyl(.010, .006, 'm_pintura_coche_azul', 14, .002, 'Y', (-.07, -.004, 1.15))]
    for m in o: P.add(m.t(0, hy - .060, 0), node='puerta')
    for z in (z0 + .03, H - .03): P.add(box(.05, .05, .010, 'm_metal_cromo', .003, at=(hx - .02, hy - .01, z + (.035 if z > 1 else -.035))))
    for x in (-1, 1):
        for y in (-1, 1): P.add(cyl(.02, .06, 'm_plastico_negro', 10, .003, at=(x * .22, y * .2, .03)))
    # compressor grille at the back
    for i in range(12): P.add(tube([(-.22, D / 2 + .018, .35 + i * .07), (.22, D / 2 + .018, .35 + i * .07)], .0035, 'm_plastico_negro', 5))
    for x in (-.18, 0, .18): P.add(tube([(x, D / 2 + .022, .32), (x, D / 2 + .022, 1.16)], .002, 'm_plastico_negro', 4))
    return P


@prop('caja_carton')
def caja_carton():
    P = Prop('caja_carton', 'Caja de carton abierta, solapas y cinta', ao=.14); W, D, H = .46, .36, .30; C = 'm_carton'; t = .004
    def wall(w, h, sag=0): return box(w, t, h, C, .0012, cuts=(5, 0, 4), at=(0, 0, h / 2)).warp(lambda p: V((p.x, p.y - .012 * math.cos(p.x / w * pi) * math.sin(p.z / h * pi) * (1 + sag), p.z)))
    P.add(wall(W, H, .6).t(0, -D / 2, 0), wall(W, H, -.4).r('Z', 180).t(0, D / 2, 0), wall(D, H).r('Z', 90).t(W / 2, 0, 0), wall(D, H, .8).r('Z', -90).t(-W / 2, 0, 0), box(W, D, t, C, 0, at=(0, 0, .004), cuts=(4, 3, 0)))
    for (w, d, a, z, x, y) in ((W - .008, D / 2, 118, 0, 0, -D / 2), (W - .008, D / 2, 72, 180, 0, D / 2), (D - .008, D / 2, 137, 90, W / 2, 0), (D - .008, D / 2, 48, -90, -W / 2, 0)):
        f = box(w, t, d, C, .0012, cuts=(5, 0, 3), at=(0, 0, d / 2)).warp(lambda p: V((p.x * (1 - .05 * p.z / d), p.y + .014 * (p.z / d) ** 2 * math.sin(p.x * 9 + a), p.z))); P.add(f.r('X', a).r('Z', z).t(x, y, H - .001))
    P.add(box(.05, .0012, .13, 'm_plastico_claro', 0, cuts=(0, 0, 3), at=(0, -D / 2 - .0028, H - .06)).warp(lambda p: V((p.x, p.y - .004 - .006 * math.sin(p.z * 14), p.z)))); P.add(quad(.11, .07, 'm_etiqueta', (.13, -D / 2 - .0085, .12)))
    P.add(quad(.05, .05, 'm_papel', (0, 0, -5))) if 0 else None
    # contents
    P.add(book(.17, .24, .03, 'm_cuero', 4).r('Z', 25).t(-.08, .02, .008), book(.15, .22, .025, 'm_tela_verde', 6).r('Z', 60).r('X', 8).t(-.06, .0, .045)); q = box(.24, .20, .10, 'm_tela_gris', .04, 3, cuts=(6, 6, 1)); q.noise(.035, 8, 3); q.angle = 80; P.add(q.t(.08, -.02, .07))
    return P


@prop('caja_herramientas')
def caja_herr():
    P = Prop('caja_herramientas', 'Caja metalica de herramientas; hijo tapa (bisagra trasera)', ao=.08); W, D, H = .46, .21, .15; A, IR = 'm_pintura_coche_azul', 'm_metal_oxidado'
    P.add(rloft([(W - .006, D - .006, .008, 0), (W, D, .010, .003), (W, D, .010, H - .02), (W + .006, D + .006, .012, H - .017), (W + .006, D + .006, .012, H - .006), (W, D, .010, H - .003), (W - .004, D - .004, .009, H - .003), (W - .005, D - .005, .009, .004)], A, 3, True, True, angle=35).r('X', 90).noise(.0012, 12, 2))
    P.node('tapa', (0, D / 2, H - .002), (-0, 0, 0)); prof = [(-D / 2 - .004, 0), (-D / 2 - .004, .018), (-D / 2 + .022, .062), (-.03, .070), (.03, .070), (D / 2 - .022, .062), (D / 2 + .004, .018), (D / 2 + .004, 0)]
    l = extrude(prof, W + .008, A, .004, 2, 'YZ'); l.cuts(5, 0, 0); l.warp(lambda p: V((p.x, p.y, p.z - (.007 * math.exp(-((p.x - .10) / .05) ** 2 - ((p.y + .03) / .05) ** 2) if p.z > .05 else 0)))); T = [l]
    T += [box(.03, .012, .028, IR, .002, at=(x, 0, .072)) for x in (-.075, .075)]; T.append(tube(fillet([(-.075, 0, .075), (-.07, -.01, .108), (.07, -.01, .108), (.075, 0, .075)], .014, 4), .006, IR, 9)); T.append(tube([(-.045, -.0105, .108), (.045, -.0105, .108)], .0095, 'm_plastico_negro', 10))
    for m in T: P.add(m.t(0, 0, H - .002), node='tapa')
    for x in (-.14, .14): P.add(box(.034, .006, .045, IR, .0015, at=(x, -D / 2 - .008, H - .012)), box(.022, .006, .030, IR, .0015, at=(x, -D / 2 - .013, H - .006)), cyl(.004, .03, IR, 8, .0005, 'X', (x, -D / 2 - .010, H - .036)))
    for x in (-.15, .15): P.add(cyl(.005, .05, IR, 8, .001, 'X', (x, D / 2 + .005, H - .002)))
    P.add(quad(.08, .03, 'm_etiqueta', (0, -D / 2 - .0022, .065))); P.add(box(W - .03, .004, .008, A, .0015, at=(0, -D / 2 - .001, .03)), box(W - .03, .004, .008, A, .0015, at=(0, -D / 2 - .001, .105)))
    return P


@prop('martillo')
def martillo():
    P = Prop('martillo', 'Martillo de una; agarre en origen, eje +Y Godot, cara de golpe hacia +Z', ao=.02, ground=False); I = 'm_metal_oxidado'
    L = []; zs = [(-.095, .0125, .0165), (-.090, .0140, .0185), (-.06, .0125, .0165), (0, .0115, .0150), (.05, .0120, .0160), (.12, .0095, .0125), (.18, .0085, .0115), (.215, .0090, .0130), (.236, .0090, .0130)]
    for z, a, b in zs: L.append([V((a * math.cos(t) * (1 - .10 * abs(math.sin(2 * t))), b * math.sin(t) * (1 - .10 * abs(math.sin(2 * t))), z)) for t in [2 * pi * i / 14 for i in range(14)]])
    h = loft(L, 'm_madera_clara', angle=60); h.noise(.0006, 60, 2); P.add(h); P.add(extrude([(-.002, -.009), (.002, -.009), (.002, .009), (-.002, .009)], .003, I, 0, plane='XY').t(0, 0, .2365))
    z = .218; P.add(loft([[V((w / 2 * sx * k1, y, z + c + hh / 2 * sz * k2)) for sx, sz, k1, k2 in ((1, -1, 1, .55), (1, 1, 1, .55), (1, 1, .55, 1), (-1, 1, .55, 1), (-1, 1, 1, .55), (-1, -1, 1, .55), (-1, -1, .55, 1), (1, -1, .55, 1))] for y, w, hh, c in ((-.062, .024, .024, 0), (-.0605, .027, .027, 0), (-.050, .027, .027, 0), (-.046, .020, .020, 0), (-.030, .019, .019, 0), (-.018, .028, .032, 0), (.018, .028, .032, 0))], I, angle=35))
    for s_ in (-1, 1):  # claws
        P.add(loft([[V((s_ * (g + w * .5) + a * w / 2, y, zz + b * t / 2)) for a, b in ((1, -1), (1, 1), (-1, 1), (-1, -1))] for y, g, w, zz, t in ((.012, -.0005, .0135, z, .026), (.030, .0008, .0125, z + .002, .020), (.050, .0022, .0115, z - .002, .012), (.068, .0035, .0100, z - .012, .007), (.082, .0045, .0080, z - .026, .003))], I, angle=50).bevel(.0012, 1, 40))
    return P


@prop('linterna')
def linterna():
    P = Prop('linterna', 'Linterna metalica; agarre en origen, luz hacia +Y Godot; hijo lente (m_emisivo_calido bombilla)', ao=.02, ground=False); C, B = 'm_metal_pintado', 'm_plastico_negro'
    P.add(lathe([(0, -.088), (.012, -.088), (.0165, -.086), (.0175, -.082), (.0175, -.066), (.0163, -.064), (.0160, -.050), (.0168, -.049), (.0168, .036), (.0160, .037), (.0160, .044), (.0182, .048), (.0200, .056), (.0268, .074), (.0290, .078), (.0290, .098), (.0278, .100), (.0262, .100), (.0255, .097)], 32, C, angle=30))
    for i in range(20): P.add(box(.0014, .0022, .080, C, .0004, at=(.0168, 0, -.0065)).r('Z', i * 18)) if i not in (14, 15, 16) else None
    for i in range(24): P.add(box(.0016, .003, .012, C, 0, at=(.0290, 0, .088)).r('Z', i * 15))
    for i in range(16): P.add(box(.0014, .003, .012, C, 0, at=(.0175, 0, -.074)).r('Z', i * 22.5))
    P.add(lathe([(.0255, .0975), (.022, .088), (.014, .078), (.006, .073), (.0045, .0725)], 28, 'm_metal_cromo', angle=80).flip().flip()); P.add(sphere(.0036, 'm_emisivo_calido', 10, 6, (0, 0, .078)), cyl(.0045, .006, 'm_laton', 10, at=(0, 0, .072)))
    P.add(lathe([(.0258, .0968), (.0258, .0980), (0, .0980)], 28, 'm_cristal'))
    P.add(box(.012, .006, .030, B, .0025, 2, at=(0, -.0172, .012)), box(.007, .004, .011, 'm_tela_roja', .0015, 2, at=(0, -.0208, .017)))
    P.add(tube([(.003 * math.cos(a) , 0, -.0885 - .005 + .005 * math.sin(a)) for a in [2 * pi * i / 12 for i in range(12)]], .0010, 'm_metal_cromo', 5, closed=True), tube([(0, .001, -.097), (.006, .004, -.13), (.022, .004, -.165), (.026, -.002, -.20), (.006, -.004, -.205), (-.006, -.002, -.17), (-.001, .0, -.13), (0, -.001, -.098)], .0012, 'm_tela_gris', 5, 4))
    P.add(sheet(lambda u, v: (.0171 * math.cos(u * 6.9), .0171 * math.sin(u * 6.9), -.052 + .018 * v + .004 * u), 26, 1, .0008, 'm_goma')); return P


@prop('bufanda')
def bufanda():
    P = Prop('bufanda', 'Bufanda de punto doblada (Elisabeth), con flecos', ao=.06); F = 'm_tela_roja'; W = .19
    # serpentine fold path in YZ, swept as a thick knitted band
    pts = [(-.13, .012), (.0, .012), (.105, .012), (.128, .024), (.105, .037), (.0, .034), (-.10, .037), (-.122, .049), (-.10, .061), (0, .056), (.09, .060), (.108, .071), (.09, .080), (.0, .075), (-.08, .078), (-.15, .066), (-.178, .030), (-.20, .009), (-.24, .007)]
    c = catmull([(0, y, z) for y, z in pts], 5); prof = rrect(W, .019, .0085, 2); n = len(c)
    b = sweep(prof, c, F, up=(0, .01, 1) if 0 else None, angle=80); b.cuts(7, 0, 0)
    b.warp(lambda p: V((p.x + .010 * math.sin(p.z * 60 + p.y * 7) + .006 * noise.noise(p * 14), p.y, p.z + .010 * noise.noise(V((p.x * 9, p.y * 7, 4))) * min(1, p.z / .03) + .0016 * math.cos(p.x * 2 * pi / .0135)))); P.add(b)
    rnd = random.Random(2)
    for y, s_ in ((-.24, -1), (-.13, -1)):
        for i in range(15):
            x = -W / 2 + .010 + i * (W - .02) / 14 + (.004 if y < -.2 else 0); P.add(tube([(x, y + .004, .008), (x + rnd.uniform(-.004, .004), y - .018, .006), (x + rnd.uniform(-.008, .008), y - .045 - rnd.random() * .012, .003)], .0028, F, 5, 2, scale=None))
    lo = min(m.bounds()[0][2] for m in P.nodes[None]); [m.t(0, .06, -lo) for m in P.nodes[None]]; return P


@prop('anillo')
def anillo():
    P = Prop('anillo', 'Alianza de boda, 20 mm, apoyada; m_laton', ao=.004); r = .0092
    m = lathe([(r, -.0019), (r + .0004, -.0021), (r + .0011, -.0018), (r + .0014, 0), (r + .0011, .0018), (r + .0004, .0021), (r, .0019), (r - .0001, 0), (r, -.0019)], 64, 'm_laton', angle=80); m.noise(.00005, 900, 1); P.add(m.t(0, 0, .0021)); return P


@prop('petaca')
def petaca():
    P = Prop('petaca', 'Petaca curvada con forro de cuero', ao=.02); W, H, D = .092, .115, .022; CR = 'm_metal_cromo'
    def bend(p): return V((p.x, p.y - 1.9 * (p.x * p.x), p.z))
    b = rloft([(W - .012, H - .010, .014, -D / 2), (W - .003, H - .002, .017, -D / 2 + .003), (W, H, .018, 0), (W - .003, H - .002, .017, D / 2 - .003), (W - .012, H - .010, .014, D / 2)], CR, 5, True, True, angle=45); b.cuts(7, 0, 0); P.add(b.warp(bend).t(0, .004, H / 2))
    s = rloft([(W + .0012, .062, .003, -D / 2 - .0008), (W + .0024, .0635, .003, -D / 2 + .004), (W + .003, .064, .003, 0), (W + .0024, .0635, .003, D / 2 - .004), (W + .0012, .062, .003, D / 2 + .0008)], 'm_cuero', 3, True, True, angle=45); s.cuts(7, 0, 0); P.add(s.warp(bend).t(0, .004, .046))
    for z in (.0185, .0735): P.add(tube([bend(V((x, -D / 2 - .0012, 0))) + V((0, .004, z)) for x in np.linspace(-.040, .040, 11)], .0006, 'm_papel', 4))
    P.add(lathe([(0, 0), (.0095, 0), (.0095, .006), (.0102, .007), (.0102, .018), (.0090, .020), (0, .0202)], 22, CR).t(-.012, .003, H - .001)); [P.add(box(.0008, .0012, .010, CR, 0, at=(.0103, 0, .0125)).r('Z', i * 18).t(-.012, .003, H - .001)) for i in range(20)]
    P.add(tube(fillet([(-.0015, .003, H + .012), (.010, .003, H + .013), (.016, .003, H + .003), (.016, .003, H - .006)], .005, 3), .0014, CR, 6), box(.007, .008, .006, CR, .001, at=(.016, .003, H - .003))); return P


def paper(w, h, folds, mat_front, mat_back, name, notes, uvrect=True, curl=.004, seed=1, grip=.0):
    P = Prop(name, notes, ao=.02, ground=False); nx, ny = 12, 24
    vs = sorted(set([i / ny for i in range(ny + 1)] + [f + d for f, _ in folds for d in (-.004, .004)]))
    def g(u, v):
        x = (u - .5) * w; z = 0; y = 0; a = 0; prev = 0
        for f, ang in list(folds) + [(9, 0)]:
            seg = min(v, f) - prev
            if seg <= 0: break
            y += -seg * h * math.sin(math.radians(a)); z += seg * h * math.cos(math.radians(a)); a += ang; prev = f
        y += -curl * (2 * u - 1) ** 2 + .0022 * noise.noise(V((u * 4 + seed, v * 6, seed)))
        k = max(0, u + v - 1.8); y -= .09 * k * k; return V((x, y, z - grip * h))
    for off, m_, fl in ((.00006, mat_front, 0), (-.00006, mat_back, 1)):
        bm = bmesh.new(); G = [[bm.verts.new(g(i / nx, v)) for i in range(nx + 1)] for v in vs]; m = M(bm, None, 30)
        for j in range(len(vs) - 1):
            for i in range(nx):
                q = bm.faces.new((G[j][i], G[j][i + 1], G[j + 1][i + 1], G[j + 1][i])); q[m.keep] = 1
                for l, (a, b) in zip(q.loops, ((i / nx, vs[j]), ((i + 1) / nx, vs[j]), ((i + 1) / nx, vs[j + 1]), (i / nx, vs[j + 1]))): l[m.uv].uv = (a, b)
        m.mat(m_); bm.normal_update(); [setattr(v, 'co', v.co + v.normal * off) for v in bm.verts]
        if fl: m.flip()
        P.add(m)
    return P


@prop('carta')
def carta(): return paper(.148, .21, ((.34, 38), (.67, -62)), 'm_foto', 'm_papel', 'carta', 'Carta A5 plegada en tres; frente m_foto UV 0-1 (textura de manuscrito); agarre abajo-centro', seed=3, grip=.12)


@prop('dibujo')
def dibujo(): return paper(.297, .21, ((.5, 14),), 'm_foto', 'm_papel', 'dibujo', 'Dibujo infantil A4 apaisado; m_foto UV 0-1; agarre abajo-centro', seed=5, curl=.010, grip=.1)
