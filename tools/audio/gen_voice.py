"""Voces: boletín de radio, eco, TV y susurros. TTS libre (SVOX Pico, es-ES) + WORLD.

El susurro es genuino: se conserva la envolvente espectral de la frase (el tracto
vocal) y se sustituye toda la excitación por ruido; no queda tono en ningún punto.
"""
import warnings; warnings.filterwarnings("ignore")
import sys
import pyworld as pw
from dsp import *

TTS = os.path.join(WORK, "tts"); os.makedirs(TTS, exist_ok=True)

def say(text, key, speed=100, pitch=100):
    """Texto -> (mono 16 kHz) con Pico es-ES."""
    p = os.path.join(TTS, key + ".wav")
    subprocess.run(["pico2wave", "-l", "es-ES", "-w", p, f'<speed level="{speed}"><pitch level="{pitch}">{text}</pitch></speed>'], check=True)
    x, sr = sf.read(p); assert sr == 16000
    a = np.flatnonzero(np.abs(x) > .01); x = x[max(0, a[0] - 400):a[-1] + 1600]
    q = ndimage.maximum_filter1d(np.abs(x), 321) < .008          # acorta silencios internos a 0,38 s
    keep = np.ones(len(x), bool); i = 0
    while i < len(x):
        if q[i]:
            j = i
            while j < len(x) and q[j]: j += 1
            if j - i > 6000: keep[i + 3000:j - 3000] = False
            i = j
        else: i += 1
    return x[keep]

def world(x, sr=16000):
    x = x.astype(np.float64); f0, t = pw.harvest(x, sr, f0_floor=70, f0_ceil=420, frame_period=5)
    return f0, pw.cheaptrick(x, f0, t, sr), pw.d4c(x, f0, t, sr)

def warp(sp, ratio):
    """Desplaza formantes: ratio < 1 = tracto más largo (hombre)."""
    k = np.arange(sp.shape[1]); src = np.clip(k / ratio, 0, sp.shape[1] - 1)
    i = src.astype(int); j = np.minimum(i + 1, sp.shape[1] - 1); fr = src - i
    L = np.log(sp + 1e-12); return np.exp(L[:, i] * (1 - fr) + L[:, j] * fr)

def restretch(a, factor):
    """Estira temporalmente los fotogramas (lineal en log)."""
    T = len(a); p = np.linspace(0, T - 1, int(T * factor)); i = p.astype(int); j = np.minimum(i + 1, T - 1)
    fr = (p - i)[:, None] if a.ndim == 2 else p - i
    return np.exp(np.log(a[i] + 1e-12) * (1 - fr) + np.log(a[j] + 1e-12) * fr) if a.ndim == 2 else a[i] * (1 - fr) + a[j] * fr

def up(x, sr=16000):
    return signal.resample_poly(x, 441, 160) if sr == 16000 else x

def whisper(rng, text, key, formant=.84, slow_=1.18, speed=92, tension=0.0):
    """Susurro a 44.1 kHz: envolvente de Pico, excitación 100 % ruido."""
    f0, sp, ap = world(say(text, key, speed))
    sp = restretch(warp(sp, formant), slow_)
    T = sp.shape[0]; n = int(T * .005 * SR); fb = np.linspace(0, 8000, sp.shape[1])
    # Al susurrar, F1 sube ligeramente, cae el grave y se ensancha el agudo.
    tilt = db(np.interp(fb, [0, 150, 450, 900, 2500, 5000, 8000], [-36, -28, -13, -3, 7, 10, 10]))
    M = np.sqrt(sp) * tilt[None]
    e = np.sqrt((M ** 2).mean(1)); ref = np.percentile(e, 92)
    lift = (np.maximum(e, ref * 1e-3) / ref) ** -.38        # iguala vocales y consonantes como en un susurro real
    M = M * np.clip(lift, .3, 5)[:, None] * (np.clip(e / ref, 0, 1) ** .12)[:, None]
    x = rng.standard_normal(n)
    tf = np.arange(T) * .005
    def H(t, f):
        ti = np.interp(t, tf, np.arange(T)); i = ti.astype(int); fi = np.minimum(f, 7900) / 8000 * (M.shape[1] - 1); k = fi.astype(int)
        fr = fi - k; m = M[i][:, k] * (1 - fr) + M[i][:, np.minimum(k + 1, M.shape[1] - 1)] * fr
        ext = np.where(f > 7000, db(-(f - 7000) / 700), 1)[None]  # continúa la caída por encima de los 8 kHz de Pico
        return m * ext
    y = tvfilter(x, H, 128, 768)
    return norm(hp(y, 160))

