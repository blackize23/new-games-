"""Efectos de sonido (mono, 44.1 kHz, 16 bit). Uso: gen_sfx.py [filtro]"""
import sys
from dsp import *

REG = []
def sfx(names, desc, peak=-3.0, prov="", **kw):
    """Registra un generador para uno o varios archivos (variaciones)."""
    names = [names] if isinstance(names, str) else names
    def deco(fn):
        for i, nm in enumerate(names):
            REG.append((nm, fn, i, desc, peak, prov, kw))
        return fn
    return deco
def var(base, k): return [f"{base}_{i+1}" for i in range(k)]

# ============================================================ bloques comunes
def thump(rng, n, f0=90, f1=48, dec=.06, drop=.02, body=.75):
    """Golpe grave: seno que cae + ruido de banda estrecha (materia, no «808»)."""
    t = t_(n); f = f1 + (f0 - f1) * np.exp(-t / drop)
    s = .62 * np.sin(2 * np.pi * np.cumsum(f) / SR)
    m = norm(bp(rng.standard_normal(n + 2000), f1 * .9, f0 * 3.2, 1)[2000:])
    return tailfade((s * np.exp(-t / dec) + body * m * np.exp(-t / (dec * .62))) * (1 - np.exp(-t / .0012)))

def burst(rng, n, lo, hi, dec, att=.0008, order=2):
    t = t_(n)
    return tailfade(norm(bp(rng.standard_normal(n), lo, hi, order)) * np.exp(-t / dec) * (1 - np.exp(-t / att)))

def presence(y, low=-5, mid=5, split=170):
    """Equilibra golpes para altavoces pequeños: menos bajo, más medios."""
    return fft_eq(y, [(20, low - 6), (55, low - 2), (split, low), (split * 2.4, mid), (2400, mid), (4500, mid * .4), (20000, mid * .4)], False)

def room(x, rng, size=.012, g=.18, n=5, damp=3500):
    """Primeras reflexiones cortas: aire alrededor sin reverberación audible."""
    y = np.pad(x, (0, n_(size * 4))); w = lp(y, damp)
    for _ in range(n):
        d = n_(rng.uniform(.25, 3) * size); y[d:] += g * rng.choice([-1, 1]) * rng.uniform(.4, 1) * w[:len(y) - d]
    return y

def creak(rng, dur, r0, r1, body, q=22, bright=1.0):
    """Quejido adherencia-deslizamiento a través de un cuerpo resonante."""
    n = n_(dur); t = np.linspace(0, 1, n)
    r = r0 * (r1 / r0) ** t * (1 + .25 * (slow(rng, n, 5) - .5))
    x = stickslip(rng, n, r, .1, .0005 / bright)
    y = resonate(x, body, [q] * len(body), 1 / np.arange(1, len(body) + 1) ** .5)
    a = np.sin(np.pi * t) ** .6 * slow(rng, n, 7, .35, 1)
    return norm(y * a)

# ===================================================================== pasos
def step(rng, heel, toe, gap):
    y = np.zeros(n_(.75)); place(y, heel, .004); place(y, toe, .004 + gap, rng.uniform(.4, .65)); return y

@sfx(var("paso_madera", 5), "Paso sobre tarima vieja; la tabla cede y a veces cruje")
def _(rng, i):
    f0 = rng.uniform(92, 128)
    def hit(g):
        n = n_(.4)
        fr = f0 * np.array([1, 1.63, 2.42, 3.5, 5.1, 7.7]) * rng.uniform(.97, 1.03, 6)
        return g * (modal(n, fr, [.055, .042, .03, .02, .013, .008], [1, .7, .5, .35, .22, .12], rng, .0015)
                    + .9 * thump(rng, n, 120, 62, .05) + .16 * burst(rng, n, 900, 3800, .009) + .05 * burst(rng, n, 200, 1500, .05))
    y = step(rng, hit(1), hit(.8), rng.uniform(.085, .13))
    if i in (1, 3, 4):
        c = creak(rng, rng.uniform(.18, .32), rng.uniform(45, 70), rng.uniform(80, 130), rng.uniform(.9, 1.1) * np.array([410, 760, 1230, 1900]))
        place(y, c, rng.uniform(.1, .18), .07)
    return room(presence(y, -4, 9), rng, .014, .2)

@sfx(var("paso_asfalto", 5), "Suela sobre asfalto con arenilla")
def _(rng, i):
    def hit(g):
        n = n_(.3)
        return g * (.8 * thump(rng, n, 140, 70, .028) + .5 * burst(rng, n, 250, 1400, .022, .001) + .14 * burst(rng, n, 1800, 6500, .014))
    y = step(rng, hit(1), hit(.75), rng.uniform(.09, .13))
    k = rng.integers(26, 44)
    gr = grains(rng, len(y), .004 + rng.beta(1.3, 3, k) * .27, (1800, 7500), (.0008, .004), (.02, .16), 3)
    return presence(y, -5, 7) + gr * .9

@sfx(var("paso_ceniza", 5), "Paso hundido en ceniza: crujido sordo, seco, casi nieve")
def _(rng, i):
    n = n_(.75); y = np.zeros(n)
    for at, g, d in ((.004, 1, .17), (rng.uniform(.13, .18), .7, .15)):
        k = rng.integers(170, 240)
        tt = at + rng.beta(1.8, 3.2, k) * d
        y += g * .5 * grains(rng, n, tt, (380, 2300), (.0015, .007), (.05, .4), 2.2)
        s = burst(rng, n_(.3), 180, 1100, .06, .018); place(y, s, at, .6 * g)
        place(y, thump(rng, n_(.2), 85, 50, .035), at, .75 * g)
    return lp(presence(y, -7, 5), 4200, 1)

