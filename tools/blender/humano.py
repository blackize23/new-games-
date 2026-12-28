"""Generador de humanos de AUSENCIA.

Construye cuerpos a partir de la malla base y los morphs CC0 de MakeHuman, ajusta ropa,
pelo, ojos y dientes, añade morphs faciales, esqueleto con reposo de ejes identidad y
animaciones redirigidas desde BVH (CMU). Escribe GLB directamente, sin pasar por Blender.

Rutas de los datos de origen: variables de entorno MH_DATA, MPFB_DATA, BVH_DIR.
"""
import os, gzip, json, struct
import numpy as np
from scipy.spatial.transform import Rotation as R

MH = os.environ.get('MH_DATA', '/tmp/claude-0/s/983925513913/scratchpad/dl/mh/usr/share/makehuman/data')
MP = os.environ.get('MPFB_DATA', '/home/user/makehumancommunity/mpfb2/src/mpfb/data')
BV = os.environ.get('BVH_DIR', '/tmp/claude-0/s/983925513913/scratchpad/bvh')

# ---------------------------------------------------------------- malla base
class Malla:
    def __init__(s, ruta):
        d = np.load(ruta, allow_pickle=True)
        s.co = d['coord'].astype(np.float64); s.uv = d['texco'].astype(np.float64)
        s.fv = d['fvert'].astype(int); s.fu = d['fuvs'].astype(int); s.gr = d['group'].astype(int)
        raw = d['fgstr'].tobytes(); idx = list(d['fgidx']) + [len(raw)]
        s.nom = [raw[idx[i]:idx[i + 1]].decode() for i in range(len(idx) - 1)]

BASE = Malla(f'{MH}/3dobjs/base.npz')

def target(ruta):
    """Lee un .target.gz -> (indices, deltas)."""
    ix, dl = [], []
    with gzip.open(ruta, 'rt') as f:
        for l in f:
            if l.startswith('#') or not l.strip(): continue
            p = l.split(); ix.append(int(p[0])); dl.append([float(x) for x in p[1:4]])
    return np.array(ix, int), np.array(dl).reshape(-1, 3)

def macro(genero, edad, musculo, peso, altura, prop=0.5, raza='caucasian'):
    """Devuelve deltas macro. edad 0..1 como en MakeHuman (0.5=25 años)."""
    g = {'male': genero, 'female': 1 - genero}
    if edad < .1875: a = {'baby': 1 - edad / .1875, 'child': edad / .1875}
    elif edad < .5: a = {'child': 1 - (edad - .1875) / .3125, 'young': (edad - .1875) / .3125}
    else: a = {'young': 1 - (edad - .5) / .5, 'old': (edad - .5) / .5}
    tri = lambda v, k: {f'min{k}': max(0, 1 - 2 * v), f'average{k}': 1 - abs(2 * v - 1), f'max{k}': max(0, 2 * v - 1)}
    m, w = tri(musculo, 'muscle'), tri(peso, 'weight')
    h = {'minheight': max(0, 1 - 2 * altura), 'maxheight': max(0, 2 * altura - 1)}
    pr = {'uncommonproportions': max(0, 1 - 2 * prop), 'idealproportions': max(0, 2 * prop - 1)}
    out = np.zeros_like(BASE.co); D = f'{MP}/targets/macrodetails'
    def add(r, k):
        if k > 1e-4 and os.path.exists(r):
            i, d = target(r); out[i] += d * k
    for gn, gv in g.items():
        for an, av in a.items():
            add(f'{D}/{raza}-{gn}-{an}.target.gz', gv * av)
            for mn, mv in m.items():
                for wn, wv in w.items():
                    add(f'{D}/universal-{gn}-{an}-{mn}-{wn}.target.gz', gv * av * mv * wv)
                    for hn, hv in h.items(): add(f'{D}/height/{gn}-{an}-{mn}-{wn}-{hn}.target.gz', gv * av * mv * wv * hv)
                    for pn, pv in pr.items(): add(f'{D}/proportions/{gn}-{an}-{mn}-{wn}-{pn}.target.gz', gv * av * mv * wv * pv)
    return out

