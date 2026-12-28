"""AUSENCIA - The Last Hope :: núcleo DSP compartido (T33 Studios).

Todo el audio del juego sale de estas primitivas. Regla de oro para los bucles:
todas las operaciones son CIRCULARES (ruido periódico por FFT, eventos sumados
módulo N, convolución circular, limitador con bordes envueltos), de modo que el
punto de bucle no existe como discontinuidad.
"""
import os, json, subprocess, tempfile
import numpy as np
from scipy import signal, ndimage
import soundfile as sf
import pyloudnorm

SR = 44100
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "assets", "audio")
WORK = os.environ.get("AUSENCIA_AUDIO_WORK", os.path.join(tempfile.gettempdir(), "ausencia_audio"))
os.makedirs(WORK, exist_ok=True)


# ---------------------------------------------------------------- utilidades
def rng_for(name):
    """Generador determinista por asset: misma entrada, mismo audio."""
    import zlib
    return np.random.default_rng(zlib.crc32(name.encode()))

def n_(sec):
    return int(round(sec * SR))

def t_(n):
    return np.arange(n) / SR

def db(x):
    return 10 ** (x / 20)

def midi(m):
    return 440.0 * 2 ** ((np.asarray(m) - 69) / 12)

def norm(x, peak=1.0):
    m = np.max(np.abs(x))
    return x * (peak / m) if m > 0 else x

def env(n, pts):
    """Envolvente por puntos (segundos, valor), interpolación lineal."""
    p = np.array(pts, float)
    return np.interp(np.arange(n) / SR, p[:, 0], p[:, 1])

def smooth(x, ms, mode="nearest"):
    k = max(3, int(ms * SR / 1000) | 1)
    w = np.hanning(k + 2)[1:-1]
    return ndimage.convolve1d(x, w / w.sum(), mode=mode) if k < 400 else \
        signal.fftconvolve(np.pad(x, k // 2, mode="wrap" if mode == "wrap" else "edge"), w / w.sum(), "valid")

def fade(x, a=0.003, b=0.01):
    """Fundidos de coseno al principio y al final (evita clics)."""
    x = x.copy(); na, nb = n_(a), n_(b)
    ra = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, na)) if na else np.ones(0)
    rb = 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, nb)) if nb else np.ones(0)
    if x.ndim == 2: ra, rb = ra[:, None], rb[:, None]
    if na: x[:na] *= ra
    if nb: x[-nb:] *= rb
    return x

def tailfade(y, frac=.22):
    """Cierra a cero el último tramo: ninguna cola se corta en seco."""
    k = max(8, int(len(y) * frac)); y = y.copy()
    y[-k:] *= .5 + .5 * np.cos(np.linspace(0, np.pi, k)); return y

def place(buf, x, at, g=1.0, wrap=False):
    """Suma x en buf en el instante `at` (s). wrap=True lo hace circular."""
    i, N = int(round(at * SR)), len(buf)
    if wrap:
        i %= N
        pos = 0
        while pos < len(x):
            m = min(N - i, len(x) - pos)
            buf[i:i + m] += g * x[pos:pos + m]
            pos += m; i = 0
    else:
        if i < 0: x = x[-i:]; i = 0
        m = min(N - i, len(x))
        if m > 0: buf[i:i + m] += g * x[:m]
    return buf

def pan(x, p):
    """Panorama de potencia constante, p en [-1, 1] (escalar o curva)."""
    a = (np.asarray(p) + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1)


# ------------------------------------------------------------------- filtros
def bp(x, lo, hi, order=2):
    return signal.sosfilt(signal.butter(order, [lo, min(hi, SR * .49)], "band", fs=SR, output="sos"), x, axis=0)
def lp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, min(f, SR * .49), "low", fs=SR, output="sos"), x, axis=0)
def hp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, "high", fs=SR, output="sos"), x, axis=0)

def fft_eq(x, pts, circular=True):
    """EQ de fase cero por puntos (Hz, dB) en escala log. Circular por defecto."""
    n = len(x); pad = 0 if circular else n_(0.2)
    y = np.pad(x, [(pad, pad)] + [(0, 0)] * (x.ndim - 1)) if pad else x
    m = len(y); X = np.fft.rfft(y, axis=0)
    f = np.maximum(np.fft.rfftfreq(m, 1 / SR), 1)
    p = np.array(pts, float)
    H = db(np.interp(np.log(f), np.log(p[:, 0]), p[:, 1]))
    if x.ndim == 2: H = H[:, None]
    y = np.fft.irfft(X * H, m, axis=0)
    return y[pad:pad + n] if pad else y

