"""Street props."""
from lib import *
from set_house1 import plank, soft, turned_leg
from set_hero import gear

IR, MP, BK, CR, HO, LA, RB = 'm_metal_oxidado', 'm_metal_pintado', 'm_plastico_negro', 'm_metal_cromo', 'm_hormigon', 'm_ladrillo', 'm_goma'


@prop('farola')
def farola():
    P = Prop('farola', 'Farola 6 m, luminaria hacia +Z Godot; hijo bombilla (m_emisivo_calido, apagable)', ao=.3)
    P.add(box(.34, .34, .05, HO, .01, 1, at=(0, 0, .015))); P.add(box(.27, .27, .016, IR, .003, at=(0, 0, .048)))
    for x in (-.1, .1):
        for y in (-.1, .1): P.add(cyl(.011, .05, IR, 6, .002, at=(x, y, .07)), cyl(.019, .014, IR, 6, .002, at=(x, y, .063)))
    k = [lathe([(.085, .05), (.085, .9), (.080, .93), (.066, .97), (.058, 1.0)], 16, MP), sweep(circ(.056, 14), [(0, 0, .95), (0, 0, 2.2), (0, 0, 3.6), (0, .0, 4.9), (0, -.02, 5.25), (0, -.10, 5.55), (0, -.27, 5.80), (0, -.55, 5.93), (0, -.85, 5.97)], MP, scale=[1, .93, .85, .76, .73, .70, .66, .62, .60])]
    for z in (.93, 2.2): k.append(lathe([(.062, -.02), (.070, -.014), (.070, .014), (.062, .02)], 16, MP).t(0, 0, z) if z > 1 else lathe([(.086, -.02), (.092, -.012), (.092, .012), (.084, .02)], 16, MP).t(0, 0, z - .03))
    # access hatch hanging open with cables
    k += [box(.09, .006, .20, BK, .002, at=(0, -.0835, .52)), box(.092, .005, .20, MP, .002, at=(0, 0, 0)).t(.046, 0, 0).r('Z', -115).t(-.045, -.092, .52)]
    for i in range(3): k.append(tube([(-.015 + i * .015, -.082, .56), (-.02 + i * .02, -.12, .50 - i * .02), (-.01 + i * .02, -.115, .40 - i * .02)], .004, BK if i else 'm_tela_roja', 5, 4))
    # luminaire: teardrop cobra head
    L = []
    for y, w, zt, zb in ((-.78, .045, .040, .035), (-.84, .075, .060, .05), (-.95, .115, .085, .06), (-1.12, .135, .092, .062), (-1.28, .115, .075, .058), (-1.36, .06, .045, .045), (-1.385, .02, .02, .03)):
        L.append([V((w * math.copysign(abs(math.cos(t)) ** .8, math.cos(t)), y, 5.97 + (zt * math.sin(t) if math.sin(t) > 0 else zb * max(math.sin(t) * 1.6, -1) * .75))) for t in [2 * pi * i / 18 for i in range(18)]])
    k.append(loft(L, MP, angle=50).recalc()); k.append(rloft([(.215, .40, .06, .0), (.215, .40, .06, -.014), (.200, .385, .055, -.018), (.190, .375, .05, -.010)], IR, 4, False, True).r('X', 90).t(0, -1.10, 5.937 - .004))
    bowl = lathe([(0, -.085), (.045, -.080), (.080, -.055), (.095, -.015), (.096, 0)], 20, 'm_cristal', angle=80).s(1, 1.9, 1).t(0, -1.10, 5.915); k.append(bowl)
    P.node('bombilla', (0, -1.10, 5.90)); P.add(lathe([(0, 0), (.02, .004), (.026, .03), (.022, .07), (.012, .09), (0, .09)], 12, 'm_emisivo_calido', angle=80).r('X', 90).t(0, -1.055, 5.90), node='bombilla')
    # leftover poster and tape
    k.append(sheet(lambda u, v: ((.0615 + .004 * max(0, u - .8) * 5 + .003 * noise.noise(V((u * 9, v * 9, 0)))) * math.cos(-2.6 + 2.2 * u), (.0615 + .02 * max(0, u - .8) * 5 * (1 - v)) * math.sin(-2.6 + 2.2 * u), 1.35 + .30 * v), 12, 8, .001, 'm_papel'))
    for m in k: P.add(m.r('X', .4).r('Y', 1.1))
    return P


@prop('semaforo')
def semaforo():
    P = Prop('semaforo', 'Semaforo apagado 3.4 m, cabeza torcida y optica rota', ao=.2)
    P.add(box(.36, .36, .05, HO, .01, at=(0, 0, .015)), lathe([(0, .04), (.10, .04), (.10, .06), (.075, .075), (.062, .12), (.055, .16), (.052, 3.22), (.056, 3.225), (.056, 3.26), (.03, 3.28), (0, 3.285)], 18, MP))
    P.add(box(.12, .07, .16, BK, .01, 2, at=(0, -.075, 1.12)), cyl(.022, .012, CR, 14, .003, 'Y', (0, -.115, 1.10)), box(.08, .006, .035, 'm_plastico_claro', .002, at=(0, -.111, 1.165)))
    def head(z, n, r, tilt, dep, broken):
        s = r * 2 + .055; h = n * s + .02; g = [rloft([(s + .02, h, .04, 0), (s + .03, h + .01, .045, .012), (s + .03, h + .01, .045, .10), (s + .01, h - .01, .05, .15), (s - .05, h - .06, .05, .17)], BK, 4, True, True, angle=35), rloft([(s + .10, h + .08, .06, .06), (s + .10, h + .08, .06, .066)], BK, 4, True, True)]
        for i in range(n):
            zz = h / 2 - .01 - s * (i + .5); m = ('m_pintura_coche_rojo', 'm_laton', 'm_tela_verde')[i] if n == 3 else ('m_pintura_coche_rojo', 'm_tela_verde')[i]
            g.append(lathe([(r + .012, .0), (r + .012, .010), (r + .002, .012), (r, .004)], 24, BK).r('X', 90).t(0, 0, zz))
            if i == broken: g += [lathe([(r, .004), (r * .7, -.018 + .02), (0, .0015)], 20, CR, angle=80).r('X', 90).t(0, 0, zz), extrude([(-r * .95, 0), (-r * .5, .3 * r), (-r * .2, -.1 * r), (-r * .1, -r * .8), (-r * .7, -r * .6)], .003, 'm_cristal_roto', 0).t(0, -.007, zz)]
            else: g.append(lathe([(r, .005), (r * .8, .014), (r * .45, .021), (0, .024)], 24, m, angle=80).r('X', 90).t(0, 0, zz))
            vis = sheet(lambda u, v: ((r + .008) * math.cos(-.35 + (pi + .70) * u), -(.012 + (.17 * (.45 + .55 * math.sin(max(0, min(pi, -.35 + (pi + .7) * u)))) ) * v), (r + .008) * math.sin(-.35 + (pi + .70) * u) - .012 * v), 18, 3, .003, BK); g.append(vis.t(0, 0, zz))
        for m in g: m.t(0, -.10, 0).r('Y', tilt).t(0, -.055, z)
        g += [box(.05, .10, .03, IR, .004, at=(0, -.06, z + dz)) for dz in (-h * .36, h * .36)] + [cyl(.066, .045, IR, 16, .004, at=(0, 0, z + dz)) for dz in (-h * .36, h * .36)]; return g
    P.add(*head(2.78, 3, .10, 6, 0, 1)); P.add(*[m.r('Z', 90) for m in head(2.35, 2, .075, 0, 0, 0)]); return P


