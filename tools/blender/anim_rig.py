"""Clip builder and analytic full-body solver on the shared `Rig` skeleton.

A `Clip` is a set of keyed channels (pelvis, torso, FK limbs, IK goals, foot
contacts). `Rig.solve` turns them into world matrices for every bone, using
closed-form two-bone IK, planted-foot rolls about heel and ball, automatic
clavicles, toe bend and forearm twist.
"""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

import rig_spec
from anim_core import (Array, Key, bump, curve, dot, euler, euler_dive, frame, gauss, mat_slerp, mat_to_quat, mv, norm, orth,
                       quat_to_mat, ramp, rot_x, rot_y, rot_z, spring)

FPS = 60
SIDES = ("L", "R")
SGN = {"L": 1.0, "R": -1.0}
# Offsets from the ankle joint to ground contact points of a flat boot (left foot).
BALL_OFF = np.array([0.008, -0.088, 0.143])
HEEL_OFF = np.array([0.0, -0.088, -0.052])

# (frequency Hz, damping) of the overlap spring per channel; 0 = follow keys exactly.
SPRINGS = {
    "spine": (9.0, 0.85), "chest": (7.5, 0.75), "neck": (7.0, 0.75), "head": (6.0, 0.7),
    "a.dir": (6.0, 0.68), "a.bend": (6.0, 0.8), "a.flex": (5.5, 0.62), "a.hand": (4.5, 0.55), "a.fist": (6.0, 0.9),
}
DEFAULTS = {
    "root": None, "hipP": (0, 0.9, 0), "hipR": (0, 0, 0), "spine": (0, 0, 0), "chest": (0, 0, 0), "neck": (0, 0, 0),
    "head": (0, 0, 0), "look": (0, 1.6, 10), "lookW": 0.0,
    "a.dir": (0.35, -1, 0), "a.bend": (0, 0.2, 1), "a.flex": 20.0, "a.hand": (0, 0, 0), "a.fist": 0.25, "a.shrug": 0.0,
    "a.ik": 0.0, "a.tgt": (0.4, 0.9, 0.1), "a.fing": (0, -1, 0), "a.palm": (-1, 0, 0), "a.oriW": 0.0,
    "a.pole": (0, 0, 0), "a.headW": 0.0,
    "l.dir": (0.02, -1, 0), "l.knee": (0.05, 0, 1), "l.flex": 5.0, "l.foot": (0, 0, 0), "l.toe": 0.0,
    "l.ik": 1.0, "l.tgt": (0.11, 0.088, -0.018), "l.rot": (0, 0, 0),
}


@dataclass
class Contact:
    """One planted phase of a foot. (x, z) is where the ball of the foot stays."""
    t0: float
    t1: float
    x: float
    z: float
    yaw: float = 0.0
    land: float = 0.0
    off: float = 0.0
    land_time: float = 0.07
    off_time: float = 0.12
    roll: float = 0.0
    vx: float = 0.0
    base: float = 0.0

    def pitch(self, t: Array) -> Array:
        return self.base + self.land * (1 - ramp(t, self.t0, self.t0 + self.land_time)) + self.off * ramp(t, self.t1 - self.off_time, self.t1)


