"""House furniture: seating, tables, storage."""
from lib import *


def soft(m, amp=.006, scale=5, seed=0):
    return m.noise_n(amp, scale, seed)


def seat_cushion(w, d, h, mat, seed, sag, tris=1000, press=7):
    """Seat pad with pressure wrinkles, then sat-in sag and slumped front lip."""
    c = pillow(w, d, h, mat, n=20, pressure=press, seed=seed, shrink=-.06, round_=.10, flat=.62, frames=24)
    rnd = random.Random(seed); ox, oy = rnd.uniform(-.1, .1) * w, rnd.uniform(-.05, .1) * d
    def f(p):
        k = math.exp(-(((p.x - ox) / (w * .33)) ** 2 + ((p.y - oy) / (d * .36)) ** 2))
        p.z -= sag * k * (1 if p.z > 0 else .35); p.x += .012 * math.sin(p.y * 9 + seed) * (p.z / h); return p
    c.warp(f); c.noise_n(.004, 9, seed)
    n = len(c.bm.faces) * 2; c.decimate(min(1, tris / n)); c.angle = 75
    return c


def throw(cols, w, d, at, mat, seed=0, n=34, frames=45, rot=0, tris=1400, th=.004):
    """Blanket dropped on colliders."""
    m = sheet(lambda u, v: (w * (u - .5), d * (v - .5), .012 * noise.noise(V((u * 6, v * 6, seed)))), n, int(n * d / w), 0, mat)
    m.r('Z', rot).t(*at)
    m = cloth(m, cols, frames=frames, bend=.4, tension=12, mass=.35, thick=.008, self_col=True, air=1.5, fric=40)
    q = len(m.bm.faces) * 2; m.decimate(min(1, tris / q)); m.solidify(th, 0); m.angle = 75
    return m


def turned_leg(h, r, mat, segs=10, foot=.6):
    return lathe([(0, 0), (r * foot * .9, 0), (r * foot, .006), (r * (foot + .08), h * .35), (r * .95, h * .8), (r, h * .86), (r, h - .004), (r * .95, h), (0, h)], segs, mat)


@prop('sofa_viejo')
def sofa():
    P = Prop('sofa_viejo', 'Sofa 3 plazas hundido, manta y desgarro con espuma')
    F = 'm_tela_verde'; W, D = 2.02, .90
    # upholstered chassis
    b = box(W - .30, D - .16, .20, F, .03, 2, cuts=(10, 2, 1), at=(0, .02, .21)); b.warp(lambda p: V((p.x, p.y, p.z - .02 * math.exp(-(p.x / .6) ** 2) * (p.z < .2))))
    P.add(soft(b, .006, 4, 1))
    # loose dust cover hanging under the frame
    P.add(box(W - .34, .016, .07, F, .004, cuts=(14, 0, 1), at=(0, -.375, .115)).noise(.018, 5, 3))
    # back frame, slightly raked
    k = box(W - .24, .17, .62, F, .055, 3, cuts=(12, 0, 4), at=(0, 0, .31)); k.warp(lambda p: V((p.x, p.y - .018 * math.sin(p.x * 5) * (p.z > .5), p.z - .014 * math.cos(p.x * 4.6) * (p.z > .4))))
    P.add(soft(k, .007, 4, 2).r('X', -9).t(0, .32, .18))
    # arms: padded scroll profile
    prof = [(-.085, .10), (-.085, .44), (-.105, .50), (-.112, .555), (-.085, .605), (-.03, .628), (.04, .625), (.095, .60), (.118, .55), (.105, .50), (.085, .45), (.085, .10)]
    for sx in (-1, 1):
        a = extrude(prof, D - .06, F, .016, 2, 'XZ'); a.cuts(0, 9, 5)
        a.warp(lambda p: V((p.x * (1 + .05 * math.sin(p.y * 7 + sx)), p.y, p.z - (.026 * math.exp(-((p.y + .12) / .2) ** 2) if p.z > .5 else 0))))
        a.angle = 60; soft(a, .006, 6, 5 + sx); a.t(sx * (W / 2 - .115), 0, 0)
        # front facing panel with piping
        fp = [(x * .86, .115 + (z - .10) * .955) for x, z in prof]
        a.add(extrude(fp, .016, F, .005, 1, 'XZ').t(sx * (W / 2 - .115), -(D - .06) / 2 - .004, 0))
        ring = fillet([V((x + sx * (W / 2 - .115), -(D - .06) / 2 - .010, z)) for x, z in fp], .02, 2, True)
        P.add(a, tube(ring, .0055, F, 5, 0, True))
    # cushions
    cw = (W - .46) / 3
    for i in range(3):
        c = seat_cushion(cw + .012, .66, .17, F, 10 + i, (.035, .075, .05)[i])
        P.add(c.r('Z', (1.5, -2, 1)[i]).r('Y', (1.2, -1, 2.2)[i]).t((i - 1) * cw, -.07 + (.0, -.03, .012)[i], .385))
        b = seat_cushion(cw + .02, .47, .17, F, 20 + i, .02, 850, 9)
        b.r('X', 90).r('Y', (3, -2.5, -5)[i]).r('X', -14).t((i - 1) * cw + (0, .01, -.01)[i], .185, (.655, .64, .645)[i])
        P.add(b)
    # torn corner with foam on the right seat edge
    P.add(box(.16, .05, .035, 'm_plastico_claro', .012, 2, cuts=(5, 2, 1)).noise(.02, 18, 9).r('Z', 6).t(.60, -.385, .40))
    for x in (-1, 1):
        for y in (-1, 1): P.add(turned_leg(.115, .03, 'm_madera_oscura').r('Y', x * 5).t(x * (W / 2 - .14), y * (D / 2 - .1), 0))
    # throw over right arm & seat
    col = [box(.26, D, .60, b=.06, seg=3, at=(W / 2 - .115, 0, .33)), box(W - .46, .66, .2, b=.05, seg=2, at=(0, -.07, .375)), box(W - .3, .2, .7, b=.05, seg=2, at=(0, .30, .5)).r('X', 0)]
    P.add(throw(col, .85, 1.15, (.72, -.12, .78), 'm_tela_roja', 3, rot=9))
    return P