@prop('contenedor_basura')
def contenedor():
    P = Prop('contenedor_basura', 'Contenedor 1100 L con ruedas; hijo tapa (bisagra trasera, eje X), entreabierta por basura', ao=.35); G = 'm_metal_pintado'; W, D = 1.32, 1.0
    b = rloft([(W * .80, D * .70, .06, 0), (W * .86, D * .77, .07, .03), (W * .97, D * .94, .08, .86), (W * 1.0, D * .97, .08, .90), (W * 1.06, D * 1.04, .09, .905), (W * 1.06, D * 1.04, .09, .95), (W * .97, D * .94, .08, .955), (W * .95, D * .92, .08, .90), (W * .82, D * .72, .06, .05)], G, 4, True, True, angle=32).r('X', 90).t(0, 0, .20); b.cuts(5, 3, 0); b.noise_n(.007, 3, 2); P.add(b)
    # pressed ribs on the front and back, side lift trunnions
    for x in (-.42, -.21, 0, .21, .42):
        for sy in (-1, 1): P.add(box(.05, .03, .66, G, .012, 2, cuts=(0, 0, 2)).r('X', sy * 7.0).t(x, sy * (D * .425 + .004), .67))
    for sx in (-1, 1):
        for y in (-.22, .22): P.add(box(.03, .05, .66, G, .012, 2).r('Y', -sx * 5.0).t(sx * (W * .457), y, .67))
        P.add(cyl(.035, .12, IR, 16, .005, 'X', (sx * (W * .53 + .035), .0, 1.02)), cyl(.052, .010, IR, 16, .003, 'X', (sx * (W * .53 + .095), 0, 1.02)), box(.02, .16, .13, IR, .004, at=(sx * (W * .515), 0, 1.02)))
        for z in (.98,): P.add(tube(fillet([(sx * W * .50, -.36, z), (sx * (W * .50 + .075), -.36, z), (sx * (W * .50 + .075), -.14, z), (sx * W * .50, -.14, z)], .025, 3), .011, IR, 7))
    for sx in (-1, 1):
        for sy in (-1, 1):
            a = (sx * 23 + sy * 40); g = [cyl(.08, .042, RB, 20, .01, 'X'), cyl(.045, .046, 'm_plastico_claro', 14, .004, 'X'), cyl(.012, .075, IR, 8, axis='X'), box(.006, .075, .12, IR, .002, at=(-.032, .0, .05)), box(.006, .075, .12, IR, .002, at=(.032, .0, .05)), box(.09, .10, .008, IR, .002, at=(0, .01, .112))]
            for m in g: P.add(m.t(0, .02, .08).r('Z', a).t(sx * W * .33, sy * D * .25, 0))
    # lid: domed, ribbed, with handles
    zl = 1.165; P.node('tapa', (0, D * .52, zl), (0, 0, 0)); a = -17
    lid = sheet(lambda u, v: ((u - .5) * (W * 1.08), (v - .5) * (D * 1.07), .010 + .13 * (1 - abs(2 * v - 1) ** 3) * (1 - .25 * abs(2 * u - 1) ** 6) + .007 * (math.cos(u * 2 * pi * 5) > .2) * (1 - abs(2 * v - 1) ** 6)), 30, 12, .008, BK, angle=50); T = [lid]
    T += [tube(fillet([(x - .10, -D * .535, .022), (x - .10, -D * .535 - .045, .020), (x + .10, -D * .535 - .045, .020), (x + .10, -D * .535, .022)], .02, 3), .010, BK, 7) for x in (-.36, .36)]
    for m in T: P.add(m.t(0, 0, zl).r('X', a, (0, D * .52, zl)), node='tapa')
    for x in (-.45, 0, .45): P.add(cyl(.016, .12, IR, 10, .003, 'X', (x, D * .535, zl + .012)))
    # garbage bulging
    for i, (x, y, z, s_) in enumerate(((-.30, -.08, 1.10, .27), (.12, -.14, 1.12, .25), (.38, .10, 1.06, .24))): P.add(bag(s_, 20 + i, 500).t(x, y, z - s_ * .7))
    P.add(box(.28, .20, .22, 'm_carton', .004, cuts=(3, 3, 3)).noise(.02, 6, 2).r('Y', 24).r('Z', 30).t(-.02, .15, 1.13)); P.add(quad(.22, .15, 'm_etiqueta').r('X', -7).t(.0, -D * .445 - .045, .92)) if 0 else None
    return P


_bags = {}
def bag(r, seed=0, tris=700, mat=BK):
    """Tied rubbish bag: pressure-inflated cloth slumped on the ground, base at z=0."""
    rnd = random.Random(seed); b = lathe([(0, 0), (r * .28, r * .01), (r * .54, r * .06), (r * .76, r * .18), (r * .90, r * .36), (r * .95, r * .62), (r * .8, r * 1.1), (r * .5, r * 1.4), (r * .22, r * 1.58), (r * .10, r * 1.65), (r * .12, r * 1.72), (r * .26, r * 1.90)], 30, mat); b.cuts(0, 0, 6); b.noise(r * .10, 2.2 / r, seed)
    lump = [sphere(r * .42, u=10, v=6, at=(rnd.uniform(-.4, .4) * r, rnd.uniform(-.4, .4) * r, r * rnd.uniform(.42, .7))) for _ in range(3)]
    b = cloth(b, lump + [box(4, 4, .1, at=(0, 0, -.052))], frames=26, bend=.05, tension=8, mass=.25, pressure=1.2, shrink=-.18, thick=.004, air=2, fric=20, pin=lambda c: 1.0 if c.z > r * 1.62 else 0); b.noise_n(r * .018, 9 / r, seed, 2)
    n = sum(len(f.verts) - 2 for f in b.bm.faces); b.decimate(min(1, tris / n)); b.angle = 38
    top = b.bounds()[1][2]; q = b.copy(); bmesh.ops.delete(q.bm, geom=[f for f in q.bm.faces if min(v.co.z for v in f.verts) < r * 1.60], context='FACES'); q.bm.normal_update()
    for v in q.bm.verts: v.co -= v.normal * .0003
    b.add(q.flip())
    b.add(tube([(r * .11 * math.cos(a), r * .11 * math.sin(a), r * 1.655) for a in [2 * pi * i / 10 for i in range(10)]], r * .022, 'm_papel', 5, closed=True)); lo = b.bounds()[0][2]; return b.t(0, 0, -lo)


@prop('bolsas_basura')
def bolsas():
    P = Prop('bolsas_basura', 'Monton de bolsas atadas, una rajada con restos', ao=.3); rnd = random.Random(6)
    for i, (x, y, z, r, a, tl) in enumerate(((-.42, .05, 0, .34, 0, 6), (.14, .16, 0, .36, 70, -5), (.58, -.02, 0, .29, 150, 9), (-.08, -.32, 0, .27, 210, 14), (-.12, .08, .33, .28, 40, -14), (.38, .24, .30, .25, 300, 18))): P.add(bag(r, i, 850).r('Z', a).r('Y', tl).t(x, y, z - r * math.sin(abs(math.radians(tl))) * .55 - .012))
    for i, (x, y, a) in enumerate(((.30, -.40, 30), (.48, -.36, -50))): P.add(can(IR).r('X', 90).r('Z', a).t(x, y, .034))
    for i in range(5): P.add(sheet(lambda u, v: ((u - .5) * .20, (v - .5) * .26, .02 + .03 * noise.noise(V((u * 4, v * 4, i)))), 7, 8, .0008, 'm_papel').r('Z', i * 50).t(-.4 + i * .25, -.48 + .07 * (i % 2), 0))
    return P


def can(mat=IR, r=.033, h=.105, label=None, dent=0, seed=0, n=14):
    m = lathe([(0, .003), (r * .84, .003), (r * .88, 0), (r * .98, .0015), (r, .004), (r * .97, .007), (r * .97, h * .30), (r * .955, h * .32), (r * .97, h * .34), (r * .955, h * .36), (r * .97, h * .38), (r * .97, h - .007), (r, h - .004), (r * .98, h - .001), (r * .90, h), (r * .88, h - .003), (0, h - .003)], n, mat, angle=35)
    if label:
        g = sheet(lambda u, v: (r * .985 * math.cos(-pi / 2 + 2 * pi * (u - .5)), r * .985 * math.sin(-pi / 2 + 2 * pi * (u - .5)), .010 + (h - .02) * v), n, 1, 0, 'm_etiqueta', angle=60); g.bm.faces.ensure_lookup_table()
        for i, f in enumerate(g.bm.faces):
            f[g.keep] = 1
            for l, (a, b) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[g.uv].uv = ((i + a) / n, b)
        m.add(g)
    if dent: m.cuts(0, 0, 4); m.warp(lambda p: V((p.x * (1 - dent * max(0, p.x / r) * math.exp(-((p.z - h * .6) / (h * .2)) ** 2)), p.y, p.z)))
    return m