@dataclass
class Clip:
    """Channels keyed in clip space. Limb channels are named `aL.dir`, `lR.flex`, …"""
    name: str
    dur: float
    loop: bool = False
    markers: dict = field(default_factory=dict)
    keys: dict = field(default_factory=dict)
    adds: dict = field(default_factory=dict)
    springs: dict = field(default_factory=dict)
    contacts: dict = field(default_factory=lambda: {"L": [], "R": []})
    vias: dict = field(default_factory=lambda: {"L": {}, "R": {}})
    opts: dict = field(default_factory=dict)

    def key(self, channel: str, frames: dict) -> "Clip":
        """Merge keys {time: value} into a channel."""
        self.keys.setdefault(channel, {}).update(frames)
        return self

    def pose(self, t: float, **channels) -> "Clip":
        """Key many channels at one time; `aL_dir=…` means channel `aL.dir`."""
        for k, v in channels.items():
            name = k.replace("_", ".") if k[:2] in ("aL", "aR", "lL", "lR") else k
            self.keys.setdefault(name, {})[t] = v
        return self

    def both(self, channel: str, frames: dict, mirror_x: bool = True) -> "Clip":
        """Key a limb channel (`a.dir`) on both sides, negating X on the right."""
        kind, name = channel.split(".")
        for s in SIDES:
            out = {}
            for t, v in frames.items():
                a = np.atleast_1d(np.asarray(v, float)).copy()
                if s == "R" and mirror_x and a.size == 3:
                    a[0] *= -1
                out[t] = a
            self.key(f"{kind}{s}.{name}", out)
        return self

    def add(self, channel: str, fn) -> "Clip":
        """Add `fn(times) → array` on top of a sampled channel (breathing, sway, impact)."""
        self.adds.setdefault(channel, []).append(fn)
        return self

    def plant(self, side: str, t0: float, t1: float, x: float, z: float, yaw: float = 0.0, **kw) -> "Clip":
        self.contacts[side].append(Contact(t0, t1, x, z, yaw, **kw))
        return self

    def via(self, side: str, frames: dict) -> "Clip":
        """Swing keys {t: (ankle x, y, z, pitch, yaw)}."""
        self.vias[side].update(frames)
        return self

    def start_from(self, other: "Clip", t: float = 0.0, skip: tuple = ()) -> "Clip":
        """Key every channel at t = 0 with the final (sprung) value of another clip, so poses join exactly."""
        for ch in other.channels():
            if ch not in skip:
                v = other.sample(ch, other.times())[int(round(t * FPS))]
                self.key(ch, {0.0: Key(v, 0.0) if t else v})
        return self

    def channels(self) -> list:
        return sorted(set(self.keys) | set(self.adds))

    def times(self) -> Array:
        return np.linspace(0, self.dur, int(round(self.dur * FPS)) + 1)

    def sample(self, channel: str, t: Array) -> Array:
        base = channel if channel in DEFAULTS else channel[0] + channel[2:]
        side = channel[1] if base != channel else None
        keys = self.keys.get(channel)
        if keys:
            y = curve(keys, t, self.dur if self.loop else None)
        else:
            d = np.atleast_1d(np.asarray(DEFAULTS[base], float)).copy()
            if side == "R" and d.size == 3 and base not in ("a.hand", "l.foot", "l.rot"):
                d[0] *= -1
            y = np.repeat(d[None], len(t), 0)
        for fn in self.adds.get(channel, []):
            y = y + np.asarray(fn(t), float).reshape(len(t), -1)
        f = self.springs.get(channel, self.springs.get(base, SPRINGS.get(base, (0, 1))))
        return spring(y, FPS, f[0], f[1], self.loop) if f[0] else y


HIT_LEAD = 1.2 / FPS  # the kicking boot touches the ball this long before the simulated contact
MAX_ROLL = np.radians(15.0)  # fastest a joint may roll about its limb, per frame


def _steady(p: Array, n: Array, loop: bool) -> Array:
    """Carry each pole along the limb direction and limit how fast it may roll, so no elbow ever flips in one frame."""
    out = p.copy()
    prev, axis = p[0], n[0]
    for i in [*range(len(p)), *range(len(p))][1 if not loop else 0:len(p) * (2 if loop else 1)]:
        q = prev - n[i] * np.dot(prev, n[i])
        if np.dot(axis, n[i]) < -0.5 or np.linalg.norm(q) < 1e-3:
            q = p[i]
        q = q / np.linalg.norm(q)
        a = np.arctan2(np.dot(np.cross(q, p[i]), n[i]), np.dot(q, p[i]))
        a = float(np.clip(a, -MAX_ROLL, MAX_ROLL))
        out[i] = q * np.cos(a) + np.cross(n[i], q) * np.sin(a)
        prev, axis = out[i], n[i]
    return out


