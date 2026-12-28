"""Ambientes en bucle (estéreo OGG, ~-28 LUFS). Todo se construye en un anillo."""
import sys
from dsp import *
from gen_sfx import (thump, burst, creak, modal, latch, breathnoise, heart, clicks, vocal, cloth, WOODDOOR, MALE)
from gen_voice import whisper, WH, spoken

REG = {}
def amb(name, dur, desc, lu=-28, prov="", **kw):
    def d(fn): REG[name] = (fn, dur, desc, lu, prov, kw); return fn
    return d

def st_noise(rng, n, slope, lo, hi, width=.8):
    a, b, c = (noise(rng, n, slope, lo, hi) for _ in range(3))
    return np.stack([a * width + c * (1 - width), b * width + c * (1 - width)], 1)

def cfilt(x, H):
    """Filtro variable circular (se tesela y se recorta el centro)."""
    n = len(x); y = np.concatenate([x[-8192:], x, x[:8192]])
    h = lambda t, f: H((t - 8192 / SR) % (n / SR), f)
    return tvfilter(y, h)[8192:8192 + n]

def wind(rng, n, f_lo, f_hi, q=.35, rate=.12, slope=-.7):
    """Viento: ruido con resonancia errante, ráfagas; un canal por lado."""
    out = []
    gust = slow(rng, n, rate, .25, 1, 1.4)
    fc0 = f_lo * (f_hi / f_lo) ** (gust * .75 + .25 * slow(rng, n, rate * 3))
    for c in (0, 1):
        fc = smooth(np.roll(fc0, n_(.35 * c)), 200, "wrap"); x = noise(rng, n, slope, 40, 9000)
        g = np.arange(n)
        H = lambda t, f: 1 / (1 + ((f[None] / fc[np.minimum((t * SR).astype(int), n - 1)][:, None] - fc[np.minimum((t * SR).astype(int), n - 1)][:, None] / np.maximum(f[None], 20)) / q) ** 2)
        out.append(cfilt(x, H) * np.roll(gust, n_(.35 * c)) * slow(rng, n, 1.5, .8, 1))
    y = np.stack(out, 1); return y / np.std(y)

def ev(o, x, at, g, p=0.0, wet=None, ir=None):
    """Evento posicionado y, opcionalmente, enviado a una reverberación circular."""
    place(o, pan(x, p), at, g, True)
    if wet is not None: place(ir, pan(x, p), at, g * wet, True)

def groan(rng, dur, f, bright=1.0):
    """Gemido de estructura metálica: modos graves frotados."""
    n = n_(dur); r = f * (1 + .06 * np.sin(np.linspace(0, 3, n)) + .04 * slow(rng, n, 2, -1, 1))
    x = stickslip(rng, n, r, .03, .0012); fr = f * np.array([1, 2.3, 3.7, 5.9, 8.4])
    y = resonate(x, fr, [18, 24, 30, 30, 30], np.array([1, .8, .6, .35, .2]) * bright)
    return norm(y * np.sin(np.linspace(0, np.pi, n)) ** 1.3 * slow(rng, n, 3, .4, 1))

def drip(rng, f=None):
    """Gota: burbuja de tono ascendente + salpicadura."""
    n = n_(.25); t = t_(n); f = f or rng.uniform(700, 1500)
    b = np.sin(2 * np.pi * np.cumsum(f * (1 + 1.4 * t)) / SR) * np.exp(-t / .022) * (1 - np.exp(-t / .001))
    return tailfade(b + .15 * burst(rng, n, 1500, 5000, .004))

def times(rng, dur, k, gap=.6):
    """k instantes repartidos con irregularidad humana en el anillo."""
    return (np.arange(k) + rng.uniform(.5 - gap / 2, .5 + gap / 2, k)) * dur / k

