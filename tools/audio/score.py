"""Motor de partitura: notas -> MIDI humanizado -> FluidR3 (MIT) + síntesis propia -> mezcla.

Los tiempos se escriben en pulsos; el mapa de tempo (rubato) los pasa a segundos.
"""
import mido
from dsp import *
from gen_sfx import thump, burst, breathnoise, stickslip

SF2 = os.environ.get("AUSENCIA_SF2", "/usr/share/sounds/sf2/FluidR3_GM.sf2")
PIANO, CELLO, CBASS, STR, SLOWSTR, TREM, PIZZ, AAH, OOH, VIOLA, VIOLIN = 0, 42, 43, 48, 49, 44, 45, 52, 53, 41, 40

# --------------------------------------------------------- EL MOTIVO DE ELISABETH
# La4 Do5 Fa5 | Mi5 Do5 | Sol4 | (Fa4 AUSENTE). 3/4. Grados 3-5-8-7-5-2-(1) de Fa mayor.
MOTIF = [(0, 1.5, 69), (1.5, .5, 72), (2, 1, 77), (3, 2, 76), (5, 1, 72), (6, 3, 67)]
MISSING = (9, 3, 65)            # solo existe en mus_abrazo
ANSWER = [(0, 1.5, 69), (1.5, .5, 72), (2, 1, 81), (3, 2, 79), (5, 1, 76), (6, 1.5, 74), (7.5, .5, 72), (8, 4, 67)]