@prop('lata')
def lata():
    P = Prop('lata', 'Lata de conserva abollada con etiqueta (UV 360 grados)', ao=.03); P.add(can(IR, label=True, dent=.22, n=28)); return P


@prop('bote')
def bote():
    P = Prop('bote', 'Bote de pastillas/medicina con tapa y etiqueta', ao=.03); r = .024
    P.add(lathe([(0, .001), (r * .9, 0), (r, .003), (r, .062), (r * .92, .068), (r * .80, .070), (0, .070)], 24, 'm_plastico_claro', angle=40), lathe([(r * .92, .070), (r * .96, .071), (r * .96, .086), (r * .90, .089), (0, .0895)], 24, BK, angle=40))
    for i in range(24): P.add(box(.0012, .0016, .013, BK, 0, at=(r * .97, 0, .0785)).r('Z', i * 15))
    g = sheet(lambda u, v: ((r + .0003) * math.cos(-pi / 2 + 4.6 * (u - .5)), (r + .0003) * math.sin(-pi / 2 + 4.6 * (u - .5)), .010 + .045 * v), 18, 1, 0, 'm_etiqueta', angle=60); g.bm.faces.ensure_lookup_table()
    for i, f in enumerate(g.bm.faces):
        f[g.keep] = 1
        for l, (a, b) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[g.uv].uv = ((i + a) / 18, b)
    P.add(g); return P


@prop('banco_calle')
def banco():
    P = Prop('banco_calle', 'Banco urbano de fundicion y listones, uno partido', ao=.2); W = 1.75
    for x in (-.70, .70):
        side = [(-.30, 0), (-.235, 0), (-.225, .10), (-.20, .30), (-.17, .385), (.10, .365), (.17, .345), (.215, .20), (.26, 0), (.325, 0), (.29, .18), (.255, .37), (.275, .52), (.335, .84), (.290, .855), (.225, .56), (.195, .43), (.13, .405), (-.18, .43), (-.235, .425), (-.265, .33), (-.285, .10)]
        P.add(extrude(rnd2_(side, .018), .040, IR, .004, 1, 'YZ').t(x, 0, 0)); P.add(tube(catmull([(x, -.235, .42), (x, -.28, .54), (x, -.24, .635), (x, -.05, .655), (x, .14, .64), (x, .255, .60)], 4), .016, IR, 8), tube(catmull([(x, -.20, .30), (x, -.05, .22), (x, .08, .27), (x, .02, .34)], 4), .010, IR, 6), box(.10, .09, .014, IR, .003, at=(x, -.268, .007)), box(.10, .09, .014, IR, .003, at=(x, .292, .007)))
    for i in range(5):
        y = -.205 + i * .092; b = plank(W, .070, .034, 'm_madera_clara', 40 + i, .004, i == 2); b.t(0, y, .447 - .010 * i + (.006 if i == 0 else 0))
        if i == 3: P.add(b.copy().slice((.18, 0, 0), (1, .5, 0)), b.slice((.27, 0, 0), (-1, .3, 0)).r('Y', 9, (.70, 0, .43)))
        else: P.add(b)
    for i in range(4):
        z = .53 + i * .092; y = .228 + (z - .50) * .20; b = plank(W, .070, .030, 'm_madera_clara', 50 + i, .004, False).r('X', 79); 
        if i == 3: b.r('Y', 3.5).t(-.02, 0, -.03)
        P.add(b.t(0, y - .012, z))
    for x in (-.70, .70):
        for i in range(5): P.add(sphere(.009, IR, 8, 5).s(1, 1, .5).t(x, -.205 + i * .092, .467 - .010 * i))
    return P


def rnd2_(poly, r, n=3): return [(p.x, p.y) for p in fillet([V((a, b, 0)) for a, b in poly], r, n, True)]


@prop('arbol_muerto')
def arbol():
    P = Prop('arbol_muerto', 'Arbol seco 5 m', ao=.35); B = 'm_vegetal_seco'; rnd = random.Random(17); tot = [0]
    def limb(p, d, r, l, lev):
        n = {0: 9, 1: 7, 2: 5, 3: 4}[lev]; pts = [V(p)]; d = V(d).normalized(); ds = []
        for i in range(n):
            w = .20 if lev == 0 else .30; d = (d + V((rnd.uniform(-w, w), rnd.uniform(-w, w), rnd.uniform(-w, w) + (.10 if lev else .05)))).normalized(); pts.append(pts[-1] + d * l / n); ds.append(d.copy())
        end = .16 if lev == 0 else .22; sc = [1 - (1 - end) * (i / n) ** .9 for i in range(n + 1)]
        if lev == 0: sc[0] = 1.45; sc[1] = 1.02
        segs = {0: 14, 1: 8, 2: 5, 3: 3}[lev]; m = sweep(circ(r, segs), pts, B, scale=sc, angle=75)
        if lev == 0: m.cuts(0, 0, 16)
        if lev < 2: m.noise_n(r * (.16 if lev == 0 else .14), 2.2 / r * .5, lev + int(l * 10), 3)
        P.add(m)
        if lev == 3: return
        k = {0: 10, 1: 5, 2: 4}[lev]
        for i in range(k):
            f = (.36 if lev == 0 else .28) + (.64 if lev == 0 else .70) * (i + rnd.random() * .6) / k; f = min(.99, f); j = min(n - 1, int(f * n)); q = pts[j].lerp(pts[j + 1], f * n - j); a = rnd.uniform(0, 2 * pi) if lev else i * 2.4 + rnd.uniform(-.3, .3)
            t = ds[j]; u = t.orthogonal().normalized(); v = t.cross(u); dv = (t * rnd.uniform(.45, .9) + (u * math.cos(a) + v * math.sin(a)) * rnd.uniform(.7, 1.0)); s = 1 - f * .45
            limb(q - dv.normalized() * r * .2, dv, r * sc[j] * rnd.uniform(.42, .62), l * (rnd.uniform(.40, .56) if lev == 0 else rnd.uniform(.40, .60)) * s, lev + 1)
    limb((0, 0, -.05), (.10, .03, 1), .135, 4.5, 0)
    for i in range(6):  # root flare
        a = i * 1.05 + rnd.uniform(-.2, .2); P.add(sweep(circ(.055, 7), [(.10 * math.cos(a), .10 * math.sin(a), .22), (.18 * math.cos(a), .18 * math.sin(a), .07), (.36 * math.cos(a + .1), .36 * math.sin(a + .1), .0), (.5 * math.cos(a + .2), .5 * math.sin(a + .2), -.05)], B, scale=[1.1, 1.1, .7, .3], angle=75).noise(.015, 9, i))
    # snapped branch stub
    P.add(sweep(circ(.045, 9), [(.02, .02, 1.45), (.16, -.05, 1.60), (.30, -.10, 1.70), (.34, -.115, 1.73)], B, scale=[1, .8, .75, .30], angle=60).noise(.01, 14, 3)); return P


