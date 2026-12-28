"""Mezcla del tráiler con la música y los efectos del propio juego. Uso: sonido.py salida.wav
No usa ninguna voz sintética. Los tiempos se corresponden con MONTAJE en monta.py."""
import sys, os, numpy as np, soundfile as sf
from scipy.signal import resample_poly, fftconvolve, butter, sosfilt
A = os.path.join(os.path.dirname(__file__), '../../assets/audio'); SR = 48000; T = 101.0
bus = np.zeros((int(T * SR), 2)); rng = np.random.default_rng(5); _c = {}

def lee(n):
    if n not in _c:
        for d in ('music', 'sfx', 'ambience'):
            for e in ('ogg', 'wav'):
                p = f'{A}/{d}/{n}.{e}'
                if os.path.exists(p):
                    x, sr = sf.read(p, always_2d=True)
                    if x.shape[1] == 1: x = np.repeat(x, 2, 1)
                    _c[n] = resample_poly(x, SR, sr) if sr != SR else x
                    return _c[n]
        raise SystemExit('falta el sonido ' + n)
    return _c[n]

def ir(seg, oscuro):
    n = int(seg * SR); x = rng.normal(size=(n, 2)) * np.exp(-np.linspace(0, 6.5, n))[:, None]
    x = sosfilt(butter(2, oscuro, fs=SR, output='sos'), x, axis=0)
    return x / np.sqrt((x ** 2).sum(0))
SALA, SOTANO = ir(0.7, 4200), ir(2.4, 2600)

def pon(n, t, db=0.0, de=0.0, dur=None, entra=0.0, sale=0.0, vel=1.0, rev=None, mezcla=0.35, pan=0.0):
    x = lee(n)[int(de * SR):]
    if dur: x = x[:int(dur * SR)]
    x = x.copy()
    if vel != 1.0:
        i = np.arange(0, len(x) - 1, vel); x = np.stack([np.interp(i, np.arange(len(x)), x[:, k]) for k in (0, 1)], 1)
    a, b = int(entra * SR), int(sale * SR)
    if a: x[:a] *= np.linspace(0, 1, a)[:, None] ** 1.5
    if b: x[-b:] *= np.linspace(1, 0, b)[:, None] ** 1.5
    if rev is not None: 
        h = np.stack([fftconvolve(x[:, k], rev[:, k]) for k in (0, 1)], 1); h[:len(x)] = h[:len(x)] * mezcla + x; h[len(x):] *= mezcla; x = h
    x = x * 10 ** (db / 20) * np.array([1 - max(pan, 0), 1 + min(pan, 0)])
    i = int(t * SR); x = x[:max(0, len(bus) - i)]; bus[i:i + len(x)] += x

def grave(t, db=-6, f=46, dur=2.6):
    n = int(dur * SR); s = np.arange(n) / SR
    x = np.sin(2 * np.pi * (f * s + 14 * (1 - np.exp(-s * 9)))) * np.exp(-s * 2.0) * 10 ** (db / 20)
    i = int(t * SR); bus[i:i + n] += x[:len(bus) - i, None]

def marea(t0, t1, db=-14):  # aire que crece hasta el corte
    n = int((t1 - t0) * SR); x = rng.normal(size=(n, 2)); x = sosfilt(butter(2, [180, 1500], 'band', fs=SR, output='sos'), x, axis=0)
    x *= (np.linspace(0, 1, n) ** 3)[:, None] * 10 ** (db / 20); i = int(t0 * SR); bus[i:i + n] += x

