"""Reshape the ORIGINAL cat (same mesh, same rig): longer legs & neck, slimmer body. Pose-as-rest technique."""
import bpy
from mathutils import Vector

arm = bpy.data.objects['Armature']
cat = bpy.data.objects['mesh_cat']
for o in bpy.context.view_layer.objects: o.select_set(False)
bpy.context.view_layer.objects.active = arm; arm.select_set(True)

# 1) no scale inheritance while we stretch individual bones
saved = {b.name: b.inherit_scale for b in arm.data.bones}
for b in arm.data.bones: b.inherit_scale = 'NONE'
arm.animation_data.action = None
for pb in arm.pose.bones:
    pb.location = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0); pb.scale = (1, 1, 1)

LEN = {}
for s in ('left', 'right'):
    LEN[f'leg_front_{s}_1'] = 1.20
    LEN[f'leg_front_{s}_2'] = 1.20
    LEN[f'leg_back_{s}_1'] = 1.13
    LEN[f'leg_back_{s}_2'] = 1.13
    LEN[f'leg_back_{s}_3'] = 1.13
LEN['neck'] = 1.45
for n, k in LEN.items():
    arm.pose.bones[n].scale = (1, k, 1)
bpy.context.view_layer.update()

# 2) bake the deformed shape into the mesh, then make this pose the new rest pose
dg = bpy.context.evaluated_depsgraph_get()
ev = cat.evaluated_get(dg)
coords = [v.co.copy() for v in ev.data.vertices]
for v, c in zip(cat.data.vertices, coords): v.co = c
rest = {}
for pb in arm.pose.bones:
    M = pb.matrix.copy()
    R = M.to_3x3().normalized().to_4x4(); R.translation = M.translation
    rest[pb.name] = (R, (pb.tail - pb.head).length)
bpy.ops.object.mode_set(mode='EDIT')
ebs = arm.data.edit_bones
order = sorted(ebs, key=lambda e: len(e.parent_recursive))
conn = {e.name: e.use_connect for e in ebs}
for e in ebs: e.use_connect = False
for e in order:
    R, L = rest[e.name]
    e.matrix = R
    e.length = L
for e in ebs: e.use_connect = conn[e.name]
bpy.ops.object.mode_set(mode='OBJECT')
for pb in arm.pose.bones: pb.scale = (1, 1, 1)
for b in arm.data.bones: b.inherit_scale = saved[b.name]

# 3) slim the torso: narrower, belly tucked up (weight-blended so legs are untouched)
B = arm.data.bones
spine = sorted([B[n].head_local.copy() for n in ('pelvis', 'body_1', 'body_2', 'neck')] + [B['neck'].tail_local.copy()], key=lambda p: p.x)
def spine_z(x):
    if x <= spine[0].x: return spine[0].z
    for a, b in zip(spine, spine[1:]):
        if x <= b.x: return a.z + (b.z - a.z) * (x - a.x) / (b.x - a.x)
    return spine[-1].z
gi = {g.index: g.name for g in cat.vertex_groups}
TORSO = {'pelvis': 1.0, 'body_1': 1.0, 'body_2': 1.0, 'neck': 0.7}
for v in cat.data.vertices:
    w = sum(TORSO.get(gi[g.group], 0) * g.weight for g in v.groups)
    w = min(1.0, w)
    if w <= 0: continue
    v.co.y *= 1 - 0.22 * w
    sz = spine_z(v.co.x)
    if v.co.z < sz:
        v.co.z = sz + (v.co.z - sz) * (1 - 0.18 * w)

# 4) drop everything so the paws touch the ground again
dz = -min(v.co.z for v in cat.data.vertices)
for v in cat.data.vertices: v.co.z += dz
bpy.ops.object.mode_set(mode='EDIT')
conn = {e.name: e.use_connect for e in arm.data.edit_bones}
for e in arm.data.edit_bones: e.use_connect = False
for eb in arm.data.edit_bones:
    eb.head.z += dz; eb.tail.z += dz
for e in arm.data.edit_bones: e.use_connect = conn[e.name]
bpy.ops.object.mode_set(mode='OBJECT')
arm.animation_data.action = bpy.data.actions.get('ArmatureAction')
bpy.ops.wm.save_as_mainfile(filepath='/private/tmp/catwork/v3/src2.blend')
print('RESHAPE OK dz=%.4f' % dz, 'dims', tuple(round(x, 3) for x in cat.dimensions))
