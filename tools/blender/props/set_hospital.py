"""Hospital / memory props."""
from lib import *
from set_street import IR, MP, BK, CR, HO, RB

PW = 'm_plastico_claro'


def castor(r=.06, brake=True):
    g = [cyl(r, .026, RB, 18, .006, 'X'), cyl(r * .55, .030, PW, 12, .003, 'X'), box(.004, .04, r * 1.5, CR, .001, at=(.020, .008, r * .6)), box(.004, .04, r * 1.5, CR, .001, at=(-.020, .008, r * .6)), box(.044, .04, .006, CR, .001, at=(0, .008, r * 1.33)), cyl(.010, .05, CR, 8, at=(0, .015, r * 1.7))]
    if brake: g.append(box(.03, .05, .008, 'm_tela_roja', .002, at=(0, -r * .75, r * 1.0)).r('X', -20, (0, -r * .7, r)))
    return [m.t(0, -.015, r) for m in g]


@prop('cama_hospital')
def cama_hospital():
    P = Prop('cama_hospital', 'Cama articulada, sabana y almohada con hueco; barandillas hijo baranda_izq/baranda_der; cabecero al fondo (-Z Godot)', ao=.28); W, L = .92, 2.04; F = MP; zf = .46
    # chassis
    for s_ in (-1, 1):
        P.add(box(.035, L - .10, .06, F, .006, 2, at=(s_ * (W / 2 - .05), 0, zf), cuts=(0, 6, 0)))
        P.add(tube([(s_ * .33, -.80, .22), (s_ * .33, .80, .22)], .018, F, 9))
        for y in (-.80, .80): P.add(tube([(s_ * .33, y, .22), (s_ * .33, y * .98, .13)], .018, F, 9)); P.add(*[m.r('Z', 25 * s_ + y * 60).t(s_ * .33, y, 0) for m in castor()])
        P.add(tube([(s_ * .30, -.55, .22), (s_ * .34, .25, zf - .03)], .015, IR, 8), tube([(s_ * .30, .55, .22), (s_ * .34, -.25, zf - .03)], .015, IR, 8))
    for y in (-.80, .80): P.add(tube([(-.33, y, .22), (.33, y, .22)], .016, F, 9))
    for y in (-.98, -.4, .35, .98): P.add(box(W - .10, .035, .035, F, .004, at=(0, y, zf)))
    P.add(tube([(.12, -1.02, .40), (.12, -1.10, .40), (.12, -1.10, .34), (.12, -1.14, .34)], .008, CR, 7), cyl(.012, .06, BK, 9, .003, 'Y', (.12, -1.17, .34)))
    # head & foot boards: tubular hoop with laminate panel
    for y, h in ((L / 2, 1.06), (-L / 2, .86)):
        P.add(tube(fillet([(-W / 2 + .03, y, zf - .06), (-W / 2 + .03, y, h), (W / 2 - .03, y, h), (W / 2 - .03, y, zf - .06)], .10, 6), .0165, CR, 10)); P.add(rloft([(W - .15, h - zf - .17, .03, -.009), (W - .14, h - zf - .16, .035, -.005), (W - .14, h - zf - .16, .035, .005), (W - .15, h - zf - .17, .03, .009)], PW, 3, True, True).t(0, y, (h + zf) / 2 + .0)); 
        for z in (h - .13, zf + .10): P.add(*[box(.05, .024, .03, CR, .004, at=(s_ * (W / 2 - .055), y, z)) for s_ in (-1, 1)])
    P.add(box(.24, .004, .31, 'm_metal_oxidado', .002, at=(0, -L / 2 - .022, .70)).r('X', 2), quad(.21, .285, 'm_foto', (0, -L / 2 - .0265, .695)).r('X', 2), box(.09, .012, .02, CR, .003, at=(0, -L / 2 - .026, .845)))
    # articulated mattress: raised back section
    def bend(p, k=1):
        y0 = .28; a = math.radians(27)
        if p.y > y0:
            d = p.y - y0; h = p.z - (zf + .02); return V((p.x, y0 + d * math.cos(a) - h * math.sin(a), zf + .02 + d * math.sin(a) + h * math.cos(a)))
        return p
    dk = box(W - .08, L - .10, .025, F, .004, cuts=(1, 9, 0), at=(0, 0, zf + .032)).cut_at(1, .28); P.add(dk.warp(bend))
    ms = box(W - .06, L - .08, .12, 'm_tela_verde', .025, 3, cuts=(5, 13, 0), at=(0, 0, zf + .105)); ms.cut_at(1, .28, .24, .32); ms.noise(.006, 5, 3); mcol = ms.copy().warp(bend); P.add(ms.warp(bend))
    # pillow with a head hollow
    pl = pillow(.60, .40, .14, 'm_papel', 18, 8, 12, -.05, flat=.3); pl.warp(lambda p: V((p.x, p.y, p.z - .055 * math.exp(-((p.x + .02) ** 2 / .012 + p.y ** 2 / .010)) * (p.z > -.01)))); n = len(pl.bm.faces) * 2; pl.decimate(min(1, 1100 / n)); pl.angle = 80
    pl.r('Z', 4).t(0, .72, zf + .235); P.add(pl.copy().warp(bend)); pcol = box(.54, .34, .09, b=.04, seg=2, at=(0, .72, zf + .22)).warp(bend)
    # sheet: thrown back as if someone just left; hangs on both sides
    nx, ny = 40, 50
    def f(u, v):
        x = -.44 + 1.24 * u; y = -1.02 + 1.42 * v; k = max(0, v - .72) / .28
        q = bend(V((x, y - .34 * k * k * (u > -1) + .10 * k * math.sin(u * 4.5), zf + .181)))
        return (q.x, q.y, q.z + .035 * math.sin(v * 40 + 2 * u) * k + .008 * abs(noise.noise(V((u * 8, v * 8, 1)))) + .04 * k)
    sh = sheet(f, nx, ny, 0, 'm_papel'); sh = cloth(sh, [mcol, pcol, box(6, 6, .1, at=(0, 0, -.05)), box(W - .1, .04, .5, at=(0, -L / 2, .65)), box(.03, 1.0, .40, at=(W / 2 + .012, -.13, .46)), box(.03, 1.0, .5, at=(-W / 2 - .02, -.13, .70))], frames=80, bend=.08, pin=lambda c: 1.0 if c.x < .30 and c.y < -.55 and noise.noise(c * 5) > -.1 else 0, tension=12, mass=.25, thick=.008, self_col=True, fric=25, air=1.2); n = len(sh.bm.faces) * 2; sh.decimate(3600 / n); sh.solidify(.002, 0); sh.angle = 80; P.add(sh)
    # side rails (children); left one dropped
    for s_, nm, dz in ((-1, 'baranda_der', 0), (1, 'baranda_izq', -.26)):
        x = s_ * (W / 2 + .012); P.node(nm, (x, 0, zf)); g = [tube(fillet([(x, -.62, .54), (x, -.62, .92), (x, .36, .92), (x, .36, .54)], .07, 5), .0125, CR, 9), tube([(x, -.62, .60), (x, .36, .60)], .010, CR, 8)] + [tube([(x, -.62 + .98 * (i + 1) / 7, .60), (x, -.62 + .98 * (i + 1) / 7, .92)], .0075, CR, 7) for i in range(6)]
        for m in g: P.add(m.t(0, 0, dz), node=nm)
        for y in (-.62, .36): P.add(box(.035, .05, .11, F, .005, 2, at=(s_ * (W / 2 - .012), y, zf + .02)), cyl(.016, .02, BK, 10, .003, 'X', (s_ * (W / 2 + .012), y, zf + .05)))
    # call button cable
    P.add(tube([(.30, 1.0, .80), (.36, .86, .84), (.34, .70, .845), (.36, .55, .79), (.44, .45, .72), (.50, .40, .55)], .003, PW, 6, 5), box(.024, .016, .07, PW, .005, 2, at=(.505, .40, .52)), cyl(.006, .004, 'm_tela_roja', 9, .001, 'X', (.519, .40, .535))); return P


@prop('monitor_cardiaco')
def monitor():
    P = Prop('monitor_cardiaco', 'Monitor de constantes en pie rodante; m_pantalla UV 0-1', ao=.10); B = PW
    for i in range(5):
        a = i * 72 + 18; P.add(sweep(rrect(.034, .024, .008, 2), [(0, 0, .105), (.14 * math.cos(math.radians(a)), .14 * math.sin(math.radians(a)), .10), (.27 * math.cos(math.radians(a)), .27 * math.sin(math.radians(a)), .082)], MP, scale=[1.1, 1, .75])); P.add(*[m.s(.72).r('Z', i * 50).t(.255 * math.cos(math.radians(a)), .255 * math.sin(math.radians(a)), 0) for m in castor(brake=False)])
    P.add(lathe([(0, .08), (.045, .08), (.048, .09), (.045, .12), (.026, .135), (.0165, .14), (.0165, .72), (.022, .725), (.024, .74), (.022, .755), (.0125, .76), (.0125, 1.08), (0, 1.08)], 16, CR)); P.add(cyl(.010, .05, BK, 8, .003, 'X', (.035, 0, .74)), lathe([(0, 0), (.016, 0), (.019, .005), (.016, .012), (0, .013)], 8, BK).r('Y', 90).t(.055, 0, .74))
    # wire basket
    bw, bd, z0, z1 = .30, .20, .80, .90; k = [tube(fillet([(-bw / 2, -bd / 2 - .02, z1), (bw / 2, -bd / 2 - .02, z1), (bw / 2, bd / 2 - .02, z1), (-bw / 2, bd / 2 - .02, z1)], .02, 3, True), .0035, CR, 5, closed=True), tube(fillet([(-bw / 2 + .01, -bd / 2 - .01, z0), (bw / 2 - .01, -bd / 2 - .01, z0), (bw / 2 - .01, bd / 2 - .03, z0), (-bw / 2 + .01, bd / 2 - .03, z0)], .02, 3, True), .0025, CR, 5, closed=True)]
    for i in range(9): x = -bw / 2 + .015 + (bw - .03) * i / 8; k.append(tube([(x, -bd / 2 - .02, z1), (x * .97, -bd / 2 - .01, z0), (x * .97, bd / 2 - .03, z0), (x, bd / 2 - .02, z1)], .0018, CR, 4))
    P.add(*k)
    # housing
    zc = 1.245; W, H = .37, .30; T = [rloft([(W - .012, H - .012, .022, -.105), (W, H, .026, -.098), (W, H, .026, -.02), (W - .006, H - .006, .024, -.018), (W - .006, H - .006, .024, -.014), (W - .002, H - .002, .025, -.012), (W - .02, H - .02, .03, .07), (W - .09, H - .09, .03, .115)], B, 4, False, True, angle=32)]
    sw, sh, sx, sz = .245, .188, -.042, .028
    T.append(rloft([(W - .012, H - .012, .022, -.105), (W - .018, H - .018, .020, -.108), (W - .034, H - .034, .014, -.1081)], B, 4, front=True)); T.append(rloft([(sw + .030, sh + .026, .012, -.108, sx, sz), (sw + .026, sh + .022, .012, -.112, sx, sz), (sw + .006, sh + .006, .012, -.112, sx, sz), (sw - .004, sh - .004, .012, -.100, sx, sz)], BK, 4, front=True, angle=30))
    # face plate built as four strips around the screen opening
    fw, fh = W - .018, H - .018; x0, x1, z0_, z1_ = sx - sw / 2 - .012, sx + sw / 2 + .012, sz - sh / 2 - .010, sz + sh / 2 + .010
    for a, b, c, d in ((-fw / 2 + .003, x0, -fh / 2 + .003, fh / 2 - .003), (x1, fw / 2 - .003, -fh / 2 + .003, fh / 2 - .003), (x0, x1, -fh / 2 + .003, z0_), (x0, x1, z1_, fh / 2 - .003)): T.append(sheet(lambda u, v: (a + (b - a) * u, -.108, c + (d - c) * v), 2, 2, 0, B))
    s = sheet(lambda u, v: ((u - .5) * sw + sx, -.1015 - .004 * (1 - (2 * u - 1) ** 2 * .5 - (2 * v - 1) ** 2 * .5), (v - .5) * sh + sz), 8, 6, 0, 'm_pantalla', angle=80).uvplane(); T.append(s)
    kx = (x1 + fw / 2) / 2
    T.append(lathe([(.021, 0), (.020, .014), (.017, .017), (0, .017)], 22, BK).r('X', 90).t(kx, -.108, .080)); T.append(box(.002, .002, .012, PW, 0, at=(kx, -.1255, .088)))
    for i in range(5): T.append(box(.034, .007, .014, ('m_tela_roja' if i == 0 else BK), .002, 2, at=(kx, -.1095, .038 - i * .024)))
    for i in range(7): T.append(box(.026, .007, .013, BK, .002, at=(sx - .105 + i * .035, -.1095, -.093)))
    for i in range(4): T.append(cyl(.0085, .010, ('m_tela_verde', CR, BK, 'm_tela_roja')[i], 12, .002, 'Y', (-.13 + i * .045, -.110, -.123)))
    T.append(quad(.09, .012, 'm_etiqueta', (sx + .06, -.1086, z1_ + .009)))
    for i in range(8): T += [box(.003, .10, .006, BK, 0, at=(sg * (W / 2 - .006), .02, -.05 + i * .014)) for sg in (-1, 1)]
    T.append(tube(fillet([(-.11, .02, H / 2 - .012), (-.11, .02, H / 2 + .04), (.11, .02, H / 2 + .04), (.11, .02, H / 2 - .012)], .02, 4), .009, BK, 9)); T.append(box(.10, .10, .02, MP, .004, at=(0, 0, -H / 2 - .006))); T.append(cyl(.028, .04, BK, 14, .005, at=(0, 0, -H / 2 - .03)))
    for m in T: P.add(m.t(0, 0, 0).r('X', -7).t(0, 0, zc))
    # lead wires with electrodes, power cable
    for i, (c, p) in enumerate((('m_tela_verde', [(-.13, -.12, 1.12), (-.135, -.20, 1.05), (-.17, -.16, .80), (-.16, -.13, .55), (-.10, -.16, .50)]), (BK, [(-.085, -.12, 1.12), (-.08, -.19, 1.02), (-.06, -.15, .93), (-.02, -.10, .82), (.05, -.06, .81), (.09, -.09, .815)]), ('m_tela_roja', [(.005, -.12, 1.12), (.02, -.21, 1.04), (.10, -.18, .95), (.15, -.14, .88), (.19, -.13, .66), (.17, -.12, .58)]))): P.add(tube(p, .0024, c, 5, 5)); P.add(cyl(.011, .005, PW, 12, .001, 'Y', p[-1]))
    P.add(tube([(.05, .10, 1.20), (.07, .17, 1.0), (.05, .10, .5), (.10, .20, .02), (.22, .30, .006), (.30, .22, .006), (.38, .28, .006)], .0038, BK, 6, 6)); return P


