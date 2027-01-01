"""Numeric checks and contact sheets on the SHIPPED clips.glb (never on the authoring data)."""
from __future__ import annotations

from pathlib import Path

import numpy as np

import anim_preview as pv
from anim_hold import BALL_R, PALM_DEPTH, ball_centre
from anim_core import mv
from anim_kicker import INSIDE, INSTEP, TOE
from anim_keeper import REACH
from anim_rig import BALL_OFF, SGN

LOOPS = 120.0
STILL = 0.03  # m/s: slower than this from head to boots, a character looks like a photograph
MAX_STILL = 0.10  # longest such stretch allowed, seconds
REACHING = 0.25  # a dive is off the ground by now, seconds
LONG_ARM = 0.82  # share of its length that each arm keeps from there to touchdown
LIVE = ("head", "hand_L", "hand_R", "foreArm_L", "foreArm_R", "lowerLeg_L", "lowerLeg_R", "foot_L", "foot_R", "hips")
CHEST_UP = 0.0  # the simulated torso centre coincides with the chest joint (head centre 0.45 m above it)
FOOTBALLER = Path(__file__).resolve().parents[2] / "public/models/footballer.glb"


def delta(rig, W, bone):
    """World rotation relative to rest."""
    return W[:, rig.i[bone]] @ rig.rot[rig.i[bone]].T


def chest_centre(rig, W, P):
    return P[:, rig.i["chest"]] + mv(delta(rig, W, "chest"), np.array([0, CHEST_UP, 0.0]))


def palm(rig, W, P, side):
    """Palm centre used by the hand IK while authoring."""
    k = rig.i[f"hand_{side}"]
    return P[:, k] + mv(W[:, k], np.array([SGN[side] * 0.02, 0.085, 0.0]))


def glove_mid(rig, W, P):
    return (palm(rig, W, P, "L") + palm(rig, W, P, "R")) / 2


def boot_gap(rig, W, P, side, patch):
    """Signed distance between a boot patch and the surface of a 0.13 m ball on the spot, plus alignment."""
    point, normal = np.array(patch[0], float), np.array(patch[1], float)
    normal /= np.linalg.norm(normal)
    if side == "L":
        point, normal = point * [-1, 1, 1], normal * [-1, 1, 1]
    d = delta(rig, W, f"foot_{side}")[0]
    p = P[0, rig.i[f"foot_{side}"]] + d @ point
    v = np.array([0, 0.13, 0]) - p
    return float(np.linalg.norm(v) - 0.13), float(np.degrees(np.arccos(np.clip(np.dot(v / np.linalg.norm(v), d @ normal), -1, 1))))


def frozen(rig, P60) -> tuple[float, float]:
    """Longest stretch (seconds) without visible movement of any extremity, and when it starts. Input at 60 Hz."""
    speed = np.linalg.norm(np.diff(P60[:, [rig.i[b] for b in LIVE]], axis=0), axis=-1).max(1) * 60
    spans = runs(speed < STILL)
    if not spans:
        return 0.0, 0.0
    a, b = max(spans, key=lambda s: s[1] - s[0])
    return (b - a) / 60, a / 60


def carried(rig, mesh, clips, name: str, a: float, b: float, free: float) -> tuple[float, float, float]:
    """Worst distance between a glove that should be on the ball and its surface, deepest overlap of ball and body, and its time."""
    t = np.arange(a, b + 1e-6, 1 / 30)
    W, P = clips.sample(name, t)
    side = "L" if name.endswith("_R") else "R"  # the hand that keeps it when the other one lets go
    mine, other = ball_centre(rig, W, P, side), ball_centre(rig, W, P, "R" if side == "L" else "L")
    both = t < free - 0.04
    ball = np.where(both[:, None], (mine + other) / 2, mine)
    gap = 0.0
    for s in "LR":
        hand = palm(rig, W, P, s)
        off = np.abs(np.linalg.norm(hand - ball, axis=1) - PALM_DEPTH - BALL_R)
        gap = max(gap, float(off[both].max() if s != side else off.max()))
    body = np.isin(mesh.j[np.arange(mesh.n), mesh.w.argmax(1)], [rig.i[k] for k in ("hips", "spine", "chest", "neck", "head")])
    dents = [BALL_R - float(np.linalg.norm(pv.deform(rig, mesh, W[i], P[i])[body] - ball[i], axis=1).min()) for i in range(len(t))]
    return gap, max(dents), float(t[int(np.argmax(dents))])