@amb("amb_calle", 45, "Ciudad muerta: viento con ceniza, chapa suelta, un gemido de estructura muy lejos")
def _(rng, n, D):
    o = .16 * st_noise(rng, n, -2, 38, 260, .55) * slow(rng, n, .15, .5, 1)[:, None]
    o += .12 * wind(rng, n, 260, 620) + .035 * wind(rng, n, 700, 1500, .12, .1)
    o += .010 * st_noise(rng, n, 0, 3000, 12000, 1) * slow(rng, n, .4, .4, 1)[:, None]
    g = grains(rng, n, rng.random(900) * D, (2500, 8000), (.0005, .002), (.002, .03), 3); o += .5 * pan(g, slow(rng, n, .3, -.7, .7))
    s = np.zeros((n, 2)); far = make_ir(rng, 4.2, 2.8, .8, .06, 4.2, 6, .12)
    for t, f, p, k in ((6, 61, -.5, .55), (21, 78, .6, .4), (35.5, 52, .1, .5)): ev(s, lp(groan(rng, rng.uniform(3, 4.5), f), 900), t, k, p)
    for t0, c in ((11, 3), (28.4, 2), (40, 3)):            # chapa suelta golpeada por el viento
        for j in range(c): ev(s, modal(n_(.6), 212 * np.array([1, 1.71, 2.63, 4.2, 5.9]), [.2, .16, .1, .06, .04], [1, .8, .6, .3, .2], rng, .002), t0 + j * rng.uniform(.45, .8), .10 * rng.uniform(.5, 1), .45)
    return .6 * o + .6 * convolve(s, far, True) + .10 * s

@amb("amb_casa", 40, "La casa: aire quieto, madera que se asienta, viento al otro lado de la pared", -31)
def _(rng, n, D):
    o = .10 * st_noise(rng, n, -2.2, 40, 400, .5) + .05 * fft_eq(wind(rng, n, 150, 380), [(20, 0), (420, 0), (900, -18), (4000, -50)]) + .006 * st_noise(rng, n, -.5, 400, 7000, 1)
    s = np.zeros((n, 2)); ir = make_ir(rng, .55, .42, .25, .006, .5, 8, .015)
    for t in times(rng, D, 6): ev(s, modal(n_(.2), rng.uniform(180, 420) * np.array([1, 1.7, 2.9]), [.03, .02, .01], [1, .6, .3], rng, .001), t, rng.uniform(.04, .11), rng.uniform(-.8, .8))
    for t, r in ((9.5, 55), (26.2, 42)): ev(s, creak(rng, rng.uniform(.8, 1.3), r, r * 1.5, np.array([290, 520, 870, 1350])), t, .045, rng.uniform(-.7, .7))
    for t in times(rng, D, 7, .3): ev(s, drip(rng, rng.uniform(900, 1050)), t, .02, .55)
    return .36 * o + s + .5 * convolve(s, ir, True)

@amb("amb_sotano", 40, "El sótano: presión grave, tuberías que gotean, algo respira detrás de la puerta", -29)
def _(rng, n, D):
    o = .22 * st_noise(rng, n, -2.4, 32, 170, .4) + .012 * st_noise(rng, n, -.8, 200, 4000, 1); t = t_(n)
    for f, a in ((49, .05), (98.05, .03), (147.1, .012)):
        f = round(f * D) / D; o += (a * np.sin(2 * np.pi * f * t) * slow(rng, n, .3, .5, 1))[:, None]
    s = np.zeros((n, 2)); ir = make_ir(rng, 2.6, 1.9, .7, .015, 2.6, 10, .03)
    for t0 in times(rng, D, 13, .5): ev(s, drip(rng, rng.choice([720, 1080, 1290])), t0, rng.uniform(.05, .12), rng.uniform(-.8, .8))
    for t0 in (7.5, 19.8, 31):
        b = breathnoise(rng, 3.0, [(0, "x"), (1.1, "h"), (1.5, "o"), (3, "u")], [(0, 0), (.9, .6), (1.25, 0), (1.6, 1), (3, 0)], .9, -1.2, .4, hf=0)
        ev(s, lp(b, 1100), t0, .10, -.25)
    for t0 in (14.2, 27): ev(s, lp(cloth(rng, 1.2, 250, 2600, [(.3, .15, 1), (.8, .2, .6)], 90), 1500), t0, .10, -.3)
    ev(s, groan(rng, 3.4, 88, .6), 35, .06, .4)
    return .36 * o + .7 * s + .6 * convolve(s, ir, True)