@sfx(var("paso_cristal", 5), "Paso sobre cristales rotos: esquirlas que se parten y ruedan")
def _(rng, i):
    y = step(rng, thump(rng, n_(.2), 130, 72, .03) + .3 * burst(rng, n_(.2), 300, 1500, .02),
             .7 * burst(rng, n_(.2), 300, 1600, .02), rng.uniform(.09, .13))
    for _ in range(rng.integers(16, 24)):
        at = .004 + rng.beta(1.1, 2.8) * .34; f = np.exp(rng.uniform(np.log(1900), np.log(6800)))
        m = modal(n_(.18), f * np.array([1, 1.58, 2.31, 3.17]) * rng.uniform(.96, 1.04, 4),
                  rng.uniform(.004, .028) * np.array([1, .7, .5, .35]), [1, .7, .5, .3], rng, .0002)
        place(y, m, at, rng.uniform(.04, .2))
    y += grains(rng, len(y), .004 + rng.beta(1.2, 3, 70) * .36, (2200, 8500), (.0005, .0025), (.02, .16), 4)
    return fft_eq(y, [(20, 0), (2200, 0), (3500, -8), (5500, -6), (9000, -4), (14000, -5), (20000, -12)])

@sfx(var("paso_baldosa", 5), "Paso sobre baldosa de hospital: seco, duro, con aire")
def _(rng, i):
    f = rng.uniform(720, 900)
    def hit(g):
        n = n_(.3)
        return g * (.7 * thump(rng, n, 170, 85, .022) + .42 * modal(n, f * np.array([1, 1.9, 3.1, 4.7]), [.016, .011, .008, .005], [1, .7, .45, .25], rng)
                    + .32 * burst(rng, n, 700, 4200, .007) + .06 * burst(rng, n, 3000, 9000, .005))
    y = step(rng, hit(1), hit(.6), rng.uniform(.08, .12))
    return room(presence(y, -6, 4), rng, .026, .3, 8, 5000)

# ====================================================================== tela
def cloth(rng, dur, lo, hi, strokes, grain=60):
    n = n_(dur); y = np.zeros(n)
    base = bp(noise(rng, n, -.8), lo, hi)
    e = np.zeros(n); t = t_(n)
    for c, w, g in strokes: e += g * np.exp(-((t - c) / w) ** 2)
    e *= slow(rng, n, 38, .45, 1)
    y = base * e * .4
    ts = rng.choice(n, grain, p=e / e.sum()) / SR
    return y + grains(rng, n, ts, (lo * 1.4, hi), (.0008, .003), (.05, .35), 2.5)

@sfx(var("ropa", 4), "Roce de ropa al moverse", -10)
def _(rng, i):
    d = rng.uniform(.3, .45)
    return cloth(rng, d, 350, 4200, [(d * .3, .06, 1), (d * rng.uniform(.55, .7), .05, rng.uniform(.3, .7))])

@sfx("tela_chaqueta", "Joe se quita la chaqueta y se la pone a Ray", -6)
def _(rng, i):
    y = cloth(rng, 2.3, 220, 3800, [(.25, .13, .8), (.62, .1, .6), (1.0, .16, 1), (1.55, .2, .7), (1.95, .1, .4)], 420)
    place(y, thump(rng, n_(.3), 80, 45, .05), 1.52, .7); place(y, thump(rng, n_(.3), 75, 45, .05), 1.93, .4)
    return y

@sfx("mano_coger", "La mano de Ray en la de Joe: piel, tela, un calor grave (alivio)", -8)
def _(rng, i):
    n = n_(1.1); y = np.zeros(n)
    place(y, cloth(rng, .4, 300, 3000, [(.14, .06, 1)], 40), 0, .5)
    place(y, thump(rng, n_(.35), 105, 62, .06, .03), .17, .75)
    place(y, burst(rng, n_(.2), 260, 1300, .025, .006), .17, .35)
    place(y, thump(rng, n_(.3), 90, 58, .045, .03), .3, .35)
    t = t_(n); warm = (np.sin(2 * np.pi * 130.8 * t) + .5 * np.sin(2 * np.pi * 196 * t + 1)) * env(n, [(0, 0), (.17, 0), (.38, 1), (1.05, 0)]) ** 1.5
    return y + .16 * warm

@sfx("mano_soltar", "La mano se suelta: roce que se aleja y un vacío leve", -10)
def _(rng, i):
    n = n_(.8); y = cloth(rng, .8, 320, 3400, [(.12, .05, .7), (.26, .09, 1)], 60)
    air = bp(noise(rng, n), 180, 700) * env(n, [(0, 0), (.2, 0), (.34, 1), (.75, 0)]) ** 2
    place(y, thump(rng, n_(.3), 62, 44, .06, .03), .2, .4)
    return y + .14 * air

# ==================================================================== combate
@sfx(var("hierro_aire", 3), "Barra de hierro cortando el aire; pesada")
def _(rng, i):
    d = rng.uniform(.42, .55); n = n_(d); t = t_(n); c = d * .48
    e = np.exp(-((t - c) / (.075 + .02 * i)) ** 2)
    x = noise(rng, n, -.6)
    H = lambda tt, f: 1 / np.sqrt(1 + ((f[None] - (170 + 780 * np.exp(-((tt - c) / .07) ** 2))[:, None]) / 210) ** 2) ** 1.6
    y = norm(tvfilter(x, H)) * e
    ton = np.sin(2 * np.pi * np.cumsum(118 + 70 * e) / SR) * e
    return y + .22 * ton + .06 * bp(x, 2000, 6000) * e ** 2