# ---------------------------------------------------------------- ropa (mhclo)
class Prenda:
    def __init__(s, ruta):
        s.m = Malla(ruta + '.npz'); s.ref = []; s.w = []; s.off = []; s.esc = {}; s.borra = set()
        modo = None
        for l in open(ruta + '.mhclo'):
            l = l.split('#')[0].strip()
            if not l: continue
            p = l.split()
            if p[0] in ('x_scale', 'y_scale', 'z_scale'): s.esc['xyz'.index(p[0][0])] = (int(p[1]), int(p[2]), float(p[3])); continue
            if p[0] == 'verts': modo = 'v'; continue
            if p[0] == 'delete_verts': modo = 'd'; continue
            if modo == 'd' and (p[0].isdigit()):
                k = 0
                while k < len(p):
                    if k + 2 < len(p) and p[k + 1] == '-': s.borra.update(range(int(p[k]), int(p[k + 2]) + 1)); k += 3
                    else: s.borra.add(int(p[k])); k += 1
                continue
            if modo == 'v':
                if not p[0].isdigit(): continue
                if len(p) == 1: s.ref.append([int(p[0])] * 3); s.w.append([1, 0, 0]); s.off.append([0, 0, 0])
                elif len(p) >= 6:
                    s.ref.append([int(x) for x in p[:3]]); s.w.append([float(x) for x in p[3:6]])
                    s.off.append([float(x) for x in p[6:9]] if len(p) >= 9 else [0, 0, 0])
                else: modo = None
        s.ref = np.array(s.ref); s.w = np.array(s.w); s.off = np.array(s.off)
    def ajusta(s, co, infla=0.0):
        e = np.ones(3)
        for ax, (a, b, d) in s.esc.items(): e[ax] = abs(co[a, ax] - co[b, ax]) / d
        return (co[s.ref] * s.w[..., None]).sum(1) + s.off * e

# ---------------------------------------------------------------- esqueleto
RIG = json.load(open(f'{MP}/rigs/standard/rig.game_engine.json')); RIG = RIG.get('bones', RIG)
PESOS = json.load(open(f'{MP}/rigs/standard/weights.game_engine.json'))['weights']
ORDEN = []
def _ord(p):
    for b in RIG:
        if RIG[b]['parent'] == p: ORDEN.append(b); _ord(b)
_ord('')
EXTRA = ['ojo_l', 'ojo_r']
HUESOS = ORDEN + EXTRA
PADRE = {b: RIG[b]['parent'] or None for b in ORDEN}; PADRE.update({'ojo_l': 'head', 'ojo_r': 'head'})

def junta(co, d):
    st = d.get('strategy')
    if st == 'CUBE':
        g = BASE.nom.index(d['cube_name']); return co[np.unique(BASE.fv[BASE.gr == g])].mean(0)
    if st == 'VERTEX': return co[d['vertex_index']]
    if st == 'MEAN': return co[d['vertex_indices']].mean(0)
    if st == 'XYZ':
        v = d['vertex_indices']; return np.array([co[v[0], 0], co[v[1], 1], co[v[2], 2]])
    raise ValueError(d)

def mat_pesos(n):
    W = np.zeros((n, len(HUESOS)))
    for b, l in PESOS.items():
        if b in HUESOS and len(l):
            a = np.array(l); W[a[:, 0].astype(int), HUESOS.index(b)] = a[:, 1]
    return W
WB = mat_pesos(len(BASE.co))