@prop('sillon')
def sillon():
    P = Prop('sillon', 'Butaca de escay con orejas, asiento hundido, parches de cinta')
    F = 'm_cuero'; W, D = .86, .88
    P.add(soft(box(W - .24, D - .18, .22, F, .03, 2, cuts=(5, 4, 1), at=(0, .0, .22)), .005, 5, 1))
    # back: tall tapered pad with rolled head
    def back(u, v):
        a = 2 * pi * u
        z = .30 + v * .74; w = (.30 + .035 * math.sin(v * pi)) * (1 - .25 * max(0, v - .8) ** 2 * 25 * .3); t = .085 + .02 * math.sin(v * 2.6) - .03 * max(0, v - .85) * 4
        c, s_ = math.cos(a), math.sin(a); c = math.copysign(abs(c) ** .45, c); s_ = math.copysign(abs(s_) ** .7, s_)
        return (w * c, .27 + .20 * v + .045 * v * v + t * s_, z)
    b = sheet(back, 28, 14, 0, F, wrapu=True)
    top = [v for v in b.bm.verts if v.co.z > 1.039]; b.bm.faces.new(sorted(top, key=lambda v: math.atan2(v.co.y - .515, v.co.x)))
    b.bm.verts.ensure_lookup_table(); b.recalc(); b.bevel(.022, 2, 60); b.angle = 80
    # vertical channel tufting on the front of the backrest
    b.warp(lambda p: V((p.x, p.y + (.016 * abs(math.cos(p.x * pi / .20)) ** .5 * -1 + .016 if p.y < .27 + .27 * (p.z - .3) and .36 < p.z < 1.0 else 0), p.z)))
    P.add(soft(b, .006, 6, 3))
    for sx in (-1, 1):
        # wings
        w = loft([[(sx * (.315 + .028 * math.cos(t)), y + .0 * math.sin(t), z) for t, y, z in
                   [(i * 2 * pi / 14, .27 - .13 * q + (.13 + .02) * -math.cos(i * 2 * pi / 14 * 0) * 0 + (.13 * r) * math.sin(i * 2 * pi / 14) + .20 * (z0 - .3), z0) for i in range(14)]]
                  for z0, q, r in ((.56, .0, .55), (.62, .25, .95), (.72, .3, 1.05), (.82, .15, .95), (.92, -.1, .7), (.98, -.35, .35))], F, angle=80)
        w.recalc(); P.add(soft(w, .004, 8, 7 + sx))
        # arms
        prof = [(-.07, .10), (-.072, .46), (-.085, .52), (-.075, .575), (-.03, .60), (.035, .60), (.08, .575), (.09, .52), (.075, .46), (.075, .10)]
        a = extrude(prof, D - .10, F, .014, 2, 'XZ'); a.cuts(0, 7, 4); a.angle = 60
        a.warp(lambda p: V((p.x * (1 + .04 * math.sin(p.y * 9)), p.y, p.z - (.05 * max(0, .1 - p.y) ** 1 * .6 + .014 * math.exp(-((p.y + .1) / .13) ** 2) if p.z > .5 else 0))))
        soft(a, .005, 7, 5 + sx).t(sx * (W / 2 - .085), -.02, 0); P.add(a)
        fp = [(x * .88, .115 + (z - .10) * .93) for x, z in prof]
        P.add(tube(fillet([V((x + sx * (W / 2 - .085), -(D - .1) / 2 - .021, z)) for x, z in fp], .015, 2, True), .005, F, 5, 0, True))
        for i in range(9):  # upholstery tacks
            P.add(sphere(.0065, 'm_laton', 7, 4, (sx * (W / 2 - .085), -(D - .1) / 2 - .022, .14 + i * .045)))
    P.add(seat_cushion(.52, .62, .17, F, 41, .06, 1300).r('Y', -1.5).t(0, -.10, .40))
    P.add(seat_cushion(.40, .26, .11, 'm_tela_gris', 43, .0, 600, 10).r('X', 72).r('Y', 9).t(.05, .13, .60))
    # tape repairs on the left arm
    for i, (y, l) in enumerate(((-.16, .15), (-.10, .13), (-.05, .16))):
        t = sheet(lambda u, v: (-W / 2 + .083 + (u - .5) * l, y + (v - .5) * .045 + .02 * (u - .5) * (i - 1), .601 - .035 * (2 * u - 1) ** 2 * 1.0 - .013), 8, 2, .0015, 'm_plastico_negro'); P.add(t)
    for x in (-1, 1):
        for y in (-1, 1): P.add(turned_leg(.12, .026, 'm_madera_oscura').t(x * (W / 2 - .12), y * (D / 2 - .15) - .01, 0))
    return P


def panel_door(w, h, t, mat, rail=.07, panels=1, raised=True):
    """Frame-and-panel door in XZ plane, centred, front face at y=-t/2."""
    o = []; ph = (h - rail * (panels + 1)) / panels
    for sx in (-1, 1): o.append(box(rail, t, h, mat, .003, at=(sx * (w / 2 - rail / 2), 0, 0), cuts=(0, 0, 4)))
    for i in range(panels + 1): o.append(box(w - 2 * rail, t * .96, rail, mat, .003, at=(0, 0, -h / 2 + rail / 2 + i * (ph + rail)), cuts=(3, 0, 0)))
    for i in range(panels):
        z = -h / 2 + rail + ph / 2 + i * (ph + rail); pw = w - 2 * rail
        s = [(pw + .006, ph + .006, .001, t * .35), (pw + .006, ph + .006, .001, -t * .1)]
        if raised: s += [(pw - .012, ph - .012, .001, -t * .10), (pw - .075, ph - .075, .001, -t * .30), (pw - .077, ph - .077, .001, -t * .48)]
        o.append(rloft([(a, b, r, y, 0, z) for a, b, r, y in s], mat, 0, True, True, angle=8).recalc())
    return o