@amb("amb_tienda", 36, "Tienda saqueada: el viento entra por el escaparate roto, un rótulo chirría, plástico", -29)
def _(rng, n, D):
    o = .10 * st_noise(rng, n, -2, 45, 300, .5) + .09 * wind(rng, n, 330, 820, .3, .14) + .008 * st_noise(rng, n, 0, 2000, 9000, 1) * slow(rng, n, .3, .3, 1)[:, None]
    s = np.zeros((n, 2)); ir = make_ir(rng, .9, .7, .4, .01, .9, 10, .02)
    for k in range(9):                                       # rótulo colgante: vaivén de 2 s
        t0 = 3 + k * 1.93 + (13 if k > 4 else 0); f = 1.0 if k % 2 else 1.13
        ev(s, creak(rng, .55, 160 * f, 230 * f, np.array([940, 1610, 2380]) * f, 34), t0, .035 * [.6, 1, .9, .7, .4][k % 5], .65)
    for t0 in (8, 17.5, 30): ev(s, cloth(rng, 1.6, 700, 6000, [(.3, .1, 1), (.7, .15, .7), (1.2, .1, .5)], 200), t0, .05, -.55)
    for t0 in (12.4, 24.8, 33.1):
        for j in range(rng.integers(1, 4)): ev(s, modal(n_(.4), rng.uniform(2300, 3900) * np.array([1, 1.61, 2.4]), [.06, .04, .02], [1, .5, .3], rng, .0003), t0 + j * .09, rng.uniform(.012, .03), rng.uniform(-.3, .3))
    return .45 * o + s + .45 * convolve(s, ir, True)

@amb("amb_edificio", 44, "Edificio medio derrumbado: polvo que cae, ferralla que cruje, el hueco de la escalera sopla", -29)
def _(rng, n, D):
    o = .16 * st_noise(rng, n, -2.2, 34, 230, .5) + .10 * wind(rng, n, 105, 240, .10, .1, -1) + .03 * wind(rng, n, 420, 700, .15)
    s = np.zeros((n, 2)); ir = make_ir(rng, 3.2, 2.3, .8, .02, 3.2, 10, .04)
    for t0 in (4, 15.5, 29, 38):
        k = 130; ts = np.sort(rng.beta(1.2, 2.6, k)) * 2.8; g = grains(rng, n_(3.2), ts, (900, 5200), (.0007, .004), (.02, .35), 3); ev(s, g, t0, .14, rng.uniform(-.8, .8))
    for t0, f, a in ((9.5, 66, .13), (23, 47, .16), (34.5, 93, .07)): ev(s, groan(rng, rng.uniform(3, 5), f, .9), t0, a, rng.uniform(-.6, .6))
    for t0 in (18.6, 41): ev(s, thump(rng, n_(.6), 80, 42, .12), t0, .14, rng.uniform(-.6, .6))
    for t0 in times(rng, D, 8, .6): ev(s, drip(rng), t0, .035, .7)
    return .42 * o + .7 * s + .6 * convolve(s, ir, True)

