"""Hero small props and electronics seen close-up."""
from lib import *


def gear(r, h, n=28, depth=.05, mat='m_plastico_negro', cap=None):
    """Knurled knob along -Y, base at y=0."""
    p = []
    for i in range(n):
        for k, q in ((-.25, 1), (.2, 1), (.3, 1 - depth), (.7, 1 - depth)):
            a = 2 * pi * (i + k) / n; p.append((r * q * math.cos(a), r * q * math.sin(a)))
    L = [[V((a * s, y, b * s)) for a, b in p] for s, y in ((1, 0), (1, -h * .85), (.93, -h))]
    m = loft(L, mat, angle=30)
    if cap: m.add(lathe([(r * .80, 0), (r * .80, .0008), (r * .7, .0012), (r * .66, .0004), (0, .0004)], 24, cap).r('X', 90).t(0, -h, 0))
    return m


@prop('radio_antigua')
def radio():
    P = Prop('radio_antigua', 'Radiocasete portatil 80s. hijos: antena (pivote rotula trasera), dial (sintonia, eje Z Godot). Tapa de pilas detras, cinta aislante', ao=.03)
    B = 'm_plastico_negro'; W, H, D = .37, .215, .095; z0 = .006
    zc = z0 + H / 2
    body = rloft([(W - .016, H - .016, .010, -D / 2 - .004), (W - .006, H - .006, .013, -D / 2), (W, H, .016, -D / 2 + .008), (W, H, .016, -.002), (W - .003, H - .003, .015, -.0012), (W - .003, H - .003, .015, .0012), (W, H, .016, .002), (W, H, .016, D / 2 - .010), (W - .012, H - .012, .012, D / 2)], B, 4, False, True, angle=35)
    P.add(body.t(0, 0, zc))
    fy = -D / 2 - .004
    # front plate is built from inset panels: silver fascia ring + recessed fields
    P.add(rloft([(W - .016, H - .016, .010, fy), (W - .024, H - .024, .008, fy - .0015), (W - .028, H - .028, .007, fy - .0015), (W - .029, H - .029, .007, fy + .001)], B, 4, False, True, angle=30, front=True).t(0, 0, zc))
    sx, sz, sr = -.098, z0 + .083, .062
    # chrome speaker surround, recess, cone and grille rings
    P.add(lathe([(sr + .008, -.001), (sr + .0075, .0035), (sr + .004, .005), (sr, .004), (sr - .001, 0), (sr - .001, -.001)], 40, 'm_metal_cromo').r('X', 90).t(sx, fy, sz))
    P.add(lathe([(sr, .0004), (sr * .92, .0003), (sr * .38, .0002), (sr * .30, .001), (0, .0016)], 28, B).r('X', 90).t(sx, fy, sz))
    for i in range(8):
        r = .0085 + i * .0072; P.add(lathe([(r - .0021, .0018), (r - .0016, .0042), (r + .0016, .0042), (r + .0021, .0018)], 36, B, angle=30).flip().r('X', 90).t(sx, fy, sz))
    for a in range(4): P.add(box(sr * 2 - .002, .0016, .0032, B, .0004, at=(0, -.0026, 0)).r('Y', a * 45 + 22).t(sx, fy, sz))
    P.add(lathe([(.0068, .001), (.0068, .0045), (.005, .0058), (0, .006)], 16, 'm_metal_cromo').r('X', 90).t(sx, fy, sz))
    # pushed-in dent & missing chrome is left to the shader; four fascia screws
    for x, z in ((-W / 2 + .022, .03), (W / 2 - .022, .03)): P.add(screw(.0032).t(x, fy - .001, z))
    # cassette door: frame + window + cassette behind
    cx, cz, cw, ch = .052, z0 + .079, .126, .088
    P.add(rloft([(cw + .006, ch + .006, .005, fy + .0012), (cw + .006, ch + .006, .005, fy - .004), (cw + .001, ch + .001, .004, fy - .005), (cw - .036, ch - .040, .004, fy - .005), (cw - .040, ch - .044, .003, fy - .0025), (cw - .040, ch - .044, .003, fy + .001)], B, 4, False, True, angle=30, front=True).r('Z', 0).t(cx, 0, cz))
    P.add(rloft([(cw - .008, .010, .002, fy - .0052), (cw - .010, .008, .002, fy - .0062)], 'm_metal_cromo', 3, True, True).recalc().t(cx, 0, cz - ch / 2 + .010))
    for k in range(5): P.add(box(.0016, .0022, .012, B, .0004, at=(cx - .048 + k * .003, fy - .0053, cz + ch / 2 - .012)))
    P.add(box(.080, .0012, .038, 'm_plastico_claro', .0004, at=(cx, fy + .0002, cz)), quad(.074, .014, 'm_etiqueta', (cx, fy - .0007, cz + .0105)))
    for s_ in (-1, 1): P.add(gear(.0075, .0010, 6, .35, 'm_plastico_claro').t(cx + s_ * .021, fy - .0004, cz - .006), cyl(.0095, .0006, B, 18, .0002, 'Y', (cx + s_ * .021, fy - .0005, cz - .006)))
    P.add(sheet(lambda u, v: ((u - .5) * (cw - .037) + cx, fy - .0046 - .0007 * math.sin(pi * u), (v - .5) * (ch - .041) + cz), 4, 1, 0, 'm_cristal'))
    # tuner scale window, across the top
    tw, th, tz = .300, .026, z0 + H - .034; tx = -.015
    P.add(rloft([(tw + .010, th + .010, .004, fy + .0012), (tw + .009, th + .009, .004, fy - .0040), (tw + .003, th + .003, .003, fy - .0045), (tw, th, .002, fy - .0035), (tw, th, .002, fy - .0008)], 'm_metal_cromo', 3, angle=35).recalc().flip() if 0 else rloft([(tw + .010, th + .010, .004, fy + .0012), (tw + .009, th + .009, .004, fy - .0040), (tw + .003, th + .003, .003, fy - .0045), (tw, th, .002, fy - .0035), (tw, th, .002, fy - .0008)], 'm_metal_cromo', 3, angle=35).t(0, 0, 0))
    P.nodes[None][-1].t(tx, 0, tz)
    P.add(quad(tw, th, 'm_etiqueta', (tx, fy - .0018, tz)), box(.0014, .0008, th - .002, 'm_tela_roja', .0002, at=(tx + .043, fy - .0024, tz)), quad(tw, th, 'm_cristal', (tx, fy - .0036, tz)))
    # tuning dial (child)
    dx, dz = W / 2 - .034, z0 + .118; P.node('dial', (dx, fy - .001, dz)); d = gear(.0185, .012, 30, .06, 'm_plastico_negro', 'm_metal_cromo'); d.add(box(.0016, .0010, .006, 'm_tela_roja', .0003, at=(0, -.0127, .0105))); P.add(d.t(dx, fy - .001, dz), node='dial')
    P.add(lathe([(.0215, 0), (.0212, .0016), (.0195, .0022), (.0190, .0006), (0, .0006)], 30, 'm_metal_cromo').r('X', 90).t(dx, fy + .001, dz))
    # volume / tone sliders
    for i, k in enumerate((.3, .7)):
        x = dx - .008 + i * .016; P.add(rloft([(.0052, .046, .002, fy + .0012), (.0052, .046, .002, fy - .0024), (.0032, .044, .0015, fy - .0024), (.0032, .044, .0015, fy - .0008)], B, 2, False, True, angle=30, front=True).t(x, 0, z0 + .055), box(.009, .006, .007, 'm_plastico_claro', .0012, 2, at=(x, fy - .0045, z0 + .035 + .04 * k)))
    # piano keys on top
    for i in range(6):
        k = box(.0215, .024, .011, B if i else 'm_tela_roja', .002, 2, at=(0, 0, 0)); k.r('X', 9 if i == 3 else 0); P.add(k.t(.005 + i * .0228, -.018, z0 + H + (.0018 if i != 3 else -.0028)))
    P.add(rloft([(.146, .034, .004, 0), (.146, .034, .004, .003), (.140, .028, .003, .003), (.140, .028, .003, .0002)], B, 3, angle=30, front=True).r('X', -90).t(.062, -.018, z0 + H - .0005))
    # folded handle
    hp = fillet([(-W / 2 - .008, .012, z0 + H * .80), (-W / 2 - .008, .012 + .012, z0 + H + .030), (W / 2 + .008, .012 + .012, z0 + H + .030), (W / 2 + .008, .012, z0 + H * .80)], .02, 5)
    P.add(sweep([(a * 1.0, b) for a, b in rrect(.016, .009, .0035, 2)], hp, B, up=(0, 1, .0)))
    for s_ in (-1, 1): P.add(cyl(.0105, .010, 'm_metal_cromo', 18, .0015, 'X', (s_ * (W / 2 + .006), .012, z0 + H * .80)))
    P.add(rloft([(.15, .013, .005, -.007), (.156, .019, .007, -.0035), (.156, .019, .007, .0035), (.15, .013, .005, .007)], B, 3, True, True).recalc().t(0, .024, z0 + H + .030))
    for i in range(12): P.add(box(.003, .0155, .0012, B, .0004, at=(-.055 + i * .01, .024, z0 + H + .0398)))
    # antenna (child): swivel + telescopic sections, slight bend at the tip
    ax, ay, az = W / 2 - .03, D / 2 - .010, z0 + H; P.node('antena', (ax, ay, az), (0, 38, 0))
    a = [cyl(.0062, .010, 'm_metal_cromo', 14, .001, at=(ax, ay, az + .003)), box(.0075, .0045, .012, 'm_metal_cromo', .001, at=(ax, ay, az + .013))]; z = az + .016
    for i, (r, l) in enumerate(((.0034, .115), (.0028, .105), (.0022, .10), (.0016, .09))):
        bend = lambda q: V((ax + (0 if i < 3 else .22 * max(0, q - z - .02) ** 1.4), ay, q)); a.append(tube([bend(z), bend(z + l * .5), bend(z + l)], r, 'm_metal_cromo', 9, 3)); a.append(cyl(r * 1.12, .003, 'm_metal_cromo', 9, .0004, at=(ax, ay, z + l - .001)) if i < 3 else sphere(.0032, 'm_metal_cromo', 9, 6, bend(z + l))); z += l
    P.add(*a, node='antena'); P.add(rloft([(.022, .016, .003, 0), (.020, .014, .003, .002)], B, 2, False, True).r('X', 90).t(ax, ay, az + .002))
    # back: battery hatch (loose), vents, label, screws, DC jack
    by = D / 2
    P.add(rloft([(.17, .058, .004, 0), (.168, .056, .004, .0022)], B, 2, False, True).r('Z', 0).t(-.05, by, z0 + .045), box(.17, .0035, .056, B, .0015, at=(0, .0015, 0)).r('X', -5, (0, 0, -.028)).r('Y', 1.6).t(-.05, by + .0012, z0 + .044))
    for i in range(9): P.add(box(.05, .0016, .0028, B, .0005, at=(.11, by + .0004, z0 + .03 + i * .007)))
    P.add(quad(.06, .035, 'm_etiqueta').r('Z', 180).t(-.09, by + .0004, z0 + .125), cyl(.005, .003, 'm_metal_cromo', 12, .0005, 'Y', (.14, by + .001, z0 + .13)))
    for x in (-W / 2 + .02, W / 2 - .02):
        for z in (.025, H - .015): P.add(screw(.0032).r('Z', 180).t(x, by - .0006, z))
    # electrical tape across a cracked corner
    c = sheet(lambda u, v: (-W / 2 - .0008 + (0 if u > .35 else 0) + (max(0, u - .35) * .11), fy - .0022 if u > .35 else fy - .0022 + (.35 - u) * .16, z0 + H - .062 + v * .017 + .008 * u), 10, 1, 0, 'm_goma'); P.add(c)
    for x in (-1, 1):
        for y in (-1, 1): P.add(cyl(.007, .008, 'm_goma', 12, .0015, at=(x * (W / 2 - .03), y * .028, .004)))
    return P


