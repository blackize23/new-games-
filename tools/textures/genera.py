"""Texturas PBR originales y repetibles de AUSENCIA, generadas con ruido periódico.
Por material: <n>_a.jpg (albedo) · <n>_n.png (normal GL) · <n>_h.jpg (R=AO, G=rugosidad, B=altura)."""
import os, sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as gf, distance_transform_edt as edt
O = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/art/textures'); os.makedirs(O, exist_ok=True); N = 1024
Y, X = np.mgrid[0:N, 0:N] / N
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def nz(e, s, oc=6, g=.55, ex=1, ey=1):
    """ruido fractal periódico (espectral por octavas)"""
    r = np.random.default_rng(s); o = np.zeros((N, N)); a = 1.
    for i in range(oc):
        kx, ky = int(e * ex * 2 ** i), int(e * ey * 2 ** i); kx, ky = max(1, min(kx, N)), max(1, min(ky, N)); q = r.random((ky, kx))
        u, v = X * kx, Y * ky; x0, y0 = u.astype(int), v.astype(int); fx, fy = u - x0, v - y0; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
        x1, y1 = (x0 + 1) % kx, (y0 + 1) % ky; o += a * ((q[y0, x0] * (1 - fx) + q[y0, x1] * fx) * (1 - fy) + (q[y1, x0] * (1 - fx) + q[y1, x1] * fx) * fy); a *= g
    return (o - o.min()) / (o.max() - o.min())
def vor(k, s, w=0.):
    """distancias F1 y F2-F1 periódicas + id de celda"""
    r = np.random.default_rng(s); p = r.random((k, k, 2)); XX, YY = (X + (nz(9, s + 50, 5) - .5) * w) % 1, (Y + (nz(9, s + 51, 5) - .5) * w) % 1; cx, cy = (XX * k).astype(int), (YY * k).astype(int); f1 = np.full((N, N), 9.); f2 = f1.copy(); idc = np.zeros((N, N), int)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            ix, iy = cx + dx, cy + dy; q = p[iy % k, ix % k]; d = np.hypot(ix + q[..., 0] - XX * k, iy + q[..., 1] - YY * k); m = d < f1
            f2 = np.where(m, f1, np.minimum(f2, d)); idc = np.where(m, (iy % k) * k + ix % k, idc); f1 = np.where(m, d, f1)
    return f1, f2 - f1, idc
def col(*c): return np.array(c, float)[None, None]
def mez(a, b, m): return a * (1 - m[..., None]) + b * m[..., None]
def fin(n, alb, h, rug, fuerza=6., ao=1.):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * fuerza * N / 512; gy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * fuerza * N / 512; v = np.stack([-gx, -gy, np.ones_like(h)], -1); v /= np.linalg.norm(v, axis=-1, keepdims=True)
    oc = np.clip(1 - np.maximum(0, gf(h, 9, mode='wrap') - h) * 4 * ao, 0, 1); sv = lambda a, e, **k: Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(f'{O}/{n}_{e}', **k)
    sv(alb, 'a.jpg', quality=92); sv(v * .5 + .5, 'n.png'); sv(np.stack([oc, rug, h], -1), 'h.jpg', quality=90); print(n, flush=True)
def grietas(k, s, an=.02):
    w = nz(6, s + 1, 5) * .06; _, d, _ = vor(k, s, .09); return ss(an + w * .4, 0, d) * ss(.45, .62, nz(3, s + 2, 4))

def ladrillo():
    fil, co = 12, 5; y = Y * fil; f = y.astype(int); x = X * co + (f % 2) * .5 + (nz(8, 2, 3) - .5) * .02; c = np.floor(x).astype(int) % co; u, v = x % 1, y % 1; r = np.random.default_rng(1).random((fil, co)); dx = np.minimum(u, 1 - u) / co * fil * .45; dy = np.minimum(v, 1 - v)
    b = ss(.05, .13, np.minimum(dx * 2.2, dy) + (nz(40, 3, 4) - .5) * .07); g = nz(30, 4, 5); t = r[f, c]; h = b * (.62 + .18 * t) + g * .22 * (.4 + b * .6)
    a = mez(mez(col(.30, .15, .11), col(.42, .24, .17), t), col(.18, .12, .1), ss(.6, .9, g) * .5); a = mez(col(.36, .34, .31) * (.7 + .5 * g[..., None]), a, b); eff = ss(.55, .8, nz(5, 6, 5)); a = mez(a, col(.45, .44, .42), eff * .35); a = a * (.75 + .4 * nz(4, 7, 5))[..., None]; fin('ladrillo', a, h, .82 + .12 * g, 5)