def bar_ring(rng, n, f0, dec, g=1.0):
    fr = f0 * BAR[:5] * rng.uniform(.995, 1.005, 5)
    return g * (modal(n, fr, dec * np.array([1, .7, .45, .28, .16]), [.5, 1, .7, .4, .2], rng) + .5 * modal(n, fr * 1.004, dec * np.array([.9, .6, .4, .2, .1]), [.5, .8, .5, .3, .1], rng))

@sfx(var("hierro_carne", 4), "Hierro contra cuerpo: golpe sordo, húmedo, hueso", prov="")
def _(rng, i):
    n = n_(.8); y = np.zeros(n)
    place(y, thump(rng, n_(.4), 165, 46, .075, .018), .004, 1.1)
    place(y, burst(rng, n_(.2), 160, 900, .028), .004, .8)
    for _ in range(rng.integers(2, 5)):   # hueso
        place(y, burst(rng, n_(.03), 900, 3200, .0022, .0002), .006 + rng.random() * .03, rng.uniform(.25, .55))
    k = 9                                   # humedad: burbujas que suben de tono
    for _ in range(k):
        m = n_(.05); tt = t_(m); f = rng.uniform(280, 820); d = rng.uniform(.006, .015)
        b = np.sin(2 * np.pi * np.cumsum(f * (1 + tt / .05 * rng.uniform(.2, .9))) / SR) * np.exp(-tt / d) * (1 - np.exp(-tt / .001))
        place(y, b, .02 + rng.beta(1.2, 2.5) * .28, rng.uniform(.05, .17))
    wet = bp(noise(rng, n, -.5), 400, 2600) * env(n, [(0, 0), (.02, 1), (.09, .25), (.16, .5), (.3, 0), (.8, 0)]) * slow(rng, n, 70, 0, 1, 2)
    y += .22 * wet + .045 * np.pad(bar_ring(rng, n - 200, 210 + 12 * i, .12), (200, 0))
    return sat(room(presence(y, -6, 5), rng, .01, .15), 1.6)

@sfx(var("hierro_pared", 2), "La barra falla y golpea hormigón: vibra en las manos")
def _(rng, i):
    n = n_(1.5); y = bar_ring(rng, n, 262 + 23 * i, .32, .5)
    y += 1.0 * thump(rng, n, 190, 80, .03) + .8 * burst(rng, n, 500, 3800, .012)
    y += .8 * grains(rng, n, .02 + rng.beta(1.1, 3, 60) * .7, (900, 5000), (.0008, .004), (.02, .2), 3)
    return room(fft_eq(y, [(20, 0), (2000, 0), (3200, -4), (6000, -4), (12000, -9)]), rng, .02, .2)

# ================================================================ voz humana
MALE = {"a": [680, 1120, 2450, 3400], "o": [440, 820, 2350, 3300], "e": [470, 1700, 2450, 3400], "u": [330, 720, 2250, 3200],
        "x": [500, 1350, 2400, 3400], "h": [590, 1250, 2500, 3500], "i": [300, 2150, 2850, 3500]}
def glott(rng, f, jit=.02, open_=.55):
    """Fuente glótica (derivada tipo Rosenberg) con jitter y shimmer."""
    n = len(f); y = np.zeros(n); i = 0.0
    while i < n - 2:
        T = SR / max(f[int(i)], 5) * (1 + jit * rng.standard_normal())
        m = int(max(12, min(T, SR / 45) * open_)); k = np.arange(m) / m
        p = np.sin(np.pi * k ** 1.7) ** 2; a = 1 + jit * 4 * rng.standard_normal()
        j = int(i); e = min(m, n - j); y[j:j + e] += a * p[:e]; i += max(T, 12)
    return norm(np.diff(y, prepend=0))

def vocal(rng, dur, f, seq, amp, breath=.5, fry=0.0, scale=1.0, tilt=-.3, jit=.03):
    """Voz por fuente-filtro. f: puntos (t,Hz); seq: (t, vocal); amp: puntos."""
    n = n_(dur); f0 = env(n, f); src = glott(rng, f0, jit)
    if fry: src *= 1 + fry * (slow(rng, n, 24, -1, 1))
    a = env(n, amp); src = src / np.std(src)
    ns = noise(rng, n, -.1, 80, 14000); m = smooth(np.abs(src), 3)
    ns = ns * (.4 + .6 * m / (m.mean() + 1e-9))          # el aire late con la glotis
    x = (src * (1 - breath) + ns * breath * .55) * a
    H = formants([(t, np.array(MALE[v]) * scale) for t, v in seq], tilt=tilt)
    return norm(tvfilter(x, H))

def breathnoise(rng, dur, seq, amp, scale=1.0, slope=-.5, rough=.25, bws=(160, 220, 300, 420), gains=(1, .7, .45, .25), hf=.10):
    """Aire sin voz por el tracto vocal."""
    n = n_(dur); a = env(n, amp) ** 1.4 * (1 - rough + rough * slow(rng, n, 45, 0, 1.6))
    x = noise(rng, n, slope, 90, 15000)
    H = formants([(t, np.array(MALE[v]) * scale) for t, v in seq], gains, bws)
    return norm(hp(norm(tvfilter(x, H)) * a, 130) + hf * norm(bp(x, 4500, 10000)) * a ** 1.5)

@sfx(var("golpe_joe", 3), "Joe recibe un golpe: impacto en el cuerpo y aire que se escapa", prov="Voz sintética; sustituir por actor")
def _(rng, i):
    y = np.zeros(n_(1.0))
    place(y, thump(rng, n_(.4), 130, 48, .06), .004, 1); place(y, burst(rng, n_(.2), 200, 1300, .022), .004, .55)
    f = 128 - 9 * i; d = rng.uniform(.3, .42)
    g = vocal(rng, d, [(0, f * 1.25), (.05, f * 1.35), (d, f * .72)], [(0, "x"), (.1, ["a", "o", "e"][i]), (d, "u")],
              [(0, 0), (.025, 1), (.12, .7), (d, 0)], .55, .5, .97, jit=.06)
    place(y, g, .035, .62)
    b = breathnoise(rng, .5, [(0, "a"), (.5, "h")], [(0, 0), (.06, 1), (.5, 0)]); place(y, b, .035 + d * .6, .2)
    return sat(room(y, rng), 1.3)