@prop('mesa_centro')
def mesa_centro():
    P = Prop('mesa_centro', 'Mesa de centro con balda, tapa alabeada'); M1 = 'm_madera_oscura'; W, D, H = 1.10, .55, .42
    t = box(W, D, .028, M1, .008, 2, cuts=(9, 5, 0), at=(0, 0, H - .014))
    t.warp(lambda p: V((p.x, p.y, p.z + .006 * (2 * p.x / W) ** 2 * (1 if p.x > 0 else .2) + .0015 * noise.noise(p * 9)))); P.add(t)
    P.add(box(W + .012, D + .012, .010, M1, .004, 1, at=(0, 0, H - .033)))
    for y in (-1, 1): P.add(box(W - .16, .018, .062, M1, .003, at=(0, y * (D / 2 - .055), H - .069), cuts=(5, 0, 0)))
    for x in (-1, 1): P.add(box(.018, D - .16, .062, M1, .003, at=(x * (W / 2 - .055), 0, H - .069), cuts=(0, 3, 0)))
    for x in (-1, 1):
        for y in (-1, 1):
            leg = lathe([(0, 0), (.012, 0), (.016, .006), (.019, .03), (.016, .05), (.021, .06), (.021, .075), (.017, .085), (.024, .19), (.026, .24), (.018, .262), (.026, .272), (.026, .285), (.020, .295), (0, .295)], 12, M1)
            leg.add(box(.048, .048, .10, M1, .003, at=(0, 0, .338))); P.add(leg.t(x * (W / 2 - .06), y * (D / 2 - .06), 0))
    s = box(W - .13, D - .13, .016, M1, .003, cuts=(8, 4, 0), at=(0, 0, .135)); P.add(s.warp(lambda p: V((p.x, p.y, p.z - .012 * math.cos(p.x / W * pi) * math.cos(p.y / D * pi)))))
    P.add(book(.20, .27, .028, 'm_tela_gris', 2).r('Z', 14).t(-.2, .02, .148), book(.17, .24, .02, 'm_carton', 3).r('Z', -9).t(-.21, .03, .176))
    return P


def book(w, h, t, mat, seed=0, spine=True):
    """Book lying flat: w along X (spine at -X), h along Y, bottom at z=0."""
    rnd = random.Random(seed); c = .0022; m = M(None, mat); n = 5
    # cover: C-shaped extrusion with rounded spine
    pr = [(w / 2, 0), (w / 2, c), (-w / 2 + .004, c)] + [(-w / 2 + .004 - .004 * math.sin(pi * i / n), c + (t - 2 * c) * i / n) for i in range(1, n)] + [(-w / 2 + .004, t - c), (w / 2, t - c), (w / 2, t), (-w / 2 + .002, t)] + [(-w / 2 + .002 - .0065 * math.sin(pi * i / n), t - t * i / n) for i in range(1, n)] + [(-w / 2 + .002, 0)]
    m = extrude(pr, h, mat, 0); 
    p = box(w - .011, h - .010, t - 2 * c, 'm_papel', .0008, at=(.0005, 0, t / 2)); m.add(p)
    m.warp(lambda q: V((q.x, q.y, q.z + .003 * (q.x / w + .5) * noise.noise(V((q.y * 6, seed, q.x * 5))) * (q.z / t))))
    return m


@prop('mesa_comedor')
def mesa_comedor():
    P = Prop('mesa_comedor', 'Mesa de cocina-comedor de tablas con cajon, pata calzada'); M1 = 'm_madera_clara'; W, D, H = 1.50, .84, .75
    z = H - .016; n = 5; bw = (D) / n
    for i in range(n):
        b = plank(W - (0.0 if i % 2 else .004), bw - .0035, .032, M1, 10 + i, .0025, False)
        P.add(b.t(0, -D / 2 + bw * (i + .5), z))
    for x in (-1, 1): P.add(box(.05, D - .12, .02, M1, .003, at=(x * .5, 0, H - .042)))
    P.add(box(W - .20, .022, .10, 'm_madera_pintada', .003, cuts=(7, 0, 1), at=(0, D / 2 - .075, H - .084)))
    for x in (-1, 1): P.add(box(.022, D - .2, .10, 'm_madera_pintada', .003, cuts=(0, 4, 1), at=(x * (W / 2 - .075), 0, H - .084)))
    # front apron split by drawer
    for x in (-1, 1): P.add(box(.42, .022, .10, 'm_madera_pintada', .003, cuts=(3, 0, 1), at=(x * .44, -D / 2 + .075, H - .084)))
    P.add(box(.452, .024, .092, 'm_madera_pintada', .005, 2, cuts=(3, 0, 0), at=(0.004, -D / 2 + .066, H - .085)).r('Y', .8, (0, 0, H)))
    P.add(lathe([(0, 0), (.007, 0), (.006, .010), (.014, .016), (.017, .023), (.013, .029), (0, .031)], 12, 'm_laton').r('X', 90).t(0, -D / 2 + .054, H - .087))
    for x in (-1, 1):
        for y in (-1, 1):
            l = box(.07, .07, H - .034, 'm_madera_pintada', .004, cuts=(0, 0, 6), at=(0, 0, 0), base=True)
            l.warp(lambda p: V((p.x * (.58 + .42 * min(1, p.z / .56)), p.y * (.58 + .42 * min(1, p.z / .56)), p.z))); l.noise(.002, 12, x + 2 * y)
            P.add(l.t(x * (W / 2 - .085), y * (D / 2 - .085), 0))
    return P