def babble(rng, text, key, formant=.86, pitch=.62, slow_=1.0, vib=0.0):
    """Voz con tono modificada (locutor grave)."""
    f0, sp, ap = world(say(text, key, 96)); T = len(f0)
    f = f0 * pitch; m = np.median(f[f > 0]); f = np.where(f > 0, m * (np.maximum(f, 1) / m) ** .8, 0)
    y = pw.synthesize(np.ascontiguousarray(f), np.ascontiguousarray(warp(sp, formant)), np.ascontiguousarray(ap), 16000, 5.0)
    return norm(up(y))

WH = [("voz_01", "Siempre fuiste débil, Joe."), ("voz_02", "¿Y Tom? ¿También fue por él?"), ("voz_03", "Te gusta el silencio ahora."),
      ("voz_04", "Cuando todo se cae, tú te escondes."), ("voz_05", "Tú cerraste. Tú giraste la llave."), ("voz_06", "Ella soltó tu mano."),
      ("voz_07", "Llegaste borracho."), ("voz_08", "¿Me matarás? Ya lo intentaste."), ("voz_09", "No estuviste ahí."), ("voz_10", "Joe..."),
      ("voz_11", "No mires atrás."), ("voz_12", "Mentiroso.")]
SPOKEN = {"Joe": "Yóu"}         # Pico es-ES leería «Joe» a la española

def spoken(t):
    for a, b in SPOKEN.items(): t = t.replace(a, b)
    return t

def head_space(rng, y, wide=1.0):
    """Doblaje espacial: voz cercana + dos sombras desplazadas y desafinadas en tiempo."""
    n = len(y) + n_(.9); o = np.zeros((n, 2))
    place(o, pan(y, rng.choice([-1, 1]) * .25), .02, 1)
    for s, d, g, r in ((-1, .013, .5, .985), (1, .021, .45, 1.017), (-1, .19, .16, .97), (1, .27, .13, 1.03)):
        v = varispeed(y, r); w = lp(v, 5200, 1)
        place(o, np.stack([w * (s < 0) + .18 * lp(w, 1500) * (s > 0), w * (s > 0) + .18 * lp(w, 1500) * (s < 0)], 1), .02 + d, g * wide)
    ir = make_ir(rng, .5, .4, .25, .008, .5, 6, .012)
    return o + .10 * convolve(o, ir)[:n]

def radio_fx(rng, x, lo=420, hi=2700, drive=3.5, fade_rate=.35, noise_db=-20, het=True):
    """Receptor AM: banda estrecha, saturación, desvanecimientos, estática y heterodino."""
    n = len(x); y = bp(fft_eq(x, [(20, 0), (600, 0), (1500, 9), (3000, 12), (20000, 12)], False), lo, hi, 3); y = sat(glue(norm(y), -18, 4, 25) * drive, 1); y = bp(y, lo * .9, hi * 1.15, 2)
    fd = slow(rng, n, fade_rate, .45, 1) * slow(rng, n, 2.2, .8, 1)
    st = bp(noise(rng, n, -.3), 300, 4200) * (1.25 - fd) * 1.4
    cr = grains(rng, n, rng.random(int(n / SR * 5)) * n / SR, (700, 4000), (.0005, .004), (.05, .8), 2)
    t = t_(n); w = np.sin(2 * np.pi * np.cumsum(1480 + 60 * slow(rng, n, .3, -1, 1)) / SR) * slow(rng, n, .5, 0, 1, 3) if het else 0
    y = y / np.sqrt(np.mean(y[np.abs(y) > .1 * np.abs(y).max()] ** 2)) * .3
    return norm(limit(y * fd + db(noise_db) * st + .1 * cr + .012 * w, -1))