# ================================================================= infectados
def clicks(rng, dur, r0, r1, seq=("x", "a"), scale=1.0, dry=1.0, amp=None):
    """Chasquidos de laringe seca: impulsos irregulares por el tracto."""
    n = n_(dur); r = r0 * (r1 / r0) ** np.linspace(0, 1, n) * slow(rng, n, 4, .5, 1.6)
    s = stickslip(rng, n, r, .45, .00035)
    s = s * (1 if amp is None else env(n, amp))
    H = formants([(0, np.array(MALE[seq[0]]) * scale), (dur, np.array(MALE[seq[1]]) * scale)], (.8, 1, .55, .3), (110, 130, 200, 300), .25)
    return norm(lp(tvfilter(s, H, 128, 512), 6500))

INF = "Sintético (fuente-filtro); apto para juego, mejorable con actor de criatura"
@sfx(var("inf_idle", 5), "Infectado en reposo: garganta seca, chasquido, una exhalación triste", -6, INF)
def _(rng, i):
    d = [2.6, 2.2, 3.0, 1.9, 2.8][i]; y = np.zeros(n_(d + .3)); sc = [.94, 1.02, .9, 1.08, .97][i]
    if i in (0, 2, 4):
        place(y, breathnoise(rng, d * .62, [(0, "x"), (d * .3, "o"), (d * .6, "u")], [(0, 0), (.25, 1), (d * .3, .55), (d * .62, 0)], sc, -.9, .35), d * .33, .7)
        v = vocal(rng, d * .5, [(0, 88), (d * .2, 76), (d * .5, 52)], [(0, "x"), (d * .25, "o"), (d * .5, "u")], [(0, 0), (.3, 1), (d * .5, 0)], .52, .8, sc, -.5, .1)
        place(y, v, d * .36, .42)
    else:
        place(y, breathnoise(rng, d * .45, [(0, "h"), (d * .45, "x")], [(0, 0), (d * .3, 1), (d * .45, 0)], sc, -.2, .3), .05, .42)
        place(y, breathnoise(rng, d * .5, [(0, "a"), (d * .5, "u")], [(0, 0), (.1, .9), (d * .5, 0)], sc, -1, .4), d * .5, .6)
    place(y, clicks(rng, d * .4, 26, 9, ("x", "o"), sc, amp=[(0, .3), (.1, 1), (d * .4, .4)]), .02 if i != 1 else d * .3, .5)
    if i in (2, 3): place(y, clicks(rng, .5, 8, 15, ("o", "x"), sc), d * .75, .3)
    return room(y, rng, .015, .15)

@sfx(var("inf_alerta", 3), "El infectado siente la ausencia: aspira de golpe, la cabeza se ladea", -4, INF)
def _(rng, i):
    d = 1.6 + .2 * i; y = np.zeros(n_(d + .2)); sc = 1.02 - .06 * i
    place(y, breathnoise(rng, .75, [(0, "u"), (.5, "h"), (.75, "e")], [(0, 0), (.35, .4), (.62, 1), (.68, 0), (.75, 0)], sc, .1, .4, hf=.16), 0, .75)
    place(y, vocal(rng, .55, [(0, 120), (.4, 210 - 25 * i), (.55, 190)], [(0, "u"), (.5, "e")], [(0, 0), (.4, 1), (.5, 0), (.55, 0)], .7, .8, sc, -.2, .1), .1, .35)
    place(y, clicks(rng, .55, 38, 11, ("e", "x"), sc), .8, .8)
    place(y, breathnoise(rng, .6, [(0, "x"), (.6, "u")], [(0, 0), (.1, 1), (.6, 0)], sc, -1, .4), .95 + .1 * i, .35)
    return room(y, rng, .015, .15)

@sfx(var("inf_ataque", 3), "Ataque: aire y voz rota, desesperación más que furia", -3, INF)
def _(rng, i):
    d = 1.05 + .12 * i; sc = .96 + .05 * i; p = [135, 112, 158][i]
    v = vocal(rng, d, [(0, p), (.18, p * 1.75), (.5, p * 1.45), (d, p * .6)], [(0, "x"), (.15, "a"), (.6, ["e", "o", "a"][i]), (d, "x")],
              [(0, 0), (.09, 1), (.5, .8), (d, 0)], .55, 1.4, sc, 0, .13)
    y = np.zeros(n_(d + .25)); place(y, sat(v, 3), 0, .75)
    place(y, breathnoise(rng, d, [(0, "h"), (.3, "a"), (d, "x")], [(0, 0), (.05, 1), (.45, .7), (d, 0)], sc, 0, .5, hf=.12), 0, .5)
    place(y, clicks(rng, .4, 45, 18, ("a", "x"), sc), d * .65, .35)
    return room(fft_eq(y, [(20, 0), (1800, 0), (3000, -4), (5000, -3), (12000, -6)]), rng, .012, .15)

