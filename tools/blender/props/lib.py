"""AUSENCIA prop toolkit: procedural modelling helpers on top of bpy/bmesh.

Blender space: Z up, prop front faces -Y (exported as +Z in Godot).
Usage: decorate a builder with @prop('name') that returns a Prop; run through build.py.
"""
import bpy, bmesh, math, random, json, os, time
import numpy as np
from mathutils import Vector, Matrix, Euler, Quaternion, noise
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
OUT = os.path.join(ROOT, 'assets/art/props')
V = Vector
pi = math.pi

# name: (rgb linear-ish, roughness, metallic, alpha, emission)
MATS = {
 'm_madera_oscura': ((.095,.052,.030), .62, 0), 'm_madera_clara': ((.36,.235,.135), .68, 0),
 'm_madera_pintada': ((.46,.47,.42), .70, 0), 'm_metal_oxidado': ((.17,.085,.05), .88, .35),
 'm_metal_pintado': ((.20,.245,.24), .55, .1), 'm_metal_cromo': ((.55,.55,.56), .28, 1),
 'm_plastico_negro': ((.022,.022,.024), .48, 0), 'm_plastico_claro': ((.47,.45,.39), .52, 0),
 'm_tela_gris': ((.23,.225,.215), .95, 0), 'm_tela_roja': ((.20,.045,.04), .95, 0),
 'm_tela_verde': ((.105,.13,.085), .95, 0), 'm_cuero': ((.125,.062,.035), .58, 0),
 'm_cristal': ((.55,.62,.60), .08, 0, .22), 'm_cristal_roto': ((.6,.66,.65), .25, 0, .35),
 'm_papel': ((.62,.57,.47), .92, 0), 'm_carton': ((.33,.22,.13), .92, 0),
 'm_goma': ((.028,.027,.026), .88, 0), 'm_ceramica': ((.62,.61,.57), .22, 0),
 'm_hormigon': ((.30,.295,.28), .94, 0), 'm_ladrillo': ((.27,.115,.075), .92, 0),
 'm_pintura_coche_azul': ((.06,.10,.17), .42, .3), 'm_pintura_coche_rojo': ((.22,.035,.03), .42, .3),
 'm_pintura_coche_blanco': ((.55,.55,.53), .42, .1),
 'm_emisivo_calido': ((1,.55,.2), .5, 0, 1, 6), 'm_emisivo_frio': ((.7,.85,1), .5, 0, 1, 3),
 'm_pantalla': ((.03,.04,.04), .15, 0), 'm_foto': ((.45,.40,.33), .45, 0),
 'm_etiqueta': ((.50,.42,.27), .75, 0), 'm_laton': ((.50,.34,.13), .38, 1),
 'm_ceniza': ((.36,.355,.35), .97, 0), 'm_carne_seca': ((.16,.06,.045), .8, 0),
 'm_vegetal_seco': ((.15,.12,.085), .92, 0),
}
MLIST = list(MATS)
MI = {m: i for i, m in enumerate(MLIST)}
SPECIAL = {'m_foto', 'm_pantalla', 'm_etiqueta'}
GLASS = {'m_cristal', 'm_cristal_roto'}