@prop('televisor')
def televisor():
    P = Prop('televisor', 'TV CRT 21" chapa madera, pantalla m_pantalla (UV 0-1), antena de cuernos', ao=.10)
    W, H, D = .62, .455, .24; z0 = .018; zc = z0 + H / 2; B = 'm_plastico_negro'; M1 = 'm_madera_oscura'
    yf = -.20
    P.add(rloft([(W - .012, H - .012, .012, yf + .012), (W, H, .016, yf + .016), (W, H, .016, yf + D), (W - .008, H - .008, .013, yf + D + .004)], M1, 3, angle=35).t(0, 0, zc))
    # rear funnel housing with vent ribs
    f = rloft([(W - .008, H - .008, .013, yf + D + .004), (W - .04, H - .03, .02, yf + D + .012), (W - .06, H - .05, .03, yf + D + .05), (W - .22, H - .14, .04, yf + D + .13, 0, -.012), (W - .26, H - .18, .04, yf + D + .19, 0, -.015), (W - .30, H - .22, .04, yf + D + .20, 0, -.015)], B, 4, False, True, angle=30); P.add(f.t(0, 0, zc))
    for i in range(13): P.add(box(.010, .075, .006, B, .001, at=((i - 6) * .026, yf + D + .088, zc + H / 2 - .040)).r('X', -32, (0, yf + D + .088, zc + H / 2 - .040)))
    for i in range(8): P.add(box(.12, .003, .005, B, .001, at=(0, yf + D + .201, zc - .075 + i * .014)))
    P.add(quad(.10, .05, 'm_etiqueta').r('Z', 180).t(0, yf + D + .2022, zc + .065))
    P.add(cyl(.0065, .012, 'm_metal_cromo', 12, .001, 'Y', (.12, yf + D + .16, zc - .10)))
    P.add(tube([(-.10, yf + D + .19, zc - .11), (-.11, yf + D + .24, zc - .16), (-.13, yf + D + .245, .03), (-.20, yf + D + .22, .005), (-.33, yf + D + .12, .005), (-.38, yf + D + .16, .005), (-.35, yf + D + .22, .005)], .0035, B, 6, 5))
    # front moulding
    fw, fh = W - .012, H - .012
    P.add(rloft([(fw, fh, .012, yf + .012), (fw, fh, .012, yf - .004), (fw - .006, fh - .006, .010, yf - .009), (fw - .018, fh - .018, .007, yf - .009), (fw - .021, fh - .021, .006, yf - .005)], B, 3, angle=30).t(0, 0, zc))
    P.add(rloft([(fw - .008, fh - .008, .010, yf - .0095), (fw - .010, fh - .010, .010, yf - .0112), (fw - .014, fh - .014, .009, yf - .0095)], 'm_metal_cromo', 3).t(0, 0, zc))
    # tube surround, screen on the left, control strip on the right
    sw, sh = .418, .335; sx = -.072; ow, oh = sw + .038, fh - .021
    P.add(rloft([(ow, oh, .006, yf - .005), (ow - .004, oh - .004, .008, yf - .008), (sw + .016, sh + .018, .030, yf - .008), (sw + .008, sh + .010, .034, yf - .003), (sw - .002, sh - .002, .038, yf + .012), (sw - .004, sh - .004, .040, yf + .030)], B, 6, angle=32, front=True).t(sx, 0, zc))
    sw += .008; sh += .010; scr = sheet(lambda u, v: ((u - .5) * sw, yf + .017 - .020 * (1 - (abs(2 * u - 1) ** 2.2)) * 1 * .55 - .020 * (1 - abs(2 * v - 1) ** 2.2) * .45, (v - .5) * sh), 14, 11, 0, 'm_pantalla', angle=80); scr.uvplane(); P.add(scr.t(sx, 0, zc)); sw -= .008; sh -= .010
    # control strip
    cx = sx + ow / 2 + (fw - .021 - ow) / 2 + (-(fw - .021) / 2 - (sx - ow / 2)) / 2 * 0; x1 = (fw - .021) / 2; x0 = sx + ow / 2; cx = (x0 + x1) / 2; cw = x1 - x0
    xl = -(fw - .021) / 2; lw = sx - ow / 2 - xl
    if lw > .001: P.add(box(lw + .002, .01, oh, B, .001, at=(xl + lw / 2, yf - .001, zc)))
    P.add(rloft([(cw, oh, .003, yf - .005), (cw - .003, oh - .003, .003, yf - .0075), (cw - .012, oh - .012, .003, yf - .0075), (cw - .014, oh - .014, .003, yf - .0045)], 'm_metal_cromo', 2, False, False, angle=30, front=True).t(cx, 0, zc), rloft([(cw - .014, oh - .014, .003, yf - .0045), (cw - .016, oh - .016, .003, yf - .0042)], B, 2, False, True, front=True).t(cx, 0, zc))
    top = zc + oh / 2
    for i, r in enumerate((.026, .020)):
        z = top - .055 - i * .068; P.add(lathe([(r + .008, 0), (r + .007, .002), (r + .001, .0025), (r, .001)], 28, 'm_metal_cromo').r('X', 90).t(cx, yf - .0045, z)); k = gear(r, .016, 24, .05, B, 'm_metal_cromo'); k.add(box(.003, .004, r * 1.5, 'm_metal_cromo', .001, at=(0, -.0175, 0))); P.add(k.r('Y', 35 + 80 * i).t(cx, yf - .0045, z))
    for i in range(8):
        r_, c_ = divmod(i, 2); P.add(box(.022, .008 if i != 5 else .003, .009, 'm_plastico_claro', .0015, 2, at=(cx - .015 + c_ * .030, yf - .006, top - .175 - r_ * .0145)))
    for i in range(13): P.add(box(cw - .030, .0035, .0035, B, .0008, at=(cx, yf - .0055, zc - oh / 2 + .018 + i * .0078)))
    P.add(quad(.05, .010, 'm_etiqueta', (cx, yf - .0048, zc - oh / 2 + .128)), cyl(.003, .003, 'm_tela_roja', 10, .0008, 'Y', (cx + .028, yf - .0055, zc - oh / 2 + .128)))
    for x in (-1, 1):
        for y in (-.15, .02): P.add(lathe([(0, 0), (.014, 0), (.017, .004), (.013, .02), (0, .02)], 12, 'm_goma').t(x * (W / 2 - .06), y, 0))
    # rabbit ears
    zt = z0 + H; P.add(lathe([(0, 0), (.048, 0), (.050, .004), (.046, .013), (.022, .020), (.016, .034), (0, .036)], 24, B).t(.10, -.05, zt))
    for s_, a, l in ((-1, 36, .42), (1, 52, .30)):
        e = [tube([(0, 0, 0), (0, 0, l * .5)], .0026, 'm_metal_cromo', 7), tube([(0, 0, l * .5), (.0 + .003, 0, l * .8), (.012 * s_, 0, l)], .0017, 'm_metal_cromo', 6), sphere(.004, 'm_metal_cromo', 8, 5, (.012 * s_, 0, l)), sphere(.006, B, 10, 6)]
        for q in e: P.add(q.r('Y', s_ * a).t(.10 + s_ * .008, -.05, zt + .034))
    P.add(tube([(.10, -.01, zt + .008), (.13, .02, zt + .004), (.16, .035, zt + .003), (.17, .045, zt - .01), (.15, .10, zt - .12), (.12, yf + D + .16, zc - .10)], .002, B, 5, 5))
    return P