def tvfilter(x, H, hop=256, win=1024):
    """Filtro variable en el tiempo: H(frames_t, freqs) -> magnitud [T,F]."""
    n = len(x); y = np.pad(x, (win, win * 2))
    w = np.hanning(win + 1)[:-1]
    T = (len(y) - win) // hop
    idx = np.arange(win)[None] + hop * np.arange(T)[:, None]
    F = np.fft.rfft(y[idx] * w, axis=1)
    tt = (np.arange(T) * hop + win / 2 - win) / SR
    F *= H(np.clip(tt, 0, n / SR), np.fft.rfftfreq(win, 1 / SR))
    fr = np.fft.irfft(F, win, axis=1) * w
    o = np.zeros(len(y)); ww = np.zeros(len(y))
    np.add.at(o, idx, fr); np.add.at(ww, idx, np.broadcast_to(w * w, idx.shape))
    return (o / np.maximum(ww, 1e-3))[win:win + n]

def formants(sets, gains=(1, .6, .36, .18), bws=(70, 95, 140, 200), tilt=0.0):
    """sets: lista de (t, [F1..F4]) -> función H para tvfilter."""
    ts = np.array([s[0] for s in sets]); Fs = np.array([s[1] for s in sets], float)
    def H(t, f):
        out = np.zeros((len(t), len(f)))
        for k in range(Fs.shape[1]):
            fk = np.interp(t, ts, Fs[:, k])[:, None]
            out += gains[k] / (1 + ((f[None] - fk) / bws[k]) ** 2) ** .62
        return out * (np.maximum(f, 60) / 500) ** tilt
    return H


# --------------------------------------------------------------------- ruido
def noise(rng, n, slope=0.0, lo=20, hi=20000):
    """Ruido PERIÓDICO en n, espectro f^(slope/2) (0 blanco, -1 rosa, -2 marrón)."""
    f = np.fft.rfftfreq(n, 1 / SR)
    a = np.zeros(len(f)); m = f >= 5
    a[m] = (f[m] / 1000) ** (slope / 2) / np.sqrt(1 + (f[m] / hi) ** 5)   # caída suave: sin aristas
    a *= 1 / np.sqrt(1 + (lo * 1.3 / np.maximum(f, 1)) ** 8)
    X = a * np.exp(2j * np.pi * rng.random(len(f)))
    x = np.fft.irfft(X, n)
    return x / np.std(x)

def slow(rng, n, rate, lo=0.0, hi=1.0, power=1.0):
    """Curva aleatoria lenta y PERIÓDICA en [lo, hi]; rate = Hz aprox."""
    k = max(3, int(round(n / SR * rate)))
    v = rng.random(k)
    x = np.arange(n) / n * k
    i = x.astype(int) % k; fr = x - np.floor(x)
    fr = fr * fr * (3 - 2 * fr)
    return lo + (hi - lo) * (v[i] * (1 - fr) + v[(i + 1) % k] * fr) ** power

def grains(rng, n, times, f_rng, dur_rng, amp_rng, q=6, kind="noise"):
    """Lluvia de microgranos (crujidos, ceniza, cristal, tela)."""
    y = np.zeros(n + n_(.3))
    for t in np.atleast_1d(times):
        d = np.exp(rng.uniform(np.log(dur_rng[0]), np.log(dur_rng[1])))
        m = max(24, n_(d * 5)); tt = t_(m)
        f = np.exp(rng.uniform(np.log(f_rng[0]), np.log(f_rng[1])))
        a = np.exp(rng.uniform(np.log(amp_rng[0]), np.log(amp_rng[1])))
        e = np.exp(-tt / d) * (1 - np.exp(-tt / 0.0002))
        if kind == "noise":
            g = rng.standard_normal(m) * e
            b, aa = signal.iirpeak(min(f, 18000), q, fs=SR)
            g = signal.lfilter(b, aa, g) * np.sqrt(q)
        else:
            g = np.sin(2 * np.pi * f * tt + rng.random() * 6.28) * e
        place(y, tailfade(g), t, a)
    return y[:n]


# --------------------------------------------------------------- cuerpos modales
def modal(n, freqs, decays, amps, rng=None, attack=0.0004):
    """Suma de modos amortiguados (madera, hierro, vidrio, campana)."""
    t = t_(n); y = np.zeros(n)
    for f, d, a in zip(freqs, decays, amps):
        if f > SR * .47: continue
        ph = rng.random() * 2 * np.pi if rng is not None else 0
        y += a * np.exp(-t / d) * np.sin(2 * np.pi * f * t + ph)
    return tailfade(y * (1 - np.exp(-t / attack)))