@prop('zapato_suelto')
def zapato():
    P = Prop('zapato_suelto', 'Zapato de cuero sin dueno, caido de lado, cordon suelto', ao=.05); L = []
    # sections along length y: toe (-) to heel (+): (y, half width, sole z, top z, x offset)
    S = [(-.142, .012, .012, .030, .012), (-.136, .026, .011, .042, .012), (-.120, .038, .010, .052, .010), (-.095, .046, .009, .058, .006), (-.06, .049, .009, .066, .002), (-.03, .047, .010, .080, -.002), (.0, .041, .012, .094, -.003), (.03, .036, .014, .101, -.002), (.06, .035, .015, .103, 0), (.09, .035, .014, .106, .001), (.115, .032, .013, .110, .002), (.132, .024, .013, .112, .002), (.139, .012, .014, .110, .002)]
    N = 18
    for y, w, z0, z1, ox in S:
        L.append([V((ox + w * math.copysign(abs(math.cos(t)) ** (.75 if math.sin(t) > 0 else .4), math.cos(t)) * (1 - .30 * max(0, math.sin(t)) * (y > -.04)), y, (z0 + z1) / 2 + (z1 - z0) / 2 * math.copysign(abs(math.sin(t)) ** .85, math.sin(t)))) for t in [2 * pi * i / N for i in range(N)]])
    up = loft(L, 'm_cuero', angle=70).recalc(); up.subdiv(1, .6); up.boolean(sweep([(-.024, 0), (-.016, -.030), (.016, -.030), (.024, 0), (.024, .06), (-.024, .06)], [(0, .020, .095), (0, .075, .105), (0, .128, .118)], BK, up=(0, 0, 1))); up.noise(.0022, 28, 4); up.angle = 60; P0 = [up]
    # opening collar, tongue, laces, eyelets
    P0.append(tube(catmull([(.022, .015, .090), (.0255, .06, .096), (.024, .10, .103), (.012, .128, .108), (-.008, .129, .108), (-.020, .10, .103), (-.0255, .06, .096), (-.022, .015, .090)], 4), .0032, 'm_cuero', 6)); P0.append(sheet(lambda u, v: ((u - .5) * (.040 + .008 * v), -.045 + v * .085, .083 + v * .045 - .010 * (2 * u - 1) ** 2 + .008 * math.sin(v * 5)), 6, 8, .003, 'm_cuero'))
    for i in range(4):
        y = -.040 + i * .018; z = .084 + i * .0065
        for s_ in (-1, 1): P0.append(tube([(s_ * .017, y, z - .002), (0, y + .006, z + .006), (-s_ * .017, y + .016, z + .004)], .0014, 'm_tela_gris', 5, 3)); P0.append(cyl(.0028, .002, CR, 8, .0005, at=(s_ * .0185, y, z)))
    P0 += [tube([(.016, .022, .108), (.045, .02, .098), (.060, -.01, .05), (.066, -.05, .012), (.085, -.09, .006)], .0014, 'm_tela_gris', 5, 5), tube([(-.016, .022, .108), (-.03, -.01, .112), (-.055, -.02, .075), (-.056, .02, .04), (-.060, .05, .012)], .0014, 'm_tela_gris', 5, 5)]
    # welted sole & heel, sole peeling at the toe
    def so(k, z0, z1, ya, yb):
        o = [];  R = [(y, w + k, ox) for y, w, _, _, ox in S if ya <= y <= yb]; pts = [(ox + w, y) for y, w, ox in R] + [(ox - w, y) for y, w, ox in R[::-1]]; return pts
    a = extrude(so(.004, 0, 0, -.15, .15), .009, BK, .0018, 1, 'XY').t(0, 0, .0135); a.cuts(0, 8, 0); a.warp(lambda p: V((p.x, p.y, p.z - .014 * max(0, (-p.y - .06) / .08) ** 1.5 + .002))); h = extrude(so(.002, 0, 0, .055, .15), .018, BK, .002, 1, 'XY').t(0, 0, .002); P0 += [a, h]
    for m in P0: m.r('Y', -7).r('Z', 14)
    lo = min(m.bounds()[0][2] for m in P0); P.add(*[m.t(0, 0, -lo) for m in P0]); return P


@prop('carrito_compra')
def carrito():
    P = Prop('carrito_compra', 'Carro de supermercado oxidado, rueda torcida; asidero hacia -Z (atras)', ao=.3); C = CR; r = .0022
    # basket corners: front narrow low; handle at +Y
    def pt(u, v, h):  # u across -1..1, v depth 0(front)..1(back), h 0..1
        w = (.20 + .055 * v) + (.035) * h; y = -.44 + .86 * v - .05 * (1 - v) * h + .05 * v * h; z = .52 + .10 * (1 - v) + h * (.40 - .10 * (1 - v)); return V((u * w, y, z))
    dent = lambda p: V((p.x - .03 * math.exp(-((p.y + .1) / .15) ** 2) * (p.x > .1), p.y, p.z))
    T = []
    for s_ in (-1, 1):
        for i in range(17): T.append(tube([pt(s_, i / 16, 0), pt(s_, i / 16, .5), pt(s_, i / 16, 1)], r, C, 4))
        for h in (.2, .45, .7): T.append(tube([pt(s_, k / 6, h) for k in range(7)], r, C, 4))
    for i in range(9): u = -1 + 2 * i / 8; T.append(tube([pt(u, 0, 1), pt(u, 0, 0), pt(u, .5, 0), pt(u, 1, 0)], r, C, 4)); T.append(tube([pt(u, 1, 0), pt(u, 1, 1)], r, C, 4))
    for k in range(9): T.append(tube([pt(-1, k / 8, 0), pt(1, k / 8, 0)], r, C, 4))
    for h in (.35, .7):
        for v in (0, 1): T.append(tube([pt(-1, v, h), pt(1, v, h)], r, C, 4))
    T.append(tube(fillet([pt(-1, 0, 1), pt(1, 0, 1), pt(1, 1, 1), pt(-1, 1, 1)], .04, 3, True), .0048, C, 7, closed=True)); T.append(tube(fillet([pt(-1, 0, 0), pt(1, 0, 0), pt(1, 1, 0), pt(-1, 1, 0)], .03, 3, True), .0042, C, 6, closed=True))
    for m in T: P.add(m.cuts(0, 0, 0).warp(dent))
    # frame
    for s_ in (-1, 1):
        P.add(tube(fillet([(s_ * .20, -.42, .14), (s_ * .24, .36, .16), (s_ * .25, .43, .30), (s_ * .275, .44, .90), (s_ * .275, .52, 1.0)], .06, 5), .0125, IR, 9)); P.add(tube(fillet([(s_ * .215, -.10, .150), (s_ * .215, -.30, .50), (s_ * .215, -.40, .60)], .05, 4), .010, IR, 8))
    P.add(tube([(-.20, -.42, .14), (.20, -.42, .14)], .011, IR, 8), tube([(-.24, .30, .158), (.24, .30, .158)], .011, IR, 8), tube([(-.29, .52, 1.0), (.29, .52, 1.0)], .013, 'm_tela_roja', 10), quad(.14, .022, 'm_etiqueta', (0, .5065, 1.0)).r('X', 0))
    for i in range(6): P.add(tube([(-.17 + i * .068, -.42, .142), (-.19 + i * .076, .30, .160)], .0024, IR, 4))
    for s_ in (-1, 1): P.add(box(.03, .05, .04, BK, .006, 2, at=(s_ * .275, .52, 1.0)))
    for x, y, a in ((-.20, -.40, 20), (.20, -.40, 74), (-.235, .33, -8), (.235, .33, 5)):
        g = [cyl(.058, .026, RB, 18, .006, 'X'), cyl(.030, .030, 'm_plastico_claro', 12, .003, 'X'), box(.004, .05, .085, IR, .001, at=(-.019, .008, .034)), box(.004, .05, .085, IR, .001, at=(.019, .008, .034)), box(.044, .05, .005, IR, .001, at=(0, .008, .078)), cyl(.005, .048, IR, 6, axis='X'), cyl(.012, .03, IR, 8, at=(0, .015, .09))]
        for m in g: P.add(m.t(0, -.015, .058).r('Z', a).t(x, y, 0))
    # child-seat flap in plastic, some remains
    P.add(sheet(lambda u, v: ((u - .5) * .44, .36 - .06 * v, .64 + .20 * v), 6, 4, .004, 'm_plastico_claro')); P.add(can(IR, label=True, dent=.2).r('Y', 90).r('Z', 30).t(.05, -.1, .62), box(.16, .22, .05, 'm_carton', .003, cuts=(3, 3, 0)).noise(.008, 9, 1).r('Z', 20).r('X', 6).t(-.06, .10, .575)); return P