def alive(c: Clip, start: float, rate: float = 1.7, amount: float = 1.0, standing: bool = True) -> Clip:
    """Chest heaving, weight and hands still moving after `start`: no pose in the game is ever frozen."""
    on = lambda t: ramp(t, start, start + 0.35) * amount
    wave = lambda t, k, a=0.0: np.sin(2 * np.pi * (t - start) / rate * k + a)
    if standing:
        c.add("hipP", lambda t: np.stack([0.010 * wave(t, 0.5) * on(t), 0.005 * wave(t, 1) * on(t), 0 * t], -1))
    c.add("chest", lambda t: np.stack([1.4 * wave(t, 0.5, 0.6) * on(t), -2.4 * wave(t, 1) * on(t), 0 * t], -1))
    c.add("neck", lambda t: np.stack([0 * t, 1.6 * wave(t, 1, 0.3) * on(t), 0 * t], -1))
    for s, g in (("L", 0.0), ("R", 0.5)):
        c.add(f"a{s}.shrug", lambda t: 2.6 * wave(t, 1) * on(t))
        c.add(f"a{s}.flex", lambda t, g=g: 3.0 * wave(t, 1, 0.5 + g) * on(t))
    return c


class Rig:
    """Rest data from `rig_spec.build_armature`, expressed in glTF space."""

    def __init__(self, bpy):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        obj = rig_spec.build_armature(bpy)
        conv = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)
        self.names, self.parent = [], []
        rot, pos = [], []
        for name, _h, _t, parent in rig_spec.bones():
            m = np.array(obj.data.bones[name].matrix_local, float)
            self.names.append(name)
            self.parent.append(self.names.index(parent) if parent else -1)
            rot.append(quat_to_mat(mat_to_quat(conv @ m[:3, :3])))
            pos.append(conv @ m[:3, 3])
        self.i = {n: k for k, n in enumerate(self.names)}
        self.rot, self.pos = np.array(rot), np.array(pos)
        self.local_rot, self.local_pos = [], []
        for k, p in enumerate(self.parent):
            if p < 0:
                self.local_rot.append(self.rot[k]); self.local_pos.append(self.pos[k])
            else:
                self.local_rot.append(self.rot[p].T @ self.rot[k])
                self.local_pos.append(self.rot[p].T @ (self.pos[k] - self.pos[p]))
        self.local_rot, self.local_pos = np.array(self.local_rot), np.array(self.local_pos)
        length = lambda a, b: float(np.linalg.norm(self.pos[self.i[a]] - self.pos[self.i[b]]))
        self.arm_len = (length("upperArm_L", "foreArm_L"), length("foreArm_L", "hand_L"))
        self.leg_len = (length("upperLeg_L", "lowerLeg_L"), length("lowerLeg_L", "foot_L"))

    def off(self, child: str, parent: str) -> Array:
        return self.pos[self.i[child]] - self.pos[self.i[parent]]

    # ── feet ──
    def _planted(self, c: Contact, side: str, t: Array, heel_fn=None):
        ball = BALL_OFF * [SGN[side], 1, 1]
        yaw = np.full(len(t), c.yaw)
        pitch = c.pitch(t) + (heel_fn(t) if heel_fn else 0)
        r = euler(np.stack([yaw, pitch, np.full(len(t), c.roll)], -1))
        flat = rot_y(yaw)
        b = np.stack([c.x + c.vx * (t - c.t0), 0 * t, np.full(len(t), c.z)], -1)
        ankle_flat = b - mv(flat, ball)
        heel = ankle_flat + mv(flat, HEEL_OFF)
        ankle = np.where(pitch[:, None] >= 0, b - mv(r, ball), heel - mv(r, HEEL_OFF))
        ankle = ankle + np.array([0, 0.022, 0]) * ramp(pitch, 58, 78)[:, None]  # boot thickness under tucked toes
        return ankle, pitch, yaw

    def _feet(self, clip: Clip, side: str, t: Array):
        """Ankle goal, foot euler (yaw, pitch, roll), toe bend and contact weight."""
        n = len(t)
        cons = sorted(clip.contacts[side], key=lambda c: c.t0)
        if not cons:
            return None
        pos, rot, toe, on = np.zeros((n, 3)), np.zeros((n, 3)), np.zeros(n), np.zeros(n, bool)
        for c in cons:
            m = (t >= c.t0 - 1e-6) & (t <= c.t1 + 1e-6)
            a, p, y = self._planted(c, side, t[m], clip.opts.get("heel", {}).get(side))
            pos[m], rot[m], toe[m], on[m] = a, np.stack([y, p, np.full(m.sum(), c.roll)], -1), np.maximum(p, 0), True
        gaps = [(None, cons[0])] + list(zip(cons, cons[1:])) + [(cons[-1], None)]
        for a, b in gaps:
            t0 = a.t1 if a else -1e3
            t1 = b.t0 if b else 1e3
            m = (t > t0 + 1e-6) & (t < t1 - 1e-6) & ~on
            if not m.any():
                continue
            keys = {}
            if a:
                p, pt, yw = self._planted(a, side, np.array([a.t1]))
                keys[a.t1] = np.concatenate([p[0], pt, yw])
            for tv, v in clip.vias[side].items():
                if t0 < tv < t1:
                    keys[tv] = v if hasattr(v, "value") else np.asarray(v, float)
            if b:
                p, pt, yw = self._planted(b, side, np.array([b.t0]))
                keys[b.t0] = np.concatenate([p[0], pt, yw])
            heel = clip.opts.get("heel", {}).get(side)
            bend = lambda c, at: max(float((c.pitch(np.array([at])) + (heel(np.array([at])) if heel else 0))[0]), 0)
            y = curve(keys, t[m])
            pos[m] = y[:, :3]
            rot[m] = np.stack([y[:, 4], y[:, 3], np.zeros(m.sum())], -1)
            if a:
                toe[m] = np.maximum(toe[m], bend(a, a.t1) * (1 - ramp(t[m], a.t1, a.t1 + 0.09)))
            if b:
                toe[m] = np.maximum(toe[m], bend(b, b.t0) * ramp(t[m], b.t0 - 0.09, b.t0))
        return pos, rot, toe, on

    def _sole_low(self, side: str, ankle: Array, foot: Array, toe: Array) -> Array:
        """Lowest point of the boot sole (heel, ball, both edges of the toe) for each frame."""
        g = SGN[side]
        ball = ankle + mv(foot, BALL_OFF * [g, 1, 1])
        heel = ankle + mv(foot, HEEL_OFF)
        toes = foot @ rot_x(-np.clip(toe, -25, 80))
        tips = [ball + mv(toes, np.array([x, 0.0, 0.108])) for x in (-0.02, 0.02)]
        edges = [ball + mv(foot, np.array([x, 0.012, z])) for x in (-0.046, 0.046) for z in (0.0, 0.05)]  # a boot lying on its side
        return np.min([ball[:, 1], heel[:, 1]] + [q[:, 1] for q in tips + edges], axis=0)

    # ── limbs ──
    @staticmethod
    def _two_bone(root: Array, target: Array, pole: Array, l1: float, l2: float, loop: bool = False):
        """Return mid joint, end joint, unit directions. Poles point where the joint sticks out."""
        d = target - root
        dist = np.linalg.norm(d, axis=-1, keepdims=True)
        n = d / np.maximum(dist, 1e-6)
        r = np.clip(dist, abs(l1 - l2) * 1.05 + 0.02, (l1 + l2) * 0.9995)
        a = (l1 * l1 - l2 * l2 + r * r) / (2 * r)
        h = np.sqrt(np.maximum(l1 * l1 - a * a, 0))
        # A pole that crosses the limb axis would snap the joint round: smooth it by its own leverage.
        lever = norm(pole) - n * np.sum(norm(pole) * n, -1, keepdims=True)
        p = _steady(orth(gauss(lever, FPS, 0.028, loop), n), n, loop)
        mid = root + n * a + p * h
        end = root + n * r
        return mid, end, norm(mid - root), norm(end - mid), p, (dist - r)[:, 0]

    def solve(self, clip: Clip) -> dict:
        """World rotation (F,J,3,3) and position (F,J,3) of every bone, plus diagnostics."""
        t = clip.times()
        n = len(t)
        S = lambda c: clip.sample(c, t)
        W = np.repeat(self.rot[None], n, 0).copy()
        P = np.repeat(self.pos[None], n, 0).copy()
        D = {}
        hip_p, hip_r = S("hipP"), S("hipR")
        order = euler_dive if clip.opts.get("order") == "dive" else euler
        feet = {s: self._feet(clip, s, t) for s in SIDES}
        D["hips"] = order(hip_r)
        drop = np.zeros(n)
        L = sum(self.leg_len) * clip.opts.get("reach", 0.988)
        for s in SIDES:
            if feet[s] is None:
                continue
            w = S(f"l{s}.ik")[:, 0]
            joint = hip_p + mv(D["hips"], self.off(f"upperLeg_{s}", "hips"))
            v = joint - feet[s][0]
            flat = np.sqrt(np.maximum(L * L - v[:, 0] ** 2 - v[:, 2] ** 2, 0.05))
            drop = np.maximum(drop, np.where(feet[s][3] & (w > 0.99), np.maximum(v[:, 1] - flat, 0), 0))
        if drop.max() > 1e-4 and not clip.opts.get("nodrop"):
            wide = np.array([drop[max(0, i - 3):i + 4].max() for i in range(n)])
            hip_p = hip_p - np.array([0, 1, 0]) * gauss(wide[:, None], FPS, 0.02, clip.loop)
        root = S("root") if "root" in clip.keys else self._auto_root(clip, hip_p)
        P[:, 0] = root
        W[:, 0] = rot_y(clip.sample("rootYaw", t)[:, 0]) @ self.rot[0] if "rootYaw" in clip.keys else self.rot[0]
        P[:, self.i["hips"]] = hip_p
        parent = "hips"
        look_w = S("lookW")[:, 0]
        for b in ("spine", "chest", "neck", "head"):
            D[b] = D[parent] @ euler(S(b))
            P[:, self.i[b]] = P[:, self.i[parent]] + mv(D[parent], self.off(b, parent))
            parent = b
        if look_w.max() > 0:
            self._look(D, P, S("look"), look_w)
        for b in ("hips", "spine", "chest", "neck", "head"):
            W[:, self.i[b]] = D[b] @ self.rot[self.i[b]]
        for s in SIDES:
            e = self.i[f"eye_{s}"]
            P[:, e] = P[:, self.i["head"]] + mv(D["head"], self.off(f"eye_{s}", "head"))
            W[:, e] = D["head"] @ self.rot[e]
        info = {"t": t, "over": {}, "contact": {}, "twist": {}, "drop": drop}
        for s in SIDES:
            self._arm(clip, s, S, D, W, P, info)
            self._leg(clip, s, S, D, W, P, feet[s], info)
        return {"W": W, "P": P, "D": D, "info": info}

    def _auto_root(self, clip: Clip, hip_p: Array) -> Array:
        """Ground projection of the pelvis, low-passed so the sway stays on the hips."""
        if not clip.opts.get("travel"):
            return np.zeros_like(hip_p)
        return gauss(hip_p, FPS, clip.opts.get("rootSmooth", 0.06), False) * [1, 0, 1]

    def _look(self, D: dict, P: Array, target: Array, w: Array) -> None:
        eye = P[:, self.i["head"]] + mv(D["head"], np.array([0, 0.125, 0.1]))
        local = mv(np.swapaxes(D["chest"], -1, -2), norm(target - eye))
        yaw = np.clip(np.degrees(np.arctan2(local[:, 0], local[:, 2])), -75, 75)
        pitch = np.clip(-np.degrees(np.arcsin(np.clip(local[:, 1], -1, 1))), -45, 50)
        z = np.zeros_like(yaw)
        neck = D["chest"] @ euler(np.stack([yaw * 0.4, pitch * 0.35, z], -1))
        head = neck @ euler(np.stack([yaw * 0.6, pitch * 0.65, z], -1))
        rel = np.swapaxes(D["neck"], -1, -2) @ D["head"]
        D["neck"] = mat_slerp(D["neck"], neck, w)
        D["head"] = mat_slerp(D["neck"] @ rel, head, w)
        P[:, self.i["head"]] = P[:, self.i["neck"]] + mv(D["neck"], self.off("head", "neck"))

    def _arm(self, clip: Clip, s: str, S, D: dict, W: Array, P: Array, info: dict) -> None:
        g = SGN[s]
        l1, l2 = self.arm_len
        d = norm(S(f"a{s}.dir"))
        b = S(f"a{s}.bend")
        flex = np.clip(S(f"a{s}.flex")[:, 0], 1.5, 148)
        ik = np.clip(S(f"a{s}.ik"), 0, 1)
        tgt = S(f"a{s}.tgt")
        P[:, self.i[f"clavicle_{s}"]] = cp = P[:, self.i["chest"]] + mv(D["chest"], self.off(f"clavicle_{s}", "chest"))
        chest_t = np.swapaxes(D["chest"], -1, -2)
        ori_w = np.clip(S(f"a{s}.oriW")[:, 0], 0, 1)
        fing, palm = norm(S(f"a{s}.fing")), S(f"a{s}.palm")
        if f"a{s}.tgtc" in clip.keys:
            tgt = P[:, self.i["chest"]] + mv(D["chest"], self.off("neck", "chest") + S(f"a{s}.tgtc"))
        if f"a{s}.fingc" in clip.keys:
            fing, palm = mv(D["chest"], norm(S(f"a{s}.fingc"))), mv(D["chest"], S(f"a{s}.palmc"))
        if f"a{s}.tgth" in clip.keys:
            m = S(f"a{s}.headW")
            tgt = tgt * (1 - m) + (P[:, self.i["head"]] + mv(D["head"], S(f"a{s}.tgth"))) * m
            fh, ph = mv(D["head"], norm(S(f"a{s}.fingh"))), mv(D["head"], S(f"a{s}.palmh"))
            fing, palm = norm(fing * (1 - m) + fh * m), palm * (1 - m) + ph * m
        aim = norm(mv(chest_t, tgt - (cp + mv(D["chest"], self.off(f"upperArm_{s}", f"clavicle_{s}")))))
        eff = norm(d * (1 - ik) + aim * ik)
        shrug = S(f"a{s}.shrug")[:, 0]
        lift = np.clip((eff[:, 1] + 0.35) * 21, -4, 28) + shrug
        reach = np.clip(eff[:, 2] * 16, -14, 18)
        dc = D["chest"] @ rot_z(g * lift) @ rot_y(-g * reach)
        W[:, self.i[f"clavicle_{s}"]] = dc @ self.rot[self.i[f"clavicle_{s}"]]
        sh = cp + mv(dc, self.off(f"upperArm_{s}", f"clavicle_{s}"))
        dw, bw = mv(D["chest"], d), mv(D["chest"], b)
        bw = orth(bw, dw)
        fr = np.radians(flex)[:, None]
        f = np.cos(fr) * dw + np.sin(fr) * bw
        wrist_fk = sh + l1 * dw + l2 * f
        pole = -bw
        extra = S(f"a{s}.pole")
        has = np.linalg.norm(extra, axis=-1, keepdims=True)
        pole = norm(pole * (1 - ik * np.minimum(has, 1)) + extra * ik)
        fore_i, hand_i, up_i = self.i[f"foreArm_{s}"], self.i[f"hand_{s}"], self.i[f"upperArm_{s}"]
        hy = fing
        hx = orth(palm, hy) * g
        hand_w = np.stack([hx, hy, np.cross(hx, hy)], -1)
        # Goals are given for the palm centre; step back to the wrist along the fingers.
        wrist_ik = tgt - (hy * 0.085 + orth(palm, hy) * 0.02) * ori_w[:, None]
        goal = wrist_fk * (1 - ik) + wrist_ik * ik
        wr, fist = S(f"a{s}.hand"), np.clip(S(f"a{s}.fist")[:, 0], -0.15, 1)
        size = clip.opts.get("glove", 0.03)
        for _pass in range(3):
            elbow, wrist, y1, y2, _p, _o = self._two_bone(sh, goal, pole, l1, l2, clip.loop)
            up = frame(y1, -_p)
            fore = np.stack([up[..., 0], y2, np.cross(up[..., 0], y2)], -1)
            fk = fore @ self.local_rot[hand_i] @ rot_y(-g * wr[:, 2]) @ rot_z(-g * wr[:, 0]) @ rot_x(wr[:, 1])
            hand = mat_slerp(fk, hand_w, ori_w * ik[:, 0])
            # Palms and knuckles rest on the turf, never inside it.
            reach_len = 0.19 - 0.09 * np.clip(fist, 0, 1)
            pts = [wrist, wrist + hand[..., 1] * 0.09, wrist + hand[..., 1] * reach_len[:, None]]
            sink = np.maximum(size - np.min([q[:, 1] for q in pts], axis=0), 0)
            if sink.max() < 1e-4:
                break
            goal = goal + np.array([0, 1.0, 0]) * sink[:, None]
        # Share the pronation between forearm and hand so the wrist never candy-wraps.
        q = mat_to_quat(np.swapaxes(fore, -1, -2) @ hand)
        tw = np.degrees(2 * np.arctan2(q[:, 1], q[:, 3]))
        tw = np.degrees(np.unwrap(np.radians(tw)))
        tw -= 360 * np.round(np.median(tw) / 360)
        info["twist"][s] = tw
        fore = fore @ rot_y(np.clip(tw, -110, 110) * 0.5)
        P[:, up_i], P[:, fore_i], P[:, hand_i] = sh, elbow, wrist
        W[:, up_i], W[:, fore_i], W[:, hand_i] = up, fore, hand
        for b_name, par, amt in ((f"fingers1_{s}", hand_i, 72), (f"fingers2_{s}", self.i[f"fingers1_{s}"], 95), (f"thumb_{s}", hand_i, 38)):
            k = self.i[b_name]
            P[:, k] = P[:, par] + mv(W[:, par], self.local_pos[k])
            W[:, k] = W[:, par] @ self.local_rot[k] @ rot_z(-g * fist * amt)

    def _leg(self, clip: Clip, s: str, S, D: dict, W: Array, P: Array, feet, info: dict) -> None:
        l1, l2 = self.leg_len
        joint = P[:, self.i["hips"]] + mv(D["hips"], self.off(f"upperLeg_{s}", "hips"))
        d, k = norm(S(f"l{s}.dir")), S(f"l{s}.knee")
        if clip.opts.get("legSpace", "hips") == "hips":
            d, k = mv(D["hips"], d), mv(D["hips"], k)
        flex = np.radians(np.clip(S(f"l{s}.flex"), 1.0, 150))
        p = orth(k, d)
        fk = joint + l1 * d + l2 * (np.cos(flex) * d - np.sin(flex) * p)
        ik = np.clip(S(f"l{s}.ik"), 0, 1)
        if feet is None:
            pos, rot, toe, on = S(f"l{s}.tgt"), S(f"l{s}.rot"), S(f"l{s}.toe")[:, 0], np.zeros(len(d), bool)
        else:
            pos, rot, toe, on = feet
            toe = toe + S(f"l{s}.toe")[:, 0]
        foot_ik = euler(rot)
        goal = fk * (1 - ik) + pos * ik
        hit = clip.opts.get("strike")
        hit = hit if hit and hit["side"] == s else None
        if hit:
            # The boot reaches the ball `HIT_LEAD` early and presses on it until the simulation lets it go; the whip around it stays FK.
            t = info["t"]
            k = int(round(hit["t"] * FPS))
            win = bump(t, hit["t"] - hit["a"], hit["t"] - HIT_LEAD, hit["t"], hit["t"] + hit["b"])
            info["strike_fix"] = hit["ankle"] - goal[k]
            press = hit["ankle"] + np.asarray(hit["push"], float) * np.clip(t - hit["t"], -HIT_LEAD - 1 / FPS, 1 / FPS)[:, None]
            goal = goal + win[:, None] * (press - goal)
        # Knees track between the pelvis and the foot, plus the authored bias.
        fwd = norm(mv(D["hips"], np.array([0.0, 0, 1])) + mv(rot_y(rot[:, 0]), np.array([0.0, 0, 1])) + np.array([0, 0.15, 0]))
        bias = S(f"l{s}.knee")
        side = mv(D["hips"], np.array([1.0, 0, 0]))
        pole_ik = norm(fwd + side * bias[:, :1] * 1.0)
        pole = norm(p * (1 - ik) + pole_ik * ik)
        ui, li, fi, ti = (self.i[f"{b}_{s}"] for b in ("upperLeg", "lowerLeg", "foot", "toes"))
        for _pass in range(3):
            knee, ankle, y1, y2, pp, over = self._two_bone(joint, goal, pole, l1, l2, clip.loop)
            up = frame(y1, pp)
            low = np.stack([up[..., 0], y2, np.cross(up[..., 0], y2)], -1)
            foot = mat_slerp(low @ self.rot[li].T @ euler(S(f"l{s}.foot")), foot_ik, ik[:, 0])
            if hit:
                want = np.repeat(euler(np.asarray(hit["rot"], float))[None], len(d), 0)
                foot = mat_slerp(foot, want, win)
            # Swinging boots skim the turf instead of cutting through it.
            sink = np.where(on, 0, np.maximum(0.002 - self._sole_low(s, ankle, foot, toe), 0))
            if sink.max() < 1e-4:
                break
            goal = goal + np.array([0, 1.0, 0]) * sink[:, None]
        P[:, ui], P[:, li], P[:, fi] = joint, knee, ankle
        W[:, ui], W[:, li], W[:, fi] = up, low, foot @ self.rot[fi]
        P[:, ti] = ankle + mv(foot, self.off(f"toes_{s}", f"foot_{s}"))
        W[:, ti] = foot @ rot_x(-np.clip(toe, -25, 80)) @ self.rot[ti]
        info["over"][s] = np.where(ik[:, 0] > 0.99, np.maximum(over, 0), 0)
        info["contact"][s] = on & (ik[:, 0] > 0.99)

    # ── output ──
    def to_local(self, sol: dict):
        """Local quaternions (F,J,4), root translation and hips translation."""
        W, P = sol["W"], sol["P"]
        q = np.empty(W.shape[:2] + (4,))
        for k, p in enumerate(self.parent):
            m = W[:, k] if p < 0 else np.swapaxes(W[:, p], -1, -2) @ W[:, k]
            q[:, k] = mat_to_quat(m)
        h = self.i["hips"]
        return q, P[:, 0].copy(), mv(np.swapaxes(W[:, 0], -1, -2), P[:, h] - P[:, 0])

    def fk(self, q: Array, root: Array, hips: Array):
        """Forward kinematics from local data: used by verification and previews."""
        n = len(q)
        W, P = np.empty((n, len(self.names), 3, 3)), np.empty((n, len(self.names), 3))
        m = quat_to_mat(q)
        for k, p in enumerate(self.parent):
            lp = root if k == 0 else hips if k == self.i["hips"] else np.repeat(self.local_pos[k][None], n, 0)
            if p < 0:
                W[:, k], P[:, k] = m[:, k], lp
            else:
                W[:, k] = W[:, p] @ m[:, k]
                P[:, k] = P[:, p] + mv(W[:, p], lp)
        return W, P

    def mirror(self, q: Array, root: Array, hips: Array):
        """Exact left/right mirror of local data (swap sides, negate X)."""
        idx = [self.i[n[:-2] + ("_R" if n.endswith("_L") else "_L")] if n[-2:] in ("_L", "_R") else k for k, n in enumerate(self.names)]
        mq = q[:, idx] * np.array([1, -1, -1, 1.0])
        mx = np.array([-1.0, 1, 1])
        return mq, root * mx, hips * mx
