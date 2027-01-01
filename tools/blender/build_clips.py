"""Builds every animation clip of the game.

    /opt/bpyenv/bin/python tools/blender/build_clips.py [--sheets DIR] [--only substring]

Writes public/models/clips.glb, public/models/clips.json and the root/chest/glove
tracks consumed by the animators in src/animations/clipTracks.generated.ts, then
re-reads the shipped GLB and prints the numeric verification table.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))

import bpy  # noqa: E402
import numpy as np  # noqa: E402

import anim_hold  # noqa: E402
import anim_keeper  # noqa: E402
import anim_kicker  # noqa: E402
import anim_party  # noqa: E402
import anim_reactions  # noqa: E402
import anim_verify  # noqa: E402
from anim_gltf import Clips, Writer  # noqa: E402
from anim_rig import FPS, Clip, Rig  # noqa: E402

INSTEP_AT = 0.62  # share of ankle → toes that `FootballerActor` pulls onto `CharacterPose.footTarget`
# Order of the ClipName union in src/core/contracts.ts.
NAMES = """k_idle k_run_R k_run_L k_stutter_R k_stutter_L k_strike_power_R k_strike_power_L k_strike_placed_R k_strike_placed_L
k_strike_chip_R k_strike_chip_L k_place_ball k_walkback gk_idle gk_shuffle_L gk_shuffle_R gk_dive_high_L gk_dive_high_R gk_dive_mid_L gk_dive_mid_R
gk_dive_low_L gk_dive_low_R gk_jump_center gk_block_center gk_feet_L gk_feet_R gk_getup_L gk_getup_R gk_celebrate gk_frustrated celebrate_kneeslide
celebrate_fistpump celebrate_plane celebrate_shush react_headhands react_kneel react_kickground trophy_lift portrait_idle
party_run party_run_up party_walk party_jump party_fist_L party_fist_R party_clap party_burst party_rise party_sway party_sway_L party_sway_R hug_hero hug_mate hug_mate_L hug_mate_R
huddle_hero huddle_mate huddle_mate_L huddle_mate_R cup_take cup_high cup_share cup_touch_L cup_touch_R""".split()


class Baked:
    """One finished clip: times from 0, local rotations, root and hips translations."""

    def __init__(self, name, t, q, root, hips, loop, markers, contacts):
        self.name, self.t, self.q, self.root, self.hips = name, t, q, root, hips
        self.loop, self.markers, self.contacts = loop, markers, contacts
        self.balls: list[tuple[int, np.ndarray]] = []  # (first frame, ball centre per frame) while it is in the gloves


def cut(name: str, clip: Clip, t, data, contact, a: float, b: float, markers: dict) -> Baked:
    i, j = int(round(a * FPS)), int(round(b * FPS)) + 1
    q, root, hips = data
    return Baked(name, t[i:j] - t[i], q[i:j], root[i:j], hips[i:j], clip.loop, markers, {s: c[i:j] for s, c in contact.items()})


def append(rig: Rig, b: Baked, name: str, clip: Clip) -> None:
    """Splice another timeline behind a finished clip: `name` and `nameEnd` mark it, `done` is where the first one ends.
    Nobody plays across the seam, which is one frame long."""
    sol = anim_keeper.solve_fit(rig, clip)
    t, (q, root, hips) = sol["info"]["t"], rig.to_local(sol)
    b.markers.setdefault("done", float(b.t[-1]))
    start = b.t[-1] + 1 / FPS
    free = clip.opts.get("free")
    left, right = (anim_hold.ball_centre(rig, sol["W"], sol["P"], s) for s in "LR")
    both = np.ones(len(t)) if not free else np.clip((free[0] - t) / 0.06, 0, 1)
    b.balls.append((len(b.t), right + (left - right) * 0.5 * both[:, None]))
    b.markers.update({name: float(start), f"{name}End": float(start + t[-1]), **({f"{name}Free": float(start + free[0])} if free else {})})
    for s in "LR":
        old = b.contacts[s].copy()
        old[-1] = False  # a boot may stand somewhere else in the next timeline
        b.contacts[s] = np.concatenate([old, sol["info"]["contact"][s]])
    b.t, b.q = np.concatenate([b.t, start + t]), np.concatenate([b.q, q])
    b.root, b.hips = np.concatenate([b.root, root]), np.concatenate([b.hips, hips])


def bake(rig: Rig) -> dict[str, Baked]:
    out: dict[str, Baked] = {}
    for clip in anim_kicker.clips() + anim_keeper.clips(rig) + anim_reactions.clips() + anim_party.clips():
        sol = anim_keeper.solve_fit(rig, clip)
        out[clip.name] = cut(clip.name, clip, sol["info"]["t"], rig.to_local(sol), sol["info"]["contact"], 0, clip.dur, clip.markers)
    for clip in anim_party.gaits():
        sol = rig.solve(clip)
        a, b = clip.opts["gait"]
        out[clip.name] = step = cut(clip.name, clip, sol["info"]["t"], rig.to_local(sol), {}, a, b, clip.markers)
        step.loop, step.root = True, np.zeros_like(step.root)  # one stride on the spot: the runtime moves the man
    fallen = anim_keeper.gk_dive("mid")
    anim_keeper.solve_fit(rig, fallen)
    for name, parts in anim_hold.sections(rig, fallen).items():
        for part, clip in parts:
            append(rig, out[name], part, clip)
    run_ref = None
    for clip in anim_kicker.strikes():
        sol = rig.solve(clip)
        data, t, con = rig.to_local(sol), sol["info"]["t"], sol["info"]["contact"]
        k = int(round(anim_kicker.RUN * FPS)) + 1
        if run_ref is None:
            run_ref = sol["P"][:k]
            steps = {f"step{i + 1}": s[1] for i, s in enumerate(anim_kicker.STEPS)}
            out["k_run_R"] = cut("k_run_R", clip, t, data, con, 0, anim_kicker.RUN, {**steps, "plant": anim_kicker.RUN})
        else:
            print(f"  run-up shared with {clip.name}: max deviation {1000 * np.abs(sol['P'][:k] - run_ref).max():.2f} mm")
        out[clip.name] = cut(clip.name, clip, t, data, con, anim_kicker.RUN, clip.dur, clip.markers)
    for name in list(out):
        if name[-2:] in ("_L", "_R"):
            other = name[:-1] + ("R" if name.endswith("L") else "L")
            b = out[name]
            q, root, hips = rig.mirror(b.q, b.root, b.hips)
            out[other] = Baked(other, b.t, q, root, hips, b.loop, b.markers, {"L": b.contacts["R"], "R": b.contacts["L"]} if b.contacts else {})
    return out


def tracks_ts(rig: Rig, baked: dict[str, Baked], path: Path) -> None:
    """Compact clip-space tracks (30 Hz) that let the animators place actors without three.js."""
    lines = ["/**", " * GENERATED by tools/blender/build_clips.py — do not edit.",
             " * Clip-space tracks sampled at TRACK_FPS: root (x, z) for travelling clips,",
             " * chest centre (x, y, z) and glove midpoint (x, y, z) for goalkeeper actions.", " */",
             "import type { ClipName } from '../core/contracts';", "", "export const TRACK_FPS = 30;", "",
             "/** Flat xz / xyz arrays; `foot` is the instep of the kicking boot (62 % from ankle to toes) around the contact, sampled faster; `ball` is the centre of the ball while the clip carries it. */",
             "export interface ClipTrack { root: number[]; chest?: number[]; hands?: number[]; foot?: { start: number; fps: number; data: number[] }; ball?: { start: number; data: number[] }[] }", "",
             "/** Only `_L` keeper actions and `_R` kicker actions are stored; mirrors negate x. */",
             "export const CLIP_TRACKS: Partial<Record<ClipName, ClipTrack>> = {"]
    fmt = lambda a: "[" + ",".join(f"{v:.3f}".rstrip("0").rstrip(".") if abs(v) > 5e-4 else "0" for v in np.asarray(a).ravel()) + "]"
    for name in NAMES:
        b = baked[name]
        if (name.startswith("k_") and name.endswith("_L")) or (name.startswith("gk_") and name.endswith("_R")):
            continue
        action = name.startswith("gk_") and ("extend" in b.markers or "kneel" in b.markers)
        if np.abs(b.root).max() < 1e-4 and not action and not b.balls:
            continue
        idx = np.arange(0, len(b.t), FPS // 30)
        W, P = rig.fk(b.q[idx], b.root[idx], b.hips[idx])
        still = np.ptp(b.root, axis=0).max() < 1e-4
        root = b.root[:1] if still else b.root[idx]
        body = f"root: {fmt(root[:, [0, 2]])}"
        if action:
            chest, hands = anim_verify.chest_centre(rig, W, P), anim_verify.glove_mid(rig, W, P)
            body += f", chest: {fmt(chest)}, hands: {fmt(hands)}"
        if b.balls:
            body += ", ball: [" + ", ".join(f"{{ start: {b.t[f]:.4f}, data: {fmt(p[::FPS // 30])} }}" for f, p in b.balls) + "]"
        if name.startswith("k_strike"):
            a, b_ = int(0.08 * FPS), int(0.34 * FPS)
            idx = np.arange(a, b_ + 1)
            _, P = rig.fk(b.q[idx], b.root[idx], b.hips[idx])
            ankle, toes = (P[:, rig.i[f'{bone}_{name[-1]}']] for bone in ('foot', 'toes'))
            body += f", foot: {{ start: {a / FPS:.4f}, fps: {FPS}, data: {fmt(ankle + (toes - ankle) * INSTEP_AT)} }}"
        lines.append(f"  {name}: {{ {body} }},")
    lines += ["};", ""]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(lines))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sheets", type=Path, help="also render contact sheets into this folder")
    ap.add_argument("--only", default="", help="restrict contact sheets to names containing this text")
    args = ap.parse_args()
    rig = Rig(bpy)
    baked = bake(rig)
    missing = set(NAMES) ^ set(baked)
    if missing:
        raise SystemExit(f"clip list mismatch: {sorted(missing)}")
    glb = ROOT / "public/models/clips.glb"
    w = Writer(rig)
    for name in NAMES:
        b = baked[name]
        w.add(name, b.t, b.q, b.root, b.hips)
    size = w.save(glb)
    meta = {n: {"duration": round(float(baked[n].t[-1]), 4), "loop": baked[n].loop, **{k: round(float(v), 4) for k, v in baked[n].markers.items()}} for n in NAMES}
    (ROOT / "public/models/clips.json").write_text(json.dumps(meta, indent=1) + "\n")
    tracks_ts(rig, baked, ROOT / "src/animations/clipTracks.generated.ts")
    print(f"clips.glb: {len(NAMES)} clips, {w.keys} keys, {size / 1024:.0f} KB")
    ok = anim_verify.report(rig, Clips(glb, rig), baked, meta)
    if args.sheets:
        anim_verify.sheets(rig, Clips(glb, rig), meta, args.sheets, args.only)
    raise SystemExit(0 if ok else 1)


if __name__ == "__main__":
    main()