@prop('silla')
def silla():
    P = Prop('silla', 'Silla de enea, travesano roto'); M1 = 'm_madera_oscura'; W, D, S = .42, .38, .45
    def post(h, x, y, lean):
        pts = [V((x, y, 0)), V((x, y, .2)), V((x, y, S)), V((x * 1.01, y + lean * .4, S + (h - S) * .5)), V((x * 1.02, y + lean, h))] if h > .6 else [V((x, y, 0)), V((x, y, .2)), V((x, y, h))]
        pa = catmull(pts, 4); n = len(pa); return tube(pa, .017, M1, 10, scale=[.78 + .22 * min(1, i / n * 3) if i < n - 2 else (.95 if i == n - 2 else .55) for i in range(n)])
    for x in (-1, 1):
        P.add(post(.47, x * W / 2, -D / 2, 0)); P.add(post(.93, x * (W / 2 - .02), D / 2, .075))
    def rung(a, b, r=.010, bulge=1.25): 
        a, b = V(a), V(b); return tube([a.lerp(b, i / 6) for i in range(7)], r, M1, 7, scale=[.7, .95, bulge, bulge * 1.08, bulge, .95, .7])
    for z in (.16, .29): P.add(rung((-W / 2, -D / 2, z), (W / 2, -D / 2, z)))
    for x in (-1, 1):
        for z in (.13, .25): P.add(rung((x * W / 2, -D / 2, z), (x * (W / 2 - .02), D / 2, z)))
    # broken back rung: two splintered stubs
    a, b = V((-W / 2 + .02, D / 2, .2)), V((W / 2 - .02, D / 2, .2))
    P.add(tube([a, a + V((.06, 0, 0)), a + V((.11, .0, -.004)), a + V((.135, .002, -.009))], .011, M1, 7, scale=[.7, 1, 1, .15])); P.add(tube([b, b - V((.10, 0, 0)), b - V((.14, .001, .012)), b - V((.165, .0, .018))], .011, M1, 7, scale=[.7, 1.1, .9, .2]))
    # ladder back slats
    for i, (z, h) in enumerate(((.58, .05), (.71, .055), (.845, .07))):
        y = D / 2 + .075 * ((z - S) / (.93 - S)) ** 1.1
        s = box(W - .055, .012, h, M1, .004, cuts=(9, 0, 1), at=(0, 0, 0))
        s.warp(lambda p: V((p.x, p.y + .022 * (1 - (p.x / (W / 2)) ** 2) - .003, p.z + (.016 * (1 - (p.x / .2) ** 2) if p.z > 0 else .004 * (1 - (p.x / .2) ** 2))))); P.add(s.t(0, y, z))
    # rush seat: strands wrapped in four triangles, sagging in the middle
    wf, wb = W / 2 + .012, W / 2 - .008; d = D / 2 + .012
    fr = [(-W / 2, -D / 2), (W / 2, -D / 2), (W / 2 - .02, D / 2), (-W / 2 + .02, D / 2)]
    for i in range(4):
        a, b = fr[i], fr[(i + 1) % 4]; P.add(tube([(a[0], a[1], S - .012), (b[0], b[1], S - .012)], .011, M1, 7))
    rnd = random.Random(5); N = 17
    def sag(x, y): return S + .004 - .030 * max(0, (1 - (x / .23) ** 2)) * max(0, (1 - (y / .21) ** 2))
    for side in range(4):
        for k in range(N):
            t = (k + .5) / N; f = 2 * t - 1; edge = .97
            if side in (0, 2):
                y0 = -d if side == 0 else d; w = wf if side == 0 else wb; x = f * w * edge; ye = y0 * abs(f) * .985; xe = f * (wf + wb) / 2
                pts = [(x, y0, S - .03), (x, y0 * 1.0, S - .004), (x, y0 * .94, sag(x, y0 * .94) + .002), (xe, ye * .98 + (y0 * .02), sag(xe, ye))]
                if abs(f) > .93: pts[-1] = (xe, y0 * .93, sag(xe, y0 * .9))
            else:
                sx = 1 if side == 1 else -1; y = f * d * edge; w0 = wf + (wb - wf) * t; xe = sx * abs(f) * w0 * .985
                pts = [(sx * w0, y, S - .03), (sx * w0, y, S - .004), (sx * w0 * .94, y, sag(w0 * .94, y) + .002), (xe, y, sag(xe, y))]
                if abs(f) > .93: pts[-1] = (sx * w0 * .92, y, sag(w0 * .9, y))
            j = lambda: rnd.uniform(-.0012, .0012)
            pts = [V((p[0] + j(), p[1] + j(), p[2] + j())) for p in pts]
            P.add(sweep(circ(1, 5, .0155 * (wf if side in (0, 2) else d) / .22 * 1.0, .0065), pts, 'm_vegetal_seco', caps=True))
    # broken strands
    for k in range(5):
        x = rnd.uniform(-.1, .12); y = rnd.uniform(-.12, .05); P.add(tube([(x, y, S - .02), (x + .02, y - .01, S - .05), (x + rnd.uniform(-.04, .04), y, S - .10 - rnd.random() * .05)], .0025, 'm_vegetal_seco', 4))
    return P