def hormigon():
    g = nz(12, 11, 7); f = nz(90, 12, 3); cr = grietas(4, 13); p = vor(34, 14)[0]; por = ss(.12, .05, p) * ss(.5, .7, nz(10, 15, 3)); h = .55 + g * .22 + f * .06 - cr * .4 - por * .35; ch = ss(.55, .9, nz(5, 16, 5, ey=.25)); a = mez(col(.36, .355, .34), col(.47, .46, .44), g) * (.85 + .25 * f)[..., None]; a = mez(a, col(.17, .165, .155), np.maximum(cr * .8, ch * .45)); a = mez(a, col(.24, .2, .15), ss(.72, .9, nz(6, 17, 5)) * .5); fin('hormigon', a, h, .8 + .14 * f, 4)
def yeso(nombre, base, bajo, prop=.62, s=21):
    m0 = nz(4, s, 7) * .75 + nz(18, s + 1, 4) * .25; m0 = (m0 - m0.min()) / (m0.max() - m0.min()); pel = ss(prop, prop + .025, m0); bor = ss(prop - .05, prop, m0) - pel; g = nz(26, s + 2, 5); cr = grietas(5, s + 3, .015) * (1 - pel); h = .72 + g * .06 - pel * .34 - cr * .25 + bor * .06
    a = col(*base) * (.82 + .3 * nz(5, s + 4, 6))[..., None]; a = mez(a, a * col(.55, .5, .42), ss(.5, .85, nz(4, s + 5, 5, ey=.3)) * .7); a = mez(a, col(*bajo) * (.75 + .5 * g)[..., None], pel); a = mez(a, col(.13, .12, .11), cr * .8 + bor * .25); fin(nombre, a, h, .78 + .14 * g + pel * .06, 5)
def papel():
    # papel pintado años 80: rayas y rombos florales, con humedad y desgarros
    u = X * 6; k = np.minimum(u % 1, 1 - u % 1); ra = ss(.04, .06, k) * .5 + ss(.2, .22, k) * .5; fx, fy = (X * 6 + .5) % 1 - .5, (Y * 6 + (np.floor(X * 6 + .5) % 2) * .5) % 1 - .5; an = np.arctan2(fy, fx); rr = np.hypot(fx, fy); fl = ss(.02, 0, rr - .13 - .05 * np.cos(an * 5)); fl2 = ss(.015, 0, np.abs(rr - .2 - .02 * np.cos(an * 10)) - .008); g = nz(60, 31, 4)
    a = mez(col(.50, .45, .36), col(.45, .385, .29), ra); a = mez(a, col(.40, .27, .21), fl * .75); a = mez(a, col(.32, .33, .25), fl2 * .7); m0 = nz(3, 32, 7); hum = ss(.55, .8, nz(3, 33, 6, ey=.6)); bor = hum * (1 - ss(.75, .95, hum)); a = a * (.8 + .25 * nz(5, 34, 5))[..., None]; a = mez(a, a * col(.6, .52, .4), hum * .8); a = mez(a, col(.2, .15, .1), bor * .35); des = ss(.74, .75, m0); a = mez(a, col(.52, .5, .46) * (.8 + .3 * g)[..., None], des); ju = ss(.004, .0, np.abs((X * 2) % 1 - .5) / 2); h = .7 + g * .03 - des * .2 - ju * .1 + fl * .02 + ss(.70, .74, m0) * (1 - des) * .06; a = mez(a, col(.15, .12, .1), ju * .5); fin('papel', a, h, .74 + .12 * g + des * .1, 4)
