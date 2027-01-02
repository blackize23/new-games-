"""Facial shape keys: presets, expressions, mouth interior (agent 02).

The head is sculpted with parted lips. `shape()` moves sculpt-pose points to any
mouth/jaw/brow configuration, so skin, beard and lips share the same deformer.
"""
from __future__ import annotations

import numpy as np

from char_head import BROW_NEUTRAL, EYE_L, HS, LID_NEUTRAL, MOUTH_Z, to_face, to_world
from char_sdf import mix, sstep

# Mouth: w half width, c corner height, u / l inner edge heights at the centre (closed lips overlap a little), pu / pl squareness,
# out pushes the lips forward, jaw drops the chin, hide draws the teeth back behind closed or
# barely parted lips (1 = 1.3 cm): only mouths that show them on purpose set it to 0.
MOUTH0 = dict(w=3.05, c=-7.20, u=-7.16, l=-7.12, pu=2.0, pl=2.0, out=0.0, jaw=0.0, hide=0.5)
CHEEK0 = dict(cheek=0.0, puff=0.0, nose=0.0, frown=0.0, flare=0.0, dimple=0.0)

EXPR = {
    'focus': dict(   # On screen most of the time: attentive, never so strong that it erases the temper of the face.
        mouth=dict(w=2.90, c=-7.25, u=-7.14, l=-7.10, out=0.08, jaw=-0.10),
        cheek=dict(frown=0.35, nose=0.05),
        brow=[(1.35, 2.20), (2.65, 2.80), (4.4, 3.50), (6.25, 3.55), (7.55, 2.70)],
        lid=dict(up=13.0, upk=6.5, lo=-14.0, tilt=4.0, inner=-3.0)),
    'effort': dict(
        mouth=dict(w=3.70, c=-7.45, u=-6.35, l=-8.30, pu=4.0, pl=4.0, out=-0.20, jaw=0.20, hide=0.0),
        cheek=dict(frown=0.9, nose=0.45, cheek=0.45),
        brow=[(1.25, 2.35), (2.7, 2.65), (4.5, 3.10), (6.3, 3.2), (7.6, 2.4)],
        lid=dict(up=9.0, upk=8.0, lo=-7.0, tilt=4.0, inner=-2.0)),
    'joy': dict(
        mouth=dict(w=3.85, c=-6.45, u=-6.40, l=-9.35, pu=3.0, pl=2.3, out=-0.15, jaw=1.45, hide=0.0),
        cheek=dict(cheek=0.70, puff=0.40),
        brow=[(1.6, 3.55), (2.8, 4.45), (4.5, 5.05), (6.3, 4.55), (7.6, 3.2)],
        lid=dict(up=18.0, upk=-1.0, lo=-7.0, tilt=4.0, inner=-2.0)),
    'shock': dict(
        mouth=dict(w=1.90, c=-8.05, u=-6.60, l=-9.65, pu=2.2, pl=2.2, out=0.35, jaw=1.75, hide=0.0),
        cheek=dict(cheek=-0.3),
        brow=[(1.7, 4.6), (2.8, 5.4), (4.5, 5.9), (6.3, 5.3), (7.6, 3.9)],
        lid=dict(up=31.0, upk=0.0, lo=-25.0, tilt=2.0, inner=-1.0)),
    'sad': dict(
        mouth=dict(w=3.0, c=-8.15, u=-7.02, l=-6.98, pu=1.8, pl=2.0, out=0.15, jaw=0.05),
        cheek=dict(cheek=-0.2, frown=-0.3),
        brow=[(1.6, 4.45), (2.6, 4.45), (4.3, 3.95), (6.1, 2.95), (7.4, 1.75)],
        lid=dict(up=12.0, upk=-8.0, lo=-15.0, tilt=0.0, inner=1.0)),
    'angry': dict(
        mouth=dict(w=3.45, c=-7.95, u=-6.35, l=-9.0, pu=3.4, pl=3.6, out=0.0, jaw=1.05, hide=0.0),
        cheek=dict(frown=1.1, nose=0.55, cheek=0.25),
        brow=[(1.2, 2.25), (2.7, 2.80), (4.5, 3.80), (6.3, 4.25), (7.7, 3.35)],
        lid=dict(up=15.0, upk=13.0, lo=-12.0, tilt=5.0, inner=-4.0)),
    # Closed and warm: the corners climb, the cheeks push the lower lids up.
    'smile': dict(
        mouth=dict(w=3.65, c=-6.35, u=-7.20, l=-7.16, pu=1.8, pl=1.8, out=-0.05, jaw=0.05),
        cheek=dict(cheek=0.62, puff=0.35),
        brow=[(1.6, 2.95), (2.75, 3.65), (4.45, 4.30), (6.25, 4.0), (7.55, 2.85)],
        lid=dict(up=14.0, upk=1.0, lo=-11.5, tilt=4.0, inner=-2.5)),
    # A kick he wants back: lips pressed flat and dragged to his left, pinched brow, heavy lids. `right` is what the other half does differently.
    'frustrated': dict(
        mouth=dict(w=3.45, c=-8.35, u=-7.02, l=-6.98, pu=2.4, pl=2.4, out=-0.12, jaw=-0.15),
        cheek=dict(frown=1.0, nose=0.30, cheek=0.25, puff=0.45),
        brow=[(1.25, 2.40), (2.65, 2.72), (4.4, 3.18), (6.2, 3.15), (7.5, 2.30)],
        right=dict(mouth=dict(w=2.55, c=-7.95, u=-7.02, l=-6.98, pu=2.4, pl=2.4, out=-0.12, jaw=-0.15), cheek=dict(frown=1.0, nose=0.10, puff=0.30)),
        lid=dict(up=8.5, upk=2.0, lo=-14.5, tilt=3.0, inner=-2.5)),
    # Two layers that are never an expression of their own: both brows up, and lips that let the air through.
    'brows': dict(brow=[(1.55, 3.75), (2.7, 4.55), (4.4, 5.20), (6.2, 4.85), (7.5, 3.55)]),
    'breath': dict(mouth=dict(w=3.0, u=-7.03, l=-7.42, pu=2.4, pl=2.4, out=0.06, jaw=0.30, hide=1.0), cheek=dict(flare=1.0)),
    # Closes past the lower lid, so that wide-eyed faces shut their eyes too.
    'blink': dict(lid=dict(up=-15.0, upk=0.0, lo=-10.0, tilt=1.0, inner=-3.0)),
}

