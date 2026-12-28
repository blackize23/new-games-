"""Contact sheets from exported GLBs. python preview.py out.png [-r 420] [-c 3] [-v az:el[:zoom][:tx,ty,tz]] names...
Backfaces are painted magenta. Vertex colour (AO) multiplies albedo."""
import warnings; warnings.simplefilter('ignore')
import sys, os, math, bpy, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib
from mathutils import Vector as V
from PIL import Image, ImageDraw, ImageFont
a = sys.argv[1:]; out = a.pop(0); res = 380; cols = 3; views = []; names = []; spp = 10
while a:
    k = a.pop(0)
    if k == '-r': res = int(a.pop(0))
    elif k == '-c': cols = int(a.pop(0))
    elif k == '-s': spp = int(a.pop(0))
    elif k == '-v': views.append(a.pop(0))
    else: names.append(k)
if not views: views = ['30:18']
tmp = '/tmp/claude-0/s/983925513913/scratchpad/props/'; os.makedirs(tmp, exist_ok=True)

def testimg(n, bg, fg, txt):
    p = tmp + n + '.png'; im = Image.new('RGB', (256, 256), bg); d = ImageDraw.Draw(im)
    d.rectangle((4, 4, 251, 251), outline=fg, width=4); d.text((60, 90), txt, fill=fg, font=ImageFont.load_default(60)); d.text((20, 10), 'TOP', fill=fg, font=ImageFont.load_default(30)); im.save(p); return p
IMG = {'m_foto': testimg('f', (120, 108, 92), (40, 34, 30), 'FOTO'), 'm_etiqueta': testimg('e', (150, 128, 85), (60, 25, 20), 'ETIQ'), 'm_pantalla': testimg('p', (26, 32, 32), (70, 84, 80), 'TV')}