def madera_suelo():
    # parqué de tablillas a testa
    fil, co = 10, 2; y = Y * fil; f = y.astype(int); r = np.random.default_rng(41); of = r.random(fil); x = X * co + of[f]; c = np.floor(x).astype(int) % co; u, v = x % 1, y % 1; t = r.random((fil, co))[f, c]; d = np.minimum(np.minimum(u, 1 - u) / co * fil, np.minimum(v, 1 - v)); b = ss(.012, .035, d); w = nz(3, 42, 4) * .5; gr = nz(4, 43, 6, .6, 1, 22); gr2 = nz(10, 44, 4, .5, 1, 30); g = np.roll(gr, 0) * .6 + gr2 * .4
    a = mez(col(.25, .155, .09), col(.38, .25, .15), np.clip(g * .7 + t * .5 - .1, 0, 1)); des = ss(.45, .75, nz(4, 45, 6)); a = mez(a, col(.34, .29, .235), des * .55); a = mez(col(.05, .038, .03), a, b); ar = ss(.93, .97, nz(5, 46, 3, .5, 1, 60)); a = mez(a, col(.12, .09, .07), ar * .5); h = b * (.7 + t * .06) + g * .07 - ar * .08; fin('parque', a, h, .5 + .3 * des + .1 * g, 4)
def madera(n, c1, c2, s, pint=None):
    g = nz(3, s, 6, .6, 14, 1) * .6 + nz(8, s + 1, 5, .55, 14, 1) * .4; k = vor(3, s + 2)[0]; nu = ss(.12, .03, k); a = mez(col(*c1), col(*c2), ss(.25, .8, g)); a = mez(a, col(*c1) * .4, nu * .8); h = .6 + g * .16 - nu * .1; ru = .68 + .2 * g
    if pint: 
        p0 = nz(5, s + 4, 6, .6, 2, .7); p = ss(.42, .46, p0); a = mez(a, col(*pint) * (.82 + .25 * nz(6, s + 5, 5))[..., None], p); h = h * (1 - p * .7) + p * (.62 + .02 * g); ru = ru * (1 - p) + p * .55
    a = a * (.72 + .4 * nz(4, s + 6, 5))[..., None]; fin(n, a, h, ru, 4)
def asfalto():
    f1, d, idc = vor(90, 51); r = np.random.default_rng(52).random(90 * 90)[idc]; p = ss(.55, .15, f1); g = nz(6, 53, 6); cr = np.maximum(grietas(3, 54, .02), grietas(7, 57, .012) * .7); a = mez(col(.052, .053, .056), col(.15, .15, .152), p * r) * (.75 + .5 * g)[..., None]; pa = ss(.6, .62, nz(2, 58, 3)); a = mez(a, a * .62, pa); a = mez(a, col(.018, .018, .018), cr); h = .5 + p * r * .22 + g * .2 - cr * .4; fin('asfalto', a, h, .82 + .1 * r - pa * .1, 4)
def acera():
    k = 5; u, v = X * k % 1, Y * k % 1; c = (Y * k).astype(int) * k + (X * k).astype(int); r = np.random.default_rng(61).random(k * k)[c]; d = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)); b = ss(.012, .035, d); q = 4; s1 = (u * q % 1 - .5), (v * q % 1 - .5); bo = ss(.42, .34, np.hypot(*s1)); g = nz(40, 62, 5); cr = grietas(4, 63); a = mez(col(.27, .265, .255), col(.37, .36, .345), r) * (.75 + .4 * g)[..., None]; a = mez(a, a * .75, 1 - bo); a = mez(col(.07, .068, .06), a, b); a = mez(a, col(.06, .06, .055), cr); a = a * (.7 + .5 * nz(3, 64, 5))[..., None]; h = b * (.55 + r * .1 + bo * .12) + g * .08 - cr * .3; fin('acera', a, h, .8 + .1 * g, 5)
def baldosa(n, k, c1, c2, s, dama=True, junta=(.16, .15, .13), rug=.28):
    u, v = X * k % 1, Y * k % 1; iy, ix = (Y * k).astype(int), (X * k).astype(int); r = np.random.default_rng(s).random((k, k))[iy, ix]; d = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)); b = ss(.01, .028, d); m = ((ix + iy) % 2).astype(float) if dama else r * .5; g = nz(20, s + 1, 6); ro = ss(.88, .9, r) * ss(.0, .06, np.abs(u - v + (g - .5) * .3) - .01); cr = grietas(5, s + 2, .012); su = ss(.4, .8, nz(4, s + 3, 6)); a = mez(col(*c1), col(*c2), m) * (.86 + .2 * g)[..., None] * (.9 + .15 * r)[..., None]; a = mez(a, a * col(.55, .5, .42), su * .7); a = mez(col(*junta), a, b); a = mez(a, col(.08, .07, .06), cr); h = b * (.68 + r * .03) - cr * .2 + g * .015; fin(n, a, h, np.clip(rug + su * .4 + (1 - b) * .4, 0, 1), 4)
