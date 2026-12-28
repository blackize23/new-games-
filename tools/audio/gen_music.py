"""Partitura de AUSENCIA. Uso: gen_music.py [filtro]

Regla de la obra: el motivo de Elisabeth (La Do Fa | Mi Do | Sol ...) se queda
siempre en Sol. La séptima nota, Fa, y el acorde de Fa mayor en estado
fundamental solo suenan en mus_abrazo.
"""
import sys
from score import *
from gen_sfx import heart, clicks, creak

REG = {}
def piece(name, dur, loop, desc, lu=-18, **kw):
    def d(fn): REG[name] = (fn, dur, loop, desc, lu, kw); return fn
    return d
def bars(k, m=3, off=0): return [off + i * m for i in range(k + 1)]

# Acordes: (bajo, quinta/décima, voces interiores)
DM9  = (38, 45, [53, 57, 64]); AMC = (36, 43, [52, 57, 60]); BB6 = (34, 41, [50, 53, 57]); CSUS = (36, 43, [50, 53, 55])
FA   = (45, 48, [53, 57, 60]); BBM7 = (34, 46, [53, 57, 62]); GM9 = (43, 50, [53, 57, 58]); CBB = (34, 43, [52, 55, 60])
AM7  = (33, 40, [48, 55, 57]); EDIM = (40, 46, [50, 55, 58]); A7S = (33, 40, [50, 55, 57]); A7 = (33, 40, [49, 55, 58])
CE   = (40, 48, [55, 60, 62]); DMA = (33, 45, [50, 53, 57])

def lh(tr, at, ch, v=30, style="abierto"):
    """Mano izquierda, compás de 3/4."""
    b, f, u = ch
    if style == "abierto": tr.add(at, 3, b, v).add(at + 1, 2, f, v * .74).add(at + 2, 1, u[1], v * .66)
    elif style == "arpegio":
        for k, (o, m) in enumerate(((0, b), (.5, f), (1, u[0]), (1.5, u[1]), (2, u[2]), (2.5, u[1]))): tr.add(at + o, 1, m, v * (1 if k == 0 else .66 + .05 * (k % 2)))
    elif style == "coral": tr.add(at, 3, [b, f], v * .9).add(at + .04, 3, u[:2], v * .62)
    elif style == "nada": tr.add(at, 3, b, v * .7)

def pad(tr, at, d, ch, v=50, top=None):
    b, f, u = ch; tr.add(at, d + .1, [f] + u + ([top] if top else []), v)

# =================================================================== TEMA PRINCIPAL
@piece("mus_menu", 120, True, "Tema principal. Piano con fieltro, violonchelo y una caja de música que no termina la frase")
def _(M, D):
    T = Tempo(120, D, rng_for("menuT"), rub=.10); P = Track(); C = Track(); S = Track(); B = Track(); CB = Track()
    # Intro: solo restos del motivo
    P.add(0, 6, 57, 22).add(3, 3, 69, 30).add(7.5, 3, 72, 24).add(9, 3, 67, 26).add(9, 3, 43, 16)
    # A: el motivo desnudo. Cada cuarto compás se vacía: ahí falta Fa.
    P.line(12, MOTIF, 48).line(24, ANSWER, 52)
    for i, c in enumerate([DM9, AMC, BB6]): lh(P, 12 + 3 * i, c, 31)
    P.add(21, 3, 36, 15)
    for i, c in enumerate([DM9, FA, BBM7]): lh(P, 24 + 3 * i, c, 33)
    P.add(33, 3, 43, 20)
    # A': entra Joe (chelo) por debajo, suspirando Fa-Mi
    P.line(36, MOTIF, 52).line(48, ANSWER, 58).line(48, [n for n in ANSWER], 30, 12)
    for i, c in enumerate([DM9, AMC, BB6, CSUS, DM9, FA, BBM7, GM9]): lh(P, 36 + 3 * i, c, 34, "abierto" if i in (3, 7) else "arpegio")
    C.line(36, [(0, 3, 50), (3, 2, 53), (5, 1, 52), (6, 3, 50), (9, 2, 48), (11, 1, 50), (12, 3, 53), (15, 2, 52), (17, 1, 48), (18, 2, 50), (20, 1, 53), (21, 3, 50)], 58)
    pad(S, 36, 6, DM9, 38); pad(S, 42, 3, BB6, 40); pad(S, 45, 3, CSUS, 40); pad(S, 48, 3, DM9, 46); pad(S, 51, 3, FA, 46); pad(S, 54, 3, BBM7, 50); pad(S, 57, 3, GM9, 46)
    # B: la voz de Joe. Tensión hacia La7; Do# que no encuentra casa
    C.line(60, [(0, 1.5, 53), (1.5, .5, 55), (2, 1, 57), (3, 2, 55), (5, 1, 52), (6, 2, 60), (8, 1, 57), (9, 3, 57), (12, 1.5, 58), (13.5, .5, 57), (14, 1, 55), (15, 1.5, 55), (16.5, 1.5, 53), (18, 1.5, 52), (19.5, .5, 50), (20, 1, 52), (21, 3, 49)], 78)
    for i, c in enumerate([BBM7, CBB, AM7, DM9, GM9, EDIM, A7S, A7]):
        lh(P, 60 + 3 * i, c, 33 + i % 4, "arpegio"); pad(S, 60 + 3 * i, 3, c, 46 + 2 * i); CB.add(60 + 3 * i, 3, c[0] + (12 if c[0] < 36 else 0), 50)
    for b, m in ((62, 81), (65, 79), (68, 76), (71, 77), (77, 74), (80, 70)): P.add(b, 1.5, m, 26)
    # A'': el motivo en la cuerda, abierto; el piano lo sostiene en octavas
    S.line(84, MOTIF, 64).line(84, MOTIF, 50, 12); P.line(84, MOTIF, 58).line(84, MOTIF, 40, 12)
    S.line(96, ANSWER, 58); P.line(96, ANSWER, 54)
    for i, c in enumerate([DM9, AMC, BB6, CSUS, DM9, FA, BBM7]):
        lh(P, 84 + 3 * i, c, 40 - 2 * (i > 3), "arpegio" if i != 3 else "abierto"); pad(S, 84 + 3 * i, 3, c, 50 - 3 * (i > 3)); CB.add(84 + 3 * i, 3, c[0] + (12 if c[0] < 36 else 0), 56)
    C.line(84, [(0, 3, 45), (3, 3, 48), (6, 2, 50), (8, 1, 53), (9, 3, 52), (12, 3, 50), (15, 3, 48), (18, 3, 46)], 66)
    # Coda: Ray. La caja de música sola con el motivo; la cuerda ya no está
    B.line(108, [(0, 1.5, 69), (1.5, .5, 72), (2.12, 1, 77), (3.1, 2, 76), (5.25, 1, 72), (6.7, 3, 67)], 52, 12)
    P.add(108, 6, 38, 20).add(114, 3, 34, 18).add(117, 3, [36, 43], 14)
    ped = bars(40)
    M.add(felt_piano(P, T, D, "menuP", ped), -20, .34, "piano")
    M.add(cello(C, T, D, "menuC"), -22.5, .36, "chelo")
    cc = [(0, 0), (35, .0), (36, .35), (45, .55), (57, .6), (59.5, .4), (61, .55), (75, .75), (83, .85), (84.2, .8), (90, 1), (92.6, .8), (94, .42), (96, .7), (99, .8), (104, .55), (107.5, .12), (109, 0), (126, 0)]
    M.add(strings(S, T, D, "menuS", cc), -25, .5, "cuerda"); M.add(strings(CB, T, D, "menuB", cc, prog=CBASS), -29, .3, "bajo")
    M.add(musicbox(B, T, D, "menuX", 1.0, motor=0), -27, .5, "caja")
    r = M.rng; n = M.n; e = slow(r, n, .08, .35, 1)[:, None] * np.interp(np.arange(n) / SR, [0, 14, 36, 60, 84, 108, 120], [1, .7, .5, .7, .5, .9, 1])[:, None]
    M.add(bowed_metal(r, D, 73.42, dec=.62) * e, -37, .5, "metal")
    return M.out([(20, -14), (50, -2), (180, -.5), (350, -1.5), (900, 0), (2500, 1), (6000, 1.5), (12000, 2), (20000, 0)], -27, 1.9, wow_ms=.35)

# ================================================================= CINEMÁTICA INICIAL
@piece("mus_intro", 95, False, "Cinemática de apertura (95 s): una nota, el motivo a medias, gran marea contenida 72-86 s, vacío")
def _(M, D):
    T = Tempo(96, 96, rng_for("introT"), rub=.05, drift=.008).anchor([(54, 54.0), (72, 72.0), (86, 86.0)]); D2 = D; P = Track(); C = Track(); S = Track(); V = Track(); H = Track(); CB = Track()
    P.add(2, 5, 69, 34).add(7, 4, 69, 22).add(11, 1.5, 69, 32).add(12.5, 4, 72, 27)                     # La... La... La-Do
    P.line(18, MOTIF[:3], 38).add(21, 4, 76, 30).add(21, 3, 45, 20)                                       # se corta en Mi
    P.line(27, MOTIF, 42); [lh(P, 27 + 3 * i, c, 28) for i, c in enumerate([DM9, AMC, BB6])]; P.add(36, 3, 36, 16)
    C.line(30, [(0, 3, 45), (3, 3, 41), (6, 3, 40), (9, 3, 36), (12, 2, 38), (14, 1, 40), (15, 3, 41), (18, 3, 43), (21, 3, 45)], 56)
    P.line(42, ANSWER, 48); [lh(P, 42 + 3 * i, c, 31, "arpegio" if i < 3 else "abierto") for i, c in enumerate([DM9, FA, BBM7, GM9])]
    # Marea: Sib - Do/Sib - Lam - Rem - Solm - Mi° - La7sus - La7
    seq = [BBM7, CBB, AM7, DM9, GM9, EDIM, A7S, A7]
    for i, c in enumerate(seq[2:]):
        at = 54 + 3 * i; lh(P, at, c, 32 + 3 * i, "arpegio"); pad(S, at, 3, c, 50 + 4 * i); CB.add(at, 3, c[0] + (12 if c[0] < 36 else 0), 50 + 4 * i)
    C.line(54, [(0, 2, 57), (2, 1, 55), (3, 3, 53), (6, 1.5, 55), (7.5, .5, 57), (8, 1, 58), (9, 2, 58), (11, 1, 55), (12, 2, 57), (14, 1, 59), (15, 3, 61)], 80)
    V.line(63, [(0, 3, 70), (3, 3, 69), (6, 3, 73)], 50)
    # 72: título. El motivo aumentado sobre Sib -> Do -> Solm, en toda la cuerda
    big = [(0, 2.5, 69), (2.5, .8, 72), (3.3, 2.2, 77), (5.5, 3, 76), (8.5, 1.5, 72), (10, 4.2, 67)]
    V.line(72, big, 86).line(72, big, 66, 12); C.line(72, big, 90, -12); P.line(72, big, 60).line(72, big, 46, 12)
    for at, d, c in ((72, 5.5, BBM7), (77.5, 4.5, CBB), (82, 4.2, GM9)): pad(S, at, d, c, 78); CB.add(at, d, max(c[0], 34), 80); H.add(at, d, [c[2][0], c[2][2], c[2][2] + 7 if c is not GM9 else 67], 60); P.add(at, 3, [c[0], c[1]], 46)
    ped = [0, 7, 11, 18, 21, 27, 30, 33, 36, 42, 45, 48, 51] + [54 + 3 * i for i in range(6)] + [72, 77.5, 82, 88]
    M.add(felt_piano(P, T, D, "introP", ped), -21, .42, "piano")
    M.add(cello(C, T, D, "introC"), -21.5, .4, "chelo")
    M.add(strings(S, T, D, "introS", [(0, 0), (53, .15), (60, .4), (66, .62), (70.5, .85), (71.7, .62), (73, .95), (78, 1), (83, .85), (86, .25), (87, 0), (96, 0)]), -22.5, .5, "cuerda")
    M.add(strings(V, T, D, "introV", [(0, 0), (62, .2), (71, .8), (72, .75), (75.5, 1), (81, .9), (84, .7), (86, .22), (87, 0), (96, 0)], prog=STR), -21.5, .5, "violines")
    M.add(strings(CB, T, D, "introB", [(0, 0), (53, .3), (71, .9), (72, 1), (84, .8), (86, .2), (87, 0), (96, 0)], prog=CBASS), -25, .3, "bajo")
    M.add(choir(H, T, D, "introH", [(0, 0), (71, 0), (74, .8), (80, 1), (84.5, .6), (86.3, 0), (96, 0)]), -29, .8, "coro")
    r = M.rng; n = M.n; t = np.arange(n) / SR
    M.add(bowed_metal(r, D, 73.42, dec=.6) * np.interp(t, [0, 8, 30, 54, 71, 80, 86, 92, 95], [0, .07, .28, .5, 1, .8, .5, .12, 0])[:, None], -31, .6, "metal")
    p = np.zeros((n, 2)); place(p, gong(r, 49, 14, 5.0), float(T(72)) - .02, 1); place(p, gong(r, 41, 9, 3, .8), float(T(85.9)), .55)
    M.add(p, -23, .5, "gong")
    q = np.zeros(n); b = 54.0
    while b < 71.5:                                              # un corazón que se acelera bajo la marea
        place(q, heart(r), float(T(b)), .25 + .75 * (b - 54) / 17.5); b += np.interp(b, [54, 71], [1.5, .75])
    M.add(pan(q, 0), -27, .12, "latido")
    a = fft_eq(noise(r, n, -1, 200, 5000), [(20, -20), (400, 0), (1500, -3), (6000, -12), (20000, -30)]) * np.interp(t, [0, 3, 30, 60, 71.6, 72.2, 88, 95], [0, .5, .35, .6, 1, .2, .15, 0]) * slow(r, n, .15, .4, 1)
    M.add(np.stack([a, np.roll(a, 4000)], 1), -42, .4, "ceniza")
    y = M.out([(20, -14), (50, -2), (180, -1), (350, -2), (900, 0), (2500, 1), (6000, 1.5), (12000, 1), (20000, 0)], -19, 1.4)
    return y * np.interp(t, [0, 90.5, 94.6, 95], [1, 1, 0, 0])[:, None]