@prop('mueble_tv')
def mueble_tv():
    P = Prop('mueble_tv', 'Mueble TV con puertas, balda con cintas VHS y video'); M1 = 'm_madera_oscura'; W, D, H = 1.20, .44, .55; t = .02
    top = box(W + .03, D + .02, .026, M1, .006, 2, cuts=(9, 2, 0), at=(0, 0, H - .013)); P.add(top.warp(lambda p: V((p.x, p.y, p.z - .005 * math.cos(p.x * 2.4)))))
    P.add(box(W, D, t, M1, .002, at=(0, 0, .07), cuts=(6, 2, 0)))
    for x in (-W / 2 + t / 2, -.17, .17 + 0, W / 2 - t / 2): P.add(box(t, D - .01, H - .10, M1, .002, at=(x, 0, .30), cuts=(0, 3, 3)))
    P.add(box(W - .02, .006, H - .09, M1, .001, at=(0, D / 2 - .01, .30), cuts=(8, 0, 3)))
    P.add(box(W - .06, .02, .05, M1, .003, at=(0, -D / 2 + .05, .035)));  P.add(box(W - .06, .02, .05, M1, .003, at=(0, D / 2 - .05, .035)))
    for x in (-1, 1): P.add(box(.02, D - .1, .05, M1, .003, at=(x * (W / 2 - .04), 0, .035)))
    P.add(box(.32, D - .03, .014, M1, .002, at=(0, .005, .315), cuts=(3, 2, 0)))
    for sx, ang in ((-1, 0), (1, 13)):
        cx = sx * (W / 2 + .17) / 2 - sx * .0; w = W / 2 - .17 - .008
        g = panel_door(w, H - .115, .019, M1, .05); k = lathe([(0, 0), (.006, 0), (.005, .008), (.012, .014), (.012, .019), (0, .022)], 10, 'm_laton').r('X', 90).t(-sx * (w / 2 - .025), -.0095, .02)
        for m in g + [k]:
            m.t(cx, -D / 2 - .010, .3)
            if ang: m.r('Z', ang, (cx + sx * w / 2, -D / 2, 0)).t(0, 0, -.004)
            P.add(m)
        for z in (.14, .45): P.add(cyl(.005, .04, 'm_laton', 8, at=(cx + sx * (w / 2 + .002), -D / 2 - .012, z)))
    # VCR
    v = rloft([(.30, .07, .003, .10), (.30, .072, .004, -.15), (.292, .064, .003, -.156)], 'm_plastico_negro', 1, 1, 1); v.add(box(.15, .004, .022, 'm_plastico_claro', .001, at=(-.05, -.157, .008)), box(.14, .006, .016, 'm_plastico_negro', .001, at=(-.05, -.158, .007)))
    for i in range(5): v.add(box(.013, .006, .008, 'm_plastico_claro', .001, at=(.05 + i * .018, -.158, -.018)))
    P.add(v.r('Z', 3).t(0, 0, .36))
    rnd = random.Random(2)
    for i in range(7): 
        c = box(.187, .025, .103, 'm_plastico_negro', .002); c.add(quad(.14, .017, 'm_etiqueta').r('Z', 0).t(0, -.0128, .0)) if 0 else None
        c.r('Z', 90).r('Y', (0, 0, 0, 4, 9, 12, 0)[i]).t(-.13 + i * .0265 + (.02 if i == 6 else 0), -.05 + rnd.uniform(-.012, .02), .135)
        P.add(c)
        lab = quad(.018, .075, 'm_etiqueta'); P.add(lab.r('Y', (0, 0, 0, 4, 9, 12, 0)[i]).t(-.13 + i * .0265 + (.02 if i == 6 else 0), c.bounds()[0][1] - .0006, .135))
    return P


@prop('armario')
def armario():
    P = Prop('armario', 'Ropero 2 puertas; hijos puerta_izq/puerta_der (bisagra), la derecha entreabierta'); M1 = 'm_madera_oscura'; W, D, H = 1.12, .56, 1.96; t = .022
    for x in (-1, 1): P.add(box(t, D, H - .22, M1, .003, at=(x * (W / 2 - t / 2), 0, .12 + (H - .22) / 2), cuts=(0, 4, 8)))
    P.add(box(W - .02, D, t, M1, .003, at=(0, 0, .13), cuts=(6, 3, 0)), box(W - .02, D, t, M1, .003, at=(0, 0, H - .11), cuts=(6, 3, 0)), box(W - .02, .008, H - .22, M1, .001, at=(0, D / 2 - .012, .12 + (H - .22) / 2), cuts=(7, 0, 9)))
    # plinth with ogee apron + bun feet
    ap = [(-W / 2, .05), (-W / 2, .13), (W / 2, .13), (W / 2, .05), (W / 2 - .10, .05), (W / 2 - .15, .075), (.12, .09), (0, .075), (-.12, .09), (-W / 2 + .15, .075), (-W / 2 + .10, .05)]
    P.add(extrude(ap[::-1], .022, M1, .003).t(0, -D / 2 + .012, 0))
    for x in (-1, 1):
        P.add(box(.02, D - .02, .07, M1, .003, at=(x * (W / 2 - .012), 0, .095)))
        for y in (-1, 1): P.add(lathe([(0, 0), (.026, 0), (.036, .012), (.038, .028), (.026, .045), (.03, .055), (.03, .07), (0, .07)], 14, M1).t(x * (W / 2 - .05), y * (D / 2 - .05), 0))
    # cornice: moulded profile on three sides (mitred sweep)
    pr = [(0, 0), (-.012, 0), (-.018, .02), (-.03, .032), (-.048, .046), (-.052, .062), (-.052, .072), (0, .072)]
    path = [(-W / 2, D / 2 - .002), (-W / 2, -D / 2), (W / 2, -D / 2), (W / 2, D / 2 - .002)]
    L = []
    for i, (x, y) in enumerate(path):
        nx, ny = ((-1, 0), (-1, -1), (1, -1), (1, 0))[i]; L.append([(x + nx * -a, y + ny * -a, H - .10 + b) for a, b in pr])
    P.add(loft(L, M1)); P.add(box(W, D, .012, M1, .001, at=(0, 0, H - .034), cuts=(6, 3, 0)))
    # interior: rail, hangers, shelf
    P.add(cyl(.011, W - .05, 'm_metal_cromo', 10, axis='X', at=(0, .02, 1.62)), box(W - .05, D - .06, .016, M1, .002, at=(0, .01, 1.70), cuts=(5, 2, 0)))
    for i, x in enumerate((.12, .2, .33)):
        h = tube(fillet([(0, -.21, 1.44), (0, 0, 1.535), (0, .21, 1.44)], .03, 3) + [V((0, .205, 1.43)), V((0, -.205, 1.43))], .0032, 'm_metal_cromo', 5, closed=True); h.add(tube([(0, 0, 1.533), (0, 0, 1.58), (0, .012, 1.60), (0, .014, 1.625), (0, 0, 1.636), (0, -.012, 1.628)], .0022, 'm_metal_cromo', 5, 2))
        P.add(h.r('Z', 5 - i * 12).t(x, .02, 0))
    coat = sheet(lambda u, v: ((.036 + .055 * v + .010 * math.sin(u * 2 * pi * 5 + v * 2)) * math.cos(u * 2 * pi), (.10 + .17 * min(1, v * 6) ** .5 + .012 * math.sin(u * 2 * pi * 4) * v) * math.sin(u * 2 * pi), 1.535 - .11 * min(1, v * 6) ** 1.6 - max(0, v - .12) * .98 + .02 * math.sin(u * 13) * v), 34, 14, 0, 'm_tela_gris', True).flip().recalc()
    P.add(coat.noise(.012, 6, 4).r('Z', 6).t(-.2, .02, 0))
    dw = W / 2 - .008; dh = H - .26
    for sx, nm, ang in ((-1, 'puerta_izq', 0), (1, 'puerta_der', 22)):
        hx = sx * (W / 2 - .004); P.node(nm, (hx, -D / 2, .12), (0, 0, ang)); cx = sx * (W / 4 - .001)
        g = panel_door(dw, dh, .024, M1, .075, 2); g += [box(.014, .02, .18, 'm_laton', .003, at=(-sx * (dw / 2 - .035), -.004, -.02)).t(0, -.010, 0), cyl(.008, .012, 'm_laton', 10, axis='Y', at=(-sx * (dw / 2 - .035), -.024, .0)), box(.006, .012, .022, 'm_laton', .002, at=(-sx * (dw / 2 - .035), -.033, -.006))]
        for m in g: P.add(m.t(cx, -D / 2 - .013, .125 + dh / 2 + .008), node=nm)
        for z in (.35, 1.0, 1.62): P.add(cyl(.006, .06, 'm_laton', 8, at=(hx, -D / 2 - .012, z)))
    return P