@prop('valla_obra')
def valla():
    P = Prop('valla_obra', 'Valla metalica 2.2 m, barrotes doblados', ao=.2); W, H = 2.2, 1.08; rnd = random.Random(3)
    P.add(tube(fillet([(-W / 2, 0, .06), (-W / 2, 0, H), (W / 2, 0, H), (W / 2, 0, .06)], .10, 5), .019, MP, 10), tube([(-W / 2, 0, .22), (W / 2, 0, .22)], .015, MP, 8), tube([(-W / 2, 0, .06), (-W / 2, 0, .0)], .019, MP, 10), tube([(W / 2, 0, .06), (W / 2, 0, 0)], .019, MP, 10)); n = 17
    for i in range(n):
        x = -W / 2 + W * (i + 1) / (n + 1); b = .10 * math.exp(-((i - 11) / 1.6) ** 2); 
        if i == 5: P.add(tube([(x, 0, .22), (x + .01, -.03, .45), (x + .05, -.12, .66)], .0075, MP, 6, 4)); continue
        P.add(tube([(x, 0, .22), (x + b * .3, b, .5), (x + b * .5, b * 1.2, .75), (x, 0, H)], .0075, MP, 6, 3 if b > .01 else 0))
    for x in (-W / 2 + .28, W / 2 - .28): P.add(tube(fillet([(x, -.28, .012), (x, -.20, .10), (x, 0, .16), (x, .20, .10), (x, .28, .012)], .06, 4), .017, IR, 8), cyl(.024, .05, IR, 10, .004, 'X', (x, 0, .165)))
    for z in (.40, .85): P.add(tube([(W / 2 + .019, 0, z), (W / 2 + .06, 0, z), (W / 2 + .06, 0, z - .08)], .008, IR, 6)); P.add(tube([(-W / 2 - .03 + .022 * math.cos(a), .022 * math.sin(a), z) for a in [2 * pi * i / 10 for i in range(10)]], .007, IR, 6, closed=True))
    P.add(box(.60, .004, .30, 'm_plastico_claro', .002, cuts=(5, 0, 3), at=(-.42, -.013, .72)).noise(.005, 5, 4).r('Y', -4, (-.7, 0, .85))); s = quad(.56, .26, 'm_etiqueta', (-.42, -.022, .72)).r('Y', -4, (-.7, 0, .85)); P.add(s)
    # torn barrier tape
    P.add(sheet(lambda u, v: (.35 + u * .55, -.022 - .05 * math.sin(u * 3) + .012 * math.sin(u * 20 + v), .95 - .55 * u ** 1.6 + (v - .5) * .07 * math.cos(u * 5)), 22, 1, .0008, 'm_tela_roja')); return P


def chunk(sx, sy, sz, mat, seed, cuts=5, rough=.012, sub=1):
    """Broken masonry lump: slab hacked by random planes with rough fracture faces."""
    rnd = random.Random(seed); m = box(sx, sy, sz, mat, 0)
    for i in range(cuts):
        a = rnd.uniform(0, 2 * pi); n = V((math.cos(a), math.sin(a), rnd.uniform(-.45, .45))).normalized(); m.slice(n * rnd.uniform(.28, .46) * min(sx, sy) * (1 + .5 * abs(n.x) * (sx / sy - 1)), n)
    m.tri(); L = max(sx, sy) * .42
    for _ in range(sub):
        es = [e for e in m.bm.edges if e.calc_length() > L * .8]
        if es: bmesh.ops.subdivide_edges(m.bm, edges=es, cuts=1); m.tri()
    m.noise(rough + .022 * max(sx, sy), 1.5 / L, seed, 2); m.noise(.006 * max(sx, sy) + .001, 7 / L, seed + 9, 2); m.angle = 34; return m


def brick(seed, broken=False):
    m = box(.235, .112, .055, LA, .003, cuts=(3, 1, 0)); m.noise(.0025, 25, seed)
    if broken: m.slice((.02 + .04 * math.sin(seed), 0, 0), (1, .35 * math.cos(seed), .3)); m.noise(.003, 30, seed + 5)
    if seed % 3 == 0: m.add(box(.12, .08, .010, HO, .003, cuts=(2, 2, 0), at=(-.03, 0, .031)).noise(.005, 30, seed))
    m.angle = 40; return m


def rubble(name, notes, R, big, n_mid, n_brick, n_small, rebar, seed, hbase=.16):
    P = Prop(name, notes, ao=.32); rnd = random.Random(seed)
    # compacted core mound of dust/gravel
    def f(u, v):
        a = 2 * pi * u; r = R * v * (1 + .42 * noise.noise(V((math.cos(a) * 1.3, math.sin(a) * 1.3, seed)))); x, y = r * math.cos(a), r * math.sin(a) * .8
        return (x, y, hbase * R * (math.cos(v * pi) * .5 + .5) * (1 + .9 * noise.noise(V((x * 3, y * 3, seed)))) + .045 * noise.noise(V((x * 9, y * 9, 1))) * (1 - v) - .004 - .05 * R * max(0, v - .86) / .14)
    P.add(mound(f))
    parts = []; z = .35
    for i, (sx, sy, sz) in enumerate(big):
        c = chunk(sx, sy, sz, HO, seed * 31 + i, 4, .006, 3); a = rnd.uniform(0, 6.28); parts.append(c.r('X', rnd.uniform(-8, 8) * (4 if R > 1.2 else 1)).r('Z', math.degrees(a)).t((rnd.uniform(-.25, .25) if R < 1.2 else .42 * math.cos(i * 2.2)) * R, (rnd.uniform(-.2, .2) if R < 1.2 else .36 * math.sin(i * 2.2)) * R, z)); z += sz + (.22 if R < 1.2 else .55)
    def ring(k): a = rnd.uniform(0, 6.28); q = R * k * math.sqrt(rnd.random()); return q * math.cos(a), q * math.sin(a) * .8
    for i in range(n_mid): s = rnd.uniform(.14, .30); x, y = ring(.75); parts.append(chunk(s, s * rnd.uniform(.6, 1), s * rnd.uniform(.35, .7), HO, seed * 77 + i, 5, .006, 2).r('X', rnd.uniform(0, 360)).r('Z', rnd.uniform(0, 360)).t(x, y, z)); z += .20
    for i in range(n_brick): x, y = ring(.9); parts.append(brick(i + seed, i % 2 == 0).r('X', rnd.uniform(0, 360)).r('Z', rnd.uniform(0, 360)).t(x, y, z)); z += .13
    for i in range(n_small): s = rnd.uniform(.05, .11); x, y = ring(1.0); parts.append(chunk(s, s * .8, s * .6, HO if i % 3 else LA, seed * 13 + i, 4, .006, 0).t(x, y, z)); z += .07
    core = mound(f); core.t(0, 0, 0)
    out = settle_on(parts, core, 170, R); P.add(*out)
    # rebar growing out of the largest slabs
    for i in range(rebar):
        b = out[i % len(big)]; lo, hi = b.bounds(); c = V((lo + hi) / 2); a = rnd.uniform(0, 6.28); d = V((math.cos(a), math.sin(a) * .8, rnd.uniform(.0, .5))); p = [c, c + d * .30, c + d * .48 + V((rnd.uniform(-.08, .08), rnd.uniform(-.08, .08), rnd.uniform(.0, .12))), c + d * .62 + V((rnd.uniform(-.15, .15), rnd.uniform(-.1, .1), rnd.uniform(.05, .32)))]; q = catmull(p, 5); q = [V((k.x, k.y, max(.012, k.z))) for k in q]; P.add(sweep(circ(.0065, 6), q, IR, scale=[1 + .16 * (j % 2) for j in range(len(q))]))
    # shards bedded into the mound
    bv = BVHTree.FromBMesh(core.bm)
    for i in range(int(34 * R + 14)):
        a = rnd.uniform(0, 6.28); q = R * .95 * math.sqrt(rnd.random()); s = rnd.choice((.04, .06, .08, .11, .15)); x, y = q * math.cos(a), q * math.sin(a) * .8; h = bv.ray_cast(V((x, y, 5)), V((0, 0, -1)))[0]
        if h is None: continue
        c = chunk(s, s * rnd.uniform(.5, .9), s * rnd.uniform(.3, .7), LA if i % 5 in (1, 3) else ('m_madera_oscura' if i % 11 == 0 else HO), seed * 9 + i, 4, .003, 0); P.add(c.r('X', rnd.uniform(-60, 60)).r('Z', rnd.uniform(0, 360)).t(x, y, max(h.z, 0) + s * .10))
    if R > .9:  # snapped floorboards and a bent pipe thrown on top
        for i in range(2 if R < 1.2 else 4):
            a = rnd.uniform(0, 6.28); b = plank(rnd.uniform(.6, 1.1) * R, .11, .024, 'm_madera_clara', seed + i, .01, True); lo = R * .35; x, y = lo * math.cos(a), lo * math.sin(a); h = bv.ray_cast(V((x, y, 5)), V((0, 0, -1)))[0]; P.add(b.r('Y', rnd.uniform(6, 20)).r('Z', math.degrees(a) + rnd.uniform(-40, 40)).t(x, y, (h.z if h else 0) + .10))
    # gravel scatter
    for i in range(int(26 * R)):
        a = rnd.uniform(0, 6.28); q = R * rnd.uniform(.75, 1.22); s = rnd.uniform(.015, .045); P.add(chunk(s, s * .8, s * .7, HO if i % 4 else LA, seed * 5 + i, 3, .003, 0).r('X', rnd.uniform(0, 90)).t(q * math.cos(a), q * math.sin(a) * .8, s * .22))
    return P