@amb("amb_hospital", 32, "Habitación de Elisabeth: ventilación y un monitor lento en Sol5, la nota suspendida del motivo", -29)
def _(rng, n, D):
    t = t_(n); o = .11 * st_noise(rng, n, -1.6, 60, 1100, .5) + .010 * st_noise(rng, n, -.3, 1000, 8000, 1)
    for f, a in ((100, .03), (200, .014), (300, .008), (119.7, .010)): f = round(f * D) / D; o += (a * np.sin(2 * np.pi * f * t))[:, None]
    s = np.zeros((n, 2)); ir = make_ir(rng, .8, .65, .4, .01, .8, 8, .02); m = n_(.17)
    for k in range(20):                                       # 20 pitidos en 32 s: 37,5 lpm
        b = (np.sin(2 * np.pi * 783.99 * t_(m)) + .18 * np.sin(2 * np.pi * 1567.98 * t_(m)) + .05 * np.sin(2 * np.pi * 2352 * t_(m))) * env(m, [(0, 0), (.008, 1), (.13, .9), (.17, 0)])
        ev(s, b, .8 + 1.6 * k + (.045 if k % 7 == 5 else 0), .15, .3)
    for t0 in (0, 10.7, 21.3): ev(s, breathnoise(rng, 5.5, [(0, "h"), (2, "e"), (2.6, "o"), (5.5, "u")], [(0, 0), (1.6, .7), (2.1, 0), (2.7, 1), (5.4, 0)], 1.12, -.8, .15, hf=.03), t0 + .5, .030, -.35)
    return .30 * o + s + .5 * convolve(s, ir, True)

@amb("amb_tv_estatica", 20, "Televisor sin emisión: nieve, zumbido de red, barrido", -28)
def _(rng, n, D):
    t = t_(n); a = noise(rng, n, -.15, 250, 11000); hum = sum(np.sin(2 * np.pi * 50 * k * t + k) / k ** 1.1 for k in (1, 2, 3, 4, 6, 8, 12))
    y = .5 * a * slow(rng, n, 1.2, .75, 1) * (1 + .12 * np.sign(np.sin(2 * np.pi * 50 * t))) + .10 * hum
    y = fft_eq(y, [(20, -20), (120, -6), (300, 0), (1800, 0), (3200, -5), (7000, -8), (14000, -20)])
    b = .05 * bp(noise(rng, n), 500, 1200) * slow(rng, n, .5, 0, 1, 4)
    return pan(y + b, 0) + .10 * st_noise(rng, n, -.5, 300, 6000, 1)

@amb("amb_radio_estatica", 24, "Dial entre emisoras: soplo, crepitar, un heterodino que casi es melodía", -28)
def _(rng, n, D):
    t = t_(n); fd = slow(rng, n, .5, .4, 1)
    y = .5 * noise(rng, n, -.5, 350, 4200) * fd
    y += .6 * grains(rng, n, rng.random(170) * D, (600, 4200), (.0005, .005), (.04, .9), 2)
    dev = slow(rng, n, .25, -1, 1); dev -= dev.mean(); base = round(930 * D) / D
    y += .06 * np.sin(2 * np.pi * (base * t + np.cumsum(170 * dev) / SR)) * slow(rng, n, .3, 0, 1, 2.5)
    base = round(1410 * D) / D; dv = slow(rng, n, .4, -1, 1); dv -= dv.mean()
    y += .03 * np.sin(2 * np.pi * (base * t + np.cumsum(240 * dv) / SR)) * slow(rng, n, .2, 0, 1, 3)
    y = fft_eq(y, [(20, -40), (250, -14), (500, 0), (2400, 0), (4200, -10), (9000, -40)])
    return pan(y, 0) + .05 * st_noise(rng, n, -.4, 400, 4000, 1)

_bank = None
def whisper_bank():
    """Susurros troceados, ordenados al azar y en parte invertidos: ininteligibles."""
    global _bank
    if _bank is None:
        r = rng_for("bank"); _bank = []
        extra = ["Dónde estabas cuando te llamaba.", "Se fue sola y tú bebías.", "Ábreme la puerta, hermano, por favor."]
        for i, s in enumerate([spoken(b) for _, b in WH] + extra): _bank.append(whisper(r, s, f"bk{i}", r.choice([.78, .84, .92, 1.02]), r.uniform(1.05, 1.35)))
    return _bank