def reset():
    """Empty scene."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def materials():
    r = []
    for n in MLIST:
        m = bpy.data.materials.get(n)
        if not m:
            d = MATS[n]
            m = bpy.data.materials.new(n); m.use_nodes = True
            b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
            a = d[3] if len(d) > 3 else 1
            b.inputs['Base Color'].default_value = (*d[0], 1)
            b.inputs['Roughness'].default_value = d[1]
            b.inputs['Metallic'].default_value = d[2]
            b.inputs['Alpha'].default_value = a
            if len(d) > 4:
                b.inputs['Emission Color'].default_value = (*d[0], 1)
                b.inputs['Emission Strength'].default_value = d[4]
            m.use_backface_culling = n not in GLASS
        r.append(m)
    return r


# ---------------------------------------------------------------- mesh part
class M:
    """A chainable bmesh part."""
    def __init__(s, bm=None, mat='m_madera_oscura', angle=50):
        s.bm = bm or bmesh.new()
        s.uv = s.bm.loops.layers.uv.get('UVMap') or s.bm.loops.layers.uv.new('UVMap')
        s.keep = s.bm.faces.layers.int.get('keep') or s.bm.faces.layers.int.new('keep')
        s.angle = angle
        if mat: s.mat(mat)

    def copy(s):
        me = bpy.data.meshes.new('t'); s.bm.to_mesh(me)
        b = bmesh.new(); b.from_mesh(me); bpy.data.meshes.remove(me)
        r = M(b, None, s.angle); return r

    def mat(s, name, where=None):
        i = MI[name]
        for f in s.bm.faces:
            if where is None or where(f): f.material_index = i
        return s

    def hard(s, a): s.angle = a; return s
    def x(s, m): s.bm.transform(m); return s
    def t(s, x=0, y=0, z=0): return s.x(Matrix.Translation((x, y, z)))
    def r(s, ax, deg, o=(0, 0, 0)):
        o = V(o)
        return s.x(Matrix.Translation(o) @ Matrix.Rotation(math.radians(deg), 4, ax) @ Matrix.Translation(-o))
    def s(s, x=1, y=None, z=None):
        y = x if y is None else y; z = x if z is None else z
        s.bm.transform(Matrix.Diagonal((x, y, z, 1)))
        if x * y * z < 0: bmesh.ops.reverse_faces(s.bm, faces=s.bm.faces[:])
        return s
    def mirror(s, ax='X'):
        return M.s(s, *(-1 if a == ax else 1 for a in 'XYZ'))

    def verts(s): return s.bm.verts
    def warp(s, fn):
        for v in s.bm.verts:
            v.co = V(fn(v.co.copy()))
        return s
    def noise(s, amp, scale=1, seed=0, oct=3, axis=None):
        """Fractal displacement; vector noise, or along one axis."""
        o = V((seed * 7.31, seed * 3.7, seed * 1.93))
        for v in s.bm.verts:
            p = v.co * scale + o
            if axis is None:
                d = noise.turbulence_vector(p, oct, False) if oct > 1 else noise.noise_vector(p)
                v.co += d * amp
            else:
                v.co[axis] += noise.fractal(p, 1, 2, oct) * amp
        return s
    def noise_n(s, amp, scale=1, seed=0, oct=3):
        s.bm.normal_update(); o = V((seed * 7.31, seed * 3.7, seed * 1.93))
        d = [(v, v.normal * noise.fractal(v.co * scale + o, 1, 2, oct) * amp) for v in s.bm.verts]
        for v, k in d: v.co += k
        return s
    def cuts(s, nx=0, ny=0, nz=0):
        bb = s.bounds()
        for a, n in enumerate((nx, ny, nz)):
            for i in range(n):
                c = bb[0][a] + (bb[1][a] - bb[0][a]) * (i + 1) / (n + 1)
                s.cut_at(a, c)
        return s
    def cut_at(s, axis, *cs):
        no = V((0, 0, 0)); no[axis] = 1
        for c in cs:
            co = V((0, 0, 0)); co[axis] = c
            bmesh.ops.bisect_plane(s.bm, geom=s.bm.verts[:] + s.bm.edges[:] + s.bm.faces[:], plane_co=co, plane_no=no, dist=1e-6)
        return s
    def slice(s, co, no, fill=True):
        """Remove everything on the +normal side of a plane; caps the hole."""
        r = bmesh.ops.bisect_plane(s.bm, geom=s.bm.verts[:] + s.bm.edges[:] + s.bm.faces[:], plane_co=V(co), plane_no=V(no), clear_outer=True, dist=1e-6)
        if fill:
            es = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
            if es: bmesh.ops.holes_fill(s.bm, edges=es, sides=0)
        return s
    def bevel(s, w, seg=1, angle=30):
        es = [e for e in s.bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
        bmesh.ops.bevel(s.bm, geom=es, offset=w, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
        return s
    def subdiv(s, n=1, smooth=0.0):
        bmesh.ops.subdivide_edges(s.bm, edges=s.bm.edges[:], cuts=n, use_grid_fill=True, smooth=smooth); return s
    def subsurf(s, lv=1):
        return s.mod('SUBSURF', levels=lv, render_levels=lv)
    def tri(s): bmesh.ops.triangulate(s.bm, faces=s.bm.faces[:]); return s
    def decimate(s, ratio):
        return s.mod('DECIMATE', ratio=ratio)
    def solidify(s, th, offset=-1):
        return s.mod('SOLIDIFY', thickness=th, offset=offset)
    def mod(s, kind, **kw):
        me = bpy.data.meshes.new('t'); s.bm.to_mesh(me)
        o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o)
        m = o.modifiers.new('m', kind)
        for k, v in kw.items(): setattr(m, k, v)
        return s._take(o)
    def _take(s, o):
        dg = bpy.context.evaluated_depsgraph_get(); dg.update()
        e = o.evaluated_get(dg); me = e.to_mesh()
        b = bmesh.new(); b.from_mesh(me); e.to_mesh_clear()
        d = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(d)
        s.bm = b; s.uv = b.loops.layers.uv.get('UVMap') or b.loops.layers.uv.new('UVMap')
        s.keep = b.faces.layers.int.get('keep') or b.faces.layers.int.new('keep')
        return s
    def boolean(s, *others, op='DIFFERENCE'):
        """Exact boolean with other parts (materials follow each operand)."""
        for o in others:
            a, b = _obj(s, 'a'), _obj(o, 'b')
            for q in (a, b):
                for m in materials(): q.data.materials.append(m)
            md = a.modifiers.new('b', 'BOOLEAN'); md.operation = op; md.solver = 'EXACT'; md.object = b
            ang = s.angle; s._take(a); s.angle = ang; d = b.data; bpy.data.objects.remove(b); bpy.data.meshes.remove(d)
        return s
    def refnormals(s, ref, tol=.0015, cosmin=.75):
        """Pin split normals to a smooth reference surface wherever this part still lies on it."""
        r = ref.copy(); r.tri(); r.bm.normal_update(); r.bm.faces.ensure_lookup_table(); bvh = BVHTree.FromBMesh(r.bm); s.bm.normal_update()
        L = s.bm.loops.layers.float_vector.get('cn') or s.bm.loops.layers.float_vector.new('cn'); cache = {}
        for f in s.bm.faces:
            for l in f.loops:
                v = l.vert; k = v.index if v.index >= 0 else id(v)
                if v not in cache:
                    co, n, i, d = bvh.find_nearest(v.co)
                    if d is None or d > tol: cache[v] = None
                    else:
                        t = r.bm.faces[i].verts; w = geometry.interpolate_bary_weights if 0 else None
                        a, b, c = (q.co for q in t); v0, v1, v2 = b - a, c - a, co - a
                        d00, d01, d11, d20, d21 = v0.dot(v0), v0.dot(v1), v1.dot(v1), v2.dot(v0), v2.dot(v1); q = d00 * d11 - d01 * d01 or 1e-12
                        y = (d11 * d20 - d01 * d21) / q; z = (d00 * d21 - d01 * d20) / q
                        cache[v] = (t[0].normal * (1 - y - z) + t[1].normal * y + t[2].normal * z).normalized()
                n = cache[v]
                if n is not None and n.dot(f.normal) > cosmin: l[L] = n
        return s
    def bounds(s):
        a = np.array([v.co[:] for v in s.bm.verts]); return a.min(0), a.max(0)
    def recalc(s): bmesh.ops.recalc_face_normals(s.bm, faces=s.bm.faces[:]); return s
    def flip(s): bmesh.ops.reverse_faces(s.bm, faces=s.bm.faces[:]); return s
    def merge(s, d=1e-5): bmesh.ops.remove_doubles(s.bm, verts=s.bm.verts[:], dist=d); return s
    def add(s, *others):
        for o in others:
            me = bpy.data.meshes.new('t'); o.bm.to_mesh(me); s.bm.from_mesh(me); bpy.data.meshes.remove(me)
        return s
    def uvplane(s, ux=(1, 0, 0), uz=(0, 0, 1), where=None, rect=(0, 0, 1, 1)):
        """Planar 0..1 mapping of the selected faces, u along ux, v along uz."""
        ux, uz = V(ux).normalized(), V(uz).normalized()
        fs = [f for f in s.bm.faces if where is None or where(f)]
        if not fs: return s
        us = [v.co.dot(ux) for f in fs for v in f.verts]; vs = [v.co.dot(uz) for f in fs for v in f.verts]
        a, b, c, d = min(us), max(us), min(vs), max(vs)
        for f in fs:
            f[s.keep] = 1
            for l in f.loops:
                l[s.uv].uv = (rect[0] + rect[2] * (l.vert.co.dot(ux) - a) / (b - a), rect[1] + rect[3] * (l.vert.co.dot(uz) - c) / (d - c))
        return s


# ---------------------------------------------------------------- primitives
def box(sx, sy, sz, mat='m_madera_oscura', b=.003, seg=1, cuts=None, at=(0, 0, 0), base=False):
    """Bevelled box centred at `at` (base=True: sits on at.z)."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bm.transform(Matrix.Diagonal((sx, sy, sz, 1)))
    b = min(b, .45 * min(sx, sy, sz))
    if b > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=.5, affect='EDGES')
    m = M(bm, mat)
    if cuts: m.cuts(*cuts)
    return m.t(at[0], at[1], at[2] + (sz / 2 if base else 0))