def arm_length(rig, clips, name: str, a: float, b: float) -> tuple[float, str, float]:
    """Shortest arm between two times, as a share of its full length from shoulder to wrist, its side and its time."""
    t = np.arange(a, b + 1e-6, 1 / 60)
    _, P = clips.sample(name, t)
    worst = (1.0, "", 0.0)
    for s in "LR":
        up, fore, hand = (P[:, rig.i[f"{k}_{s}"]] for k in ("upperArm", "foreArm", "hand"))
        share = np.linalg.norm(hand - up, axis=1) / (np.linalg.norm(fore - up, axis=1) + np.linalg.norm(hand - fore, axis=1))
        i = int(share.argmin())
        worst = min(worst, (float(share[i]), s, float(t[i])))
    return worst


def report(rig, clips, baked, meta) -> bool:
    ok = True
    print(f"ground check against {'footballer.glb' if FOOTBALLER.exists() else 'the proxy body'}")
    print(f"{'clip':22s} {'dur':>5s} {'drift':>7s} {'low':>7s} {'knee°':>6s} {'elbow°':>6s} {'jerk':>6s}  notes")
    for name in meta:
        dur = meta[name]["duration"]
        n = int(round(dur * LOOPS)) + 1
        t = np.linspace(0, dur, n)
        parts = [(k, meta[name][k], meta[name][f"{k}End"]) for k in ("rise", "show", "win") if k in meta[name]]
        for _, a, _b in parts:  # the frame between two spliced timelines is never shown
            t = np.where((t > a - 1 / 60 + 1e-3) & (t < a), a, t)
        W, P = clips.sample(name, t)
        notes = []
        # planted feet: movement of the contact point while the authoring rig says "planted"
        drift = 0.0
        for s in "LR":
            con = baked[name].contacts.get(s)
            if con is None or not con.any():
                continue
            on = np.interp(t, baked[name].t, con.astype(float)) > 0.999
            d = delta(rig, W, f"foot_{s}")
            ball = P[:, rig.i[f"foot_{s}"]] + mv(d, BALL_OFF * [SGN[s], 1, 1])
            heel = P[:, rig.i[f"foot_{s}"]] + mv(d, np.array([0, -0.088, -0.052]))
            for a, b in runs(on):
                if name.startswith("gk_shuffle"):
                    v = (-1 if name.endswith("L") else 1) * meta[name]["stride"] / dur
                    bb = ball[a:b] - np.stack([v * (t[a:b] - t[a]), 0 * t[a:b], 0 * t[a:b]], -1)
                    hh = heel[a:b] - np.stack([v * (t[a:b] - t[a]), 0 * t[a:b], 0 * t[a:b]], -1)
                else:
                    bb, hh = ball[a:b], heel[a:b]
                # contact pivot: ball while the heel lifts, heel while the toe is up
                yaw = np.arctan2(d[a:b, 0, 2], d[a:b, 2, 2])
                off = (BALL_OFF - np.array([0, -0.088, -0.052])) * [SGN[s], 1, 1]
                heel_ball = hh + np.stack([np.cos(yaw) * off[0] + np.sin(yaw) * off[2], 0 * yaw, -np.sin(yaw) * off[0] + np.cos(yaw) * off[2]], -1)
                piv = np.where((hh[:, 1] < bb[:, 1])[:, None], heel_ball, bb)[:, [0, 2]]
                drift = max(drift, float(np.linalg.norm(piv - np.median(piv, axis=0), axis=1).max()))
        # lowest vertex of the dressed character
        mesh = dressed(rig, name)
        idx = np.arange(0, n, 2)
        lows = [pv.deform(rig, mesh, W[i], P[i])[:, 1] for i in idx]
        li = int(np.argmin([y.min() for y in lows]))
        low = float(lows[li].min())
        if low < -0.015:
            notes.append(f"low: {rig.names[mesh.j[int(lows[li].argmin()), 0]]}@{t[idx[li]]:.2f}")
        flex = lambda a, b, ref: np.degrees(np.arctan2(np.sum(W[:, rig.i[a], :, 2] * W[:, rig.i[b], :, 1], -1), np.sum(W[:, rig.i[a], :, 1] * W[:, rig.i[b], :, 1], -1))) * ref
        knee = min(flex(f"upperLeg_{s}", f"lowerLeg_{s}", -1).min() for s in "LR")
        elbow = min(flex(f"upperArm_{s}", f"foreArm_{s}", 1).min() for s in "LR")
        # largest per-frame rotation change at 60 Hz: catches pops
        w60 = W[::2]
        rel = np.einsum("fjab,fjac->fjbc", w60[:-1], w60[1:])
        ang = np.degrees(np.arccos(np.clip((np.trace(rel, axis1=-2, axis2=-1) - 1) / 2, -1, 1)))
        acc = np.abs(np.diff(ang, axis=0))
        jerk = float(acc.max()) if len(acc) else 0.0
        jf, jb = np.unravel_index(int(acc.argmax()), acc.shape) if len(acc) else (0, 0)
        good = drift < 0.01 and low > -0.015 and knee > -0.5 and elbow > -0.5
        if name.startswith("gk_dive"):
            share, arm, when = arm_length(rig, clips, name, REACHING, meta[name]["land"])
            notes.append(f"shortest arm in flight {share * 100:.0f} % ({arm}@{when:.2f})")
            good = good and share > LONG_ARM
        still, since = frozen(rig, P[::2])
        if still > MAX_STILL:
            notes.append(f"FROZEN {still:.2f} s from {since:.2f}")
            good = False
        if meta[name]["loop"]:
            seam = float(np.abs(P[0] - P[-1]).max())
            notes.append(f"seam {1000 * seam:.1f} mm")
            good &= seam < 0.002
        if "breath" in meta[name]:
            _, Pb = clips.sample(name, np.array([dur - meta[name]["breath"], dur]))
            seam = float(np.linalg.norm(Pb[0] - Pb[1], axis=-1).max())
            notes.append(f"breath seam {1000 * seam:.1f} mm")
            good &= seam < 0.005
        for part, a, b in parts:
            gap, dent, when = carried(rig, mesh, clips, name, a, b, meta[name].get(f"{part}Free", b))
            notes.append(f"{part}: gloves off the ball {1000 * gap:.0f} mm, ball {1000 * dent:+.0f} mm into the body @{when:.2f}")
            good &= gap < 0.03 and dent < 0.02
        if name.startswith("k_strike"):
            Wc, Pc = clips.sample(name, np.array([meta[name]["contact"]]))
            patch = INSTEP if "power" in name else INSIDE if "placed" in name else TOE
            gap, tilt = boot_gap(rig, Wc, Pc, name[-1], patch)
            Wr, Pr = clips.sample(f"k_run_{name[-1]}", np.array([meta[f"k_run_{name[-1]}"]["duration"]]))
            join = float(np.abs(Pr[0] - P[0])[1:].max())  # index 0 is the invisible root
            # the hit-stop holds the frame just before the ball leaves: the boot must already be there
            Wh, Ph = clips.sample(name, np.array([meta[name]["contact"] - 0.008]))
            early = boot_gap(rig, Wh, Ph, name[-1], patch)[0]
            notes.append(f"boot gap {1000 * gap:+.1f} mm (tilt {tilt:.1f}°), at the hit-stop {1000 * early:+.1f} mm, join {1000 * join:.1f} mm")
            good &= abs(gap) < 0.02 and abs(early) < 0.02 and join < 0.003
        if name.startswith("k_run"):
            W0, P0 = clips.sample("k_idle", np.array([0.0]))
            ref = P0[0]
            if name.endswith("L"):
                ref = ref[[rig.i[b[:-2] + ("_R" if b.endswith("_L") else "_L")] if b[-2:] in ("_L", "_R") else rig.i[b] for b in rig.names]] * [-1, 1, 1]
            d0 = float(np.abs(ref - P[0])[1:].max())
            notes.append(f"vs k_idle {1000 * d0:.1f} mm")
            good &= d0 < 0.004
        if name.startswith("gk_dive") or name in ("gk_jump_center", "gk_block_center"):
            We, Pe = clips.sample(name, np.array([meta[name]["extend"]]))
            g = glove_mid(rig, We, Pe)[0]
            want = np.array({"gk_jump_center": (0, 2.35, 0.25), "gk_block_center": (0, 1.1, g[2])}.get(name) or REACH[name.split("_")[2]], float)
            if name.endswith("_R"):
                want[0] *= -1
            e = float(np.linalg.norm(g - want))
            notes.append(f"gloves {np.round(g, 2).tolist()} err {100 * e:.1f} cm")
            good &= e < 0.05
        if name.startswith("gk_feet"):
            We, Pe = clips.sample(name, np.array([meta[name]["extend"]]))
            s = name[-1]
            toe = Pe[0, rig.i[f"foot_{s}"]] + delta(rig, We, f"foot_{s}")[0] @ np.array([0, -0.05, 0.10])
            notes.append(f"boot at {np.round(toe, 2).tolist()}")
        ok &= bool(good)
        print(f"{name:22s} {dur:5.2f} {1000 * drift:5.1f}mm {1000 * low:5.0f}mm {knee:6.1f} {elbow:6.1f} {jerk:5.1f}° {'' if good else '  <-- CHECK '} {rig.names[jb]}@{jf / 60:.2f}  {'; '.join(notes)}")
    print("VERIFY:", "all clips pass" if ok else "some clips need work")
    return ok