# Head presets on top of face 0, the square hero. Every one has its own skull line, features and temper:
#   build   width gain at cheekbone, jaw and chin, `drop` lengthens the lower face (cm), `lift` raises nose and mouth, `soft` fills the line under the jaw
#   moves   brush moves (centre, radius, displacement), mirrored on x
#   left / right   resting mouth, cheeks and brow of each half; `right` defaults to `left`. brow = height of inner end, arch and outer end
#   brow_size      weight of the eyebrow; lid = offsets of LID_NEUTRAL
FACES = {
    'face_1': dict(   # Sly fox: long, narrow, hawk nose, one raised brow and half a smile.
        build=dict(cheek=0.03, jaw=-0.16, chin=-0.30, drop=0.70),
        moves=[((0, 13.6, -0.6), (2.0, 3.0, 2.4), (0, 0.85, 0.2)), ((0, 14.6, -4.0), (2.2, 2.4, 1.6), (0, 0.5, -0.75)),
               ((6.6, 8.0, -2.4), (2.8, 3.6, 2.0), (0.40, 0.30, 0.6)), ((5.0, 8.0, -6.2), (2.8, 3.6, 2.6), (-0.45, -0.30, 0)),
               ((0, 11.0, -11.0), (2.0, 2.6, 1.8), (0, 0.55, -0.2)), ((10, -1, 0), (2.4, 4.0, 5.0), (0.5, 0.3, 0.2))],
        left=dict(mouth=dict(w=3.45, c=-6.40), cheek=dict(cheek=0.45, puff=0.10), brow=(0.25, 0.95, 0.75)),
        right=dict(mouth=dict(w=2.95, c=-7.30), brow=(-0.35, -0.15, 0.30)),
        brow_size=0.85, lid=dict(up=-3.5, upk=2.0, lo=3.5, tilt=3.0)),
    'face_2': dict(   # Proud bruiser: anvil jaw, broad round nose, low heavy brow, closed half smile that climbs on his left.
        build=dict(cheek=0.0, jaw=0.04, chin=0.20, drop=-0.75, lift=0.35),
        moves=[((2.2, 12.5, -3.6), (1.6, 2.2, 1.8), (0.32, 0.0, 0.0)), ((1.2, 14.0, -3.5), (1.4, 2.2, 2.0), (0.18, 0.0, 0.0)),
               ((4.0, 11.6, 3.2), (4.2, 2.6, 1.7), (0.10, 0.25, -0.45)), ((0, 12.4, -7.3), (3.0, 2.2, 1.9), (0, 0.22, 0)),
               ((0, 11.0, -10.8), (3.4, 2.6, 2.0), (0, 0.05, 0.0))],
        left=dict(mouth=dict(w=4.00, c=-5.85, u=-7.13, l=-7.09, pu=1.45, pl=1.45), cheek=dict(cheek=0.50, frown=0.60, dimple=0.42), brow=[(1.45, 1.85), (2.75, 2.65), (4.5, 3.60), (6.2, 3.95), (7.45, 3.40)]),
        right=dict(mouth=dict(w=3.45, c=-7.00, u=-7.13, l=-7.09), cheek=dict(frown=0.60), brow=[(1.45, 1.65), (2.75, 2.05), (4.5, 2.65), (6.2, 2.80), (7.45, 2.20)]),
        brow_size=1.38, lid=dict(up=-1.5, upk=4.0, lo=1.5, tilt=0.5)),
    'face_3': dict(   # Cheerful kid: short round face, soft jaw, button nose, wide eyes, ready smile.
        build=dict(cheek=0.06, jaw=-0.05, chin=-0.14, drop=-0.95, soft=0.9),
        moves=[((0, 14.4, -3.6), (2.0, 2.4, 1.8), (0, -0.85, 0.75)), ((1.6, 12.8, -4.0), (1.4, 2.0, 1.4), (-0.30, -0.2, 0.35)),
               ((0, 12.6, 0.8), (1.6, 2.0, 2.4), (0, -0.45, 0)), ((5.4, 9.0, -4.6), (2.8, 3.2, 2.6), (0.45, 0.70, 0.1)),
               ((4.0, 11.6, 3.2), (4.2, 2.6, 1.7), (0, -0.50, 0.25)), ((6.6, 8.0, -2.4), (2.4, 3.0, 1.6), (-0.25, -0.2, -0.2))],
        left=dict(mouth=dict(w=3.55, c=-6.30), cheek=dict(cheek=0.50, puff=0.20), brow=(0.70, 0.85, 0.45)),
        brow_size=0.80, lid=dict(up=3.0, upk=-3.0, lo=4.0, tilt=0.0)),
    'face_4': dict(   # Calm veteran: big beak, hollow cheeks, lantern chin, brows that slope down at the outer end.
        build=dict(cheek=0.0, jaw=-0.05, chin=0.12, drop=0.85),
        moves=[((0, 13.6, -1.0), (1.8, 2.6, 1.7), (0, 1.35, 0.1)), ((0, 14.8, -4.2), (2.4, 2.4, 1.8), (0, 0.55, -0.55)),
               ((1.8, 13.0, -4.2), (1.8, 2.2, 1.6), (0.55, 0.1, -0.2)), ((5.2, 8.4, -6.0), (2.6, 3.4, 2.6), (-0.60, -0.45, 0)),
               ((0, 11.0, -11.0), (2.6, 3.0, 2.2), (0, 0.95, -0.25)), ((7.0, 7.6, -1.6), (2.4, 3.6, 1.8), (0.50, 0.1, 0.30)),
               ((8.0, 3.0, 5.0), (3.0, 5.0, 4.0), (-0.45, 0, 0)), ((10, -1, -3.0), (2.4, 4.0, 3.0), (0.35, 0, -0.5))],
        left=dict(mouth=dict(w=3.75, c=-7.05), cheek=dict(cheek=0.10), brow=(0.55, 0.20, -0.80)),
        brow_size=1.15, lid=dict(up=-2.0, upk=-5.0, lo=0.0, tilt=-4.0)),
    'face_5': dict(   # Jolly giant: broad egg of a face, full cheeks, soft double chin, closed smile.
        build=dict(cheek=0.07, jaw=0.10, chin=0.10, drop=0.15, soft=1.0),
        moves=[((1.7, 13.2, -4.0), (1.9, 2.4, 1.9), (0.55, 0.35, 0.10)), ((0, 14.4, -3.8), (2.0, 2.2, 1.7), (0, 0.25, 0.30)),
               ((5.6, 8.6, -5.2), (3.2, 3.6, 3.0), (0.75, 0.85, 0)), ((6.6, 8.0, -2.0), (2.4, 3.2, 1.6), (0.05, -0.30, -0.2)),
               ((4.0, 11.6, 3.2), (4.2, 2.6, 1.7), (0, -0.45, 0.10))],
        left=dict(mouth=dict(w=3.35, c=-6.55), cheek=dict(cheek=0.55, puff=0.35), brow=(0.55, 0.50, 0.05)),
        brow_size=1.10, lid=dict(up=1.5, upk=-2.0, lo=4.0, tilt=0.5)),
    'face_6': dict(   # Serene: heart-shaped, wide cheekbones over a small pointed chin, thin arched brows, full lips.
        build=dict(cheek=0.07, jaw=-0.21, chin=-0.34, drop=-0.10),
        moves=[((0, 13.0, -0.6), (1.5, 2.4, 2.4), (0, -0.35, 0)), ((1.6, 12.8, -4.0), (1.6, 2.0, 1.4), (-0.30, -0.1, 0.1)),
               ((6.8, 7.6, -1.8), (2.4, 3.4, 1.8), (0.45, 0.35, 0.45)), ((5.4, 8.0, -6.4), (2.8, 3.4, 2.6), (-0.40, -0.25, 0)),
               ((0, 12.4, -7.3), (2.6, 2.2, 1.6), (0, 0.45, 0)), ((0, 10.8, -10.8), (1.7, 2.4, 1.6), (0, 0.35, 0.1))],
        left=dict(mouth=dict(w=2.80, c=-7.00, out=0.22), brow=(0.15, 0.75, 0.55)),
        brow_size=0.62, lid=dict(up=0.5, upk=0.0, lo=1.0, tilt=5.0)),
    'face_7': dict(   # Stoic: very long face, flat straight brows, long nose, thin closed mouth.
        build=dict(cheek=-0.03, jaw=-0.08, chin=0.04, drop=1.45),
        moves=[((0, 13.2, -1.6), (1.6, 2.6, 2.6), (0, 0.45, 0)), ((0, 14.2, -4.6), (2.2, 2.4, 1.6), (0, 0.15, -0.65)),
               ((1.6, 12.8, -4.4), (1.8, 2.2, 1.6), (0.10, 0, -0.55)), ((5.0, 8.2, -5.6), (2.8, 3.4, 2.8), (-0.42, -0.38, 0)),
               ((4.4, 11.4, 3.2), (4.2, 2.6, 1.7), (0.1, 0.55, -0.25)), ((0, 11.0, -11.2), (2.8, 2.8, 2.0), (0, 0.25, 0))],
        left=dict(mouth=dict(w=2.70, c=-7.38, out=-0.08), cheek=dict(frown=0.20), brow=(-0.20, -0.55, -0.35)),
        brow_size=0.95, lid=dict(up=-5.5, upk=1.0, lo=1.0, tilt=-1.5)),
}