def oxido(n, pint, prop, s):
    m = nz(5, s, 7) * .7 + nz(22, s + 1, 4) * .3; m = (m - m.min()) / (m.max() - m.min()); ox = ss(prop, prop + .05, m); g = nz(50, s + 2, 5); a = mez(col(*pint) * (.85 + .25 * nz(5, s + 3, 5))[..., None], mez(col(.13, .06, .035), col(.30, .15, .075), g), ox); ch = ss(.6, .95, nz(8, s + 4, 5, .55, 3, .2)); a = mez(a, col(.2, .1, .055), ch * .55 * (1 - ox)); h = .7 - ox * .12 + ox * g * .2 + g * .015; fin(n, a, h, .45 + ox * .45 + g * .08, 5)
def tela(n, c, s):
    k = 128; w = (np.sin(X * k * 2 * np.pi) * .5 + .5) * ((np.floor(Y * k) % 2)) + (np.sin(Y * k * 2 * np.pi) * .5 + .5) * (1 - np.floor(X * k) % 2); w = gf(w, .8, mode='wrap'); g = nz(5, s, 6); a = col(*c) * (.7 + .35 * w * .6 + .3 * g)[..., None]; a = mez(a, a * col(.6, .55, .48), ss(.5, .8, nz(4, s + 1, 5)) * .7); fin(n, a, .5 + w * .12 + g * .2, .9 + .06 * w, 2.5)
def ceniza():
    g = nz(7, 91, 7, .58); f = nz(110, 92, 3); f1, _, idc = vor(70, 93); es = ss(.3, .1, f1) * (np.random.default_rng(94).random(4900)[idc] > .72); a = mez(col(.27, .272, .278), col(.42, .42, .425), g) * (.88 + .2 * f)[..., None]; a = mez(a, col(.11, .11, .112), es * .7); fin('ceniza', a, .4 + g * .42 + f * .08 + es * .06, .95 + 0 * g, 3.5)
def manchas():
    # R: suciedad amplia · G: chorretones verticales · B: detalle/desgaste
    ch = nz(9, 101, 6, .55, 3, .18); Image.fromarray((np.stack([nz(4, 100, 7), ch, nz(24, 102, 6)], -1) * 255).astype(np.uint8)).save(f'{O}/manchas.png'); print('manchas')
T = {'ladrillo': ladrillo, 'hormigon': hormigon, 'yeso': lambda: yeso('yeso', (.47, .45, .40), (.38, .31, .25), .66), 'fachada': lambda: yeso('fachada', (.45, .39, .30), (.33, .22, .17), .7, 121), 'fachada_b': lambda: yeso('fachada_b', (.37, .40, .40), (.35, .31, .27), .72, 141), 'papel': papel, 'parque': madera_suelo, 'madera_oscura': lambda: madera('madera_oscura', (.085, .05, .032), (.2, .125, .078), 71), 'madera_clara': lambda: madera('madera_clara', (.21, .155, .105), (.36, .28, .195), 76), 'madera_pintada': lambda: madera('madera_pintada', (.2, .15, .1), (.32, .25, .18), 81, (.44, .455, .43)), 'asfalto': asfalto, 'acera': acera, 'baldosa': lambda: baldosa('baldosa', 6, (.42, .40, .36), (.17, .13, .11), 111), 'azulejo': lambda: baldosa('azulejo', 7, (.50, .52, .50), (.56, .57, .54), 115, False, (.2, .19, .17), .16), 'linoleo': lambda: baldosa('linoleo', 3, (.34, .38, .37), (.40, .43, .41), 118, True, (.2, .22, .21), .3), 'oxido': lambda: oxido('oxido', (.2, .2, .2), .36, 131), 'metal_pintado': lambda: oxido('metal_pintado', (.25, .28, .27), .7, 136), 'tela': lambda: tela('tela', (.55, .55, .55), 151), 'ceniza': ceniza, 'manchas': manchas}
if __name__ == '__main__':
    for k in sys.argv[1:] or T: T[k]()
