"""Contact-sheet renderer for animation reviews (painter's algorithm on PIL).

Draws an articulated proxy athlete (never shipped) or the skinned footballer.glb,
from side / kicker / front cameras, with ground grid, ball and motion trails.
"""
from __future__ import annotations

import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from anim_core import mv, norm

SKIN, SHIRT, SHORT, SOCK, BOOT, HAIR, GLOVE = (214, 160, 122), (232, 236, 240), (40, 48, 60), (190, 255, 0), (255, 90, 60), (52, 36, 28), (190, 255, 0)
SIDE_B = 0.72  # right limbs are darker, so left and right read at a glance


def _loft(a, b, prof, wide, seg=8):
    """Tube from a to b; prof = [(t, half-width, half-depth)], `wide` = width axis."""
    a, b = np.array(a, float), np.array(b, float)
    y = norm(b - a)
    x = norm(np.array(wide, float) - y * np.dot(wide, y))
    z = np.cross(x, y)
    ang = np.linspace(0, 2 * np.pi, seg, endpoint=False) + np.pi / seg
    verts, faces = [], []
    for t, rx, rz in prof:
        c = a + (b - a) * t
        verts += [c + x * np.cos(q) * rx + z * np.sin(q) * rz for q in ang]
    for i in range(len(prof) - 1):
        for k in range(seg):
            p, q = i * seg + k, i * seg + (k + 1) % seg
            faces += [(p, q, q + seg), (p, q + seg, p + seg)]
    n = len(verts)
    verts += [a + (b - a) * prof[0][0], a + (b - a) * prof[-1][0]]
    for k in range(seg):
        faces += [(n, (k + 1) % seg, k), (n + 1, (len(prof) - 1) * seg + k, (len(prof) - 1) * seg + (k + 1) % seg)]
    return np.array(verts), np.array(faces)


class Mesh:
    """Triangles bound to bones (rigid for the proxy, blended for a real mesh)."""

    def __init__(self):
        self.v, self.f, self.c, self.j, self.w = [], [], [], [], []
        self.n = 0

    def put(self, bone, vf, color):
        v, f = vf
        self.v.append(v); self.f.append(f + self.n); self.c.append(np.repeat([color], len(f), 0))
        j = np.zeros((len(v), 4), int); j[:, 0] = bone
        w = np.zeros((len(v), 4)); w[:, 0] = 1
        self.j.append(j); self.w.append(w); self.n += len(v)

    def done(self):
        self.v, self.f, self.c = np.concatenate(self.v), np.concatenate(self.f), np.concatenate(self.c).astype(float)
        self.j, self.w = np.concatenate(self.j), np.concatenate(self.w)
        return self