def scramble(rng, dur, rev=.45, seg=(.09, .34)):
    y = np.zeros(n_(dur + .4)); at = 0
    while at < dur:
        b = whisper_bank()[rng.integers(len(whisper_bank()))]; m = n_(rng.uniform(*seg)); i = rng.integers(0, max(1, len(b) - m))
        s = fade(b[i:i + m], min(.03, m / SR / 3), min(.04, m / SR / 3))
        if np.sqrt(np.mean(s ** 2)) < .02: continue
        if rng.random() < rev: s = s[::-1]
        place(y, norm(s) * rng.uniform(.5, 1), at); at += m / SR * rng.uniform(.6, .95)
    return y

def orbit(rng, x, near=1.0):
    """Coloca un susurro moviéndose alrededor de la cabeza (ITD + ILD + sombra)."""
    n = len(x); p = np.sin(rng.uniform(0, 6.28) + rng.choice([-1, 1]) * np.linspace(0, rng.uniform(.6, 3.2), n))
    pos = np.arange(n); itd = .00062 * SR * p
    L = ndimage.map_coordinates(x, [pos - np.maximum(itd, 0)], order=1); R = ndimage.map_coordinates(x, [pos + np.minimum(itd, 0)], order=1)
    dl, dr = lp(L, 1800, 1), lp(R, 1800, 1); a, b = np.maximum(p, 0), np.maximum(-p, 0)
    return near * np.stack([L * (1 - a) + dl * a * .55, R * (1 - b) + dr * b * .55], 1)

VP = "Derivado de TTS Pico susurrado; mejorable con sesión de actores"
@amb("amb_voces_1", 36, "Culpa leve: susurros dispersos, ininteligibles, que rodean la cabeza", -30, VP)
def _(rng, n, D):
    s = np.zeros((n, 2)); ir = make_ir(rng, .9, .8, .5, .02, .9, 6, .03)
    for t0 in times(rng, D, 13, .8):
        place(s, orbit(rng, scramble(rng, rng.uniform(.5, 1.7))), t0, rng.uniform(.25, .9), True)
    o = .03 * st_noise(rng, n, -1, 150, 2500, 1) * slow(rng, n, .3, .2, 1)[:, None]
    return fft_eq(o + s + .28 * convolve(s, ir, True), [(20, -20), (200, 0), (2800, 0), (4500, -3), (8000, -5), (18000, -12)])

@amb("amb_voces_2", 32, "Culpa aguda: enjambre de susurros agresivos, consonantes, casi tu nombre", -24, VP)
def _(rng, n, D):
    s = np.zeros((n, 2)); ir = make_ir(rng, .5, .45, .3, .01, .5, 6, .015)
    for t0 in times(rng, D, 46, 1): place(s, orbit(rng, scramble(rng, rng.uniform(.9, 2.6), .3, (.06, .22))), t0, rng.uniform(.25, .8), True)
    j = whisper(rng, spoken("Joe..."), "bkjoe", .8, 1.1)
    for t0 in times(rng, D, 7, .7): place(s, orbit(rng, j), t0, rng.uniform(.8, 1.3), True)
    s *= slow(rng, n, .35, .45, 1)[:, None]
    sub = .10 * noise(rng, n, -2, 34, 95) * slow(rng, n, .4, .3, 1)
    return fft_eq(glue(sat(s * .5, 1.4), -20, 2.5, 80, True) + .22 * convolve(s, ir, True) * .5, [(20, -20), (200, 0), (2500, 0), (4000, -4), (7000, -5), (18000, -12)]) + .4 * pan(sub, 0)