BAR = np.array([1, 2.756, 5.404, 8.933, 13.34, 18.64])      # barra libre-libre
TINE = np.array([1, 6.267, 17.55])                          # lengüeta (caja de música)

def stickslip(rng, n, rate, jitter=.15, sharp=.0006):
    """Tren de impulsos irregular adherencia-deslizamiento. rate: curva Hz."""
    y = np.zeros(n); i = 0.0
    while i < n:
        a = rng.uniform(.5, 1)
        y[int(i)] += a * (1 if rng.random() < .85 else -1)
        i += max(8, SR / max(rate[int(i)], .5) * (1 + jitter * rng.standard_normal()))
    k = np.exp(-t_(n_(sharp * 6)) / sharp)
    return signal.fftconvolve(y, k)[:n]

def resonate(x, freqs, qs, gains):
    y = np.zeros(len(x))
    for f, q, g in zip(freqs, qs, gains):
        b, a = signal.iirpeak(f, q, fs=SR)
        y += g * signal.lfilter(b, a, x)
    return y


# --------------------------------------------------------------- reverberación
def make_ir(rng, rt_low, rt_mid, rt_high, predelay=.012, length=None, early=8, size=.03, width=1.0, dark=0.0):
    """IR estéreo sintética: bandas con RT60 propio + primeras reflexiones."""
    L = length or max(rt_low, rt_mid, rt_high) * 1.15
    n = n_(L); t = t_(n); out = np.zeros((n, 2))
    edges = [30, 90, 180, 360, 720, 1400, 2800, 5600, 11000, 18000]
    base = rng.standard_normal((n, 3))
    base[:, 0] = base[:, 2] * (1 - width) + base[:, 0] * width
    base[:, 1] = base[:, 2] * (1 - width) + base[:, 1] * width
    for i in range(len(edges) - 1):
        fc = np.sqrt(edges[i] * edges[i + 1])
        rt = np.interp(np.log(fc), np.log([80, 900, 9000]), [rt_low, rt_mid, rt_high])
        s = signal.butter(2, [edges[i], edges[i + 1]], "band", fs=SR, output="sos")
        g = db(dark * np.log2(fc / 500)) if fc > 500 else 1
        out += signal.sosfilt(s, base[:, :2], axis=0) * np.exp(-6.91 * t / rt)[:, None] * g
    out *= (1 - np.exp(-t / size))[:, None]
    for _ in range(early):
        d = rng.uniform(.004, size * 2.2); c = rng.integers(0, 2)
        i = n_(d); out[i, c] += rng.uniform(.5, 1.6) * np.exp(-d / size) * rng.choice([-1, 1])
        out[i + rng.integers(4, 40), 1 - c] += rng.uniform(.2, .8) * np.exp(-d / size)
    out = np.concatenate([np.zeros((n_(predelay), 2)), out])
    out = fade(out, 0, min(.1, L / 4))
    return out / np.sqrt(np.sum(out ** 2) / 2)

def convolve(x, ir, circular=False):
    """Convolución mono/estéreo con IR estéreo. circular conserva la longitud."""
    if x.ndim == 1: x = np.stack([x, x], 1)
    if circular:
        n = len(x); k = np.zeros((n, 2))
        for s in range(0, len(ir), n): k[:len(ir[s:s + n])] += ir[s:s + n]
        return np.fft.irfft(np.fft.rfft(x, axis=0) * np.fft.rfft(k, axis=0), n, axis=0)
    return signal.fftconvolve(x, ir, axes=0)


# --------------------------------------------------------------- color y dinámica
def sat(x, drive=1.0):
    return np.tanh(x * drive) / np.tanh(drive)

def wow(x, rng, depth_ms=1.2, rate=.6, flutter_ms=.06, flutter_rate=7.0):
    """Lloro y trémolo de cinta por retardo modulado. Periódico (apto para bucle)."""
    n = len(x); dur = n / SR
    d = depth_ms * (slow(rng, n, rate) - .5) * 2
    k = max(1, round(flutter_rate * dur))
    d = d + flutter_ms * np.sin(2 * np.pi * k * np.arange(n) / n)
    pos = np.arange(n) + d * SR / 1000
    if x.ndim == 1: return ndimage.map_coordinates(x, [pos], order=3, mode="grid-wrap")
    return np.stack([ndimage.map_coordinates(x[:, c], [pos], order=3, mode="grid-wrap") for c in (0, 1)], 1)

