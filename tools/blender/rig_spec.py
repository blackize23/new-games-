"""Shared skeleton for every 11 METERS footballer.

Both the modelling pipeline (agent 02) and the animation pipeline (agent 03)
build the armature from this file, so meshes and clips always match.

Blender space: Z up, character faces -Y, the character's LEFT is +X.
Exported to glTF (Y up) this becomes: faces +Z, left is +X.
Rest pose: relaxed A-pose. Height 1.80 m, about 6 heads tall (stylised).
"""
from __future__ import annotations

ARMATURE_NAME = "Rig"

# name: (head, tail, parent, connected)
_CENTRE = {
    "root": ((0, 0, 0), (0, -0.12, 0), None),
    "hips": ((0, 0.005, 0.935), (0, 0.0, 1.035), "root"),
    "spine": ((0, 0.0, 1.035), (0, 0.004, 1.19), "hips"),
    "chest": ((0, 0.004, 1.19), (0, 0.012, 1.42), "spine"),
    "neck": ((0, 0.012, 1.42), (0, -0.008, 1.515), "chest"),
    "head": ((0, -0.008, 1.515), (0, -0.008, 1.80), "neck"),
}
# Left side; the right side is mirrored on X.
_LEFT = {
    "eye": ((0.0364, -0.0901, 1.640), (0.0364, -0.1201, 1.640), "head"),
    "clavicle": ((0.025, -0.012, 1.405), (0.150, 0.010, 1.420), "chest"),
    "upperArm": ((0.175, 0.012, 1.412), (0.352, 0.020, 1.200), "clavicle"),
    "foreArm": ((0.352, 0.020, 1.200), (0.505, -0.008, 1.010), "upperArm"),
    "hand": ((0.505, -0.008, 1.010), (0.563, -0.022, 0.932), "foreArm"),
    "fingers1": ((0.563, -0.022, 0.932), (0.592, -0.030, 0.888), "hand"),
    "fingers2": ((0.592, -0.030, 0.888), (0.614, -0.036, 0.848), "fingers1"),
    "thumb": ((0.520, -0.040, 0.985), (0.530, -0.082, 0.940), "hand"),
    "upperLeg": ((0.098, 0.0, 0.920), (0.106, -0.014, 0.500), "hips"),
    "lowerLeg": ((0.106, -0.014, 0.500), (0.110, 0.018, 0.088), "upperLeg"),
    "foot": ((0.110, 0.018, 0.088), (0.118, -0.125, 0.026), "lowerLeg"),
    "toes": ((0.118, -0.125, 0.026), (0.121, -0.195, 0.022), "foot"),
}


def bones():
    """Yield (name, head, tail, parent) for the whole skeleton, parents first."""
    for name, (h, t, p) in _CENTRE.items():
        yield name, h, t, p
    for side, s in (("_L", 1), ("_R", -1)):
        for name, (h, t, p) in _LEFT.items():
            parent = p if p in _CENTRE else p + side
            yield name + side, (h[0] * s, h[1], h[2]), (t[0] * s, t[1], t[2]), parent


DEFORM_BONES = [b[0] for b in bones() if b[0] != "root"]


def build_armature(bpy):
    """Create and return the armature object linked to the current scene."""
    data = bpy.data.armatures.new(ARMATURE_NAME)
    obj = bpy.data.objects.new(ARMATURE_NAME, data)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    made = {}
    for name, head, tail, parent in bones():
        eb = data.edit_bones.new(name)
        eb.head, eb.tail = head, tail
        eb.roll = 0.0
        if parent:
            eb.parent = made[parent]
        eb.use_deform = name != "root"
        made[name] = eb
    # Deterministic rolls: bone Z axis points to the character's front (-Y),
    # so knees/elbows bend around local X on both sides.
    from mathutils import Vector
    for name, eb in made.items():
        if name.startswith(("foot", "toes", "root", "eye")):
            eb.align_roll(Vector((0, 0, 1)))
        else:
            eb.align_roll(Vector((0, -1, 0)))
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj
