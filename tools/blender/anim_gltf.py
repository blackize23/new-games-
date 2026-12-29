"""Minimal glTF 2.0 writer/reader for bone animation: slerp-aware key reduction + 16-bit rotations."""
from __future__ import annotations

import json
import struct
from pathlib import Path

import numpy as np

from anim_core import Array, mat_to_quat, quat_continuous, slerp

SKIP = ("eye_L", "eye_R")  # gaze belongs to the runtime look-at


def reduce_keys(t: Array, x: Array, tol: float, quat: bool) -> Array:
    """Indices of the keys needed so linear (or slerp) playback stays within `tol` (degrees or metres)."""
    n = len(t)

    def err(i: int, j: int) -> tuple[float, int]:
        if j - i < 2:
            return 0.0, i
        u = (t[i + 1:j] - t[i]) / (t[j] - t[i])
        a, b = np.repeat(x[i][None], len(u), 0), np.repeat(x[j][None], len(u), 0)
        mid = x[i + 1:j]
        if quat:
            y = slerp(a, b, u)
            e = 2 * np.degrees(np.arccos(np.clip(np.abs(np.sum(y * mid, -1)), 0, 1)))
        else:
            e = np.linalg.norm(a + (b - a) * u[:, None] - mid, axis=-1)
        k = int(np.argmax(e))
        return float(e[k]), i + 1 + k

    full, _ = err(0, n - 1)
    end = 2 * np.degrees(np.arccos(min(1, abs(float(np.dot(x[0], x[-1])))))) if quat else float(np.linalg.norm(x[0] - x[-1]))
    if full < tol and end < tol:
        return np.array([0])
    keep, stack = {0, n - 1}, [(0, n - 1)]
    while stack:
        i, j = stack.pop()
        e, k = err(i, j)
        if e > tol:
            keep.add(k)
            stack += [(i, k), (k, j)]
    return np.array(sorted(keep))


