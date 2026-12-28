"""Reparto de AUSENCIA: define cada personaje, pinta sus texturas y exporta GLB.
Uso: python personajes.py [nombre ...]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from humano import *
from PIL import Image, ImageFilter
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/art/characters'); os.makedirs(OUT + '/tex', exist_ok=True)
from scipy.ndimage import gaussian_filter
def blur(a, r): return gaussian_filter(a.astype(np.float32), r)
RNG = np.random.default_rng(33)

# ---------- utilidades de imagen
def img(r, n=2048): return np.asarray(Image.open(r).convert('RGB').resize((n, n), Image.LANCZOS)).astype(np.float32) / 255
def guarda(a, n, q=93): Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/tex/{n}.jpg', quality=q)
def ruido(n, esc, oct=5, semilla=0):
    r = np.random.default_rng(semilla); o = np.zeros((n, n), np.float32); a = 1; t = 0
    for i in range(oct):
        k = max(2, int(esc * 2 ** i)); k = min(k, n); g = r.random((k, k)).astype(np.float32)
        o += a * np.asarray(Image.fromarray(np.pad(g, ((0, 1), (0, 1)), 'wrap')).resize((n, n), Image.BICUBIC)); t += a; a *= .55
    o /= t; return (o - o.min()) / (o.max() - o.min())
def desat(a, k): l = (a @ np.array([.3, .59, .11], np.float32))[..., None]; return a * (1 - k) + l * k
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

BF = BASE.gr == BASE.nom.index('body')
def mapa_pos(co, n=1024):
    """Rasteriza posición 3D del cuerpo sobre su UV."""
    M = np.zeros((n, n, 3), np.float32); ok = np.zeros((n, n), bool); fv, fu = BASE.fv[BF], BASE.fu[BF]
    for q, u in zip(np.concatenate([fv[:, :3], fv[:, [0, 2, 3]]]), np.concatenate([fu[:, :3], fu[:, [0, 2, 3]]])):
        p = BASE.uv[u] * [n, -n] + [0, n]; x0, y0 = np.floor(p.min(0)).astype(int) - 1; x1, y1 = np.ceil(p.max(0)).astype(int) + 1
        x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, n - 1), min(y1, n - 1)
        if x1 <= x0 or y1 <= y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); a, b, c = p
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9: continue
        l1 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / d; l2 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d; l3 = 1 - l1 - l2
        m = (l1 > -.15) & (l2 > -.15) & (l3 > -.15); M[Y[m].astype(int), X[m].astype(int)] = (l1[m][:, None] * co[q[0]] + l2[m][:, None] * co[q[1]] + l3[m][:, None] * co[q[2]]); ok[Y[m].astype(int), X[m].astype(int)] = True
    return M, ok

def carga_t(*rs):
    """[(ruta relativa a targets, fuerza)] -> deltas"""
    o = np.zeros_like(BASE.co)
    for r, k in rs:
        i, d = target(f'{MP}/targets/{r}.target.gz')
        if len(i): o[i] += d * k
    return o
def par(r, k): return [(r.replace('*', 'l'), k), (r.replace('*', 'r'), k)]

U = 'expression/units/caucasian/'
MORPHS = {
 'parpadeo': [(U + 'eye-left-closure', 1), (U + 'eye-right-closure', 1)],
 'boca_abierta': [(U + 'mouth-open', 1)],
 'tristeza': [(U + 'eyebrows-left-inner-up', 1), (U + 'eyebrows-right-inner-up', 1), (U + 'mouth-depression', .7)],
 'ira': [(U + 'eyebrows-left-down', 1), (U + 'eyebrows-right-down', 1), (U + 'mouth-compression', .5), (U + 'nose-compression', .6)],
 'miedo': [(U + 'eyebrows-left-up', .8), (U + 'eyebrows-right-up', .8), (U + 'eye-left-opened-up', 1), (U + 'eye-right-opened-up', 1), (U + 'mouth-retraction', .5)],
 'sonrisa': [(U + 'mouth-corner-puller', 1), (U + 'mouth-upward-retraction', .35)],
 'entorna': [(U + 'eye-left-slit', .8), (U + 'eye-right-slit', .8)],
}
C = f'{MH}/clothes/'
_pr = {}
def prenda(r):
    if r not in _pr: _pr[r] = Prenda(r)
    return _pr[r]

def flequillo(h, k):
    def f(co):
        d = h.esc_cara; y0 = h.J['ojo_l'][1]; z0 = h.J['ojo_l'][2]; co = co.copy()
        w = ss(z0 - 1.1 * d, z0 - .1 * d, co[:, 2]) * ss(y0 + 1.7 * d, y0 + .1 * d, co[:, 1]); co[:, 1] += w * k * d; return co
    return f

def pieza_prenda(nombre, r, h, mor=None, infla=0., filtro=None, forma=None):
    p = prenda(r); co = p.ajusta(h.co)
    if forma: co = forma(co)
    if infla: 
        tri = np.concatenate([p.m.fv[:, :3], p.m.fv[:, [0, 2, 3]]]); co = co + normales(co, tri) * infla
    W = (WB[p.ref] * p.w[..., None]).sum(1); W = np.maximum(W, 0); s = W.sum(1, keepdims=True); W = W / np.maximum(s, 1e-9)
    mo = {k: co + (p.ajusta(h.co + d) - p.ajusta(h.co)) for k, d in (mor or {}).items()}
    f = np.ones(len(p.m.fv), bool) if filtro is None else filtro(p)
    return Pieza(nombre, co, p.m.fv[f], p.m.fu[f], p.m.uv, W, mo)

def ojos(h, r=f'{MH}/eyes/low-poly/low-poly'):
    p = prenda(r); co = p.ajusta(h.co); izq = co[:, 0] > 0; W = np.zeros((len(co), len(HUESOS)))
    W[izq, HUESOS.index('ojo_l')] = 1; W[~izq, HUESOS.index('ojo_r')] = 1
    for l, m in (('l', izq), ('r', ~izq)): h.J['ojo_' + l] = (co[m].min(0) + co[m].max(0)) / 2
    return Pieza('ojos', co, p.m.fv, p.m.fu, p.m.uv, W, {})

# ---------- pintura de piel
def pinta_piel(nombre, base, h, estado='sano', barba=0., suciedad=.3, palido=0., n=2048, sangre=0., semilla=1, tinte=(1, 1, 1)):
    a = img(f'{MH}/skins/textures/{base}.png', n); M, ok = mapa_pos(h.co, 1024); up = lambda m: np.asarray(Image.fromarray(m.astype(np.float32)).resize((n, n), Image.BILINEAR))
    oj = h.J['ojo_l']; ex, ey, ez = oj; e = h.esc_cara; x, y, z = (M[..., i] for i in range(3)); ax = np.abs(x)
    cara = ok & (y > ey - 1.6 * e) & (z > ez - 1.3 * e)
    # landmarks relativos al ojo, en unidades de distancia ojo-boca
    by = h.boca[1]; bz = h.boca[2]; d_ob = ey - by
    if barba > 0:
        u = (ey - y) / d_ob; axn = ax / d_ob; zz = (z - bz) / d_ob
        umin = np.interp(axn, [0, .3, .55, .8, 1.], [.66, .68, 1., .8, .1]); m = ss(-.05, .14, u - umin) * ss(2.6, 1.9, u) * ss(-1.7, -1.4, zz)
        lab = np.sqrt((x / (.46 * d_ob)) ** 2 + ((y - by) / (.17 * d_ob)) ** 2 + ((z - bz) / (.8 * d_ob)) ** 2); m = m * ss(.85, 1.15, lab)
        m = np.where(cara, m, 0); m = up(blur(m, 3)); r = np.random.default_rng(5); pel = r.random((n, n)).astype(np.float32)
        v = blur(pel, .7); v = np.stack([np.roll(v, (0, i), (0, 1)) for i in range(5)]).mean(0); v = ss(np.percentile(v, 30), np.percentile(v, 78), v); den = ruido(n, 14, 4, 9) * .5 + .6
        k = (m * barba * (.38 + .62 * v) * den)[..., None]; a = a * (1 - np.clip(k, 0, .93)) + np.array([.10, .078, .066]) * np.clip(k, 0, .93)
    # ojeras
    oje = np.exp(-(((ax - ex) / (.42 * d_ob)) ** 2 + ((y - (ey - .22 * d_ob)) / (.2 * d_ob)) ** 2)) * cara
    gen = np.exp(-(((ax - ex) / (.5 * d_ob)) ** 2 + ((y - ey) / (.38 * d_ob)) ** 2)) * cara
    f1 = {'sano': .22, 'cansado': .6, 'enfermo': .5, 'infectado': 1.}[estado]; k = up(oje)[..., None] * f1; a = a * (1 - k * np.array([.35, .5, .42]))
    if estado == 'cansado': a = a * (1 - .10 * up(gen)[..., None])
    nz = ruido(n, 6, 6, semilla); nf = ruido(n, 60, 4, semilla + 1)
    if estado == 'infectado':
        a = desat(a, .62); a = a * np.array([.80, .83, .78]); a = a * (1 - up(gen)[..., None] * .62 * np.array([.75, 1, .95]))
        ven = np.abs(ruido(n, 18, 5, semilla + 7) - .5) * 2; ven = 1 - ss(.0, .07, ven); a = a * (1 - (ven * ss(.35, .7, nz))[..., None] * np.array([.42, .34, .26]))
        les = ss(.62, .78, ruido(n, 10, 5, semilla + 3)); a = a * (1 - les[..., None] * np.array([.35, .6, .6]))
        lab = np.exp(-((x / (.6 * d_ob)) ** 2 + ((y - by + .12 * d_ob) / (.45 * d_ob)) ** 2 + ((z - bz) / (1. * d_ob)) ** 2)) * cara; s = np.clip(up(lab) * (.55 + nf) * sangre * 1.5 - .25, 0, 1)[..., None]
        esc = np.where((y < by) & cara, np.exp(-(x / (.33 * d_ob)) ** 2), 0); s = np.maximum(s, (up(esc) * sangre * ss(.4, .6, nf))[..., None] * .8); a = a * (1 - s) + np.array([.10, .018, .016]) * s
    elif palido: a = desat(a, palido * .45) * (1 - palido * np.array([.02, .05, .02])) + palido * .05
    suc = ss(.45, .8, nz) * suciedad; a = a * (1 - suc[..., None] * np.array([.42, .45, .47])); a = desat(a, .12) * np.array(tinte); guarda(a, nombre)

def tela(nombre, r, suc=.35, fn=None, n=2048, sangre=0., semilla=4, roto=False):
    a = img(r, n)
    if fn: a = fn(a)
    m = ss(.4, .85, ruido(n, 7, 6, semilla)) * suc; f = ruido(n, 90, 3, semilla + 1); a = a * (1 - m[..., None] * np.array([.45, .47, .5])) * (.9 + .16 * f[..., None])
    pol = ss(.55, .9, ruido(n, 12, 5, semilla + 2)) * suc * .35; a = a * (1 - pol[..., None]) + np.array([.42, .42, .41]) * pol[..., None]
    if sangre: s = ss(.62 - sangre * .15, .74 - sangre * .15, ruido(n, 5, 6, semilla + 8)); a = a * (1 - s[..., None] * .9) + np.array([.075, .016, .014]) * s[..., None] * .9
    guarda(a, nombre)
def normal(nombre, r, n=1024): Image.open(r).convert('RGB').resize((n, n), Image.LANCZOS).save(f'{OUT}/tex/{nombre}.png')

def hsv_mask(a):
    mx, mn = a.max(-1), a.min(-1); s = (mx - mn) / np.maximum(mx, 1e-4); return a[..., 0], a[..., 1], a[..., 2], s, mx
def f_joe(a):
    r, g, b, s, v = hsv_mask(a); rojo = ((r > g * 1.18) & (r > b * 1.05))[..., None]; azul = ((b > r * 1.12))[..., None]
    a = np.where(rojo, desat(a, .55) * [.85, .78, .74], a); return np.where(azul, desat(a, .5) * .62, a)
def f_ray(a):
    n = len(a); a = a.copy(); q = lambda v: int(v * n)
    y0, y1, x0, x1 = q(.095), q(.255), q(.49), q(.70); d = q(.36); a[y0:y1, x0:x1] = a[y0:y1, x0 - d:x1 - d]
    r, g, b, s, v = hsv_mask(a); jean = np.zeros((n, n), bool); jean[q(.415):, :q(.79)] = True
    l = (a @ np.array([.3, .59, .11]))[..., None]; az = ((b > r * 1.25) & (s > .45) & ~jean)[..., None]; na = ((r > b * 1.4) & (s > .45) & ~jean)[..., None]
    o = np.where(az, l * np.array([1.95, 1.2, .5]) * .9, np.where(na, l * np.array([.62, .36, .16]), a)); return np.where(jean[..., None], desat(o, .55) * .6, o)
def gris(k, t=(1, 1, 1), d=.7): return lambda a: desat(a, d) * k * np.array(t)

def recorta_alfa(nombre, r, n=1024, tinte=(1, 1, 1), d=0.):
    a = Image.open(r).convert('RGBA').resize((n, n), Image.LANCZOS); v = np.asarray(a).astype(np.float32) / 255; c = desat(v[..., :3], d) * np.array(tinte)
    # dilata color bajo alfa para evitar halos
    w = v[..., 3:4]; bl = np.stack([blur(c[..., i] * w[..., 0], 6) for i in range(3)], -1); wb = blur(w[..., 0], 6)[..., None]
    c = np.where(w > .5, c, bl / np.maximum(wb, 1e-3)); Image.fromarray((np.clip(np.concatenate([c, w], -1), 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/tex/{nombre}.png')

def cuerpo(m, rasgos, joroba=0):
    co = BASE.co + macro(*m) + carga_t(*rasgos); h = Humano(co); ojos(h)
    ip, dp = target(f'{MP}/targets/expression/units/caucasian/mouth-pursing.target.gz'); m_ = np.linalg.norm(dp, axis=1); ip = ip[(m_ > np.percentile(m_, 80)) & (ip < 13380)]; h.boca = np.array([0, co[ip, 1].mean(), 0])
    # frente de la boca: vértice de piel más adelantado a esa altura
    cc = co[:13380]; sel = (np.abs(cc[:, 0]) < .1) & (np.abs(cc[:, 1] - h.boca[1]) < .12); h.boca = np.array([0, h.boca[1], cc[sel, 2].max()]); h.esc_cara = h.J['ojo_l'][1] - h.boca[1]
    return h

def monta(nombre, h, ropa, pelo, anims, extra=None, cejas='eyebrow002', zap='shoes04', forma_pelo=None):
    mor = {k: carga_t(*v) for k, v in MORPHS.items()}; bor = None
    for r in ropa: b = prenda(r[1]).borra; bor = b if bor is None else (bor & b)
    if zap: bor = bor | prenda(C + f'{zap}/{zap}').borra
    vis = np.ones(len(h.co), bool); vis[list(bor)] = False; fk = BF & vis[BASE.fv].any(1)
    piel = Pieza('piel', h.co, BASE.fv[fk], BASE.fu[fk], BASE.uv, WB, {k: h.co + d for k, d in mor.items()})
    cab = [piel, ojos(h), pieza_prenda('dientes', f'{MH}/teeth/teeth_base/teeth_base', h, mor), pieza_prenda('pestanas', f'{MH}/eyelashes/eyelashes01/eyelashes01', h, mor), pieza_prenda('cejas', f'{MH}/eyebrows/{cejas}/{cejas}', h, mor)]
    mallas = [('Cabeza', cab, list(MORPHS))]
    if pelo: mallas.append(('Pelo', [pieza_prenda('pelo', f'{MH}/hair/{pelo}/{pelo}', h, forma=forma_pelo)], []))
    for r in ropa: mallas.append((r[0], [pieza_prenda(r[2], r[1], h, **(r[3] if len(r) > 3 else {}))], []))
    if zap: mallas.append(('Zapatos', [pieza_prenda('zapatos', C + f'{zap}/{zap}', h)], []))
    exporta(f'{OUT}/{nombre}.glb', h, mallas, anims); mt = {k: {'vel': round(c['vel'] * .1, 4), 'dur': round(c['dur'], 4), 'bucle': c['bucle']} for k, c in anims.items()}
    meta = {'altura': round(float(h.co[:13380, 1].max() - h.suelo) * .1, 3), 'ojo': [round(float(v) * .1, 4) for v in (h.J['ojo_l'] - [0, h.suelo, 0])], 'cadera': round(h.hp * .1, 4), 'anims': mt}
    json.dump(meta, open(f'{OUT}/{nombre}.json', 'w'), indent=1); print(nombre, meta['altura'], {k: (v['vel'], v['dur']) for k, v in mt.items()}, os.path.getsize(f'{OUT}/{nombre}.glb') // 1000, 'kB', flush=True)

CL = {
 # comunes
 'idle': dict(nombre='77_02', a=.3, b=7.6, bucle=(3, 6.5), cabeza_arriba=16),
 'caminar': dict(nombre='105_13', a=2.2, b=11, bucle=(.9, 1.6), vmin=.5, cabeza_arriba=10),
 'caminar_normal': dict(nombre='104_02', bucle=(.8, 1.5), vmin=.8),
 'trote': dict(nombre='16_35', bucle=(.55, .85), vmin=2),
 'agachado_idle': dict(nombre='140_06', a=15, b=29, bucle=(3, 7)),
 'agachado': dict(nombre='136_09', a=3.5, b=9.2, bucle=(1., 1.9), vmin=.4),
}
JOE = dict(CL, **{
 'mano': dict(nombre='22_08', bucle=(.8, 1.35), vmin=.5), 'beber': dict(nombre='80_40', a=1.4, b=6.2, puno=(.35, .75)),
 'coger': dict(nombre='111_17', a=.15, b=3.0), 'martillar': dict(nombre='62_07', a=2.4, b=7.2, bucle=(.6, 2.6), puno=(.5, 1.)),
 'ataque_1': dict(nombre='124_07', a=7.95, b=9.35, puno=(.9, 1.), vel=1.15), 'ataque_2': dict(nombre='79_01', a=.45, b=1.75, puno=(.9, 1.), vel=1.1), 'ataque_3': dict(nombre='79_01', a=2.05, b=3.3, puno=(.9, 1.), vel=1.1),
 'proteger': dict(nombre='22_10', a=.1, b=4.2, puno=(.2, .9)), 'arrodilla': dict(nombre='23_03', a=.1, b=2.2), 'arrodillado': dict(nombre='23_03', a=1.5, b=4.6, bucle=(1.4, 2.8)), 'arrodilla_sube': dict(nombre='23_03', a=4.4, b=5.6),
 'sentado_cara': dict(nombre='22_03', a=.4, b=5.9, bucle=(2.5, 5)), 'sentado_suelo': dict(nombre='111_12', a=6., b=7.5, bucle=(.8, 1.4)), 'tambalea': dict(nombre='22_12', a=.05, b=1.25), 'cae': dict(nombre='90_18', a=.45, b=2.6),
 'miedo': dict(nombre='79_73', a=2.4, b=5.6, bucle=(1.5, 3)), 'levanta': dict(nombre='139_16', a=1.0, b=4.1), 'mira_alrededor': dict(nombre='139_02', a=1, b=12, bucle=(4, 9)), 'llora': dict(nombre='80_46', a=1.9, b=7, bucle=(2.5, 5)), 'golpea_puerta': dict(nombre='82_16', a=4.2, b=9.6, bucle=(1.5, 4), puno=(.9, .9)),
})
RAY = dict(CL, **{
 'caminar': dict(nombre='104_02', bucle=(.8, 1.5), vmin=.8, puno=(.3, .3)), 'mano': dict(nombre='23_08', bucle=(.8, 1.35), vmin=.5), 'trote': dict(nombre='09_01', bucle=(.55, .85), vmin=2),
 'idle_miedo': dict(nombre='80_41', a=2.2, b=7.4, bucle=(2, 4.6), encorva=8), 'encoge': dict(nombre='23_10', a=.2, b=4.2, puno=(.7, .7)), 'encogido': dict(nombre='23_10', a=2.0, b=3.7, bucle=(.8, 1.5), puno=(.7, .7)),
 'cae': dict(nombre='90_18', a=.45, b=1.7), 'sentado': dict(nombre='111_12', a=6., b=7.5, bucle=(.8, 1.4)), 'dormir': dict(nombre='113_08', a=5.6, b=9.2, bucle=(2, 3.4), suelo=True), 'despierta': dict(nombre='113_08', a=9.6, b=13.9), 'jugar': dict(nombre='139_06', bucle=(2, 6)),
 'abraza': dict(nombre='22_05', bucle=None, a=.1, b=3.5),
})
INF = {
 'idle': dict(nombre='137_15', a=2, b=25, bucle=(4, 9), encorva=16, cabeza_arriba=6, puno=(.5, .3)), 'mira': dict(nombre='139_02', a=1, b=12, bucle=(3.5, 8), encorva=10, cabeza_arriba=12, puno=(.55, .4)),
 'arrastra': dict(nombre='91_25', a=2.5, b=11.5, bucle=(1.2, 2.6), vmin=.4, encorva=14, cabeza_arriba=10, puno=(.5, .3)), 'lento': dict(nombre='137_33', a=2, b=10, bucle=(1., 2.4), vmin=.3, cabeza_arriba=25, puno=(.5, .5)),
 'herido': dict(nombre='139_22', bucle=(1., 2.2), vmin=.4, encorva=10, cabeza_arriba=8, puno=(.6, .3)), 'embiste': dict(nombre='104_41', a=2.8, b=11, bucle=(.9, 2.2), vmin=.5, encorva=16, cabeza_arriba=10, puno=(.5, .45)),
 'golpea_puerta': dict(nombre='82_16', a=4.2, b=9.6, bucle=(1.5, 4), puno=(.9, .9), encorva=8), 'golpeado': dict(nombre='22_12', a=.05, b=1.1, encorva=8), 'muere': dict(nombre='90_18', a=.5, b=2.6), 'levanta': dict(nombre='140_01', a=1.2, b=5.2, encorva=5), 'agachado_come': dict(nombre='139_06', bucle=(2, 6), encorva=10),
}
ELI = {'idle': CL['idle'], 'caminar': CL['caminar_normal'], 'tumbada': dict(nombre='111_12', a=11.8, b=13.4, bucle=(.8, 1.4))}

def anim(h, d): return {k: h.clip(**v) for k, v in d.items()}
CARA_J = [('chin/chin-width-incr', .4), ('chin/chin-prominent-incr', .3), ('nose/nose-hump-incr', .45), ('nose/nose-point-down', .25), ('head/head-rectangular', .5), ('cheek/l-cheek-volume-decr', .5), ('cheek/r-cheek-volume-decr', .5), ('eyebrows/eyebrows-trans-down', .3)] + par('eyes/*-eye-bag-incr', .6)
def sobra(p):
    a = img(C + 'male_casualsuit05/male_casualsuit05_diffuse.png', 512); u = p.m.uv[p.m.fu].mean(1); c = a[np.clip(((1 - u[:, 1]) * 512).astype(int), 0, 511), np.clip((u[:, 0] * 512).astype(int), 0, 511)]
    return (c[:, 1] >= c[:, 0] * .98) & (c[:, 1] >= c[:, 2] * .98) & (c.max(1) < .5)

def existe(l): return [(r, k) for r, k in l if os.path.exists(f'{MP}/targets/{r}.target.gz') or print('falta', r)]
S5, S3, S2 = (C + f'male_casualsuit0{i}/male_casualsuit0{i}' for i in (5, 3, 2))

def joe():
    h = cuerpo((1, .63, .56, .52, .58), existe(CARA_J)); pinta_piel('joe_piel', 'middleage_lightskinned_male_diffuse', h, 'cansado', barba=.95, suciedad=.38)
    tela('joe_ropa', S5 + '_diffuse.png', .5, f_joe); normal('joe_ropa_n', S5 + '_normal.png'); tela('joe_camisa', S3 + '_diffuse.png', .5, f_joe); normal('joe_camisa_n', S3 + '_normal.png')
    tela('zapatos_a', C + 'shoes04/shoes04_diffuse.png', .7, gris(.6, (1, .92, .85), .35), 1024); recorta_alfa('joe_pelo', f'{MH}/hair/short02/short02_diffuse.png', 1024, (.62, .55, .5), .25)
    recorta_alfa('cejas_oscuras', f'{MH}/eyebrows/eyebrow002/eyebrow002.png', 512, (.5, .4, .35)); recorta_alfa('pestanas', f'{MH}/eyelashes/eyelashes01/eyelashes01.png', 512); guarda(img(f'{MH}/teeth/materials/teeth.png', 512) * [.8, .74, .62], 'dientes')
    for o in ('grey', 'brown'): guarda(img(f'{MH}/eyes/materials/{o}_eye.png', 1024) * .92, f'ojo_{o}')
    monta('joe', h, [('Ropa', S5, 'ropa'), ('Camisa', S3, 'camisa')], 'short02', anim(h, JOE))
def ray():
    h = cuerpo((.85, .135, .42, .42, .55), existe([('head/head-oval', .3), ('cheek/l-cheek-volume-incr', .3), ('cheek/r-cheek-volume-incr', .3)] + par('eyes/*-eye-scale-incr', .35) + [('eyebrows/eyebrows-angle-up', .8)])); pinta_piel('ray_piel', 'young_lightskinned_male_diffuse2', h, 'sano', suciedad=.3, palido=.35)
    tela('ray_ropa', S2 + '_diffuse.png', .45, f_ray); normal('ray_ropa_n', S2 + '_normal.png'); tela('zapatos_b', C + 'shoes06/shoes06_diffuse.png', .7, gris(.55, d=.6), 1024); recorta_alfa('ray_pelo', f'{MH}/hair/short03/short03_diffuse.png', 1024, (.72, .72, .7), .3)
    g = guarda(desat(img(f'{MH}/eyes/materials/brown_eye.png', 1024), .8) * np.array([1.05, .9, .76]), 'ojo_brown')
    monta('ray', h, [('Ropa', S2, 'ropa'), ('Chaqueta', S5, 'chaqueta', dict(infla=.14, filtro=sobra))], 'short03', anim(h, RAY), zap='shoes06', cejas='eyebrow002', forma_pelo=flequillo(h, .55))
def ojo_inf():
    a = img(f'{MH}/eyes/materials/ice_eye.png', 1024); a = desat(a, .85); a = a * .72 + .16; v = ss(.6, .75, ruido(1024, 20, 4, 3))[..., None]; guarda(a * (1 - v * [.1, .5, .5]) * [1, .93, .86], 'ojo_infectado')
def inf_a():
    ojo_inf(); h = cuerpo((1, .55, .35, .3, .55), existe([('head/head-diamond', .5), ('cheek/l-cheek-volume-decr', 1), ('cheek/r-cheek-volume-decr', 1)])); pinta_piel('inf_a_piel', 'young_lightskinned_male_diffuse3', h, 'infectado', sangre=.55, suciedad=.6, semilla=11)
    tela('inf_a_ropa', S3 + '_diffuse.png', .9, gris(.55, (1, .95, .88), .75), sangre=.4, semilla=14); normal('inf_a_ropa_n', S3 + '_normal.png'); recorta_alfa('inf_pelo', f'{MH}/hair/short04/short04_diffuse.png', 1024, (.8, .75, .7), .4)
    monta('inf_a', h, [('Ropa', S3, 'ropa')], 'short04', anim(h, INF))
def inf_b():
    h = cuerpo((0, .52, .4, .35, .45), existe([('cheek/l-cheek-volume-decr', 1), ('cheek/r-cheek-volume-decr', 1)])); pinta_piel('inf_b_piel', 'middleage_lightskinned_female_diffuse', h, 'infectado', sangre=1., suciedad=.6, semilla=21); r = C + 'female_casualsuit01/female_casualsuit01'
    def f(a): n = len(a); a = a.copy(); q = lambda v: int(v * n); y0, y1, x0, x1 = q(.13), q(.30), q(.68), q(.86); a[y0:y1, x0:x1] = a[y0:y1, x0 - q(.48):x1 - q(.48)]; return desat(a, .7) * np.array([.75, .68, .66])
    tela('inf_b_ropa', r + '_diffuse.png', .95, f, sangre=.8, semilla=24); normal('inf_b_ropa_n', r + '_normal.png'); recorta_alfa('inf_b_pelo', f'{MH}/hair/bob01/bob01_diffuse.png', 1024, (.9, .85, .8), .3); monta('inf_b', h, [('Ropa', r, 'ropa')], 'bob01', anim(h, INF), zap=None, cejas='eyebrow010')
def inf_c():
    h = cuerpo((1, .74, .4, .45, .66), existe([('head/head-invertedtriangular', .5), ('nose/nose-hump-incr', .6), ('cheek/l-cheek-volume-decr', 1), ('cheek/r-cheek-volume-decr', 1)])); pinta_piel('inf_c_piel', 'old_lightskinned_male_diffuse', h, 'infectado', sangre=.35, suciedad=.5, semilla=31); r = C + 'male_elegantsuit01/male_elegantsuit01'
    tela('inf_c_ropa', r + '_diffuse.png', .9, lambda a: a * 1.5 + .012, sangre=.25, semilla=34); normal('inf_c_ropa_n', C + 'male_casualsuit01/male_casualsuit01_normal.png', 64); recorta_alfa('inf_c_pelo', f'{MH}/hair/short01/short01_diffuse.png', 1024, (1.5, 1.45, 1.4), .8); monta('inf_c', h, [('Ropa', r, 'ropa')], 'short01', anim(h, INF), zap='shoes03')
def tom():
    h = cuerpo((1, .57, .5, .35, .62), existe(CARA_J + [('cheek/l-cheek-volume-decr', .6), ('cheek/r-cheek-volume-decr', .6)])); pinta_piel('tom_piel', 'young_lightskinned_male_diffuse2', h, 'infectado', barba=.6, sangre=.15, suciedad=.6, semilla=41); r = C + 'male_worksuit01/male_worksuit01'
    tela('tom_ropa', r + '_diffuse.png', .9, gris(.5, (.95, 1, 1.05), .55), semilla=44, sangre=.1); normal('tom_ropa_n', r + '_normal.png'); recorta_alfa('tom_pelo', f'{MH}/hair/short02/short02_diffuse.png', 1024, (.7, .6, .52), .2); monta('tom', h, [('Ropa', r, 'ropa')], 'short02', anim(h, INF))
def elisabeth():
    h = cuerpo((0, .53, .4, .38, .5), existe([('head/head-oval', .5), ('cheek/l-cheek-volume-decr', .5), ('cheek/r-cheek-volume-decr', .5)])); pinta_piel('eli_piel', 'middleage_lightskinned_female_diffuse2', h, 'enfermo', suciedad=0, palido=.7); r = C + 'female_elegantsuit01/female_elegantsuit01'
    tela('eli_ropa', r + '_diffuse.png', .1, lambda a: desat(a, .5) * .6 + .3); normal('eli_ropa_n', r + '_normal.png'); recorta_alfa('eli_pelo', f'{MH}/hair/long01/long01_diffuse.png', 1024, (1.25, 1.02, .85), .1); monta('elisabeth', h, [('Ropa', r, 'ropa')], 'long01', anim(h, ELI), zap=None, cejas='eyebrow010')
if __name__ == '__main__':
    for n in sys.argv[1:] or ['joe', 'ray', 'inf_a', 'inf_b', 'inf_c', 'tom', 'elisabeth']: globals()[n]()