def lathe(prof, segs=24, mat='m_madera_oscura', a0=0, ang=360, angle=40):
    """Revolve (r,z) profile about Z. Bottom to top profile gives outward normals."""
    bm = bmesh.new(); full = abs(ang) >= 360; n = segs if full else segs + 1
    rings = []
    for r, z in prof:
        if r < 1e-7: rings.append([bm.verts.new((0, 0, z))]); continue
        rings.append([bm.verts.new((r * math.cos(math.radians(a0 + ang * i / segs)), r * math.sin(math.radians(a0 + ang * i / segs)), z)) for i in range(n)])
    for A, B in zip(rings, rings[1:]):
        for i in range(segs):
            j = (i + 1) % n
            if len(A) == 1 and len(B) == 1: continue
            if len(A) == 1: bm.faces.new((A[0], B[j], B[i]))
            elif len(B) == 1: bm.faces.new((A[i], A[j], B[0]))
            else: bm.faces.new((A[i], A[j], B[j], B[i]))
    return M(bm, mat, angle)


def cyl(r, h, mat='m_metal_cromo', segs=20, b=.001, axis='Z', at=(0, 0, 0), r2=None):
    r2 = r if r2 is None else r2; b = min(b, r * .45, r2 * .45, h * .45)
    p = [(0, -h / 2), (r - b, -h / 2), (r, -h / 2 + b), (r2, h / 2 - b), (r2 - b, h / 2), (0, h / 2)]
    m = lathe(p, segs, mat, angle=50)
    if axis == 'X': m.r('Y', 90)
    if axis == 'Y': m.r('X', 90)
    return m.t(*at)


def sphere(r, mat='m_metal_cromo', u=16, v=8, at=(0, 0, 0)):
    p = [(r * math.sin(pi * i / v), -r * math.cos(pi * i / v)) for i in range(v + 1)]
    p[0] = (0, -r); p[-1] = (0, r)
    return lathe(p, u, mat, angle=80).t(*at)


def catmull(pts, n=6, closed=False):
    """Catmull-Rom resample."""
    P = [V(p) for p in pts]; out = []; L = len(P)
    rng = range(L if closed else L - 1)
    for i in rng:
        g = (lambda k: P[k % L]) if closed else (lambda k: P[max(0, min(L - 1, k))])
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for j in range(n):
            t = j / n
            out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    if not closed: out.append(P[-1].copy())
    return out