class Tempo:
    """Mapa pulso -> segundo con rubato de frase, normalizado a `total` s."""
    def __init__(s, beats, total, rng=None, phrase=12, rub=.09, drift=.015, marks=()):
        r = 64; b = np.arange(beats * r) / r
        d = np.ones(len(b))
        if rub:
            p = (b % phrase) / phrase
            d += rub * (np.exp(-((p - .97) / .09) ** 2) + .5 * np.exp(-((p - .0) / .06) ** 2) - .35 * np.exp(-((p - .5) / .22) ** 2))
        if rng is not None and drift: d += drift * np.interp(b, np.arange(0, beats + 2, 2), rng.standard_normal(beats // 2 + 1 + (beats % 2 > 0))[:len(np.arange(0, beats + 2, 2))])
        for at, w, a in marks: d += a * np.exp(-((b - at) / w) ** 2)
        s.sec = np.concatenate([[0], np.cumsum(d)]); s.sec *= total / s.sec[-1]; s.b = np.arange(len(s.sec)) / r; s.total = total
        s.k = s.sec[-1] / beats
    def anchor(s, pts):
        """Fija pulsos a segundos exactos (sincronía con cinemática) sin perder el rubato."""
        b = [0] + [p[0] for p in pts] + [s.b[-1]]; t = [0] + [p[1] for p in pts] + [s.total]
        s.sec = np.interp(s.sec, np.interp(b, s.b, s.sec), t); return s
    def __call__(s, b):
        b = np.asarray(b, float); return np.interp(b, s.b, s.sec) + np.maximum(b - s.b[-1], 0) * s.k


class Track:
    def __init__(s): s.n = []
    def add(s, b, d, m, v=50):
        for x in np.atleast_1d(m): s.n.append((b, d, int(x), v))
        return s
    def line(s, at, notes, v=50, tr=0, stretch=1.0, shape=.18):
        """Frase con arco dinámico: crece hacia la nota más aguda y se retira."""
        hi = max(n[2] for n in notes); top = next(n[0] for n in notes if n[2] == hi); L = max(n[0] for n in notes) + 1e-9
        for b, d, m in notes:
            c = 1 - abs(b - top) / max(L, 1) ; s.add(at + b * stretch, d * stretch, m + tr, v * (1 - shape + 1.6 * shape * c))
        return s


# Calibración medida (dB RMS a velocidad 50, nota a nota): FluidR3 salta hasta 11 dB entre
# zonas de muestra y eso rompe el fraseo. Se corrige la velocidad (ley v^2 => 40 log).
_P = [-41]*3+[-44]*8+[-43,-42,-43,-43,-41]+[-42]*6+[-43,-40,-40,-41,-41,-42,-43,-43,-43,-41,-41,-42,-42,-46,-47,-47,-48,-43,-43,-43,-44,-46,-47,-47,-48,-53,-54,-54,-55,-53,-53,-54,-54,-55,-56,-53,-54,-55,-56,-57,-58,-56,-57,-57,-58,-68,-70]
_C = [-38]*6+[-37,-38,-38,-38]+[-36]*6+[-39,-39,-38,-36,-36,-36,-38,-38,-38,-37,-37,-37,-39,-39,-39,-37,-37,-37,-38,-38,-38,-40,-40,-40]
CAL = {PIANO: (28, _P, lambda m: np.interp(m, [28, 48, 67, 84, 96], [-42.5, -42, -44, -46.5, -50])), CELLO: (33, _C, lambda m: -37.5)}
def calibrate(prog, m, v):
    if prog not in CAL: return v
    lo, tab, tgt = CAL[prog]; i = int(np.clip(m - lo, 0, len(tab) - 1)); return v * 10 ** ((float(tgt(m)) - tab[i]) / 40)


def fluid(track, tempo, prog, total, tail=6, rng=None, human=.011, vhum=.07, pedal=None, expr=None, bend=0.0, cc=None, gain=.6, key="x"):
    """Renderiza una pista con FluidR3 sin reverb ni chorus. Devuelve estéreo total+tail."""
    rng = rng or rng_for(key); ev = []; T = lambda x: int(max(0, round(x * 2000)))
    ped = tempo(np.array(sorted(pedal))) if pedal is not None else None
    ns = sorted(track.n)
    for i, (b, d, m, v) in enumerate(ns):
        t0 = float(tempo(b)) + rng.normal(0, human); t1 = float(tempo(b + d))
        if ped is not None:
            j = np.searchsorted(ped, t0 + .1); t1 = max(t1, (ped[j] if j < len(ped) else total) + .10)
        else: t1 -= .01
        t0 = max(t0, 0.002); vv = int(np.clip(calibrate(prog, m, v) * (1 + rng.normal(0, vhum)), 6, 122))
        ev.append((T(t0), 1, mido.Message("note_on", note=m, velocity=vv))); ev.append((T(max(t1, t0 + .06)), 0, mido.Message("note_off", note=m)))
        if expr:      # arco por nota: ataque, plenitud, retirada + vibrato que tarda en llegar
            L = t1 - t0; nxt = ns[i + 1] if i + 1 < len(ns) else None; prev = ns[i - 1] if i else None
            leg_in = prev and abs(float(tempo(prev[0] + prev[1])) - t0) < .15; leg_out = nxt and abs(float(tempo(nxt[0])) - t1) < .15
            vr = rng.uniform(4.8, 5.6); dep = expr.get("vib", 13) * rng.uniform(.8, 1.2); sl = expr.get("slide", .07) if leg_in and prev[2] != m else 0
            for t in np.arange(0, L, .018):
                p = t / max(L, .01)
                a = np.interp(t, [0, .22, max(.3, L * .55), max(.32, L)], [.78 if leg_in else .30, .95, 1.0, .74 if leg_out else .28])
                ev.append((T(t0 + t), 2, mido.Message("control_change", control=11, value=int(np.clip(expr.get("lev", 112) * a, 1, 127)))))
                c = dep * np.clip((t - .3) / .5, 0, 1) * np.sin(2 * np.pi * vr * t + .3 * np.sin(3 * t)) * (1 - .4 * p)
                if sl and t < sl * 2: c += np.clip((prev[2] - m), -2, 2) * 38 * np.exp(-t / (sl * .5))
                ev.append((T(t0 + t), 2, mido.Message("pitchwheel", pitch=int(np.clip((c + bend) / 200 * 8192, -8191, 8191)))))
    if not expr and bend: ev.append((0, 0, mido.Message("pitchwheel", pitch=int(bend / 200 * 8192))))
    if cc is not None:       # curva de expresión global: puntos (pulso, 0..1)
        p = np.array(cc, float); tb = tempo(p[:, 0])
        for t in np.arange(0, total + tail, .04): ev.append((T(t), 0, mido.Message("control_change", control=11, value=int(np.clip(127 * np.interp(t, tb, p[:, 1]), 0, 127)))))
    ev.append((T(total + tail), 3, mido.Message("control_change", control=3, value=0)))
    ev.sort(key=lambda e: (e[0], e[1]))
    mf = mido.MidiFile(ticks_per_beat=1000); tr = mido.MidiTrack(); mf.tracks.append(tr); tr.append(mido.Message("program_change", program=prog))
    last = 0
    for t, _, m in ev: tr.append(m.copy(time=t - last)); last = t
    mp = os.path.join(WORK, f"{key}.mid"); wp = os.path.join(WORK, f"{key}_f.wav"); mf.save(mp)
    subprocess.run(["fluidsynth", "-ni", "-q", "-R", "0", "-C", "0", "-g", str(gain), "-r", str(SR), "-T", "wav", "-O", "float", "-F", wp, SF2, mp], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    x, _ = sf.read(wp, always_2d=True); os.remove(wp); n = n_(total + tail)
    return (np.pad(x, ((0, max(0, n - len(x))), (0, 0)))[:n]).astype(float)


# ------------------------------------------------------------ mezcla
class Mix:
    """Suma de stems con envío a reverb. loop=True pliega las colas sobre el inicio."""
    def __init__(s, name, total, loop, ir=None):
        s.name, s.total, s.loop = name, total, loop; s.n = n_(total); s.rng = rng_for(name + "_mix")
        s.dry = np.zeros((s.n, 2)); s.wet = np.zeros((s.n, 2)); s.ir = ir if ir is not None else hall(s.rng); s.log = []
    def ring(s, x):
        if x.ndim == 1: x = np.stack([x, x], 1)
        y = np.zeros((s.n, 2)); place(y, x, 0, 1, s.loop) if len(x) != s.n else y.__iadd__(x); return y
    def add(s, x, level, send=.3, name=""):
        """level: dBFS del RMS (p95, ventanas de 400 ms). send: proporción de reverb."""
        y = s.ring(x); m = np.sqrt(np.maximum(smooth(np.mean(y ** 2, 1), 5, "wrap")[::441], 0)); k = 40
        r = np.sqrt(np.convolve(m ** 2, np.ones(k) / k, "same")); p = np.percentile(r[r > r.max() * .05], 90)
        y *= db(level) / p; s.dry += y; s.wet += y * send; s.log.append((name, level)); return y
    def out(s, eq=None, glue_db=-20, ratio=1.7, wow_ms=0):
        w = convolve(s.wet, s.ir, True) if s.loop else convolve(s.wet, s.ir)[:s.n]
        w = fft_eq(w, [(20, -24), (120, -8), (260, 0), (3000, 0), (7000, -6), (20000, -14)], s.loop)
        y = s.dry + w
        if eq: y = fft_eq(y, eq, s.loop)
        if wow_ms: y = wow(y, s.rng, wow_ms)
        return glue(y, glue_db, ratio, 180, s.loop)

def hall(rng, rt=2.9, dark=-1.0): return make_ir(rng, rt * 1.15, rt, rt * .42, .028, rt * 1.1, 10, .05, .95, dark)
def chamber(rng, rt=1.3): return make_ir(rng, rt * 1.1, rt, rt * .5, .012, rt * 1.2, 10, .025, .9, -.8)


# ------------------------------------------------------ cadena por instrumento
def felt_piano(track, tempo, total, key, pedal, soft=0.0, loop=False, **kw):
    """Piano con fieltro: FluidR3 oscurecido + macillo, mecánica y cinta."""
    x = fluid(track, tempo, PIANO, total, pedal=pedal, key=key, **kw); r = rng_for(key + "felt")
    s = soft; x = fft_eq(x, [(20, -14), (70, -3), (160, 1), (420, 0), (900, -2 - s), (2000, -7 - 2 * s), (4000, -15 - 3 * s), (9000, -27), (20000, -42)], False)
    ref = np.percentile(np.abs(x), 99.5); h = np.zeros(len(x))
    for b, d, m, v in track.n:
        t = float(tempo(b)); place(h, burst(r, n_(.09), 170, 950, .011, .003) + .5 * burst(r, n_(.09), 60, 200, .02, .004), t, .16 * (v / 60) * r.uniform(.6, 1.2))
    for p in (pedal or [])[::1]:
        if r.random() < .5: place(h, burst(r, n_(.2), 50, 260, .04, .01), float(tempo(p)) + .05, .05)
    h *= ref; x += pan(h, .05)
    return sat(x / (ref * 4 + 1e-9), .8) * ref * 4

def bow_noise(x, rng, amt=.03):
    e = smooth(np.abs(x).mean(1), 25); n = bp(rng.standard_normal(len(x)), 1400, 5200) * (.6 + .4 * slow(rng, len(x), 18))
    return x + (amt * n * e)[:, None]

def cello(track, tempo, total, key, vib=13, lev=112, slide=.07, dark=0.0, double=True, **kw):
    """Violonchelo solo: portamento, vibrato tardío, arco; segunda toma como sombra."""
    a = fluid(track, tempo, CELLO, total, expr=dict(vib=vib, lev=lev, slide=slide), human=.014, key=key + "A", bend=-2, **kw)
    if double: b = fluid(track, tempo, CELLO, total, expr=dict(vib=vib * .8, lev=lev * .8, slide=slide), human=.02, key=key + "B", bend=4, **kw); x = np.stack([a[:, 0] + .42 * b[:, 1], a[:, 1] * .92 + .30 * b[:, 0]], 1)
    else: x = a
    x = bow_noise(x, rng_for(key + "bow"), .05)
    return fft_eq(x, [(20, -20), (60, -2), (110, 1), (240, 1.5), (500, 0), (1100, -1 - dark), (2300, -3.5 - dark), (3600, -6 - 2 * dark), (7000, -8 - 2 * dark), (20000, -22)], False)

def strings(track, tempo, total, key, cc, prog=SLOWSTR, dark=0.0, **kw):
    """Cuerda de conjunto: dos secciones desafinadas y abiertas, con sordina."""
    a = fluid(track, tempo, prog, total, cc=cc, bend=-6, human=.02, key=key + "A", **kw); b = fluid(track, tempo, SLOWSTR if prog == STR else STR if prog == SLOWSTR else prog, total, cc=cc, bend=7, human=.03, key=key + "B", **kw)
    x = np.stack([a[:, 0] + .5 * b[:, 0], .5 * a[:, 1] + b[:, 1]], 1)
    return fft_eq(x, [(20, -24), (80, -4), (200, 0), (900, 0), (1800, -1 - dark), (3200, -4 - 2 * dark), (6000, -5 - 3 * dark), (12000, -10 - 3 * dark), (20000, -22)], False)

def choir(track, tempo, total, key, cc, prog=OOH):
    x = fluid(track, tempo, prog, total, cc=cc, human=.03, key=key)
    return fft_eq(x, [(20, -30), (150, -6), (300, 0), (900, 0), (2000, -5), (4000, -13), (9000, -26), (20000, -40)], False)

def musicbox(track, tempo, total, key, broken=1.0, dark=0.0, motor=.0, tail=6):
    """Caja de música rota de Ray: púas modales, cada una con su desafinación fija."""
    r = rng_for(key); n = n_(total + tail); y = np.zeros((n, 2)); det = {}
    q = rng_for("cajamusica"); off = {m: q.normal(0, 17) for m in range(40, 120)}      # cents, iguales en toda la obra
    for b, d, m, v in track.n:
        c = off[m] * broken + (-14 * broken); t = float(tempo(b)) + r.normal(0, .010 + .016 * broken); f = midi(m + c / 100); g = (v / 60) ** 1.3 * (1 + .25 * broken * r.normal())
        k = n_(3.0); dec = 1.25 * (440 / f) ** .45
        s = modal(k, f * np.array([1, 2.003, 3.01, 6.267, 9.1]), dec * np.array([1, .45, .22, .09, .04]), [1, .13, .06, .16, .05], r, .0009)
        s += .10 * burst(r, k, 1400, 4200, .004) + .07 * modal(k, [410, 690, 1130], [.05, .035, .02], [1, .7, .4], r)   # púa y caja de madera
        place(y, pan(s, .25 * np.sin(m)), max(t, 0), g * .3)
    if motor:
        tk = np.zeros(n)
        for t in np.arange(0, total, .137): place(tk, burst(r, n_(.02), 1500, 5000, .002), t + r.normal(0, .006), r.uniform(.3, 1))
        y += motor * pan(tk, .1)
    return fft_eq(y, [(20, -40), (250, -8), (500, 0), (2500, 0), (4000, -3 - dark), (7000, -5 - 2 * dark), (14000, -12), (20000, -20)], False)

def bowed_metal(rng, total, f0, ratios=(1, 2.01, 2.76, 3.97, 5.4, 6.86), dec=.75, rate=.16, rough=.25, n=None):
    """Metal frotado: parciales inarmónicos que respiran por separado. Circular."""
    n = n or n_(total); D = n / SR; t = t_(n); o = np.zeros((n, 2))
    for i, r in enumerate(ratios):
        for c in (0, 1):
            f = round(f0 * r * (1 + rng.normal(0, .0011)) * D) / D; a = dec ** (i * 1.6) * slow(rng, n, rate * (1 + .3 * i), .08, 1, 1.5)
            g = noise(rng, n, -2, .4, 9); am = 1 + rough * g * .5
            o[:, c] += a * am * np.sin(2 * np.pi * f * t + .35 * noise(rng, n, -2, .1, .8) + rng.random() * 6.28)
    return o / np.std(o)

def paulstretch(x, factor, rng, win=.35, total=None):
    """Estiramiento espectral de fase aleatoria: convierte el motivo en niebla."""
    w = n_(win) // 2 * 2; h = w // 2; W = np.sin(np.pi * (np.arange(w) + .5) / w) ** 1
    if x.ndim == 1: x = np.stack([x, x], 1)
    x = np.pad(x, ((h, w * 2), (0, 0))); N = int((len(x) - w * 2) * factor); k = N // h; o = np.zeros((N + w * 2, 2))
    for i in range(k):
        p = int(i * h / factor); S = np.fft.rfft(x[p:p + w] * W[:, None], axis=0); ph = np.exp(2j * np.pi * rng.random((S.shape[0], 1))) * np.exp(1j * rng.normal(0, .5, S.shape))
        o[i * h:i * h + w] += np.fft.irfft(np.abs(S) * ph, w, axis=0) * W[:, None]
    return o[:N] if total is None else np.pad(o, ((0, max(0, n_(total) - len(o))), (0, 0)))[:n_(total)]

# --------------------------------------------------------------- percusión
def drum(rng, f=58, dec=.32, skin=1.0, dur=1.6):
    """Parche grave de marco: modos de membrana + piel."""
    n = n_(dur); y = modal(n, f * np.array([1, 1.59, 2.14, 2.65, 3.5]), dec * np.array([1, .6, .42, .3, .2]), [1, .6, .4, .25, .15], rng, .002)
    return y + .8 * thump(rng, n, f * 2, f, dec * .5, .03) + skin * .32 * burst(rng, n, 180, 1600, .018, .001)

def iron(rng, f=196, dec=.5, dur=2.0):
    """Barra de Joe convertida en percusión."""
    n = n_(dur); b = f * BAR[:5] * rng.uniform(.99, 1.01, 5)
    return modal(n, b, dec * np.array([1, .7, .4, .22, .12]), [.6, 1, .5, .25, .1], rng) + .4 * burst(rng, n, 600, 3500, .006) + .5 * thump(rng, n, 160, 80, .04)

def gong(rng, f=49, dur=7, dec=3.0, bright=1.0):
    """Metal grave suspendido: ataque blando, batidos lentos, florece."""
    n = n_(dur); o = np.zeros((n, 2)); t = t_(n); R = np.array([1, 1.483, 1.932, 2.546, 2.63, 3.39, 4.18, 5.07, 6.2, 7.6])
    for i, r in enumerate(R):
        for c in (0, 1):
            f1 = f * r * (1 + rng.normal(0, .002)); d = dec / (1 + .33 * i); bl = 1 - np.exp(-t / (.004 + .035 * i))
            o[:, c] += np.exp(-.32 * i) * bright ** i * np.exp(-t / d) * bl * (np.sin(2 * np.pi * f1 * t) + .7 * np.sin(2 * np.pi * (f1 + .5 + .3 * i) * t + 1))
    o += pan(.7 * thump(rng, n, f * 2, f, .2, .04) + .12 * burst(rng, n, 200, 1800, .02, .002), 0)
    return np.stack([tailfade(o[:, 0]), tailfade(o[:, 1])], 1)

def swell_rev(x): return x[::-1].copy()