@sfx(var("inf_muerte", 2), "El infectado se apaga: una exhalación que casi es alivio", -4, INF)
def _(rng, i):
    d = 3.0 + .4 * i; y = np.zeros(n_(d + .3)); sc = [.95, 1.03][i]
    place(y, vocal(rng, 1.9, [(0, 125), (.3, 105), (1.9, 46)], [(0, "a"), (.7, "o"), (1.9, "u")], [(0, 0), (.08, 1), (.7, .5), (1.9, 0)], .5, 1, sc, -.4, .1), .05, .6)
    place(y, breathnoise(rng, 2.4, [(0, "a"), (1, "o"), (2.4, "u")], [(0, 0), (.15, 1), (1, .5), (2.4, 0)], sc, -1, .3), .25, .6)
    place(y, clicks(rng, 1.6, 20, 3.5, ("x", "u"), sc, amp=[(0, 1), (1.6, .3)]), 1.2, .32)
    return room(y, rng, .015, .15)

@sfx(var("inf_arrastre", 3), "Pierna arrastrada sobre asfalto y ceniza", -7)
def _(rng, i):
    d = rng.uniform(.8, 1.05); n = n_(d + .2); t = t_(n)
    e = env(n, [(0, 0), (.12, .8), (d * .5, .55), (d * .75, 1), (d, 0)]) * slow(rng, n, 22, .35, 1)
    y = bp(noise(rng, n, -.7), 240, 2600) * e * .3
    ts = rng.choice(n, 230, p=e / e.sum()) / SR
    y += grains(rng, n, ts, (500, 4200), (.001, .005), (.05, .4), 2.5)
    place(y, thump(rng, n_(.3), 95, 52, .05), .01, .8); place(y, burst(rng, n_(.2), 200, 1200, .03), d * .86, .5)
    return y

# ==================================================================== puertas
WOODDOOR = np.array([74, 121, 168, 233, 318, 447, 610, 890])
def latch(rng, f=1900, g=1.0):
    n = n_(.16)
    return g * (.7 * modal(n, f * np.array([1, 1.47, 2.13, 2.9]) * rng.uniform(.97, 1.03, 4), [.012, .009, .006, .004], [1, .8, .5, .3], rng)
                + .6 * burst(rng, n, 700, 4000, .004) + .35 * thump(rng, n, 260, 150, .012))

@sfx("puerta_abrir", "Puerta vieja que se abre: pomo, bisagra, tabla", -5)
def _(rng, i):
    y = np.zeros(n_(2.3)); place(y, latch(rng, 1700), .01, .7); place(y, latch(rng, 1350), .13, .9)
    place(y, thump(rng, n_(.3), 120, 70, .05), .14, .5)
    place(y, creak(rng, .75, 38, 95, np.array([360, 640, 1080, 1720]), 26), .28, .36)
    place(y, creak(rng, .85, 82, 34, np.array([340, 610, 1010, 1600]), 26), 1.08, .28)
    return room(y, rng, .02, .22, 7)

@sfx("puerta_cerrar", "Puerta que se cierra despacio y encaja", -3)
def _(rng, i):
    y = np.zeros(n_(1.7)); place(y, creak(rng, .6, 60, 90, np.array([350, 620, 1040, 1650]), 26), .01, .22)
    n = n_(.6); place(y, modal(n, WOODDOOR, np.linspace(.12, .025, 8), 1 / np.arange(1, 9) ** .6, rng, .002) * .6 + thump(rng, n, 110, 52, .09), .62, 1)
    place(y, burst(rng, n_(.2), 250, 1800, .015), .62, .5); place(y, latch(rng, 1500), .655, .5)
    return room(y, rng, .024, .25, 8)

@sfx(var("puerta_golpe", 4), "Tom golpea desde dentro la puerta del sótano")
def _(rng, i):
    y = np.zeros(n_(1.5)); k = [1, 2, 1, 3][i]; at = .004
    for j in range(k):
        n = n_(.8); g = rng.uniform(.75, 1) * (1 if j == k - 1 else .7)
        h = modal(n, WOODDOOR * rng.uniform(.97, 1.03, 8), np.linspace(.16, .03, 8), 1 / np.arange(1, 9) ** .55, rng, .002) * .55
        h += 1.1 * thump(rng, n, 105, 44, .11, .02) + .35 * burst(rng, n, 140, 900, .03)
        place(y, h, at, g)
        for q in range(4): place(y, latch(rng, rng.uniform(1100, 1500)), at + .012 + q * rng.uniform(.018, .03), .16 * g / (q + 1))
        at += rng.uniform(.2, .3)
    d = signal.fftconvolve(y, np.mean(make_ir(rng, 1.1, .7, .3, .006, .9, 6, .02), 1))
    y = np.pad(y, (0, len(d) - len(y))) + .22 * d / np.max(np.abs(d))
    return sat(lp(presence(y, -3, 9, 150), 3800, 1), 1.4)

@sfx("cerrojo", "La llave gira: el gesto que Joe no olvida", -4)
def _(rng, i):
    y = np.zeros(n_(1.1)); n = n_(.26)
    e = env(n, [(0, 0), (.05, .7), (.2, 1), (.26, 0)])
    s = resonate(stickslip(rng, n, np.linspace(150, 260, n), .25, .0003), [820, 1480, 2350, 3600], [14, 16, 16, 18], [1, .9, .6, .3])
    place(y, latch(rng, 2300), .005, .35); place(y, norm(s) * e, .1, .22)
    c = latch(rng, 1250, 1) ; place(y, c, .36, 1); place(y, modal(n_(.5), [310, 742, 1180, 1960], [.09, .07, .05, .03], [.6, 1, .6, .3], rng), .36, .4)
    place(y, thump(rng, n_(.3), 150, 78, .05), .36, .8); place(y, latch(rng, 1700), .43, .25)
    return room(y, rng, .02, .25, 7)