PUSH = 1.2   # caricature gain on every preset move


def _bell(q, c, r):
    v = (q - np.asarray(c)) / np.asarray(r)
    return np.exp(-np.sum(v * v, 1) * 1.25)


def _inner(x, m):
    """Inner lip edges for a mouth configuration at normalised |x|."""
    s = np.clip(x, 0, 1)
    u = m['c'] + (m['u'] - m['c']) * (1 - s ** m['pu'])
    lo = m['c'] + (m['l'] - m['c']) * (1 - s ** m['pl'])
    return u, lo


def shape(V, mouth=None, cheek=None, brow_delta=None):
    """Deform sculpt-pose points (world cm) to a facial configuration."""
    m = dict(MOUTH0, **(mouth or {}))
    k = dict(CHEEK0, **(cheek or {}))
    q = to_face(np.asarray(V, float))
    sx = np.sign(q[:, 0])
    x, f, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
    zc = MOUTH_Z + 0.10 * (1 - np.clip(x / 3.0, 0, 1) ** 2)
    gap = 0.36 * np.sqrt(np.clip(1 - (x / 3.0) ** 2, 0, 1))
    s = x / 3.0
    u1, l1 = _inner(s, m)
    upper = z > zc
    front = sstep(1.5, 6.5, f)
    # vertical influence of each lip
    side = sstep(6.0, 3.0, x)
    wu = np.where(upper, sstep(-3.9, -6.4, z), 1.0) * front * side
    wl = np.where(upper, 1.0, sstep(-10.6, -8.6, z)) * front * side
    dzu = u1 - (zc + gap)
    dzl = l1 - (zc - gap)
    # beyond the corner both collapse to the corner motion
    corner = m['c'] - MOUTH_Z
    b = sstep(0.92, 1.12, s)
    dzu, dzl = mix(dzu, corner, b), mix(dzl, corner, b)
    dz = np.where(upper, dzu * wu, dzl * wl)
    # widening
    near = front * np.exp(-((z - MOUTH_Z) / 2.1) ** 2) * sstep(7.2, 3.2, x)
    ds = (m['w'] / 3.05 - 1) * np.minimum(x, 3.05) * near
    x1 = x + ds
    f1 = f - 0.115 * (x1 ** 2 - x ** 2) * near + m['out'] * near * sstep(4.0, 1.0, x)
    # jaw rotation about the ear
    # Under the mouth the lip keeps its own height and only the chin follows the jaw.
    jw = mix(sstep(-7.3, -9.0, z), sstep(-8.6, -10.6, z), side) * sstep(-15.0, -12.6, z + 0.35 * np.clip(f - 6, 0, 6)) * sstep(-1.0, 5.0, f)
    jw = np.where(upper, 0, jw)
    z1 = z + dz
    z1 = z1 - m['jaw'] * jw * (f / 11.5)
    f1 = f1 - m['jaw'] * jw * 0.22 * sstep(-6.5, -12.0, z)
    # cheeks rise, nasolabial fold deepens, nose wrinkles, brow ridge follows the eyebrow
    ck = _bell(np.stack([x, f, z], 1), (4.9, 10.0, -3.6), (2.6, 3.4, 2.0))
    z1 = z1 + k['cheek'] * ck
    f1 = f1 + (k['cheek'] * 0.55 + k['puff']) * ck
    x1 = x1 + 0.25 * k['cheek'] * ck
    crease = np.exp(-(((x - 3.4 - 0.28 * (-z - 5.0)) / 0.7) ** 2)) * sstep(-3.6, -5.0, z) * sstep(-8.6, -7.0, z) * front
    f1 = f1 - 0.35 * max(k['cheek'], k['nose']) * crease
    if k['dimple']:        # the short upright crease a smirk presses beside its corner
        u, h = x1 - m['w'] - 0.50 + 0.10 * (z1 - m['c']) ** 2, z1 - m['c'] - 0.10
        f1 = f1 - k['dimple'] * np.exp(-((u / 0.26) ** 2) - (h / 0.85) ** 2) * front + 0.45 * k['dimple'] * np.exp(-(((u - 0.75) / 0.5) ** 2) - (h / 1.1) ** 2) * front
    ns = _bell(np.stack([x, f, z], 1), (1.5, 12.9, -3.7), (1.2, 2.2, 1.6))
    z1 = z1 + k['nose'] * ns
    x1 = x1 + 0.4 * k['nose'] * ns
    if k['flare']:
        wing = _bell(np.stack([x, f, z], 1), (2.0, 12.9, -4.2), (1.2, 1.6, 1.0))
        x1 = x1 + 0.16 * k['flare'] * wing
        z1 = z1 + 0.07 * k['flare'] * wing
    if brow_delta is not None:
        di, do = brow_delta
        w = np.exp(-(((z - 3.2) / 1.9) ** 2)) * sstep(4.0, 8.5, f)
        t = sstep(1.0, 6.5, x)
        z1 = z1 + mix(di, do, t) * 0.62 * w * mix(0.5, 1.0, sstep(0.6, 2.6, z))
    if k['frown']:
        gl = np.exp(-(((x - 0.95) / 0.55) ** 2)) * np.exp(-(((z - 2.6) / 1.3) ** 2)) * sstep(8, 11, f)
        f1 = f1 + 0.28 * k['frown'] * gl
        f1 = f1 - 0.35 * k['frown'] * np.exp(-((x / 0.35) ** 2)) * np.exp(-(((z - 2.8) / 1.2) ** 2)) * sstep(8, 11, f)
        x1 = x1 - 0.25 * k['frown'] * np.exp(-(((x - 1.6) / 1.2) ** 2)) * np.exp(-(((z - 2.8) / 1.3) ** 2)) * sstep(8, 11, f) * sstep(0, 0.6, x)
    out = np.stack([np.where(q[:, 0] == 0, 0, sx * np.maximum(x1, 0)), f1, z1], 1)
    return to_world(out)


