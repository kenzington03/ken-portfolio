import bpy, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
cat = bpy.data.objects['mesh_cat']; arm = bpy.data.objects['Armature']
arm.animation_data.action = None
for pb in arm.pose.bones: pb.location=(0,0,0); pb.rotation_quaternion=(1,0,0,0); pb.scale=(1,1,1)
bpy.context.view_layer.update()

def mat(name, col, rough, emit=0.0, sheen=0.0, coat=0.0, spec=0.5, tint=(0.38, 0.42, 0.48, 1)):
    m = bpy.data.materials.new(name)
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = col; p.inputs['Roughness'].default_value = rough
    p.inputs['Specular IOR Level'].default_value = spec
    if emit: p.inputs['Emission Color'].default_value = col; p.inputs['Emission Strength'].default_value = emit
    if sheen:
        p.inputs['Sheen Weight'].default_value = sheen; p.inputs['Sheen Roughness'].default_value = 0.45
        p.inputs['Sheen Tint'].default_value = tint
    if coat: p.inputs['Coat Weight'].default_value = coat; p.inputs['Coat Roughness'].default_value = 0.25
    return m
coat = mat('CatCoat', (0.006, 0.006, 0.007, 1), 0.42, sheen=0.6, coat=0.25, spec=0.5, tint=(0.35, 0.38, 0.44, 1))
coat.node_tree.nodes['Principled BSDF'].inputs['Sheen Roughness'].default_value = 0.4
coat.node_tree.nodes['Principled BSDF'].inputs['Coat Roughness'].default_value = 0.4
eye = mat('CatEye', (0.50, 0.82, 0.20, 1), 0.05, emit=0.22, coat=1.0)
pup = mat('CatPupil', (0, 0, 0, 1), 0.05, coat=1.0)
nose = mat('CatNose', (0.03, 0.025, 0.028, 1), 0.4)
cat.data.materials.clear(); cat.data.materials.append(coat)
for p in cat.data.polygons: p.use_smooth = True
bpy.context.view_layer.objects.active = cat
with bpy.context.temp_override(object=cat, active_object=cat):
    try: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception as e: print('no custom normals', e)
for nm in ('sharp_edge', 'sharp_face'):
    if nm in cat.data.attributes: cat.data.attributes.remove(cat.data.attributes[nm])
sub = cat.modifiers.new('Subdivision', 'SUBSURF'); sub.levels = 2; sub.render_levels = 2
bpy.context.view_layer.objects.active = cat
with bpy.context.temp_override(object=cat):
    while cat.modifiers[0] != sub: bpy.ops.object.modifier_move_up(modifier=sub.name)

# eyes on the smoothed surface, positioned relative to the head bone
dg = bpy.context.evaluated_depsgraph_get()
bvh = BVHTree.FromObject(cat, dg)
hb = arm.data.bones['head']
H0 = Vector((0.183, 0, 0.205)); E0 = Vector((0.2585, 0.0215, 0.2235))  # original eye spot rel. to original head
shift = hb.head_local - H0
def place(y):
    target = E0.copy(); target.y *= y; target += shift
    out = (target - (hb.head_local + Vector((0.03, 0, 0.01)))).normalized()
    hit, nrm, _, _ = bvh.ray_cast(target + out * 0.05, -out)
    return hit, nrm
def sphere(name, loc, r, scale, yaw, m, seg=24):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r, location=loc)
    o = bpy.context.active_object; o.name = name; o.scale = scale; o.rotation_euler = (0, 0, yaw)
    bpy.ops.object.shade_smooth(); o.data.materials.append(m)
    mw = o.matrix_world.copy(); o.parent = arm; o.parent_type = 'BONE'; o.parent_bone = 'head'; o.matrix_world = mw
    return o
for y, s in ((1, 'L'), (-1, 'R')):
    hit, nrm = place(y)
    yaw = math.atan2(nrm.y, nrm.x)
    sphere('eye_' + s, hit - nrm * 0.0058, 0.0128, (0.5, 0.95, 0.7), yaw, eye)
    sphere('pupil_' + s, hit + nrm * 0.0001, 0.0118, (0.18, 0.12, 0.64), yaw, pup, 16)
ev = cat.evaluated_get(dg).data
head_vs = [v.co for v in ev.vertices if abs(v.co.y) < 0.004 and v.co.z > hb.head_local.z - 0.06]
tipv = max(head_vs, key=lambda c: c.x)
hit = tipv
sphere('nose', tipv + Vector((-0.002, 0, 0.002)), 0.0048, (0.75, 1.3, 0.6), 0, nose, 16)
bpy.ops.wm.save_as_mainfile(filepath='/private/tmp/catwork/v3/cat_final.blend')
print('LOOK OK', hit)