@prop('gotero')
def gotero():
    P = Prop('gotero', 'Pie de suero 1.9 m con bolsa medio vacia y via colgando', ao=.12)
    for i in range(5):
        a = math.radians(i * 72); P.add(tube(catmull([(0, 0, .16), (.06 * math.cos(a), .06 * math.sin(a), .125), (.18 * math.cos(a), .18 * math.sin(a), .09), (.27 * math.cos(a), .27 * math.sin(a), .085)], 4), .0105, CR, 8)); P.add(*[m.s(.62).r('Z', i * 61).t(.262 * math.cos(a), .262 * math.sin(a), 0) for m in castor(brake=False)])
    P.add(lathe([(0, .10), (.022, .10), (.026, .11), (.026, .16), (.020, .18), (.0135, .185), (.0135, 1.10), (.018, 1.105), (.020, 1.12), (.018, 1.14), (.0085, 1.145), (.0085, 1.84), (.013, 1.845), (.013, 1.865), (0, 1.87)], 14, CR), cyl(.006, .035, BK, 8, axis='X', at=(.028, 0, 1.12)), box(.012, .026, .012, BK, .004, 2, at=(.048, 0, 1.12)))
    for i in range(4): P.add(tube(catmull([(0, 0, 1.855), (.05, 0, 1.875), (.105, 0, 1.87), (.128, 0, 1.845), (.14, 0, 1.853), (.143, 0, 1.875)], 3), .0036, CR, 6).r('Z', i * 90))
    # IV bag: two welded films, fluid bulge at the bottom
    bw, bh = .115, .19; zt = 1.835
    def film(s_): return lambda u, v: ((u - .5) * bw * (1 - .10 * (v > .93)), s_ * (.0015 + .021 * max(0, 1 - (2 * u - 1) ** 4) * (max(0, math.sin(min(1, v / .92) * pi)) ** .6) * (1.25 - .85 * v)) + .003 * math.sin(v * 13 + u * 5), (v - 1) * bh)
    b = sheet(film(-1), 10, 14, 0, 'm_cristal', angle=80); c = sheet(film(1), 10, 14, 0, 'm_cristal', angle=80).flip(); T = [b, c]
    T += [quad(.075, .085, 'm_etiqueta').warp(lambda p: V((p.x, -.0265 + .010 * (p.x / .04) ** 2 + .035 * max(0, p.z + .01) ** 1, p.z))).twoside(.0002).t(0, .0035, -.10), box(.03, .004, .012, PW, .001, at=(0, 0, .004)), tube([(.0, 0, .004), (0, 0, .018), (.0, 0, .03)], .0018, PW, 5), cyl(.006, .022, PW, 9, .001, at=(-.018, 0, -bh - .010)), cyl(.006, .018, 'm_tela_roja', 9, .001, at=(.018, 0, -bh - .008))]
    T += [lathe([(0, -.075), (.008, -.072), (.009, -.068), (.009, -.022), (.007, -.018), (.003, -.012), (.003, .0), (0, 0)], 12, 'm_cristal').t(-.018, 0, -bh - .018)]
    for m in T: P.add(m.r('Z', 12).t(.132, 0, zt - .012))
    x0 = .132 - .018; P.add(tube([(x0, -.003, zt - .30), (x0 + .005, -.01, 1.35), (x0 - .04, -.05, 1.00), (.02, -.04, .85), (-.06, -.02, .92), (-.09, -.04, .80), (-.05, -.07, .55), (-.06, -.09, .48)], .0021, 'm_cristal', 6, 7)); P.add(box(.022, .016, .045, PW, .004, 2, at=(x0 + .004, -.010, 1.33)), cyl(.006, .008, 'm_pintura_coche_azul', 10, .001, 'X', (x0 + .004, -.02, 1.34)), cyl(.0009, .035, CR, 5, 0, at=(-.0615, -.092, .462)), box(.03, .004, .010, 'm_tela_verde', .002, at=(-.060, -.089, .485))); return P