def sweep(prof, path, mat='m_metal_cromo', closed=False, caps=True, scale=None, up=None, angle=40, twist=None):
    """Sweep closed 2D profile (list of (a,b)) along 3D path with parallel transport."""
    P = [V(p) for p in path]; n = len(P); bm = bmesh.new(); T = []
    for i in range(n):
        if closed: t = P[(i + 1) % n] - P[i - 1]
        else: t = P[min(n - 1, i + 1)] - P[max(0, i - 1)]
        T.append(t.normalized())
    ref = V(up) if up else (V((0, 0, 1)) if abs(T[0].z) < .9 else V((1, 0, 0)))
    N = (ref - T[0] * ref.dot(T[0])).normalized(); rings = []
    frames = []
    for i in range(n):
        if i:
            if up:
                N = (ref - T[i] * ref.dot(T[i])).normalized()
            else:
                q = T[i - 1].rotation_difference(T[i]); N = (q @ N); N = (N - T[i] * N.dot(T[i])).normalized()
        frames.append(N.copy())
    if closed and not up:  # distribute holonomy
        q = T[-1].rotation_difference(T[0]); e = q @ frames[-1]
        a = math.atan2(e.cross(frames[0]).dot(T[0]), e.dot(frames[0]))
        frames = [Quaternion(T[i], a * i / n) @ f for i, f in enumerate(frames)]
    for i in range(n):
        N = frames[i]; B = T[i].cross(N); k = scale[i] if scale is not None else 1
        if twist: N, B = N * math.cos(twist[i]) + B * math.sin(twist[i]), B * math.cos(twist[i]) - N * math.sin(twist[i])
        rings.append([bm.verts.new(P[i] + N * (b * k) - B * (a * k)) for a, b in prof])
    m = len(prof)
    for i in range(n if closed else n - 1):
        A, B = rings[i], rings[(i + 1) % n]
        for j in range(m):
            bm.faces.new((A[j], A[(j + 1) % m], B[(j + 1) % m], B[j]))
    if caps and not closed:
        bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return M(bm, mat, angle)


def circ(r, n=10, sx=1, sy=1): return [(r * sx * math.cos(2 * pi * i / n), r * sy * math.sin(2 * pi * i / n)) for i in range(n)]


def tube(path, r, mat='m_metal_cromo', segs=10, smooth=0, closed=False, scale=None, **kw):
    if smooth: path = catmull(path, smooth, closed)
    return sweep(circ(r, segs), path, mat, closed, scale=scale, **kw)


def fillet(pts, r, n=5, closed=False):
    """Round the corners of a 3D polyline."""
    P = [V(p) for p in pts]; out = []; L = len(P)
    for i in range(L):
        if not closed and i in (0, L - 1): out.append(P[i]); continue
        a, b, c = P[i - 1], P[i], P[(i + 1) % L]; u = (a - b); w = (c - b)
        k = min(r, u.length * .49, w.length * .49); p, q = b + u.normalized() * k, b + w.normalized() * k
        for j in range(n + 1):
            t = j / n; out.append(p * (1 - t) ** 2 + b * 2 * t * (1 - t) + q * t * t)
    return out


def rrect(w, h, r, n=4):
    """Rounded rect loop CCW (x,z), starts bottom-right; constant vertex count 4*(n+1)."""
    if n == 0: return [(w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2), (-w / 2, -h / 2)]
    r = max(1e-5, min(r, w / 2 - 1e-5, h / 2 - 1e-5)); o = []
    for cx, cy, a in ((w / 2 - r, -h / 2 + r, -90), (w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180)):
        for i in range(n + 1):
            t = math.radians(a + 90 * i / n); o.append((cx + r * math.cos(t), cy + r * math.sin(t)))
    return o


def rloft(secs, mat='m_plastico_negro', n=4, c0=False, c1=False, ring=False, angle=40, front=False):
    """Loft rounded rects along Y. front=True forces the visible side towards -Y (bezels, fascias). secs: (w,h,r,y[,cx,cz]). Go from front face outward/back for outward normals
    (recalculated for closed shells). c0/c1 cap first/last loops; ring joins last to first."""
    bm = bmesh.new(); L = []
    for q in secs:
        w, h, r, y = q[:4]; cx, cz = (q[4], q[5]) if len(q) > 4 else (0, 0)
        L.append([bm.verts.new((a + cx, y, b + cz)) for a, b in rrect(w, h, r, n)])
    m = len(L[0]); pr = list(zip(L, L[1:])) + ([(L[-1], L[0])] if ring else [])
    for A, B in pr:
        for j in range(m): bm.faces.new((A[j], B[j], B[(j + 1) % m], A[(j + 1) % m]))
    # orient outwards: sign of the volume enclosed once both ends are capped
    A, B = bm.faces.new(L[0]), bm.faces.new(L[-1][::-1]) if not ring else None
    if ring: bm.faces.remove(A); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    else:
        if bm.calc_volume(signed=True) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        if not c0: bm.faces.remove(A)
        if not c1: bm.faces.remove(B)
        if front:
            bm.normal_update()
            if sum(f.calc_area() * f.normal.y for f in bm.faces) > 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    return M(bm, mat, angle)


def loft(loops, mat='m_madera_oscura', c0=True, c1=True, closed=True, angle=40):
    bm = bmesh.new(); L = [[bm.verts.new(p) for p in l] for l in loops]; m = len(L[0])
    for A, B in zip(L, L[1:]):
        for j in range(m if closed else m - 1): bm.faces.new((A[j], A[(j + 1) % m], B[(j + 1) % m], B[j]))
    if closed and c0: bm.faces.new(L[0][::-1])
    if closed and c1: bm.faces.new(L[-1])
    if closed and c0 and c1: bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return M(bm, mat, angle)