def mound(f):
    m = sheet(f, 30, 9, 0, 'm_ceniza', True, 60); m.merge(1e-4); m.bm.normal_update()
    if sum(x.normal.z * x.calc_area() for x in m.bm.faces) < 0: m.flip()
    return m


def settle_on(parts, ground, frames, R):
    """Rigid-body settle parts on a mesh ground."""
    sc = bpy.context.scene; bpy.ops.rigidbody.world_add(); w = sc.rigidbody_world; w.collection = bpy.data.collections.new('rb'); w.point_cache.frame_end = frames; w.substeps_per_frame = 10; w.solver_iterations = 20; objs = []
    from lib import _obj
    def reg(o, t, shape):
        with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]): bpy.ops.rigidbody.object_add(type=t)
        r = o.rigid_body; r.collision_shape = shape; r.friction = .95; r.restitution = 0; r.use_margin = True; r.collision_margin = .0; r.linear_damping = .2; r.angular_damping = .45; return r
    for p in parts:
        o = _obj(p); lo, hi = p.bounds(); c = V((lo + hi) / 2); o.data.transform(Matrix.Translation(-c)); o.location = c; r = reg(o, 'ACTIVE', 'CONVEX_HULL'); s = hi - lo; r.mass = max(.1, 1500 * float(s[0] * s[1] * s[2])); objs.append(o)
    g = _obj(ground); reg(g, 'PASSIVE', 'MESH'); walls = []
    for i in range(12):  # temporary funnel so nothing scatters
        a = 2 * pi * i / 12; k = _obj(box(.4, R * .75, 14, b=0)); k.matrix_world = Matrix.Translation((R * 1.12 * math.cos(a), R * .95 * math.sin(a), 0)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(math.radians(9), 4, 'Y') @ Matrix.Translation((.2, 0, 6.9)); bpy.context.view_layer.update(); r = reg(k, 'PASSIVE', 'BOX'); r.friction = .1; walls.append(k)
    h = _obj(box(20, 20, 1, b=0)); h.location.z = -.5; reg(h, 'PASSIVE', 'BOX')
    for f in range(1, frames + 1): sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); mw = [o.evaluated_get(dg).matrix_world.copy() for o in objs]; out = []
    for p, o, m in zip(parts, objs, mw):
        b = bmesh.new(); b.from_mesh(o.data); q = M(b, None, p.angle); q.x(m); out.append(q)
    for o in objs + walls + [g, h]: d = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(d)
    bpy.ops.rigidbody.world_remove(); sc.frame_set(1); return out


@prop('escombros_1')
def esc1(): return rubble('escombros_1', 'Monton pequeno ~1.2 m: ladrillo y cascote', .55, [(.42, .30, .11)], 5, 10, 10, 2, 3)
@prop('escombros_2')
def esc2(): return rubble('escombros_2', 'Monton medio ~2 m: losas de forjado con ferralla', .95, [(.95, .70, .16), (.70, .50, .16), (.55, .5, .14)], 9, 13, 14, 6, 8)
@prop('escombros_3')
def esc3(): return rubble('escombros_3', 'Monton grande ~3 m: losas, pilar, ladrillo y ferralla', 1.45, [(1.35, .95, .20), (1.10, .80, .18), (1.3, .28, .28), (.85, .7, .18), (.7, .5, .16)], 14, 18, 18, 9, 12, .2)