@prop('ataud')
def ataud():
    P = Prop('ataud', 'Ataud cerrado sobre caballetes con faldon; hijo tapa (bisagra lado -X). Cabeza hacia -Z Godot', ao=.25); M1 = 'm_madera_oscura'; L = 2.02; zb = .56
    # hexagonal shouldered plan, y from foot(-) to head(+)
    plan = [(-.17, -L / 2), (.17, -L / 2), (.335, L / 2 - .52), (.24, L / 2), (-.24, L / 2), (-.335, L / 2 - .52)]
    def ring(k, z, r=.02): return [V((x, y, z)) for x, y in rnd2o(plan, k, r)]
    def rnd2o(poly, k, r):
        from set_cars import offs
        return [(p.x, p.y) for p in fillet([V((a, b, 0)) for a, b in offs(poly, k)], r, 3, True)]
    def shell(rs, c0=True, c1=True):
        m = loft([ring(k, z) for k, z in rs], M1, c0, c1, angle=32); return m
    body = shell([(-.050, 0), (.004, 0), (.012, .008), (.012, .030), (.004, .036), (-.004, .044), (-.006, .10), (-.003, .235), (.0, .285), (.010, .292), (.014, .300), (.014, .312), (.006, .318), (-.03, .318)]).recalc(); body.cuts(0, 9, 0); P.add(body.t(0, 0, zb))
    P.node('tapa', (-.32, 0, zb + .32)); lid = shell([(-.03, .3195), (.010, .3195), (.020, .325), (.020, .345), (.012, .353), (-.012, .358), (-.035, .382), (-.065, .408), (-.075, .412), (-.115, .420), (-.125, .420)]).recalc(); lid.cuts(0, 9, 0); T = [lid.t(0, 0, zb)]
    cz = zb + .420; T += [box(.034, .60, .012, 'm_laton', .004, 2, at=(0, .28, cz + .005)), box(.26, .034, .0122, 'm_laton', .004, 2, at=(0, .40, cz + .0051)), box(.16, .10, .005, 'm_laton', .002, at=(0, -.35, cz + .001)), quad(.145, .085, 'm_etiqueta').r('X', -90).t(0, -.35, cz + .0042)]
    for x, y in ((0, .58), (0, -.02), (.13, .40), (-.13, .40)): T.append(sphere(.022, 'm_laton', 10, 6).s(1, 1, .5).t(x, y, cz + .006))
    for y, x in ((-.80, .20), (-.1, .272), (.52, .33)): T += [lathe([(0, 0), (.017, 0), (.013, .006), (.010, .016), (.015, .024), (.008, .032), (0, .033)], 12, 'm_laton').r('Y', 0).t(s_ * (x - .006), y, zb + .350) for s_ in (-1, 1)]
    for m in T: P.add(m, node='tapa')
    # bail handles along the sides
    for s_ in (-1, 1):
        for t in (.16, .50, .84):
            a, b = V((s_ * .17, -L / 2, 0)), V((s_ * .335, L / 2 - .52, 0)); c = a.lerp(b, t) + V((0, 0, zb + .20)); d = (b - a).normalized(); n = V((s_ * abs(d.y), -abs(d.x) * 1, 0)).normalized(); n = n if n.x * s_ > 0 else -n
            for k in (-.085, .085): p = c + d * k; P.add(lathe([(.024, 0), (.022, .006), (.012, .010), (.011, .022), (0, .024)], 14, 'm_laton').r('Y', 90 * s_).r('Z', math.degrees(math.atan2(d.x * -s_, d.y)) * s_ * (1 if s_ > 0 else 1)).t(*p))
            P.add(tube(fillet([c + d * -.085 + n * .016, c + d * -.085 + n * .034 + V((0, 0, -.055)), c + d * .085 + n * .034 + V((0, 0, -.055)), c + d * .085 + n * .016], .02, 4), .0075, 'm_laton', 8))
    # trestles
    for y in (-.55, .50):
        P.add(box(.72, .075, .045, M1, .006, 2, at=(0, y, zb - .023), cuts=(3, 0, 0)))
        for sx in (-1, 1):
            for sy in (-1, 1): P.add(box(.042, .042, .56, M1, .004, 1, at=(0, 0, 0)).r('X', sy * 16).r('Y', -sx * 6).t(sx * .30, y + sy * .085, .262))
            P.add(box(.03, .20, .035, M1, .004, at=(sx * .315, y, .20)))
        P.add(box(.60, .022, .035, M1, .004, at=(0, y, .20)))
    # floor clip of anything under ground
    for l in P.nodes[None]: l.warp(lambda p: V((p.x, p.y, max(p.z, 0))))
    return P