@prop('estanteria')
def estanteria():
    P = Prop('estanteria', 'Estanteria con libros, balda vencida'); M1 = 'm_madera_oscura'; W, D, H = .90, .29, 1.90; t = .02
    for x in (-1, 1): P.add(box(t, D, H, M1, .003, at=(x * (W / 2 - t / 2), 0, H / 2), cuts=(0, 1, 10)))
    P.add(box(W - .01, .006, H - .06, M1, .001, at=(0, D / 2 - .006, H / 2), cuts=(5, 0, 10)), box(W + .03, D + .02, .022, M1, .005, 2, at=(0, 0, H - .011), cuts=(5, 1, 0)), box(W - .04, .016, .07, M1, .003, at=(0, -D / 2 + .02, .035)))
    zs = [.075, .43, .78, 1.12, 1.46]; sg = [.0, .012, .022, .006, .004]; rnd = random.Random(12); mats = ['m_cuero', 'm_tela_roja', 'm_tela_verde', 'm_tela_gris', 'm_carton', 'm_cuero', 'm_tela_gris', 'm_papel']
    def S(i, x): return zs[i] + .009 - sg[i] * (1 - (2 * x / W) ** 2)
    for i, z in enumerate(zs):
        b = box(W - 2 * t, D - .02, .018, M1, .003, cuts=(9, 1, 0), at=(0, -.002, z)); P.add(b.warp(lambda p: V((p.x, p.y, p.z - sg[i] * (1 - (2 * p.x / W) ** 2)))))
    def row(i, x0, x1, lean_last=2):
        x = x0
        while x < x1:
            t_ = rnd.uniform(.014, .042); h = rnd.uniform(.17, .265); w = rnd.uniform(.12, .175); b = book(w, h, t_, rnd.choice(mats), rnd.randrange(999))
            b.r('Z', 90).r('Y', 90 if 0 else 0)  # spine now at -Y
            b.r('X', 90, (0, 0, 0)) if 0 else None
            # stand upright: thickness -> X, height -> Z
            b.x(Matrix(((0, 0, 1, 0), (0, 1, 0, 0), (-1, 0, 0, 0), (0, 0, 0, 1)))); lo, hi = b.bounds(); b.t(-lo[0], -hi[1] * 0 - lo[1], -lo[2])
            a = rnd.uniform(-1, 1.2)
            if x + t_ > x1 - .05: a = -rnd.uniform(9, 17); 
            b.r('Y', a); lo, hi = b.bounds(); xx = x + (hi[0] - lo[0]) / 2; b.t(x - lo[0], -D / 2 + .025 + rnd.uniform(0, .03), S(i, xx) - lo[2]); P.add(b); x += (hi[0] - lo[0]) + .0008
    def pile(i, x, n, ang=0):
        z = S(i, x)
        for k in range(n):
            t_ = rnd.uniform(.018, .04); b = book(rnd.uniform(.14, .18), rnd.uniform(.2, .26), t_, rnd.choice(mats), rnd.randrange(999)).r('Z', 90 + ang + rnd.uniform(-14, 14)); P.add(b.t(x + rnd.uniform(-.01, .01), -.01, z)); z += t_ + .001
    row(4, -.42, -.02); row(3, -.42, .15); pile(3, .29, 3); row(2, -.12, .40); pile(1, -.26, 5); row(1, .02, .36); pile(0, .2, 4); pile(4, .27, 2, 5); pile(2, -.29, 1, 20); pile(0, -.24, 2)
    return P