def pmat(m):
    n0 = m.name.split('.')[0]; d = lib.MATS[n0]; nt = m.node_tree; N = nt.nodes; N.clear(); L = nt.links.new
    o = N.new('ShaderNodeOutputMaterial'); b = N.new('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value = d[1]; b.inputs['Metallic'].default_value = d[2]
    at = N.new('ShaderNodeVertexColor'); at.layer_name = m.get('ca', 'Color')
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
    geo = N.new('ShaderNodeNewGeometry'); no = N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = m.get('ns', 12); no.inputs['Detail'].default_value = 6
    L(geo.outputs['Position'], no.inputs['Vector']); rp = N.new('ShaderNodeMapRange'); rp.inputs[1].default_value = .3; rp.inputs[2].default_value = .7; rp.inputs[3].default_value = .72; rp.inputs[4].default_value = 1.15
    L(no.outputs[0], rp.inputs[0]); mu = N.new('ShaderNodeMix'); mu.data_type = 'RGBA'; mu.blend_type = 'MULTIPLY'; mu.inputs[0].default_value = 1
    if n0 in IMG:
        t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(IMG[n0], check_existing=True); L(t.outputs[0], mu.inputs[6])
    else: mu.inputs[6].default_value = (*d[0], 1)
    L(rp.outputs[0], mu.inputs[7]); L(mu.outputs[2], mx.inputs[6]); L(at.outputs[0], mx.inputs[7]); L(mx.outputs[2], b.inputs['Base Color'])
    if len(d) > 4: b.inputs['Emission Color'].default_value = (*d[0], 1); b.inputs['Emission Strength'].default_value = d[4]
    if n0 in lib.GLASS:
        tr = N.new('ShaderNodeBsdfTransparent'); tr.inputs[0].default_value = (.85, .9, .88, 1); ms = N.new('ShaderNodeMixShader'); fr = N.new('ShaderNodeFresnel'); ad = N.new('ShaderNodeMath'); ad.inputs[1].default_value = .06 if n0 == 'm_cristal' else .2
        mr = N.new('ShaderNodeMapRange'); mr.inputs[3].default_value = 1.45; mr.inputs[4].default_value = 1 / 1.45; L(geo.outputs['Backfacing'], mr.inputs[0]); L(mr.outputs[0], fr.inputs[0]); L(fr.outputs[0], ad.inputs[0]); L(ad.outputs[0], ms.inputs[0]); L(tr.outputs[0], ms.inputs[1]); L(b.outputs[0], ms.inputs[2]); L(ms.outputs[0], o.inputs[0]); return
    em = N.new('ShaderNodeEmission'); em.inputs[0].default_value = (1, 0, 1, 1); ms = N.new('ShaderNodeMixShader')
    lp = N.new('ShaderNodeLightPath'); mm = N.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'; L(geo.outputs['Backfacing'], mm.inputs[0]); L(lp.outputs['Is Camera Ray'], mm.inputs[1]); L(mm.outputs[0], ms.inputs[0]); L(b.outputs[0], ms.inputs[1]); L(em.outputs[0], ms.inputs[2]); L(ms.outputs[0], o.inputs[0])

tiles = []
for name in names:
    if not os.path.exists(os.path.join(lib.OUT, name + '.glb')): print('MISSING', name); continue
    lib.reset(); sc = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=os.path.join(lib.OUT, name + '.glb')); bpy.context.view_layer.update()
    ob = [o for o in sc.objects if o.type == 'MESH']; P = [o.matrix_world @ V(c) for o in ob for c in o.bound_box]
    lo = V([min(p[i] for p in P) for i in range(3)]); hi = V([max(p[i] for p in P) for i in range(3)]); c = (lo + hi) / 2; R = (hi - lo).length / 2
    for o in ob:
        for m in o.data.materials:
            if o.data.color_attributes: m['ca'] = o.data.color_attributes[0].name
            m['ns'] = 4 / R
    for m in bpy.data.materials: 
        if m.name.split('.')[0] in lib.MATS: pmat(m)
    gm = bpy.data.materials.new('g'); gm.use_nodes = True; bs = gm.node_tree.nodes['Principled BSDF'] if 'Principled BSDF' in gm.node_tree.nodes else gm.node_tree.nodes[0]; bs.inputs['Base Color'].default_value = (.16, .16, .165, 1); bs.inputs['Roughness'].default_value = .9
    me = bpy.data.meshes.new('gr'); e = R * 30; z = lo.z - .0005 * R; me.from_pydata([(-e, -e, z), (e, -e, z), (e, e, z), (-e, e, z)], [], [(0, 1, 2, 3)]); me.materials.append(gm); sc.collection.objects.link(bpy.data.objects.new('gr', me))
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.52, .58, .66, 1); bg.inputs[1].default_value = .55
    def area(d, size, en, col):
        l = bpy.data.lights.new('l', 'AREA'); l.size = size * R; l.energy = en * R * R; l.color = col; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = c + V(d) * R; o.rotation_euler = (-V(d)).to_track_quat('-Z', 'Y').to_euler()
    area((-2.6, -2.2, 3), 1.6, 170, (1, .95, .87)); area((3, 1.8, 1.8), 1.2, 90, (.75, .85, 1))
    cam = bpy.data.cameras.new('c'); cam.lens = 60; cam.clip_start = .001 * R; cam.clip_end = 500 * R; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.samples = spp; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 5; cy.transparent_max_bounces = 12; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
    sc.render.resolution_x = sc.render.resolution_y = res; sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = .5
    for vi in views:
        q = vi.split(':'); az, el = math.radians(float(q[0])), math.radians(float(q[1])); zm = float(q[2]) if len(q) > 2 and q[2] else 1
        tgt = c.copy()
        if len(q) > 3: f = [float(x) for x in q[3].split(',')]; tgt = V([lo[i] + (hi[i] - lo[i]) * f[i] for i in range(3)])
        d = V((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))); co.location = tgt + d * R * 3.25 / zm; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = tmp + '_t%d.png' % os.getpid(); bpy.ops.render.render(write_still=True)
        im = Image.open(tmp + '_t%d.png' % os.getpid()).convert('RGB'); ImageDraw.Draw(im).text((6, 4), f'{name}  {hi.x-lo.x:.2f} x {hi.y-lo.y:.2f} x h{hi.z-lo.z:.2f}', fill=(255, 230, 120), font=ImageFont.load_default(13)); tiles.append(im)
rows = -(-len(tiles) // cols); S = Image.new('RGB', (cols * res, rows * res))
for i, t in enumerate(tiles): S.paste(t, (i % cols * res, i // cols * res))
S.save(out, quality=90); print('sheet', out)