# ---------------------------------------------------------------- BVH
class BVH:
    def __init__(s, nombre):
        t = open(f'{BV}/{nombre}.bvh').read().split('MOTION'); s.nom, s.par, s.off, s.can = [], [], [], []
        pila = []; fin = False
        for l in t[0].splitlines():
            p = l.split()
            if not p: continue
            if p[0] in ('ROOT', 'JOINT'): s.nom.append(p[1]); s.par.append(pila[-1] if pila else -1); cur = len(s.nom) - 1
            elif p[0] == 'End': fin = True
            elif p[0] == '{': pila.append(-2 if fin else cur)
            elif p[0] == '}':
                pila.pop(); fin = False
            elif p[0] == 'OFFSET' and not fin: s.off.append([float(x) for x in p[1:4]])
            elif p[0] == 'CHANNELS': s.can.append(p[2:])
        m = t[1].strip().splitlines(); s.dt = float(m[1].split()[-1])
        F = np.array([[float(x) for x in l.split()] for l in m[2:] if l.strip()])
        s.off = np.array(s.off); n = len(s.nom); T = len(F); s.G = np.zeros((T, n, 4)); s.P = np.zeros((T, n, 3)); k = 0
        for j in range(n):
            c = s.can[j]; b = F[:, k:k + len(c)]; k += len(c)
            pos = np.tile(s.off[j], (T, 1)); rc = [i for i, x in enumerate(c) if x.endswith('rotation')]
            if len(c) == 6: pos = b[:, [i for i, x in enumerate(c) if x.endswith('position')]]
            loc = R.from_euler(''.join(c[i][0] for i in rc), b[:, rc], degrees=True)
            if s.par[j] < 0: s.G[:, j] = loc.as_quat(); s.P[:, j] = pos
            else:
                q = R.from_quat(s.G[:, s.par[j]]); s.G[:, j] = (q * loc).as_quat(); s.P[:, j] = s.P[:, s.par[j]] + q.apply(np.tile(s.off[j], (T, 1)))
    def j(s, n): return s.nom.index(n)

MAPA = {'pelvis': 'Hips', 'spine_01': 'LowerBack', 'spine_02': 'Spine', 'spine_03': 'Spine1', 'neck_01': 'Neck1', 'head': 'Head'}
for l, L in (('l', 'Left'), ('r', 'Right')):
    MAPA.update({f'clavicle_{l}': L + 'Shoulder', f'upperarm_{l}': L + 'Arm', f'lowerarm_{l}': L + 'ForeArm', f'hand_{l}': L + 'Hand',
                 f'thigh_{l}': L + 'UpLeg', f'calf_{l}': L + 'Leg', f'foot_{l}': L + 'Foot', f'ball_{l}': L + 'ToeBase'})
SIG = {'upperarm': 'lowerarm', 'lowerarm': 'hand', 'hand': 'middle_01', 'thigh': 'calf', 'calf': 'foot'}

def rot_min(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); c = np.cross(a, b); s = np.linalg.norm(c); d = a @ b
    if s < 1e-8: return R.identity()
    return R.from_rotvec(c / s * np.arctan2(s, d))

_cache = {}
def bvh(n):
    if n not in _cache: _cache[n] = BVH(n)
    return _cache[n]