def _sides(name):
    F = FACES[name]
    return F['left'], F.get('right', F['left'])


def temper(V, name):
    """Sculpt-pose points moved to the resting expression of a preset. The two halves of a face may differ."""
    a, b = (shape(V, s.get('mouth'), s.get('cheek'), _ridge(s)) for s in _sides(name))
    w = sstep(-0.7, 0.7, to_face(np.asarray(V, float))[:, 0])[:, None]
    return a * w + b * (1 - w)


def drop(name, z):
    """How far a preset lowers whatever sits at height z of the face."""
    b = FACES[name]['build']
    return b.get('drop', 0.0) * sstep(-2.0, -10.5, z) * sstep(-17.0, -12.5, z) - b.get('lift', 0.0) * sstep(-1.5, -5.0, z) * sstep(-10.6, -8.2, z)


def preset(V, name, eye_guard=True):
    """Apply the skull and features of a head preset."""
    F = FACES[name]
    q = to_face(np.asarray(V, float))
    sx = np.where(q[:, 0] >= 0, 1.0, -1.0)
    a = np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], 1)
    d = np.zeros_like(a)
    for c, r, mv in F['moves']:
        w = _bell(a, c, r)
        d += w[:, None] * np.asarray(mv, float) * PUSH
    k = F['build']
    # The neck, the ears and everything under the hair keep their place.
    front = sstep(-3.5, 2.5, a[:, 1])
    gain = np.interp(a[:, 2], [-16.0, -13.0, -10.8, -7.6, -5.0, -2.2, 1.0], [0, k['chin'] * 0.6, k['chin'], k['jaw'], mix(k['jaw'], k['cheek'], 0.6), k['cheek'], 0])
    d[:, 0] += a[:, 0] * gain * front * sstep(9.4, 8.2, a[:, 0] * (a[:, 1] < 2.5))
    d[:, 2] -= drop(name, a[:, 2]) * front
    # A soft line under the jaw instead of a cut one.
    under = np.exp(-((a[:, 2] + 12.6) / 1.9) ** 2) * sstep(0.0, 5.0, a[:, 1])
    d[:, 1] += k.get('soft', 0.0) * under * 0.7
    d[:, 2] -= k.get('soft', 0.0) * under * 0.6
    if eye_guard:
        e = np.linalg.norm(a - EYE_L, axis=1)
        d *= sstep(2.5, 4.6, e)[:, None]
    d[:, 0] *= np.clip(a[:, 0] / 1.0, 0, 1)
    d[:, 0] *= sx
    return to_world(q + d)