@prop('quinque')
def quinque():
    P = Prop('quinque', 'Farol de queroseno; llama = m_emisivo_calido; cristal m_cristal; asa caida', ao=.05)
    R = 'm_metal_oxidado'; Mt = 'm_metal_pintado'
    P.add(lathe([(0, .004), (.060, .004), (.062, 0), (.070, 0), (.073, .004), (.074, .010), (.072, .012), (.072, .045), (.074, .047), (.074, .050), (.066, .060), (.045, .068), (.034, .070), (.034, .078), (0, .078)], 32, Mt))
    P.add(lathe([(.012, 0), (.013, .004), (.012, .009), (.009, .011), (0, .011)], 14, 'm_laton').r('X', 28).t(0, -.052, .062))
    # burner + wick dome + flame
    P.add(lathe([(.034, .078), (.037, .080), (.037, .088), (.030, .092), (.030, .096), (.022, .104), (.012, .109), (.009, .109), (.009, .104), (0, .104)], 24, 'm_laton'))
    for i in range(16): P.add(box(.0025, .0025, .006, 'm_plastico_negro', 0, at=(.0366, 0, .084)).r('Z', i * 22.5))
    P.add(box(.012, .0035, .012, 'm_tela_gris', .001, at=(0, 0, .110)))
    fl = lathe([(0, 0), (.0052, .004), (.0078, .012), (.0076, .020), (.0062, .029), (.0040, .038), (.0017, .047), (0, .053)], 12, 'm_emisivo_calido', angle=80).s(1, .55, 1); fl.warp(lambda p: V((p.x + 2.2 * p.z * p.z, p.y, p.z))); P.add(fl.t(0, 0, .113))
    # wick raiser wheel
    P.add(tube([(.030, 0, .090), (.052, 0, .090)], .0016, R, 6), gear(.0075, .003, 14, .1, 'm_laton').r('Z', 90).t(.052, 0, .090))
    # globe
    P.add(lathe([(.031, .094), (.034, .100), (.046, .118), (.0505, .138), (.049, .158), (.040, .182), (.034, .196), (.033, .202), (.0312, .202), (.0322, .195), (.0382, .181), (.0472, .157), (.0487, .138), (.0443, .119), (.0322, .101), (.0295, .095)], 28, 'm_cristal', angle=70))
    # guard wires around the globe
    for z, r in ((.122, .051), (.158, .053)): P.add(tube([(r * math.cos(a), r * math.sin(a), z) for a in [2 * pi * i / 28 for i in range(28)]], .0013, R, 5, closed=True))
    # top hood
    P.add(lathe([(.033, .198), (.040, .200), (.043, .205), (.040, .212), (.030, .216), (.030, .226), (.044, .230), (.046, .234), (.034, .246), (.022, .252), (.020, .262), (.010, .268), (0, .269)], 28, Mt))
    for i in range(12): P.add(box(.0018, .005, .006, 'm_plastico_negro', 0, at=(.0302, 0, .221)).r('Z', i * 30))
    # side air tubes
    for s_ in (-1, 1):
        pa = fillet([(s_ * .058, 0, .050), (s_ * .082, 0, .066), (s_ * .082, 0, .224), (s_ * .058, 0, .240), (s_ * .034, 0, .236)], .022, 5); P.add(sweep(circ(.0068, 10, 1, .85), pa, Mt)); P.add(cyl(.0095, .004, Mt, 12, .001, at=(s_ * .082, 0, .150)))
        P.add(cyl(.006, .006, R, 10, .001, 'X', (s_ * .090, 0, .205)))
    # bail handle, dropped to the back at 55 degrees
    n = 18; ba = [V((-.093 * math.cos(pi * i / n), 0, .108 * math.sin(pi * i / n) ** .8)) for i in range(n + 1)]
    h = tube([V((-.093, 0, -.004))] + ba + [V((.093, 0, -.004))], .0019, R, 6); g = tube([b for b in ba[6:13]], .0052, 'm_madera_oscura', 8); h.add(g); P.add(h.r('X', -38).t(0, 0, .205))
    # globe lever
    P.add(tube([(.036, -.010, .100), (.060, -.012, .110), (.066, -.012, .128)], .0014, R, 5, 3))
    return P


