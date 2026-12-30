"""Clay / colour previews of sculpts with Cycles (agent 02 inspection tool)."""
from __future__ import annotations

import math

import bpy
import numpy as np


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = 12
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 3
    s.render.film_transparent = False
    w = bpy.data.worlds.new('w')
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.045, 0.06, 0.09, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 3.0
    s.view_settings.view_transform = 'Standard'
    for name, loc, e, size, col in (
        ('key', (-1.6, -2.4, 3.4), 170, 0.7, (1, 0.96, 0.9)),
        ('rim', (1.7, 2.2, 2.8), 260, 0.8, (0.7, 0.85, 1)),
        ('fill', (2.4, -2.0, 1.2), 26, 2.0, (0.75, 0.85, 1)),
    ):
        l = bpy.data.lights.new(name, 'AREA')
        l.energy, l.size, l.color = e, size, col
        o = bpy.data.objects.new(name, l)
        o.location = loc
        aim(o, (0, 0, 1.2))
        s.collection.objects.link(o)
    return s


def aim(o, target):
    from mathutils import Vector
    d = Vector(target) - Vector(o.location)
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def material(name, colour, rough=0.6, attr=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*colour, 1)
    b.inputs['Roughness'].default_value = rough
    if attr:
        a = m.node_tree.nodes.new('ShaderNodeAttribute')
        a.attribute_name = attr
        m.node_tree.links.new(a.outputs['Color'], b.inputs['Base Color'])
    return m


def add(name, V, F, mat, normals=None, colours=None, smooth=True):
    """Add a body-space (cm) mesh to the scene."""
    me = bpy.data.meshes.new(name)
    W = np.stack([V[:, 0], -V[:, 1], V[:, 2]], 1) / 100
    F = np.asarray(F)[:, ::-1]
    me.from_pydata(W.tolist(), [], F.tolist())
    if smooth:
        me.shade_smooth()
    if normals is not None:
        N = np.stack([normals[:, 0], -normals[:, 1], normals[:, 2]], 1)
        me.normals_split_custom_set_from_vertices(N.tolist())
    if colours is not None:
        a = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
        c = np.ones((len(V), 4), np.float32)
        c[:, :3] = colours
        a.data.foreach_set('color', c.ravel())
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def shoot(views, path, res=520, lens=70):
    """views: list of (target(m), distance, azimuth°, elevation°). Writes a horizontal contact sheet."""
    from PIL import Image
    s = bpy.context.scene
    cam = bpy.data.cameras.new('cam')
    cam.lens = lens
    co = bpy.data.objects.new('cam', cam)
    s.collection.objects.link(co)
    s.camera = co
    w, h = res if isinstance(res, tuple) else (res, res)
    s.render.resolution_x, s.render.resolution_y = w, h
    ims = []
    for i, (t, dist, az, el) in enumerate(views):
        a, e = math.radians(az), math.radians(el)
        co.location = (t[0] + dist * math.sin(a) * math.cos(e), t[1] - dist * math.cos(a) * math.cos(e), t[2] + dist * math.sin(e))
        aim(co, t)
        s.render.filepath = f'{path}.{i}.png'
        bpy.ops.render.render(write_still=True)
        ims.append(Image.open(s.render.filepath).convert('RGB'))
    sheet = Image.new('RGB', (w * len(ims), h))
    for i, im in enumerate(ims):
        sheet.paste(im, (i * w, 0))
    sheet.save(path, quality=90)
    import os
    for i in range(len(ims)):
        os.remove(f'{path}.{i}.png')