# --- 1 · la pregunta
pon('amb_sotano', 0, 0, dur=20, entra=1.5, sale=1.0)
pon('amb_latido', 2.0, -9, dur=16.4, entra=5, sale=.2)
pon('inf_arrastre_1', 5.2, -5, rev=SOTANO); pon('inf_idle_2', 5.9, -6, rev=SOTANO); pon('inf_arrastre_2', 6.9, -5, rev=SOTANO); pon('inf_idle_4', 8.0, -11, rev=SOTANO, pan=.3)
pon('ui_mover', 10.8, -10); pon('ui_mover', 11.8, -10); pon('ui_eleccion', 12.8, -5)
# --- 2 · mentiste
grave(18.6, -4); pon('stg_revelacion', 16.6, -6, sale=.5)
# --- 3 · el anillo
pon('amb_calle', 20.0, 1, dur=11, entra=.6, sale=.1)
pon('mus_calle_tension', 20.0, -4, dur=10.7, entra=1.5, sale=.05); pon('mus_calle_peligro', 20.0, -5, de=0, dur=10.7, entra=6, sale=.05)
marea(21.5, 27.6, -13)
for t, k, p in [(23.0, 1, -.5), (24.0, 3, .6), (24.8, 5, -.2), (25.6, 2, .4), (26.4, 4, -.6)]: pon(f'inf_idle_{k}', t, -7, rev=SALA, pan=p)
grave(21.0, -14); grave(23.0, -13); grave(25.0, -9)
pon('inf_alerta_2', 29.0, -9, rev=SALA); pon('stg_descubierto', 30.05, -3); grave(30.05, -6)
# --- 4 · un padre y un hijo
pon('mus_abrazo', 31.4, 3, de=11.0, dur=21.0, entra=.3, sale=2.0)
pon('amb_casa', 31.2, 2, dur=12, entra=.5, sale=1); pon('amb_calle', 43.0, -3, dur=9, entra=1, sale=1)
pon('botella_dejar', 33.0, -14, rev=SALA)
pon('cerrojo', 40.2, -10, rev=SALA); pon('puerta_abrir', 40.7, -12, rev=SALA)
for i in range(11): pon(f'paso_ceniza_{1 + i % 5}', 45.2 + i * .62, -17, pan=(-.2, .2)[i % 2])
pon('mano_coger', 48.7, -9)
# --- 5 · la cuenta
pon('amb_sotano', 51.0, 1, dur=20.0, entra=1.0, sale=.05)
pon('mus_calle_peligro', 54.2, -3, de=0, dur=12.2, entra=3.0, sale=.1); pon('mus_persecucion', 66.2, -1, de=9.4, dur=4.75, entra=.05, sale=.03)
for i in range(6): pon(f'paso_madera_{1 + i % 5}', 54.5 + i * .6, -12, rev=SOTANO)
pon('linterna_click', 54.2, -8)
for i, t in enumerate((58.4, 59.6, 60.8)): pon(f'inf_arrastre_{i + 1}', t, -5, rev=SOTANO, pan=(-.4, 0, .4)[i])
pon('inf_idle_3', 59.0, -5, rev=SOTANO); pon('amb_latido', 56, -8, dur=10, entra=4, sale=.1, vel=1.25)
pon('inf_idle_5', 62.8, -7, rev=SOTANO, pan=.4); marea(63.0, 66.0, -14)
pon('tv_apagar', 66.0, 0, rev=SOTANO); grave(66.0, -5)
pon('inf_ataque_1', 66.6, -1, rev=SOTANO); pon('inf_ataque_3', 67.8, 1, rev=SOTANO); pon('amb_resp_joe_agitada', 67.5, 2, dur=3.4, sale=.1)
for i in range(8): pon(f'paso_madera_{1 + i % 5}', 68.3 + i * .25, -5, rev=SOTANO)
pon('puerta_golpe_1', 70.95, 1, rev=SOTANO); pon('puerta_cerrar', 70.9, 3, rev=SOTANO); grave(70.95, -1, 40)
# --- 6 · silencio, clavos, la llave
pon('amb_casa', 71.0, 3, dur=12, entra=.8, sale=.4)
for i, t in enumerate((72.64, 73.42, 74.24, 75.02)): pon(f'martillo_{1 + i % 3}', t, -2, rev=SALA)
for i, t in enumerate((75.75, 76.35, 76.8)): pon(f'puerta_golpe_{2 + i}', t, 0, rev=SOTANO); grave(t, -11, 40, 1.2)
pon('amb_latido', 77.8, -4, dur=4.4, entra=.5, sale=.06, vel=.9); pon('amb_resp_joe', 77.8, 5, dur=4.4, entra=.3, sale=.1)
# --- 7 · título (el golpe de mus_intro cae en su segundo 72,0)
pon('mus_intro', 83.0, 2, de=71.9, dur=11.5, sale=2.6); grave(83.1, -4, 40, 3)
# --- 8 · epílogo
pon('amb_sotano', 94.0, 3, dur=7, entra=.8, sale=.02)
for t in (95.2, 96.7, 97.45, 99.2): pon('linterna_click', t, -6, rev=SOTANO)
pon('inf_arrastre_1', 96.0, -4, rev=SOTANO); pon('inf_arrastre_3', 98.2, 0, rev=SOTANO); pon('inf_idle_1', 98.6, -2, rev=SOTANO)
pon('inf_ataque_2', 99.2, 0, dur=.55); grave(99.2, -5, 44, .5); pon('stg_descubierto', 99.2, -3, dur=.55)
i = int(99.75 * SR); bus[i:] = 0
# --- máster
bus = sosfilt(butter(2, 28, 'high', fs=SR, output='sos'), bus, axis=0)
g = 1.6; bus = np.tanh(bus * g) / np.tanh(g) if np.abs(bus).max() > .5 else bus
bus *= .89 / np.abs(bus).max(); sf.write(sys.argv[1], bus, SR, subtype='PCM_24')
r = [20 * np.log10(np.sqrt((bus[k * SR:(k + 1) * SR] ** 2).mean()) + 1e-6) for k in range(int(T))]
print(' '.join('%d' % v for v in r))