def spoked_wheel(r, w, mat, n=8, hub='m_laton'):
    """Toy wheel, axis X, centred."""
    m = lathe([(r * .74, -w * .4), (r * .97, -w / 2), (r * 1.10, -w * .5), (r * 1.10, -w * .3), (r, -w * .2), (r * .98, w / 2), (r * .74, w * .4)], 20, mat); m.bm.verts.ensure_lookup_table()
    m.add(lathe([(r * .74, w * .4), (r * .74, -w * .4)], 20, mat))
    for i in range(n): m.add(box(r * .62, r * .13, w * .5, mat, 0, at=(r * .46, 0, 0)).r('Z', 360 * i / n))
    m.add(cyl(r * .22, w * .9, mat, 12, .0006), cyl(r * .10, w * 1.35, hub, 8, .0006)); return m.r('Y', 90)


@prop('tren_juguete')
def tren():
    P = Prop('tren_juguete', 'Tren de madera y hojalata; morro hacia +Z Godot. hijos locomotora/vagon (pivote en suelo). Falta rueda delantera izquierda, eje desnudo, llave de cuerda, cordel', ao=.02, empty_root=True)
    RED, WD, DK, IR, BR = 'm_pintura_coche_rojo', 'm_madera_clara', 'm_madera_oscura', 'm_metal_oxidado', 'm_laton'
    ly = -.045; P.node('locomotora', (0, ly, 0), (0, 0, 0)); L = []
    wr = .0125; zb = wr + .002
    # chassis: solid wood with chamfer, buffer beam and cowcatcher
    c = box(.036, .104, .010, WD, .0015, 1, cuts=(1, 6, 0), at=(0, 0, zb + .006)); c.noise(.0006, 60, 1); L.append(c)
    L.append(box(.044, .006, .012, RED, .0012, 2, at=(0, -.054, zb + .006)))
    for x in (-1, 1): L.append(lathe([(.003, 0), (.003, .004), (.0055, .005), (.0055, .0065), (0, .0072)], 14, BR).r('X', 90).t(x * .014, -.057, zb + .006))
    for i in range(-3, 4): L.append(tube([(i * .0055, -.057, zb + .001), (i * .0030, -.066 - .004 * (1 - abs(i) / 3), .004)], .0011, IR, 5))
    L.append(tube([(-.0095, -.0665, .004), (0, -.0705, .004), (.0095, -.0665, .004)], .0013, IR, 5, 2))
    # boiler (turned wood, painted) with brass bands, smokebox and front door
    bz = zb + .011 + .0145; b = lathe([(0, 0), (.0138, 0), (.0148, .001), (.0148, .060), (0, .060)], 24, RED); b.cuts(0, 0, 4); b.noise(.0004, 90, 3); L.append(b.r('X', 90).t(0, .012, bz))
    for y in (-.004, -.022, -.040): L.append(lathe([(.0149, -.0012), (.0155, -.0009), (.0155, .0009), (.0149, .0012)], 24, BR).r('X', 90).t(0, y, bz))
    L.append(lathe([(.0150, 0), (.0158, .001), (.0158, .011), (.0148, .0125), (.0120, .0128), (.0116, .0140), (.0040, .0155), (.0034, .0175), (0, .018)], 28, IR).r('X', 90).t(0, -.046, bz))
    for i in range(6): L.append(sphere(.0008, BR, 6, 4, (.0136 * math.cos(i * pi / 3 + .3), -.0588, bz + .0136 * math.sin(i * pi / 3 + .3))))
    # saddles
    for y in (-.045, -.010): L.append(box(.020, .010, .010, DK, .0015, at=(0, y, zb + .014)))
    # chimney (bent), steam dome, whistle
    ch = lathe([(.0072, 0), (.0050, .003), (.0044, .006), (.0046, .016), (.0060, .021), (.0078, .024), (.0080, .0265), (.0066, .0270), (.0052, .0245), (.0040, .018), (0, .018)], 20, IR); L.append(ch.r('X', -7).r('Y', 5).t(0, -.047, bz + .0145))
    L.append(lathe([(.0078, 0), (.0066, .002), (.0062, .007), (.0048, .0105), (.002, .012), (.0014, .0135), (0, .014)], 20, BR).t(0, -.022, bz + .0140)); L.append(lathe([(.0016, 0), (.0016, .006), (.0024, .007), (.0022, .011), (0, .012)], 10, BR).t(.003, -.004, bz + .0145))
    # handrails
    for x in (-1, 1):
        L.append(tube([(x * .0160, .010, bz + .006), (x * .0160, -.050, bz + .0055)], .0007, BR, 5))
        for y in (.004, -.024, -.048): L.append(box(.003, .0014, .0014, BR, .0003, at=(x * .0152, y, bz + .0058)))
    # cab: bent tin sheet walls with window cut-outs
    y0, y1, zc0, cw, chh = .012, .046, zb + .011, .037, .036
    for x in (-1, 1):
        # side wall as frame around window
        wl = [box(.0014, .034, .015, RED, .0004, at=(x * cw / 2, .029, zc0 + .0075)), box(.0014, .007, .014, RED, .0004, at=(x * cw / 2, .0155, zc0 + .0215)), box(.0014, .008, .014, RED, .0004, at=(x * cw / 2, .042, zc0 + .0215)), box(.0014, .034, .0075, RED, .0004, at=(x * cw / 2, .029, zc0 + .032))]
        L += wl; L.append(tube(fillet([(x * (cw / 2 + .0006), .0185, zc0 + .0145), (x * (cw / 2 + .0006), .0385, zc0 + .0145), (x * (cw / 2 + .0006), .0385, zc0 + .0288), (x * (cw / 2 + .0006), .0185, zc0 + .0288)], .002, 2, True), .0007, BR, 5, closed=True))
        L.append(tube([(x * (cw / 2 + .0015), .046, zc0 + .001), (x * (cw / 2 + .0015), .0462, zc0 + .028)], .0008, BR, 5))
        L.append(box(.010, .012, .0014, IR, .0004, at=(x * .0225, .036, zb - .001)))
        for i in range(4): L.append(sphere(.0007, BR, 6, 4, (x * (cw / 2 + .0007), .0145 + .0095 * i, zc0 + .003)))
    L.append(box(cw, .0014, chh, RED, .0004, at=(0, .0127, zc0 + chh / 2), cuts=(3, 0, 3)))
    for x in (-1, 1): L.append(cyl(.0050, .0024, BR, 16, .0005, 'Y', (x * .0098, .0126, zc0 + .0265))); L.append(cyl(.0040, .0030, 'm_plastico_negro', 14, .0002, 'Y', (x * .0098, .0126, zc0 + .0265)))
    rf = sheet(lambda u, v: ((u - .5) * .046, .005 + v * .048, zc0 + chh + .0062 - .0062 * (2 * u - 1) ** 2 - .0025 * math.exp(-((u - .8) / .18) ** 2 - ((v - .8) / .3) ** 2)), 12, 6, .0014, DK if 0 else 'm_metal_pintado'); L.append(rf)
    L.append(extrude([(-.0175, 0), (.0175, 0)] + [(.0175 - .035 * i / 8, .0052 - .0052 * (1 - 2 * i / 8) ** 2 + .0008) for i in range(9)], .0014, RED, 0).t(0, .0127, zc0 + chh - .0005))
    L.append(box(.026, .0012, .012, IR, .0004, at=(0, .020, zc0 + .010)))  # firebox plate
    # wind-up key on the left flank
    k = tube([(0, 0, 0), (-.010, 0, 0)], .0016, BR, 8)
    for s_ in (-1, 1): k.add(tube([(-.010 - .0045 * math.cos(a) * .55, 0, s_ * .0052 + .0050 * math.sin(a)) for a in [2 * pi * i / 14 for i in range(14)]], .0011, BR, 6, closed=True))
    L.append(k.r('X', 24).t(-.0145, .000, bz - .003))
    # wheels: 3 axles; big drivers at the back, small front ones; front-left missing
    for y, r in ((.034, .0145), (.004, .0145), (-.036, .0100)):
        L.append(tube([(-.0245 - (.0015 if r < .012 else 0), y, r), (.0245, y, r)], .0016, IR, 7))
        for x in (-1, 1):
            if x == -1 and r < .012: continue
            L.append(spoked_wheel(r * .92, .0056, 'm_metal_oxidado' if r > .012 else DK, 8).s(x, 1, 1).r('X', 17 * x + y * 900).t(x * .0218, y, r))
    # coupling rod between drivers, right side; the left one hangs loose from a single pin
    L.append(box(.0014, .034, .0032, BR, .0006, at=(.0262, .019, .0100)))
    for y in (.034, .004): L.append(cyl(.0018, .0035, BR, 8, .0004, 'X', (.0264, y, .0100)))
    L.append(box(.0014, .031, .0032, BR, .0006, at=(-.0262, 0, 0)).t(0, .0155, 0).r('X', -166).t(0, .034, .0100 + .002)); L.append(cyl(.0018, .0035, BR, 8, .0004, 'X', (-.0264, .034, .0120)))
    # pull cord knotted on the front hook
    cord = tube([(.0, -.058, zb + .009), (.004, -.068, .012), (.012, -.075, .0016), (.026, -.072, .0012), (.036, -.058, .0012), (.034, -.040, .0012), (.042, -.028, .0012), (.052, -.034, .0012)], .0009, 'm_tela_gris', 5, 6)
    tilt = lambda m: m.r('Y', -5.2, (.0218, 0, .0)) if 0 else m
    for m in L: m.t(0, ly + .0, 0)
    # lost wheel: nose drops to the left
    for m in L: m.r('Y', -7.0, (.0245, 0, .0)); m.r('X', 2.2, (0, ly + .034, 0))
    lo = min(m.bounds()[0][2] for m in L)
    for m in L: m.t(0, 0, -lo)
    P.add(*L, cord.t(0, ly, 0), node='locomotora')
    # wagon ----------------------------------------------------------------
    vy = .064; P.node('vagon', (0, vy, 0), (0, 0, 0)); G = []
    f = box(.040, .078, .007, WD, .0015, 2, cuts=(2, 6, 0), at=(0, 0, .0185)); f.noise(.0006, 60, 5); G.append(f)
    for i, x in enumerate((-1, 1)):
        for j in range(3):
            if x == -1 and j == 2: continue
            s_ = box(.0022, .076, .0064, 'm_madera_pintada', .0006, cuts=(0, 7, 0), at=(x * .0195, 0, .0262 + j * .0076)); s_.noise(.0007, 50, i * 3 + j); G.append(s_)
        for y in (-.034, 0, .034): G.append(box(.0026, .0046, .025, DK, .0006, at=(x * .0217, y, .0335)))
    # broken slat hanging off
    s_ = box(.0022, .044, .0062, 'm_madera_pintada', .0004, cuts=(0, 6, 2)); s_.warp(lambda p: V((p.x, p.y + (.004 * noise.noise(V((p.z * 900, 1, 2))) if p.y > .02 else 0), p.z))); G.append(s_.t(0, .022, 0).r('X', -19).t(-.0205, -.036, .0414))
    for y in (-1, 1):
        for j in range(3): e = box(.038, .0022, .0064, 'm_madera_pintada', .0006, cuts=(4, 0, 0), at=(0, y * .0375, .0262 + j * .0076)); G.append(e.noise(.0005, 60, 7 + j + y))
    for y in (-.024, .024):
        G.append(tube([(-.0245, y, .0105), (.0245, y, .0105)], .0015, IR, 7), ) if 0 else G.append(tube([(-.0245, y, .0105), (.0245, y, .0105)], .0015, IR, 7))
        G.append(box(.010, .008, .008, DK, .001, at=(0, y, .0120)))
        for x in (-1, 1): G.append(spoked_wheel(.0095, .0052, DK, 6).s(x, 1, 1).r('X', 31 * x + y * 700).t(x * .0215, y, .0105)); G.append(box(.004, .010, .009, DK, .001, at=(x * .0165, y, .0130)))
    # cargo: glass marble, a stub of pencil, wood blocks
    G.append(sphere(.0068, 'm_cristal', 12, 8, (.006, -.018, .0288)), sphere(.003, 'm_pintura_coche_azul', 8, 6, (.006, -.018, .0288))) if 0 else G.extend([sphere(.0068, 'm_cristal', 12, 8, (.006, -.018, .0290)), sphere(.0036, 'm_pintura_coche_azul', 8, 6, (.006, -.018, .0290))])
    G.append(box(.013, .013, .013, 'm_madera_pintada', .0012, 2).r('Z', 25).t(-.006, .012, .0287)); G.append(box(.012, .012, .012, WD, .0012, 2).r('Z', -12).r('X', 90).t(.010, .024, .0282))
    pen = lathe([(0, -.022), (.0022, -.022), (.0022, .012), (.0006, .019), (0, .020)], 6, 'm_tela_verde', angle=20).r('X', 90).r('Z', 12).t(-.009, -.012, .0244); G.append(pen)
    # hook & ring coupling
    G.append(tube([(0, -.037, .0185), (0, -.046, .0185), (.0, -.050, .0165), (0, -.052, .0190), (0, -.050, .0205)], .0011, IR, 6, 3)); G.append(tube([(.0045 * math.cos(a), -.0555 + .0055 * math.sin(a), .0180 + .002 * math.sin(a)) for a in [2 * pi * i / 14 for i in range(14)]], .0009, IR, 4, closed=True))
    for m in G: m.r('Z', -9).t(.004, vy, 0)
    P.add(*G, node='vagon'); return P