@prop('cama_individual')
def cama():
    P = Prop('cama_individual', 'Cama infantil 0.95x1.98, manta revuelta; cabecero al fondo (+Y Blender / -Z Godot)'); M1 = 'm_madera_pintada'; W, L = .96, 1.98
    for y, h in ((L / 2 - .02, .88), (-L / 2 + .02, .55)):
        for x in (-1, 1):
            P.add(box(.05, .05, h, M1, .006, 2, at=(x * (W / 2 - .025), y, h / 2), cuts=(0, 0, 4)), lathe([(0, 0), (.016, 0), (.013, .008), (.025, .02), (.028, .034), (.018, .052), (0, .056)], 12, M1).t(x * (W / 2 - .025), y, h))
        top = [(-W / 2 + .04, h - .17), (W / 2 - .04, h - .17)] + [(W / 2 - .04 - (W - .08) * i / 12, h - .06 + .05 * math.sin(pi * i / 12)) for i in range(13)]
        P.add(extrude(top, .024, M1, .004).t(0, y, 0)); P.add(box(W - .08, .022, .05, M1, .004, at=(0, y, .33)))
        n = 7
        for i in range(n):
            if h > .8 and i == 4: continue
            P.add(cyl(.011, h - .5 + (.02), M1, 8, at=(-W / 2 + .05 + (i + .5) * (W - .1) / n, y, .33 + (h - .5) / 2 + .0)))
    for x in (-1, 1): P.add(box(.022, L - .08, .13, M1, .004, at=(x * (W / 2 - .02), 0, .30), cuts=(0, 7, 0)))
    for i in range(9): P.add(box(W - .07, .07, .014, 'm_madera_clara', .002, at=(0, -L / 2 + .16 + i * .208, .325)))
    ms = pillow(W - .07, L - .1, .17, 'm_tela_gris', 18, 5, 3, -.01, round_=.07, flat=.8, frames=14); ms.warp(lambda p: V((p.x, p.y, p.z - (.03 * math.exp(-((p.x / .25) ** 2 + (p.y / .6) ** 2)) if p.z > 0 else 0)))); n = len(ms.bm.faces) * 2; ms.decimate(min(1, 1500 / n))
    P.add(ms.t(0, 0, .42)); mc = box(W - .07, L - .1, .17, b=.04, seg=2, at=(0, 0, .415))
    pl = pillow(.62, .38, .13, 'm_papel', 18, 9, 8, -.05, flat=.3); pl.decimate(.45); pl.angle = 80; pl.warp(lambda p: V((p.x, p.y, p.z - .03 * math.exp(-((p.x + .05) ** 2 + p.y ** 2) / .02) * (p.z > 0)))); P.add(pl.r('Z', 11).r('X', 6).t(.05, .72, .56)); pc = box(.56, .34, .09, b=.04, seg=2).r('Z', 11).t(.05, .72, .55)
    # blanket, crumpled: starts pre-rippled and offset so it slides off one side
    n = 46
    def f(u, v):
        x = (u - .5) * 1.25; y = (v - .5) * 1.55; k = max(0, v - .55) * 2.2
        return (x * (1 - .12 * k) + .17, y * (1 - .28 * k) - .28 + .05 * math.sin(u * 5), .60 + .045 * math.sin(v * 26 + 3 * u) * k + .03 * noise.noise(V((u * 5, v * 5, 2))) + .06 * k)
    bl = sheet(f, n, int(n * 1.25), 0, 'm_tela_roja'); side = [box(.03, L, .2, at=(x * (W / 2 - .02), 0, .30)) for x in (-1, 1)] + [box(W, .05, .5, at=(0, -L / 2 + .02, .30))]
    bl = cloth(bl, [mc, pc, box(6, 6, .1, at=(0, 0, -.05))] + side, frames=55, bend=.6, tension=14, mass=.4, thick=.009, self_col=True, fric=30, air=1.5)
    q = len(bl.bm.faces) * 2; bl.decimate(2600 / q); bl.solidify(.006, 0); bl.angle = 80; P.add(bl)
    return P


@prop('alfombra')
def alfombra():
    P = Prop('alfombra', 'Alfombra 1.8x2.6 con arrugas, esquina doblada y flecos'); W, L = 1.8, 2.6; nx, ny = 34, 50
    def f(u, v):
        x, y = (u - .5) * W, (v - .5) * L
        z = .009 + .006 * abs(noise.noise(V((x * 2.2, y * 2.2, 1)))) 
        for cx, cy, a, l, h in ((.25, -.45, .9, .6, .055), (-.35, .35, -.5, .75, .045), (.1, .75, .2, .5, .03), (-.5, -.8, 1.3, .4, .03)):
            dx, dy = x - cx, y - cy; s_, t = dx * math.cos(a) + dy * math.sin(a), -dx * math.sin(a) + dy * math.cos(a); t += .05 * math.sin(s_ * 5)
            z += h * math.exp(-(t / .045) ** 2) * math.exp(-(s_ / l) ** 4)
        x += .02 * noise.noise(V((y * 2, 3, 0))); y += .02 * noise.noise(V((x * 2, 9, 0)))
        # corner curl
        k = (x - .55) + (y * -1 - .95); 
        if k > 0: a = min(k * 3.2, 2.7); R = .16; n = V((.707, -.707, 0)); d = k * .707; b = R * math.sin(min(d / R, 2.6)) + max(0, d - R * 2.6) * -.85; zz = R * (1 - math.cos(min(d / R, 2.6))) + max(0, d - R * 2.6) * .1; q = V((x, y, 0)) - n * d + n * b; x, y, z = q.x, q.y, z + zz * .8
        return (x, y, z)
    m = sheet(f, nx, ny, 0, 'm_tela_roja'); 
    # woven border bands by grid index (UV param kept in x/y order)
    m.bm.faces.ensure_lookup_table()
    for j in range(ny):
        for i in range(nx):
            e = min(i, nx - 1 - i, j, ny - 1 - j)
            if e in (1, 4): m.bm.faces[j * nx + i].material_index = MI['m_tela_gris']
            elif e in (2, 3): m.bm.faces[j * nx + i].material_index = MI['m_tela_verde']
    ends = [[f(i / 90, e) for i in range(91)] for e in (0, 1)]; m.solidify(.009, 0); m.angle = 60; P.add(m); rnd = random.Random(3)
    for e, s_ in zip(ends, (-1, 1)):
        for i, p in enumerate(e):
            if rnd.random() < .12: continue
            p = V(p); l = rnd.uniform(.035, .06); d = V((rnd.uniform(-.02, .02), s_ * l, 0)); w = .006; q = p + d; hp = p.z > .04
            if not hp: q.z = .003
            b = bmesh.new(); a = [b.verts.new(c) for c in (p + V((-w, 0, 0)), p + V((w, 0, 0)), p + V((0, 0, .005)), q)]
            for t in ((0, 2, 3), (2, 1, 3), (1, 0, 3), (0, 1, 2)): b.faces.new([a[k] for k in t])
            bmesh.ops.recalc_face_normals(b, faces=b.faces[:]); P.add(M(b, 'm_papel', 80))
    return P