def _half(name, side):
    """An expression as one half of the face wears it."""
    e = EXPR[name]
    return e if side > 0 else dict(e, **e.get('right', {}))


def emote(V, name, mouth=True, ridge=True):
    """Sculpt-pose points moved to an expression. Without `mouth` or `ridge` the lips or the brow ridge stay at rest."""
    V = np.asarray(V, float)

    def one(side):
        e = _half(name, side)
        return shape(V, e.get('mouth') if mouth else None, e.get('cheek'), brow_params(name, side)[1] if ridge else None)
    if 'right' not in EXPR[name]:
        return one(1)
    w = sstep(-0.9, 0.9, to_face(V)[:, 0])[:, None]
    return one(1) * w + one(-1) * (1 - w)


def brow_params(name, side=1):
    """Brow control points and (inner, outer) height deltas of an expression."""
    pts = _half(name, side).get('brow')
    if pts is None:
        return BROW_NEUTRAL, None
    b = np.array(BROW_NEUTRAL['pts'])
    p = np.array(pts)
    d = (float(p[0, 1] - b[0, 1]), float(p[3, 1] - b[3, 1]))
    return dict(pts=pts), d


def lid_params(name):
    if name in EXPR:
        return dict(LID_NEUTRAL, **EXPR[name].get('lid', {}))
    d = FACES[name]['lid']
    return {k: v + d.get(k, 0.0) for k, v in LID_NEUTRAL.items()}