def proxy(rig, keeper=False) -> Mesh:
    m, P, I = Mesh(), rig.pos, rig.i
    p = lambda n: P[I[n]]
    X, dark = np.array([1.0, 0, 0]), lambda c: tuple(int(k * SIDE_B) for k in c)
    shirt = (255, 120, 40) if keeper else SHIRT
    m.put(I["hips"], _loft(p("hips") + [0, -0.09, 0], p("spine") + [0, 0.03, 0], [(0, .13, .11), (.4, .175, .125), (1, .15, .11)], X), SHORT)
    m.put(I["spine"], _loft(p("spine") - [0, .02, 0], p("chest") + [0, .03, 0], [(0, .15, .108), (.6, .15, .108), (1, .165, .115)], X), shirt)
    m.put(I["chest"], _loft(p("chest") - [0, .02, 0], p("neck") + [0, .02, 0], [(0, .162, .112), (.45, .2, .135), (.85, .185, .11), (1, .09, .07)], X), shirt)
    num = p("chest") + [0, .12, .135]
    m.put(I["chest"], _loft(num - [.0, .05, .02], num + [0, .05, -.01], [(0, .05, .02), (1, .05, .02)], X), (30, 60, 200))
    m.put(I["neck"], _loft(p("neck") - [0, .02, 0], p("head") + [0, .04, 0], [(0, .062, .062), (1, .058, .06)], X), SKIN)
    h = p("head")
    m.put(I["head"], _loft(h + [0, -.01, .015], h + [0, .285, -.005], [(0, .045, .055), (.12, .075, .1), (.4, .098, .118), (.55, .102, .12)], X, 10), SKIN)
    m.put(I["head"], _loft(h + [0, .15, -.012], h + [0, .3, -.02], [(0, .106, .124), (.5, .1, .118), (.85, .07, .085), (1, .03, .04)], X, 10), HAIR)
    m.put(I["head"], _loft(h + [0, .12, .11], h + [0, .075, .15], [(0, .012, .012), (1, .022, .016)], X, 5), SKIN)
    for s in ("L", "R"):
        k = (lambda c: c) if s == "L" else dark
        g = 1 if s == "L" else -1
        a, e, w, f1, f2 = (p(f"{b}_{s}") for b in ("upperArm", "foreArm", "hand", "fingers1", "fingers2"))
        up, fo, ha = (I[f"{b}_{s}"] for b in ("upperArm", "foreArm", "hand"))
        front = np.array([0, 0, 1.0])
        m.put(I[f"clavicle_{s}"], _loft(a - [g * .07, .02, 0], a + [g * .02, .0, 0], [(0, .07, .07), (1, .068, .068)], front), k(shirt))
        m.put(up, _loft(a - (e - a) * .1, a + (e - a) * .62, [(0, .055, .05), (.25, .07, .066), (1, .062, .058)], front), k(shirt))
        m.put(up, _loft(a + (e - a) * .55, e, [(0, .05, .048), (1, .038, .038)], front), k(shirt if keeper else SKIN))
        m.put(fo, _loft(e - (w - e) * .06, w, [(0, .037, .037), (.3, .047, .043), (1, .029, .026)], front), k(shirt if keeper else SKIN))
        hc = GLOVE if keeper else SKIN
        t = 1.45 if keeper else 1.0
        m.put(ha, _loft(w, f1, [(0, .03 * t, .02 * t), (.4, .046 * t, .022 * t), (1, .046 * t, .02 * t)], front), k(hc))
        m.put(I[f"fingers1_{s}"], _loft(f1, f2, [(0, .044 * t, .018 * t), (1, .042 * t, .016 * t)], front), k(hc))
        end = f2 + norm(f2 - f1) * .05
        m.put(I[f"fingers2_{s}"], _loft(f2, end, [(0, .04 * t, .016 * t), (1, .032 * t, .012 * t)], front), k(hc))
        th = p(f"thumb_{s}")
        m.put(I[f"thumb_{s}"], _loft(th - [0, 0, .01], th + [g * .012, -.05, .045], [(0, .016 * t, .016 * t), (1, .013 * t, .013 * t)], X), k(hc))
        hip, kn, an, to = (p(f"{b}_{s}") for b in ("upperLeg", "lowerLeg", "foot", "toes"))
        m.put(I[f"upperLeg_{s}"], _loft(hip + [0, .02, 0], hip + (kn - hip) * .62, [(0, .09, .1), (.4, .098, .105), (1, .1, .1)], X), k(SHORT))
        m.put(I[f"upperLeg_{s}"], _loft(hip + (kn - hip) * .5, kn - [0, .02, 0], [(0, .072, .076), (1, .054, .058)], X), k(SKIN))
        m.put(I[f"lowerLeg_{s}"], _loft(kn + [0, .03, .006], an + [0, .02, 0], [(0, .052, .056), (.32, .06, .066), (1, .038, .042)], X), k(SOCK))
        heel = np.array([an[0], .045, an[2] - .062])
        tip = np.array([to[0], .032, to[2] + .0])
        m.put(I[f"foot_{s}"], _loft(heel, tip, [(0, .036, .042), (.3, .042, .055), (.6, .046, .045), (1, .05, .03)], X), k(BOOT))
        m.put(I[f"toes_{s}"], _loft(tip - [0, 0, .01], tip + [0, -.004, .095], [(0, .05, .03), (.6, .044, .026), (1, .024, .018)], X), k(BOOT))
    return m.done()


