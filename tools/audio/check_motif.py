"""Comprueba en el audio YA MEZCLADO que la melodía se oye: energía de la nota escrita
frente al parcial ajeno más fuerte por encima de 300 Hz (dB, >-6 = protagonista)."""
from score import *
def sal(x, t, m, d):
    a = x[n_(t + .08):n_(t + min(d, 1.2))].mean(1); N = 1 << 16; S = np.abs(np.fft.rfft(a * np.hanning(len(a)), N)); f = np.fft.rfftfreq(N, 1 / SR)
    s = lambda q: S[(f > midi(m) * q * .985) & (f < midi(m) * q * 1.015)].max(); own = max(s(1), 1e-9)
    mask = (f > 300) & (f < 2500)
    for q in (1, 2, 3, 4): mask &= ~((f > midi(m) * q * .97) & (f < midi(m) * q * 1.03))
    return 20 * np.log10(own / S[mask].max())
def run(piece, T, notes, at, tr=0, label=""):
    x, _ = sf.read(f"{OUT}/music/{piece}.ogg")
    print(f"{piece:15s} {label:26s}", "  ".join(f"{m+tr}:{sal(x, float(T(at+b)), m+tr, float(T(at+b+d)-T(at+b))):+.0f}" for b, d, m in notes))
if __name__ == "__main__":
    T = Tempo(120, 120, rng_for("menuT"), rub=.10); run("mus_menu", T, MOTIF, 12, 0, "piano solo"); run("mus_menu", T, MOTIF, 36, 0, "piano+chelo"); run("mus_menu", T, MOTIF, 84, 0, "cuerda"); run("mus_menu", T, MOTIF, 108, 12, "caja (aprox.)")
    T = Tempo(96, 96, rng_for("introT"), rub=.05, drift=.008).anchor([(54, 54.0), (72, 72.0), (86, 86.0)]); run("mus_intro", T, MOTIF, 27, 0, "piano"); run("mus_intro", T, [(0, 2.5, 69), (2.5, .8, 72), (3.3, 2.2, 77), (5.5, 3, 76), (8.5, 1.5, 72), (10, 4.2, 67)], 72, 0, "título")
    T = Tempo(72, 71.5, rng_for("elisT"), rub=.13, drift=.02, marks=((50, 2, .10), (65, 3, .22))); run("mus_elisabeth", T, MOTIF, 3, 0, "piano"); run("mus_elisabeth", T, MOTIF, 27, -12, "chelo"); run("mus_elisabeth", T, MOTIF, 60, 0, "última")
    T = Tempo(66, 66, rng_for("abrT"), rub=.11, drift=.02, marks=((47.5, 2.5, .16), (62, 3, .2))); run("mus_abrazo", T, MOTIF, 39, 0, "todos"); run("mus_abrazo", T, [(48.1, 3, 65), (48.1, 3, 77), (60.3, 3, 65)], 0, 0, "LA NOTA (Fa)")
    T = Tempo(118, 117, rng_for("creT"), rub=.10, marks=((106, 3, .10), (113, 3, .45))); run("mus_creditos", T, MOTIF, 0, 0, "piano"); run("mus_creditos", T, MOTIF, 72, 0, "tutti 8a baja"); run("mus_creditos", T, MOTIF, 72, 12, "tutti 8a alta")
    T = Tempo(96, 40, rub=0); run("mus_persecucion", T, [(0, 4.5, 69), (4.5, 1.5, 72), (6, 6, 77), (12, 4.5, 76), (16.5, 1.5, 72), (18, 6, 67)], 24, 0, "motivo aumentado")