def _brow_line(s):
    """Control points of the brow of half a face: either given, or BROW_NEUTRAL raised at the inner end, the arch and the outer end."""
    b, w = BROW_NEUTRAL['pts'], s['brow']
    if len(w) == len(b):
        return list(w)
    return [(p[0], p[1] + z) for p, z in zip(b, np.interp([p[0] for p in b], [1.5, 4.4, 7.5], w))]


def _ridge(s):
    """How far the skin of the brow ridge moves at its inner and at its outer end."""
    p, b = _brow_line(s), BROW_NEUTRAL['pts']
    return p[0][1] - b[0][1], p[3][1] - b[3][1]


def face_brow(name, side=1):
    """Brow of one half of a preset."""
    return dict(pts=_brow_line(_sides(name)[0 if side > 0 else 1]), size=FACES[name]['brow_size'])


# ───────────────────────────── mouth interior ─────────────────────────────
def mouth_interior():
    """Teeth arches, gums and tongue. Returns V, F, zone (0 teeth, 0.5 gum, 1 tongue), lower mask."""
    V, F, Z, L = [], [], [], []

    def arch(x):
        return 11.75 - 0.20 * x * x

    def add(v, f, zone, lower):
        o = len(V)
        V.extend(v)
        F.extend([tuple(i + o for i in t) for t in f])
        Z.extend([zone] * len(v))
        L.extend([lower] * len(v))

    for lower in (0, 1):
        xs = np.array([-2.9, -2.15, -1.45, -0.74, 0, 0.74, 1.45, 2.15, 2.9]) * (1.0 if not lower else 0.92)
        zb, zt = (-7.35, -5.9) if not lower else (-7.45, -8.75)
        for i in range(8):
            x0, x1 = xs[i] + 0.035, xs[i + 1] - 0.035
            c = (x0 + x1) / 2
            tip = zb + (0.10 if abs(c) > 1.6 else 0.0) * (1 if not lower else -1)
            rows = []
            for z, inset, w in ((zt, 0.10, 0.86), ((zt + tip) / 2, 0.0, 1.0), (tip + (0.12 if not lower else -0.12), 0.02, 0.96), (tip, 0.22, 0.86)):
                for sgn in (-1, 1):
                    xx = c + (x1 - x0) / 2 * w * sgn
                    rows.append((xx, arch(xx) - inset - (0.18 if lower else 0), z))
            f = []
            for r in range(3):
                a = r * 2
                f += [(a, a + 1, a + 3), (a, a + 3, a + 2)]
            back = [(x0, arch(x0) - 0.75, tip), (x1, arch(x1) - 0.75, tip)]
            rows += back
            f += [(6, 7, 9), (6, 9, 8)]
            add(rows, f, 0.0, lower)
        # gum strip behind and above the teeth
        g, f = [], []
        gx = np.linspace(-3.05, 3.05, 9) * (1.0 if not lower else 0.93)
        for x in gx:
            for z, off in ((zt + (0.55 if not lower else -0.55), 0.35), (zt - (0.15 if not lower else -0.15), 0.02), (tip, 0.60)):
                g.append((x, arch(x) - off - (0.18 if lower else 0) + (0.0 if off != 0.02 else 0.03), z))
        for i in range(8):
            for r in range(2):
                a = i * 3 + r
                f += [(a, a + 3, a + 4), (a, a + 4, a + 1)]
        add(g, f, 0.5, lower)
    # tongue
    g, f = [], []
    n, m = 6, 5
    for i in range(n):
        t = i / (n - 1)
        for j in range(m):
            a = (j / (m - 1) - 0.5) * 2
            w = 1.75 * np.sqrt(max(0.05, 1 - (t * 0.93) ** 4))
            g.append((a * w, 5.6 + 5.0 * t - 0.5 * a * a * t, -8.55 + 0.55 * np.sin(t * 2.6) - 0.35 * a * a - 0.18 * (abs(a) < 0.1)))
    for i in range(n - 1):
        for j in range(m - 1):
            a = i * m + j
            f += [(a, a + 1, a + m + 1), (a, a + m + 1, a + m)]
    add(g, f, 1.0, 1)
    return to_world(np.array(V)), np.array(F), np.array(Z), np.array(L, float)