@prop('cabina_telefono')
def cabina():
    P = Prop('cabina_telefono', 'Cabina telefonica acristalada, auricular descolgado, cristal roto', ao=.35); W, H = .92, 2.25; F = MP
    P.add(box(W + .04, W + .04, .09, HO, .01, at=(0, 0, .045)), box(W, W, .02, IR, .003, at=(0, 0, .10), cuts=(2, 2, 0)))
    for x in (-1, 1):
        for y in (-1, 1): P.add(box(.055, .055, H - .30, F, .008, 2, at=(x * (W / 2 - .03), y * (W / 2 - .03), .10 + (H - .30) / 2), cuts=(0, 0, 3)))
    P.add(box(W + .06, W + .06, .24, F, .025, 3, at=(0, 0, H - .08), cuts=(3, 3, 0)), box(W - .08, W - .08, .02, 'm_plastico_claro', .003, at=(0, 0, H - .205)))
    for a in (0, 90, 180, 270): P.add(quad(.70, .13, 'm_etiqueta', (0, -W / 2 - .0315, H - .08)).r('Z', a))
    # three glazed sides (back, left, right), open front with half door jamb
    for a in (90, 180, 270):
        g = [box(W - .11, .03, .045, F, .005, at=(0, -W / 2 + .03, z)) for z in (.32, 1.12, H - .245)]; g += [rloft([(W - .11, .715, .02, .006), (W - .11, .715, .02, -.006), (W - .135, .69, .015, -.008), (W - .14, .685, .015, .006)], RB, 2, ring=True).t(0, -W / 2 + .03, .725), rloft([(W - .11, .83, .02, .006), (W - .11, .83, .02, -.006), (W - .135, .805, .015, -.008), (W - .14, .80, .015, .006)], RB, 2, ring=True).t(0, -W / 2 + .03, 1.56), box(W - .11, .012, .19, F, .003, at=(0, -W / 2 + .03, .205))]
        g.append(box(W - .13, .006, .71, 'm_cristal', 0, at=(0, -W / 2 + .03, .725)))
        if a == 270: w, z0 = (W - .13) / 2, 1.15; g.append(extrude([(-w, z0), (w, z0), (w, z0 + .30), (w * .7, z0 + .12), (w * .35, z0 + .20), (w * .1, z0 + .05), (-w * .3, z0 + .16), (-w * .55, z0 + .42), (-w * .85, z0 + .55), (-w, z0 + .81)], .006, 'm_cristal_roto', 0).t(0, -W / 2 + .03, 0))
        else: g.append(box(W - .13, .006, .82, 'm_cristal', 0, at=(0, -W / 2 + .03, 1.56)))
        for m in g: P.add(m.r('Z', a))
    P.add(box(W - .11, .03, .045, F, .005, at=(0, -W / 2 + .03, H - .245)))
    # payphone
    y = W / 2 - .06; P.add(box(.46, .02, .72, IR, .004, at=(0, y, 1.42))); b = rloft([(.24, .44, .02, 0), (.25, .45, .022, -.01), (.25, .45, .022, -.13), (.235, .435, .02, -.145)], CR, 3, True, True, angle=35); P.add(b.t(.05, y - .01, 1.42)); fy = y - .156
    P.add(box(.14, .004, .035, BK, .002, at=(.07, fy, 1.585)), quad(.13, .05, 'm_etiqueta', (.07, fy - .0008, 1.525)))
    for r_ in range(4):
        for c in range(3): P.add(box(.020, .010, .016, 'm_plastico_claro', .002, at=(.035 + c * .028, fy - .003, 1.465 - r_ * .024)))
    P.add(box(.05, .012, .008, BK, .002, at=(.145, fy, 1.47)), cyl(.013, .008, CR, 12, .002, 'Y', (.145, fy, 1.42)), box(.08, .03, .05, BK, .006, 2, at=(.05, fy, 1.245)), box(.05, .05, .10, BK, .008, 2, at=(-.045, fy, 1.52)), box(.05, .05, .05, BK, .008, 2, at=(-.045, fy, 1.36)))
    # dangling handset with armoured cord
    cord = catmull([(-.05, fy, 1.24), (-.06, fy - .05, 1.10), (-.09, fy - .06, .90), (-.115, fy - .055, .76)], 9); P.add(sweep(circ(.0048, 7), cord, CR, scale=[1 + .15 * (i % 2) for i in range(len(cord))]))
    hs = [sweep(rrect(.030, .024, .008, 2), catmull([(0, 0, -.075), (0, .010, -.03), (0, .010, .03), (0, 0, .075)], 4), BK), lathe([(0, 0), (.026, 0), (.029, .005), (.027, .022), (.015, .032), (0, .034)], 18, BK).r('X', 90).t(0, -.018 + .034 - .02, .078), lathe([(0, 0), (.026, 0), (.029, .005), (.027, .022), (.015, .032), (0, .034)], 18, BK).r('X', 90).t(0, -.018 + .034 - .02, -.078)]
    for m in hs: P.add(m.r('X', 180).r('Y', 9).r('Z', 35).t(-.125, fy - .055, .67))
    P.add(box(.34, .20, .018, IR, .004, at=(0, y - .11, 1.06)), box(.02, .16, .10, IR, .003, at=(.14, y - .09, 1.01)), box(.02, .16, .10, IR, .003, at=(-.14, y - .09, 1.01)))
    d = box(.20, .28, .045, 'm_papel', .006, 2, cuts=(4, 3, 1)); P.add(d.noise(.007, 14, 2).r('Z', 15).t(-.02, y - .12, 1.092)); return P


@prop('estante_tienda')
def estante():
    P = Prop('estante_tienda', 'Gondola metalica casi vacia, balda vencida', ao=.3); W, D, H = 1.20, .46, 1.65; F = MP; rnd = random.Random(9)
    for x in (-1, 1): P.add(box(.035, .06, H, F, .004, at=(x * (W / 2 - .018), D / 2 - .03, H / 2))); [P.add(box(.012, .004, .020, BK, 0, at=(x * (W / 2 - .018), D / 2 - .0615, .12 + i * .06))) for i in range(25)]
    P.add(box(W - .06, .012, H - .10, F, .002, cuts=(5, 0, 7), at=(0, D / 2 - .02, H / 2 + .03)).noise(.003, 4, 2)); 
    for i in range(22): P.add(box(W - .08, .003, .004, BK, 0, at=(0, D / 2 - .0275, .20 + i * .062)))
    P.add(box(W, D, .02, F, .004, cuts=(5, 2, 0), at=(0, 0, .13)), box(W, .02, .12, F, .004, cuts=(4, 0, 0), at=(0, -D / 2 + .01, .06)), box(.02, D, .12, F, .004, at=(-W / 2 + .01, 0, .06)), box(.02, D, .12, F, .004, at=(W / 2 - .01, 0, .06)))
    def shelf(z, tilt=0, roll=0):
        g = [box(W - .04, D - .10, .016, F, .003, cuts=(6, 2, 0), at=(0, -.02, 0)), box(W - .04, .006, .038, 'm_plastico_claro', .002, cuts=(5, 0, 0), at=(0, -D / 2 + .028, .002))]
        for s_ in (-1, 1): g.append(extrude([(D / 2 - .06, -.10), (D / 2 - .06, .012), (-D / 2 + .05, .012), (-D / 2 + .05, -.02)], .004, F, .001, 1, 'YZ').t(s_ * (W / 2 - .025), 0, -.01))
        for x in (-.42, -.1, .3): g.append(quad(.06, .030, 'm_etiqueta', (x, -D / 2 + .0245, .002)))
        return [m.r('X', tilt, (0, D / 2 - .06, 0)).r('Y', roll).t(0, 0, z) for m in g]
    P.add(*shelf(.52)); P.add(*shelf(.90, 9, 0)); P.add(*shelf(1.28))
    for x, y, z, k in ((-.38, -.02, .14, 0), (-.29, .06, .14, 0), (.40, .02, .529, 0), (.31, -.05, .529, 0), (.36, -.12, .529, 1), (-.45, .05, 1.289, 0), (.10, .0, 1.289, 1)):
        c = can(IR if k == 0 else CR, label=True, dent=rnd.uniform(0, .2)); 
        if k: c.r('Y', 90).r('Z', rnd.uniform(0, 180)).t(0, 0, .033)
        P.add(c.r('Z', rnd.uniform(-60, 60) if not k else 0).t(x, y, z))
    P.add(box(.18, .07, .24, 'm_carton', .002, cuts=(2, 0, 3)).noise(.008, 8, 1).r('X', -84).r('Z', 24).t(-.12, -.02, .57), box(.30, .22, .16, 'm_carton', .003, cuts=(3, 2, 2)).noise(.014, 6, 4).r('Z', -12).t(.25, .02, .222)); P.add(lathe([(0, 0), (.03, 0), (.033, .004), (.033, .10), (.022, .13), (.022, .15), (0, .15)], 18, 'm_cristal').t(-.22, .08, 1.289)); return P