# ========================================================================= LA CASA
@piece("mus_casa", 80, True, "La casa: notas de fieltro muy separadas, un resto de calor, la caja de música en otra habitación", -22)
def _(M, D):
    M.ir = chamber(M.rng, 1.7); T = Tempo(72, D, rng_for("casaT"), rub=.13, drift=.03); P = Track(); B = Track(); C = Track(); S = Track()
    P.add(1, 5, 69, 34).add(2.5, 4, 60, 22); P.add(6, 6, 50, 26).add(8, 3, 57, 22).add(10.5, 2, 72, 26)
    P.line(15, MOTIF[2:], 32, stretch=1.0); P.add(13.5, 1.5, 72, 26); P.add(15, 3, 46, 24).add(17, 1, 53, 20).add(21, 5, 43, 22).add(23, 3, 58, 18)
    P.add(27, 6, [45, 52], 24).add(28, 5, 60, 22).add(29.5, 3, 67, 26).add(33, 4, 41 + 7, 20)
    P.line(36, MOTIF, 38); lh(P, 36, DM9, 26); lh(P, 39, AMC, 24); lh(P, 42, BB6, 24)
    B.line(49.5, [(0, 1.5, 69), (1.6, .5, 72), (2.4, 1, 77), (3.7, 2, 76)], 40, 12)                      # la caja se atasca en Mi
    P.add(54, 6, 38, 22).add(55, 5, 57, 20).add(57, 3, 64, 24).add(60, 5, 46, 22).add(61.5, 4, 62, 22).add(63, 3, 69, 26).add(66, 5, 43, 20).add(67, 4, 58, 18).add(69, 3, 67, 24)
    C.line(54, [(0, 6, 50), (6, 5, 46), (12, 5, 43)], 40)
    pad(S, 27, 9, AM7, 34); pad(S, 36, 6, DM9, 36); pad(S, 42, 5, BB6, 36)
    M.add(felt_piano(P, T, D, "casaP", [0, 6, 12, 15, 21, 27, 33, 36, 39, 42, 48, 54, 60, 66, 72], .6), -20, .36, "piano")
    M.add(cello(C, T, D, "casaC", vib=8, dark=1.5), -30, .5, "chelo")
    M.add(strings(S, T, D, "casaS", [(0, 0), (26, 0), (31, .5), (40, .6), (46, .3), (49, 0), (80, 0)], dark=2), -32, .6, "cuerda")
    b = musicbox(B, T, D, "casaX", 1.0, 3); M.add(lp(b, 2200, 1), -31, 1.2, "caja lejana")
    M.add(bowed_metal(M.rng, D, 73.42, (1, 2.0, 3.0, 4.02), .5, .1, .1), -39, .4, "calor")
    return M.out([(20, -14), (60, -2), (300, -1.5), (900, 0), (2500, 1), (8000, 2), (20000, 0)], wow_ms=.6)

# ================================================================== LA CALLE (3 capas)
CALLE = 64
@piece("mus_calle_base", CALLE, True, "Calle, capa 1: desolación. Metal lejano y el motivo aumentado, sin pulso", -21, ceil=-7)
def _(M, D):
    M.ir = hall(M.rng, 4.6, -1.6); T = Tempo(64, D, rub=0); P = Track(); C = Track(); r = M.rng; n = M.n
    P.add(0, 7, 69, 36).add(5, 3, 72, 30).add(8, 6, 77, 36).add(14, 6, 76, 33).add(20.5, 4, 72, 28).add(24, 8, 67, 32)
    P.add(0, 8, 38, 26).add(16, 8, 46, 22).add(32, 8, 43, 24).add(48, 8, 45, 24)
    P.add(35, 4, 65 - 12, 30).add(38, 6, 64 - 12, 28).add(44, 4, 62, 24).add(50, 5, 57, 28).add(53.5, 5, 61, 26).add(58, 5, 64, 24)
    C.line(8, [(0, 7, 50), (8, 7, 46)], 44).line(34, [(0, 5, 53), (5, 6, 52)], 48).line(50, [(0, 6, 45), (6, 7, 49)], 42)
    M.add(felt_piano(P, T, D, "calleP", [0, 8, 16, 24, 32, 40, 48, 56, 64], .4), -23, .75, "piano")
    M.add(cello(C, T, D, "calleC", vib=6, dark=2), -28, .8, "chelo")
    M.add(bowed_metal(r, D, 73.42, dec=.66, rate=.12), -26, .5, "metal Re"); M.add(bowed_metal(r, D, 36.71, (1, 2, 3.01, 4.4), .6, .1), -29, .1, "suelo")
    src = fluid(Track().line(0, MOTIF, 60, 0, .5), Tempo(8, 6, rub=0), SLOWSTR, 6, key="calleN")
    fog = paulstretch(src, 9, r, .5, 58); y = np.zeros((n, 2)); place(y, fade(fog, 6, 8), 3, 1, True); M.add(fft_eq(y, [(20, -30), (200, -4), (500, 0), (1500, -5), (4000, -16), (20000, -40)]), -30, .7, "niebla del motivo")
    return M.out([(20, -16), (45, -3), (200, -1), (350, -2), (1000, 0), (4000, 1), (20000, 0)])