def read_glb(path):
    d = Path(path).read_bytes()
    n = struct.unpack("<I", d[12:16])[0]
    return json.loads(d[20:20 + n]), d[20 + n + 8:]


def accessor(j, blob, i):
    a = j["accessors"][i]
    bv = j["bufferViews"][a["bufferView"]]
    dt = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}[a["componentType"]]
    nc = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a["type"]]
    off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    size = np.dtype(dt).itemsize * nc
    stride = bv.get("byteStride", size)
    raw = np.frombuffer(blob, "u1", count=stride * (a["count"] - 1) + size, offset=off)
    idx = np.arange(a["count"])[:, None] * stride + np.arange(size)
    x = np.frombuffer(raw[idx].tobytes(), dt).reshape(a["count"], nc).astype(float)
    if a.get("normalized"):
        x = np.maximum(x / {"i1": 127, "u1": 255, "<i2": 32767, "<u2": 65535}[dt], -1)
    return x


def _known(rig, j: dict, node: int) -> int:
    """Rig index of a skin joint. Helper joints that only the character has (armpits) ride on their nearest rig ancestor."""
    parent = {k: i for i, n in enumerate(j["nodes"]) for k in n.get("children", [])}
    while j["nodes"][node]["name"] not in rig.i and node in parent:
        node = parent[node]
    return rig.i.get(j["nodes"][node]["name"], 0)