_BODIES: dict = {}


def dressed(rig, name: str):
    """Shipped character in the right kit for a clip, or the proxy while the character does not exist yet."""
    keeper = name.startswith("gk_")
    if keeper not in _BODIES:
        _BODIES[keeper] = pv.footballer(rig, FOOTBALLER, keeper) if FOOTBALLER.exists() else pv.proxy(rig, keeper)
    return _BODIES[keeper]


def runs(mask):
    """Consecutive True ranges of a boolean array."""
    m = np.concatenate([[False], mask, [False]]).astype(int)
    d = np.diff(m)
    return [(int(a), int(b)) for a, b in zip(np.where(d == 1)[0], np.where(d == -1)[0]) if b - a > 1]


def sheets(rig, clips, meta, folder: Path, only: str = "") -> None:
    """Contact sheets of every authored (non mirrored) clip, side + camera view."""
    for name in meta:
        if only not in name:
            continue
        if (name.startswith("k_") and name.endswith("_L")) or (name.startswith("gk_") and name.endswith("_R")):
            continue
        keeper = name.startswith("gk_")
        mesh = dressed(rig, name)
        dur = meta[name]["duration"]
        n = 12 if "dive" in name or meta[name]["loop"] or dur < 0.6 else 18
        end = dur if "dive" not in name else 1.15
        t = np.linspace(0, end, n)
        W, P = clips.sample(name, t)
        if "dive" in name:
            cams = [pv.cam_fixed((1.3, 1.45, 7.0), (1.35, 1.0, 0), 28), pv.cam_fixed((6.2, 1.5, 4.4), (1.6, 0.95, 0), 27)]
            cell, cols = (330, 210), 6
        else:
            back = name.startswith("k_strike") or name.startswith("k_run")
            cams = [pv.cam_follow((1, 0, 0)), pv.cam_follow((0.25, 0, -1), height=1.5) if back else pv.cam_follow((0.0, 0, 1))]
            cell, cols = (180, 225), 9 if n == 18 else 12
        ball = (lambda x: (0, 0.13, 0)) if name in ("k_place_ball", "k_run_R") else (lambda x: (0, 0.13, max(0.0, x - 0.2) * 22)) if name.startswith("k_strike") else None
        out = folder / f"{name}.jpg"
        for q in (84, 74, 62, 50):
            pv.sheet(rig, mesh, W, P, t, list(range(n)), cams, out, f"{name}  {dur:.2f}s", ball_at=ball, trails=False, cell=cell, cols=cols, quality=q)
            if out.stat().st_size < 390_000:
                break
