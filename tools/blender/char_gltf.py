"""Minimal GLB writer with KHR_mesh_quantization for the footballer (agent 02).

The armature (nodes, skin, inverse bind matrices) comes from Blender's own glTF exporter so
that the clips exported by the animation pipeline bind by name with identical rest transforms.
"""
from __future__ import annotations

import json
import os
import struct
import tempfile

import bpy
import numpy as np

import rig_spec


"""Bones that only the runtime moves (src/characters/actor.ts): head and tail in metres, Blender axes, and parent.
The armpit carries the cloth between flank and sleeve: it turns half as far as the arm."""
HELPERS = {'armpit' + s: ((0.215 * k, 0.0, 1.262), (0.245 * k, 0.0, 1.227), 'clavicle' + s) for s, k in (('_L', 1), ('_R', -1))}


def add_helpers(arm):
    """Append the helper bones to the shared armature."""
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (head, tail, parent) in HELPERS.items():
        eb = arm.data.edit_bones.new(name)
        eb.head, eb.tail, eb.parent = head, tail, arm.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')


def export_skeleton():
    """Export the bare rig with Blender and return its glTF JSON + binary."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arm = rig_spec.build_armature(bpy)
    add_helpers(arm)
    me = bpy.data.meshes.new('probe')
    me.from_pydata([(0, 0, 0), (0.1, 0, 0), (0, 0.1, 0)], [], [(0, 1, 2)])
    o = bpy.data.objects.new('probe', me)
    bpy.context.scene.collection.objects.link(o)
    o.parent = arm
    mod = o.modifiers.new('a', 'ARMATURE')
    mod.object = arm
    for b in rig_spec.DEFORM_BONES + [*HELPERS, 'root']:
        o.vertex_groups.new(name=b).add([0, 1, 2], 0.03, 'REPLACE')
    path = os.path.join(tempfile.mkdtemp(), 'rig.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_animations=False, export_yup=True,
                              export_def_bones=False, export_all_influences=True)
    raw = open(path, 'rb').read()
    n = struct.unpack('<I', raw[12:16])[0]
    js = json.loads(raw[20:20 + n])
    return js, raw[20 + n + 8:]


def whole(N, F):
    """Unit normals. A vertex whose faces cancel out has none: it takes the one of its neighbours, or a shader divides by zero."""
    size = np.linalg.norm(N, axis=1)
    N = N / np.maximum(size, 1e-9)[:, None]
    lost = size < 0.5
    for _ in range(8):
        if not lost.any():
            break
        around = np.zeros_like(N)
        for i in range(3):
            np.add.at(around, F[:, i], (np.where(lost[F], 0.0, 1.0)[:, :, None] * N[F]).sum(1))
        reach = np.linalg.norm(around, axis=1)
        found = lost & (reach > 1e-3)
        N[found] = around[found] / reach[found][:, None]
        lost &= ~found
    N[lost] = (0.0, 0.0, 1.0)
    return N


class GLB:
    def __init__(self):
        self.js, blob = export_skeleton()
        js = self.js
        skin = js['skins'][0]
        self.joints = [js['nodes'][j]['name'] for j in skin['joints']]
        acc = js['accessors'][skin['inverseBindMatrices']]
        bv = js['bufferViews'][acc['bufferView']]
        off = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
        ibm = blob[off:off + acc['count'] * 64]
        self.bin = bytearray()
        js['accessors'], js['bufferViews'], js['meshes'], js['materials'] = [], [], [], []
        skin['inverseBindMatrices'] = self._acc(np.frombuffer(ibm, '<f4').reshape(-1, 16), 5126, 'MAT4', None)
        probe = next(i for i, x in enumerate(js['nodes']) if x['name'] == 'probe')
        self.rig = next(i for i, x in enumerate(js['nodes']) if x['name'] == rig_spec.ARMATURE_NAME)
        assert probe != self.rig
        self.probe = probe
        self.first = True
        js['asset']['generator'] = '11 METERS build_character.py'
        js['extensionsUsed'] = ['KHR_mesh_quantization']
        js['extensionsRequired'] = ['KHR_mesh_quantization']
        js['materials'].append({'name': 'body'})
        for k in ('textures', 'images', 'samplers'):
            js.pop(k, None)

    def _view(self, data, stride=None, target=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        v = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(data)}
        if stride:
            v['byteStride'] = stride
        if target:
            v['target'] = target
        self.bin += data
        self.js['bufferViews'].append(v)
        return len(self.js['bufferViews']) - 1

    def _acc(self, A, ctype, typ, target=34962, norm=False, minmax=False):
        A = np.ascontiguousarray(A)
        size = A.dtype.itemsize * (A.shape[1] if A.ndim > 1 else 1)
        stride = None
        data = A.tobytes()
        if target == 34962 and size % 4:
            pad = 4 - size % 4
            data = np.concatenate([A.view(np.uint8).reshape(len(A), size), np.zeros((len(A), pad), np.uint8)], 1).tobytes()
            stride = size + pad
        elif target == 34962:
            stride = size
        a = {'bufferView': self._view(data, stride, target), 'componentType': ctype, 'count': len(A), 'type': typ}
        if norm:
            a['normalized'] = True
        if minmax:
            a['min'] = A.min(0).tolist()
            a['max'] = A.max(0).tolist()
        self.js['accessors'].append(a)
        return len(self.js['accessors']) - 1

    def _delta(self, A, ctype, minmax=False):
        """Accessor of a morph target: only the rows that move are stored when that is smaller."""
        rows = np.flatnonzero(A.any(1))
        size = A.dtype.itemsize * 3
        if len(rows) * (size + 2) >= len(A) * (size + -size % 4):
            return self._acc(A, ctype, 'VEC3', norm=True, minmax=minmax)
        a = {'componentType': ctype, 'normalized': True, 'count': len(A), 'type': 'VEC3'}
        if minmax:
            a['min'], a['max'] = A.min(0).tolist(), A.max(0).tolist()
        if len(rows):
            a['sparse'] = {'count': len(rows), 'indices': {'bufferView': self._view(rows.astype('<u2').tobytes()), 'componentType': 5123},
                           'values': {'bufferView': self._view(A[rows].tobytes())}}
        self.js['accessors'].append(a)
        return len(self.js['accessors']) - 1

    @staticmethod
    def _to_gltf(A):
        return np.stack([A[:, 0], A[:, 2], A[:, 1]], 1)

    def add(self, part):
        """Append a Part as a skinned node."""
        js = self.js
        n = len(part.V)
        P = (self._to_gltf(part.V) / 100).astype('<f4')
        N = np.round(np.clip(self._to_gltf(whole(part.N, part.F)), -1, 1) * 127).astype(np.int8)
        attr = {'POSITION': self._acc(P, 5126, 'VEC3', minmax=True), 'NORMAL': self._acc(N, 5120, 'VEC3', norm=True)}
        if np.ptp(part.UV) > 0:
            attr['TEXCOORD_0'] = self._acc(np.round(np.clip(part.UV, 0, 1) * 65535).astype('<u2'), 5123, 'VEC2', norm=True)
        if part.T is not None:
            attr['_STRAND'] = self._acc(np.round(np.clip(self._to_gltf(part.T), -1, 1) * 127).astype(np.int8), 5120, 'VEC3', norm=True)
        attr['_MASK'] = self._acc(np.round(np.clip(part.C, 0, 1) * 255).astype(np.uint8), 5121, 'VEC4', norm=True)
        J = np.zeros((n, 4), np.uint8)
        W = np.zeros((n, 4))
        names = list(part.W)
        M = np.stack([part.W[b] for b in names], 1)
        o = np.argsort(-M, 1)[:, :4]
        for k in range(o.shape[1]):
            w = M[np.arange(n), o[:, k]]
            J[:, k] = np.where(w > 0, np.array([self.joints.index(b) for b in names])[o[:, k]], 0)
            W[:, k] = w
        Wq = np.floor(W / W.sum(1, keepdims=True) * 255).astype(int)
        Wq[:, 0] += 255 - Wq.sum(1)
        attr['JOINTS_0'] = self._acc(J, 5121, 'VEC4')
        attr['WEIGHTS_0'] = self._acc(Wq.astype(np.uint8), 5121, 'VEC4', norm=True)
        F = part.F.reshape(-1).astype('<u2' if n < 65536 else '<u4')
        prim = {'attributes': attr, 'indices': self._acc(F, 5123 if n < 65536 else 5125, 'SCALAR', 34963), 'material': 0}
        mesh = {'name': part.name, 'primitives': [prim]}
        if part.morphs:
            tg, names = [], []
            for k, V1 in part.morphs.items():
                dP = np.round(self._to_gltf(V1 - part.V) / 100 * 32767)   # 0.03 mm steps
                dN = np.round(np.clip(self._to_gltf(part.morph_normals[k] - part.N), -1, 1) * 127)
                dP[np.abs(dP).max(1) < 2] = 0
                dN[(np.abs(dN).max(1) < 3) & ~dP.any(1)] = 0
                if not dP.any() and not dN.any():
                    continue
                tg.append({'POSITION': self._delta(dP.astype('<i2'), 5122, True), 'NORMAL': self._delta(dN.astype(np.int8), 5120)})
                names.append(k)
            prim['targets'] = tg
            mesh['extras'] = {'targetNames': names}
            mesh['weights'] = [0.0] * len(names)
        js['meshes'].append(mesh)
        node = {'name': part.name, 'mesh': len(js['meshes']) - 1, 'skin': 0}
        if self.first:
            js['nodes'][self.probe] = node
            self.first = False
        else:
            js['nodes'].append(node)
            js['nodes'][self.rig].setdefault('children', []).append(len(js['nodes']) - 1)

    def save(self, path):
        js = self.js
        js['buffers'] = [{'byteLength': len(self.bin)}]
        a = json.dumps(js, separators=(',', ':')).encode()
        a += b' ' * (-len(a) % 4)
        b = bytes(self.bin) + b'\0' * (-len(self.bin) % 4)
        with open(path, 'wb') as fh:
            fh.write(struct.pack('<4sII', b'glTF', 2, 28 + len(a) + len(b)))
            fh.write(struct.pack('<I4s', len(a), b'JSON') + a)
            fh.write(struct.pack('<I4s', len(b), b'BIN\0') + b)