def main(flt=""):
    if flt in "radio_boletin":
        rng = rng_for("radio_boletin"); y = np.zeros(n_(26)); t = 1.7
        n = n_(1.0); tt = t_(n)          # señal de atención: dos tonos, cansados
        for k, f in enumerate((853, 853)): place(y, .32 * (np.sin(2 * np.pi * f * t_(n_(.38))) + np.sin(2 * np.pi * 960 * t_(n_(.38)))) * env(n_(.38), [(0, 0), (.01, 1), (.36, 1), (.38, 0)]), .35 + k * .55, .7)
        lines = [("Interrumpimos la programación.", .42), ("Boletín de emergencia.", .62),
                 ("El doctor Pe, I griega, confirma la existencia de una cura definitiva contra la epidemia.", .6),
                 ("Repetimos. La cura existe.", .75), ("La cura no se suministrará a cualquiera.", .55),
                 ("No se hagan ilusiones, de ser los afortunados.", .3)]
        for k, (s, gap) in enumerate(lines):
            v = babble(rng, s, f"bol{k}", .9, .66); place(y, v, t, .8); t += len(v) / SR + gap
        tot = t + 1.9; y = y[:n_(tot)]
        r = np.ones(len(y)); a = n_(t - 2.0); r[a:] = np.interp(np.arange(len(y) - a) / SR, [0, .9, 1.8, 3], [1, .93, .62, .3])   # pilas
        y = varispeed(y, r); z = radio_fx(rng, y, noise_db=-24)
        e = env(len(z), [(0, 0), (.08, 1), (t - .9, 1), (len(z) / SR - .7, .32), (len(z) / SR - .1, .1), (len(z) / SR, 0)])
        save_wav("voice/radio_boletin", z * e, "Boletín automático de emergencia por radio AM; la señal muere con las pilas", -4, "TTS SVOX Pico tratado; diegéticamente es un sistema automático. Regrabable", fin=.02, fout=.1)
    if flt in "radio_eco":
        rng = rng_for("radio_eco"); y = np.zeros(n_(8)); t = .7
        for k, (s, gap) in enumerate((("La cura existe.", 1.15), ("Pero, no es para todos.", .3))):
            v = babble(rng, s, f"eco{k}", .9, .62); place(y, v, t, 1); t += len(v) / SR * 1 + gap
        y = y[:n_(t + 1.7)]; z = radio_fx(rng, y, 480, 2100, 2.5, .6, -27)
        w = convolve(z, make_ir(rng, 1.8, 1.4, .6, .03, 1.8, 6, .05)).mean(1)[:len(z)]
        z = lp(.35 * z + .8 * norm(w), 2300, 1) * env(len(z), [(0, 0), (.6, 1), (len(z) / SR - 1.6, 1), (len(z) / SR, 0)])
        save_wav("voice/radio_eco", z, "La radio recordada: lejana, dentro de la cabeza de Joe", -7, "TTS tratado", fin=.05, fout=.2)
    if flt in "tv_noticias":
        rng = rng_for("tv_noticias"); y = np.zeros(n_(14)); t = .15
        for k, s in enumerate(["Las autoridades insisten en que la población permanezca en sus casas.", "Las imágenes que verán a continuación pueden herir su sensibilidad.", "Se recomienda no abrir la puerta a nadie, ni siquiera a sus familiares."]):
            v = babble(rng, s, f"tv{k}", .95 if k != 1 else .84, .92 if k != 1 else .6); place(y, v, t, 1); t += len(v) / SR + .22
        y = y[:n_(min(t + .3, 12.6))]; n = len(y)
        z = lp(bp(y, 170, 1500, 2), 900, 2) + .02 * bp(noise(rng, n), 200, 3000) + .004 * np.sin(2 * np.pi * 100 * t_(n))
        w = convolve(z, make_ir(rng, .7, .5, .25, .01, .7, 8, .02)).mean(1)[:n]
        save_wav("voice/tv_noticias", glue(norm(z + .5 * norm(w) * np.abs(z).max()), -22, 2) * env(n, [(0, 0), (.25, 1), (n / SR - .5, 1), (n / SR, 0)]), "Murmullo de telediario tras la pared", -8, "TTS tratado", fin=.05, fout=.2)
    for i, (k, s) in enumerate(WH):
        if flt and flt not in k: continue
        rng = rng_for(k); fm = [.80, .84, .82, .81, .83, .86, .82, .78, .84, .84, .82, .80][i]
        y = whisper(rng, spoken(s), k, fm, 1.32 if k == "voz_10" else 1.16 + .04 * (i % 3), 90)
        o = head_space(rng, fade(y, .004, .05)); o = fft_eq(o, [(20, -30), (120, -14), (250, 0), (2600, 0), (4200, -1.5), (6500, -3), (9000, -4), (20000, -14)], False)
        o = fade(o[:np.flatnonzero(np.abs(o).max(1) > db(-55) * np.abs(o).max())[-1] + 2000], .004, .12)
        o = o * db(-6) / np.abs(o).max(); r = rng_for(k + "d")
        p = os.path.join(OUT, "voice", k + ".wav"); os.makedirs(os.path.dirname(p), exist_ok=True)
        sf.write(p, o + (r.random(o.shape) - r.random(o.shape)) / 32768, SR, subtype="PCM_16")
        _m(k, s); print("voice/" + k, f"{len(o)/SR:.2f}s", flush=True)

def _m(k, s):
    import dsp; dsp._meta(f"voice/{k}.wav", False, f"Susurro interior: «{s}»", "TTS SVOX Pico convertido en susurro (WORLD); estéreo: reproducir 2D. Sustituir por el actor de Joe susurrando")

if __name__ == "__main__": main(sys.argv[1] if len(sys.argv) > 1 else "")