def spread_teeth(q, w):
    """A wide mouth shows a wider row of teeth: without this a grin ends in two black corners."""
    out = q.copy()
    out[:, 0] *= 1 + 0.6 * max(w / MOUTH0['w'] - 1, 0.0)
    out[:, 1] -= 0.06 * (out[:, 0] ** 2 - q[:, 0] ** 2)
    return out


def mouth_rest(V, name):
    """Teeth and tongue of a head preset."""
    a, b = (s.get('mouth', {}).get('w', MOUTH0['w']) for s in _sides(name))
    return to_world(spread_teeth(to_face(V), (a + b) / 2)) - np.array([0, 0, HS * drop(name, np.array([MOUTH_Z]))[0]])


def mouth_shape(V, lower, mouth):
    """Lower teeth and tongue follow the jaw."""
    m = dict(MOUTH0, **(mouth or {}))
    q = to_face(V)
    drop = m['jaw'] * 0.80
    # Keep the lower arch tucked just under the lower lip.
    drop = max(drop, 0.0)
    out = spread_teeth(q, m['w'])
    out[:, 2] -= lower * drop * (q[:, 1] / 11.5)
    out[:, 1] -= lower * drop * 0.12
    back = m['hide'] * sstep(5.5, 9.0, q[:, 1])      # the root of the tongue stays where it is
    out[:, 1] += m['out'] * 0.2 - 1.3 * back
    out[:, 2] += back * np.where(lower > 0, -0.70, 0.90)
    return to_world(out)


__all__ = ['EXPR', 'FACES', 'shape', 'temper', 'emote', 'preset', 'drop', 'brow_params', 'lid_params', 'face_brow', 'mouth_interior', 'mouth_rest', 'mouth_shape']