@prop('mostrador_tienda')
def mostrador():
    P = Prop('mostrador_tienda', 'Mostrador con caja registradora antigua, cajon abierto; atencion por -Z', ao=.3); W, D, H = 1.70, .62, .94; M1, MC = 'm_madera_oscura', 'm_madera_clara'
    P.add(box(W + .06, D + .06, .035, MC, .008, 2, cuts=(9, 4, 0), at=(0, 0, H - .018)).noise(.0015, 6, 1), box(W, .02, H - .10, M1, .002, cuts=(8, 0, 4), at=(0, -D / 2 + .01, .05 + (H - .10) / 2)))
    for x in (-1, 1): P.add(box(.022, D, H - .04, M1, .003, cuts=(0, 3, 4), at=(x * (W / 2 - .011), 0, (H - .04) / 2)))
    P.add(box(W + .01, .03, .09, M1, .005, 2, at=(0, -D / 2 - .008, .047)), box(W, .02, .06, M1, .004, 2, at=(0, -D / 2 - .008, H - .07)), box(W - .04, D - .06, .02, M1, .002, cuts=(5, 2, 0), at=(0, .02, .45)), box(W - .04, D - .06, .02, M1, .002, cuts=(5, 2, 0), at=(0, .02, .08)))
    n = 17
    for i in range(n):  # tongue-and-groove front, two slats kicked in
        if i in (11,): continue
        x = -W / 2 + W * (i + .5) / n; s = box(W / n - .004, .012, H - .20, M1, .003, cuts=(0, 0, 3), at=(x, -D / 2 - .006, .095 + (H - .20) / 2)); 
        if i in (10, 12): s.r('Y', 2.5 if i == 10 else -3, (x, 0, .8)).r('X', 3, (0, -D / 2, .84))
        P.add(s)
    # cash register: 60s-80s mechanical
    R = []; cx = .35; C2 = MP
    R.append(box(.42, .40, .10, C2, .010, 2, at=(0, 0, .05))); prof = [(-.19, .10), (-.19, .155), (-.05, .245), (-.02, .33), (.0, .36), (.12, .36), (.19, .30), (.19, .10)]; R.append(extrude(prof, .38, C2, .012, 2, 'YZ', 40))
    n1 = V((0, -.09, .14)).normalized(); a = math.degrees(math.atan2(.09, .14)); 
    for r_ in range(5):
        for c in range(7): k = cyl(.0095, .016, 'm_plastico_claro' if c < 5 else 'm_tela_roja', 10, .002).r('X', a); y = -.175 + r_ * .026; R.append(k.t(-.13 + c * .035, y, .1655 + (y + .19) * .643 + .012))
    R += [box(.30, .012, .055, BK, .004, at=(0, -.046, .292)).r('X', -19, (0, -.036, .292)), quad(.26, .038, 'm_etiqueta', (0, -.0555, .292)).r('X', -19, (0, -.036, .292)), box(.30, .05, .02, CR, .005, 2, at=(0, .06, .365))]
    R += [box(.385, .36, .075, C2, .006, 2, at=(0, -.12, .052)).r('Z', 0), box(.36, .005, .055, 'm_plastico_negro', 0, at=(0, -.302, .052))]
    dr = [box(.38, .014, .078, C2, .005, 2, at=(0, -.355, .052)), box(.37, .30, .006, BK, 0, at=(0, -.20, .020))] + [box(.006, .30, .05, C2, .001, at=(x, -.20, .045)) for x in (-.185, -.09, 0, .09, .185)] + [box(.09, .018, .012, CR, .004, 2, at=(0, -.370, .06))]
    R = [m for i, m in enumerate(R) if i not in (len(R) - 2, len(R) - 1)] + dr
    R += [cyl(.012, .05, CR, 10, .002, 'X', (.205, .02, .22)), tube([(.225, .02, .22), (.23, -.05, .27), (.23, -.09, .33)], .007, CR, 8, 3), sphere(.018, BK, 10, 7, (.23, -.092, .335)), cyl(.022, .10, 'm_papel', 14, .002, 'X', (-.10, .08, .385)), sheet(lambda u, v: (-.10 + (u - .5) * .08, .06 - .10 * v - .02 * math.sin(v * 4), .405 - .10 * v ** 2 + .01 * math.sin(v * 9)), 3, 10, .0006, 'm_papel')]
    for m in R: P.add(m.r('Z', 186).t(cx, .02, H))  # clerk side faces +Y
    P.add(box(.20, .28, .008, 'm_carton', .001, cuts=(3, 3, 0)).noise(.004, 8, 1).r('Z', 14).t(-.45, .0, H + .006), can(IR, label=True, dent=.25).r('Y', 90).r('Z', 60).t(-.15, -.12, H + .033))
    P.add(lathe([(0, 0), (.055, 0), (.058, .003), (.062, .13), (.060, .13), (.056, .006), (0, .005)], 20, 'm_cristal').t(-.68, -.10, H)); return P


@prop('sillaruedas')
def sillaruedas():
    P = Prop('sillaruedas', 'Silla de ruedas de hospital, reposapies caido', ao=.25); C, LE = CR, 'm_cuero'; tw = .235
    for s_ in (-1, 1):
        x = s_ * tw
        P.add(tube(fillet([(x, -.22, .22), (x, -.22, .49), (x, .20, .49)], .03, 3), .0115, C, 9), tube(fillet([(x, .20, .16), (x, .20, .88), (x, .32, .93)], .05, 4), .0115, C, 9), tube([(x, -.22, .22), (x, .20, .20)], .0115, C, 9), tube(fillet([(x, -.22, .49), (x, -.20, .70), (x, .20, .70)], .04, 4), .0105, C, 9), tube([(x, .31, .926), (x, .40, .962)], .0165, BK, 10), box(.045, .28, .028, LE, .010, 2, at=(x, .0, .722)))
        P.add(sheet(lambda u, v: (x, -.19 + .38 * u, .50 + .195 * v), 3, 2, .004, 'm_metal_pintado'))
        # footrest arm
        dn = s_ > 0; P.add(tube(fillet([(x, -.22, .47), (x, -.30, .46), (x * .95, -.40, .13)], .05, 4), .0105, C, 9)); fp = box(.15, .17, .010, 'm_metal_pintado', .004, 1); P.add(fp.t(-s_ * .075, 0, 0).r('Y', 0 if dn else s_ * 74).t(x * .95, -.42, .115))
        # wheels
        wx = s_ * (tw + .055); r = .30; q = [tube([(0, r * math.cos(a), r * math.sin(a)) for a in [2 * pi * i / 40 for i in range(40)]], .0135, RB, 8, closed=True), tube([(0, (r - .018) * math.cos(a), (r - .018) * math.sin(a)) for a in [2 * pi * i / 40 for i in range(40)]], .0085, C, 6, closed=True), tube([(s_ * .035, (r - .035) * math.cos(a), (r - .035) * math.sin(a)) for a in [2 * pi * i / 40 for i in range(40)]], .0075, C, 6, closed=True), cyl(.022, .06, C, 14, .003, 'X'), cyl(.007, .13, C, 8, axis='X')]
        for i in range(24):
            a = 2 * pi * i / 24; b = a + (.35 if i % 2 else -.35); sx = .022 if i % 4 < 2 else -.022
            if s_ > 0 and i in (5, 6): continue
            q.append(tube([(sx, .018 * math.cos(b), .018 * math.sin(b)), (0, (r - .022) * math.cos(a), (r - .022) * math.sin(a))], .0014, C, 4))
        for i in range(6): a = 2 * pi * i / 6; q.append(tube([(0, (r - .020) * math.cos(a), (r - .020) * math.sin(a)), (s_ * .035, (r - .035) * math.cos(a), (r - .035) * math.sin(a))], .003, C, 5))
        for m in q: P.add(m.r('Y', s_ * -1.5).t(wx, .17, r + .0135))
        # caster
        g = [cyl(.065, .028, RB, 18, .006, 'X'), cyl(.03, .032, 'm_plastico_claro', 12, .003, 'X'), box(.005, .03, .10, C, .001, at=(.022, 0, .035)), box(.005, .03, .10, C, .001, at=(-.022, 0, .035)), box(.05, .035, .008, C, .002, at=(0, 0, .088)), cyl(.011, .10, C, 8, at=(0, 0, .13))]
        for m in g: P.add(m.t(0, .03, .065).r('Z', 25 if s_ > 0 else -50).t(x, -.235, 0))
    for a, b in (((-tw, -.05, .20), (tw, -.05, .48)), ((tw, .0, .20), (-tw, .0, .48))): P.add(tube([a, b], .010, C, 8))
    P.add(sheet(lambda u, v: ((u - .5) * 2 * tw, -.21 + .41 * v, .498 - .035 * math.sin(pi * u) + .004 * noise.noise(V((u * 5, v * 6, 1)))), 12, 8, .006, LE)); P.add(sheet(lambda u, v: ((u - .5) * 2 * tw, .20 + .04 * math.sin(pi * u) * math.sin(.4 + v * 2.2), .52 + .36 * v + .008 * math.sin(pi * u)), 12, 7, .006, LE))
    P.add(sheet(lambda u, v: ((u - .5) * .02 + .10 + .02 * u, .238, .60 + .12 * v), 1, 5, .0008, 'm_plastico_claro')) if 0 else None
    return P