@amb("amb_latido", 20, "Latido lento, uno por segundo, oído desde dentro del pecho", -26)
def _(rng, n, D):
    y = np.zeros(n)
    for k in range(20): place(y, heart(rng, rng.uniform(.52, .64)), k + .02 + (rng.normal(0, .006) if k else 0), .7 * rng.uniform(.9, 1.04), True)
    y = lp(y, 700, 1); return pan(y, 0) + .05 * st_noise(rng, n, -2, 40, 300, .6) * .3

def breather(rng, n, D, cycles, ti, to, scale, amp_in, amp_out, nervous, voiced=0.0, f0=110):
    """Respiración: ciclos irregulares que cierran el anillo exactamente."""
    y = np.zeros(n); w = 1 + nervous * rng.uniform(-1, 1, cycles); w = w / w.sum() * D; t0 = 0
    for c in w:
        k = c / (D / cycles); a, b = ti * k * rng.uniform(.9, 1.1), to * k * rng.uniform(.9, 1.1)
        i = breathnoise(rng, a + .05, [(0, "u"), (a * .5, "h"), (a, "e")], [(0, 0), (a * .25, .5), (a * .8, 1), (a, .1), (a + .05, 0)], scale, .1, .22, hf=.16)
        o = breathnoise(rng, b + .05, [(0, "h"), (b * .3, "x"), (b, "u")], [(0, 0), (.05 + .06 * b, 1), (b * .45, .5), (b, 0), (b + .05, 0)], scale, -.6, .22, hf=.06)
        tr = 1 - .35 * nervous * (.5 + .5 * np.sin(2 * np.pi * rng.uniform(5, 7) * t_(len(o)))); o = o * tr
        g = rng.uniform(.8, 1); place(y, i, t0, amp_in * g, True); place(y, o, t0 + a + .06 * k + .04, amp_out * g, True)
        if voiced and rng.random() < .6:
            v = vocal(rng, b * .5, [(0, f0 * 1.1), (b * .5, f0 * .8)], [(0, "x"), (b * .5, "u")], [(0, 0), (.06, 1), (b * .5, 0)], .55, .6, scale, -.5, .05)
            place(y, v, t0 + a + .06 * k + .05, voiced * g, True)
        t0 += c
    return y

BP = "Respiración sintetizada; provisional hasta grabar al actor"
@amb("amb_resp_joe", 28, "Joe respira: contenido, nervioso", -30, BP)
def _(rng, n, D):
    y = breather(rng, n, D, 8, 1.25, 1.6, .97, .6, .8, .16); return pan(y, 0) + .003 * st_noise(rng, n, -1, 200, 5000, 1)
@amb("amb_resp_joe_agitada", 20, "Joe sin aliento tras correr o golpear", -26, BP)
def _(rng, n, D):
    y = breather(rng, n, D, 17, .48, .60, .97, .8, 1, .14, .28, 112); return pan(y, 0) + .003 * st_noise(rng, n, -1, 200, 5000, 1)
@amb("amb_resp_ray", 24, "Ray asustado: respiración pequeña, a saltos, un sollozo que no sale", -31, BP)
def _(rng, n, D):
    y = breather(rng, n, D, 14, .6, .8, 1.36, .75, .65, .2)
    for t0 in (7.3, 18.1):                                    # inspiración entrecortada
        for j in range(3): place(y, breathnoise(rng, .16, [(0, "h"), (.16, "i")], [(0, 0), (.08, 1), (.14, 0), (.16, 0)], 1.36, .3, .2, hf=.2), t0 + .19 * j, .5, True)
    return hp(np.concatenate([y, y]), 220)[len(y):, None] * np.array([[.707, .707]]) + .003 * st_noise(rng, n, -1, 300, 5000, 1)

if __name__ == "__main__":
    flt = sys.argv[1] if len(sys.argv) > 1 else ""
    for k, (fn, D, desc, lu, prov, kw) in REG.items():
        if flt in k:
            n = n_(D); save_ogg("ambience/" + k, fn(rng_for(k), n, D), True, lu, desc, 5, prov, -3)