@sfx(var("martillo", 3), "Martillo sobre clavo y tablón")
def _(rng, i):
    n = n_(.55); f = 1480 * (1 + .09 * i)        # el clavo sube de tono al hundirse
    y = .32 * modal(n, f * np.array([1, 1.72, 2.66, 3.9]), [.05, .035, .02, .012], [1, .7, .4, .2], rng)
    y += .9 * modal(n, np.array([148, 236, 371, 560, 820]), [.05, .04, .03, .02, .014], [1, .8, .5, .4, .3], rng, .001)
    y += .9 * thump(rng, n, 170, 82, .035) + .55 * burst(rng, n, 700, 3600, .005)
    return room(sat(presence(y, -4, 5, 200), 1.3), rng, .02, .24, 7)

@sfx("tablon", "Tablón apoyado contra la puerta", -4)
def _(rng, i):
    y = np.zeros(n_(1.4)); n0 = n_(.45)
    y[:n0] += bp(noise(rng, n0, -.6), 300, 2400) * env(n0, [(0, 0), (.1, .7), (.35, 1), (.45, 0)]) * slow(rng, n0, 40, .2, 1) * .09
    for at, g, k in ((.4, .7, 1.1), (.56, 1, 1), (.66, .3, 1.13)):
        n = n_(.5); f = np.array([196, 342, 528, 790, 1180]) * k
        place(y, modal(n, f, [.07, .05, .035, .022, .014], [1, .8, .6, .4, .3], rng, .0012) * .7 + .7 * thump(rng, n, 130, 70, .04) + .35 * burst(rng, n, 600, 3000, .006), at, g)
    return room(y, rng, .02, .24, 7)

# ================================================================= aparatos
def switch(rng, f=2400, body=420, g2=.55, gap=.035):
    y = np.zeros(n_(.25))
    for at, g in ((.003, 1), (.003 + gap, g2)):
        n = n_(.12)
        place(y, .5 * modal(n, f * np.array([1, 1.63, 2.4]), [.004, .003, .002], [1, .6, .4], rng) + .6 * burst(rng, n, 900, 5000, .0022, .0002)
              + .4 * modal(n, [body, body * 2.3], [.012, .008], [1, .6], rng), at, g)
    return y

@sfx("radio_click", "Interruptor de la radio", -8)
def _(rng, i): return room(switch(rng, 2100, 380, .7, .028), rng, .008, .2)
@sfx("linterna_click", "Interruptor de la linterna", -9)
def _(rng, i): return room(switch(rng, 2900, 640, .5, .045), rng, .006, .15)

@sfx("radio_muere", "Las pilas se agotan: la canción favorita de Ray se hunde hasta callar", -5)
def _(rng, i):
    # La «emisora favorita»: el motivo de caja de música, robado por la cinta.
    n = n_(5.5); y = np.zeros(n); t = 0.0
    for m, d in ((81, .3), (84, .15), (89, .45), (88, .4), (84, .2), (79, .8), (81, .3), (84, .15), (89, .45), (88, .4), (84, .2), (79, .8)):
        place(y, modal(n_(1), midi(m) * np.array([1, 2, 3.01]), [.5, .25, .1], [1, .3, .1]), t, .3)
        place(y, modal(n_(1), midi(m - 24) * np.array([1, 2, 3, 4]), [.4, .3, .2, .1], [.6, .4, .2, .1]), t, .25); t += d
    y += .05 * bp(noise(rng, n), 300, 5000)
    r = env(n_(3.6), [(0, 1), (.9, .98), (1.8, .72), (2.7, .33), (3.3, .1), (3.6, .04)])
    y = varispeed(y, r); y = y * env(len(y), [(0, 1), (1.2, .95), (2.6, .5), (3.5, 0), (4, 0)])
    y = bp(y, 380, 3300, 3); y = sat(norm(y) * (1 + .3 * slow(rng, len(y), 14, -1, 1)), 2.5)
    cr = grains(rng, len(y), rng.random(60) ** .6 * 3.3, (800, 4000), (.0005, .003), (.03, .3), 3)
    y = y * .7 + .35 * cr; place(y, thump(rng, n_(.2), 120, 70, .02), 3.42, .3)
    return y

@sfx("tv_apagar", "Televisor de tubo que se apaga: chasquido, colapso, estática en el cristal", -6)
def _(rng, i):
    n = n_(1.6); t = t_(n); y = np.zeros(n)
    place(y, switch(rng, 1900, 300, .3), 0, .8); place(y, thump(rng, n_(.4), 110, 50, .06), .012, .8)
    f = 60 + 5200 * np.exp(-t / .07)
    y += .13 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .1)
    y += .2 * bp(noise(rng, n), 900, 7000) * np.exp(-t / .05)
    y += .5 * grains(rng, n, .08 + rng.beta(1, 3, 70) * 1.2, (2500, 9000), (.0003, .0012), (.02, .22), 4)
    return y

# =================================================================== botella
GLASS = np.array([1, 2.32, 4.25, 6.63, 9.38])
@sfx("botella_beber", "Joe bebe: dos tragos, el cristal suena vacío", -7)
def _(rng, i):
    y = np.zeros(n_(2.4)); at = .12
    for g in range(2):
        for k in range(4):
            m = n_(.13); tt = t_(m); f = (195 + 22 * k + 18 * g) * (1 + .35 * tt / .13)
            b = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / .032) * (1 - np.exp(-tt / .004))
            place(y, b + .3 * burst(rng, m, 400, 1600, .015, .004), at, .8 - .1 * k); at += rng.uniform(.095, .125)
        place(y, burst(rng, n_(.12), 260, 1100, .02, .008) + .8 * thump(rng, n_(.12), 190, 95, .022), at + .04, .55); at += .42
    place(y, breathnoise(rng, .6, [(0, "h"), (.6, "u")], [(0, 0), (.08, 1), (.6, 0)]), at - .1, .2)
    return y

