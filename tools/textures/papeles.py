"""Papeles del juego: retrato familiar (a partir del estudio), dibujo de Ray, carta y etiqueta de lata.
Uso: python papeles.py <dir con f1.png f2.png f3.png>"""
import sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from pathlib import Path
R = Path(__file__).resolve().parents[2]; U = R / "assets/art/ui"; F = R / "assets/fonts"
rng = np.random.default_rng(5)

def ruido(w, h, k):
    a = rng.random((max(2, h // k), max(2, w // k))); return np.asarray(Image.fromarray((a * 255).astype("uint8")).resize((w, h), Image.BICUBIC)) / 255.

def foto(src, dst):
    im = Image.open(src).convert("RGB"); w, h = im.size
    im = im.crop((int(w * .02), int(h * .07), int(w * .98), int(h * .95))).resize((900, 1200), Image.LANCZOS)
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(1.1))).astype(float) / 255
    l = (a @ [.33, .55, .12]); l = np.clip((l - .04) / .8, 0, 1) ** .95; l = l * (1.25 - .25 * l) * .92
    sep = np.stack([.10 + .84 * l, .075 + .75 * l, .05 + .58 * l], -1)
    o = sep * .72 + a * .28 * np.array([1.05, .95, .8])
    y, x = np.mgrid[0:1200, 0:900]; r = np.hypot((x - 450) / 640, (y - 560) / 830); o *= np.clip(1.12 - .5 * r ** 2.4, 0, 1)[..., None]
    man = ruido(900, 1200, 150) * .6 + ruido(900, 1200, 40) * .4; o = o * (1 - .22 * np.clip(man - .55, 0, 1)[..., None] * 2)
    d = np.abs(y - 610 - 6 * np.sin(x / 90)); o = o * (1 - .35 * np.exp(-(d / 9) ** 2))[..., None] + (.55 * np.exp(-(d / 2.2) ** 2) * (ruido(900, 1200, 6) > .4))[..., None] * np.array([.9, .85, .75])
    for _ in range(26):
        x0, y0 = rng.integers(0, 900), rng.integers(0, 1200); im2 = Image.new("L", (900, 1200)); ImageDraw.Draw(im2).line([(x0, y0), (x0 + rng.integers(-90, 90), y0 + rng.integers(-160, 160))], fill=70, width=1); o += (np.asarray(im2) / 255.)[..., None] * .5
    o += rng.normal(0, .022, (1200, 900, 1)); papel = np.ones((1290, 990, 3)) * np.array([.80, .765, .68]) * (1 - .18 * ruido(990, 1290, 200)[..., None]); papel[45:1245, 45:945] = np.clip(o, 0, 1)
    out = Image.fromarray((np.clip(papel, 0, 1) * 255).astype("uint8")).convert("RGBA"); m = Image.new("L", out.size, 255); ImageDraw.Draw(m).polygon([(990, 0), (905, 0), (948, 34), (960, 78), (990, 96)], fill=0); out.putalpha(m); out.save(dst)

def cera(d, pts, col, w):
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = max(2, int(math.hypot(x1 - x0, y1 - y0) / 3))
        for i in range(n):
            t = i / n; x = x0 + (x1 - x0) * t + rng.normal(0, 1.6); y = y0 + (y1 - y0) * t + rng.normal(0, 1.6)
            if rng.random() < .86: s = w * rng.uniform(.55, 1.05) / 2; d.ellipse([x - s, y - s, x + s, y + s], fill=col + (int(rng.uniform(150, 235)),))

def relleno(d, x0, y0, x1, y1, col, w=9, paso=11):
    pts = []; x = x0
    while x < x1: pts += [(x, y0 + rng.uniform(-7, 7)), (x + paso * .6, y1 + rng.uniform(-9, 9))]; x += paso
    cera(d, pts, col, w)

def dibujo():
    W, H = 1400, 980; base = (np.ones((H, W, 3)) * np.array([.86, .835, .76]) * (1 - .12 * ruido(W, H, 160)[..., None]) + rng.normal(0, .012, (H, W, 1)))
    im = Image.fromarray((np.clip(base, 0, 1) * 255).astype("uint8")).convert("RGBA"); d = ImageDraw.Draw(im, "RGBA")
    am, na, az, ne, ve, ro = (236, 178, 30), (222, 120, 24), (52, 82, 140), (45, 42, 42), (70, 110, 60), (170, 50, 40)
    cx, cy = 1060, 230                                                    # el sol ocupa media hoja
    for r in range(20, 190, 13): cera(d, [(cx + r * math.cos(a), cy + r * math.sin(a)) for a in np.linspace(0, 6.4, 28)], am if r < 150 else na, 13)
    for a in np.linspace(0, 2 * math.pi, 15)[:-1]: cera(d, [(cx + 215 * math.cos(a), cy + 215 * math.sin(a)), (cx + 330 * math.cos(a), cy + 330 * math.sin(a))], am, 14)
    cera(d, [(30, 868), (420, 858), (900, 872), (1370, 860)], ve, 13); relleno(d, 40, 875, 1360, 930, ve, 9, 26)
    def mono(x, h, col, pelo, falda=False, lejos=False):
        y = 860; hc = y - h; cera(d, [(x + 36 * math.cos(a), hc + 38 * math.sin(a)) for a in np.linspace(0, 6.5, 24)], ne, 7)
        for sx in (-12, 12): cera(d, [(x + sx, hc - 6), (x + sx + 1, hc - 2)], ne, 9)
        cera(d, [(x - 16, hc + 12), (x - 6, hc + 20), (x + 8, hc + 20), (x + 17, hc + 11)], ro, 6)
        relleno(d, x - 34, hc - 46, x + 34, hc - 22, pelo, 9, 9); 
        if falda: relleno(d, x - 44, hc - 20, x - 32, hc + 50, pelo, 8, 6); relleno(d, x + 30, hc - 20, x + 44, hc + 50, pelo, 8, 6)
        top, bot = hc + 42, y - h * .33; relleno(d, x - 30, top, x + 30, bot, col, 10, 10)
        for sx in (-14, 14): cera(d, [(x + sx, bot), (x + sx * 1.3, y)], ne, 9)
        return x, hc + 70, bot
    mono(250, 400, (92, 105, 82), (60, 40, 30)); mono(450, 235, na, (70, 45, 30)); mono(640, 360, (150, 150, 158), (165, 70, 30), True); mono(905, 415, (60, 72, 105), (50, 45, 42))
    cera(d, [(280, 575), (345, 640), (425, 690)], ne, 8); cera(d, [(475, 690), (550, 640), (615, 610)], ne, 8)          # las manos
    cera(d, [(935, 600), (990, 560)], ne, 8)
    f = ImageFont.truetype(str(F / "EBGaramond-Italic.otf"), 58)
    for x, t in ((205, "papá"), (418, "yo"), (578, "mamá"), (856, "tío Tom")): d.text((x + 3, 905), t, font=f, fill=(40, 40, 50, 215))
    a = np.asarray(im.convert("RGB")).astype(float) / 255; y, x = np.mgrid[0:H, 0:W]
    for p, s in ((np.abs(x - W * .5), 7), (np.abs(y - H * .5), 7)): a *= (1 - .16 * np.exp(-(p / s) ** 2))[..., None]
    Image.fromarray((np.clip(a, 0, 1) * 255).astype("uint8")).resize((1024, 716), Image.LANCZOS).save(U / "dibujo.png")

def carta():
    W, H = 760, 1000; a = np.ones((H, W, 3)) * np.array([.80, .76, .66]) * (1 - .2 * ruido(W, H, 120)[..., None]) + rng.normal(0, .012, (H, W, 1)); y, x = np.mgrid[0:H, 0:W]
    for k in (333, 666): a *= (1 - .22 * np.exp(-((y - k) / 6.) ** 2))[..., None]
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype("uint8")); d = ImageDraw.Draw(im); d.text((225, 420), "Para Joe", font=ImageFont.truetype(str(F / "EBGaramond-Italic.otf"), 110), fill=(38, 40, 66))
    d.line([(228, 548), (420, 541), (560, 552)], fill=(38, 40, 66), width=3); im.save(U / "carta.png")

def etiqueta():
    W, H = 768, 256; a = np.ones((H, W, 3)) * np.array([.55, .16, .11]) * (1 - .35 * ruido(W, H, 60)[..., None]); im = Image.fromarray((np.clip(a, 0, 1) * 255).astype("uint8")); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W, 26], fill=(205, 190, 150)); d.rectangle([0, H - 26, W, H], fill=(205, 190, 150)); f = ImageFont.truetype(str(F / "EBGaramond-Regular.otf"), 72); g = ImageFont.truetype(str(F / "EBGaramond-Italic.otf"), 34)
    for o in (30, 414): d.text((o + 30, 72), "LENTEJAS", font=f, fill=(228, 214, 176)); d.text((o + 95, 156), "estofadas · 415 g", font=g, fill=(228, 214, 176))
    im.save(U / "etiqueta_lata.png")

if __name__ == "__main__":
    U.mkdir(exist_ok=True); s = Path(sys.argv[1])
    for i in (1, 2, 3): foto(s / f"f{i}.png", U / f"foto_{i}.png")
    dibujo(); carta(); etiqueta()