def suaviza(x, k):
    if k < 2: return x
    w = np.hanning(k + 2)[1:-1]; w /= w.sum(); p = np.pad(x, ((k // 2, k - 1 - k // 2), (0, 0)), 'edge')
    return np.stack([np.convolve(p[:, i], w, 'valid') for i in range(x.shape[1])], 1)

DEDOS = [f'{f}_0{i}_{l}' for l in 'lr' for f in ('thumb', 'index', 'middle', 'ring', 'pinky') for i in (1, 2, 3)]

class Humano:
    """Cuerpo ya deformado + esqueleto. `clip` produce animaciones para sus proporciones."""
    def __init__(s, co):
        s.co = co; s.J = {b: junta(co, RIG[b]['head']) for b in ORDEN}
        s.J['ball_l'] = junta(co, RIG['ball_l']['head']); s.suelo = co[:13380, 1].min()
        s.J['Root'] = np.array([0, s.suelo, 0.])
        ref = bvh('104_02'); s.A = {}
        for l in 'lr':
            for a, b in SIG.items():
                d = s.J[f'{b}_{l}'] - s.J[f'{a}_{l}']; S = MAPA[f'{a}_{l}']
                h = [i for i, p in enumerate(ref.par) if p == ref.j(S)][0]
                if a == 'hand': u = np.array([1. if l == 'l' else -1., 0, 0])
                else: u = ref.P[0, h] - ref.P[0, ref.j(S)]
                s.A[f'{a}_{l}'] = rot_min(d, u)
            # giro de palma: en reposo la palma mira al cuerpo; en T mira al suelo
            for f in DEDOS:
                if f.endswith('_' + l): s.A[f] = s.A[f'hand_{l}']
        s.hp = s.J['pelvis'][1] - s.suelo

    def global_a_local(s, G, T):
        L = {}
        for b in HUESOS:
            p = PADRE[b]; g = G.get(b)
            if b == 'Root': continue
            if g is None: L[b] = None; continue
            pg = G.get(p) if p else None
            L[b] = (pg.inv() * g if pg is not None else g)
        return L

    def clip(s, nombre, a=None, b=None, fps=30, bucle=None, sitio=True, rumbo=True, puno=(.35, .35), espejo=False, vel=1.0, origen=None, base_rumbo=None, solape=.22, suelo=True, cabeza_arriba=0.0, encorva=0.0, vmin=0.0):
        """a,b en segundos. bucle=(min,max) s busca el mejor ciclo. sitio=True quita la traslación.
        origen=(pos,rot) comparte marco entre dos actores. Devuelve dict con rot/pos/vel/dur."""
        B = bvh(nombre); n = len(B.G); i0 = max(1, int((a or 0) / B.dt)); i1 = min(n, int(b / B.dt)) if b else n
        G = B.G[i0:i1]; P = B.P[i0:i1]; hips = P[:, B.j('Hips')]
        esc = s.hp / (B.P[0, B.j('Hips'), 1] - min(B.P[0, B.j('LeftToeBase'), 1], B.P[0, B.j('RightToeBase'), 1]) + .9)
        if bucle:
            # distancia de pose entre fotogramas, sin rumbo
            pj = [B.j(x) for x in ('Hips', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'Spine1', 'Head')]
            paso = max(1, int(round(1 / 60 / B.dt))); sel = np.arange(0, len(G), paso)
            hh = hips[sel]; fw = R.from_quat(G[sel, B.j('Hips')]).apply([0, 0, 1]); yaw = np.arctan2(fw[:, 0], fw[:, 2])
            q = R.from_euler('y', -yaw[:, None]); feat = np.concatenate([q.apply(P[sel, j] - hh * [1, 0, 1]) for j in pj], 1)
            v = np.gradient(feat, axis=0) * 6; feat = np.concatenate([feat, v], 1); best = None; f1 = 1 / (B.dt * paso)
            for L in range(int(bucle[0] * f1), int(bucle[1] * f1)):
                if L >= len(feat) - 2: break
                d = np.linalg.norm(feat[L:] - feat[:-L], axis=1); dy = np.abs(np.angle(np.exp(1j * (yaw[L:] - yaw[:-L])))) * 25; c = d + dy; dh = np.linalg.norm((hh[L:] - hh[:-L])[:, [0, 2]], axis=1) * esc * .1 / (L / f1); c = c + np.maximum(0, vmin - dh) * 200
                k = int(c.argmin())
                if best is None or c[k] < best[0]: best = (c[k], k, L)
            _, k, L = best; k *= paso; L *= paso; ext = int(L * solape); ext = min(ext, len(G) - k - L)
            G = G[k:k + L + max(ext, 1)]; P = P[k:k + L + max(ext, 1)]; hips = P[:, B.j('Hips')]; Lb = L
        T = len(G); t = np.arange(T) * B.dt
        # rumbo medio -> +Z
        d = hips[-1] - hips[0]; dist = np.hypot(d[0], d[2]) * esc
        fw = R.from_quat(G[:, B.j('Hips')]).apply([0, 0, 1]).mean(0)
        if origen is not None: yaw0, o = origen
        else:
            v = d if (rumbo and dist > .8) else (R.from_quat(G[0, B.j('Hips')]).apply([0, 0, 1]) if not bucle else fw)
            yaw0 = np.arctan2(v[0], v[2]) if base_rumbo is None else base_rumbo; o = hips[0] * [1, 0, 1]
        Q = R.from_euler('y', -yaw0); hips = Q.apply(hips - o) * esc
        D = {}
        for b, S in MAPA.items():
            j = B.j(S); g = Q * R.from_quat(G[:, j]) * R.from_quat(B.G[0, j]).inv()
            A = s.A.get(b); D[b] = g * A if A is not None else g
        if espejo:
            M = lambda r: R.from_quat(r.as_quat() * [1, -1, -1, 1]); D2 = {}
            for b in D:
                o2 = b[:-2] + ('_r' if b.endswith('_l') else '_l') if b[-2:] in ('_l', '_r') else b; D2[o2] = M(D[b])
            D = D2; hips = hips * [-1, 1, 1]
        D['Root'] = R.identity(T)
        if encorva:
            e = lambda k: R.from_euler('x', encorva * k, degrees=True)
            for b, k in (('spine_01', .3), ('spine_02', .65), ('spine_03', 1), ('neck_01', .9), ('head', .55)): D[b] = e(k) * D[b]
        if cabeza_arriba: D['head'] = R.from_euler('x', -cabeza_arriba, degrees=True) * D['head']
        L = s.global_a_local(D, T)
        velz = 0.
        if bucle:
            dv = (hips[Lb if Lb < T else -1] - hips[0]) / (Lb * B.dt); velz = float(np.hypot(dv[0], dv[2]))
            hips = hips - (np.outer(t, [dv[0], 0, dv[2]]) if sitio else 0); hips -= (hips[:Lb].mean(0) * [1, 0, 1])
        elif sitio: hips = hips - hips * [1, 0, 1]
        # remuestreo a fps y mezcla de costura
        dur = (Lb if bucle else T - 1) * B.dt; N = max(2, int(round(dur * fps))); ts = np.arange(N + 1) * dur / N
        idx = np.clip(np.round(ts / B.dt).astype(int), 0, T - 1); out = {}
        for b, r in L.items():
            if r is None: continue
            q = r.as_quat(); 
            for i in range(1, len(q)):
                if q[i] @ q[i - 1] < 0: q[i] = -q[i]
            if bucle and T - Lb > 2:
                e = T - Lb; w = (np.cos(np.linspace(0, np.pi, e)) * .5 + .5)[:, None]; qa, qb = q[:e], q[Lb:Lb + e]
                sg = np.sign((qa * qb).sum(1, keepdims=True)); q = q.copy(); q[:e] = qa * (1 - w) + qb * sg * w
            q = suaviza(q, 3); q = q / np.linalg.norm(q, axis=1, keepdims=True); o_ = q[idx]
            if bucle: o_[-1] = o_[0] * np.sign(o_[0] @ o_[-1])
            out[b] = o_
        if bucle and T - Lb > 2:
            e = T - Lb; w = (np.cos(np.linspace(0, np.pi, e)) * .5 + .5)[:, None]; hips = hips.copy(); hips[:e] = hips[:e] * (1 - w) + hips[Lb:Lb + e] * w
        h = suaviza(hips, 3)[idx]
        if bucle: h[-1] = h[0]
        c = {'rot': out, 'pos': h + [0, 0, 0], 't': ts / vel, 'vel': velz * vel, 'dur': dur / vel, 'bucle': bool(bucle)}
        if bucle and vmin > 0: s.fase(c)
        s.dedos(c, puno)
        if suelo: s.asienta(c)
        return c

    def fase(s, c):
        """Todos los ciclos de marcha empiezan con el pie izquierdo más adelantado: se pueden mezclar."""
        z = []
        for i in range(len(c['t']) - 1): G, P = s.fk(c, i); z.append(P['foot_l'][2] - P['pelvis'][2])
        k = int(np.argmax(z)); ro = lambda a: np.concatenate([a[k:-1], a[:k + 1]])
        for b in c['rot']:
            q = ro(c['rot'][b])
            for i in range(1, len(q)):
                if q[i] @ q[i - 1] < 0: q[i] = -q[i]
            c['rot'][b] = q
        c['pos'] = ro(c['pos'])

    def dedos(s, c, puno):
        n = len(c['t'])
        for k, l in enumerate('lr'):
            p = puno[k]; eje_mano = s.A[f'hand_{l}']
            # eje de flexión: perpendicular al dedo y a la normal de la palma, en reposo
            a, b_, d_ = s.J[f'index_01_{l}'], s.J[f'pinky_01_{l}'], s.J[f'hand_{l}']
            for f in ('index', 'middle', 'ring', 'pinky', 'thumb'):
                j1 = s.J[f'{f}_01_{l}']; j2 = s.J[f'{f}_02_{l}']; dirf = j2 - j1; lat = (b_ - a); nrm = np.cross(dirf, lat); eje = np.cross(nrm, dirf); eje /= np.linalg.norm(eje)
                sg = -1. if l == 'l' else -1.
                amp = (1.15, 1.35, .9) if f != 'thumb' else (.35, .5, .6)
                if f == 'thumb': eje = np.cross(dirf, (s.J[f'middle_01_{l}'] - d_)); eje /= np.linalg.norm(eje); sg = 1.
                for i in (1, 2, 3):
                    q = R.from_rotvec(eje * sg * amp[i - 1] * p).as_quat(); c['rot'][f'{f}_0{i}_{l}'] = np.tile(q, (n, 1))

    def fk(s, c, i):
        G, P = {}, {}
        for b in HUESOS:
            p = PADRE[b]; r = R.from_quat(c['rot'][b][i]) if b in c['rot'] else R.identity()
            if p is None: G[b] = r; P[b] = np.zeros(3); continue
            G[b] = G[p] * r
            if b == 'pelvis': P[b] = c['pos'][i].copy()
            elif b in s.J and p in s.J: P[b] = P[p] + G[p].apply(s.J[b] - s.J[p])
        return G, P

    def asienta(s, c):
        """Coloca la pelvis para que los pies toquen el suelo (percentil bajo del punto más bajo)."""
        lo = []
        for i in range(0, len(c['t']), max(1, len(c['t']) // 40)):
            G, P = s.fk(c, i); m = []
            for l in 'lr':
                for jn, v in (('ball', s.J[f'ball_{l}']), ('foot', s.J[f'foot_{l}'])):
                    m.append(P[f'{jn}_{l}'][1] - (v[1] - s.suelo))
            lo.append(min(m))
        c['pos'][:, 1] -= np.percentile(lo, 30)

# ---------------------------------------------------------------- escritor GLB
class GLB:
    def __init__(s): s.b = bytearray(); s.bv = []; s.ac = []; s.j = {'asset': {'version': '2.0', 'generator': 'T33 humano.py'}, 'nodes': [], 'meshes': [], 'materials': [], 'animations': [], 'skins': []}
    def acc(s, a, tipo, ct, minmax=False, tgt=None):
        a = np.ascontiguousarray(a); 
        while len(s.b) % 4: s.b.append(0)
        o = len(s.b); s.b += a.tobytes(); v = {'buffer': 0, 'byteOffset': o, 'byteLength': a.nbytes}
        if tgt: v['target'] = tgt
        s.bv.append(v); d = {'bufferView': len(s.bv) - 1, 'componentType': ct, 'count': len(a), 'type': tipo}
        if minmax: d['min'] = np.atleast_1d(a.min(0)).tolist(); d['max'] = np.atleast_1d(a.max(0)).tolist()
        s.ac.append(d); return len(s.ac) - 1
    def guarda(s, ruta):
        j = dict(s.j); j['accessors'] = s.ac; j['bufferViews'] = s.bv
        while len(s.b) % 4: s.b.append(0)
        j['buffers'] = [{'byteLength': len(s.b)}]; j = {k: v for k, v in j.items() if v != []}
        t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
        with open(ruta, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(s.b))); f.write(struct.pack('<II', len(t), 0x4E4F534A) + t); f.write(struct.pack('<II', len(s.b), 0x004E4942) + bytes(s.b))

def normales(co, tri):
    n = np.zeros_like(co); fn = np.cross(co[tri[:, 1]] - co[tri[:, 0]], co[tri[:, 2]] - co[tri[:, 0]])
    for k in range(3): np.add.at(n, tri[:, k], fn)
    l = np.linalg.norm(n, axis=1, keepdims=True); return n / np.maximum(l, 1e-12)

class Pieza:
    """Trozo de malla: posiciones por vértice geométrico, caras tri con uv, pesos y morphs."""
    def __init__(s, nombre, co, fv, fu, uv, W, morphs=None, corte=False):
        s.nombre = nombre; tri = np.concatenate([fv[:, [0, 1, 2]], fv[:, [0, 2, 3]]]); tu = np.concatenate([fu[:, [0, 1, 2]], fu[:, [0, 2, 3]]])
        ok = (tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2]); tri, tu = tri[ok], tu[ok]
        no = normales(co, tri); par = np.stack([tri.ravel(), tu.ravel()], 1); u, inv = np.unique(par, axis=0, return_inverse=True); inv = inv.ravel()
        s.co = co[u[:, 0]]; s.no = no[u[:, 0]]; s.uv = uv[u[:, 1]] * [1, -1] + [0, 1]; s.tri = inv.reshape(-1, 3); w = W[u[:, 0]]
        o = np.argsort(-w, 1)[:, :4]; v = np.take_along_axis(w, o, 1); v[v.sum(1) == 0, 0] = 1; s.w = v / v.sum(1, keepdims=True); s.jn = np.where(s.w > 0, o, 0)
        s.mo = {}
        for k, c2 in (morphs or {}).items(): s.mo[k] = (c2[u[:, 0]] - s.co, normales(c2, tri)[u[:, 0]] - s.no)

def exporta(ruta, h, mallas, anims):
    """mallas: lista de (nombre_nodo, [Pieza], [claves de morph])."""
    E = .1; g = GLB(); N = g.j['nodes']; ix = {}
    for b in HUESOS:
        ix[b] = len(N); p = PADRE[b]; t = (h.J[b] - (h.J[p] if p else [0, h.suelo, 0])) * E; N.append({'name': b, 'translation': t.tolist()})
        if p: N[ix[p]].setdefault('children', []).append(ix[b])
    ib = np.zeros((len(HUESOS), 16), np.float32)
    for i, b in enumerate(HUESOS): m = np.eye(4); m[:3, 3] = -(h.J[b] - [0, h.suelo, 0]) * E; ib[i] = m.T.ravel()
    g.j['skins'].append({'joints': [ix[b] for b in HUESOS], 'inverseBindMatrices': g.acc(ib, 'MAT4', 5126), 'skeleton': ix['Root']})
    raiz = [ix['Root']]
    for nom, ps, mk in mallas:
        if not ps: continue
        pr = []
        for p in ps:
            if p.nombre not in [m['name'] for m in g.j['materials']]: g.j['materials'].append({'name': p.nombre, 'doubleSided': True})
            c = ((p.co - [0, h.suelo, 0]) * E).astype(np.float32)
            d = {'attributes': {'POSITION': g.acc(c, 'VEC3', 5126, True, 34962), 'NORMAL': g.acc(p.no.astype(np.float32), 'VEC3', 5126, False, 34962), 'TEXCOORD_0': g.acc(p.uv.astype(np.float32), 'VEC2', 5126, False, 34962),
                 'JOINTS_0': g.acc(p.jn.astype(np.uint8), 'VEC4', 5121, False, 34962), 'WEIGHTS_0': g.acc(p.w.astype(np.float32), 'VEC4', 5126, False, 34962)},
                 'indices': g.acc(p.tri.astype(np.uint32).ravel(), 'SCALAR', 5125, False, 34963), 'material': [m['name'] for m in g.j['materials']].index(p.nombre)}
            if mk: d['targets'] = [{'POSITION': g.acc((p.mo[k][0] * E).astype(np.float32), 'VEC3', 5126, True), 'NORMAL': g.acc(p.mo[k][1].astype(np.float32), 'VEC3', 5126)} if k in p.mo else {'POSITION': g.acc(np.zeros_like(c), 'VEC3', 5126, True), 'NORMAL': g.acc(np.zeros_like(c), 'VEC3', 5126)} for k in mk]
            pr.append(d)
        m = {'name': nom, 'primitives': pr}
        if mk: m['extras'] = {'targetNames': mk}; m['weights'] = [0] * len(mk)
        g.j['meshes'].append(m); raiz.append(len(N)); N.append({'name': nom, 'mesh': len(g.j['meshes']) - 1, 'skin': 0})
    for nom, c in anims.items():
        an = {'name': nom, 'channels': [], 'samplers': []}; ti = g.acc(c['t'].astype(np.float32), 'SCALAR', 5126, True); t2 = g.acc(c['t'][[0, -1]].astype(np.float32), 'SCALAR', 5126, True)
        def can(b, path, a, tipo, ti_):
            an['samplers'].append({'input': ti_, 'output': g.acc(a.astype(np.float32), tipo, 5126), 'interpolation': 'LINEAR'}); an['channels'].append({'sampler': len(an['samplers']) - 1, 'target': {'node': ix[b], 'path': path}})
        for b, q in c['rot'].items():
            if np.abs(q - q[0]).max() < 1e-5: can(b, 'rotation', q[[0, -1]], 'VEC4', t2)
            else: can(b, 'rotation', q, 'VEC4', ti)
        can('pelvis', 'translation', c['pos'] * E, 'VEC3', ti); g.j['animations'].append(an)
    g.j['scenes'] = [{'nodes': raiz}]; g.j['scene'] = 0; g.guarda(ruta)