@sfx("botella_dejar", "La botella vuelve a la mesa", -5)
def _(rng, i):
    y = np.zeros(n_(.9))
    for at, g in ((.004, 1), (.075, .35), (.12, .15)):
        n = n_(.6); place(y, .35 * modal(n, 1130 * GLASS[:4], [.09, .06, .04, .02], [1, .6, .3, .15], rng) + .8 * thump(rng, n, 160, 95, .03)
                          + .5 * modal(n, [210, 345, 520], [.04, .03, .02], [1, .7, .4], rng) + .2 * burst(rng, n, 800, 3500, .004), at, g)
    return room(y, rng, .012, .18)

def shatter(rng, dur, k, f_lo, f_hi, spread, big=.05):
    n = n_(dur); y = np.zeros(n)
    y += .9 * burst(rng, n, 1200, 8000, .02) + .5 * thump(rng, n, 210, 90, .03) + .35 * burst(rng, n, 400, 2000, .04)
    for _ in range(k):
        f = np.exp(rng.uniform(np.log(f_lo), np.log(f_hi))); at = .003 + rng.beta(.9, 4) * spread
        d = rng.uniform(.01, big) * (2500 / f) ** .4
        place(y, modal(n_(.35), f * np.array([1, 1.63, 2.44, 3.3]) * rng.uniform(.96, 1.04, 4), d * np.array([1, .7, .5, .35]), [1, .6, .4, .25], rng, .0002), at, rng.uniform(.05, .28) * np.exp(-at * 1.6))
    y += grains(rng, n, .01 + rng.beta(1.1, 3.5, 160) * spread, (2500, 9500), (.0005, .003), (.02, .2), 5)
    return fft_eq(y, [(20, 0), (2200, 0), (3400, -4), (5500, -3), (10000, -2), (15000, -7), (20000, -14)])

@sfx("botella_rompe", "La botella se rompe contra el suelo")
def _(rng, i): return room(sat(shatter(rng, 1.8, 60, 1500, 6500, 1.3), 1.4), rng, .02, .2)
@sfx("cristal_rompe", "Escaparate que revienta y cae")
def _(rng, i):
    y = shatter(rng, 3.0, 120, 900, 6000, 2.2, .08); place(y, shatter(rng, 2.0, 60, 1400, 7000, 1.4), .32, .6)
    return room(sat(y, 1.4), rng, .025, .22)

# =================================================================== objetos
@sfx("foto_papel", "La foto doblada se abre", -9)
def _(rng, i):
    n = n_(1.1); y = np.zeros(n)
    for c, w, g in ((.12, .05, .7), (.4, .1, 1), (.72, .05, .8)):
        ts = np.clip(rng.normal(c, w, 60), .002, 1.05)
        y += g * grains(rng, n, ts, (900, 6500), (.0006, .004), (.04, .5), 2.5)
        y += g * .035 * bp(noise(rng, n), 700, 5500) * np.exp(-((t_(n) - c) / w) ** 2)
    for c in (.13, .43, .74): place(y, burst(rng, n_(.05), 700, 3800, .004), c, .6)
    return y

@sfx("cremallera", "Cremallera de la mochila de Ray", -7)
def _(rng, i):
    n = n_(.95); r = env(n, [(0, 55), (.12, 150), (.55, 240), (.8, 320), (.95, 200)])
    s = stickslip(rng, n, r, .05, .0002)
    y = resonate(s, [1500, 2450, 3700, 5400], [5, 6, 7, 7], [1, 1, .7, .4]) * env(n, [(0, 0), (.03, .6), (.5, 1), (.86, .9), (.88, 0), (.95, 0)])
    y = norm(y) * .7; place(y, latch(rng, 2600), .87, .5); y += .04 * bp(noise(rng, n), 400, 2500) * env(n, [(0, 0), (.1, 1), (.85, 1), (.9, 0), (.95, 0)])
    return y

@sfx("tren_juguete", "El tren roto de Ray: ruedas de madera, una cojea", -7)
def _(rng, i):
    n = n_(2.8); y = np.zeros(n); sp = env(n, [(0, .3), (.4, 1), (1.9, .9), (2.6, .15), (2.8, 0)])
    y += .1 * bp(noise(rng, n, -.8), 220, 1800) * sp * slow(rng, n, 26, .3, 1)
    ph = np.cumsum(sp * 4.6 / SR); 
    for k in range(int(ph[-1]) + 1):
        for off, g, f in ((0, 1, 690), (.18, .45, 930), (.5, .5, 760)):     # rueda coja: 1 golpe fuerte por vuelta
            j = np.searchsorted(ph, k + off)
            if j < n - 100: place(y, .5 * modal(n_(.1), f * np.array([1, 1.9, 2.8]) * rng.uniform(.97, 1.03), [.012, .008, .005], [1, .6, .3], rng) + .3 * burst(rng, n_(.1), 900, 3500, .003), j / SR, g * (.4 + .6 * sp[j]))
    sq = creak(rng, .35, 300, 420, np.array([1350, 2100]), 30); place(y, sq, .9, .05); place(y, sq, 1.75, .04)
    return y

BELL = np.array([1, 2.0, 2.97, 4.16, 5.43])
def softbell(m, dur, g=1.0, dec=1.1):
    n = n_(dur); f = midi(m)
    return g * (modal(n, f * BELL, dec * np.array([1, .6, .35, .2, .12]), [1, .32, .16, .07, .03], None, .006) + .6 * modal(n, f * 1.0018 * BELL[:3], dec * np.array([.9, .5, .3]), [1, .3, .1], None, .006))