@prop('cortina')
def cortina():
    P = Prop('cortina', 'Cortina 1.2x2.2 colgada, dos anillas sueltas; origen centro-trasero (pared), barra incluida', ground=False); W, H = 1.2, 2.2; rnd = random.Random(4); N = 9
    ph = [rnd.uniform(-.5, .5) for _ in range(N + 1)]; hooks = [(-.5 + (i + .5) / N) for i in range(N)]; off = {7, 8}
    def drop(u):
        x = u - .5; d = .006 * (1 - math.cos(2 * pi * u * N)) 
        a = hooks[6]
        if x > a: k = (x - a) / (.5 - a); d += .30 * k ** 1.5
        return d
    def f(u, v):
        w = W * (.86 + .10 * v); amp = (.026 + .030 * v ** .7) * (1 + .75 * noise.noise(V((u * 5.3, v * 1.1, 11)))); p = 2 * pi * (u * N) + 3.4 * noise.noise(V((u * 3.1, v * 1.1, 1))) * (0.12 + 1.1 * v)
        x = (u - .5) * w + .018 * math.sin(p * 1) * math.cos(p) * (1 + v) + .11 * noise.noise(V((u * 2.4, v * 2.2, 5))) * v; y = -.065 + amp * math.sin(p) * (1 - .55 * max(0, u - .75) * 4 * (1 - v)) + .02 * noise.noise(V((u * 5, v * 3, 8)))
        z = H / 2 - .05 - v * (H - .06) - drop(u) * (1 - v * .75) + .02 * noise.noise(V((u * 7, 3, 1))) * v
        if u > .78: x -= (u - .78) * .5 * (1 - v) * .6
        return (x, y, z)
    m = sheet(f, 90, 16, 0, 'm_tela_gris', angle=85).twoside(); P.add(m)
    P.add(cyl(.013, W + .16, 'm_madera_oscura', 12, axis='X', at=(0, -.065, H / 2)))
    for x in (-1, 1):
        P.add(sphere(.026, 'm_madera_oscura', 12, 8, (x * (W / 2 + .09), -.065, H / 2)), box(.02, .07, .02, 'm_madera_oscura', .004, at=(x * (W / 2 + .03), -.035, H / 2 - .004)), box(.03, .012, .08, 'm_madera_oscura', .003, at=(x * (W / 2 + .03), -.006, H / 2 - .015)))
    for i, h in enumerate(hooks):
        x = h * W * .86; 
        if i in off: x = W / 2 - .02 - .02 * (i - 7) * 1.0
        r = tube([(0, .021 * math.cos(a), .021 * math.sin(a)) for a in [2 * pi * k / 12 for k in range(12)]], .0026, 'm_laton', 5, closed=True).r('Z', rnd.uniform(-14, 14)); P.add(r.t(x, -.065, H / 2 - .009))
    return P


@prop('tablones_ventana')
def tablones():
    P = Prop('tablones_ventana', 'Tablones clavados sobre hueco 1.4x1.3; origen centro-trasero', ground=False); T = .024
    rows = [(-.52, 1.62, .15, 1.5, 1), (-.31, 1.58, .13, -2.6, 2), (-.075, 1.66, .16, 1.2, 3), (.17, 1.55, .14, 3.8, 4), (.385, 1.64, .15, -1.4, 5), (.575, 1.5, .11, .6, 6)]
    for i, (z, l, w, a, s_) in enumerate(rows):
        nl = [(sx * (l / 2 - .06), sy * w * .25 + .006 * s_ % .01) for sx in (-1, 1) for sy in (-1, 1)]
        b = plank(l, w, T, 'm_madera_clara' if i != 3 else 'm_madera_pintada', s_, .006, True, nl); b.r('X', 90).r('Y', a).t((.02, -.03, .015, .0, -.02, .04)[i], -T / 2 - .002, z); P.add(b)
    d = plank(1.75, .12, T, 'm_madera_clara', 9, .008, True, [(-.8, .02), (-.78, -.03), (.79, .02), (.0, .01), (.3, -.02)]); P.add(d.r('X', 90).r('Y', 37).t(.03, -T * 1.5 - .010, .0))
    # loose bent nails
    for x, z in ((-.70, .23), (.55, -.44)): P.add(tube([(x, -.02, z), (x, -.045, z), (x + .006, -.06, z - .012), (x + .01, -.062, z - .03)], .002, 'm_metal_oxidado', 5))
    return P


@prop('tablon')
def tablon():
    P = Prop('tablon', 'Tablon suelto 1.6 m, tumbado a lo largo de X'); b = plank(1.6, .15, .026, 'm_madera_clara', 21, .007, True, [(-.72, .03), (-.70, -.04), (.73, .0), (.1, .05)]); lo, _ = b.bounds()
    for x, y in ((-.72, .03), (.73, 0)): b.add(tube([(x, y, .0), (x, y, -.035), (x + .004, y, -.05)], .002, 'm_metal_oxidado', 5, scale=[1, 1, .1]))
    lo, _ = b.bounds(); P.add(b.t(0, 0, -lo[2])); return P