@piece("mus_calle_tension", CALLE, True, "Calle, capa 2: pulso apagado, metal frotado en semitono, el suspiro Fa-Mi", -22, ceil=-8)
def _(M, D):
    T = Tempo(64, D, rub=0); r = M.rng; n = M.n; Z = Track(); C = Track(); Q = Track()
    ped = {0: 38, 1: 38, 2: 43, 3: 45}
    for b in range(16):
        root = ped[b // 4]
        for k in range(8):
            if (b * 8 + k) % 16 in (15,) or (k == 6 and b % 4 == 1): continue        # huecos: el pulso duda
            Z.add(b * 4 + k * .5, .35, root + (12 if k == 5 else 0) + (1 if (k == 7 and b % 4 == 3) else 0), [58, 34, 44, 32, 52, 36, 42, 30][k])
    C.line(6, [(0, 2, 53), (2, 4, 52)], 58).line(22, [(0, 2, 53), (2, 3, 50)], 60).line(38, [(0, 2, 58), (2, 4, 57)], 62).line(53, [(0, 2, 53), (2, 2, 52), (4, 5, 49)], 66)
    for at, ch in ((0, [50, 51, 57]), (16, [50, 53, 58]), (32, [50, 55, 56]), (48, [49, 50, 57, 58])): Q.add(at, 16, ch, 48)
    z = fluid(Z, T, PIZZ, D, key="tenZ") + .7 * fluid(Z, T, CELLO, D, key="tenZ2"); M.add(fft_eq(z, [(20, -20), (70, -2), (300, 0), (900, -4), (2500, -13), (20000, -40)]), -23, .16, "pulso")
    M.add(strings(Q, T, D, "tenQ", [(0, .35), (12, .75), (16, .4), (28, .8), (32, .4), (44, .85), (48, .45), (61, 1), (64, .35)], prog=TREM, dark=1.5), -27, .4, "trémolo")
    M.add(cello(C, T, D, "tenC", vib=16), -25, .45, "suspiro")
    M.add(bowed_metal(r, D, 155.56, dec=.7, rate=.3, rough=.5) * slow(r, n, .12, .1, 1, 1.5)[:, None], -31, .5, "metal Mib")
    k = np.zeros((n, 2))
    for b in range(0, 64, 4): place(k, pan(iron(r, 185, .25), r.uniform(-.6, .6)), b + (2.5 if b % 8 else 3.5), r.uniform(.2, .6), True)
    M.add(fft_eq(k, [(20, 0), (900, 0), (3000, -10), (20000, -24)]), -32, .9, "hierro")
    return M.out([(20, -18), (50, -4), (200, -1), (350, -1), (1000, 0), (20000, 0)])

@piece("mus_calle_peligro", CALLE, True, "Calle, capa 3: corazón, parche grave y cuerda en ostinato cromático", -19, ceil=-5)
def _(M, D):
    T = Tempo(64, D, rub=0); r = M.rng; n = M.n; O = Track(); H = Track(); k = np.zeros((n, 2)); h = np.zeros(n)
    cell = {0: [50, 50, 51, 50, 53, 52, 51, 50], 1: [46, 50, 51, 50, 53, 50, 51, 46], 2: [43, 50, 51, 50, 55, 53, 51, 50], 3: [45, 49, 50, 49, 52, 50, 49, 46]}
    for b in range(16):
        for i, m in enumerate(cell[b // 4]):
            v = [82, 50, 62, 48, 74, 56, 60, 52][i] * (.85 + .3 * ((b % 4) / 3)); O.add(b * 4 + i * .5, .40, m, v); O.add(b * 4 + i * .5, .38, m - 12, v * .9)
            if b % 4 == 3 and i > 3: O.add(b * 4 + i * .5 + .25, .22, m, v * .8)
    for b in range(64):
        place(h, heart(r, .7), b, r.uniform(.85, 1), True)
        pat = {0: 1, 2: .75, 3: .5} if b // 4 % 2 == 0 else {0: 1, 1: .45, 2: .8, 3: .6}
        g = pat.get(b % 4, 0)
        if g: place(k, pan(drum(r, r.uniform(55, 58), .3), -.15), b, g * r.uniform(.9, 1.05), True)
        if b % 4 in (1, 3): place(k, pan(drum(r, 78, .16, 1.4, .9), .3), b + .5, .42 * r.uniform(.8, 1.1), True); place(k, pan(drum(r, 84, .13, 1.4, .8), .35), b + .75, .30, True)
        if b % 16 == 15:
            for j in range(4): place(k, pan(drum(r, 66 + 4 * j, .2, 1.2, 1), -.3 + .2 * j), b + j * .25, .5 + .13 * j, True)
        if b % 16 == 0: place(k, pan(iron(r, 147, .8), .2), b, .55, True)
    for at, ch in ((0, [62, 63, 69]), (16, [62, 65, 70]), (32, [62, 67, 68]), (48, [61, 62, 69, 70])): H.add(at, 16, ch, 62)
    o = strings(O, T, D, "pelO", None, prog=STR, dark=.5) + 1.2 * bow_noise(fft_eq(fluid(O, T, CELLO, D, key="pelO2"), [(20, -10), (100, 0), (1500, -2), (4000, -10), (20000, -30)]), r, .08)
    M.add(o, -22, .18, "ostinato"); M.add(k, -21, .2, "parches"); M.add(pan(lp(h, 900, 1), 0), -23, .05, "corazón")
    M.add(strings(H, T, D, "pelH", [(0, .2), (8, .4), (15.4, 1), (16.2, .2), (24, .45), (31.4, 1), (32.2, .25), (40, .5), (47.4, 1), (48.2, .3), (56, .6), (63.3, 1), (64, .2)], prog=TREM, dark=1), -26, .45, "marea aguda")
    return M.out([(20, -16), (45, -3), (120, -1), (350, -1.5), (1000, 1), (2500, 0), (4000, -1), (20000, 0)], -18, 2)

# ======================================================================= PERSECUCIÓN
@piece("mus_persecucion", 40, True, "Persecución: 3/4 a 144, corazón y hierro, aliento cortado; el motivo gritado por encima", -16.5)
def _(M, D):
    M.ir = chamber(M.rng, 1.6); T = Tempo(96, D, rub=0); r = M.rng; n = M.n; O = Track(); V = Track(); H = Track(); C = Track(); k = np.zeros((n, 2)); br = np.zeros(n)
    cells = [[38, 50, 51, 50, 53, 50], [38, 50, 51, 50, 48, 51]], [[34, 46, 50, 46, 51, 50], [34, 46, 53, 51, 50, 46]], [[43, 50, 51, 50, 55, 53], [43, 50, 53, 51, 50, 43]], [[33, 45, 46, 45, 49, 46], [33, 45, 49, 52, 51, 49]]
    for b in range(32):
        s = b // 8; c = cells[s][b % 2]
        for i, m in enumerate(c):
            v = [96, 58, 72, 56, 80, 62][i] * (.88 + .18 * (b % 8) / 7); O.add(b * 3 + i * .5, .40, m, v); O.add(b * 3 + i * .5, .40, m + 12 if m < 45 else m, v * .75)
        at = lambda x: float(T(b * 3 + x))
        for x, g, f in ((0, 1, 54), (1.5, .55, 56), (2, .8, 54)) if b % 2 == 0 else ((0, .9, 54), (1, .5, 60), (1.5, .75, 54), (2.5, .6, 58)): place(k, pan(drum(r, f * r.uniform(1.12, 1.18), .20), -.12), at(x), g * r.uniform(.9, 1.05), True)
        if s >= 1:
            for x in (.5, 1, 2.5): place(k, pan(drum(r, 88, .1, 1.6, .6), .4), at(x), .30 * r.uniform(.7, 1.1), True)
        if b % 4 == 0: place(k, pan(iron(r, 165, .6), .25), at(0), .7, True)
        if b % 4 == 3: place(k, pan(iron(r, 233, .3), -.35), at(1.5), .45, True)
        if b % 8 == 7:
            for j in range(6): place(k, pan(drum(r, 62 + 5 * j, .16, 1.3, .9), -.4 + .16 * j), at(j * .5), .45 + .1 * j, True)
        i_ = breathnoise(r, .52, [(0, "u"), (.5, "e")], [(0, 0), (.38, 1), (.45, 0), (.52, 0)], .97, .2, .2, hf=.18); o_ = breathnoise(r, .6, [(0, "a"), (.6, "u")], [(0, 0), (.04, 1), (.55, 0), (.6, 0)], .97, -.5, .2)
        if b % 2 == 0: place(br, i_, at(.1), .7, True); place(br, o_, at(1.6), 1, True)
        else: place(br, i_, at(.1), .55, True); place(br, o_, at(1.55), .85, True)
    for i, ch in enumerate(([62, 63], [62, 65, 70], [62, 67, 68], [61, 64, 69, 70])): H.add(24 * i, 24, ch, 66)
    aug = [(0, 4.5, 69), (4.5, 1.5, 72), (6, 6, 77), (12, 4.5, 76), (16.5, 1.5, 72), (18, 6, 67)]
    V.line(24, aug, 84).line(48, [(0, 4.5, 70), (4.5, 1.5, 74), (6, 6, 79), (12, 4.5, 77), (16.5, 1.5, 74), (18, 5.5, 68)], 96).line(48, [(0, 4.5, 70), (4.5, 1.5, 74), (6, 6, 79), (12, 4.5, 77), (16.5, 1.5, 74), (18, 5.5, 68)], 76, -12)
    C.line(72, [(0, 3, 57), (3, 3, 58), (6, 6, 57), (12, 3, 61), (15, 3, 64), (18, 5.5, 63)], 100)
    M.add(strings(O, T, D, "perO", None, prog=STR) + 1.3 * bow_noise(fft_eq(fluid(O, T, CELLO, D, key="perO2"), [(20, -10), (100, 0), (1500, -2), (4000, -9), (20000, -30)]), r, .09), -20.5, .14, "ostinato")
    M.add(k, -19, .14, "parches"); M.add(pan(br, 0), -28, .1, "aliento")
    M.add(strings(H, T, D, "perH", [(0, .3), (20, .6), (23.6, 1), (24.2, .35), (47.5, 1), (48.2, .45), (71.5, 1), (72.2, .4), (90, .9), (95.5, 1), (96, .3)], prog=TREM, dark=1), -26, .4, "trémolo")
    M.add(strings(V, T, D, "perV", [(0, .8), (24, .8), (48, 1), (72, .8), (96, .8)], prog=STR, dark=.5), -24, .4, "motivo"); M.add(cello(C, T, D, "perC", vib=20), -23, .3, "chelo")
    M.add(bowed_metal(r, D, 77.78, dec=.72, rate=.5, rough=.5) * slow(r, n, .2, .1, 1, 1.5)[:, None], -31, .4, "metal")
    y = M.out([(20, -20), (42, -7), (70, -2), (120, -1), (300, -2), (800, 1.5), (2200, 1), (3500, -1), (20000, 0)], -17, 1.9)
    arc = np.interp(np.arange(M.n) / SR, [0, 2, 10, 20, 30, 38.6, 40], [.72, .70, .84, .97, .92, 1.03, .72]); return y * arc[:, None]

# ============================================================================ VOCES
@piece("mus_voces", 70, True, "Voces que no existen: el motivo al revés, paredes que se acercan, un sótano que respira", -19)
def _(M, D):
    M.ir = hall(M.rng, 3.4, -.5); r = M.rng; n = M.n; t = np.arange(n) / SR; T = Tempo(70, D, rub=0)
    close = np.interp(t, [0, 8, 50, 57, 62, 70], [0, .1, .9, 1, .15, 0])                         # 0 lejos, 1 encima
    base = Tempo(12, 14, rub=.1); m = felt_piano(Track().line(0, MOTIF, 60).add(0, 6, 38, 40).add(6, 5, 34, 40), base, 14, "vocP", [0, 3, 6, 12])[:n_(15)]
    rv = m[::-1]; y = np.zeros((n, 2))
    for at, sp, g in ((2, 1.0, .8), (20, .943, .9), (36, .89, 1), (47, 1.12, .8)):
        cu = sp * (1 + .010 * slow(r, len(rv), .5, -1, 1)); c = np.stack([varispeed(rv[:, i], cu) for i in (0, 1)], 1); place(y, fade(c, 1.5, .02), at, g, True)
    M.add(y, -22, .6, "motivo invertido")
    src = fluid(Track().line(0, MOTIF[::-1] and [(b, d, x) for (b, d, _), x in zip(MOTIF, [n_[2] for n_ in MOTIF][::-1])], 70, -12), Tempo(10, 9, rub=0), CELLO, 9, key="vocN")
    f1 = paulstretch(src, 6.4, r, .28, 64); f2 = paulstretch(np.stack([varispeed(src[:, i], 2 ** (1 / 12)) for i in (0, 1)], 1), 6.8, r, .28, 64); y = np.zeros((n, 2)); place(y, fade(f1, 4, 6), 1, 1, True); place(y, fade(f2, 5, 6), 4, .8, True)
    M.add(fft_eq(y, [(20, -30), (90, 0), (900, 0), (2500, -8), (20000, -36)]) * (.35 + .65 * close)[:, None], -23, .5, "niebla en semitono")
    Q = Track().add(8, 26, [50, 51, 52], 50).add(34, 24, [49, 50, 51, 56, 57], 64); H = Track().add(22, 36, [63, 64, 69, 70], 55)
    M.add(strings(Q, T, D, "vocQ", [(0, 0), (8, .05), (30, .5), (50, .9), (57, 1), (58.3, 0), (76, 0)], prog=TREM, dark=1.5), -25, .4, "racimo")
    M.add(choir(H, T, D, "vocH", [(0, 0), (22, 0), (45, .6), (56.5, 1), (58.2, 0), (76, 0)], prog=AAH), -29, .6, "coro")
    y = np.zeros(n)                                                                               # descenso sin fin (Shepard)
    for j in range(7):
        ph = ((t / D * 3 + j / 7) % 1); f = 55 * 2 ** (4.2 * (1 - ph)); y += np.exp(-((ph - .5) / .20) ** 2) * np.sin(2 * np.pi * np.cumsum(f) / SR)
    M.add(pan(y * (.25 + .75 * close), 0), -32, .5, "caída")
    h = np.zeros(n); b = 0.0
    while b < 69.2: place(h, heart(r, .6), b, .45 + .55 * np.interp(b, t[::4410], close[::4410]), True); b += np.interp(b, [0, 10, 55, 60, 70], [1.25, 1.2, .62, 1.0, 1.25])
    M.add(pan(h, 0), -24, .06, "corazón")
    from gen_ambience import scramble, orbit
    w = np.zeros((n, 2))
    for at in np.concatenate([r.uniform(6, 34, 7), r.uniform(34, 57, 20)]): place(w, orbit(r, scramble(r, r.uniform(.5, 1.6), .6)), at, r.uniform(.4, 1) * (.4 + .6 * np.interp(at, [6, 57], [0, 1])), True)
    M.add(w, -30, .4, "susurros"); c = np.zeros((n, 2)); [place(c, pan(creak(r, r.uniform(1, 2), r.uniform(18, 40), r.uniform(20, 60), np.array([170, 310, 520, 860]), 24), r.uniform(-.8, .8)), at, 1, True) for at in (12, 27, 39, 46, 52, 55.5)]
    M.add(c, -31, .6, "edificio"); M.add(bowed_metal(r, D, 38.9, (1, 1.06, 2.01, 2.76, 4.1), .7, .2, .4) * (.4 + .6 * close)[:, None], -27, .3, "metal grave")
    y = M.out([(20, -14), (45, -2), (250, -1), (1000, 0), (3000, 0), (20000, 0)], -20, 1.8)
    mid = y.mean(1, keepdims=True); side = y - mid; y = mid + side * (1.15 - .95 * close)[:, None]          # la sala se estrecha hasta ser mono
    nar = fft_eq(y, [(20, -30), (150, -8), (400, 2), (1500, 2), (2600, -8), (20000, -36)]); k = (.6 * close ** 2)[:, None]
    return y * (1 - k) + nar * k

# ======================================================================== ELISABETH
@piece("mus_elisabeth", 75, False, "Hospital. Piano y violonchelo; el monitor en Sol; la frase se queda sin su última nota")
def _(M, D):
    M.ir = hall(M.rng, 2.4); T = Tempo(72, 71.5, rng_for("elisT"), rub=.13, drift=.02, marks=((50, 2, .10), (65, 3, .22))); P = Track(); C = Track(); S = Track()
    for b in range(0, 21, 3): P.add(b + (0 if b else 0), .8, 79, 20 - b * .25)                                  # Sol5: el monitor convertido en nota
    P.line(3, MOTIF, 44); [lh(P, 3 + 3 * i, c, 28) for i, c in enumerate([BBM7, CBB, GM9])]; P.add(12, 3, [36, 43], 18)
    P.line(15, ANSWER, 48); [lh(P, 15 + 3 * i, c, 31, "abierto") for i, c in enumerate([BBM7, AMC, GM9, CSUS])]
    # El chelo dice el nombre de ella; el piano solo acompaña
    C.line(27, MOTIF, 74, -12); [lh(P, 27 + 3 * i, c, 33, "arpegio") for i, c in enumerate([DM9, AMC, BBM7, CSUS])]
    C.line(36, [(0, 1, 57), (1, 1, 60), (2, 1, 62)], 66)
    C.line(39, [(0, 1.5, 64), (1.5, .5, 65), (2, 1, 69), (3, 2, 67), (5, 1, 64), (6, 1.5, 62), (7.5, .5, 60), (8, 1, 58), (9, 1.5, 57), (10.5, .5, 55), (11, 1, 57)], 88)
    [lh(P, 39 + 3 * i, c, 38 + i, "arpegio") for i, c in enumerate([DM9, FA, BBM7, GM9])]
    # Cima: Mi° - La7: no estuvo ahí
    C.line(51, [(0, 2, 70), (2, 1, 69), (3, 2, 67), (5, 1, 64), (6, 1.5, 61)], 94); [lh(P, 51 + 3 * i, c, 44 - 4 * i, "arpegio" if i < 2 else "abierto") for i, c in enumerate([EDIM, A7S, A7])]
    P.add(51, 3, 82, 40).add(54, 2, 79, 36).add(57, 2, 73, 28)
    P.line(60, MOTIF, 40, stretch=1.08); lh(P, 60, BBM7, 26, "nada"); lh(P, 63.2, CBB, 24, "nada"); P.add(66.5, 5, 43, 20)
    C.line(66.5, [(0, 5.2, 55)], 50)
    for at, d, c in ((27, 3, DM9), (30, 3, AMC), (33, 3, BBM7), (36, 3, CSUS), (39, 3, DM9), (42, 3, FA), (45, 3, BBM7), (48, 3, GM9), (51, 3, EDIM), (54, 3, A7S), (57, 2.6, A7)): pad(S, at, d, c, 46)
    M.add(felt_piano(P, T, D, "elisP", [0, 3, 6, 9, 12, 15, 18, 21, 24] + [27 + 3 * i for i in range(12)] + [63.2, 66.5, 78], -.4), -19.5, .34, "piano")
    M.add(cello(C, T, D, "elisC", vib=15, slide=.09), -19, .36, "chelo")
    M.add(strings(S, T, D, "elisS", [(0, 0), (27, .05), (38, .45), (45, .7), (53, 1), (57, .5), (59.6, 0), (90, 0)], dark=1.5), -27.5, .6, "sordina")
    return M.out([(20, -16), (60, -2), (300, -1.5), (900, 0), (2500, 1.5), (6000, 2), (12000, 2), (20000, 0)], -18, 1.4) * np.interp(np.arange(M.n) / SR, [0, 72.2, 74.8, 75], [1, 1, 0, 0])[:, None]

# ============================================================================ ABRAZO
@piece("mus_abrazo", 70, False, "El abrazo. Todo se resuelve: la caja afina y suena, por única vez, la nota que falta (Fa)")
def _(M, D):
    M.ir = hall(M.rng, 2.6); T = Tempo(66, 66, rng_for("abrT"), rub=.11, drift=.02, marks=((47.5, 2.5, .16), (62, 3, .2))); P = Track(); C = Track(); S = Track(); V = Track(); B = Track(); CB = Track()
    F = (41, 48, [57, 60, 67]); FO = (29, 41, [48, 57, 60]); BF = (41, 50, [58, 62, 65]); C7S = (36, 43, [53, 58, 62])
    S.add(0, 6.2, [53, 57, 60], 34).add(6, 6.2, [50, 53, 58], 38); P.add(3, 3, 60, 30).add(4.5, 3, 69, 32).add(9, 3, 62, 28).add(10.5, 2, 67, 30); CB.add(0, 6, 45, 40).add(6, 6, 46, 40)
    P.line(12, MOTIF, 46); seq = [FA, AMC, BB6, C7S]; [lh(P, 12 + 3 * i, c, 32, "arpegio") for i, c in enumerate(seq)]
    C.line(12, [(0, 3, 45), (3, 3, 48), (6, 3, 50), (9, 3, 55)], 56)
    C.line(24, ANSWER, 78, -12); seq2 = [DM9, FA, BBM7, C7S]; [lh(P, 24 + 3 * i, c, 36, "arpegio") for i, c in enumerate(seq2)]
    B.line(24, [(2, 1, 84), (5, 1, 81), (8, 1, 79), (9.5, 1, 82), (10.5, 1, 84)], 44)
    # Última vez: todos juntos. Compás 39: el motivo; 48: Fa.
    for k, (tr, v, o) in enumerate(((V, 74, 0), (V, 54, 12), (P, 58, 0), (B, 50, 12), (C, 86, -12))): tr.line(39, MOTIF, v, o)
    seq3 = [FA, AMC, GM9]; P.add(36, 3, [34, 46], 34).add(37, 2, 58, 28).add(38, 1, 62, 30); C.line(36, [(0, 1.5, 58), (1.5, .5, 60), (2, 1, 62)], 74); V.add(36, 3.1, [62, 70], 56)
    [lh(P, 39 + 3 * i, c, 40, "arpegio") for i, c in enumerate(seq3)]
    for i, c in enumerate(seq + seq2): pad(S, 12 + 3 * i, 3, c, 44 + 2 * i); CB.add(12 + 3 * i, 3, max(c[0], 33), 50 + 2 * i)
    pad(S, 36, 3, (34, 46, [53, 58, 62]), 60); [pad(S, 39 + 3 * i, 3, c, 62) for i, c in enumerate(seq3)]; [CB.add(36 + 3 * i, 3, m, 62) for i, m in enumerate((34, 45, 48, 36))]
    S.add(48, 6.2, [53, 57, 60, 69], 50).add(54, 3.1, [53, 58, 62, 70], 54).add(57, 9, [53, 57, 60, 69], 48); CB.add(48, 6.2, 41, 52).add(54, 3, 41, 54).add(57, 9, 41, 50)
    V.add(48.12, 6, [65, 77], 108).add(54, 3, 65, 56).add(57, 8, 65, 48); C.line(48.12, [(0, 5.8, 53), (6, 1.5, 53), (7.5, 1.5, 55), (9, 8, 53)], 84)
    P.add(48.12, 6, 65, 74).add(48.12, 6, 77, 56).add(48.12, 6, [41, 48], 34).add(49.5, 4, 57, 32).add(50.5, 4, 60, 34).add(51.5, 3, 69, 36).add(54, 3, [41, 50, 58], 32).add(55, 2, 62, 32).add(57, 6, [41, 48, 57], 32)
    B.add(48.14, 3, 77, 56).add(51, 1, 84, 34).add(52, 1, 81, 34).add(58.5, 1.5, 79, 38).add(60.3, 4, 77, 40); P.add(60.3, 6, 65, 46).add(60.3, 6, 41, 24)
    M.add(felt_piano(P, T, D, "abrP", [0, 3, 6, 9] + [12 + 3 * i for i in range(13)] + [54, 57, 72], -.6), -20, .32, "piano")
    M.add(cello(C, T, D, "abrC", vib=14, slide=.08), -21, .34, "chelo")
    cc = [(0, .15), (5, .5), (12, .4), (24, .6), (36, .8), (46, .85), (47.6, .55), (48.6, .95), (52, .9), (58, .6), (63, .35), (66, 0), (76, 0)]
    M.add(strings(S, T, D, "abrS", cc), -23, .45, "cuerda"); M.add(strings(V, T, D, "abrV", cc, prog=STR, dark=.5), -24.5, .5, "violines"); M.add(strings(CB, T, D, "abrB", cc, prog=CBASS), -26, .25, "bajo")
    M.add(musicbox(B, T, D, "abrX", 0.0), -26, .45, "caja AFINADA")
    N = Track().line(0, [(48.12, 5.6, 65)], 90).add(57, 5, 65, 62); M.add(cello(N, T, D, "abrN", vib=17), -23, .5, "la nota que faltaba (viola aguda del chelo)")
    return M.out([(20, -16), (55, -2), (200, 0), (350, -1.5), (900, 0), (2500, 1), (6000, 1.5), (12000, 2), (20000, 0)], -19, 1.5) * np.interp(np.arange(M.n) / SR, [0, 66.5, 69.8, 70], [1, 1, 0, 0])[:, None]

# ========================================================================== CRÉDITOS
@piece("mus_creditos", 120, False, "Créditos. Los tres temas se encuentran; la caja se queda sin cuerda antes de la última nota")
def _(M, D):
    T = Tempo(118, 117, rng_for("creT"), rub=.10, marks=((106, 3, .10), (113, 3, .45))); P = Track(); C = Track(); S = Track(); V = Track(); B = Track(); CB = Track(); r = M.rng; n = M.n
    P.line(0, MOTIF, 48).line(12, ANSWER, 52); [lh(P, 3 * i, c, 32) for i, c in enumerate([BBM7, CBB, GM9, CSUS, DM9, FA, BBM7, GM9])]
    # Ray y su madre: canon a un compás entre caja y piano
    P.line(24, MOTIF, 50).line(36, ANSWER, 54); B.line(27, MOTIF, 44, 12).line(39, ANSWER[:7], 46, 12); [lh(P, 24 + 3 * i, c, 33, "arpegio") for i, c in enumerate([DM9, AMC, BB6, CSUS, DM9, FA, BBM7, GM9])]
    C.line(36, [(0, 3, 50), (3, 3, 48), (6, 3, 46), (9, 3, 43)], 54)
    # Joe
    joe = [(0, 1.5, 53), (1.5, .5, 55), (2, 1, 57), (3, 2, 55), (5, 1, 52), (6, 2, 60), (8, 1, 57), (9, 3, 57), (12, 1.5, 58), (13.5, .5, 57), (14, 1, 55), (15, 1.5, 55), (16.5, 1.5, 53), (18, 1.5, 52), (19.5, .5, 50), (20, 1, 52), (21, 3, 49)]
    C.line(48, joe, 84); sb = [BBM7, CBB, AM7, DM9, GM9, EDIM, A7S, A7]
    for i, c in enumerate(sb): lh(P, 48 + 3 * i, c, 36, "arpegio"); pad(S, 48 + 3 * i, 3, c, 50 + 2 * i); CB.add(48 + 3 * i, 3, c[0] + (12 if c[0] < 36 else 0), 56)
    V.line(60, [(0, 3, 70), (3, 3, 70), (6, 3, 69), (9, 3, 73)], 50)
    # Tutti: el motivo de ella en violines, el de él debajo, el del niño encima
    V.line(72, MOTIF, 84).line(72, MOTIF, 70, 12).line(84, ANSWER, 88).line(84, ANSWER, 72, 12); P.line(72, MOTIF, 58, 12).line(84, ANSWER, 60, 12); B.line(75, MOTIF[:5], 46, 12)
    C.line(72, [(0, 2, 50), (2, 1, 53), (3, 2, 52), (5, 1, 48), (6, 2, 50), (8, 1, 53), (9, 3, 52), (12, 2, 57), (14, 1, 53), (15, 3, 52), (18, 2, 50), (20, 1, 46), (21, 3, 43)], 88)
    for i, c in enumerate([DM9, AMC, BB6, CSUS, DM9, FA, BBM7, GM9]): lh(P, 72 + 3 * i, c, 44, "arpegio"); pad(S, 72 + 3 * i, 3, c, 66); CB.add(72 + 3 * i, 3, c[0] + (12 if c[0] < 36 else 0), 70)
    # Se vacía
    P.add(96, 3, [34, 46], 32).add(97, 2, 62, 28).add(98, 1, 69, 28).add(99, 3, [36, 43], 28).add(100, 2, 64, 26).add(102, 6, 43, 26).add(103, 3, 58, 22).add(104, 3, 62, 22)
    C.line(96, [(0, 3, 53), (3, 3, 52), (6, 3, 50)], 60); pad(S, 96, 3, BBM7, 44); pad(S, 99, 3, CBB, 40); pad(S, 102, 3, GM9, 34)
    B.line(106, [(0, 1.5, 69), (1.5, .5, 72), (2.1, 1, 77), (3.3, 2, 76), (6.0, 1, 72), (8.4, 3, 67)], 50, 12)
    k = np.zeros((n, 2))
    for b in range(72, 96, 3): place(k, pan(drum(r, 55, .4, .5), -.1), float(T(b)), .7 + .3 * (b % 12 == 0)); place(k, pan(drum(r, 57, .25, .4), .1), float(T(b + 2)), .32)
    M.add(felt_piano(P, T, D, "creP", bars(35) + [108, 125], -.3), -20, .33, "piano"); M.add(cello(C, T, D, "creC", vib=15), -21, .35, "chelo")
    cc = [(0, 0), (46, 0), (49, .4), (60, .6), (70, .9), (71.7, .7), (73, .95), (90, 1), (94.5, .7), (96, .5), (102, .3), (105.5, 0), (130, 0)]
    M.add(strings(S, T, D, "creS", cc), -25.5, .5, "cuerda"); M.add(strings(V, T, D, "creV", cc, prog=STR, dark=.3), -19, .5, "violines"); M.add(strings(CB, T, D, "creB", cc, prog=CBASS), -26, .25, "bajo")
    M.add(k, -26, .4, "parche"); x = musicbox(B, T, D, "creX", .8); M.add(x, -25.5, .45, "caja")
    q = np.zeros(n); tk = float(T(104.5)); dt = .15                                        # el mecanismo pierde cuerda
    while tk < float(T(115.4)): place(q, burst(r, n_(.03), 1200, 4500, .0025), tk, r.uniform(.5, 1)); dt *= 1.028; tk += dt
    M.add(pan(q, .1), -46, .3, "mecanismo")
    return M.out([(20, -16), (50, -2), (180, -.5), (350, -1.5), (900, 0), (2500, 1), (6000, 1.5), (12000, 2), (20000, 0)], -26, 1.8) * np.interp(np.arange(n) / SR, [0, 116.5, 119.8, 120], [1, 1, 0, 0])[:, None]

# ==================================================================== IDENT Y GOLPES
def T1(D): return Tempo(int(np.ceil(D)), int(np.ceil(D)), rub=0)
def close_(x, D, a, b=None): return x * np.interp(np.arange(len(x)) / SR, [0, a, D - .03, D], [1, 1, 0, 0])[:, None] ** 1.5

@piece("mus_logo", 6, False, "Ident de T33 Studios: un golpe de metal grave y una respiración", -19)
def _(M, D):
    r = M.rng; g = np.zeros((M.n, 2)); place(g, gong(r, 55, 5.6, 2.6, .92), .62, 1); M.add(g, -20, .4, "metal")
    b = np.zeros(M.n); place(b, breathnoise(r, .75, [(0, "u"), (.7, "h")], [(0, 0), (.5, 1), (.62, 0), (.75, 0)], 1, .1, .1), .03, .7); place(b, breathnoise(r, 2.2, [(0, "h"), (2.2, "u")], [(0, 0), (.25, 1), (2.2, 0)], 1, -.6, .1, hf=.04), 1.9, 1)
    M.add(pan(b, 0), -29, .5, "respiración"); x = felt_piano(Track().add(1.55, 4, 69, 34).add(1.6, 4, 45, 26), T1(D), D, "logoP", [0, 9]); M.add(x, -26, .5, "La")
    return close_(M.out([(20, -10), (60, 0), (300, -1), (2000, 1), (20000, 2)]), D, 3.6)

@piece("stg_descubierto", 2, False, "Te sienten: hierro, racimo y aire aspirado", -14.5)
def _(M, D):
    M.ir = chamber(M.rng, 1.5); r = M.rng; T = T1(3); a = np.zeros((M.n, 2)); place(a, pan(iron(r, 139, .7), .1), .12, 1); place(a, pan(drum(r, 50, .4), 0), .12, 1.2); M.add(a, -17, .3, "golpe")
    x = strings(Track().add(.1, 2, [62, 63, 68, 69, 74], 118), T, D, "desS", [(0, .9), (.3, 1), (.9, .55), (2.2, 0)], prog=TREM); M.add(x, -20, .4, "racimo")
    b = breathnoise(r, .3, [(0, "u"), (.3, "e")], [(0, 0), (.2, 1), (.24, 0), (.3, 0)], 1, .3, .3, hf=.2); y = np.zeros(M.n); place(y, b, 0, 1); M.add(pan(y, 0), -26, .3, "aire")
    return close_(M.out([(20, -8), (60, 0), (900, 0), (3000, -2), (20000, -4)], -16, 2), D, .7)

@piece("stg_revelacion", 6, False, "Lo que no encaja en la foto: marea invertida que se detiene en un semitono", -18)
def _(M, D):
    r = M.rng; T = T1(6); g = np.zeros((M.n, 2)); w = gong(r, 58, 2.6, 1.2, .95)[::-1]; place(g, fade(w, .3, .01), 0, 1); M.add(g, -23, .4, "metal inverso")
    M.add(choir(Track().add(1.2, 4.6, [57, 58, 64], 80), T, D, "revH", [(0, 0), (1.2, .1), (2.6, 1), (3.6, .6), (5.8, 0)], prog=AAH), -25, .7, "coro"); M.add(strings(Track().add(2.55, 3.2, [81, 82], 50).add(2.55, 3.2, [45, 46], 70), T, D, "revS", [(0, .3), (2.6, .9), (4, .6), (5.8, 0)], prog=TREM, dark=1), -27, .6, "semitono")
    M.add(musicbox(Track().add(2.62, 1, 81, 60).add(3.0, 1, 84, 52).add(3.75, 1, 88, 54), T, D, "revX", 2.0), -25, .8, "caja torcida")
    return close_(M.out([(20, -10), (60, -1), (300, 0), (3000, -1), (20000, 0)]), D, 4.2)

@piece("stg_titulo", 8, False, "Título: metal grave y Fa-Mi-Do-Sol en la cuerda; la última nota no llega", -17)
def _(M, D):
    r = M.rng; T = T1(8); g = np.zeros((M.n, 2)); place(g, gong(r, 49, 7.8, 3.4), .05, 1); M.add(g, -20, .4, "metal"); L = [(.1, 1.1, 77), (1.2, 1.4, 76), (2.6, .8, 72), (3.4, 3.4, 67)]
    M.add(strings(Track().line(0, L, 84).line(0, L, 64, -12).add(.1, 2.5, [46, 53, 57], 66).add(2.6, 4.2, [43, 50, 58], 62), T, D, "titS", [(0, .7), (.6, 1), (3.6, .9), (6.8, .1), (8, 0)], prog=STR, dark=.5), -20, .5, "cuerda")
    M.add(cello(Track().line(0, L, 88, -12), T, D, "titC"), -22, .4, "chelo"); M.add(felt_piano(Track().line(0, L, 60).add(.1, 2, [34, 46], 50), T, D, "titP", [0, 2.6, 10]), -24, .4, "piano")
    return close_(M.out([(20, -12), (55, -1), (300, -1.5), (2500, 1), (20000, 1)]), D, 5.6)

@piece("stg_derrota", 7, False, "Derrota: el motivo cae y la cinta se frena; queda un pitido plano en Sol", -18)
def _(M, D):
    r = M.rng; T = T1(7); L = [(.1, .9, 65), (1.0, 1.2, 64), (2.2, .8, 60), (3.0, 3, 55)]
    x = cello(Track().line(0, L, 90, -12), T, D, "derC", vib=8) ; y = 1.5 * felt_piano(Track().line(0, L, 56).add(.1, 3, 38, 50).add(2.2, 4, 31, 46), T, D, "derP", [0, 2.2, 9]); x = x / np.std(x) + y / np.std(y)
    rate = env(M.n, [(0, 1), (2.4, 1), (4.2, .86), (6, .55), (7, .3)]); z = np.stack([varispeed(x[:, i], rate) for i in (0, 1)], 1); z = np.pad(z, ((0, max(0, M.n - len(z))), (0, 0)))[:M.n]; M.add(z, -20, .45, "caída")
    g = np.zeros((M.n, 2)); place(g, gong(r, 43.6, 6.5, 2.5, .85), .08, 1); M.add(g, -23, .4, "metal"); t = t_(M.n); M.add(pan(np.sin(2 * np.pi * 783.99 * t) * env(M.n, [(0, 0), (3, 0), (4.2, 1), (5.6, .6), (6.9, 0), (7, 0)]), 0), -34, .6, "monitor")
    return close_(M.out([(20, -12), (55, -1), (300, -1), (20000, 0)]), D, 5.0)

if __name__ == "__main__":
    flt = sys.argv[1] if len(sys.argv) > 1 else ""
    for k, (fn, D, loop, desc, lu, kw) in REG.items():
        if flt and not __import__("re").search(flt, k): continue
        M = Mix(k, D, loop); y = fn(M, D); assert len(y) == n_(D), (k, len(y), n_(D))
        save_ogg("music/" + k, y, loop, lu, desc, 5.5, "Maqueta de producción: FluidR3 + síntesis; apta para juego, prevista regrabación", kw.get("ceil", -1.5))