def varispeed(x, rate):
    """Relectura a velocidad variable (rate: curva o escalar)."""
    if np.isscalar(rate):
        pos = np.arange(0, len(x) - 2, rate)
    else:
        pos = np.cumsum(rate); pos = pos[pos < len(x) - 2]
    return ndimage.map_coordinates(x, [pos], order=3, mode="nearest")

def limit(x, ceil_db=-1.5, ms=6, wrap=False):
    """Limitador con anticipación, sin sobrepaso; circular si wrap."""
    c = db(ceil_db); a = np.abs(x) if x.ndim == 1 else np.max(np.abs(x), 1)
    g = np.minimum(1, c / np.maximum(a, 1e-9))
    if g.min() >= 1: return x
    m = "wrap" if wrap else "nearest"; k = n_(ms / 1000) | 1
    g = ndimage.minimum_filter1d(g, k, mode=m)
    w = np.hanning(k + 2)[1:-1]; g = ndimage.convolve1d(g, w / w.sum(), mode=m)
    return x * (g if x.ndim == 1 else g[:, None])

def glue(x, thr_db=-20, ratio=2.0, ms=120, wrap=False):
    """Compresión RMS suave de bus."""
    p = x ** 2 if x.ndim == 1 else np.mean(x ** 2, 1)
    r = np.maximum(smooth(p, ms, "wrap" if wrap else "nearest"), 1e-12)
    l = 10 * np.log10(r); over = np.maximum(l - thr_db, 0)
    g = db(-over * (1 - 1 / ratio))
    return x * (g if x.ndim == 1 else g[:, None])


# --------------------------------------------------------------------- salida
def lufs(x):
    y = x
    if len(y) < SR * .5: y = np.pad(y, [(0, n_(.5) - len(y))] + [(0, 0)] * (y.ndim - 1))
    return float(pyloudnorm.Meter(SR).integrated_loudness(y))

def to_lufs(x, target, ceil_db=-1.5, wrap=False):
    for _ in range(4):
        x = limit(x * db(target - lufs(x)), ceil_db, wrap=wrap)
    return x

META = os.path.join(WORK, "meta")
def _meta(rel, loop, desc, prov=""):
    os.makedirs(META, exist_ok=True)
    json.dump(dict(file=rel, loop=loop, description=desc, note=prov),
              open(os.path.join(META, rel.replace("/", "__") + ".json"), "w"), ensure_ascii=False)

def save_ogg(rel, x, loop, target, desc, q=5.5, prov="", ceil_db=-1.5):
    """Estéreo OGG Vorbis normalizado a `target` LUFS."""
    x = x - x.mean(0)
    x = to_lufs(x, target, ceil_db, loop) if target is not None else x
    p = os.path.join(OUT, rel + ".ogg"); os.makedirs(os.path.dirname(p), exist_ok=True)
    w = os.path.join(WORK, rel.replace("/", "__") + ".wav")
    sf.write(w, x.astype(np.float32), SR, subtype="FLOAT")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", w, "-c:a", "libvorbis", "-q:a", str(q),
                    "-map_metadata", "-1", "-metadata", "artist=T33 Studios", "-metadata", "album=AUSENCIA - The Last Hope", p], check=True)
    _meta(rel + ".ogg", loop, desc, prov)
    print(f"{rel}.ogg {len(x)/SR:.3f}s  {lufs(x):.1f} LUFS  pico {20*np.log10(np.abs(x).max()):.1f}", flush=True)

def trim(x, thr_db=-62, pre=.002, post=.03):
    a = np.abs(x) > db(thr_db) * np.max(np.abs(x))
    i = np.flatnonzero(a)
    return x[max(0, i[0] - n_(pre)):min(len(x), i[-1] + n_(post))]

def save_wav(rel, x, desc, peak_db=-3.0, prov="", fin=.0015, fout=.02):
    """Mono 16 bit, recortado, con fundidos y dither TPDF."""
    x = hp(np.pad(x, (0, n_(.02))), 25)
    x = fade(trim(x), fin, fout); x = norm(x, db(peak_db))
    r = rng_for(rel); d = (r.random(len(x)) - r.random(len(x))) / 32768
    p = os.path.join(OUT, rel + ".wav"); os.makedirs(os.path.dirname(p), exist_ok=True)
    sf.write(p, np.clip(x + d, -1, 1), SR, subtype="PCM_16")
    _meta(rel + ".wav", False, desc, prov)
    print(f"{rel}.wav {len(x)/SR:.2f}s", flush=True)