@prop('botella_whisky')
def botella():
    P = Prop('botella_whisky', 'Botella whisky; hijo liquido (m_cuero: sustituir por ambar translucido); m_etiqueta curva UV 0-1', ao=.03)
    ex = lambda a: (1.0 / (abs(math.cos(a)) ** 5 + abs(math.sin(a)) ** 5) ** (1 / 5))  # rounded-square plan
    N = 40; prof = [(.0, .004, 1), (.022, .003, 1), (.033, .0, 1), (.0375, .003, 1), (.0385, .010, 1), (.0385, .150, 1), (.0375, .162, .9), (.034, .174, .7), (.027, .185, .45), (.0195, .194, .15), (.0160, .203, 0), (.0150, .214, 0), (.0145, .250, 0), (.0147, .254, 0), (.0172, .256, 0), (.0172, .262, 0), (.0150, .264, 0), (.0142, .278, 0)]
    def body(prof, mat, k=0, c1=True, segs=N):
        L = []
        for r, z, q in prof: L.append([V(((r - k) * (1 + (ex(a) - 1) * q) * math.cos(a), (r - k) * (1 + (ex(a) - 1) * q) * math.sin(a), z)) if r > 0 else V((.0001 * math.cos(a), .0001 * math.sin(a), z)) for a in [2 * pi * (i + .5) / segs for i in range(segs)]])
        return loft(L, mat, True, c1, angle=50)
    P.add(body(prof[1:], 'm_cristal'))
    # thick base punt
    # whisky: one third left, meniscus against the wall
    P.node('liquido', (0, 0, 0)); lv = .068; pr = [(.030, .0075, 1), (.0352, .0095, 1), (.0362, .014, 1), (.0362, lv, 1), (.0358, lv + .0002, 1), (.033, lv - .0012, 1), (.0, lv - .0014, 1)]
    P.add(body(pr, 'm_cuero', segs=32), node='liquido')
    # front label wrapping the face and shoulders, one corner peeling; smaller neck label
    def lab(r, a0, a1, z0, z1, q, peel=0, n=14, m=6):
        def f(u, v):
            a = math.radians(-90 + a0 + (a1 - a0) * u); R = (r + .0004) * (1 + (ex(a) - 1) * q); k = max(0, u * .7 + (1 - v) * .8 - 1.18) * peel
            return (R * math.cos(a) + k * .010, R * math.sin(a) - k * .035, z0 + (z1 - z0) * v + k * .012)
        g = sheet(f, n, m, 0, 'm_etiqueta', angle=80)
        i = 0; g.bm.faces.ensure_lookup_table()
        for jv in range(m):
            for iu in range(n):
                fc = g.bm.faces[jv * n + iu]; fc[g.keep] = 1
                for l, (du, dv) in zip(fc.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[g.uv].uv = ((iu + du) / n, (jv + dv) / m)
        return g
    def back(q): c = q.copy().mat('m_papel'); c.bm.normal_update(); [setattr(v, 'co', v.co - v.normal * .0002) for v in c.bm.verts]; return c.flip()
    g = lab(.0385, -52, 52, .034, .128, 1, 1); g2 = lab(.0151, -75, 75, .219, .240, 0, 0, 12, 2); P.add(g, back(g), g2, back(g2))
    # screw cap, half-torn seal strip
    P.add(lathe([(0, .258), (.0165, .258), (.0168, .262), (.0168, .281), (.0158, .2835), (.0, .2838)], 28, 'm_plastico_negro', angle=35).t(0, 0, .0045))
    for i in range(24): P.add(box(.0008, .0012, .015, 'm_plastico_negro', 0, at=(.0170, 0, .2755)).r('Z', i * 15))
    P.add(lathe([(0, .259), (.0169, .259), (.0172, .260), (.0172, .2645), (.0169, .2655)], 28, 'm_laton').t(0, 0, .001))
    P.add(sweep([(-.0035, -.0002), (.0035, -.0002), (.0035, .0002), (-.0035, .0002)], catmull([(.0172, 0, .262), (.0195, -.003, .255), (.0185, -.006, .243), (.0215, -.008, .232)], 4), 'm_papel', up=(0, 1, .2)))
    return P


@prop('vaso')
def vaso():
    P = Prop('vaso', 'Vaso bajo facetado con culo de licor; hijo liquido', ao=.02); n = 40
    def R(r, i, f): return r * (1 - f * .055 * (abs(math.sin(i * pi / 4)) ** 1.5))
    pr = [(.026, 0, 0), (.0315, .0015, .4), (.0335, .005, 1), (.0360, .045, 1), (.0372, .054, .3), (.0378, .062, 0), (.0385, .088, 0), (.0380, .0895, 0), (.0368, .0888, 0), (.0358, .062, 0), (.0318, .016, 0), (.028, .0125, 0)]
    L = [[V((R(r, i, f) * math.cos(2 * pi * i / n), R(r, i, f) * math.sin(2 * pi * i / n), z)) for i in range(n)] for r, z, f in pr]
    m = loft(L, 'm_cristal', True, True, angle=35); P.add(m)
    P.node('liquido', (0, 0, 0)); P.add(lathe([(0, .0128), (.0276, .0128), (.0314, .0162), (.0322, .0235), (.0305, .0229), (0, .0228)], 24, 'm_cuero'), node='liquido'); return P


@prop('mochila')
def mochila():
    P = Prop('mochila', 'Mochila de nino; origen = contacto espalda alta; cuerpo hacia -Z Godot, tirantes hacia +Z', ao=.07, ground=False)
    F, G2, LE = 'm_tela_roja', 'm_tela_gris', 'm_cuero'; W, H, D = .30, .42, .155
    # main bag: pressure-inflated shell, flattened on the back side
    b = box(W, D * .75, H, F, .035, 3).cuts(9, 3, 13); b.noise(.004, 9, 2); b = cloth(b, frames=22, pressure=5.0, shrink=-.05, gravity=.35, bend=.5, tension=14, mass=.3, air=4)
    lo, hi = b.bounds(); b.t(*(-(lo + hi) / 2)); s_ = hi - lo; b.s(W / s_[0], D / s_[1], H / s_[2])
    def shape(p):
        k = p.z / H + .5; p.y *= 1.18 - .42 * k; p.x *= 1.04 - .13 * k ** 2
        if p.y < 0: p.y *= .45
        p.z -= .014 * math.exp(-(p.x / .07) ** 2) * (k > .8); p.y += .012 * (1 - k); return p
    b.warp(shape); n = len(b.bm.faces) * 2; b.decimate(min(1, 2300 / n)); b.angle = 80; lo, hi = b.bounds(); b.t(0, -lo[1], 0); yb = b.bounds()[1][1]
    cz = -.15; P.add(b.t(0, 0, cz)); bvh = BVHTree.FromBMesh(b.bm)
    def surf(x, z, off=.0):  # outer face y at x,z
        h = bvh.ray_cast(V((x, 1, z)), V((0, -1, 0)))[0]; return (h.y if h else .10) + off
    # leather base panel wrapping the bottom
    P.add(sheet(lambda u, v: ((u - .5) * W * .92, surf((u - .5) * W * .84, cz - H / 2 + .045 + v * .06, .003), cz - H / 2 + .035 + v * .062), 12, 4, .003, LE))
    # front pocket (inflated), with its own zip and flap
    p = pillow(.215, .17, .075, F, 16, 7, 5, -.05, flat=.4, frames=22); p.decimate(.55); p.angle = 80; pz = cz - .075; P.add(p.r('X', 90).t(0, surf(0, pz) + .012, pz))
    pv = BVHTree.FromBMesh(p.bm)
    def surf2(x, z, off=0):
        h = pv.ray_cast(V((x, 1, z)), V((0, -1, 0)))[0]; a = surf(x, z); return max(a, h.y if h else 0) + off
    def zipline(pts, w=.010):
        P.add(sweep([(-w / 2, 0), (w / 2, 0), (w / 2, .0016), (-w / 2, .0016)], pts, G2, up=(0, 1, 0)))
        P.add(sweep([(-.0022, .0012), (.0022, .0012), (.0016, .003), (-.0016, .003)], pts, 'm_laton', up=(0, 1, 0)))
    zp = [(x, 0, pz + .052 - .010 * (x / .09) ** 2) for x in np.linspace(-.085, .085, 13)]; zipline([V((x, surf2(x, z, .0005), z)) for x, _, z in zp])
    zx, zz = -.05, pz + .049; pull = [box(.006, .004, .010, 'm_laton', .001, at=(0, 0, 0)), box(.004, .0015, .020, 'm_laton', .0006, at=(0, .002, -.014)).r('Y', 14), tube([(.004, .003, -.022), (.006, .004, -.034), (.003, .003, -.045)], .0018, G2, 5, 3)]
    for q in pull: P.add(q.t(zx, surf2(zx, zz, .004), zz))
    # flap over the top with two straps + buckles
    def flap(u, v):
        x = (u - .5) * W * (.90 - .05 * v); t = v; y0 = .022; z0 = cz + H / 2 - .012
        a = min(1, t / .42); yt = y0 + (surf(x * .9, cz + .12, .010) - y0) * math.sin(a * pi / 2); zt = z0 + .020 * math.sin(a * pi) ** .7 - .030 * a ** 3 - .022 * (abs(2 * u - 1) ** 3)
        if t > .42: k = (t - .42) / .58; zt -= k * (.125 - .025 * (2 * u - 1) ** 4); yt = max(yt, surf(x * .9, zt, .009)) + .006 * k * noise.noise(V((u * 6, 2, 1)))
        return (x + .004 * noise.noise(V((v * 7, u * 4, 3))), yt, zt + .004 * noise.noise(V((u * 6, v * 5, 1))))
    fl = sheet(flap, 18, 14, .0045, F, angle=75); P.add(fl); fv = BVHTree.FromBMesh(fl.bm)
    ed = [V(flap(0, v / 12)) for v in range(3, 13)] + [V(flap(u / 14, 1)) for u in range(1, 14)] + [V(flap(1, v / 12)) for v in range(12, 2, -1)]; P.add(tube(ed, .0033, LE, 6))
    def surf3(x, z, off):
        h = fv.ray_cast(V((x, 1, z)), V((0, -1, 0)))[0]; return max(surf2(x, z), h.y if h else 0) + off
    for x in (-.075, .075):
        end = -.155 if x < 0 else -.185
        pt = [V((x + .003 * math.sin(z * 40), surf3(x, z, .002), z)) for z in np.linspace(cz + .165, cz + .165 + end * .92, 12)]; 
        if x > 0: pt[-1].y += .012; pt[-2].y += .005
        P.add(sweep([(-.011, 0), (.011, 0), (.011, .0024), (-.011, .0024)], pt, LE, up=(0, 1, 0))); z = cz + .055; y = surf3(x, z, .005)
        P.add(tube(fillet([(x - .015, y, z - .011), (x + .015, y, z - .011), (x + .015, y, z + .011), (x - .015, y, z + .011)], .004, 2, True), .0017, 'm_laton', 6, closed=True), tube([(x, y + .001, z - .011), (x, y + .0025, z + .012)], .0012, 'm_laton', 5))
        for i in range(3): P.add(cyl(.0016, .001, 'm_laton', 7, .0002, 'Y', (x, surf3(x, z - .035 - i * .014, .0048), z - .035 - i * .014)))
    # side pockets
    for s_ in (-1, 1):
        q = pillow(.10, .13, .05, G2, 9, 6, 7 + s_, -.05, flat=.4, frames=16); q.angle = 80; P.add(q.r('X', 90).r('Z', 90).t(s_ * (W / 2 - .004), .060, cz - .10)); P.add(tube([(s_ * (W / 2 + .018 - .012 * (2 * t - 1) ** 2), .060 + .045 * (2 * t - 1), cz - .040) for t in np.linspace(0, 1, 7)], .004, LE, 6))
    # grab loop
    P.add(sweep(rrect(.018, .004, .0015, 1), catmull([(-.035, .012, cz + H / 2 - .010), (-.030, .010, cz + H / 2 + .020), (0, .008, cz + H / 2 + .034), (.030, .010, cz + H / 2 + .020), (.035, .012, cz + H / 2 - .010)], 4), G2, up=(0, 1, 0)))
    # padded shoulder straps, lower webbing with slider
    for s_ in (-1, 1):
        pts = catmull([(s_ * .050, .012, .030), (s_ * .058, -.030, .052), (s_ * .068, -.080, .044), (s_ * .078, -.118, .005), (s_ * .088, -.130, -.055), (s_ * .098, -.118, -.115), (s_ * .106, -.090, -.165)], 5); n = len(pts)
        wd = [.8 + .35 * math.sin(pi * min(1, i / n * 1.15)) for i in range(n)]
        st = sweep([(a, b) for a, b in rrect(.044, .012, .0055, 2)], pts, F, scale=wd, up=(0, -.55, 1)); P.add(st.noise(.0015, 25, s_ + 3)); st.angle = 75
        for e in (-1, 1):
            P.add(sweep(circ(.0022, 5), [p + V((e * .0215 * w, 0, 0)) for p, w in zip(pts, wd)], LE))
        w2 = catmull([pts[-2], (s_ * .110, -.068, -.200), (s_ * .116, -.030, -.255), (s_ * .118, .010, -.310), (s_ * .115, .022, -.330)], 4); P.add(sweep([(-.0115, -.001), (.0115, -.001), (.0115, .001), (-.0115, .001)], w2, G2, up=(0, -1, .6)))
        c = w2[3]; P.add(box(.032, .007, .024, 'm_plastico_negro', .002, 2).r('X', 38).t(*c)); P.add(tube([c + V((0, -.004, 0)), c + V((.004 * s_, -.016, -.03)), c + V((.002, -.014, -.07))], .0028, G2, 5, 3))
    # little key-ring figure: brass star on a cord
    x, z = .098, cz + .03; y = surf3(x, z, .004); P.add(tube([(x, y, z), (x + .003, y + .006, z - .02), (x, y + .004, z - .038)], .001, G2, 5, 3))
    star = [((.013 if i % 2 == 0 else .0058) * math.sin(i * pi / 5), (.013 if i % 2 == 0 else .0058) * math.cos(i * pi / 5)) for i in range(10)]; P.add(extrude(star, .003, 'm_laton', .0007).t(x, y + .005, z - .051))
    # sewn patch
    P.add(sheet(lambda u, v: (-.02 + (u - .5) * .062, surf2(-.02 + (u - .5) * .062, pz - .02 + (v - .5) * .05, .0016), pz - .02 + (v - .5) * .05), 6, 5, .0012, 'm_tela_verde'))
    return P


@prop('barra_hierro')
def barra():
    P = Prop('barra_hierro', 'Palanqueta/ferralla 90 cm; agarre encintado en origen, eje +Y Godot', ao=.02, ground=False); I = 'm_metal_oxidado'
    L0, L1 = -.12, .78; pts = [V((0, 0, L0)), V((.0, .0, -.03)), V((0, .001, .1)), V((.002, 0, .3)), V((-.001, .002, .5)), V((.0, .0, .64)), V((.0, -.004, .70)), V((0, -.022, .745)), V((0, -.050, .760)), V((0, -.074, .745))]
    pa = catmull(pts, 7); n = len(pa); bm = []
    # hexagonal bar, claw flattening at the hook, chisel at the tail
    prof = circ(.0112, 12); 
    b = sweep([(.0112 * math.cos(2 * pi * i / 12) * (1 if i % 2 else 1.06), .0112 * math.sin(2 * pi * i / 12) * (1 if i % 2 else 1.06)) for i in range(12)], pa, I, up=(1, 0, 0), angle=50)
    def f(p):
        k = max(0, min(1, (-p.y - .030) / .042)) if p.z > .7 else 0
        if k: c = V((0, p.y, .757 - .012 * k)); p.x *= 1 + .55 * k; p.z = c.z + (p.z - c.z) * (1 - .72 * k)
        t = max(0, min(1, (L0 + .055 - p.z) / .055)); p.y *= 1 - .82 * t; p.x *= 1 + .35 * t; return p
    b.warp(f); P.add(b.noise(.0009, 40, 2).noise(.0004, 160, 5))
    # claw notch: dark V wedge set in the tip
    P.add(extrude([(-.0035, -.076), (.0035, -.076), (.0005, -.052), (-.0005, -.052)], .0062, 'm_plastico_negro', 0, plane='XY').t(0, 0, .7475))
    # raised rebar-like lugs worn off: a few rust scabs
    rnd = random.Random(4)
    for i in range(16):
        z = rnd.uniform(.13, .66); a = rnd.uniform(0, 6.28); s_ = sphere(.0042, I, 7, 4).s(1, .35, rnd.uniform(1, 2.6)); P.add(s_.noise(.001, 200, i).t(0, .0102, 0).r('Z', math.degrees(a)).t(0, 0, z))
    # cloth/insulation tape grip, overlapping spiral with lifted end
    def wrap(z0, z1, turns, mat, r, w):
        N = int(turns * 14); pt = [V((0, 0, z0 + (z1 - z0) * i / N)) for i in range(N + 1)]; a = [2 * pi * turns * i / N for i in range(N + 1)]
        bmx = bmesh.new(); prev = None
        for i, (p, t) in enumerate(zip(pt, a)):
            rr = r + .0006 * noise.noise(V((t * 1.3, z0 * 9, 2))); d = V((math.cos(t), math.sin(t), 0)); row = [bmx.verts.new(p + d * (rr - .0012) + V((0, 0, -w / 2 - .0002))), bmx.verts.new(p + d * (rr - .0001) + V((0, 0, -w / 2))), bmx.verts.new(p + d * (rr + .0009) + V((0, 0, w / 2))), bmx.verts.new(p + d * (rr - .0012) + V((0, 0, w / 2 + .0004)))]
            if prev:
                for k in range(4): bmx.faces.new((prev[k], row[k], row[(k + 1) % 4], prev[(k + 1) % 4]))
            else: bmx.faces.new(row)
            prev = row
        bmx.faces.new(prev[::-1]); bmesh.ops.recalc_face_normals(bmx, faces=bmx.faces[:])
        return M(bmx, mat, 50)
    P.add(wrap(-.085, .085, 9.5, 'm_goma', .0133, .0215)); P.add(wrap(.070, .092, 1.6, 'm_tela_gris', .0143, .012))
    P.add(sheet(lambda u, v: (.0142 + .010 * u ** 1.5, -.002 - u * .022, .083 + (v - .5) * .017 - u * .006), 4, 1, .0008, 'm_goma'))
    # leather-less wrist cord
    P.add(tube([(.008, .004, -.088), (.024, .010, -.105), (.030, .012, -.140), (.014, .004, -.165), (-.008, -.004, -.150), (-.016, 0, -.115), (-.009, .003, -.089)], .0021, 'm_tela_gris', 5, 4)); P.add(wrap(-.093, -.084, 2, 'm_tela_gris', .0138, .005))
    return P


@prop('foto_doblada')
def foto():
    P = Prop('foto_doblada', 'Foto 10x15 con doblez y esquina rota; agarre abajo-centro, frente +Z', ao=.004, ground=False); W, H = .10, .15; nx, ny = 14, 22
    vs = sorted(set([i / ny for i in range(ny + 1)] + [.495, .505])); us = [i / nx for i in range(nx + 1)]
    def g(u, v):
        x = (u - .5) * W; z = v * H; c = H * .5; a = math.radians(24); r = z - c
        y = 0; zz = z
        if r > 0: y = -r * math.sin(a); zz = c + r * math.cos(a)
        y += .0022 * math.exp(-abs(r) / .004) # raised crease ridge
        y += -.0055 * (2 * u - 1) ** 2 * (.5 + .5 * v) + .0012 * noise.noise(V((u * 3, v * 4, 2)))
        k = max(0, u + v - 1.78) / .22; y -= .012 * k ** 1.4; x -= .004 * k; zz -= .003 * k # dog ear
        k = max(0, (1 - u) + (1 - v) - 1.86) / .14; y -= .006 * k * k
        return V((x, y, zz - .022))
    def face(off, mat):
        bm = bmesh.new(); G = [[bm.verts.new(g(u, v)) for u in us] for v in vs]; bm.normal_update(); m = M(bm, mat, 80)
        for j in range(len(vs) - 1):
            for i in range(nx):
                q = bm.faces.new((G[j][i], G[j][i + 1], G[j + 1][i + 1], G[j + 1][i])); q[m.keep] = 1
                for l, (a, b) in zip(q.loops, ((us[i], vs[j]), (us[i + 1], vs[j]), (us[i + 1], vs[j + 1]), (us[i], vs[j + 1]))): l[m.uv].uv = (a, b)
        m.mat(mat); bm.normal_update()
        for v in bm.verts: v.co += v.normal * off
        # torn top-left corner
        return m
    a = face(.00022, 'm_foto'); b = face(-.00022, 'm_papel').flip(); P.add(a, b)
    # paper edge
    rim = [(u, 0) for u in us] + [(1, v) for v in vs[1:]] + [(u, 1) for u in us[::-1][1:]] + [(0, v) for v in vs[::-1][1:-1]]
    P.add(sweep([(-.0003, -.0003), (.0003, -.0003), (.0003, .0003), (-.0003, .0003)], [g(u, v) for u, v in rim], 'm_papel', True))
    # cracked emulsion showing white stock along the crease
    rnd = random.Random(3); bm = bmesh.new(); prev = None
    for i in range(41):
        u = i / 40; w0, w1 = rnd.uniform(.0002, .0014) * (.4 + rnd.random()), rnd.uniform(.0002, .0014); f = lambda v: g(u, v) + V((0, -.00045, 0)); row = [bm.verts.new(f(.5 - w0 / H)), bm.verts.new(f(.5) + V((0, -.0001, 0))), bm.verts.new(f(.5 + w1 / H))]
        if prev: bm.faces.new((prev[0], row[0], row[1], prev[1])); bm.faces.new((prev[1], row[1], row[2], prev[2]))
        prev = row
    P.add(M(bm, 'm_papel', 80)); return P