def extrude(poly, d, mat='m_madera_oscura', b=.002, seg=1, plane='XZ', angle=50):
    """Extrude 2D polygon centred along the third axis. plane XZ (thick Y), XY (thick Z), YZ (thick X)."""
    f = {'XZ': lambda a, c, k: (a, k, c), 'XY': lambda a, c, k: (a, c, k), 'YZ': lambda a, c, k: (k, a, c)}[plane]
    bm = bmesh.new(); A = [bm.verts.new(f(p[0], p[1], -d / 2)) for p in poly]; B = [bm.verts.new(f(p[0], p[1], d / 2)) for p in poly]
    bm.faces.new(A); bm.faces.new(B[::-1]); n = len(poly)
    for i in range(n): bm.faces.new((A[i], B[i], B[(i + 1) % n], A[(i + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if b > 0:
        es = [e for e in bm.edges if e.calc_face_angle(0) > .6]
        bmesh.ops.bevel(bm, geom=es, offset=b, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    return M(bm, mat, angle)


def sheet(fn, nu, nv, th=.002, mat='m_tela_gris', wrapu=False, angle=70):
    """Parametric surface fn(u,v)->xyz solidified to `th`. Single-sided shell if th=0."""
    bm = bmesh.new(); W = nu if wrapu else nu + 1
    g = [[bm.verts.new(fn(i / nu, j / nv)) for i in range(W)] for j in range(nv + 1)]
    for j in range(nv):
        for i in range(nu): bm.faces.new((g[j][i], g[j][(i + 1) % W], g[j + 1][(i + 1) % W], g[j + 1][i]))
    m = M(bm, mat, angle)
    if th:
        m.solidify(th, 0); m.recalc()
    return m


def quad(w, h, mat, at=(0, 0, 0), sub=(1, 1)):
    """Vertical quad facing -Y with exact 0-1 UV."""
    m = sheet(lambda u, v: (w * (u - .5), 0, h * (v - .5)), sub[0], sub[1], 0, mat)
    m.uvplane(); return m.t(*at)


def screw(r=.004, mat='m_metal_oxidado', slot=True, h=None):
    """Domed slotted screw head, axis -Y, sits at y=0."""
    h = h or r * .45
    m = lathe([(r, 0), (r * .92, h * .6), (r * .55, h), (0, h * 1.05)], 8, mat)
    if slot: m.add(box(r * 1.5, r * .28, h * .25, 'm_plastico_negro', 0, at=(0, 0, h * 1.02)))
    return m.r('X', 90)


def plank(l, w, t, mat='m_madera_clara', seed=0, warp=.006, split=True, nails=()):
    """Weathered board along X with splintered ends, cup/twist, edge wobble."""
    rnd = random.Random(seed); m = box(l, w, t, mat, b=min(.003, t * .2), cuts=(max(4, int(l / .14)), 3, 0))
    e1 = [rnd.uniform(-1, 1) for _ in range(6)]; tw = rnd.uniform(-1, 1); bow = rnd.uniform(-1, 1); cup = rnd.uniform(.3, 1)
    def f(p):
        u = p.x / l * 2; q = p.y / w * 2
        if split and abs(u) > .97:
            k = noise.noise(V((q * 3.1 + seed, u * 2, seed * 1.7))) * .035 * min(1, w * 8)
            p.x -= math.copysign(abs(k) * 1.4, u)
            p.z += noise.noise(V((q * 4, seed, u))) * t * .35
        p.z += warp * (bow * u * u + .5 * tw * u * q + .35 * cup * q * q)
        p.y += noise.noise(V((p.x * 3, seed, 0))) * w * .035 + warp * .4 * tw * u * u
        p.z += noise.noise(V((p.x * 9, p.y * 25, seed))) * t * .06
        return p
    m.warp(f)
    for x, y in nails:
        m.add(cyl(.0045, .003, 'm_metal_oxidado', 7, .0008, at=(x, y, t / 2 + warp * (bow * (2 * x / l) ** 2) + .001)))
    return m


# ---------------------------------------------------------------- simulation
def _obj(m, name='o'):
    me = bpy.data.meshes.new(name); m.bm.to_mesh(me); o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o); return o


def cloth(m, colliders=(), frames=40, pin=None, pressure=0, shrink=0, mass=.3, bend=.5, tension=15, quality=6,
          self_col=False, gravity=1, air=1, thick=.004, sew=False, shear=5, comp=None, fric=10, seed=None):
    """Run a Blender cloth simulation on part m and return it deformed. pin: fn(co)->weight."""
    sc = bpy.context.scene; o = _obj(m)
    cols = []
    for c in colliders:
        k = _obj(c, 'col'); k.modifiers.new('c', 'COLLISION'); k.collision.thickness_outer = thick; k.collision.cloth_friction = fric; cols.append(k)
    md = o.modifiers.new('cl', 'CLOTH'); s = md.settings; s.quality = quality; s.mass = mass; s.air_damping = air
    s.tension_stiffness = tension; s.compression_stiffness = comp if comp is not None else tension
    s.shear_stiffness = shear; s.bending_stiffness = bend; s.shrink_min = shrink; s.effector_weights.gravity = gravity
    if pressure:
        s.use_pressure = True; s.uniform_pressure_force = pressure
    if pin:
        g = o.vertex_groups.new(name='pin')
        for v in o.data.vertices:
            w = pin(v.co)
            if w > 0: g.add([v.index], w, 'REPLACE')
        s.vertex_group_mass = 'pin'
    cs = md.collision_settings; cs.distance_min = thick; cs.use_self_collision = self_col; cs.self_distance_min = thick; cs.collision_quality = 3
    md.point_cache.frame_start = 1; md.point_cache.frame_end = frames
    sc.frame_start = 1; sc.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f)
    for c in cols:
        d = c.data; bpy.data.objects.remove(c); bpy.data.meshes.remove(d)
    a = m.angle; m._take(o); m.angle = a
    sc.frame_set(1); return m


def pillow(w, d, h, mat='m_tela_gris', n=22, pressure=6, seed=0, shrink=-.03, sag=0, round_=.18, gravity=0, piping=0, flat=.35, frames=26, bend=.3):
    """Pressure-simulated cushion/pillow (w x d footprint in XY, thickness h), centred."""
    nx = n; ny = max(4, int(n * d / w))
    # flat box shell with side wall loop
    b = box(w * .97, d * .97, h * flat, mat, b=h * .1, cuts=None)
    b.cuts(nx, ny, 1 if h > .08 else 0)
    r = round_ * min(w, d)
    def f(p):
        # soften plan corners
        ax, ay = abs(p.x) - (w * .485 - r), abs(p.y) - (d * .485 - r)
        if ax > 0 and ay > 0:
            L = math.hypot(ax, ay); M_ = max(ax, ay)
            p.x = math.copysign(w * .485 - r + ax * M_ / L, p.x); p.y = math.copysign(d * .485 - r + ay * M_ / L, p.y)
        return p
    b.warp(f); b.noise(.004, 6, seed)
    b.tri() if False else None
    b = cloth(b, frames=frames, pressure=pressure, shrink=shrink, gravity=gravity, bend=bend, tension=12, mass=.25, quality=5, air=4)
    lo, hi = b.bounds(); c = (lo + hi) / 2; b.t(*(-c))
    sx, sy, sz = hi - lo; b.s(w / sx, d / sy, h / sz)
    b.angle = 80
    return b


def rigid_settle(parts, frames=60, friction=.9, ground=True, walls=None):
    """Drop M parts under gravity (convex hulls) and return settled parts."""
    sc = bpy.context.scene
    if not sc.rigidbody_world: bpy.ops.rigidbody.world_add()
    w = sc.rigidbody_world
    if not w.collection: w.collection = bpy.data.collections.new('rb')
    w.point_cache.frame_end = frames; w.substeps_per_frame = 12; w.solver_iterations = 20
    objs = []
    def reg(o, t):
        with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]): bpy.ops.rigidbody.object_add(type=t)
        r = o.rigid_body; r.collision_shape = 'CONVEX_HULL'; r.friction = friction; r.restitution = 0; r.use_margin = True; r.collision_margin = .001
        r.linear_damping = .25; r.angular_damping = .5; return r
    for p in parts:
        o = _obj(p); lo, hi = p.bounds(); c = V((lo + hi) / 2)
        o.data.transform(Matrix.Translation(-c)); o.location = c; r = reg(o, 'ACTIVE'); s = hi - lo; r.mass = max(.05, 2000 * s[0] * s[1] * s[2] * .5); objs.append(o)
    extra = []
    if ground:
        g = _obj(box(20, 20, 1, b=0, at=(0, 0, -.5))); r = reg(g, 'PASSIVE'); r.collision_shape = 'BOX'; extra.append(g)
    for f in range(1, frames + 1): sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); out = []
    mats = [o.evaluated_get(dg).matrix_world.copy() for o in objs]
    for p, o, mw in zip(parts, objs, mats):
        b = bmesh.new(); b.from_mesh(o.data); q = M(b, None, p.angle); q.x(mw); out.append(q)
    for o in objs + extra:
        d = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(d)
    bpy.ops.rigidbody.world_remove(); sc.frame_set(1)
    return out