@sfx("recuerdo_dejar", "Un objeto querido se posa en la ceniza; resuena la nota suspendida del motivo (Sol)", -6)
def _(rng, i):
    y = np.zeros(n_(4.2)); tt = .004 + rng.beta(1.6, 3, 90) * .2
    y += .22 * grains(rng, len(y), tt, (400, 2200), (.0015, .006), (.05, .4), 2.2)
    place(y, thump(rng, n_(.3), 95, 58, .05), .01, .45)
    place(y, softbell(79, 4, 1, 1.25), .05, .34); place(y, softbell(72, 4, 1, 1.4), .11, .17); place(y, softbell(84, 3, 1, .7), .3, .07)
    return fade(y, 0, .8)

@sfx("recuerdo_atraer", "El recuerdo llama: la misma resonancia al revés, aspirada hacia el objeto", -8)
def _(rng, i):
    b = np.zeros(n_(3.4)); place(b, softbell(79, 3.4, 1, 1.1), 0, 1); place(b, softbell(80, 3.4, 1, .9), .02, .28); place(b, softbell(67, 3.4, 1, 1.3), 0, .5)
    y = b[::-1] * env(len(b), [(0, 0), (2.9, .9), (3.32, 1), (3.4, 0)])
    y += .1 * bp(noise(rng, len(y), -.5), 400, 2600) * env(len(y), [(0, 0), (2.4, .2), (3.3, 1), (3.4, 0)]) ** 2
    return y

@sfx("objeto_coger", "Joe recoge un objeto", -8)
def _(rng, i):
    y = cloth(rng, .5, 350, 3600, [(.1, .04, .8), (.3, .06, .5)], 40) * .6
    place(y, .4 * modal(n_(.15), [520, 880, 1420], [.018, .012, .008], [1, .7, .4], rng) + .5 * thump(rng, n_(.15), 180, 100, .02), .09, .7)
    return y

def heart(rng, g2=.62):
    y = np.zeros(n_(.7))
    for at, g, f, d in ((.01, 1, 66, .055), (.27, g2, 82, .04)):
        n = n_(.4); place(y, thump(rng, n, f * 1.35, f * .72, d, .03) + .1 * burst(rng, n, 90, 340, .03, .006) + .35 * sat(thump(rng, n, f * 2.4, f * 1.5, d * .6, .02), 2), at, g)
    return y
@sfx("corazon_1", "Un latido (lub-dub)", -4)
def _(rng, i): return heart(rng)

# ======================================================================== UI
def felt(m, dur=1.2, g=1.0, bright=1.0, rng=None):
    """Nota corta de «piano con fieltro» sintética para interfaz."""
    n = n_(dur); f = midi(m); k = np.arange(1, 8); fr = f * k * np.sqrt(1 + .0004 * k ** 2)
    y = modal(n, fr, .55 / k ** .8, np.exp(-(k - 1) * .95 / bright), None, .004)
    if rng is not None: y += .14 * burst(rng, n, 120, 700, .012, .003)
    return y * g

@sfx("ui_mover", "Interfaz: mover foco. Un roce de fieltro", -16)
def _(rng, i): return .5 * burst(rng, n_(.12), 300, 1500, .01, .002) + .7 * thump(rng, n_(.12), 260, 170, .016)
@sfx("ui_aceptar", "Interfaz: aceptar. Dos notas de fieltro (La-Do, cabeza del motivo)", -11)
def _(rng, i):
    y = np.zeros(n_(1.3)); place(y, felt(57, 1.2, .9, .8, rng), 0); place(y, felt(60, 1.1, .7, .8, rng), .09); return y
@sfx("ui_volver", "Interfaz: volver. Do-Sol descendente, apagado", -13)
def _(rng, i):
    y = np.zeros(n_(1.0)); place(y, felt(60, .8, .7, .6, rng), 0); place(y, felt(55, .9, .7, .6, rng), .1); return y
@sfx("ui_nueva", "Interfaz: nueva partida. El motivo sin su última nota, bajo un golpe de metal grave", -7)
def _(rng, i):
    y = np.zeros(n_(5.0)); n = n_(4.6)
    y[:n] += .35 * modal(n, 55 * np.array([1, 2.02, 2.76, 4.1, 5.43]), [2.2, 1.6, 1.1, .7, .4], [1, .5, .5, .25, .12], rng, .012)
    at = .15
    for m, d in ((57, .34), (60, .2), (65, .56), (64, .5), (60, .3), (55, 1.6)): place(y, felt(m, 1.9, .55, .8, rng), at); at += d
    return fade(y, 0, .9)
@sfx("ui_guardar", "Interfaz: guardado. Dos púas de caja de música", -13)
def _(rng, i):
    y = np.zeros(n_(1.6))
    for m, at, g in ((84, 0, .8), (79, .16, .7)): place(y, modal(n_(1.4), midi(m) * 1.006 * TINE, [.45, .05, .01], [1, .16, .05], None, .0008), at, g)
    return y
@sfx("ui_eleccion", "Interfaz: elección moral. Metal grave frotado y una respiración contenida", -7)
def _(rng, i):
    n = n_(3.2); t = t_(n); e = env(n, [(0, 0), (.5, .8), (1.0, 1), (3.2, 0)]) ** 1.3
    y = sum(a * np.sin(2 * np.pi * f * t + rng.random() * 6) * slow(rng, n, 3, .5, 1) for f, a in ((73.4, 1), (73.9, .8), (110.2, .5), (155.6, .22), (311.8, .08))) * e
    y = norm(y)
    b = breathnoise(rng, 1.3, [(0, "u"), (1.3, "h")], [(0, 0), (1.0, 1), (1.12, 0), (1.3, 0)]); place(y, b, .05, .13)
    return y

if __name__ == "__main__":
    flt = sys.argv[1] if len(sys.argv) > 1 else ""
    for nm, fn, i, desc, peak, prov, kw in REG:
        if flt in nm: save_wav("sfx/" + nm, fn(rng_for(nm), i), desc, peak, prov, **kw)