class Writer:
    """Collects baked clips and writes a GLB with only the skeleton nodes and animations."""

    def __init__(self, rig, rot_tol: float = 0.08, pos_tol: float = 0.0007):
        self.rig, self.rot_tol, self.pos_tol = rig, rot_tol, pos_tol
        self.bin = bytearray()
        self.views, self.accessors, self.animations = [], [], []
        self.keys = 0
        self._times: dict[bytes, int] = {}

    def _accessor(self, data: bytes, count: int, kind: str, comp: int, norm: bool = False, lo=None, hi=None) -> int:
        while len(self.bin) % 4:
            self.bin.append(0)
        self.views.append({"buffer": 0, "byteOffset": len(self.bin), "byteLength": len(data)})
        self.bin += data
        a = {"bufferView": len(self.views) - 1, "componentType": comp, "count": count, "type": kind}
        if norm:
            a["normalized"] = True
        if lo is not None:
            a["min"], a["max"] = lo, hi
        self.accessors.append(a)
        return len(self.accessors) - 1

    def _time(self, t: Array) -> int:
        raw = t.astype("<f4").tobytes()
        if raw not in self._times:
            f = np.frombuffer(raw, "<f4")
            self._times[raw] = self._accessor(raw, len(t), "SCALAR", 5126, lo=[float(f[0])], hi=[float(f[-1])])
        return self._times[raw]

    def add(self, name: str, t: Array, q: Array, root: Array, hips: Array) -> None:
        """Append one baked clip (times start at 0)."""
        samplers, channels = [], []

        def track(node: int, path: str, idx: Array, out: int) -> None:
            samplers.append({"input": self._time(t[idx]), "output": out, "interpolation": "LINEAR"})
            channels.append({"sampler": len(samplers) - 1, "target": {"node": node, "path": path}})
            self.keys += len(idx)

        for k, bone in enumerate(self.rig.names):
            if bone in SKIP:
                continue
            x = quat_continuous(q[:, k])
            tol = self.rot_tol * (0.6 if bone in ("root", "hips", "spine", "chest") or "Leg" in bone or "foot" in bone else 1.8 if "finger" in bone or "thumb" in bone else 1.0)
            idx = reduce_keys(t, x, tol, True)
            v = np.clip(np.round(x[idx] * 32767), -32767, 32767).astype("<i2")
            track(k, "rotation", idx, self._accessor(v.tobytes(), len(idx), "VEC4", 5122, True))
        for bone, x in (("root", root), ("hips", hips)):
            idx = reduce_keys(t, x, self.pos_tol, False)
            track(self.rig.i[bone], "translation", idx, self._accessor(x[idx].astype("<f4").tobytes(), len(idx), "VEC3", 5126))
        self.animations.append({"name": name, "samplers": samplers, "channels": channels})

    def save(self, path: Path) -> int:
        rig = self.rig
        nodes = []
        for k, bone in enumerate(rig.names):
            n = {"name": bone, "translation": [round(float(v), 7) for v in rig.local_pos[k]], "rotation": [round(float(v), 7) for v in mat_to_quat(rig.local_rot[k])]}
            kids = [i for i, p in enumerate(rig.parent) if p == k]
            if kids:
                n["children"] = kids
            nodes.append(n)
        nodes.append({"name": "Rig", "children": [0]})
        while len(self.bin) % 4:
            self.bin.append(0)
        doc = {"asset": {"version": "2.0", "generator": "11 METERS build_clips.py"}, "scene": 0, "scenes": [{"name": "Clips", "nodes": [len(nodes) - 1]}], "nodes": nodes,
               "animations": self.animations, "accessors": self.accessors, "bufferViews": self.views, "buffers": [{"byteLength": len(self.bin)}]}
        js = json.dumps(doc, separators=(",", ":")).encode()
        js += b" " * (-len(js) % 4)
        total = 12 + 8 + len(js) + 8 + len(self.bin)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(struct.pack("<III", 0x46546C67, 2, total) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(self.bin), 0x004E4942) + bytes(self.bin))
        return total


class Clips:
    """Reads a clips GLB back and samples it exactly like the runtime does (LINEAR / slerp)."""

    def __init__(self, path: Path, rig):
        from anim_preview import accessor, read_glb
        self.rig = rig
        doc, blob = read_glb(path)
        self.nodes = [n["name"] for n in doc["nodes"]]
        self.clips = {}
        for a in doc["animations"]:
            tr = {}
            for c in a["channels"]:
                s = a["samplers"][c["sampler"]]
                tr[(self.nodes[c["target"]["node"]], c["target"]["path"])] = (accessor(doc, blob, s["input"])[:, 0], accessor(doc, blob, s["output"]))
            self.clips[a["name"]] = tr

    def duration(self, name: str) -> float:
        return max(float(t[-1]) for t, _ in self.clips[name].values())

    def sample(self, name: str, times: Array):
        """World rotations and positions of all bones at `times`."""
        rig, tr, n = self.rig, self.clips[name], len(times)
        q = np.repeat(mat_to_quat(rig.local_rot)[None], n, 0)
        tra = {"root": np.zeros((n, 3)), "hips": np.repeat(rig.local_pos[rig.i["hips"]][None], n, 0)}
        for (bone, path), (t, v) in tr.items():
            i = np.clip(np.searchsorted(t, times, "right") - 1, 0, max(len(t) - 2, 0))
            j = np.minimum(i + 1, len(t) - 1)
            u = np.where(j > i, (np.clip(times, t[0], t[-1]) - t[i]) / np.maximum(t[j] - t[i], 1e-9), 0)
            if path == "rotation":
                q[:, rig.i[bone]] = slerp(v[i], v[j], u)
            else:
                tra[bone] = v[i] + (v[j] - v[i]) * u[:, None]
        return rig.fk(q, tra["root"], tra["hips"])