def skinned(rig, path, hide=lambda name: False) -> Mesh:
    """Load every skinned primitive of a GLB onto the rig (first morph state)."""
    j, blob = read_glb(path)
    m = Mesh()
    rng = {}
    for node in j["nodes"]:
        if "mesh" not in node or hide(node.get("name", "")):
            continue
        skin = j["skins"][node["skin"]] if "skin" in node else None
        for pr in j["meshes"][node["mesh"]]["primitives"]:
            at = pr["attributes"]
            v = accessor(j, blob, at["POSITION"])
            if "translation" in node or "scale" in node:
                v = v * np.array(node.get("scale", [1, 1, 1])) + np.array(node.get("translation", [0, 0, 0]))
            f = accessor(j, blob, pr["indices"]).astype(int).reshape(-1, 3)
            if skin is None:
                continue
            names = [_known(rig, j, q) for q in skin["joints"]]
            jt = np.array(names)[accessor(j, blob, at["JOINTS_0"]).astype(int)]
            w = accessor(j, blob, at["WEIGHTS_0"])
            ibm = accessor(j, blob, skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
            k0 = skin["joints"].index(next(q for q in skin["joints"] if j["nodes"][q]["name"] == "hips"))
            rest = np.eye(4); rest[:3, :3] = rig.rot[rig.i["hips"]]; rest[:3, 3] = rig.pos[rig.i["hips"]]
            fixm = rest @ ibm[k0]
            v = v @ fixm[:3, :3].T + fixm[:3, 3]
            mat = j.get("materials", [{}])[pr.get("material", 0)] if j.get("materials") else {}
            col = mat.get("pbrMetallicRoughness", {}).get("baseColorFactor", [.7, .7, .7, 1])[:3]
            key = node.get("name", "")
            rng[key] = (m.n, m.n + len(v))
            c = tuple(255 * np.array(col) ** (1 / 2.2))
            m.v.append(v); m.f.append(f + m.n); m.c.append(np.repeat([c], len(f), 0)); m.j.append(jt); m.w.append(w); m.n += len(v)
    m.done()
    m.ranges = rng
    return m


LOOK = {"skin_head": (190, 140, 108), "eyes": (240, 240, 240), "brows": (50, 36, 28), "mouth": (150, 70, 66), "legs": (190, 140, 108), "arms": (190, 140, 108), "hands": (190, 140, 108), "hair_fade": (52, 38, 30), "boots": (255, 96, 60)}
KIT = {False: {"shirt_short": (228, 232, 236), "shorts": (30, 38, 56), "socks": (228, 232, 236)}, True: {"shirt_short": (255, 122, 26), "arms": (255, 122, 26), "shorts": (30, 34, 44), "socks": (255, 122, 26), "gloves": (190, 255, 0)}}


def footballer(rig, path, keeper: bool) -> Mesh:
    """The shipped character mesh, dressed as kicker or keeper with flat preview colours."""
    look = {**LOOK, **KIT[keeper]}
    if keeper:
        look.pop("hands")
    m = skinned(rig, path, lambda n: n not in look)
    m.c = np.array(m.c, float)
    owner = np.empty(m.n, dtype=object)
    for name, (a, b) in m.ranges.items():
        owner[a:b] = name
    m.c[:] = [look[owner[i]] for i in m.f[:, 0]]
    return m


def deform(rig, mesh: Mesh, W, P):
    """Linear blend skinning of one frame."""
    M = W @ np.swapaxes(rig.rot, -1, -2)
    out = np.zeros_like(mesh.v)
    for k in range(4):
        b = mesh.j[:, k]
        out += mesh.w[:, k:k + 1] * (mv(M[b], mesh.v - rig.pos[b]) + P[b])
    return out


class Camera:
    def __init__(self, eye, target, fov=30, size=(260, 300), ortho=None):
        self.eye, self.size, self.ortho = np.array(eye, float), size, ortho
        f = norm(np.array(target, float) - self.eye)
        r = norm(np.cross(f, [0, 1, 0]))
        self.R = np.stack([r, np.cross(r, f), f])
        self.k = size[1] / 2 / np.tan(np.radians(fov) / 2)

    def project(self, v):
        q = (np.asarray(v) - self.eye) @ self.R.T
        if self.ortho:
            s = self.size[1] / self.ortho
            return np.stack([self.size[0] / 2 + q[:, 0] * s, self.size[1] / 2 - q[:, 1] * s], -1), q[:, 2]
        z = np.maximum(q[:, 2], 0.05)
        return np.stack([self.size[0] / 2 + self.k * q[:, 0] / z, self.size[1] / 2 - self.k * q[:, 1] / z], -1), q[:, 2]


LIGHT = norm(np.array([0.5, 1.0, 0.55]))


def draw_frame(img, cam, tris, cols, ball=None, grid=None, trails=(), ss=2):
    """Render triangles (T,3,3) into a PIL image with flat shading."""
    dr = ImageDraw.Draw(img)
    if grid is not None:
        x0, x1, z0, z1, step = grid
        for x in np.arange(x0, x1 + 1e-6, step):
            a, d = cam.project(np.array([[x, 0, z0], [x, 0, z1]]))
            if (d > 0.1).all():
                dr.line([tuple(a[0]), tuple(a[1])], fill=(60, 96, 74) if abs(x) > 1e-6 else (190, 255, 0), width=ss)
        for z in np.arange(z0, z1 + 1e-6, step):
            a, d = cam.project(np.array([[x0, 0, z], [x1, 0, z]]))
            if (d > 0.1).all():
                dr.line([tuple(a[0]), tuple(a[1])], fill=(60, 96, 74) if abs(z) > 1e-6 else (255, 255, 255), width=ss)
    n = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    flatp = tris.reshape(-1, 3)
    # soft ground shadow
    sh = flatp.copy(); sh[:, 0] -= sh[:, 1] * .25; sh[:, 2] -= sh[:, 1] * .2; sh[:, 1] = 0
    s2, d2 = cam.project(sh)
    for t in s2.reshape(-1, 3, 2)[::1]:
        dr.polygon([tuple(q) for q in t], fill=(18, 40, 28))
    p, d = cam.project(flatp)
    p, d = p.reshape(-1, 3, 2), d.reshape(-1, 3)
    view = tris.mean(1) - cam.eye
    if cam.ortho:
        view = np.repeat(cam.R[2][None], len(tris), 0)
    face = np.sum(n * view, 1)
    nn = np.where(face[:, None] > 0, -n, n)
    lam = 0.42 + 0.58 * np.clip(nn @ LIGHT, 0, 1) + 0.16 * np.clip(nn @ np.array([-.6, .1, -.8]), 0, 1)
    col = np.clip(cols * lam[:, None], 0, 255).astype(int)
    items = [(z, 0, i) for i, z in enumerate(d.mean(1))]
    if ball is not None:
        bp, bd = cam.project(np.array([ball]))
        r = (cam.size[1] / cam.ortho if cam.ortho else cam.k / max(bd[0], .1)) * 0.13
        items.append((bd[0], 1, (bp[0], r)))
    items.sort(key=lambda q: -q[0])
    for _z, kind, i in items:
        if kind == 0:
            dr.polygon([tuple(q) for q in p[i]], fill=tuple(col[i]))
        else:
            (bx, by), r = i
            dr.ellipse([bx - r, by - r, bx + r, by + r], fill=(245, 245, 245), outline=(20, 20, 20), width=ss)
    for pts, c in trails:
        q, _ = cam.project(pts)
        dr.line([tuple(k) for k in q], fill=c, width=ss)


def sheet(rig, mesh, W, P, times, idx, cams, path, title="", ball_at=None, trails=True, cell=(250, 290), grid=(-6, 6, -6, 6, 0.5), cols=None, quality=84):
    """Contact sheet: one row (or wrapped rows) of frames per camera."""
    ss = 2
    n = len(idx)
    cols = cols or n
    rows_per = int(np.ceil(n / cols))
    w, h = cell
    out = Image.new("RGB", (w * cols, (h * rows_per) * len(cams) + 26), (12, 15, 18))
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 13)
    except OSError:
        font = ImageFont.load_default()
    tri_cache = {}
    for ci, cam_fn in enumerate(cams):
        for k, fi in enumerate(idx):
            cam = cam_fn(P[fi], (w * ss, h * ss))
            img = Image.new("RGB", (w * ss, h * ss), (30, 62, 44))
            if fi not in tri_cache:
                tri_cache[fi] = deform(rig, mesh, W[fi], P[fi])[mesh.f]
            tr = []
            if trails:
                lo = max(0, fi - 14)
                for b, c in (("toes_R", (255, 80, 60)), ("toes_L", (255, 200, 60)), ("hand_R", (80, 160, 255)), ("hand_L", (120, 255, 255)), ("head", (255, 255, 255))):
                    if fi > lo:
                        tr.append((P[lo:fi + 1, rig.i[b]], c))
            draw_frame(img, cam, tri_cache[fi], mesh.c, ball_at(times[fi]) if ball_at else None, grid, tr, ss)
            im = img.resize((w, h), Image.LANCZOS)
            d = ImageDraw.Draw(im)
            d.text((5, 4), f"{times[fi]:.2f}s", fill=(190, 255, 0), font=font)
            d.line([(w - 1, 0), (w - 1, h)], fill=(12, 15, 18))
            r, c = divmod(k, cols)
            out.paste(im, (c * w, 26 + (ci * rows_per + r) * h))
    ImageDraw.Draw(out).text((8, 5), title, fill=(255, 255, 255), font=font)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    out.save(path, quality=quality)
    return out


def cam_follow(direction, dist=5.2, height=1.1, fov=26, axis_lock=None, look=0.95):
    """Camera that tracks the pelvis over the ground; direction is where it looks FROM."""
    d = np.array(direction, float)

    def make(P, size):
        c = np.array([P[1, 0], 0, P[1, 2]]) if axis_lock is None else np.array(axis_lock, float)
        return Camera(c + norm(d) * dist + [0, height, 0], c + [0, look, 0], fov, size)
    return make


def cam_fixed(eye, target, fov=30):
    return lambda P, size: Camera(eye, target, fov, size)