# ---------------------------------------------------------------- prop assembly
class Prop:
    """Collects parts per node, finalises shading/AO/UV and exports a GLB."""
    def __init__(s, name, notes='', ao=None, ground=True, empty_root=False):
        s.name, s.notes, s.ao, s.ground, s.empty_root = name, notes, ao, ground, empty_root
        s.nodes = {None: []}; s.piv = {None: (V((0, 0, 0)), Euler((0, 0, 0)))}

    def node(s, name, pivot, rot=(0, 0, 0)):
        """Child node; geometry is authored in prop space at rest pose, then rotated by rot (deg) about pivot."""
        s.nodes[name] = []; s.piv[name] = (V(pivot), Euler([math.radians(a) for a in rot])); return s

    def add(s, *parts, node=None):
        for p in parts:
            if p is None: continue
            if isinstance(p, (list, tuple)): s.add(*p, node=node)
            else: s.nodes[node].append(p)
        return s

    def shift(s, x=0, y=0, z=0):
        for k, l in s.nodes.items():
            for p in l: p.t(x, y, z)
            if k is not None: s.piv[k] = (s.piv[k][0] + V((x, y, z)), s.piv[k][1])
        return s

    def _join(s, parts):
        bm = bmesh.new(); bm.loops.layers.uv.new('UVMap'); bm.faces.layers.int.new('keep')
        for p in parts:
            c = math.radians(p.angle)
            for f in p.bm.faces: f.smooth = True
            for e in p.bm.edges:
                if len(e.link_faces) == 2: e.smooth = e.calc_face_angle(0) < c or e.link_faces[0].normal.length < .5
                else: e.smooth = False
            me = bpy.data.meshes.new('t'); p.bm.to_mesh(me); bm.from_mesh(me); bpy.data.meshes.remove(me)
        uv = bm.loops.layers.uv['UVMap']; keep = bm.faces.layers.int['keep']; bm.normal_update()
        for f in bm.faces:
            if f[keep]: continue
            n = f.normal; a = max(range(3), key=lambda i: abs(n[i]))
            for l in f.loops:
                c = l.vert.co
                l[uv].uv = ((c.y, c.z) if a == 0 else (c.x, c.z) if a == 1 else (c.x, c.y))
        return bm

    def finish(s):
        """Create scene objects with materials, weighted normals and baked AO. Returns root object."""
        mats = materials(); objs = {}; sc = bpy.context.scene
        joined = {k: s._join(p) for k, p in s.nodes.items() if p}; s._refine(joined)
        for k, parts in s.nodes.items():
            if k is None and (s.empty_root or not parts):
                o = bpy.data.objects.new(s.name, None); sc.collection.objects.link(o); objs[k] = o; continue
            bm = joined[k]; pv, ro = s.piv[k]
            if k is not None: bm.transform(Matrix.Translation(-pv))
            used = sorted({f.material_index for f in bm.faces}); rm = {u: i for i, u in enumerate(used)}
            for f in bm.faces: f.material_index = rm[f.material_index]
            # drop degenerate faces
            bad = [f for f in bm.faces if f.calc_area() < 1e-12]
            if bad: bmesh.ops.delete(bm, geom=bad, context='FACES')
            bm.faces.layers.int.remove(bm.faces.layers.int['keep'])
            n = k or s.name; me = bpy.data.meshes.new(n); bm.to_mesh(me); bm.free()
            for u in used: me.materials.append(mats[u])
            o = bpy.data.objects.new(n, me); sc.collection.objects.link(o); objs[k] = o
            md = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); md.keep_sharp = True; md.weight = 60
            with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.modifier_apply(modifier='wn')
            at = o.data.attributes.get('cn')
            if at:
                me = o.data; c = np.zeros(len(me.loops) * 3, np.float32); at.data.foreach_get('vector', c); c = c.reshape(-1, 3)
                n = np.zeros(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', n); n = n.reshape(-1, 3)
                ok = (c ** 2).sum(1) > .5; n[ok] = c[ok]; me.attributes.remove(at); me.normals_split_custom_set(n.tolist())
            if k is not None:
                o.parent = objs[None]; o.location = pv; o.rotation_euler = ro
        bpy.context.view_layer.update()
        s._ao([o for o in objs.values() if o.type == 'MESH'])
        s.objs = objs; return objs[None]

    def _refine(s, joined):
        """Inset large faces whose corners are buried in contact shadow so AO stays local to the edges."""
        vs, fs = [], []; gi = {MI[g] for g in GLASS}
        for bm in joined.values():
            bm.verts.index_update(); b = len(vs); vs += [v.co.copy() for v in bm.verts]
            fs += [tuple(v.index + b for v in f.verts) for f in bm.faces if f.material_index not in gi]
        A = np.array([v[:] for v in vs]); size = float(max(A.max(0) - A.min(0))); dist = s.ao or min(.45, max(.015, size * .28)); bvh = BVHTree.FromPolygons(vs, fs)
        D = [(math.sqrt((i + .5) / 14) * math.cos(i * 2.4), math.sqrt((i + .5) / 14) * math.sin(i * 2.4), math.sqrt(1 - (i + .5) / 14)) for i in range(14)]
        def occ(p, n):
            t = (V((0, 0, 1)) if abs(n.z) < .9 else V((1, 0, 0))).cross(n).normalized(); b = n.cross(t); o = 0; q = p + n * dist * .004
            for x, y, z in D:
                h = bvh.ray_cast(q, t * x + b * y + n * z, dist)[3]
                if h is not None: o += 1 - h / dist
            return o / 14
        for bm in joined.values():
            todo = []
            for f in bm.faces:
                if f.material_index in gi: continue
                a = f.calc_area()
                if a < (.045 * size) ** 2 or f.normal.length < .5: continue
                c = f.calc_center_median(); short = a / max(1e-6, max(e.calc_length() for e in f.edges))
                if short < .03 * size: continue
                k = sum(occ(v.co, f.normal) for v in f.verts) / len(f.verts)
                if k - occ(c, f.normal) > .12: todo.append((f, min(.28 * short, dist * .22)))
            uv = bm.loops.layers.uv['UVMap']; keep = bm.faces.layers.int['keep']
            for f, w in todo:
                vs_ = list(f.verts); n = len(vs_); c = f.calc_center_median(); nr = f.normal.copy()
                e = [vs_[(i + 1) % n].co - vs_[i].co for i in range(n)]
                if any(e[i - 1].cross(e[i]).dot(nr) < -1e-10 for i in range(n)): continue  # concave
                short = f.calc_area() / max(x.length for x in e); k = 1 - min(.6, 2 * w / short)
                us = [l[uv].uv.copy() for l in f.loops]; uc = sum(us, us[0] * 0) / n; ui = [uc + (u - uc) * k for u in us]
                inn = [bm.verts.new(c + (v.co - c) * k) for v in vs_]; fl = [e_.smooth for e_ in f.edges]
                for i in range(n):
                    j = (i + 1) % n; q = bm.faces.new((vs_[i], vs_[j], inn[j], inn[i]), f)
                    for l, u in zip(q.loops, (us[i], us[j], ui[j], ui[i])): l[uv].uv = u
                q = bm.faces.new(inn, f)
                for l, u in zip(q.loops, ui): l[uv].uv = u
                bm.faces.remove(f)

    def _ao(s, objs, rays=36):
        vs, fs = [], []; pts = []
        for o in objs:
            mw = o.matrix_world; b = len(vs); me = o.data
            vs += [mw @ v.co for v in me.vertices]
            gl = {i for i, m in enumerate(me.materials) if m.name in GLASS or 'emisivo' in m.name}
            fs += [tuple(i + b for i in p.vertices) for p in me.polygons if p.material_index not in gl]
        A = np.array([v[:] for v in vs]); lo, hi = A.min(0), A.max(0); size = float(max(hi - lo))
        dist = s.ao or min(.45, max(.015, size * .28)); eps = max(5e-5, dist * .004)
        if s.ground:
            b = len(vs); z = lo[2] - 1e-3; e = size * 2
            vs += [V((-e, -e, z)), V((e, -e, z)), V((e, e, z)), V((-e, e, z))]; fs.append((b, b + 1, b + 2, b + 3))
        bvh = BVHTree.FromPolygons(vs, fs, epsilon=0.0)
        rng = np.random.default_rng(4); dirs = []
        for i in range(rays):
            u = (i + .5) / rays; th = i * 2.399963; r = math.sqrt(u); dirs.append((r * math.cos(th), r * math.sin(th), math.sqrt(1 - u)))
        for o in objs:
            me = o.data; mw = o.matrix_world; nm = mw.to_3x3(); vals = np.ones(len(me.vertices)); cast = bvh.ray_cast
            for v in me.vertices:
                n = (nm @ v.normal).normalized(); p = mw @ v.co + n * eps
                t = (V((0, 0, 1)) if abs(n.z) < .9 else V((1, 0, 0))).cross(n).normalized(); bt = n.cross(t); occ = 0
                for x, y, z in dirs:
                    h = cast(p, t * x + bt * y + n * z, dist)
                    if h[3] is not None: occ += 1 - (h[3] / dist) ** 1.0 * .85
                vals[v.index] = 1 - occ / rays
            # light smoothing to kill speckle
            ed = np.array([e.vertices[:] for e in me.edges]); 
            if len(ed):
                acc = vals.copy() * 2; cnt = np.full(len(vals), 2.0)
                np.add.at(acc, ed[:, 0], vals[ed[:, 1]]); np.add.at(acc, ed[:, 1], vals[ed[:, 0]]); np.add.at(cnt, ed[:, 0], 1); np.add.at(cnt, ed[:, 1], 1)
                vals = .55 * vals + .45 * acc / cnt
            # stretch: open faces ->1, crevices -> dark
            vals = np.clip((vals - .12) / .80, .03, 1) ** 1.05
            ca = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT'); buf = np.ones((len(vals), 4), np.float32); buf[:, :3] = vals[:, None]
            ca.data.foreach_set('color', buf.ravel())  # linear value; exporter writes linear COLOR_0
            me.color_attributes.active_color = ca

    def export(s):
        """Write GLB + manifest entry."""
        os.makedirs(OUT, exist_ok=True); path = os.path.join(OUT, s.name + '.glb')
        bpy.ops.object.select_all(action='DESELECT') if bpy.context.view_layer.objects.active else None
        for o in s.objs.values(): o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
            export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
            export_animations=False, export_skins=False, export_morph=False, export_tangents=False, export_extras=False)
        tris = 0; lo = V((1e9,) * 3); hi = -lo; ms = set()
        for o in s.objs.values():
            if o.type != 'MESH': continue
            tris += sum(len(p.vertices) - 2 for p in o.data.polygons); ms |= {m.name for m in o.data.materials}
            for v in o.data.vertices:
                c = o.matrix_world @ v.co
                for i in range(3): lo[i] = min(lo[i], c[i]); hi[i] = max(hi[i], c[i])
        d = hi - lo; mp = os.path.join(OUT, 'manifest.json')
        man = json.load(open(mp)) if os.path.exists(mp) else {}
        man[s.name] = dict(tris=tris, size=[round(d.x, 3), round(d.z, 3), round(d.y, 3)], bounds_min=[round(lo.x, 3), round(lo.z, 3), round(-hi.y, 3)],
                           bounds_max=[round(hi.x, 3), round(hi.z, 3), round(-lo.y, 3)],
                           children=[k for k in s.nodes if k], materials=sorted(ms), notes=s.notes)
        json.dump(man, open(mp, 'w'), indent=1, ensure_ascii=False)
        print(f'{s.name:20s} {tris:6d} tris  {d.x:.2f}x{d.z:.2f}x{d.y:.2f}  {len(ms)} mats', flush=True)


REG = {}
def prop(name):
    def d(f): REG[name] = f; return f
    return d


def build(name):
    t = time.time(); reset(); random.seed(name); p = REG[name](); p.finish(); p.export()
    print(f'   {time.time() - t:.1f}s', flush=True)