def petal(l, w, curl, mat, th=0):
    return sheet(lambda u, v: ((u - .5) * w * math.sin(min(1, v * 1.05) * pi * .80 + .35), curl * l * v * v + .10 * w * (2 * u - 1) ** 2, l * v), 2, 3, 0, mat, angle=80)


def flower(r, mat, seed, heart='m_laton', layers=2):
    rnd = random.Random(seed); o = []
    for k in range(layers):
        n = 7 - k
        for i in range(n):
            p = petal(r * (1 - .25 * k), r * .62, .25 + .15 * k, mat); p.twoside(); p.r('X', -62 + 26 * k + rnd.uniform(-10, 10)); o.append(p.r('Z', 360 * (i + .5 * k) / n + rnd.uniform(-8, 8)))
    o.append(sphere(r * .22, heart, 7, 4).s(1, 1, .6).t(0, 0, r * .10)); m = o[0]; m.add(*o[1:]); m.angle = 80; return m


@prop('corona_flores')
def corona():
    P = Prop('corona_flores', 'Corona funeraria marchita en caballete, banda con etiqueta', ao=.12); rnd = random.Random(5); G = []; R = .30; V_ = 'm_vegetal_seco'
    G.append(tube([(R * math.cos(a), 0, R * math.sin(a)) for a in [2 * pi * i / 26 for i in range(26)]], .055, V_, 8, closed=True).noise(.016, 14, 2))
    for i in range(150):
        a = rnd.uniform(0, 2 * pi); b = rnd.uniform(-1.9, 1.9); l = rnd.uniform(.07, .12); lf = sheet(lambda u, v: ((u - .5) * .026 * math.sin(v * pi * .92 + .14), .25 * l * v * v, l * v), 2, 3, 0, V_ if i % 3 else 'm_tela_verde', angle=80); lf.twoside()
        lf.r('X', 62 + rnd.uniform(-25, 20)).r('Z', rnd.uniform(-50, 50)); lf.t(0, -.050, 0).r('Z', math.degrees(b) * .62).t(R, 0, 0).r('Y', -math.degrees(a)); G.append(lf)
    for i in range(20):
        a = 2 * pi * i / 20 + rnd.uniform(-.1, .1); f = flower(rnd.uniform(.042, .060), ('m_papel', 'm_tela_roja', 'm_papel', 'm_tela_gris')[i % 4], i); off = rnd.uniform(-.035, .035)
        f.r('X', 90 + rnd.uniform(-18, 18)).r('Z', rnd.uniform(-22, 22)).t(R + off, -.062 + abs(off) * .5, 0).r('Y', -math.degrees(a)); G.append(f)
    # ribbon: printed sash across + two hanging tails
    sash = sheet(lambda u, v: ((u - .5) * .62, -.092 - .035 * math.sin(pi * u) + .004 * math.sin(u * 17), .085 * (v - .5) - .10 * (2 * u - 1) * -.55 - .012 * math.sin(pi * u)), 18, 2, 0, 'm_etiqueta', angle=80); sash.uvplane((1, 0, .177), (0, 0, 1)) if 0 else None
    sash.bm.faces.ensure_lookup_table()
    for i, fc in enumerate(sash.bm.faces):
        fc[sash.keep] = 1; iu, jv = i % 18, i // 18
        for l, (du, dv) in zip(fc.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[sash.uv].uv = ((iu + du) / 18, (jv + dv) / 2)
    bk = sash.copy().mat('m_tela_roja').flip(); bk.t(0, .0006, 0); G += [sash, bk]
    for s_, l in ((-1, .40), (1, .33)): 
        t = sheet(lambda u, v: (.06 * s_ + s_ * .07 * v + (u - .5) * .075, -.095 + .03 * math.sin(v * 7 + s_), -.30 - l * v + (.03 * abs(2 * u - 1) if v > .99 else 0)), 3, 10, .0012, 'm_tela_roja'); G.append(t)
    tilt = 12; zc = .80
    for m in G: P.add(m.r('X', -tilt).t(0, 0, zc))
    # easel
    top = V((0, .125, 1.22))
    for s_ in (-1, 1): P.add(tube([top + V((s_ * .02, 0, 0)), (s_ * .30, -.14, 0)], .0095, 'm_madera_oscura', 8))
    P.add(tube([top + V((0, .01, -.02)), (0, .48, 0)], .0095, 'm_madera_oscura', 8), tube([(-.215, -.055, .40), (.215, -.055, .40)], .008, 'm_madera_oscura', 7), cyl(.02, .05, 'm_madera_oscura', 10, .004, 'X', tuple(top)))
    for i in range(12): a = rnd.uniform(0, 6.28); q = rnd.uniform(.05, .40); p = petal(.045, .026, .3, 'm_papel' if i % 2 else 'm_tela_roja'); p.twoside(); P.add(p.r('X', 84).r('Z', rnd.uniform(0, 360)).t(q * math.cos(a), -.08 + q * math.sin(a), .004))
    return P


@prop('silla_hospital')
def silla_hospital():
    P = Prop('silla_hospital', 'Silla de sala de espera tubular, asiento de escay rajado', ao=.18); T = 'm_tela_verde'
    for s_ in (-1, 1): P.add(tube(fillet([(s_ * .215, .235, .0), (s_ * .215, .20, .44), (s_ * .205, .285, .86)], .05, 4), .0115, CR, 9), tube(fillet([(s_ * .215, -.21, 0), (s_ * .215, -.20, .43), (s_ * .215, .20, .425)], .035, 4), .0115, CR, 9))
    P.add(tube([(-.205, .283, .855), (.205, .283, .855)], .0112, CR, 9)); [P.add(tube([(-.215, y, z), (.215, y, z)], .009, CR, 8)) for y, z in ((-.205, .18), (.222, .18), (-.12, .43), (.14, .43))]
    for x in (-.215, .215):
        for y in (-.21, .235): P.add(cyl(.0155, .03, RB, 10, .004, at=(x, y, .0155)))
    def pad(w, d, h, seed):  # welted vinyl pad: dome, squared corners, creases running to the seam
        m = box(w, d, h, T, h * .42, 3, cuts=(9, 9, 0)); 
        def f(p):
            u, v = 2 * p.x / w, 2 * p.y / d; k = max(0, 1 - abs(u) ** 3.5) * max(0, 1 - abs(v) ** 3.5); c = max(0, abs(u) + abs(v) - 1.62); p.x *= 1 - .10 * c * abs(v); p.y *= 1 - .10 * c * abs(u)
            if p.z > 0: p.z += .016 * k - .020 * math.exp(-(u * u + v * v) / .35) + .0035 * noise.noise(V((u * 3, v * 3, seed))) * k
            return p
        m.warp(f); m.angle = 70; e = [V((x, y, 0)) for x, y in rrect(w - .002, d - .002, .05, 4)]; m.add(tube([f(q) for q in e], .0042, T, 6, closed=True)); return m
    P.add(pad(.43, .42, .050, 3).t(0, 0, .465)); P.add(box(.40, .39, .012, 'm_madera_clara', .003, at=(0, 0, .435)))
    b = pad(.40, .28, .042, 5); b.warp(lambda p: V((p.x, p.y, p.z + .32 * p.x ** 2))); P.add(b.r('X', 90).r('X', -12).t(0, .235, .715)); P.add(box(.37, .25, .010, 'm_madera_clara', .003, cuts=(6, 0, 0)).warp(lambda p: V((p.x, p.y, p.z + .32 * p.x ** 2 - .024))).r('X', 90).r('X', -12).t(0, .235, .715))
    # split seam showing foam
    P.add(sheet(lambda u, v: (-.05 + .16 * u, -.10 + .05 * u + (v - .5) * .020 * math.sin(pi * u), .4872 - .003 * math.sin(pi * v) + .0135 * u), 10, 3, .003, 'm_plastico_claro')); return P


@prop('lampara_hospital')
def lampara_hospital():
    P = Prop('lampara_hospital', 'Pantalla fluorescente de techo 1.22x0.32 m; ORIGEN = centro de la cara superior (techo), cuelga hacia -Y Godot; hijo tubos (m_emisivo_frio); difusor caido por un lado', ao=.08, ground=False); W, D, H = 1.24, .32, .085; F = MP
    prof = [(-.10, 0), (.10, 0), (.155, -.055), (.160, -.082), (.154, -.084), (.150, -.060), (.092, -.012), (-.092, -.012), (-.150, -.060), (-.154, -.084), (-.160, -.082), (-.155, -.055)]
    b = extrude(prof, W, F, .0015, 1, 'YZ', 30); b.cuts(7, 0, 0); P.add(b)
    for s_ in (-1, 1): P.add(extrude([(-.10, 0), (.10, 0), (.155, -.055), (.160, -.083), (-.160, -.083), (-.155, -.055)], .004, F, .001, 1, 'YZ').t(s_ * W / 2, 0, 0))
    P.add(box(W - .12, .06, .03, F, .003, at=(0, 0, -.026), cuts=(5, 0, 0))); P.node('tubos', (0, 0, -.052))
    for y in (-.065, .065):
        P.add(cyl(.0128, 1.16, 'm_emisivo_frio', 12, .002, 'X', (0, y, -.052)), node='tubos')
        for s_ in (-1, 1): P.add(cyl(.0135, .022, CR, 12, .002, 'X', (s_ * .583, y, -.052)), box(.014, .032, .052, PW, .004, 2, at=(s_ * .599, y, -.038)))
    # louvre grid, hinged down at one end
    g = [box(1.16, .003, .018, CR, .0006, at=(0, y, 0), cuts=(4, 0, 0)) for y in (-.135, -.045, .045, .135)] + [box(.0025, .27, .018, CR, .0006, at=(-.58 + i * 1.16 / 14, 0, 0)) for i in range(15)]
    for m in g: P.add(m.r('Y', 9.0, (-.58, 0, 0)).t(0, 0, -.082))
    P.add(tube([(.545, .10, -.02), (.55, .11, -.10), (.545, .12, -.20), (.56, .125, -.262)], .0012, IR, 4, 4), tube([(-.02, 0, 0.0), (-.02, .0, -.01)], .004, BK, 5)); return P
