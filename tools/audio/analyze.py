"""Verificación objetiva del audio. Uso:
  analyze.py            tabla de todos los assets (+ avisos)
  analyze.py png FILTRO SALIDA.png   hoja de espectrogramas (log-f) + forma de onda
"""
import sys, glob, subprocess, re
from dsp import *

BANDS = [(20, 60), (60, 120), (120, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 5000), (5000, 10000), (10000, 20000)]

def ebur(path):
    r = subprocess.run(["ffmpeg", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
    s = r[r.rfind("Summary"):]
    g = lambda k: float((re.search(k + r":\s+(-?[\d.]+|-inf)", s) or [0, "nan"])[1])
    return g("I"), g("LRA"), g("Peak")

def measure(p):
    x, sr = sf.read(p, always_2d=True); m = x.mean(1)
    rel = os.path.relpath(p, OUT); r = dict(file=rel, dur=len(x) / sr, ch=x.shape[1], sr=sr)
    r["peak"] = 20 * np.log10(np.abs(x).max() + 1e-9); r["dc"] = float(np.abs(x.mean(0)).max())
    r["clip"] = int((np.abs(x) >= .9999).sum())
    P = np.abs(np.fft.rfft(m * np.hanning(len(m)))) ** 2; f = np.fft.rfftfreq(len(m), 1 / sr)
    r["cent"] = float((P * f).sum() / P.sum())
    tot = P.sum(); r["bands"] = [round(10 * np.log10(P[(f >= a) & (f < b)].sum() / tot + 1e-9)) for a, b in BANDS]
    if len(x) > sr: r["corr"] = float(np.corrcoef(x.T)[0, 1]) if x.shape[1] == 2 else 1.
    # salto en el punto de bucle frente a la derivada típica local (y energía HF en la costura)
    j = np.concatenate([x[-2048:], x[:2048]]); d = np.abs(np.diff(j, axis=0)).max(1)
    r["seam"] = float(d[2040:2056].max() / (np.percentile(d, 99) + 1e-9))
    r["jump"] = float(np.abs(x[0] - x[-1]).max())
    r["ends"] = (float(np.abs(x[:8]).max()), float(np.abs(x[-8:]).max()))
    e = np.sqrt(np.convolve(m ** 2, np.ones(4410) / 4410, "same")[::4410]) if len(m) > 4410 else np.abs(m)
    r["silence"] = float((20 * np.log10(e + 1e-9) < -70).mean())
    return r

def table(flt=""):
    out = []
    for p in sorted(glob.glob(OUT + "/*/*.ogg") + glob.glob(OUT + "/*/*.wav")):
        if flt not in p: continue
        r = measure(p); r["I"], r["LRA"], r["TP"] = ebur(p); out.append(r)
        mp = os.path.join(META, r["file"].replace("/", "__") + ".json"); loop = json.load(open(mp))["loop"] if os.path.exists(mp) else False
        w = []
        if r["clip"]: w.append(f"CLIP{r['clip']}")
        if r["dc"] > .002: w.append("DC")
        if loop and r["seam"] > 1.6 and r["jump"] > .002: w.append(f"SEAM {r['seam']:.1f}")
        if not loop and max(r["ends"]) > .004: w.append("BORDE")
        if r["bands"][6] > -4: w.append("2-5k")
        if r["silence"] > .25: w.append(f"sil {r['silence']:.0%}")
        print(f"{r['file']:34s}{r['dur']:7.2f}s I{r['I']:6.1f} LRA{r['LRA']:5.1f} TP{r['TP']:6.1f} c{r['cent']:6.0f} {'L' if loop else ' '} seam{r['seam']:4.1f} " + " ".join(f"{b:4d}" for b in r["bands"]) + "  " + ",".join(w), flush=True)
    return out

def png(flt, dst, cols=5):
    import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
    ps = [p for p in sorted(glob.glob(OUT + "/*/*.*g*") + glob.glob(OUT + "/*/*.wav")) if re.search(flt, p) and p.endswith((".ogg", ".wav"))]
    cols = min(cols, len(ps)); rows = -(-len(ps) // cols)
    fig, ax = plt.subplots(rows * 2, cols, figsize=(5 * cols if cols > 1 else 16, 3.4 * rows if cols > 1 else 8), squeeze=False, gridspec_kw=dict(height_ratios=[1, 3] * rows))
    for a in ax.flat: a.axis("off")
    for i, p in enumerate(ps):
        x, sr = sf.read(p, always_2d=True); m = x.mean(1); c = i % cols; r = 2 * (i // cols)
        N = 4096 if len(m) > sr * 5 else 1024; hop = max(N // 8, len(m) // 1500)
        f, t, S = signal.stft(np.pad(m, N), sr, nperseg=N, noverlap=N - hop) if N > hop else signal.stft(m, sr, nperseg=N)
        S = 20 * np.log10(np.abs(S) + 1e-7); S -= S.max(); lf = np.geomspace(30, 18000, 220)
        img = S[np.clip(np.searchsorted(f, lf), 0, len(f) - 1)]
        k = max(1, len(m) // 1500); q = m[:len(m) // k * k].reshape(-1, k); ax[r][c].fill_between(np.arange(len(q)) * k / sr, q.min(1), q.max(1), lw=.2); ax[r][c].set_title(f"{os.path.basename(p)} {len(m)/sr:.2f}s", fontsize=9); ax[r][c].set_xlim(0, len(m) / sr)
        b = ax[r + 1][c]; b.axis("on"); b.imshow(img, origin="lower", aspect="auto", vmin=-75, vmax=0, cmap="magma", extent=[-N/sr, len(m) / sr+N/sr, 0, 220]); b.set_xlim(0, len(m) / sr)
        yt = [50, 100, 200, 500, 1000, 2000, 5000, 10000]; b.set_yticks([np.interp(np.log(y), np.log(lf), range(220)) for y in yt]); b.set_yticklabels(yt, fontsize=6); b.tick_params(axis="x", labelsize=6)
    plt.tight_layout(); plt.savefig(dst, dpi=60 if cols > 1 else 80); print(dst)

if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "png": png(sys.argv[2], sys.argv[3])
    else: table(sys.argv[1] if len(sys.argv) > 1 else "")
